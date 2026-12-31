package com.dzone.app;

import com.dzone.app.config.AppProperties;
import com.dzone.app.controller.AffiliatePriceController;
import com.dzone.app.model.AffiliateProductEntity;
import com.dzone.app.model.CatalogItemEntity;
import com.dzone.app.repository.AffiliateProductRepository;
import com.dzone.app.repository.CatalogItemRepository;
import com.dzone.app.repository.PriceDropAlertRepository;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.AffiliatePriceService;
import com.dzone.app.service.AmazonCreatorsApiClient;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AmazonCreatorsApiTests {

    private static HttpServer mockServer;
    private static int mockPort;

    private static final AtomicInteger tokenCalls = new AtomicInteger();
    private static final AtomicReference<String> lastTokenContentType = new AtomicReference<>("");
    private static final AtomicReference<String> lastTokenBody = new AtomicReference<>("");
    private static final AtomicReference<String> lastCatalogAuthHeader = new AtomicReference<>("");
    private static final AtomicReference<String> lastMarketplaceHeader = new AtomicReference<>("");
    private static final AtomicInteger getItemsCalls = new AtomicInteger();
    private static final AtomicInteger failNextCatalogWith401 = new AtomicInteger(0);
    private static volatile double mockItemPrice = 54999.0;

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) throws IOException {
        if (mockServer == null) {
            mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            mockPort = mockServer.getAddress().getPort();

            mockServer.createContext("/oauth2/token", ex -> {
                tokenCalls.incrementAndGet();
                lastTokenContentType.set(String.valueOf(ex.getRequestHeaders().getFirst("Content-Type")));
                lastTokenBody.set(readBody(ex));
                sendJson(ex, 200, """
                        {"access_token":"mock-creators-token-%d","expires_in":3600,"token_type":"Bearer"}
                        """.formatted(tokenCalls.get()));
            });

            mockServer.createContext("/catalog/v1/searchItems", ex -> {
                if (handleCommonCatalogHeaders(ex)) return;
                sendJson(ex, 200, """
                        {
                          "searchResult": {
                            "totalResultCount": 1,
                            "searchURL": "https://www.amazon.in/s?k=iphone",
                            "items": [
                              {
                                "asin": "B0CHX1W1XY",
                                "parentASIN": "B0CHXPARENT",
                                "detailPageURL": "https://www.amazon.in/dp/B0CHX1W1XY?tag=doraapps777-21",
                                "itemInfo": {
                                  "title": { "displayValue": "Apple iPhone 15 (128 GB) - Black" },
                                  "byLineInfo": { "brand": { "displayValue": "Apple" } },
                                  "features": { "displayValues": ["6.1-inch Super Retina XDR", "A16 Bionic chip", "48MP main camera"] },
                                  "classifications": { "productGroup": { "displayValue": "Wireless" } }
                                },
                                "images": {
                                  "primary": {
                                    "medium": { "url": "https://m.media-amazon.com/med.jpg" },
                                    "hiRes": { "url": "https://m.media-amazon.com/hires.jpg" }
                                  }
                                },
                                "customerReviews": { "count": 4210, "starRating": { "value": 4.5 } },
                                "browseNodeInfo": {
                                  "browseNodes": [{ "displayName": "Smartphones" }]
                                },
                                "offersV2": {
                                  "listings": [
                                    {
                                      "isBuyBoxWinner": false,
                                      "price": { "money": { "amount": 59999.0, "currency": "INR" } }
                                    },
                                    {
                                      "isBuyBoxWinner": true,
                                      "merchantInfo": { "name": "Appario Retail" },
                                      "availability": { "message": "In stock" },
                                      "condition": { "value": "New" },
                                      "price": {
                                        "money": { "amount": %.1f, "currency": "INR" },
                                        "savingBasis": { "money": { "amount": 69900.0, "currency": "INR" } }
                                      }
                                    }
                                  ]
                                }
                              }
                            ]
                          }
                        }
                        """.formatted(mockItemPrice));
            });

            mockServer.createContext("/catalog/v1/getItems", ex -> {
                if (handleCommonCatalogHeaders(ex)) return;
                getItemsCalls.incrementAndGet();
                sendJson(ex, 200, """
                        {
                          "itemsResult": {
                            "items": [
                              {
                                "asin": "B0CHX1W1XY",
                                "detailPageURL": "https://www.amazon.in/dp/B0CHX1W1XY?tag=doraapps777-21",
                                "itemInfo": {
                                  "title": { "displayValue": "Apple iPhone 15 (128 GB) - Black" },
                                  "byLineInfo": { "brand": { "displayValue": "Apple" } },
                                  "features": { "displayValues": ["6.1-inch Super Retina XDR", "48MP main camera"] },
                                  "classifications": { "productGroup": { "displayValue": "Wireless" } }
                                },
                                "images": {
                                  "primary": {
                                    "hiRes": { "url": "https://m.media-amazon.com/hires.jpg" }
                                  }
                                },
                                "customerReviews": { "count": 4210, "starRating": { "value": 4.6 } },
                                "offersV2": {
                                  "listings": [
                                    {
                                      "isBuyBoxWinner": true,
                                      "availability": { "message": "In stock" },
                                      "condition": { "value": "New" },
                                      "price": {
                                        "money": { "amount": %.1f, "currency": "INR" },
                                        "savingBasis": { "money": { "amount": 69900.0, "currency": "INR" } }
                                      }
                                    }
                                  ]
                                }
                              }
                            ]
                          }
                        }
                        """.formatted(mockItemPrice));
            });

            mockServer.createContext("/catalog/v1/listFeeds", ex -> {
                if (handleCommonCatalogHeaders(ex)) return;
                sendJson(ex, 200, """
                        {
                          "feeds": [
                            {
                              "feedName": "india_electronics_feed.tsv.gz",
                              "feedType": "PRODUCT_FEEDS",
                              "size": 1048576,
                              "md5": "abc123",
                              "lastUpdated": "2026-12-31T08:00:00Z"
                            }
                          ]
                        }
                        """);
            });

            mockServer.createContext("/catalog/v1/getFeed", ex -> {
                if (handleCommonCatalogHeaders(ex)) return;
                sendJson(ex, 200, """
                        {"url":"https://s3.eu-west-1.amazonaws.com/example/india_electronics_feed.tsv.gz?sig=1"}
                        """);
            });

            mockServer.start();
        }

        String baseUrl = "http://127.0.0.1:" + mockPort;
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:dzone_creators_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL");
        registry.add("spring.flyway.enabled", () -> "false");
        registry.add("dzone.python-ml.enabled", () -> "false");
        registry.add("dzone.keepalive.enabled", () -> "false");
        registry.add("dzone.affiliate.refresh-enabled", () -> "false");
        registry.add("dzone.affiliate.amazon-tag", () -> "doraapps777-21");
        registry.add("dzone.affiliate.amazon-credential-id", () -> "test-creators-cred-id");
        registry.add("dzone.affiliate.amazon-credential-secret", () -> "test-creators-secret-never-leak");
        registry.add("dzone.affiliate.amazon-credential-version", () -> "3.2");
        registry.add("dzone.affiliate.amazon-marketplace", () -> "www.amazon.in");
        registry.add("dzone.affiliate.amazon-creators-base-url", () -> baseUrl);
        registry.add("dzone.affiliate.amazon-auth-endpoint", () -> baseUrl + "/oauth2/token");
    }

    @AfterAll
    static void stopMockServer() {
        if (mockServer != null) {
            mockServer.stop(0);
            mockServer = null;
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private AppProperties properties;
    @Autowired private AmazonCreatorsApiClient creatorsClient;
    @Autowired private AffiliatePriceService affiliateService;
    @Autowired private AffiliatePriceController controller;
    @Autowired private AffiliateProductRepository productRepo;
    @Autowired private CatalogItemRepository catalogItemRepo;
    @Autowired private PriceDropAlertRepository alertRepo;

    @BeforeEach
    void resetState() {
        SecurityContextHolder.clearContext();
        tokenCalls.set(0);
        getItemsCalls.set(0);
        failNextCatalogWith401.set(0);
        mockItemPrice = 54999.0;
        properties.getAffiliate().setAmazonCredentialVersion("3.2");
        creatorsClient.clearToken();
    }

    @Test
    void statusNeverLeaksCredentialsAndAdminRoutesRequireAuth() throws Exception {
        String json = mockMvc.perform(get("/api/affiliate/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amazonCreatorsConfigured").value(true))
                .andExpect(jsonPath("$.amazonCreatorsVersion").value("3.2"))
                .andExpect(jsonPath("$.amazonMarketplace").value("www.amazon.in"))
                .andReturn().getResponse().getContentAsString();

        assertFalse(json.contains("test-creators-cred-id"));
        assertFalse(json.contains("test-creators-secret-never-leak"));

        mockMvc.perform(get("/api/affiliate/admin/amazon/search").param("q", "iphone"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/affiliate/admin/amazon/import")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"asins\":[\"B0CHX1W1XY\"]}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/affiliate/admin/amazon/feeds"))
                .andExpect(status().isUnauthorized());

        // Non-admin user receives 403
        setAuth("normal_buyer", "buyer@dzone.test");
        assertThrows(ResponseStatusException.class,
                () -> controller.searchAmazonCatalog("iphone", null, 10, 1, null, null));
    }

    @Test
    void lwaV32SearchImportRefreshAndAlertTriggerWorkEndToEnd() {
        setAuth("admin_uid", properties.getAccess().getPrimaryAdminEmail());

        // 1. Search Amazon catalog via LWA v3.2
        Map<String, Object> search = controller.searchAmazonCatalog("iphone 15", "Electronics", 5, 1, null, null);
        assertEquals(Boolean.TRUE, search.get("ok"));
        assertEquals(1, tokenCalls.get());
        assertTrue(lastTokenContentType.get().contains("application/json"));
        assertTrue(lastTokenBody.get().contains("creatorsapi::default"));
        assertEquals("Bearer mock-creators-token-1", lastCatalogAuthHeader.get());
        assertEquals("www.amazon.in", lastMarketplaceHeader.get());

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) search.get("items");
        assertEquals(1, items.size());
        Map<String, Object> item = items.get(0);
        assertEquals("B0CHX1W1XY", item.get("asin"));
        assertEquals("https://m.media-amazon.com/hires.jpg", item.get("imageUrl"), "Should prefer hiRes image");
        assertEquals(54999.0, ((Number) item.get("price")).doubleValue(), "Should prefer Buy Box winner");
        assertEquals(69900.0, ((Number) item.get("mrp")).doubleValue());
        assertEquals("Mobiles & Tablets", item.get("suggestedCategory"));

        // 2. Import into both affiliate_products and catalog_items (reusing cached OAuth token!)
        Map<String, Object> imported = controller.importAmazonCatalog(Map.of(
                "asins", List.of("B0CHX1W1XY"),
                "target", "both"
        ));
        assertEquals(Boolean.TRUE, imported.get("ok"));
        assertEquals(1, imported.get("affiliateSaved"));
        assertEquals(1, imported.get("catalogSaved"));
        assertEquals(1, tokenCalls.get(), "OAuth2 token should be cached across calls");

        AffiliateProductEntity aff = productRepo.findById("amz-b0chx1w1xy").orElseThrow();
        assertEquals("B0CHX1W1XY", aff.getAmazonAsin());
        assertEquals(54999.0, aff.getAmazonPrice());
        assertEquals("amazon_creators_api", aff.getSource());
        assertFalse(aff.isReferencePrice());

        CatalogItemEntity cat = catalogItemRepo.findById("amz-b0chx1w1xy").orElseThrow();
        assertEquals("Amazon Creators API", cat.getSourceName());
        assertEquals("Mobiles & Tablets", cat.getCategory());
        assertTrue(cat.getMarketplaces().contains("Amazon"));

        // 3. Create price-drop alert & simulate Amazon price drop on refreshPrices (with 401 retry!)
        controller.createPriceAlert(Map.of(
                "id", "alert_amz_creators_1",
                "productId", "amz-b0chx1w1xy",
                "targetPrice", 50000
        ));
        mockItemPrice = 48999.0;
        failNextCatalogWith401.set(1);

        Map<String, Object> refresh = affiliateService.refreshPrices("test");
        assertEquals(Boolean.TRUE, refresh.get("ok"));
        assertTrue(((Number) refresh.get("amazonCreatorsUpdates")).intValue() >= 1);
        assertEquals(2, tokenCalls.get(), "401 should clear cache and refresh OAuth2 token once");
        assertEquals("triggered", alertRepo.findById("alert_amz_creators_1").orElseThrow().getStatus());
        assertEquals(48999.0, productRepo.findById("amz-b0chx1w1xy").orElseThrow().getAmazonPrice());

        // 4. Bulk feed listing & URL resolution
        Map<String, Object> feeds = controller.listAmazonFeeds();
        assertEquals(Boolean.TRUE, feeds.get("ok"));
        Map<String, Object> feedUrl = controller.getAmazonFeedUrl(Map.of("feedName", "india_electronics_feed.tsv.gz"));
        assertTrue(String.valueOf(feedUrl.get("url")).contains("india_electronics_feed.tsv.gz"));
    }

    @Test
    void cognitoV22UsesFormEncodingAndVersionHeader() {
        setAuth("admin_uid", properties.getAccess().getPrimaryAdminEmail());
        properties.getAffiliate().setAmazonCredentialVersion("2.2");

        Map<String, Object> res = controller.searchAmazonCatalog("samsung", null, 3, 1, null, null);
        assertEquals(Boolean.TRUE, res.get("ok"));
        assertTrue(lastTokenContentType.get().contains("application/x-www-form-urlencoded"));
        assertTrue(lastTokenBody.get().contains("creatorsapi%2Fdefault"));
        assertEquals("Bearer mock-creators-token-1, Version 2.2", lastCatalogAuthHeader.get());
    }

    @Test
    void resolveAffiliateRedirectUsesOnDemandCreatorsApiAndPersistsDirectUrl() throws Exception {
        AffiliateProductEntity item = new AffiliateProductEntity();
        item.setProductId("test-ondemand-amz");
        item.setBrand("Apple");
        item.setTitle("Apple iPhone 15 Test");
        item.setCategory("Mobiles & Tablets");
        item.setAmazonSearchQuery("Apple iPhone 15 128 GB");
        item.setAmazonPrice(57999);
        item.setFlipkartPrice(56999);
        item.setActive(true);
        productRepo.save(item);

        mockMvc.perform(get("/api/affiliate/go/amazon")
                        .param("productId", "test-ondemand-amz")
                        .param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDirectProduct").value(true))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/dp/B0CHX1W1XY")))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("tag=doraapps777-21")));

        AffiliateProductEntity saved = productRepo.findById("test-ondemand-amz").orElseThrow();
        assertEquals("B0CHX1W1XY", saved.getAmazonAsin());
        assertTrue(saved.getAmazonDirectUrl().contains("/dp/B0CHX1W1XY"));
    }

    private static boolean handleCommonCatalogHeaders(HttpExchange ex) throws IOException {
        lastCatalogAuthHeader.set(String.valueOf(ex.getRequestHeaders().getFirst("Authorization")));
        lastMarketplaceHeader.set(String.valueOf(ex.getRequestHeaders().getFirst("x-marketplace")));
        if (failNextCatalogWith401.getAndUpdate(v -> v > 0 ? v - 1 : 0) > 0) {
            sendJson(ex, 401, "{\"message\":\"Token expired\"}");
            return true;
        }
        return false;
    }

    private static String readBody(HttpExchange ex) throws IOException {
        return new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
    }

    private static void sendJson(HttpExchange ex, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private void setAuth(String uid, String email) {
        AuthUserPrincipal p = new AuthUserPrincipal(uid, email, "User", true);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(p, null, List.of())
        );
    }
}
