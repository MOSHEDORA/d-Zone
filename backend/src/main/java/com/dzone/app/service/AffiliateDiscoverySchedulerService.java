package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AffiliateProductEntity;
import com.dzone.app.repository.AffiliateProductRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Scheduled 15-minute multi-store product discovery engine across Amazon, Flipkart, and Meesho.
 *
 * Uses live APIs automatically when configured:
 * - Amazon Creators API (searchItems)
 * - Flipkart Affiliate Search API (affiliate-api.flipkart.net/affiliate/1.0/search.json)
 *
 * And rotates through a curated multi-store Indian catalog pool (Amazon + Flipkart + Meesho
 * routed through /api/affiliate/go/{store}) when live search APIs are not yet unlocked
 * (e.g. while Amazon Associates approval is pending or for Meesho, which has no public search API).
 */
@Service
public class AffiliateDiscoverySchedulerService {

    private static final Logger log = LoggerFactory.getLogger(AffiliateDiscoverySchedulerService.class);

    public record DiscoveryBatch(String label, String keywords, String amazonSearchIndex, String dzoneCategory) {}

    public record CuratedDiscoverySeed(
            String id,
            String brand,
            String title,
            String category,
            String subCategory,
            String description,
            double mrp,
            double amazonPrice,
            double flipkartPrice,
            double meeshoPrice,
            double amazonRating,
            double flipkartRating,
            double meeshoRating,
            String imageUrl,
            String query,
            List<String> highlights,
            List<String> keywords,
            String flipkartDirectUrl,
            String meeshoUrl
    ) {}

    private static final List<DiscoveryBatch> BATCHES = List.of(
            new DiscoveryBatch("Smartphones & Mobiles", "5g smartphone android", "Electronics", "Mobiles & Tablets"),
            new DiscoveryBatch("Audio & Headphones", "wireless earbuds bluetooth headphones", "Electronics", "Electronics & Audio"),
            new DiscoveryBatch("Ethnic & Fashion (Meesho)", "cotton kurta saree women fashion", "Apparel", "Apparel & Fashion"),
            new DiscoveryBatch("Kitchen Appliances", "air fryer mixer grinder induction", "HomeAndKitchen", "Home & Kitchen"),
            new DiscoveryBatch("Beauty & Skincare", "vitamin c serum sunscreen face wash", "Beauty", "Beauty & Personal Care"),
            new DiscoveryBatch("Smartwatches & Fitness", "amoled smartwatch fitness band", "Electronics", "Sports & Mobility"),
            new DiscoveryBatch("Laptops & Accessories", "laptop stand wireless mouse ssd", "Computers", "Electronics & Audio"),
            new DiscoveryBatch("Home & Decor", "bedsheet curtains wall lamp cushion", "HomeAndKitchen", "Furniture & Decor"),
            new DiscoveryBatch("Groceries & Pantry", "olive oil dry fruits green tea oats", "Grocery", "Groceries & Essentials"),
            new DiscoveryBatch("TVs & Home Appliances", "smart tv water purifier iron vacuum", "Electronics", "TVs & Appliances"),
            new DiscoveryBatch("Health & Wellness", "whey protein multivitamin omega 3", "HealthPersonalCare", "Health & Wellness"),
            new DiscoveryBatch("Books & Toys", "bestseller self help book educational toy", "Books", "Books, Stationery & Auto")
    );

    private static final List<CuratedDiscoverySeed> DISCOVERY_POOL = buildDiscoveryPool();

    private final AffiliateProductRepository productRepo;
    private final AffiliatePriceService affiliatePriceService;
    private final AmazonCreatorsApiClient creatorsClient;
    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicInteger batchCursor = new AtomicInteger(0);
    private final AtomicLong runCount = new AtomicLong(0);
    private volatile String lastDiscoveryAt = "";
    private volatile String lastDiscoveryBatch = "";
    private volatile String lastDiscoveryTriggeredBy = "";
    private volatile int lastDiscoveryAdded = 0;
    private volatile int lastDiscoveryUpdated = 0;
    private volatile List<String> lastDiscoverySources = List.of();
    private volatile String lastDiscoveryError = "";

