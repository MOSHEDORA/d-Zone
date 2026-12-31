package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.AffiliateProductEntity;
import com.dzone.app.model.CatalogItemEntity;
import com.dzone.app.model.PriceDropAlertEntity;
import com.dzone.app.model.PriceHistorySnapshotEntity;
import com.dzone.app.repository.AffiliateProductRepository;
import com.dzone.app.repository.CatalogItemRepository;
import com.dzone.app.repository.PriceDropAlertRepository;
import com.dzone.app.repository.PriceHistorySnapshotRepository;
import com.dzone.app.security.AuthUserPrincipal;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class AffiliatePriceService {

    private static final Logger log = LoggerFactory.getLogger(AffiliatePriceService.class);
    private static final DateTimeFormatter DISPLAY_DATE = DateTimeFormatter.ofPattern("MMM dd", Locale.ENGLISH);
    private static final Set<String> VALID_CHANNELS = Set.of("browser", "email", "whatsapp");

    private final AffiliateProductRepository productRepo;
    private final CatalogItemRepository catalogItemRepo;
    private final PriceHistorySnapshotRepository snapshotRepo;
    private final PriceDropAlertRepository alertRepo;
    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final AmazonCreatorsApiClient creatorsClient;
    private final HttpClient httpClient;

    public AffiliatePriceService(
            AffiliateProductRepository productRepo,
            CatalogItemRepository catalogItemRepo,
            PriceHistorySnapshotRepository snapshotRepo,
            PriceDropAlertRepository alertRepo,
            AppProperties properties,
            ObjectMapper objectMapper,
            AmazonCreatorsApiClient creatorsClient
    ) {
        this.productRepo = productRepo;
        this.catalogItemRepo = catalogItemRepo;
        this.snapshotRepo = snapshotRepo;
        this.alertRepo = alertRepo;
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.creatorsClient = creatorsClient;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(6))
                .build();
    }

    @PostConstruct
    public void initSeedData() {
        try {
            if (productRepo.count() == 0) {
                List<AffiliateProductEntity> seeded = buildSeedCatalog();
                productRepo.saveAll(seeded);
                LocalDate today = LocalDate.now();
                for (AffiliateProductEntity p : seeded) {
                    recordProductSnapshots(p, today, "", "seeded_reference");
                }
                log.info("Seeded {} multi-store affiliate reference products with initial daily snapshots.", seeded.size());
            }
        } catch (Exception e) {
            log.warn("Skipped affiliate seed initialization: {}", e.getMessage());
        }
    }

    public List<Map<String, Object>> listProducts(String category, String query) {
        List<AffiliateProductEntity> items = (category != null && !category.isBlank() && !"all".equalsIgnoreCase(category.trim()))
                ? productRepo.findByActiveTrueAndCategoryIgnoreCaseOrderByTitleAsc(category.trim())
                : productRepo.findByActiveTrueOrderByCategoryAscTitleAsc();

        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        List<Map<String, Object>> out = new ArrayList<>();
        for (AffiliateProductEntity p : items) {
            if (!q.isEmpty()) {
                String hay = (p.getBrand() + " " + p.getTitle() + " " + p.getCategory() + " "
                        + p.getSubCategory() + " " + p.getDescription() + " " + p.getMatchKeywordsJson())
                        .toLowerCase(Locale.ROOT);
                if (!hay.contains(q)) continue;
            }
            out.add(toProductDto(p));
        }
        return out;
    }

    public Map<String, Object> getProduct(String productId) {
        AffiliateProductEntity p = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Affiliate product not found."));
        return toProductDto(p);
    }

    public Map<String, Object> getStatus() {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        boolean amazonCreatorsReady = creatorsClient.isConfigured();
        boolean amazonPaapiReady = isNonBlank(cfg.getAmazonAccessKey()) && isNonBlank(cfg.getAmazonSecretKey());
        boolean flipkartApiReady = isNonBlank(cfg.getFlipkartId()) && isNonBlank(cfg.getFlipkartToken());
        boolean cuelinksReady = isNonBlank(cfg.getCuelinksToken()) || isNonBlank(cfg.getCuelinksChannelId());
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("enabled", cfg.isEnabled());
        status.put("refreshEnabled", cfg.isRefreshEnabled());
        status.put("amazonTagConfigured", isNonBlank(cfg.getAmazonTag()));
        status.put("amazonCreatorsConfigured", amazonCreatorsReady);
        status.put("amazonCreatorsVersion", creatorsClient.getEffectiveVersion());
        status.put("amazonMarketplace", creatorsClient.getEffectiveMarketplace());
        status.put("amazonPaapiConfigured", amazonPaapiReady);
        status.put("flipkartAffiliateIdConfigured", isNonBlank(cfg.getFlipkartId()));
        status.put("flipkartApiConfigured", flipkartApiReady);
        status.put("cuelinksConfigured", cuelinksReady);
        status.put("earnkaroConfigured", isNonBlank(cfg.getEarnkaroId()));
        status.put("supportedPrograms", listPrograms().size());
        status.put("productCount", productRepo.count());
        status.put("snapshotCount", snapshotRepo.count());
        status.put("activeAlertCount", alertRepo.findByStatus("active").size());
        status.put("triggeredAlertCount", alertRepo.findByStatus("triggered").size());
        return status;
    }

    private static final Map<String, String> STORE_ALLOWED_HOSTS = Map.ofEntries(
            Map.entry("amazon", "amazon.in"),
            Map.entry("flipkart", "flipkart.com"),
            Map.entry("meesho", "meesho.com"),
            Map.entry("myntra", "myntra.com"),
            Map.entry("croma", "croma.com"),
            Map.entry("ajio", "ajio.com"),
            Map.entry("bigbasket", "bigbasket.com"),
            Map.entry("nykaa", "nykaa.com"),
            Map.entry("tatacliq", "tatacliq.com"),
            Map.entry("jiomart", "jiomart.com")
    );

    public List<Map<String, Object>> listPrograms() {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        boolean cuelinksChannel = isNonBlank(cfg.getCuelinksChannelId());
        boolean earnkaro = isNonBlank(cfg.getEarnkaroId());
        boolean amazonLiveReady = creatorsClient.isConfigured()
                || (isNonBlank(cfg.getAmazonAccessKey()) && isNonBlank(cfg.getAmazonSecretKey()));
        return List.of(
                programEntry("amazon", "Amazon India", "Amazon Associates", isNonBlank(cfg.getAmazonTag()) ? "direct_program" : "pending_credentials", amazonLiveReady, "AMAZON_CREATORS_CREDENTIAL_ID, AMAZON_CREATORS_CREDENTIAL_SECRET"),
                programEntry("flipkart", "Flipkart", "Flipkart Affiliate", isNonBlank(cfg.getFlipkartId()) ? "direct_program" : "pending_credentials", isNonBlank(cfg.getFlipkartToken()), "FLIPKART_AFFILIATE_ID"),
                programEntry("meesho", "Meesho", "Meesho / Affiliate Network", isNonBlank(cfg.getMeeshoPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "MEESHO_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("myntra", "Myntra", "Myntra / Affiliate Network", isNonBlank(cfg.getMyntraPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "MYNTRA_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("croma", "Croma", "Croma / Affiliate Network", isNonBlank(cfg.getCromaPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "CROMA_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("ajio", "AJIO", "AJIO / Affiliate Network", isNonBlank(cfg.getAjioPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "AJIO_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("bigbasket", "BigBasket", "BigBasket / Affiliate Network", isNonBlank(cfg.getBigbasketPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "BIGBASKET_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("nykaa", "Nykaa", "Nykaa / Affiliate Network", isNonBlank(cfg.getNykaaPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "NYKAA_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("tatacliq", "Tata CLiQ", "Tata CLiQ / Affiliate Network", isNonBlank(cfg.getTatacliqPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "TATACLIQ_AFFILIATE_ID or CUELINKS_CHANNEL_ID"),
                programEntry("jiomart", "JioMart", "JioMart / Affiliate Network", isNonBlank(cfg.getJiomartPartnerId()) ? "direct_program" : (cuelinksChannel ? "cuelinks_network" : (earnkaro ? "earnkaro_network" : "pending_credentials")), false, "JIOMART_AFFILIATE_ID or CUELINKS_CHANNEL_ID")
        );
    }

    private Map<String, Object> programEntry(String id, String name, String network, String mode, boolean liveApi, String envHint) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("store", id);
        m.put("name", name);
        m.put("network", network);
        m.put("mode", mode);
        m.put("liveApiReady", liveApi);
        m.put("configured", !"pending_credentials".equals(mode));
        m.put("envHint", envHint);
        m.put("redirectPath", "/api/affiliate/go/" + id);
        return m;
    }

    public Map<String, Object> resolveAffiliateRedirect(String storeRaw, String queryRaw, String productId, String directUrlRaw) {
        String store = storeRaw == null ? "" : storeRaw.trim().toLowerCase(Locale.ROOT);
        String allowedHost = STORE_ALLOWED_HOSTS.get(store);
        if (allowedHost == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported affiliate store: " + store);
        }

        AppProperties.Affiliate cfg = properties.getAffiliate();
        String query = queryRaw == null ? "" : queryRaw.trim();
        if (query.isEmpty() && isNonBlank(productId)) {
            query = productRepo.findById(productId.trim())
                    .map(p -> isNonBlank(p.getAmazonSearchQuery()) ? p.getAmazonSearchQuery() : p.getTitle())
                    .orElse("");
        }
        if (query.isEmpty()) query = "best deals";

        String encodedQ = URLEncoder.encode(query, StandardCharsets.UTF_8);
        String slug = query.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        String targetUrl = sanitizeStoreUrl(directUrlRaw, allowedHost);
        String mode = "tagged_search";
        String partnerTag = "";

        if (targetUrl.isEmpty()) {
            switch (store) {
                case "amazon" -> {
                    partnerTag = firstNonBlank(cfg.getAmazonTag(), "doraapps777-21");
                    targetUrl = "https://www.amazon.in/s?k=" + encodedQ + "&tag=" + URLEncoder.encode(partnerTag, StandardCharsets.UTF_8) + "&ref=dzone_aff";
                    mode = "direct_program";
                }
                case "flipkart" -> {
                    partnerTag = firstNonBlank(cfg.getFlipkartId(), "dzone");
                    targetUrl = "https://www.flipkart.com/search?q=" + encodedQ + "&affid=" + URLEncoder.encode(partnerTag, StandardCharsets.UTF_8) + "&affExtParam1=dzone";
                    mode = "direct_program";
                }
                case "meesho" -> {
                    partnerTag = cfg.getMeeshoPartnerId();
                    targetUrl = "https://www.meesho.com/search?q=" + encodedQ;
                }
                case "myntra" -> {
                    partnerTag = cfg.getMyntraPartnerId();
                    targetUrl = "https://www.myntra.com/" + (slug.isEmpty() ? "fashion" : slug) + "?rawQuery=" + encodedQ;
                }
                case "croma" -> {
                    partnerTag = cfg.getCromaPartnerId();
                    targetUrl = "https://www.croma.com/searchB?q=" + encodedQ + "%3Arelevance&text=" + encodedQ;
                }
                case "ajio" -> {
                    partnerTag = cfg.getAjioPartnerId();
                    targetUrl = "https://www.ajio.com/search/?text=" + encodedQ;
                }
                case "bigbasket" -> {
                    partnerTag = cfg.getBigbasketPartnerId();
                    targetUrl = "https://www.bigbasket.com/ps/?q=" + encodedQ;
                }
                case "nykaa" -> {
                    partnerTag = cfg.getNykaaPartnerId();
                    targetUrl = "https://www.nykaa.com/search/result/?q=" + encodedQ;
                }
                case "tatacliq" -> {
                    partnerTag = cfg.getTatacliqPartnerId();
                    targetUrl = "https://www.tatacliq.com/search/?searchCategory=all&text=" + encodedQ;
                }
                case "jiomart" -> {
                    partnerTag = cfg.getJiomartPartnerId();
                    targetUrl = "https://www.jiomart.com/search/" + encodedQ;
                }
            }
        }

        String finalUrl = targetUrl;
        if (!"amazon".equals(store) && !"flipkart".equals(store)) {
            if (isNonBlank(partnerTag)) {
                String sep = targetUrl.contains("?") ? "&" : "?";
                finalUrl = targetUrl + sep + "aff_id=" + URLEncoder.encode(partnerTag.trim(), StandardCharsets.UTF_8) + "&utm_source=dzone_affiliate&utm_medium=affiliate";
                mode = "direct_program";
            } else if (isNonBlank(cfg.getCuelinksChannelId())) {
                finalUrl = "https://linksredirect.com/?cid=" + URLEncoder.encode(cfg.getCuelinksChannelId().trim(), StandardCharsets.UTF_8)
                        + "&source=linkkit&url=" + URLEncoder.encode(targetUrl, StandardCharsets.UTF_8);
                mode = "cuelinks_network";
            } else {
                String sep = targetUrl.contains("?") ? "&" : "?";
                finalUrl = targetUrl + sep + "utm_source=dzone_affiliate&utm_medium=affiliate&utm_campaign=dzone_" + store;
                if (isNonBlank(cfg.getEarnkaroId())) {
                    finalUrl += "&ek_id=" + URLEncoder.encode(cfg.getEarnkaroId().trim(), StandardCharsets.UTF_8);
                    mode = "earnkaro_network";
                } else {
                    mode = "pending_program_id";
                }
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("store", store);
        out.put("mode", mode);
        out.put("url", finalUrl);
        out.put("query", query);
        return out;
    }

    private String sanitizeStoreUrl(String raw, String allowedHost) {
        if (!isNonBlank(raw)) return "";
        try {
            URI u = URI.create(raw.trim());
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            if (!"https".equals(scheme) && !"http".equals(scheme)) return "";
            if (host.equals(allowedHost) || host.endsWith("." + allowedHost)) {
                return u.toString();
            }
            return "";
        } catch (Exception ignored) {
            return "";
        }
    }

    public Map<String, Object> getPriceHistory(String productId, int requestedDays) {
        int days = Math.max(1, Math.min(365, requestedDays));
        LocalDate fromDate = LocalDate.now().minusDays(days - 1L);
        List<PriceHistorySnapshotEntity> rows =
                snapshotRepo.findByProductIdAndCapturedDateGreaterThanEqualOrderByCapturedDateAsc(productId, fromDate);

        Optional<AffiliateProductEntity> productOpt = productRepo.findById(productId);
        Map<LocalDate, Map<String, PriceHistorySnapshotEntity>> byDate = new TreeMap<>();
        for (PriceHistorySnapshotEntity row : rows) {
            byDate.computeIfAbsent(row.getCapturedDate(), k -> new LinkedHashMap<>())
                    .put(row.getStore().toLowerCase(Locale.ROOT), row);
        }

        List<Map<String, Object>> points = new ArrayList<>();
        boolean hasLiveSource = false;
        double lastAmazon = productOpt.map(AffiliateProductEntity::getAmazonPrice).orElse(0.0);
        double lastFlipkart = productOpt.map(AffiliateProductEntity::getFlipkartPrice).orElse(0.0);

        for (Map.Entry<LocalDate, Map<String, PriceHistorySnapshotEntity>> entry : byDate.entrySet()) {
            LocalDate dt = entry.getKey();
            Map<String, PriceHistorySnapshotEntity> storeMap = entry.getValue();

            PriceHistorySnapshotEntity amzSnap = storeMap.get("amazon");
            PriceHistorySnapshotEntity fkSnap = storeMap.get("flipkart");
            double amz = amzSnap != null ? amzSnap.getPrice() : lastAmazon;
            double fk = fkSnap != null ? fkSnap.getPrice() : lastFlipkart;
            if (amz > 0) lastAmazon = amz;
            if (fk > 0) lastFlipkart = fk;

            double best = Double.MAX_VALUE;
            String event = "";
            for (PriceHistorySnapshotEntity s : storeMap.values()) {
                if (s.getPrice() > 0 && s.getPrice() < best) best = s.getPrice();
                if (event.isEmpty() && isNonBlank(s.getEventLabel())) event = s.getEventLabel();
                if ("live_api".equalsIgnoreCase(s.getSource()) || "admin_override".equalsIgnoreCase(s.getSource())) {
                    hasLiveSource = true;
                }
            }
            if (best == Double.MAX_VALUE) {
                best = Math.min(amz > 0 ? amz : fk, fk > 0 ? fk : amz);
            }

            Map<String, Object> pt = new LinkedHashMap<>();
            pt.put("date", DISPLAY_DATE.format(dt));
            pt.put("isoDate", dt.toString());
            pt.put("amazon", roundMoney(amz));
            pt.put("flipkart", roundMoney(fk));
            pt.put("bestPrice", roundMoney(best));
            if (!event.isEmpty()) pt.put("event", event);
            points.add(pt);
        }

        double currentBest = points.isEmpty()
                ? resolveCurrentBest(productOpt.orElse(null), 0)
                : ((Number) points.get(points.size() - 1).get("bestPrice")).doubleValue();

        Map<String, Object> analysis = computeDealAnalysis(points, currentBest, days);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("productId", productId);
        response.put("days", days);
        response.put("snapshotCount", rows.size());
        response.put("isLiveFeed", points.size() > 2 && hasLiveSource);
        response.put("source", hasLiveSource ? "live_api" : (rows.isEmpty() ? "none" : "seeded_reference"));
        response.put("points", points);
        response.put("analysis", analysis);
        return response;
    }

    @Transactional
    public Map<String, Object> createAlert(Map<String, Object> body, AuthUserPrincipal principal) {
        String productId = str(body.get("productId"), 128);
        if (productId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "productId is required.");
        }
        double targetPrice = dbl(body.get("targetPrice"));
        if (targetPrice <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "targetPrice must be greater than 0.");
        }

        String channel = str(body.get("channel"), 24).toLowerCase(Locale.ROOT);
        if (!VALID_CHANNELS.contains(channel)) channel = "browser";

        String requestedId = str(body.get("id"), 128);
        if (requestedId.isBlank()) requestedId = str(body.get("alertId"), 128);
        String alertId = requestedId.isBlank() ? "alert_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16) : requestedId;

        Optional<AffiliateProductEntity> productOpt = productRepo.findById(productId);
        double currentPrice = dbl(body.get("currentPrice"));
        if (currentPrice <= 0 && productOpt.isPresent()) {
            currentPrice = resolveCurrentBest(productOpt.get(), 0);
        }

        PriceDropAlertEntity entity = alertRepo.findById(alertId).orElseGet(PriceDropAlertEntity::new);
        // Prevent a guest or different user from overwriting someone else's existing alert ID.
        if (entity.getAlertId() != null && !entity.getAlertId().isBlank()) {
            if (isNonBlank(entity.getUserUid())) {
                if (principal == null || !entity.getUserUid().equals(principal.uid())) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot modify another user's price alert.");
                }
            }
        }

        entity.setAlertId(alertId);
        entity.setUserUid(principal != null ? principal.uid() : str(entity.getUserUid(), 128));
        entity.setUserEmail(principal != null && principal.email() != null ? principal.email().trim().toLowerCase(Locale.ROOT) : str(entity.getUserEmail(), 160));
        entity.setProductId(productId);
        entity.setTitle(firstNonBlank(str(body.get("title"), 260), productOpt.map(AffiliateProductEntity::getTitle).orElse(productId)));
        entity.setImageUrl(firstNonBlank(str(body.get("imageUrl"), 600), productOpt.map(AffiliateProductEntity::getImageUrl).orElse("")));
        entity.setCurrentPrice(roundMoney(currentPrice));
        entity.setTargetPrice(roundMoney(targetPrice));
        entity.setAmazonUrl(str(body.get("amazonUrl"), 700));
        entity.setFlipkartUrl(str(body.get("flipkartUrl"), 700));
        entity.setChannel(channel);
        entity.setContact(str(body.get("contact"), 180));
        entity.setStatus("active");
        entity.setTriggeredAt(null);
        entity.setTriggeredPrice(null);

        // Immediately evaluate if current tracked price already meets the target.
        if (productOpt.isPresent()) {
            double best = resolveCurrentBest(productOpt.get(), 0);
            if (best > 0 && best <= targetPrice) {
                entity.setStatus("triggered");
                entity.setTriggeredPrice(roundMoney(best));
                entity.setTriggeredAt(Instant.now());
            }
        }

        PriceDropAlertEntity saved = alertRepo.save(entity);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("alert", toAlertDto(saved));
        return out;
    }

    public List<Map<String, Object>> listAlerts(AuthUserPrincipal principal, boolean isAdmin, String productId) {
        List<PriceDropAlertEntity> rows;
        if (isAdmin) {
            rows = isNonBlank(productId)
                    ? alertRepo.findByProductIdOrderByCreatedAtDesc(productId.trim())
                    : alertRepo.findAllByOrderByCreatedAtDesc();
        } else {
            rows = isNonBlank(productId)
                    ? alertRepo.findByUserUidAndProductIdOrderByCreatedAtDesc(principal.uid(), productId.trim())
                    : alertRepo.findByUserUidOrderByCreatedAtDesc(principal.uid());
        }
        return rows.stream().map(this::toAlertDto).toList();
    }

    @Transactional
    public Map<String, Object> deleteAlert(String alertId, AuthUserPrincipal principal, boolean isAdmin) {
        PriceDropAlertEntity entity = alertRepo.findById(alertId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Price alert not found."));
        boolean isOwner = isNonBlank(entity.getUserUid()) && entity.getUserUid().equals(principal.uid());
        if (!isAdmin && !isOwner) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed to delete this price alert.");
        }
        alertRepo.delete(entity);
        return Map.of("ok", true, "deletedId", alertId);
    }

    @Transactional
    public Map<String, Object> updateProductPrices(
            String productId,
            Double amazonPrice,
            Double flipkartPrice,
            LocalDate capturedDate,
            String eventLabel,
            String source
    ) {
        AffiliateProductEntity p = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Affiliate product not found."));
        if (amazonPrice != null && amazonPrice > 0) p.setAmazonPrice(roundMoney(amazonPrice));
        if (flipkartPrice != null && flipkartPrice > 0) p.setFlipkartPrice(roundMoney(flipkartPrice));
        p.setReferencePrice(false);
        p.setSource(isNonBlank(source) ? source : "admin_override");
        productRepo.save(p);

        LocalDate date = capturedDate != null ? capturedDate : LocalDate.now();
        recordProductSnapshots(p, date, str(eventLabel, 80), p.getSource());
        int triggered = evaluateAndTriggerAlerts(productId);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("product", toProductDto(p));
        out.put("capturedDate", date.toString());
        out.put("triggeredAlerts", triggered);
        return out;
    }

    @Transactional
    public int evaluateAndTriggerAlerts(String onlyProductId) {
        List<PriceDropAlertEntity> activeAlerts = isNonBlank(onlyProductId)
                ? alertRepo.findByProductIdAndStatus(onlyProductId, "active")
                : alertRepo.findByStatus("active");

        int triggered = 0;
        Instant now = Instant.now();
        for (PriceDropAlertEntity alert : activeAlerts) {
            Optional<AffiliateProductEntity> productOpt = productRepo.findById(alert.getProductId());
            if (productOpt.isEmpty()) continue;
            double best = resolveCurrentBest(productOpt.get(), 0);
            if (best > 0) {
                alert.setCurrentPrice(roundMoney(best));
                if (best <= alert.getTargetPrice()) {
                    alert.setStatus("triggered");
                    alert.setTriggeredPrice(roundMoney(best));
                    alert.setTriggeredAt(now);
                    triggered++;
                    log.info("Price alert triggered: alertId={} productId={} best={} target={} channel={}",
                            alert.getAlertId(), alert.getProductId(), best, alert.getTargetPrice(), alert.getChannel());
                }
                alertRepo.save(alert);
            }
        }
        return triggered;
    }

    @Scheduled(cron = "${dzone.affiliate.refresh-cron:0 0 */6 * * *}")
    public void scheduledRefresh() {
        if (!properties.getAffiliate().isEnabled() || !properties.getAffiliate().isRefreshEnabled()) {
            return;
        }
        try {
            refreshPrices("scheduled");
        } catch (Exception e) {
            log.warn("Scheduled affiliate refresh failed: {}", e.getMessage());
        }
    }

    @Transactional
    public Map<String, Object> refreshPrices(String triggeredBy) {
        AppProperties.Affiliate cfg = properties.getAffiliate();
        List<AffiliateProductEntity> products = productRepo.findByActiveTrueOrderByCategoryAscTitleAsc();
        LocalDate today = LocalDate.now();
        int liveUpdates = 0;
        int amazonCreatorsUpdates = 0;
        String amazonCreatorsStatus = "not_configured";
        String amazonCreatorsError = "";
        int snapshotsRecorded = 0;

        boolean flipkartConfigured = isNonBlank(cfg.getFlipkartId()) && isNonBlank(cfg.getFlipkartToken());
        boolean amazonCreatorsConfigured = creatorsClient.isConfigured();
        boolean amazonPaapiConfigured = isNonBlank(cfg.getAmazonAccessKey()) && isNonBlank(cfg.getAmazonSecretKey());
        boolean cuelinksConfigured = isNonBlank(cfg.getCuelinksToken());

        Map<String, AmazonCreatorsApiClient.CreatorsCatalogItem> amazonLiveByAsin = Map.of();
        if (amazonCreatorsConfigured) {
            List<String> asinsToFetch = products.stream()
                    .map(AffiliateProductEntity::getAmazonAsin)
                    .filter(AffiliatePriceService::isNonBlank)
                    .map(a -> a.trim().toUpperCase(Locale.ROOT))
                    .distinct()
                    .toList();
            if (!asinsToFetch.isEmpty()) {
                try {
                    amazonLiveByAsin = creatorsClient.getItemsByAsins(asinsToFetch);
                    amazonCreatorsStatus = "configured_live";
                } catch (Exception e) {
                    amazonCreatorsStatus = "error";
                    amazonCreatorsError = e.getMessage() == null ? "Creators API fetch failed" : e.getMessage();
                    log.warn("Amazon Creators API batch refresh failed: {}", amazonCreatorsError);
                }
            } else {
                amazonCreatorsStatus = "configured_no_asins";
            }
        }

        for (AffiliateProductEntity p : products) {
            boolean modified = false;
            String source = p.isReferencePrice() ? "seeded_reference" : p.getSource();

            if (!amazonLiveByAsin.isEmpty() && isNonBlank(p.getAmazonAsin())) {
                AmazonCreatorsApiClient.CreatorsCatalogItem liveAmz =
                        amazonLiveByAsin.get(p.getAmazonAsin().trim().toUpperCase(Locale.ROOT));
                if (liveAmz != null && applyCreatorsItemToProduct(p, liveAmz)) {
                    modified = true;
                    source = "live_api";
                    liveUpdates++;
                    amazonCreatorsUpdates++;
                }
            }

            if (flipkartConfigured && isNonBlank(p.getFlipkartPid())) {
                Double liveFk = tryFetchFlipkartPrice(p.getFlipkartPid(), cfg.getFlipkartId(), cfg.getFlipkartToken());
                if (liveFk != null && liveFk > 0) {
                    p.setFlipkartPrice(roundMoney(liveFk));
                    p.setReferencePrice(false);
                    p.setSource("live_api");
                    modified = true;
                    source = "live_api";
                    liveUpdates++;
                }
            }

            if (modified) {
                productRepo.save(p);
            }
            snapshotsRecorded += recordProductSnapshots(p, today, "", source);
        }

        int triggeredAlerts = evaluateAndTriggerAlerts(null);
        long prunedSnapshots = 0;
        if (cfg.getSnapshotRetentionDays() > 0) {
            LocalDate cutoff = today.minusDays(cfg.getSnapshotRetentionDays());
            prunedSnapshots = snapshotRepo.deleteByCapturedDateBefore(cutoff);
        }

        Map<String, Object> providers = new LinkedHashMap<>();
        providers.put("amazonCreatorsApi", amazonCreatorsStatus);
        if (!amazonCreatorsError.isEmpty()) {
            providers.put("amazonCreatorsError", amazonCreatorsError);
        }
        providers.put("flipkartFeedApi", flipkartConfigured ? "configured" : "not_configured");
        providers.put("amazonPaapi5", amazonPaapiConfigured ? "deprecated_use_creators_api" : "not_configured");
        providers.put("cuelinksApi", cuelinksConfigured ? "configured_adapter_pending" : "not_configured");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.put("triggeredBy", triggeredBy);
        result.put("productsChecked", products.size());
        result.put("liveApiUpdates", liveUpdates);
        result.put("amazonCreatorsUpdates", amazonCreatorsUpdates);
        result.put("snapshotsRecorded", snapshotsRecorded);
        result.put("triggeredAlerts", triggeredAlerts);
        result.put("prunedSnapshots", prunedSnapshots);
        result.put("providers", providers);
        result.put("refreshedAt", Instant.now().toString());
        return result;
    }

    public Map<String, Object> searchAmazonCatalog(
            String keywords,
            String searchIndex,
            Integer itemCount,
            Integer itemPage,
            String brand,
            String browseNodeId
    ) {
        if (!creatorsClient.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Amazon Creators API is not configured. Add AMAZON_CREATORS_CREDENTIAL_ID and AMAZON_CREATORS_CREDENTIAL_SECRET in Admin Env Settings.");
        }
        if (!isNonBlank(keywords) && !isNonBlank(brand) && !isNonBlank(browseNodeId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Provide at least one of keywords, brand, or browseNodeId.");
        }
        try {
            AmazonCreatorsApiClient.SearchResponse resp =
                    creatorsClient.searchItems(keywords, searchIndex, itemCount, itemPage, brand, browseNodeId);
            List<Map<String, Object>> items = new ArrayList<>();
            for (AmazonCreatorsApiClient.CreatorsCatalogItem item : resp.items()) {
                Map<String, Object> dto = toCreatorsItemDto(item);
                String pid = amazonProductId(item.asin());
                dto.put("alreadyInAffiliate", productRepo.existsById(pid));
                dto.put("alreadyInCatalog", catalogItemRepo.existsById(pid));
                items.add(dto);
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("marketplace", creatorsClient.getEffectiveMarketplace());
            out.put("totalResultCount", resp.totalResultCount());
            out.put("searchUrl", resp.searchUrl());
            out.put("items", items);
            if (!resp.errors().isEmpty()) {
                out.put("errors", resp.errors());
            }
            return out;
        } catch (AmazonCreatorsApiClient.CreatorsApiException e) {
            int httpCode = e.getStatusCode() == 429 ? 429 : (e.getStatusCode() >= 400 && e.getStatusCode() < 500 ? 400 : 502);
            throw new ResponseStatusException(HttpStatus.valueOf(httpCode), e.getMessage());
        }
    }

    @Transactional
    public Map<String, Object> importAmazonItems(
            List<String> asins,
            String keywords,
            String searchIndex,
            Integer limit,
            String targetRaw,
            String categoryOverride
    ) {
        if (!creatorsClient.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Amazon Creators API is not configured. Add AMAZON_CREATORS_CREDENTIAL_ID and AMAZON_CREATORS_CREDENTIAL_SECRET in Admin Env Settings.");
        }

        String target = isNonBlank(targetRaw) ? targetRaw.trim().toLowerCase(Locale.ROOT) : "both";
        if (!Set.of("both", "affiliate", "catalog").contains(target)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "target must be one of: both, affiliate, catalog.");
        }

        List<AmazonCreatorsApiClient.CreatorsCatalogItem> fetched;
        try {
            if (asins != null && !asins.isEmpty()) {
                fetched = new ArrayList<>(creatorsClient.getItemsByAsins(asins).values());
            } else if (isNonBlank(keywords)) {
                int count = limit == null ? 10 : Math.max(1, Math.min(10, limit));
                fetched = creatorsClient.searchItems(keywords, searchIndex, count, 1, null, null).items();
            } else {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Provide either a list of asins or keywords to search and import.");
            }
        } catch (AmazonCreatorsApiClient.CreatorsApiException e) {
            int httpCode = e.getStatusCode() == 429 ? 429 : (e.getStatusCode() >= 400 && e.getStatusCode() < 500 ? 400 : 502);
            throw new ResponseStatusException(HttpStatus.valueOf(httpCode), e.getMessage());
        }

        boolean writeAffiliate = "both".equals(target) || "affiliate".equals(target);
        boolean writeCatalog = "both".equals(target) || "catalog".equals(target);
        LocalDate today = LocalDate.now();
        int affiliateSaved = 0;
        int catalogSaved = 0;
        int snapshotsRecorded = 0;
        int triggeredAlerts = 0;
        List<Map<String, Object>> importedSummaries = new ArrayList<>();

        for (AmazonCreatorsApiClient.CreatorsCatalogItem item : fetched) {
            String pid = amazonProductId(item.asin());
            String category = isNonBlank(categoryOverride) ? categoryOverride.trim() : item.suggestedCategory();

            if (writeAffiliate) {
                AffiliateProductEntity aff = upsertAffiliateFromCreators(pid, item, category);
                affiliateSaved++;
                snapshotsRecorded += recordProductSnapshots(aff, today, "", "amazon_creators_api");
                triggeredAlerts += evaluateAndTriggerAlerts(pid);
            }
            if (writeCatalog) {
                upsertCatalogItemFromCreators(pid, item, category);
                catalogSaved++;
            }

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("id", pid);
            summary.put("asin", item.asin());
            summary.put("title", item.title());
            summary.put("category", category);
            summary.put("price", item.price());
            summary.put("mrp", item.mrp());
            summary.put("imageUrl", item.imageUrl());
            summary.put("detailPageUrl", item.detailPageUrl());
            importedSummaries.add(summary);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("target", target);
        out.put("marketplace", creatorsClient.getEffectiveMarketplace());
        out.put("fetchedCount", fetched.size());
        out.put("affiliateSaved", affiliateSaved);
        out.put("catalogSaved", catalogSaved);
        out.put("snapshotsRecorded", snapshotsRecorded);
        out.put("triggeredAlerts", triggeredAlerts);
        out.put("items", importedSummaries);
        out.put("importedAt", Instant.now().toString());
        return out;
    }

    public Map<String, Object> listAmazonFeeds() {
        if (!creatorsClient.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Amazon Creators API is not configured.");
        }
        try {
            List<AmazonCreatorsApiClient.FeedInfo> feeds = creatorsClient.listFeeds();
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("marketplace", creatorsClient.getEffectiveMarketplace());
            out.put("feeds", feeds);
            return out;
        } catch (AmazonCreatorsApiClient.CreatorsApiException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, e.getMessage());
        }
    }

    public Map<String, Object> getAmazonFeedUrl(String feedName) {
        if (!creatorsClient.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Amazon Creators API is not configured.");
        }
        if (!isNonBlank(feedName)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "feedName is required.");
        }
        try {
            String url = creatorsClient.getFeedUrl(feedName);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("feedName", feedName.trim());
            out.put("url", url);
            return out;
        } catch (AmazonCreatorsApiClient.CreatorsApiException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, e.getMessage());
        }
    }

    private boolean applyCreatorsItemToProduct(AffiliateProductEntity p, AmazonCreatorsApiClient.CreatorsCatalogItem item) {
        boolean changed = false;
        if (item.price() > 0) {
            p.setAmazonPrice(roundMoney(item.price()));
            p.setReferencePrice(false);
            p.setSource("live_api");
            changed = true;
        }
        if (item.mrp() > 0 && (p.getMrp() <= 0 || item.mrp() >= item.price())) {
            p.setMrp(roundMoney(Math.max(item.mrp(), p.getAmazonPrice())));
            changed = true;
        }
        if (item.starRating() > 0) {
            p.setAmazonRating(item.starRating());
            changed = true;
        }
        if (isNonBlank(item.detailPageUrl())) {
            p.setAmazonDirectUrl(str(item.detailPageUrl(), 600));
            changed = true;
        }
        if (isNonBlank(item.imageUrl()) && !isNonBlank(p.getImageUrl())) {
            p.setImageUrl(str(item.imageUrl(), 600));
            changed = true;
        }
        return changed;
    }

    private AffiliateProductEntity upsertAffiliateFromCreators(
            String productId,
            AmazonCreatorsApiClient.CreatorsCatalogItem item,
            String category
    ) {
        AffiliateProductEntity p = productRepo.findById(productId).orElseGet(() -> {
            AffiliateProductEntity fresh = new AffiliateProductEntity();
            fresh.setProductId(productId);
            fresh.setActive(true);
            return fresh;
        });
        String brand = firstNonBlank(item.brand(), "Amazon");
        String title = firstNonBlank(item.title(), item.asin());
        String subCat = firstNonBlank(item.browseNodeName(), firstNonBlank(item.productGroup(), category));
        String desc = !item.features().isEmpty()
                ? String.join(" • ", item.features().subList(0, Math.min(3, item.features().size())))
                : title;

        p.setBrand(str(brand, 120));
        p.setTitle(str(title, 260));
        p.setCategory(str(category, 100));
        p.setSubCategory(str(subCat, 100));
        p.setDescription(desc.length() > 1500 ? desc.substring(0, 1500) : desc);
        p.setMrp(roundMoney(item.mrp() > 0 ? item.mrp() : item.price()));
        if (item.price() > 0) {
            p.setAmazonPrice(roundMoney(item.price()));
        }
        if (item.starRating() > 0) {
            p.setAmazonRating(item.starRating());
        }
        if (isNonBlank(item.imageUrl())) {
            p.setImageUrl(str(item.imageUrl(), 600));
        }
        p.setAmazonAsin(str(item.asin(), 32));
        p.setAmazonSearchQuery(str(title, 260));
        if (!isNonBlank(p.getFlipkartSearchQuery())) {
            p.setFlipkartSearchQuery(str(title, 260));
        }
        if (isNonBlank(item.detailPageUrl())) {
            p.setAmazonDirectUrl(str(item.detailPageUrl(), 600));
        }
        List<String> highlights = item.features().stream()
                .map(f -> str(f, 120))
                .limit(5)
                .toList();
        if (!highlights.isEmpty()) {
            p.setHighlightsJson(toJson(highlights));
        }
        List<String> keywords = buildMatchKeywords(brand, title, item.asin());
        p.setMatchKeywordsJson(toJson(keywords));
        p.setReferencePrice(item.price() <= 0);
        p.setSource("amazon_creators_api");
        p.setActive(true);
        return productRepo.save(p);
    }

    private CatalogItemEntity upsertCatalogItemFromCreators(
            String productId,
            AmazonCreatorsApiClient.CreatorsCatalogItem item,
            String category
    ) {
        CatalogItemEntity c = catalogItemRepo.findById(productId).orElseGet(CatalogItemEntity::new);
        String brand = firstNonBlank(item.brand(), "Amazon");
        String title = firstNonBlank(item.title(), item.asin());
        String subCat = firstNonBlank(item.browseNodeName(), firstNonBlank(item.productGroup(), category));
        String detailLabel = firstNonBlank(item.availability(), firstNonBlank(item.condition(), "Amazon Verified"));
        String desc = !item.features().isEmpty()
                ? String.join(" • ", item.features().subList(0, Math.min(4, item.features().size())))
                : title;

        c.setId(str(productId, 128));
        c.setCategory(str(category, 64));
        c.setBrand(str(brand, 80));
        c.setTitle(str(title, 160));
        c.setSubCategory(str(subCat, 80));
        c.setDetailLabel(str(detailLabel, 120));
        c.setMrp(roundMoney(item.mrp() > 0 ? item.mrp() : item.price()));
        c.setDescription(str(desc, 1000));
        c.setSourceName("Amazon Creators API");
        c.setSourceUrl(str(firstNonBlank(item.detailPageUrl(), "https://www.amazon.in/dp/" + item.asin()), 400));
        c.setImageUrl(str(item.imageUrl(), 500));
        c.setMarketplaces(new ArrayList<>(List.of("Amazon")));
        c.setLastRefreshedAt(Instant.now().toString());
        c.setMatchKeywords(new ArrayList<>(buildMatchKeywords(brand, title, item.asin())));
        return catalogItemRepo.save(c);
    }

    private Map<String, Object> toCreatorsItemDto(AmazonCreatorsApiClient.CreatorsCatalogItem item) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("asin", item.asin());
        if (isNonBlank(item.parentAsin())) m.put("parentAsin", item.parentAsin());
        m.put("title", item.title());
        m.put("brand", item.brand());
        m.put("suggestedCategory", item.suggestedCategory());
        m.put("price", item.price());
        m.put("mrp", item.mrp());
        m.put("currency", item.currency());
        m.put("availability", item.availability());
        m.put("condition", item.condition());
        m.put("buyBoxWinner", item.buyBoxWinner());
        m.put("merchantName", item.merchantName());
        m.put("starRating", item.starRating());
        m.put("reviewCount", item.reviewCount());
        m.put("imageUrl", item.imageUrl());
        m.put("detailPageUrl", item.detailPageUrl());
        m.put("browseNodeName", item.browseNodeName());
        m.put("productGroup", item.productGroup());
        m.put("features", item.features());
        return m;
    }

    private static List<String> buildMatchKeywords(String brand, String title, String asin) {
        LinkedHashSet<String> kw = new LinkedHashSet<>();
        if (isNonBlank(asin)) kw.add(asin.trim().toLowerCase(Locale.ROOT));
        if (isNonBlank(brand)) kw.add(brand.trim().toLowerCase(Locale.ROOT));
        if (isNonBlank(title)) {
            for (String token : title.toLowerCase(Locale.ROOT).split("[^a-z0-9]+")) {
                if (token.length() >= 3 && kw.size() < 12) {
                    kw.add(token);
                }
            }
        }
        return new ArrayList<>(kw);
    }

    private static String amazonProductId(String asin) {
        return "amz-" + asin.trim().toLowerCase(Locale.ROOT);
    }

    private Double tryFetchFlipkartPrice(String pid, String affid, String token) {
        try {
            String url = "https://affiliate-api.flipkart.net/affiliate/1.0/product.json?id="
                    + URLEncoder.encode(pid.trim(), StandardCharsets.UTF_8);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(8))
                    .header("Fk-Affiliate-Id", affid.trim())
                    .header("Fk-Affiliate-Token", token.trim())
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() != 200 || resp.body() == null || resp.body().isBlank()) {
                return null;
            }
            JsonNode root = objectMapper.readTree(resp.body());
            JsonNode amount = root.path("productBaseInfoV1").path("flipkartSpecialPrice").path("amount");
            if (amount.isNumber() && amount.asDouble() > 0) return amount.asDouble();
            JsonNode selling = root.path("productBaseInfoV1").path("flipkartSellingPrice").path("amount");
            if (selling.isNumber() && selling.asDouble() > 0) return selling.asDouble();
            return null;
        } catch (Exception e) {
            log.debug("Flipkart API fetch skipped for pid={}: {}", pid, e.getMessage());
            return null;
        }
    }

    private int recordProductSnapshots(AffiliateProductEntity p, LocalDate date, String eventLabel, String source) {
        int count = 0;
        if (p.getAmazonPrice() > 0) {
            upsertSnapshot(p.getProductId(), "amazon", p.getAmazonPrice(), date, eventLabel, source);
            count++;
        }
        if (p.getFlipkartPrice() > 0) {
            upsertSnapshot(p.getProductId(), "flipkart", p.getFlipkartPrice(), date, eventLabel, source);
            count++;
        }
        List<Map<String, Object>> extras = parseListOfMaps(p.getExtraStoresJson());
        for (Map<String, Object> ex : extras) {
            String store = str(ex.get("store"), 32).toLowerCase(Locale.ROOT);
            double price = dbl(ex.get("price"));
            if (!store.isEmpty() && price > 0) {
                upsertSnapshot(p.getProductId(), store, price, date, eventLabel, source);
                count++;
            }
        }
        return count;
    }

    private void upsertSnapshot(String productId, String store, double price, LocalDate date, String eventLabel, String source) {
        String cleanStore = store.trim().toLowerCase(Locale.ROOT);
        PriceHistorySnapshotEntity snap = snapshotRepo
                .findByProductIdAndStoreAndCapturedDate(productId, cleanStore, date)
                .orElseGet(() -> {
                    PriceHistorySnapshotEntity fresh = new PriceHistorySnapshotEntity();
                    fresh.setSnapshotId(productId + "::" + cleanStore + "::" + date);
                    fresh.setProductId(productId);
                    fresh.setStore(cleanStore);
                    fresh.setCapturedDate(date);
                    return fresh;
                });
        snap.setPrice(roundMoney(price));
        if (isNonBlank(eventLabel)) snap.setEventLabel(eventLabel);
        snap.setSource(isNonBlank(source) ? source : "seeded_reference");
        snapshotRepo.save(snap);
    }

    private Map<String, Object> computeDealAnalysis(List<Map<String, Object>> points, double currentBest, int days) {
        double lowestEver = currentBest;
        double highestEver = currentBest;
        double sumBest = 0;

        for (Map<String, Object> pt : points) {
            double b = ((Number) pt.get("bestPrice")).doubleValue();
            double amz = ((Number) pt.get("amazon")).doubleValue();
            double fk = ((Number) pt.get("flipkart")).doubleValue();
            if (b > 0) {
                lowestEver = lowestEver <= 0 ? b : Math.min(lowestEver, b);
                sumBest += b;
            }
            highestEver = Math.max(highestEver, Math.max(amz, fk));
        }
        if (lowestEver <= 0) lowestEver = currentBest;
        if (highestEver <= 0) highestEver = currentBest;

        double avgPrice = points.isEmpty() ? currentBest : Math.round(sumBest / points.size());
        double span = Math.max(1.0, highestEver - lowestEver);
        double rankFromHigh = points.size() <= 1 ? 0.55 : (highestEver - currentBest) / span;
        int score = (int) Math.round(Math.max(15, Math.min(99, rankFromHigh * 85 + 14)));

        String label = "Fair Price";
        String tone = "brass";
        String advice;
        if (points.size() <= 2) {
            advice = "Tracking has just started with " + points.size() + " recorded day(s). Daily snapshots will refine this deal score over time.";
        } else if (currentBest <= lowestEver * 1.02) {
            label = "All-Time Low";
            tone = "emerald";
            advice = "Rare drop! Current price is at or within 2% of its lowest " + days + "-day recorded point — ideal time to buy now.";
        } else if (score >= 72) {
            label = "Great Deal";
            tone = "emerald";
            advice = "₹" + Math.round(Math.max(0, avgPrice - currentBest)) + " below average price — strong value across partners right now.";
        } else if (score < 42) {
            label = "Wait for Drop";
            tone = "crimson";
            advice = "Currently ₹" + Math.round(Math.max(0, currentBest - lowestEver)) + " above its " + days + "-day low. Set a target alert to catch the next drop.";
        } else {
            advice = "Currently close to its " + days + "-day average of ₹" + Math.round(avgPrice) + ". Set a drop alert if you are not in a rush.";
        }

        Map<String, Object> analysis = new LinkedHashMap<>();
        analysis.put("score", score);
        analysis.put("label", label);
        analysis.put("tone", tone);
        analysis.put("lowestEver", roundMoney(lowestEver));
        analysis.put("highestEver", roundMoney(highestEver));
        analysis.put("averagePrice", roundMoney(avgPrice));
        analysis.put("currentBest", roundMoney(currentBest));
        analysis.put("advice", advice);
        return analysis;
    }

    private double resolveCurrentBest(AffiliateProductEntity p, double fallback) {
        if (p == null) return fallback;
        double best = Double.MAX_VALUE;
        if (p.getAmazonPrice() > 0 && p.getAmazonPrice() < best) best = p.getAmazonPrice();
        if (p.getFlipkartPrice() > 0 && p.getFlipkartPrice() < best) best = p.getFlipkartPrice();
        for (Map<String, Object> ex : parseListOfMaps(p.getExtraStoresJson())) {
            double pr = dbl(ex.get("price"));
            if (pr > 0 && pr < best) best = pr;
        }
        return best == Double.MAX_VALUE ? fallback : best;
    }

    private Map<String, Object> toProductDto(AffiliateProductEntity p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getProductId());
        m.put("brand", p.getBrand());
        m.put("title", p.getTitle());
        m.put("category", p.getCategory());
        m.put("subCategory", p.getSubCategory());
        m.put("description", p.getDescription());
        m.put("mrp", roundMoney(p.getMrp()));
        m.put("amazonPrice", roundMoney(p.getAmazonPrice()));
        m.put("flipkartPrice", roundMoney(p.getFlipkartPrice()));
        m.put("amazonRating", p.getAmazonRating());
        m.put("flipkartRating", p.getFlipkartRating());
        m.put("imageUrl", p.getImageUrl());
        m.put("color", p.getColor());
        m.put("fabric", p.getFabric());
        m.put("amazonSearchQuery", p.getAmazonSearchQuery());
        m.put("flipkartSearchQuery", p.getFlipkartSearchQuery());
        if (isNonBlank(p.getAmazonAsin())) m.put("amazonAsin", p.getAmazonAsin());
        if (isNonBlank(p.getFlipkartPid())) m.put("flipkartPid", p.getFlipkartPid());
        if (isNonBlank(p.getAmazonDirectUrl())) m.put("amazonDirectUrl", p.getAmazonDirectUrl());
        if (isNonBlank(p.getFlipkartDirectUrl())) m.put("flipkartDirectUrl", p.getFlipkartDirectUrl());
        List<Map<String, Object>> extraStores = parseListOfMaps(p.getExtraStoresJson());
        if (!extraStores.isEmpty()) m.put("extraStores", extraStores);
        m.put("highlights", parseListOfStrings(p.getHighlightsJson()));
        m.put("matchKeywords", parseListOfStrings(p.getMatchKeywordsJson()));
        m.put("isReferencePrice", p.isReferencePrice());
        m.put("source", p.getSource());
        m.put("updatedAt", p.getUpdatedAt() != null ? p.getUpdatedAt().toString() : Instant.now().toString());
        return m;
    }

    private Map<String, Object> toAlertDto(PriceDropAlertEntity a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getAlertId());
        m.put("productId", a.getProductId());
        m.put("title", a.getTitle());
        m.put("imageUrl", a.getImageUrl());
        m.put("currentPrice", roundMoney(a.getCurrentPrice()));
        m.put("targetPrice", roundMoney(a.getTargetPrice()));
        m.put("amazonUrl", a.getAmazonUrl());
        m.put("flipkartUrl", a.getFlipkartUrl());
        m.put("channel", a.getChannel());
        m.put("contact", a.getContact());
        m.put("status", a.getStatus());
        if (a.getTriggeredPrice() != null) m.put("triggeredPrice", roundMoney(a.getTriggeredPrice()));
        if (a.getTriggeredAt() != null) m.put("triggeredAt", a.getTriggeredAt().toString());
        m.put("createdAt", a.getCreatedAt() != null ? a.getCreatedAt().toString() : Instant.now().toString());
        return m;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "[]";
        }
    }

    private List<Map<String, Object>> parseListOfMaps(String json) {
        if (!isNonBlank(json)) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private List<String> parseListOfStrings(String json) {
        if (!isNonBlank(json)) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private AffiliateProductEntity seed(
            String id, String brand, String title, String category, String subCategory, String desc,
            double mrp, double amzPrice, double fkPrice, double amzRating, double fkRating,
            String imageUrl, String color, String fabric, String query,
            List<Map<String, Object>> extraStores, List<String> highlights, List<String> matchKeywords
    ) {
        AffiliateProductEntity p = new AffiliateProductEntity();
        p.setProductId(id);
        p.setBrand(brand);
        p.setTitle(title);
        p.setCategory(category);
        p.setSubCategory(subCategory);
        p.setDescription(desc);
        p.setMrp(mrp);
        p.setAmazonPrice(amzPrice);
        p.setFlipkartPrice(fkPrice);
        p.setAmazonRating(amzRating);
        p.setFlipkartRating(fkRating);
        p.setImageUrl(imageUrl);
        p.setColor(color);
        p.setFabric(fabric);
        p.setAmazonSearchQuery(query);
        p.setFlipkartSearchQuery(query);
        p.setExtraStoresJson(toJson(extraStores));
        p.setHighlightsJson(toJson(highlights));
        p.setMatchKeywordsJson(toJson(matchKeywords));
        p.setReferencePrice(true);
        p.setSource("seeded_reference");
        p.setActive(true);
        return p;
    }

    private Map<String, Object> extra(String store, String label, double price, double rating) {
        return Map.of("store", store, "label", label, "price", price, "rating", rating);
    }

    private List<AffiliateProductEntity> buildSeedCatalog() {
        return List.of(
                seed("aff-mob-iphone15", "Apple", "Apple iPhone 15 (128 GB) — Black", "Mobiles & Tablets", "5G Smartphone",
                        "Dynamic Island, 48MP Main camera, A16 Bionic chip, USB-C charging & all-day battery.",
                        69900, 57999, 56499, 4.5, 4.6,
                        "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=640&q=80",
                        "Black", "Aluminum & Glass", "Apple iPhone 15 128 GB Black",
                        List.of(extra("croma", "Croma", 58490, 4.5)),
                        List.of("48MP Camera", "A16 Bionic", "USB-C"),
                        List.of("iphone 15", "iphone15", "apple iphone")),
                seed("aff-mob-s24", "Samsung", "Samsung Galaxy S24 FE 5G (128 GB)", "Mobiles & Tablets", "5G Smartphone",
                        "Galaxy AI features, 6.7\" Dynamic AMOLED 2X 120Hz display, and pro-grade triple camera.",
                        59999, 41999, 42999, 4.3, 4.4,
                        "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=640&q=80",
                        "Graphite", "Aluminum Frame", "Samsung Galaxy S24 FE 5G 128GB",
                        List.of(extra("croma", "Croma", 42499, 4.4)),
                        List.of("Galaxy AI", "120Hz AMOLED", "50MP OIS"),
                        List.of("galaxy s24", "samsung s24", "s24 fe")),
                seed("aff-mob-oneplus13r", "OnePlus", "OnePlus Nord 4 5G (8 GB / 256 GB)", "Mobiles & Tablets", "5G Smartphone",
                        "Metal unibody design, Snapdragon 7+ Gen 3, 100W SUPERVOOC fast charge & 5500mAh battery.",
                        32999, 28999, 29490, 4.4, 4.3,
                        "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=640&q=80",
                        "Silver", "Metal Unibody", "OnePlus Nord 4 5G 256GB",
                        List.of(extra("croma", "Croma", 29999, 4.4)),
                        List.of("Snapdragon 7+ Gen 3", "100W Charge", "5500mAh"),
                        List.of("oneplus nord 4", "nord 4")),
                seed("aff-aud-sonywh1000", "Sony", "Sony WH-1000XM5 Wireless ANC Headphones", "Electronics & Audio", "Headphones",
                        "Industry-leading noise cancellation, 30-hour battery, crystal-clear hands-free calling.",
                        34990, 27990, 28499, 4.5, 4.5,
                        "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=640&q=80",
                        "Black", "Soft Fit Leather", "Sony WH-1000XM5 Noise Cancelling Headphones",
                        List.of(extra("croma", "Croma", 27490, 4.6)),
                        List.of("Active ANC", "30 Hr Battery", "Multipoint BT"),
                        List.of("sony wh-1000xm5", "xm5", "anc headphones")),
                seed("aff-aud-boatairdopes", "boAt", "boAt Airdopes 141 ANC TWS Earbuds", "Electronics & Audio", "Earbuds",
                        "Up to 42 hours playback, 32dB Active Noise Cancellation, ASAP fast charge & ENx tech.",
                        4490, 1299, 1199, 4.1, 4.2,
                        "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=640&q=80",
                        "Black", "Matte Polycarbonate", "boAt Airdopes 141 ANC",
                        List.of(extra("croma", "Croma", 1349, 4.1)),
                        List.of("42 Hr Playback", "32dB ANC", "IPX5"),
                        List.of("boat airdopes", "airdopes 141", "tws earbuds")),
                seed("aff-lap-macbook", "Apple", "Apple MacBook Air 13\" M3 (16 GB / 256 GB)", "Electronics & Audio", "Laptop",
                        "Supercharged by Apple M3 chip with 18-hour battery life and Liquid Retina display.",
                        114900, 99990, 98990, 4.7, 4.7,
                        "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=640&q=80",
                        "Silver", "Recycled Aluminum", "Apple MacBook Air M3 16GB 256GB",
                        List.of(extra("croma", "Croma", 101990, 4.7)),
                        List.of("M3 Chip", "16GB Unified RAM", "18 Hr Battery"),
                        List.of("macbook air m3", "macbook air")),
                seed("aff-app-linen-shirt", "Allen Solly", "Men White Slim-Fit Linen Casual Shirt", "Apparel & Fashion", "Shirt",
                        "Crisp breathable white linen shirt ideal with indigo denim or sand tailored chinos.",
                        2799, 1599, 1499, 4.2, 4.1,
                        "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=640&q=80",
                        "White", "Pure Linen", "Allen Solly Men White Slim Fit Linen Shirt",
                        List.of(extra("myntra", "Myntra", 1399, 4.3), extra("ajio", "Ajio", 1549, 4.1)),
                        List.of("Pure Linen", "Slim Fit", "Full Sleeve"),
                        List.of("white linen shirt", "linen shirt", "allen solly shirt")),
                seed("aff-app-levis-jeans", "Levi's", "Levi's 511 Slim Fit Indigo Denim Jeans", "Apparel & Fashion", "Jeans",
                        "Classic mid-rise stretch indigo denim jeans built for everyday versatility.",
                        3999, 2399, 2249, 4.3, 4.2,
                        "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=640&q=80",
                        "Indigo", "Cotton Stretch Denim", "Levis 511 Slim Fit Indigo Jeans",
                        List.of(extra("myntra", "Myntra", 2199, 4.4), extra("ajio", "Ajio", 2299, 4.2)),
                        List.of("511 Slim Fit", "Stretch Denim", "5-Pocket"),
                        List.of("levis 511", "indigo jeans", "denim jeans")),
                seed("aff-app-olive-shirt", "U.S. Polo Assn.", "Men Olive Solid Cotton Oxford Shirt", "Apparel & Fashion", "Shirt",
                        "Structured olive oxford weave shirt with button-down collar for smart casual looks.",
                        2499, 1399, 1449, 4.2, 4.3,
                        "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=640&q=80",
                        "Olive", "Cotton Oxford", "US Polo Assn Men Olive Cotton Oxford Shirt",
                        List.of(extra("myntra", "Myntra", 1499, 4.3), extra("ajio", "Ajio", 1349, 4.2)),
                        List.of("Cotton Oxford", "Button-Down", "Smart Casual"),
                        List.of("olive shirt", "oxford shirt", "us polo shirt")),
                seed("aff-app-beige-chinos", "Van Heusen", "Men Beige Tapered Fit Cotton Chinos Pant", "Apparel & Fashion", "Chinos",
                        "Wrinkle-resistant stretch beige chinos that pair effortlessly with navy, olive, or white tops.",
                        2999, 1649, 1599, 4.3, 4.2,
                        "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=640&q=80",
                        "Beige", "Stretch Cotton Twill", "Van Heusen Men Beige Tapered Chinos",
                        List.of(extra("myntra", "Myntra", 1549, 4.2), extra("ajio", "Ajio", 1699, 4.1)),
                        List.of("Tapered Fit", "Stretch Twill", "Easy Care"),
                        List.of("beige chinos", "khaki pant", "van heusen chinos")),
                seed("aff-app-nike-shoes", "Nike", "Nike Revolution 7 Road Running Shoes", "Apparel & Fashion", "Footwear",
                        "Soft foam midsole, breathable mesh upper & reliable traction for daily runs.",
                        3695, 2899, 2749, 4.3, 4.4,
                        "https://static.nike.com/a/images/t_PDP_1728_v1/f_auto,q_auto:eco/583324fa-7cd9-483c-9b5d-0c9c8d4c4303/revolution-7-road-running-shoes-dC34tK.png",
                        "Black", "Engineered Mesh", "Nike Revolution 7 Running Shoes",
                        List.of(extra("myntra", "Myntra", 2699, 4.4), extra("ajio", "Ajio", 2799, 4.3)),
                        List.of("Foam Cushion", "Breathable Mesh", "Daily Run"),
                        List.of("nike revolution 7", "running shoes")),
                seed("aff-home-airfryer", "Philips", "Philips Digital Air Fryer HD9252/90 (4.1 L)", "Home & Kitchen", "Kitchen Appliance",
                        "Rapid Air technology cooks crisp dishes with up to 90% less fat & 7 touch presets.",
                        9995, 6999, 6799, 4.5, 4.5,
                        "https://images.unsplash.com/photo-1585515320310-259814833e62?auto=format&fit=crop&w=640&q=80",
                        "Black", "BPA-Free Housing", "Philips Digital Air Fryer HD9252 4.1L",
                        List.of(extra("croma", "Croma", 6990, 4.4)),
                        List.of("4.1L Capacity", "Rapid Air", "Touch Panel"),
                        List.of("philips air fryer", "air fryer")),
                seed("aff-home-mixer", "Preethi", "Preethi Zodiac MG-218 750W Mixer Grinder", "Home & Kitchen", "Mixer Grinder",
                        "Heavy-duty 750W Vega W5 motor with 5 jars including Master Chef food processor.",
                        11299, 7899, 8099, 4.4, 4.5,
                        "https://images.unsplash.com/photo-1570222094114-d054a817e56b?auto=format&fit=crop&w=640&q=80",
                        "Black & Silver", "Stainless Steel Jars", "Preethi Zodiac MG 218 750W Mixer Grinder",
                        List.of(extra("croma", "Croma", 7999, 4.4)),
                        List.of("750W Motor", "5 Jars", "2 Yr Warranty"),
                        List.of("preethi zodiac", "mixer grinder")),
                seed("aff-tv-samsung55", "Samsung", "Samsung 55\" Crystal 4K Vivid Pro Smart TV", "TVs & Appliances", "4K Smart TV",
                        "Crystal Processor 4K, HDR, PurColor, Q-Symphony sound & built-in voice assistants.",
                        64900, 43990, 42990, 4.4, 4.4,
                        "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=640&q=80",
                        "Titan Grey", "Slim Bezel LED", "Samsung 55 inch Crystal 4K Smart TV",
                        List.of(extra("croma", "Croma", 43490, 4.5)),
                        List.of("55\" 4K UHD", "HDR10+", "20W Sound"),
                        List.of("samsung 55", "crystal 4k", "smart tv")),
                seed("aff-beauty-minimalist", "Minimalist", "Minimalist 10% Niacinamide Face Serum (30 ml)", "Beauty & Personal Care", "Skincare",
                        "Reduces blemishes, balances oil & refines pores with Zinc for clear daily skin.",
                        599, 549, 569, 4.3, 4.4,
                        "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=640&q=80",
                        "Clear", "Glass Dropper", "Minimalist 10% Niacinamide Serum 30ml",
                        List.of(extra("myntra", "Myntra", 539, 4.5)),
                        List.of("10% Niacinamide", "Fragrance Free", "All Skin"),
                        List.of("niacinamide serum", "minimalist serum")),
                seed("aff-sports-watch", "Noise", "Noise ColorFit Pro 5 Max AMOLED Smartwatch", "Sports & Mobility", "Smartwatch",
                        "1.96\" AMOLED display, BT calling, 100+ sports modes & comprehensive health tracking.",
                        9999, 3499, 3299, 4.2, 4.3,
                        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=640&q=80",
                        "Midnight Black", "Silicone Strap", "Noise ColorFit Pro 5 Max Smartwatch",
                        List.of(extra("croma", "Croma", 3399, 4.2)),
                        List.of("1.96\" AMOLED", "BT Calling", "IP68"),
                        List.of("noise colorfit", "smartwatch")),
                seed("aff-book-atomic", "Penguin", "Atomic Habits by James Clear (Paperback)", "Books, Stationery & Auto", "Bestseller Book",
                        "Tiny changes, remarkable results — proven framework for building better habits daily.",
                        799, 449, 429, 4.7, 4.6,
                        "https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=640&q=80",
                        "White", "Paperback", "Atomic Habits James Clear Paperback",
                        List.of(),
                        List.of("Bestseller", "320 Pages", "Self-Growth"),
                        List.of("atomic habits", "james clear")),
                seed("aff-groc-fortune", "Fortune", "Fortune Sunlite Refined Sunflower Oil (5 L Jar)", "Groceries & Essentials", "Cooking Oil",
                        "Light, healthy refined sunflower oil rich in Vitamins A, D & E for everyday cooking.",
                        865, 679, 665, 4.5, 4.4,
                        "https://m.media-amazon.com/images/I/91Lj2AJXfOL.jpg",
                        "Gold", "5L Jar", "Fortune Sunlite Refined Sunflower Oil 5L",
                        List.of(extra("bigbasket", "BigBasket", 659, 4.4)),
                        List.of("5 Litre Jar", "Vitamin A & D", "Everyday Pack"),
                        List.of("fortune sunlite", "sunflower oil"))
        );
    }

    private static double roundMoney(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static boolean isNonBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String firstNonBlank(String a, String b) {
        return isNonBlank(a) ? a : (b == null ? "" : b);
    }

    private static String str(Object o, int maxLen) {
        if (o == null) return "";
        String s = String.valueOf(o).trim();
        return s.length() > maxLen ? s.substring(0, maxLen) : s;
    }

    private static double dbl(Object o) {
        if (o == null) return 0;
        if (o instanceof Number n) return n.doubleValue();
        try {
            return Double.parseDouble(String.valueOf(o).trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
