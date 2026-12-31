package com.dzone.app;

import com.dzone.app.controller.AffiliatePriceController;
import com.dzone.app.repository.AffiliateProductRepository;
import com.dzone.app.repository.PriceDropAlertRepository;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.AffiliatePriceService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:dzone_affiliate_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "spring.flyway.enabled=false",
        "dzone.python-ml.enabled=false",
        "dzone.keepalive.enabled=false",
        "dzone.affiliate.refresh-enabled=false",
        "dzone.affiliate.flipkart-token=secret_fk_token_should_not_leak",
        "dzone.affiliate.amazon-secret-key=secret_amz_key_should_not_leak"
})
class AffiliatePriceIntelligenceTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private AffiliatePriceService affiliateService;
    @Autowired private AffiliatePriceController controller;
    @Autowired private AffiliateProductRepository productRepo;
    @Autowired private PriceDropAlertRepository alertRepo;

    @Test
    void seededCatalogContains18ProductsAndMatchesFrontendContract() {
        List<Map<String, Object>> products = affiliateService.listProducts(null, null);
        assertEquals(18, products.size(), "Expected 18 curated affiliate reference products");

        Map<String, Object> iphone = affiliateService.getProduct("aff-mob-iphone15");
        assertEquals("Apple", iphone.get("brand"));
        assertEquals("https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=640&q=80", iphone.get("imageUrl"));
        assertTrue(iphone.get("extraStores") instanceof List<?>);
        assertTrue(iphone.get("highlights") instanceof List<?>);
        assertTrue(iphone.get("matchKeywords") instanceof List<?>);
        assertEquals(Boolean.TRUE, iphone.get("isReferencePrice"));

        List<Map<String, Object>> mobiles = affiliateService.listProducts("Mobiles & Tablets", "galaxy");
        assertEquals(1, mobiles.size());
        assertEquals("aff-mob-s24", mobiles.get(0).get("id"));
    }

    @Test
    void statusEndpointNeverExposesSecretCredentials() throws Exception {
        String json = mockMvc.perform(get("/api/affiliate/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.flipkartApiConfigured").value(true))
                .andExpect(jsonPath("$.productCount").value(18))
                .andReturn().getResponse().getContentAsString();

        assertFalse(json.contains("secret_fk_token_should_not_leak"));
        assertFalse(json.contains("secret_amz_key_should_not_leak"));
    }

    @Test
    void securityRulesAllowPublicReadAndGuestAlertPostWhileProtectingPrivateRoutes() throws Exception {
        mockMvc.perform(get("/api/affiliate/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(18));

        mockMvc.perform(get("/api/price-history/aff-mob-iphone15").param("days", "90"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productId").value("aff-mob-iphone15"))
                .andExpect(jsonPath("$.points").isArray())
                .andExpect(jsonPath("$.analysis.score").isNumber());

        mockMvc.perform(post("/api/price-alerts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "alert_guest_001",
                                  "productId": "aff-mob-iphone15",
                                  "title": "Apple iPhone 15",
                                  "currentPrice": 56499,
                                  "targetPrice": 50000,
                                  "channel": "browser"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.alert.id").value("alert_guest_001"))
                .andExpect(jsonPath("$.alert.status").value("active"));

        assertTrue(alertRepo.existsById("alert_guest_001"));

        mockMvc.perform(get("/api/price-alerts"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(delete("/api/price-alerts/alert_guest_001"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/affiliate/refresh"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void priceHistoryTracksLiveSnapshotsAndTriggersAlertsOnPriceDrop() {
        String pid = "aff-aud-boatairdopes";
        LocalDate today = LocalDate.now();

        // Create signed-in user alert
        setAuth("buyer_alert_1", "buyer1@dzone.test");
        Map<String, Object> created = controller.createPriceAlert(Map.of(
                "id", "alert_user_1",
                "productId", pid,
                "targetPrice", 1050,
                "channel", "email",
                "contact", "buyer1@dzone.test"
        ));
        assertEquals(Boolean.TRUE, created.get("ok"));
        assertEquals("active", ((Map<?, ?>) created.get("alert")).get("status"));

        // Another user cannot view or delete buyer_alert_1's alert
        setAuth("attacker_alert", "attacker@dzone.test");
        assertTrue(controller.listPriceAlerts(pid).isEmpty());
        ResponseStatusException forbidden = assertThrows(ResponseStatusException.class,
                () -> controller.deletePriceAlert("alert_user_1"));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());

        // Record multi-day snapshots culminating in a price drop below target
        affiliateService.updateProductPrices(pid, 1399.0, 1299.0, today.minusDays(2), "", "live_api");
        affiliateService.updateProductPrices(pid, 1249.0, 1199.0, today.minusDays(1), "", "live_api");
        Map<String, Object> dropResult = affiliateService.updateProductPrices(pid, 1099.0, 999.0, today, "Flash Sale", "live_api");
        assertEquals(1, dropResult.get("triggeredAlerts"));

        @SuppressWarnings("unchecked")
        Map<String, Object> history = affiliateService.getPriceHistory(pid, 30);
        assertEquals(Boolean.TRUE, history.get("isLiveFeed"));
        Map<String, Object> analysis = (Map<String, Object>) history.get("analysis");
        assertEquals("All-Time Low", analysis.get("label"));
        assertEquals("emerald", analysis.get("tone"));

        // Owner sees triggered alert and can delete it
        setAuth("buyer_alert_1", "buyer1@dzone.test");
        List<Map<String, Object>> ownAlerts = controller.listPriceAlerts(pid);
        assertEquals(1, ownAlerts.size());
        assertEquals("triggered", ownAlerts.get(0).get("status"));
        assertEquals(999.0, ((Number) ownAlerts.get(0).get("triggeredPrice")).doubleValue());

        Map<String, Object> deleted = controller.deletePriceAlert("alert_user_1");
        assertEquals(Boolean.TRUE, deleted.get("ok"));
        assertFalse(alertRepo.existsById("alert_user_1"));
        SecurityContextHolder.clearContext();

        // Confirm repository still holds seeded catalog intact
        assertTrue(productRepo.existsById(pid));
    }

    @Test
    void directProductUrlsResolveWithAffiliateTagsAndRespectAdminOverrides() throws Exception {
        // Flipkart direct URL resolved from stored product entity even when no url param is passed
        mockMvc.perform(get("/api/affiliate/go/flipkart")
                        .param("productId", "aff-aud-sonywh1000")
                        .param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDirectProduct").value(true))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/p/itm96f759ebab85d")))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("affid=")));

        // Direct Amazon URL gets Store ID tag=doraapps777-21 appended
        mockMvc.perform(get("/api/affiliate/go/amazon")
                        .param("url", "https://www.amazon.in/dp/B0CHX1W1XY")
                        .param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDirectProduct").value(true))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("https://www.amazon.in/dp/B0CHX1W1XY")))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("tag=doraapps777-21")));

        // Stored direct URL wins over a non-direct search URL
        mockMvc.perform(get("/api/affiliate/go/myntra")
                        .param("productId", "aff-app-levis-jeans")
                        .param("url", "https://www.myntra.com/levis-jeans?rawQuery=levis")
                        .param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDirectProduct").value(true))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/31284359/buy")));

        // BigBasket direct URL resolves from extraStores
        mockMvc.perform(get("/api/affiliate/go/bigbasket")
                        .param("productId", "aff-groc-fortune")
                        .param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDirectProduct").value(true))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/pd/274148/")));

        // Admin override persists exact Amazon ASIN/direct URL, and backfillDirectUrls never overwrites it
        affiliateService.updateProductPrices(
                "aff-mob-iphone15",
                null,
                null,
                LocalDate.now(),
                "",
                "admin_override",
                Map.of(
                        "amazonAsin", "b0chx1w1xy",
                        "amazonDirectUrl", "https://www.amazon.in/dp/B0CHX1W1XY",
                        "flipkartDirectUrl", "https://www.flipkart.com/custom-iphone/p/itmcustom123"
                )
        );
        affiliateService.backfillDirectUrls();

        mockMvc.perform(get("/api/affiliate/go/amazon")
                        .param("productId", "aff-mob-iphone15")
                        .param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDirectProduct").value(true))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/dp/B0CHX1W1XY")))
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("tag=doraapps777-21")));
        assertEquals(
                "https://www.flipkart.com/custom-iphone/p/itmcustom123",
                productRepo.findById("aff-mob-iphone15").orElseThrow().getFlipkartDirectUrl()
        );
    }

    private void setAuth(String uid, String email) {
        AuthUserPrincipal p = new AuthUserPrincipal(uid, email, "Buyer", true);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(p, null, List.of())
        );
    }
}
