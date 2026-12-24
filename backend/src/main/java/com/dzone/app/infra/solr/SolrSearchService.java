package com.dzone.app.infra.solr;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.ProductEntity;
import com.dzone.app.repository.ProductRepository;
import com.dzone.app.repository.SellerStoreRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.apache.solr.client.solrj.SolrQuery;
import org.apache.solr.client.solrj.impl.HttpJdkSolrClient;
import org.apache.solr.client.solrj.response.FacetField;
import org.apache.solr.client.solrj.response.QueryResponse;
import org.apache.solr.client.solrj.response.SolrPingResponse;
import org.apache.solr.common.SolrDocument;
import org.apache.solr.common.SolrInputDocument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class SolrSearchService {

    private static final Logger log = LoggerFactory.getLogger(SolrSearchService.class);

    private final AppProperties properties;
    private final ProductRepository productRepo;
    private final SellerStoreRepository sellerRepo;
    private final VendorLocationRepository vendorLocationRepo;

    private volatile HttpJdkSolrClient solrClient;
    private final AtomicLong indexedCount = new AtomicLong();
    private final AtomicReference<String> lastIndexedAt = new AtomicReference<>("");
    private final AtomicReference<String> lastError = new AtomicReference<>("");

    public SolrSearchService(
            AppProperties properties,
            ProductRepository productRepo,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo
    ) {
        this.properties = properties;
        this.productRepo = productRepo;
        this.sellerRepo = sellerRepo;
        this.vendorLocationRepo = vendorLocationRepo;
    }

    public boolean isEnabled() {
        return properties.getSolr().isEnabled();
    }

    private HttpJdkSolrClient client() {
        if (!isEnabled()) return null;
        if (solrClient == null) {
            synchronized (this) {
                if (solrClient == null) {
                    String baseUrl = properties.getSolr().getUrl();
                    if (baseUrl.endsWith("/")) {
                        baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
                    }
                    String coreUrl = baseUrl + "/" + properties.getSolr().getCore();
                    solrClient = new HttpJdkSolrClient.Builder(coreUrl)
                            .withConnectionTimeout(3, TimeUnit.SECONDS)
                            .withRequestTimeout(5, TimeUnit.SECONDS)
                            .build();
                }
            }
        }
        return solrClient;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        if (isEnabled()) {
            reindexAllAsync();
        }
    }

    public void reindexAllAsync() {
        if (!isEnabled()) return;
        CompletableFuture.runAsync(this::reindexAll);
    }

    public int reindexAll() {
        if (!isEnabled()) return 0;
        HttpJdkSolrClient c = client();
        if (c == null) return 0;
        try {
            List<ProductEntity> active = productRepo.findByStatusOrderByCreatedAtDesc("active");
            VerticalAppSupportService.enrichProductLocations(active, sellerRepo, vendorLocationRepo);
            c.deleteByQuery("*:*");
            if (!active.isEmpty()) {
                List<SolrInputDocument> docs = active.stream().map(this::toDoc).toList();
                c.add(docs);
            }
            c.commit();
            indexedCount.set(active.size());
            lastIndexedAt.set(Instant.now().toString());
            lastError.set("");
            log.info("Apache Solr reindexed {} active product(s) into core {}", active.size(), properties.getSolr().getCore());
            return active.size();
        } catch (Exception ex) {
            lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
            log.warn("Apache Solr reindex skipped/failed: {}", lastError.get());
            return 0;
        }
    }

    public void indexProduct(ProductEntity p) {
        if (!isEnabled() || p == null || p.getProductId() == null) return;
        HttpJdkSolrClient c = client();
        if (c == null) return;
        try {
            c.add(toDoc(p));
            c.commit();
            lastIndexedAt.set(Instant.now().toString());
            lastError.set("");
        } catch (Exception ex) {
            lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
            log.warn("Apache Solr indexProduct({}) failed: {}", p.getProductId(), lastError.get());
        }
    }

    public void deleteProduct(String productId) {
        if (!isEnabled() || productId == null || productId.isBlank()) return;
        HttpJdkSolrClient c = client();
        if (c == null) return;
        try {
            c.deleteById(productId);
            c.commit();
            lastIndexedAt.set(Instant.now().toString());
            lastError.set("");
        } catch (Exception ex) {
            lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
            log.warn("Apache Solr deleteProduct({}) failed: {}", productId, lastError.get());
        }
    }

    /**
     * Full-text faceted product search backed by Apache Solr when available,
     * with automatic SQL fallback when Solr is disabled or unreachable.
     */
    public Map<String, Object> searchProducts(
            String queryText,
            String category,
            String sellerId,
            String stockPincode,
            String city,
            Double minPrice,
            Double maxPrice,
            int limit
    ) {
        int safeLimit = Math.max(1, Math.min(limit, 200));
        if (isEnabled()) {
            try {
                Map<String, Object> solrResult = executeSolrQuery(queryText, category, sellerId, stockPincode, city, minPrice, maxPrice, safeLimit);
                if (solrResult != null) {
                    return solrResult;
                }
            } catch (Exception ex) {
                lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
                log.warn("Apache Solr query failed — falling back to SQL: {}", lastError.get());
            }
        }
        return executeSqlFallback(queryText, category, sellerId, stockPincode, city, minPrice, maxPrice, safeLimit);
    }

    private Map<String, Object> executeSolrQuery(
            String queryText,
            String category,
            String sellerId,
            String stockPincode,
            String city,
            Double minPrice,
            Double maxPrice,
            int limit
    ) throws Exception {
        HttpJdkSolrClient c = client();
        if (c == null) return null;

        String cleanQ = queryText == null ? "" : queryText.trim();
        SolrQuery q = new SolrQuery(cleanQ.isBlank() ? "*:*" : cleanQ);
        if (!cleanQ.isBlank()) {
            q.set("defType", "edismax");
            q.set("qf", "title_t^4 brand_t^3 subCategory_t^2 category_t^2 stockPincode_s^3 sellerCity_t^2 description_t");
        }
        q.addFilterQuery("status_s:active");
        if (category != null && !category.isBlank()) {
            q.addFilterQuery("category_s:\"" + escapeSolr(category.trim()) + "\"");
        }
        if (sellerId != null && !sellerId.isBlank()) {
            q.addFilterQuery("sellerId_s:\"" + escapeSolr(sellerId.trim()) + "\"");
        }
        if (stockPincode != null && !stockPincode.isBlank()) {
            q.addFilterQuery("stockPincode_s:" + escapeSolr(stockPincode.trim()) + "*");
        }
        if (city != null && !city.isBlank()) {
            q.addFilterQuery("sellerCity_s:\"" + escapeSolr(city.trim()) + "\"");
        }
        if (minPrice != null || maxPrice != null) {
            String lo = minPrice != null ? String.valueOf(Math.max(0.0, minPrice)) : "*";
            String hi = maxPrice != null ? String.valueOf(Math.max(0.0, maxPrice)) : "*";
            q.addFilterQuery("price_d:[" + lo + " TO " + hi + "]");
        }
        q.setRows(limit);
        q.setFacet(true);
        q.addFacetField("category_s", "sellerCity_s", "stockPincode_s");
        q.setFacetMinCount(1);

        QueryResponse resp = c.query(q);
        List<String> matchedIds = new ArrayList<>();
        for (SolrDocument doc : resp.getResults()) {
            Object id = doc.getFieldValue("id");
            if (id != null) matchedIds.add(String.valueOf(id));
        }

        Map<String, ProductEntity> byId = new HashMap<>();
        if (!matchedIds.isEmpty()) {
            List<ProductEntity> loaded = productRepo.findAllById(matchedIds);
            VerticalAppSupportService.enrichProductLocations(loaded, sellerRepo, vendorLocationRepo);
            for (ProductEntity p : loaded) {
                byId.put(p.getProductId(), p);
            }
        }
        List<ProductEntity> ordered = new ArrayList<>();
        for (String id : matchedIds) {
            ProductEntity p = byId.get(id);
            if (p != null) ordered.add(p);
        }

        Map<String, Map<String, Long>> facets = new LinkedHashMap<>();
        if (resp.getFacetFields() != null) {
            for (FacetField ff : resp.getFacetFields()) {
                Map<String, Long> counts = new LinkedHashMap<>();
                for (FacetField.Count cnt : ff.getValues()) {
                    counts.put(cnt.getName(), cnt.getCount());
                }
                facets.put(ff.getName(), counts);
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("engine", "apache-solr");
        out.put("total", resp.getResults().getNumFound());
        out.put("products", ordered);
        out.put("facets", facets);
        return out;
    }

    private Map<String, Object> executeSqlFallback(
            String queryText,
            String category,
            String sellerId,
            String stockPincode,
            String city,
            Double minPrice,
            Double maxPrice,
            int limit
    ) {
        List<ProductEntity> active = productRepo.findByStatusOrderByCreatedAtDesc("active");
        VerticalAppSupportService.enrichProductLocations(active, sellerRepo, vendorLocationRepo);
        String qLower = queryText == null ? "" : queryText.trim().toLowerCase();
        String catLower = category == null ? "" : category.trim().toLowerCase();
        String sellerFilter = sellerId == null ? "" : sellerId.trim();
        String pinFilter = stockPincode == null ? "" : stockPincode.trim();
        String cityLower = city == null ? "" : city.trim().toLowerCase();

        Map<String, Long> catFacets = new LinkedHashMap<>();
        Map<String, Long> cityFacets = new LinkedHashMap<>();
        Map<String, Long> pinFacets = new LinkedHashMap<>();
        List<ProductEntity> matches = new ArrayList<>();

        for (ProductEntity p : active) {
            if (!catLower.isBlank() && !p.getCategory().equalsIgnoreCase(catLower)) continue;
            if (!sellerFilter.isBlank() && !p.getSellerId().equals(sellerFilter)) continue;
            String effectivePin = p.getStockPincode().isBlank() ? p.getSellerPostalCode() : p.getStockPincode();
            if (!pinFilter.isBlank() && !effectivePin.startsWith(pinFilter)) continue;
            if (!cityLower.isBlank() && !p.getSellerCity().equalsIgnoreCase(cityLower)) continue;
            if (minPrice != null && p.getPrice() < minPrice) continue;
            if (maxPrice != null && p.getPrice() > maxPrice) continue;
            if (!qLower.isBlank()) {
                String haystack = (p.getTitle() + " " + p.getBrand() + " " + p.getCategory() + " "
                        + p.getSubCategory() + " " + p.getDescription() + " " + p.getStoreName() + " "
                        + p.getSellerCity() + " " + effectivePin).toLowerCase();
                if (!haystack.contains(qLower)) continue;
            }
            matches.add(p);
            catFacets.merge(p.getCategory(), 1L, Long::sum);
            if (!p.getSellerCity().isBlank()) cityFacets.merge(p.getSellerCity(), 1L, Long::sum);
            if (!effectivePin.isBlank()) pinFacets.merge(effectivePin, 1L, Long::sum);
        }

        List<ProductEntity> limited = matches.size() > limit ? matches.subList(0, limit) : matches;
        Map<String, Object> facets = new LinkedHashMap<>();
        facets.put("category_s", catFacets);
        facets.put("sellerCity_s", cityFacets);
        facets.put("stockPincode_s", pinFacets);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("engine", "sql-fallback");
        out.put("total", matches.size());
        out.put("products", limited);
        out.put("facets", facets);
        return out;
    }

    private SolrInputDocument toDoc(ProductEntity p) {
        String effectivePin = p.getStockPincode().isBlank() ? p.getSellerPostalCode() : p.getStockPincode();
        SolrInputDocument doc = new SolrInputDocument();
        doc.addField("id", p.getProductId());
        doc.addField("sellerId_s", p.getSellerId());
        doc.addField("storeName_t", p.getStoreName());
        doc.addField("title_t", p.getTitle());
        doc.addField("brand_t", p.getBrand());
        doc.addField("category_s", p.getCategory());
        doc.addField("category_t", p.getCategory());
        doc.addField("subCategory_t", p.getSubCategory());
        doc.addField("description_t", p.getDescription());
        doc.addField("price_d", p.getPrice());
        doc.addField("mrp_d", p.getMrp());
        doc.addField("stock_i", p.getStock());
        doc.addField("stockPincode_s", effectivePin);
        doc.addField("sellerCity_s", p.getSellerCity());
        doc.addField("sellerCity_t", p.getSellerCity());
        doc.addField("sellerAreaName_t", p.getSellerAreaName());
        doc.addField("color_s", p.getColor());
        doc.addField("fabric_s", p.getFabric());
        doc.addField("status_s", p.getStatus());
        doc.addField("soldCount_i", p.getSoldCount());
        doc.addField("verticalCode_s", p.getVerticalCode());
        return doc;
    }

    private static String escapeSolr(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    public Map<String, Object> getStatus() {
        boolean reachable = false;
        if (isEnabled()) {
            try {
                HttpJdkSolrClient c = client();
                if (c != null) {
                    SolrPingResponse ping = c.ping();
                    reachable = ping != null && ping.getStatus() == 0;
                }
            } catch (Exception ex) {
                lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", isEnabled());
        out.put("reachable", reachable);
        out.put("url", properties.getSolr().getUrl());
        out.put("core", properties.getSolr().getCore());
        out.put("indexedDocs", indexedCount.get());
        out.put("lastIndexedAt", lastIndexedAt.get());
        out.put("lastError", lastError.get());
        return out;
    }
}
