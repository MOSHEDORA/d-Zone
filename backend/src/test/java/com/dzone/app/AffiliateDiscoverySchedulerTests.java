package com.dzone.app;

import com.dzone.app.controller.AffiliatePriceController;
import com.dzone.app.model.AffiliateProductEntity;
import com.dzone.app.repository.AffiliateProductRepository;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.AffiliateDiscoverySchedulerService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:dzone_discovery_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "spring.flyway.enabled=false",
        "dzone.python-ml.enabled=false",
        "dzone.keepalive.enabled=false",
        "dzone.affiliate.refresh-enabled=false",
        "dzone.affiliate.discovery-enabled=true",
        "dzone.affiliate.discovery-cron=0 */15 * * * *"
})
class AffiliateDiscoverySchedulerTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private AffiliateDiscoverySchedulerService discoveryService;
    @Autowired private AffiliatePriceController controller;
    @Autowired private AffiliateProductRepository productRepo;

    @Test
    void discoveryRotatesBatchesWithAmazonFlipkartAndMeeshoLinks() throws Exception {
        long initialCount = productRepo.count();

        // Admin trigger required (401 when anonymous)
        mockMvc.perform(post("/api/affiliate/admin/discovery/run"))
                .andExpect(status().isUnauthorized());

        // Cycle 1: Smartphones batch (3 new products)
        Map<String, Object> run1 = discoveryService.runDiscoveryCycle("test_1");
        assertEquals(Boolean.TRUE, run1.get("ok"));
        assertEquals(3, ((Number) run1.get("added")).intValue());
        assertEquals(initialCount + 3, productRepo.count());

        AffiliateProductEntity nord = productRepo.findById("disc-mob-nordce4").orElseThrow();
        assertTrue(nord.getExtraStoresJson().contains("meesho"), "Discovered product should include Meesho link data");
        assertTrue(nord.getAmazonSearchQuery().contains("OnePlus"));
        assertTrue(nord.getFlipkartSearchQuery().contains("OnePlus"));

        // Cycle 2: Audio & Headphones batch (rotates to different products!)
        Map<String, Object> run2 = discoveryService.runDiscoveryCycle("test_2");
        assertEquals(Boolean.TRUE, run2.get("ok"));
        assertNotEquals(run1.get("batch"), run2.get("batch"));
        assertEquals(3, ((Number) run2.get("added")).intValue());
        assertEquals(initialCount + 6, productRepo.count());

        // Public status exposes discovery telemetry without secrets
        mockMvc.perform(get("/api/affiliate/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.discovery.enabled").value(true))
                .andExpect(jsonPath("$.discovery.cron").value("0 */15 * * * *"))
                .andExpect(jsonPath("$.discovery.runsCompleted").value(2));

        // Admin controller call works
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        new AuthUserPrincipal("admin_1", "jpavisualsmedia@gmail.com", "Admin", true),
                        null,
                        List.of()
                )
        );
        try {
            Map<String, Object> run3 = controller.runAffiliateDiscovery();
            assertEquals(Boolean.TRUE, run3.get("ok"));
            assertTrue(String.valueOf(run3.get("batch")).contains("Meesho"));
            assertEquals(initialCount + 9, productRepo.count());
            mockMvc.perform(get("/api/affiliate/go/meesho")
                            .param("productId", "disc-fash-anarkali")
                            .param("format", "json"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.isDirectProduct").value(true))
                    .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("https://www.meesho.com/")))
                    .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/p/gnh4rj")));
            mockMvc.perform(get("/api/affiliate/go/meesho")
                            .param("productId", "disc-fash-saree")
                            .param("format", "json"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.isDirectProduct").value(true))
                    .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.containsString("/p/gkzl0z")));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