    public AffiliateDiscoverySchedulerService(
            AffiliateProductRepository productRepo,
            AffiliatePriceService affiliatePriceService,
            AmazonCreatorsApiClient creatorsClient,
            AppProperties properties,
            ObjectMapper objectMapper
    ) {
        this.productRepo = productRepo;
        this.affiliatePriceService = affiliatePriceService;
        this.creatorsClient = creatorsClient;
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(8))
                .build();
    }

    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    public void onApplicationReady() {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        if (!cfg.isEnabled() || !cfg.isDiscoveryEnabled()) {
            return;
        }
        try {
            // Seed at least one fresh discovery batch on every boot so affiliate products stay populated
            runDiscoveryCycle("startup_auto_sync");
        } catch (Exception e) {
            lastDiscoveryError = e.getMessage() == null ? "Startup discovery failed" : e.getMessage();
            log.warn("Startup affiliate discovery skipped: {}", lastDiscoveryError);
        }
    }

    @Scheduled(cron = "${dzone.affiliate.discovery-cron:0 */15 * * * *}")
    public void scheduledDiscovery() {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        if (!cfg.isEnabled() || !cfg.isDiscoveryEnabled()) {
            return;
        }
        try {
            runDiscoveryCycle("scheduled_15m");
        } catch (Exception e) {
            lastDiscoveryError = e.getMessage() == null ? "Discovery cycle failed" : e.getMessage();
            log.warn("Scheduled 15-min affiliate discovery failed: {}", lastDiscoveryError);
        }
    }

    @Transactional
    public Map<String, Object> runDiscoveryCycle(String triggeredBy) {
        if (!running.compareAndSet(false, true)) {
            return Map.of("ok", false, "reason", "discovery_already_running");
        }
        try {
            int idx = Math.floorMod(batchCursor.getAndIncrement(), BATCHES.size());
            DiscoveryBatch batch = BATCHES.get(idx);
            AppProperties.Affiliate cfg = properties.getAffiliate();
            int maxProducts = Math.max(20, cfg.getMaxAffiliateProducts());

            int added = 0;
            int updated = 0;
            List<String> sourcesUsed = new ArrayList<>();
            List<String> addedTitles = new ArrayList<>();
            List<String> errors = new ArrayList<>();

            // 1. Live Amazon Creators API search (when approved & configured)
            if (creatorsClient.isConfigured()) {
                try {
                    Map<String, Object> amzRes = affiliatePriceService.importAmazonItems(
                            List.of(),
                            batch.keywords(),
                            batch.amazonSearchIndex(),
                            5,
                            "affiliate",
                            batch.dzoneCategory()
                    );
                    int fetched = amzRes.get("fetchedCount") instanceof Number n ? n.intValue() : 0;
                    if (fetched > 0) {
                        added += fetched;
                        sourcesUsed.add("amazon_creators_api");
                    }
                } catch (Exception e) {
                    errors.add("amazon_creators_api: " + e.getMessage());
                    log.debug("Creators API discovery skipped for batch '{}': {}", batch.label(), e.getMessage());
                }
            }

            // 2. Live Flipkart Affiliate Search API (when credentials are configured)
            boolean flipkartReady = isNonBlank(cfg.getFlipkartId()) && isNonBlank(cfg.getFlipkartToken());
            if (flipkartReady) {
                try {
                    int[] fkCounts = discoverFromFlipkartApi(batch, cfg.getFlipkartId(), cfg.getFlipkartToken(), maxProducts, addedTitles);
                    if (fkCounts[0] > 0 || fkCounts[1] > 0) {
                        added += fkCounts[0];
                        updated += fkCounts[1];
                        sourcesUsed.add("flipkart_affiliate_api");
                    }
                } catch (Exception e) {
                    errors.add("flipkart_affiliate_api: " + e.getMessage());
                    log.debug("Flipkart API discovery skipped for batch '{}': {}", batch.label(), e.getMessage());
                }
            }

            // 3. Curated rotating multi-store Amazon + Flipkart + Meesho pool (3 products per batch)
            // Always runs when live APIs haven't supplied Meesho/multi-store items for this batch.
            int poolStart = idx * 3;
            int poolEnd = Math.min(DISCOVERY_POOL.size(), poolStart + 3);
            long currentTotal = productRepo.count();
            int poolAdded = 0;
            int poolUpdated = 0;

            for (int i = poolStart; i < poolEnd; i++) {
                CuratedDiscoverySeed seed = DISCOVERY_POOL.get(i);
                Optional<AffiliateProductEntity> existingOpt = productRepo.findById(seed.id());
                if (existingOpt.isEmpty() && currentTotal >= maxProducts) {
                    continue;
                }
                boolean isNew = existingOpt.isEmpty();
                AffiliateProductEntity entity = existingOpt.orElseGet(AffiliateProductEntity::new);
                if (isNew || (entity.isReferencePrice() && entity.isActive())) {
                    applyDiscoverySeed(entity, seed);
                    productRepo.save(entity);
                    if (isNew) {
                        poolAdded++;
                        currentTotal++;
                        addedTitles.add(seed.title());
                    } else {
                        poolUpdated++;
                    }
                }
            }
            if (poolAdded > 0 || poolUpdated > 0) {
                added += poolAdded;
                updated += poolUpdated;
                sourcesUsed.add("curated_amazon_flipkart_meesho_pool");
            }

            runCount.incrementAndGet();
            lastDiscoveryAt = Instant.now().toString();
            lastDiscoveryBatch = batch.label();
            lastDiscoveryTriggeredBy = triggeredBy;
            lastDiscoveryAdded = added;
            lastDiscoveryUpdated = updated;
            lastDiscoverySources = List.copyOf(sourcesUsed);
            lastDiscoveryError = errors.isEmpty() ? "" : String.join("; ", errors);

            log.info("Affiliate 15-min discovery complete: batch='{}' added={} updated={} sources={} triggeredBy={}",
                    batch.label(), added, updated, sourcesUsed, triggeredBy);

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("batch", batch.label());
            out.put("keywords", batch.keywords());
            out.put("triggeredBy", triggeredBy);
            out.put("added", added);
            out.put("updated", updated);
            out.put("sources", sourcesUsed);
            out.put("addedTitles", addedTitles);
            out.put("totalAffiliateProducts", productRepo.count());
            out.put("ranAt", lastDiscoveryAt);
            if (!errors.isEmpty()) {
                out.put("warnings", errors);
            }
            return out;
        } finally {
            running.set(false);
        }
    }

    public Map<String, Object> getDiscoveryStatus() {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        int nextIdx = Math.floorMod(batchCursor.get(), BATCHES.size());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", cfg.isDiscoveryEnabled());
        m.put("cron", cfg.getDiscoveryCron());
        m.put("intervalLabel", "Every 15 minutes");
        m.put("maxProducts", cfg.getMaxAffiliateProducts());
        m.put("runsCompleted", runCount.get());
        m.put("nextBatch", BATCHES.get(nextIdx).label());
        m.put("poolSize", DISCOVERY_POOL.size());
        m.put("lastRunAt", lastDiscoveryAt);
        m.put("lastBatch", lastDiscoveryBatch);
        m.put("lastTriggeredBy", lastDiscoveryTriggeredBy);
        m.put("lastAdded", lastDiscoveryAdded);
        m.put("lastUpdated", lastDiscoveryUpdated);
        m.put("lastSources", lastDiscoverySources);
        if (!lastDiscoveryError.isEmpty()) {
            m.put("lastError", lastDiscoveryError);
        }
        return m;
    }

    private int[] discoverFromFlipkartApi(
            DiscoveryBatch batch,
            String affid,
            String token,
            int maxProducts,
            List<String> addedTitles
    ) throws Exception {
        String url = "https://affiliate-api.flipkart.net/affiliate/1.0/search.json?query="
                + URLEncoder.encode(batch.keywords(), StandardCharsets.UTF_8)
                + "&resultCount=5";
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(10))
                .header("Fk-Affiliate-Id", affid.trim())
                .header("Fk-Affiliate-Token", token.trim())
                .GET()
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() != 200 || !isNonBlank(resp.body())) {
            return new int[]{0, 0};
        }
        JsonNode productsNode = objectMapper.readTree(resp.body()).path("products");
        if (!productsNode.isArray()) {
            return new int[]{0, 0};
        }
        int added = 0;
        int updated = 0;
        long total = productRepo.count();
        for (JsonNode n : productsNode) {
            JsonNode base = n.path("productBaseInfoV1");
            String fkPid = base.path("productId").asText("").trim();
            String title = base.path("title").asText("").trim();
            if (fkPid.isEmpty() || title.isEmpty()) continue;

            String id = "fk-" + fkPid.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_-]+", "");
            Optional<AffiliateProductEntity> existingOpt = productRepo.findById(id);
            if (existingOpt.isEmpty() && total >= maxProducts) continue;

            double selling = base.path("flipkartSpecialPrice").path("amount").asDouble(
                    base.path("flipkartSellingPrice").path("amount").asDouble(0.0));
            double mrp = base.path("maximumRetailPrice").path("amount").asDouble(selling);
            String imageUrl = base.path("imageUrls").path("400x400").asText(
                    base.path("imageUrls").path("200x200").asText(""));
            String fkUrl = base.path("productUrl").asText("");
            String brand = base.path("productBrand").asText("Flipkart Partner");

            AffiliateProductEntity p = existingOpt.orElseGet(AffiliateProductEntity::new);
            boolean isNew = existingOpt.isEmpty();
            p.setProductId(trunc(id, 128));
            p.setBrand(trunc(brand, 120));
            p.setTitle(trunc(title, 260));
            p.setCategory(trunc(batch.dzoneCategory(), 100));
            p.setSubCategory(trunc(batch.label(), 100));
            p.setDescription(trunc(base.path("productDescription").asText(title), 1500));
            p.setMrp(roundMoney(mrp > 0 ? mrp : selling));
            if (selling > 0) p.setFlipkartPrice(roundMoney(selling));
            p.setFlipkartPid(trunc(fkPid, 64));
            p.setFlipkartDirectUrl(trunc(fkUrl, 600));
            p.setAmazonSearchQuery(trunc(title, 260));
            p.setFlipkartSearchQuery(trunc(title, 260));
            if (isNonBlank(imageUrl)) p.setImageUrl(trunc(imageUrl, 600));
            p.setExtraStoresJson(toJson(List.of(Map.of(
                    "store", "meesho",
                    "label", "Meesho",
                    "price", selling > 0 ? roundMoney(selling * 0.96) : 0,
                    "rating", 4.1
            ))));
            p.setMatchKeywordsJson(toJson(List.of(brand.toLowerCase(Locale.ROOT), fkPid.toLowerCase(Locale.ROOT))));
            p.setReferencePrice(false);
            p.setSource("flipkart_affiliate_api");
            p.setActive(true);
            productRepo.save(p);
            if (isNew) {
                added++;
                total++;
                addedTitles.add(title);
            } else {
                updated++;
            }
        }
        return new int[]{added, updated};
    }

    private void applyDiscoverySeed(AffiliateProductEntity p, CuratedDiscoverySeed s) {
        p.setProductId(trunc(s.id(), 128));
        p.setBrand(trunc(s.brand(), 120));
        p.setTitle(trunc(s.title(), 260));
        p.setCategory(trunc(s.category(), 100));
        p.setSubCategory(trunc(s.subCategory(), 100));
        p.setDescription(trunc(s.description(), 1500));
        p.setMrp(roundMoney(s.mrp()));
        p.setAmazonPrice(roundMoney(s.amazonPrice()));
        p.setFlipkartPrice(roundMoney(s.flipkartPrice()));
        p.setAmazonRating(s.amazonRating());
        p.setFlipkartRating(s.flipkartRating());
        p.setImageUrl(trunc(s.imageUrl(), 600));
        p.setAmazonSearchQuery(trunc(s.query(), 260));
        p.setFlipkartSearchQuery(trunc(s.query(), 260));
        if (isNonBlank(s.flipkartDirectUrl())) {
            p.setFlipkartDirectUrl(trunc(s.flipkartDirectUrl(), 600));
        }
        Map<String, Object> meeshoEntry = new LinkedHashMap<>();
        meeshoEntry.put("store", "meesho");
        meeshoEntry.put("label", "Meesho");
        meeshoEntry.put("price", roundMoney(s.meeshoPrice()));
        meeshoEntry.put("rating", s.meeshoRating());
        if (isNonBlank(s.meeshoUrl())) {
            meeshoEntry.put("url", trunc(s.meeshoUrl(), 600));
        }
        p.setExtraStoresJson(toJson(List.of(meeshoEntry)));
        p.setHighlightsJson(toJson(s.highlights()));
        p.setMatchKeywordsJson(toJson(s.keywords()));
        p.setReferencePrice(true);
        p.setSource("scheduled_discovery_catalog");
        p.setActive(true);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "[]";
        }
    }

    private static boolean isNonBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static double roundMoney(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static String trunc(String s, int max) {
        if (s == null) return "";
        String t = s.trim();
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static CuratedDiscoverySeed item(
            String id, String brand, String title, String category, String subCategory, String desc,
            double mrp, double amz, double fk, double meesho, double amzR, double fkR, double meeshoR,
            String img, String query, List<String> highlights, List<String> keywords
    ) {
        return new CuratedDiscoverySeed(id, brand, title, category, subCategory, desc,
                mrp, amz, fk, meesho, amzR, fkR, meeshoR, img, query, highlights, keywords, "", "");
    }

    private static CuratedDiscoverySeed itemWithUrls(
            String id, String brand, String title, String category, String subCategory, String desc,
            double mrp, double amz, double fk, double meesho, double amzR, double fkR, double meeshoR,
            String img, String query, List<String> highlights, List<String> keywords,
            String flipkartDirectUrl, String meeshoUrl
    ) {
        return new CuratedDiscoverySeed(id, brand, title, category, subCategory, desc,
                mrp, amz, fk, meesho, amzR, fkR, meeshoR, img, query, highlights, keywords,
                flipkartDirectUrl, meeshoUrl);
    }

    private static List<CuratedDiscoverySeed> buildDiscoveryPool() {
        return List.of(
                // Batch 0: Smartphones
                item("disc-mob-nordce4", "OnePlus", "OnePlus Nord CE4 5G (8GB/128GB)", "Mobiles & Tablets", "5G Smartphone",
                        "Snapdragon 7 Gen 3, 120Hz AMOLED display, 5500mAh battery with 100W SUPERVOOC charging.",
                        24999, 21999, 22499, 21799, 4.3, 4.4, 4.0,
                        "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=640&q=80",
                        "OnePlus Nord CE4 5G 128GB",
                        List.of("100W Fast Charge", "5500mAh", "120Hz AMOLED"),
                        List.of("oneplus nord", "5g smartphone", "ce4")),
                item("disc-mob-redminote13", "Redmi", "Redmi Note 13 Pro 5G (8GB/256GB)", "Mobiles & Tablets", "5G Smartphone",
                        "200MP OIS camera, 1.5K AMOLED display, Snapdragon 7s Gen 2 & 67W turbo charging.",
                        28999, 22999, 22499, 21999, 4.2, 4.3, 4.0,
                        "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=640&q=80",
                        "Redmi Note 13 Pro 5G 256GB",
                        List.of("200MP Camera", "67W Charge", "1.5K AMOLED"),
                        List.of("redmi note 13", "5g phone")),
                item("disc-mob-motorola-g85", "Motorola", "Motorola G85 5G (8GB/128GB, Curved pOLED)", "Mobiles & Tablets", "5G Smartphone",
                        "3D curved 120Hz pOLED screen, 50MP Sony LYTIA 600 OIS camera & clean Android.",
                        20999, 17999, 17499, 17299, 4.3, 4.4, 4.1,
                        "https://images.unsplash.com/photo-1565849904461-04a58ad377e0?auto=format&fit=crop&w=640&q=80",
                        "Motorola G85 5G 128GB",
                        List.of("Curved pOLED", "Sony OIS", "Clean UI"),
                        List.of("motorola g85", "moto 5g")),

                // Batch 1: Audio & Headphones
                item("disc-aud-oneplusbuds3", "OnePlus", "OnePlus Buds 3 TWS (49dB ANC)", "Electronics & Audio", "TWS Earbuds",
                        "Dual dynamic drivers, 49dB adaptive noise cancellation & 44-hour battery backup.",
                        6499, 4999, 5199, 4799, 4.4, 4.4, 4.1,
                        "https://images.unsplash.com/photo-1606220588913-b3aacb4d2f46?auto=format&fit=crop&w=640&q=80",
                        "OnePlus Buds 3 ANC Earbuds",
                        List.of("49dB ANC", "Dual Drivers", "44H Playtime"),
                        List.of("oneplus buds", "anc earbuds")),
                item("disc-aud-jbltune770", "JBL", "JBL Tune 770NC Adaptive Noise Cancelling Headphones", "Electronics & Audio", "Over-Ear Headphones",
                        "70-hour battery life, multipoint Bluetooth 5.3, JBL Pure Bass & lightweight folding design.",
                        9999, 5999, 6299, 5899, 4.4, 4.3, 4.0,
                        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=640&q=80",
                        "JBL Tune 770NC Headphones",
                        List.of("70H Battery", "Adaptive ANC", "Pure Bass"),
                        List.of("jbl tune", "headphones", "770nc")),
                item("disc-aud-boatstone", "boAt", "boAt Stone 650 10W Bluetooth Speaker", "Electronics & Audio", "Bluetooth Speaker",
                        "IPX5 splash-resistant rugged portable speaker with stereo sound & 7-hour playtime.",
                        4990, 1799, 1699, 1549, 4.2, 4.2, 4.1,
                        "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=640&q=80",
                        "boAt Stone 650 Bluetooth Speaker",
                        List.of("10W Stereo", "IPX5", "Portable"),
                        List.of("boat stone", "bluetooth speaker")),

                // Batch 2: Ethnic & Fashion (Meesho star category!)
                itemWithUrls("disc-fash-anarkali", "Libas", "Women's Cotton Printed Anarkali Kurta Set with Dupatta", "Apparel & Fashion", "Ethnic Wear",
                        "Breathable pure cotton flared Anarkali kurta paired with matching palazzo and printed dupatta.",
                        2799, 1199, 1099, 749, 4.2, 4.3, 4.3,
                        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=640&q=80",
                        "Cotton Printed Anarkali Kurta Set Dupatta",
                        List.of("Pure Cotton", "3-Piece Set", "Festive Ready"),
                        List.of("anarkali kurta", "ethnic wear", "meesho fashion"),
                        "",
                        "https://www.meesho.com/women-floral-printed-cotton-anarkali-kurta-pant-dupatta-set-vneck-34-sleeves-ethnic-wear-for-women/p/gnh4rj"),
                item("disc-fash-linen-shirt", "Allen Solly", "Men's Slim Fit Cotton Linen Casual Shirt", "Apparel & Fashion", "Men's Casual Shirt",
                        "Crisp breathable cotton-linen blend shirt suited for summer office and weekend outings.",
                        2299, 1299, 1199, 649, 4.2, 4.2, 4.1,
                        "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=640&q=80",
                        "Men Slim Fit Cotton Linen Casual Shirt",
                        List.of("Cotton Linen", "Breathable", "Slim Fit"),
                        List.of("linen shirt", "mens shirt")),
                itemWithUrls("disc-fash-saree", "Kanchipuram Weave", "Soft Silk Zari Woven Festive Saree with Blouse Piece", "Apparel & Fashion", "Sarees",
                        "Rich zari border festive soft silk saree with lightweight drape and unstitched contrast blouse.",
                        3999, 1499, 1349, 899, 4.1, 4.2, 4.3,
                        "https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=640&q=80",
                        "Soft Silk Zari Woven Festive Saree",
                        List.of("Zari Border", "Blouse Included", "Festive"),
                        List.of("silk saree", "festive saree"),
                        "",
                        "https://www.meesho.com/royal-jacquard-zari-weave-soft-silk-saree-party-festive-wear/p/gkzl0z"),

                // Batch 3: Kitchen Appliances
                item("disc-kit-airfryer", "Philips", "Philips HD9200/90 Rapid Air Digital Air Fryer (4.1L)", "Home & Kitchen", "Air Fryer",
                        "Fry, bake, grill & roast with up to 90% less fat using Rapid Air technology.",
                        9995, 6499, 6799, 6299, 4.4, 4.4, 4.0,
                        "https://images.unsplash.com/photo-1585515320310-259814833e62?auto=format&fit=crop&w=640&q=80",
                        "Philips 4.1L Air Fryer HD9200",
                        List.of("4.1L Capacity", "90% Less Fat", "1400W"),
                        List.of("philips air fryer", "air fryer")),
                item("disc-kit-kettle", "Pigeon", "Pigeon Amaze Plus Electric Kettle (1.5L Stainless Steel)", "Home & Kitchen", "Electric Kettle",
                        "1500W fast-boil stainless steel kettle with auto cut-off and cool-touch handle.",
                        1245, 599, 579, 499, 4.2, 4.3, 4.2,
                        "https://images.unsplash.com/photo-1594213114663-d94db9b8b06c?auto=format&fit=crop&w=640&q=80",
                        "Pigeon 1.5L Electric Kettle Stainless Steel",
                        List.of("1500W Boil", "Auto Shut-Off", "1.5 Litre"),
                        List.of("electric kettle", "pigeon kettle")),
                item("disc-kit-bottle", "Milton", "Milton Thermosteel Flip Lid Flask (1000 ml)", "Home & Kitchen", "Insulated Flask",
                        "24-hour hot/cold vacuum insulated stainless steel flask with leak-proof flip lid.",
                        1350, 949, 899, 779, 4.4, 4.4, 4.1,
                        "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=640&q=80",
                        "Milton Thermosteel 1000ml Flask",
                        List.of("24H Hot/Cold", "BPA Free", "1 Litre"),
                        List.of("milton flask", "thermosteel")),

                // Batch 4: Beauty & Skincare
                item("disc-bea-sunscreen", "The Derma Co", "The Derma Co 1% Hyaluronic Sunscreen Aqua Gel SPF 50", "Beauty & Personal Care", "Sunscreen",
                        "Lightweight, non-greasy PA++++ broad-spectrum gel sunscreen with zero white cast.",
                        499, 399, 389, 359, 4.3, 4.3, 4.1,
                        "https://images.unsplash.com/photo-1556228578-8c89e6adf883?auto=format&fit=crop&w=640&q=80",
                        "Derma Co 1% Hyaluronic Sunscreen SPF 50",
                        List.of("SPF 50 PA++++", "Zero White Cast", "50g"),
                        List.of("sunscreen", "derma co")),
                item("disc-bea-vitc", "Plum", "Plum 15% Vitamin C Glow Face Serum (30 ml)", "Beauty & Personal Care", "Face Serum",
                        "Brightens dull skin, fades dark spots & boosts radiance with Mandarin extract.",
                        790, 549, 529, 489, 4.2, 4.3, 4.0,
                        "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=640&q=80",
                        "Plum 15% Vitamin C Face Serum 30ml",
                        List.of("15% Vit C", "Fragrance Free", "30ml"),
                        List.of("vitamin c serum", "plum serum")),
                item("disc-bea-facewash", "Cetaphil", "Cetaphil Gentle Skin Cleanser (250 ml)", "Beauty & Personal Care", "Cleanser",
                        "Dermatologist-recommended hydrating non-foaming daily cleanser for sensitive skin.",
                        499, 429, 419, 399, 4.5, 4.5, 4.2,
                        "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=640&q=80",
                        "Cetaphil Gentle Skin Cleanser 250ml",
                        List.of("Sensitive Skin", "Soap Free", "250ml"),
                        List.of("cetaphil", "face cleanser")),

                // Batch 5: Smartwatches & Fitness
                item("disc-fit-amazfit", "Amazfit", "Amazfit Active 1.75\" AMOLED Smartwatch with GPS", "Sports & Mobility", "Smartwatch",
                        "Built-in GPS, 14-day battery, Bluetooth calling, AI readiness & 120+ sports modes.",
                        12999, 8999, 9299, 8899, 4.4, 4.3, 4.0,
                        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=640&q=80",
                        "Amazfit Active AMOLED GPS Smartwatch",
                        List.of("Built-in GPS", "14-Day Battery", "AMOLED"),
                        List.of("amazfit", "smartwatch")),
                item("disc-fit-yogamat", "Boldfit", "Boldfit Non-Slip NBR Yoga Mat (6mm with Carry Strap)", "Sports & Mobility", "Fitness Gear",
                        "High-density sweat-resistant cushioning mat for yoga, pilates, stretching & home workouts.",
                        1499, 499, 479, 349, 4.3, 4.2, 4.2,
                        "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=640&q=80",
                        "Boldfit 6mm Yoga Mat Non Slip",
                        List.of("6mm Cushion", "Non-Slip", "Carry Strap"),
                        List.of("yoga mat", "boldfit")),
                item("disc-fit-dumbbells", "Kore", "Kore PVC 16 Kg Adjustable Dumbbell Set", "Sports & Mobility", "Strength Training",
                        "Home gym combo with ergonomic non-slip rods, locks and durable weight plates.",
                        1999, 1099, 999, 849, 4.1, 4.1, 4.0,
                        "https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=640&q=80",
                        "Kore 16 Kg Adjustable Dumbbell Set",
                        List.of("16 Kg Total", "Home Gym", "Locks Included"),
                        List.of("dumbbell set", "home gym")),

                // Batch 6: Laptops & Accessories
                item("disc-tech-logi-mouse", "Logitech", "Logitech MX Master 3S Wireless Performance Mouse", "Electronics & Audio", "Computer Accessory",
                        "8K DPI any-surface tracking, quiet clicks, MagSpeed scroll & multi-device USB-C.",
                        12495, 8495, 8799, 8399, 4.7, 4.6, 4.1,
                        "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=640&q=80",
                        "Logitech MX Master 3S Wireless Mouse",
                        List.of("8000 DPI", "Quiet Click", "USB-C"),
                        List.of("logitech mouse", "mx master")),
                item("disc-tech-ssd", "Crucial", "Crucial X9 1TB Portable External SSD (1050 MB/s)", "Electronics & Audio", "Storage",
                        "Pocket-sized USB 3.2 Gen 2 SSD for fast backups across laptops, phones & consoles.",
                        10500, 6799, 6999, 6699, 4.5, 4.5, 4.1,
                        "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=640&q=80",
                        "Crucial X9 1TB Portable SSD",
                        List.of("1TB NVMe", "1050 MB/s", "Shockproof"),
                        List.of("portable ssd", "1tb ssd")),
                item("disc-tech-stand", "Portronics", "Portronics My Buddy K Foldable Aluminium Laptop Stand", "Electronics & Audio", "Desk Accessory",
                        "6-level ergonomic height adjustment with open airflow cooling and travel pouch.",
                        1499, 549, 499, 349, 4.3, 4.3, 4.2,
                        "https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?auto=format&fit=crop&w=640&q=80",
                        "Foldable Aluminium Laptop Stand",
                        List.of("Aluminium", "6 Angles", "Foldable"),
                        List.of("laptop stand", "portronics")),

                // Batch 7: Home & Decor
                item("disc-home-bedsheet", "Solimo", "100% Cotton King Size Bedsheet with 2 Pillow Covers (210 TC)", "Furniture & Decor", "Bedding",
                        "Breathable fade-resistant combed cotton double bedsheet ideal for year-round comfort.",
                        1999, 899, 849, 549, 4.3, 4.2, 4.3,
                        "https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=640&q=80",
                        "100% Cotton King Size Bedsheet 2 Pillow Covers",
                        List.of("100% Cotton", "King Size", "2 Pillow Covers"),
                        List.of("cotton bedsheet", "king bedsheet")),
                item("disc-home-lamp", "Philips", "Philips LED Rechargeable Study Table Lamp (EyeComfort)", "Furniture & Decor", "Lighting",
                        "Flicker-free 3-level dimming desk lamp with flexible gooseneck and USB charging.",
                        1699, 999, 949, 749, 4.4, 4.3, 4.1,
                        "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=640&q=80",
                        "Philips LED Rechargeable Study Table Lamp",
                        List.of("EyeComfort", "3-Step Dim", "Rechargeable"),
                        List.of("study lamp", "table lamp")),
                item("disc-home-curtains", "Story@Home", "Blackout Eyelet Window Curtains (Set of 2, 5 Feet)", "Furniture & Decor", "Curtains",
                        "Thermal-insulated room darkening curtains blocking harsh sunlight and street glare.",
                        1799, 799, 749, 499, 4.2, 4.1, 4.2,
                        "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=640&q=80",
                        "Blackout Eyelet Window Curtains Set of 2",
                        List.of("Blackout Fabric", "Set of 2", "5 Feet"),
                        List.of("window curtains", "blackout curtains")),

                // Batch 8: Groceries & Pantry
                item("disc-groc-almonds", "Happilo", "Happilo 100% Natural Californian Almonds (500 g)", "Groceries & Essentials", "Dry Fruits",
                        "Crunchy premium raw almonds rich in Vitamin E, protein & heart-healthy fats.",
                        699, 449, 429, 399, 4.4, 4.4, 4.1,
                        "https://images.unsplash.com/photo-1508061253366-f7da158b6d46?auto=format&fit=crop&w=640&q=80",
                        "Happilo Californian Almonds 500g",
                        List.of("500g Pack", "Non-GMO", "High Protein"),
                        List.of("almonds", "dry fruits")),
                item("disc-groc-oats", "Quaker", "Quaker Wholegrain Rolled Oats (1.5 kg Value Pack)", "Groceries & Essentials", "Breakfast",
                        "100% wholegrain heart-healthy oats rich in soluble fibre for quick breakfasts.",
                        349, 259, 249, 239, 4.5, 4.5, 4.2,
                        "https://images.unsplash.com/photo-1517673132405-a56a62b18caf?auto=format&fit=crop&w=640&q=80",
                        "Quaker Oats 1.5kg Pack",
                        List.of("1.5 Kg", "High Fibre", "Wholegrain"),
                        List.of("quaker oats", "oats")),
                item("disc-groc-greentea", "Lipton", "Lipton Honey Lemon Green Tea Bags (100 Bags)", "Groceries & Essentials", "Beverages",
                        "Refreshing zero-calorie catechin-rich green tea infused with honey & lemon notes.",
                        640, 449, 429, 409, 4.5, 4.4, 4.2,
                        "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=640&q=80",
                        "Lipton Honey Lemon Green Tea 100 Bags",
                        List.of("100 Tea Bags", "Zero Calorie", "Refreshing"),
                        List.of("green tea", "lipton")),

                // Batch 9: TVs & Appliances
                item("disc-app-purifier", "Aquaguard", "Aquaguard Sure Delight NXT RO+UV Water Purifier", "TVs & Appliances", "Water Purifier",
                        "6-stage purification with Taste Adjuster suitable for borewell, tanker & municipal water.",
                        14000, 8999, 8799, 8699, 4.2, 4.2, 4.0,
                        "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=640&q=80",
                        "Aquaguard RO UV Water Purifier",
                        List.of("RO + UV", "6-Stage Filter", "6L Tank"),
                        List.of("water purifier", "aquaguard")),
                item("disc-app-vacuum", "Eureka Forbes", "Eureka Forbes Quick Clean DX Dry Vacuum Cleaner (1200W)", "TVs & Appliances", "Vacuum Cleaner",
                        "Powerful 1200W suction, automatic cord winder, reusable dust bag & floor attachments.",
                        4499, 2999, 2899, 2799, 4.2, 4.3, 4.0,
                        "https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=640&q=80",
                        "Eureka Forbes Quick Clean DX 1200W Vacuum",
                        List.of("1200W Suction", "Dust Bag Full Ind.", "Compact"),
                        List.of("vacuum cleaner", "eureka forbes")),
                item("disc-app-iron", "Bajaj", "Bajaj DX-6 1000W Non-Stick Dry Iron", "TVs & Appliances", "Dry Iron",
                        "Anti-bacterial German non-stick soleplate with 360-degree swivel cord and thermal fuse.",
                        1199, 649, 619, 549, 4.3, 4.3, 4.1,
                        "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?auto=format&fit=crop&w=640&q=80",
                        "Bajaj DX-6 1000W Dry Iron",
                        List.of("1000W Fast Heat", "Non-Stick", "2 Yr Warranty"),
                        List.of("dry iron", "bajaj iron")),

                // Batch 10: Health & Wellness
                item("disc-hlth-whey", "Optimum Nutrition", "ON Gold Standard 100% Whey Protein (907 g)", "Health & Wellness", "Protein",
                        "24g protein, 5.5g BCAAs & 4g glutamine per scoop — Double Rich Chocolate.",
                        3899, 3199, 3299, 3149, 4.5, 4.5, 4.1,
                        "https://images.unsplash.com/photo-1579722821273-0f6c7d44362f?auto=format&fit=crop&w=640&q=80",
                        "ON Gold Standard 100% Whey 907g",
                        List.of("24g Protein", "5.5g BCAA", "Informed Choice"),
                        List.of("whey protein", "optimum nutrition")),
                item("disc-hlth-omega3", "Carbamide Forte", "Carbamide Forte Triple Strength Omega 3 Fish Oil (60 Caps)", "Health & Wellness", "Supplements",
                        "1400mg Omega-3 with EPA & DHA for joint, heart, eye and brain wellness.",
                        899, 499, 479, 419, 4.3, 4.3, 4.1,
                        "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=640&q=80",
                        "Carbamide Forte Omega 3 Fish Oil 60 Capsules",
                        List.of("1400mg EPA/DHA", "Burp-Less", "60 Caps"),
                        List.of("omega 3", "fish oil")),
                item("disc-hlth-multi", "MuscleBlaze", "MuscleBlaze MB-Vite Daily Multivitamin (60 Tablets)", "Health & Wellness", "Vitamins",
                        "51 ingredients with 6 blends for energy, immunity, digestion & active recovery.",
                        999, 549, 529, 469, 4.3, 4.4, 4.1,
                        "https://images.unsplash.com/photo-1550572017-edd951aa8f72?auto=format&fit=crop&w=640&q=80",
                        "MuscleBlaze MB-Vite Multivitamin 60 Tablets",
                        List.of("51 Nutrients", "Immunity", "60 Tabs"),
                        List.of("multivitamin", "muscleblaze")),

                // Batch 11: Books & Toys
                item("disc-book-psychmoney", "Jaico", "The Psychology of Money by Morgan Housel (Paperback)", "Books, Stationery & Auto", "Bestseller Book",
                        "Timeless lessons on wealth, greed, and happiness told through 19 short stories.",
                        399, 279, 269, 199, 4.7, 4.6, 4.3,
                        "https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=640&q=80",
                        "The Psychology of Money Morgan Housel Paperback",
                        List.of("Bestseller", "252 Pages", "Finance"),
                        List.of("psychology of money", "morgan housel")),
                item("disc-book-deepwork", "Hachette", "Deep Work by Cal Newport (Paperback)", "Books, Stationery & Auto", "Bestseller Book",
                        "Rules for focused success in a distracted world — practical guide for creators & devs.",
                        499, 329, 319, 239, 4.6, 4.6, 4.2,
                        "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=640&q=80",
                        "Deep Work Cal Newport Paperback",
                        List.of("Focus Guide", "304 Pages", "Productivity"),
                        List.of("deep work", "cal newport")),
                item("disc-toy-blocks", "Funskool", "Creative Magnetic Building Tiles Set (42 Pieces)", "Toys & Baby Care", "STEM Toy",
                        "BPA-free colorful magnetic 3D tiles promoting spatial thinking and screen-free play.",
                        1999, 1199, 1099, 699, 4.4, 4.3, 4.3,
                        "https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=640&q=80",
                        "Magnetic Building Tiles Set 42 Pieces STEM Toy",
                        List.of("42 Pieces", "BPA Free", "Ages 3+"),
                        List.of("magnetic tiles", "stem toy"))
        );
    }
}
