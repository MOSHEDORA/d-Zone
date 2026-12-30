package com.dzone.app;

import com.dzone.app.config.RenderDatabaseUrlPostProcessor;
import com.dzone.app.model.ProductEntity;
import com.dzone.app.repository.ProductRepository;
import com.dzone.app.repository.SellerStoreRepository;
import com.dzone.app.repository.ServiceRegionConfigRepository;
import com.dzone.app.service.RenderKeepAliveService;
import com.dzone.app.verticals.food.FoodCartRepository;
import com.dzone.app.verticals.food.FoodOrderRepository;
import com.dzone.app.verticals.kirana.KiranaCartRepository;
import com.dzone.app.verticals.kirana.KiranaOrderRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:dzone_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "dzone.auth.allow-quick-signin=true",
        "dzone.auth.allow-dev-reset-code=true",
        "dzone.rate-limit.enabled=false",
        "dzone.geo.geoapify-api-key=test-geoapify-key"
})
class DzoneApplicationTests {

    @Autowired
    private com.dzone.app.repository.VerticalFeatureConfigRepository featureConfigRepo;

    @Autowired
    private com.dzone.app.repository.ServiceRegionConfigRepository serviceRegionConfigRepoForTest;

    @org.junit.jupiter.api.BeforeEach
    void enableAllVerticalsForLegacyIntegrationSuite() {
        // Legacy integration tests exercise Food, Pharmacy, and Home Services flows end-to-end.
        // Kakinada launch defaults (ACTIVE vs COMING_SOON) are explicitly verified in ProductionReadinessTests.
        featureConfigRepo.findAll().forEach(f -> {
            f.setStatus("ACTIVE");
            featureConfigRepo.save(f);
        });
        serviceRegionConfigRepoForTest.findById("default").ifPresent(cfg -> {
            if (!cfg.getActiveCitiesCsv().toLowerCase().contains("bengaluru")) {
                cfg.setActiveCitiesCsv("Kakinada, Bengaluru");
                serviceRegionConfigRepoForTest.save(cfg);
            }
        });
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private ProductRepository productRepo;

    @Autowired
    private RenderKeepAliveService keepAliveService;

    @Autowired
    private SellerStoreRepository sellerStoreRepo;

    @Autowired
    private ServiceRegionConfigRepository serviceRegionConfigRepo;

    @Autowired
    private KiranaCartRepository kiranaCartRepo;

    @Autowired
    private KiranaOrderRepository kiranaOrderRepo;

    @Autowired
    private FoodCartRepository foodCartRepo;

    @Test
    void healthCatalogAndServicesWork() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.backend").value("java-spring-boot"));

        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].productId").exists());

        mockMvc.perform(get("/api/catalog/online"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalProducts").isNumber());

        mockMvc.perform(get("/api/services/providers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].providerId").exists());
    }

    @Test
    void registerLoginCartCheckoutAndSupportFlow() throws Exception {
        String email = "testbuyer_" + System.currentTimeMillis() + "@dzone.in";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "Secret@123",
                                "displayName", "Test Buyer",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        JsonNode regJson = mapper.readTree(regRes.getResponse().getContentAsString());
        String token = regJson.get("token").asText();

        // Buyer cannot access admin overview
        mockMvc.perform(get("/api/store/admin/overview")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Cart + Checkout
        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", "prod_demo_kurta_01",
                                "size", "M",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productId").value("prod_demo_kurta_01"));

        mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Test Buyer",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "12 MG Road",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560001",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderIds[0]").exists());

        // Support ticket creation + SLA check
        mockMvc.perform(post("/api/support/tickets")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "category", "Order Issue",
                                "priority", "high",
                                "subject", "Need invoice copy",
                                "description", "Please share the GST invoice for my recent kurta order."
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket.ticketNumber").exists());
    }

    @Test
    void adminQuickSignInAndOverviewWork() throws Exception {
        mockMvc.perform(get("/api/auth/google-config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").isBoolean());

        mockMvc.perform(post("/api/auth/gmail")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "gmailtester@gmail.com",
                                "displayName", "Gmail Tester"
                        ))))
                .andExpect(status().isBadRequest());

        MvcResult loginRes = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isAdmin").value(true))
                .andReturn();

        String adminToken = mapper.readTree(loginRes.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(get("/api/store/admin/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.users").isArray())
                .andExpect(jsonPath("$.products").isArray());

        mockMvc.perform(post("/api/pymodel/smart-search")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "query", "AC repair near Indiranagar Bengaluru 560038 under 800",
                                "mode", "service",
                                "city", "Bengaluru"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.primaryCategory").value("AC & Appliance Repair"))
                .andExpect(jsonPath("$.detectedMaxPrice").value(800))
                .andExpect(jsonPath("$.resolvedLocation.city").value("Bengaluru"))
                .andExpect(jsonPath("$.nearbyVendorMatches").isArray());

        mockMvc.perform(post("/api/pymodel/service-apply-agent")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "prompt", "AC technician in Hyderabad 500081, 4 years experience",
                                "userName", "Karthik"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.draft.city").value("Hyderabad"))
                .andExpect(jsonPath("$.draft.experienceYears").value(4))
                .andExpect(jsonPath("$.draft.suggestedPackage.title").exists());
    }

    @Test
    void renderDatabaseUrlConversionAndSpaRoutingWork() throws Exception {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgres://dzone_user:p%40ssword@dpg-abc123.oregon-postgres.render.com/dzone_db");
        new RenderDatabaseUrlPostProcessor().postProcessEnvironment(env, new SpringApplication(DzoneApplication.class));

        assertEquals(
                "jdbc:postgresql://dpg-abc123.oregon-postgres.render.com:5432/dzone_db?sslmode=require",
                env.getProperty("spring.datasource.url")
        );
        assertEquals("org.postgresql.Driver", env.getProperty("spring.datasource.driver-class-name"));
        assertEquals("dzone_user", env.getProperty("spring.datasource.username"));
        assertEquals("p@ssword", env.getProperty("spring.datasource.password"));

        mockMvc.perform(get("/orders"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
    }

    @Test
    void forgotAndResetPasswordFlowWorks() throws Exception {
        String email = "reset_" + System.currentTimeMillis() + "@gmail.com";
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "Initial@123",
                                "displayName", "Reset Tester",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk());

        MvcResult forgotRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.verificationCode").isNotEmpty())
                .andReturn();

        String code = mapper.readTree(forgotRes.getResponse().getContentAsString())
                .get("verificationCode").asText();

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", email,
                                "code", code,
                                "newPassword", "Updated@456"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "Updated@456"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void endToEndSellerCreationApprovalAndProductListingWorks() throws Exception {
        String sellerEmail = "seller_" + System.currentTimeMillis() + "@gmail.com";

        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", sellerEmail,
                                "password", "SellerPass@123",
                                "displayName", "Riya Patel",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.uid").isNotEmpty())
                .andReturn();

        JsonNode regJson = mapper.readTree(regRes.getResponse().getContentAsString());
        String sellerToken = regJson.get("token").asText();
        String sellerUid = regJson.get("user").get("uid").asText();

        mockMvc.perform(put("/api/store/profile")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "displayName", "Riya Patel",
                                "email", sellerEmail,
                                "phone", "9876543210",
                                "addressLine", "14 MG Road",
                                "city", "Bengaluru",
                                "postalCode", "560001",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountMode").value("seller"));

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Patel Heritage Crafts",
                                "tagline", "Authentic artisan fashion & decor",
                                "categoryFocus", "Apparel & Fashion",
                                "registeredCategories", java.util.List.of("Apparel & Fashion", "Home & Kitchen"),
                                "city", "Bengaluru",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sellerId").value(sellerUid))
                .andExpect(jsonPath("$.storeName").value("Patel Heritage Crafts"));

        mockMvc.perform(put("/api/store/seller/payout-profile")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "beneficiaryName", "Riya Patel",
                                "bankName", "HDFC Bank",
                                "accountLast4", "4321",
                                "ifscCode", "HDFC0001234",
                                "upiId", "riya@okhdfc",
                                "gstNumber", "",
                                "settlementCycle", "T+2 Days"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountLast4").value("4321"));

        MvcResult kycSubmitRes = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Patel Heritage Crafts",
                                "legalName", "Riya Patel",
                                "proofType", "PAN Card",
                                "proofNumber", "ABCDE1234F",
                                "documentFileName", "pan-card-proof.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.record.status").value("pending_review"))
                .andReturn();

        String kycId = mapper.readTree(kycSubmitRes.getResponse().getContentAsString())
                .get("record").get("kycId").asText();

        mockMvc.perform(post("/api/geo-dispatch/vendor-location")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorType", "seller",
                                "businessName", "Patel Heritage Crafts",
                                "ownerName", "Riya Patel",
                                "categories", java.util.List.of("Apparel & Fashion"),
                                "city", "Bengaluru",
                                "areaName", "MG Road",
                                "postalCode", "560001",
                                "hasCoords", false,
                                "isOnline", false
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.location.city").value("Bengaluru"));

        MvcResult adminLoginRes = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        String adminToken = mapper.readTree(adminLoginRes.getResponse().getContentAsString())
                .get("token").asText();

        mockMvc.perform(patch("/api/kyc/" + kycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "decision", "verified",
                                "reviewNote", "Verified Seller KYC"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.record.status").value("verified"));

        mockMvc.perform(get("/api/kyc/me")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seller.status").value("verified"));

        MvcResult prodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Handloom Cotton Kurta",
                                "brand", "Patel Crafts",
                                "category", "Apparel & Fashion",
                                "subCategory", "Kurtas",
                                "description", "Breathable handloom kurta for everyday wear",
                                "price", 1299,
                                "mrp", 1799,
                                "attributes", Map.of("pattern", "Leaf Print", "washCare", "Gentle Machine Wash"),
                                "sizeStock", Map.of("M", 5, "L", 8),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Handloom Cotton Kurta"))
                .andExpect(jsonPath("$.attributes.pattern").value("Leaf Print"))
                .andExpect(jsonPath("$.stock").value(13))
                .andReturn();

        String createdProdId = mapper.readTree(prodRes.getResponse().getContentAsString())
                .get("productId").asText();

        MvcResult listRes = mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andReturn();
        String listBody = listRes.getResponse().getContentAsString();
        assertEquals(true, listBody.contains(createdProdId));
    }

    @Test
    void sellerPackDeliveryBoyDeliveredAndReturnRefundEndToEnd() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Register Seller & Admin, approve Seller KYC, create store + product (stock 10)
        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "selops_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Neha Crafts",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Neha Handlooms",
                                "tagline", "Authentic Apparel",
                                "categoryFocus", "Apparel & Fashion",
                                "registeredCategories", java.util.List.of("Apparel & Fashion"),
                                "city", "Bengaluru",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk());

        MvcResult kycRes = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Neha Handlooms",
                                "legalName", "Neha Sharma",
                                "proofType", "PAN Card",
                                "proofNumber", "NSXYZ1234K",
                                "documentFileName", "pan.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String kycId = mapper.readTree(kycRes.getResponse().getContentAsString()).get("record").get("kycId").asText();

        MvcResult adminLoginRes = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLoginRes.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(patch("/api/kyc/" + kycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified"))))
                .andExpect(status().isOk());

        MvcResult prodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Jaipur Indigo Kurta",
                                "brand", "Neha Handlooms",
                                "category", "Apparel & Fashion",
                                "subCategory", "Kurtas",
                                "description", "Pure cotton handblock kurta",
                                "price", 999,
                                "mrp", 1499,
                                "sizeStock", Map.of("M", 10),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stock").value(10))
                .andReturn();
        String prodId = mapper.readTree(prodRes.getResponse().getContentAsString()).get("productId").asText();

        // Guest (unauthenticated) must see live product & stock immediately
        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].stock").value(10));
        mockMvc.perform(get("/api/marketplace/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].stock").value(10));

        // Create a dedicated Delivery Boy employee user for strict role separation checks
        String riderEmail = "riderops_" + ts + "@dzone.in";
        mockMvc.perform(post("/api/store/admin/employees")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "fullName", "Ravi Rider",
                                "email", riderEmail,
                                "phone", "9876501234",
                                "department", "Logistics & Last Mile",
                                "roleTitle", "Delivery Boy",
                                "status", "active"
                        ))))
                .andExpect(status().isOk());
        MvcResult riderReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", riderEmail,
                                "password", "Rider@123",
                                "displayName", "Ravi Rider",
                                "accountMode", "employee"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String riderToken = mapper.readTree(riderReg.getResponse().getContentAsString()).get("token").asText();

        // 2. Register Buyer & place Order 1 (qty 2 -> stock becomes 8)
        MvcResult buyerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "buyops_" + ts + "@dzone.in",
                                "password", "Buyer@123",
                                "displayName", "Asha Nair",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(buyerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", prodId,
                                "size", "M",
                                "quantity", 2
                        ))))
                .andExpect(status().isOk());

        MvcResult co1 = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Asha Nair",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "12 MG Road",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560001",
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orders[0].sameDayDelivery").value(false))
                .andExpect(jsonPath("$.orders[0].deliverySla").value("Delivery in 2–5 Days"))
                .andReturn();
        String orderId1 = mapper.readTree(co1.getResponse().getContentAsString()).get("orderIds").get(0).asText();

        // 3. Seller confirms & packs -> verify Delivery Boy Queue auto-receives dispatch
        mockMvc.perform(patch("/api/store/orders/" + orderId1 + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "confirmed"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("confirmed"));

        mockMvc.perform(patch("/api/store/orders/" + orderId1 + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "packed"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("packed"));

        MvcResult sellerDispRes = mockMvc.perform(get("/api/delivery/dispatches?scope=seller")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatches[0].orderId").value(orderId1))
                .andExpect(jsonPath("$.dispatches[0].stage").value("ready_for_pickup"))
                .andExpect(jsonPath("$.dispatches[0].sameDayDelivery").value(false))
                .andReturn();
        String dispatchId1 = mapper.readTree(sellerDispRes.getResponse().getContentAsString())
                .get("dispatches").get(0).get("dispatchId").asText();

        // 4. Strict role rule: Seller CANNOT mark 'delivered' directly OR advance Delivery Boy dispatch stages (403)
        mockMvc.perform(patch("/api/store/orders/" + orderId1 + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "delivered"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isForbidden());

        // Delivery Boy closes forward order: picked -> taken -> delivered
        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "picked"))))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "taken"))))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("delivered"));

        mockMvc.perform(get("/api/store/orders?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.orderId=='" + orderId1 + "')].status").value("delivered"));

        // 5. Buyer requests Refund on delivered Order 1 -> duplicate blocked with 409
        MvcResult retRes1 = mockMvc.perform(post("/api/returns")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "type", "refund",
                                "orderSource", "marketplace",
                                "orderId", orderId1,
                                "reasonCategory", "Quality did not match expectation",
                                "reasonDetail", "Fabric slightly loose fit",
                                "refundMethod", "asha@upi"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.request.status").value("requested"))
                .andExpect(jsonPath("$.request.sellerId").isNotEmpty())
                .andReturn();
        String retId1 = mapper.readTree(retRes1.getResponse().getContentAsString())
                .get("request").get("requestId").asText();

        mockMvc.perform(post("/api/returns")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "type", "refund",
                                "orderSource", "marketplace",
                                "orderId", orderId1,
                                "reasonCategory", "Duplicate check",
                                "reasonDetail", "Should be rejected"
                        ))))
                .andExpect(status().isConflict());

        // 6. Seller schedules rider pickup -> Delivery Boy picks & takes back to Seller -> Seller closes refund & restocks (8 + 2 = 10)
        MvcResult pickupSched = mockMvc.perform(patch("/api/returns/" + retId1)
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "status", "pickup_scheduled",
                                "resolutionNote", "Rider assigned for pickup"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.request.status").value("pickup_scheduled"))
                .andExpect(jsonPath("$.dispatch.sourceType").value("return_pickup"))
                .andReturn();
        String returnDispatchId = mapper.readTree(pickupSched.getResponse().getContentAsString())
                .get("dispatch").get("dispatchId").asText();

        mockMvc.perform(patch("/api/delivery/dispatches/" + returnDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "picked"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/returns?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requests[?(@.requestId=='" + retId1 + "')].status").value("picked_up"));

        // Delivery Boy cannot mark a refund pickup 'delivered' to bypass Seller receipt
        mockMvc.perform(patch("/api/delivery/dispatches/" + returnDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/delivery/dispatches/" + returnDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "returning_to_seller"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("returning_to_seller"));

        mockMvc.perform(patch("/api/delivery/dispatches/" + returnDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "returned_to_seller"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("returned_to_seller"));

        // Pure Delivery Boy CANNOT close refund — only Seller can close after receiving parcel
        mockMvc.perform(patch("/api/delivery/dispatches/" + returnDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "closed_returned"))))
                .andExpect(status().isForbidden());

        // Seller closes refund after parcel is Returned to Seller
        mockMvc.perform(patch("/api/returns/" + retId1)
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "status", "completed",
                                "resolutionNote", "Verified returned kurta, refund settled"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.request.status").value("completed"));

        // Verify inventory restocked back to 10
        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].stock").value(10));

        // 7. Cancel-in-transit workflow: Order C (qty 1 -> stock 9), Seller packs -> Rider picks -> Buyer cancels -> Rider returns to Seller -> Seller closes cancelled (stock back to 10)
        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", prodId,
                                "size", "M",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk());

        MvcResult coCancel = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Asha Nair",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "12 MG Road",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560001",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String cancelOrderId = mapper.readTree(coCancel.getResponse().getContentAsString()).get("orderIds").get(0).asText();

        mockMvc.perform(patch("/api/store/orders/" + cancelOrderId + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "packed"))))
                .andExpect(status().isOk());

        MvcResult cancelDispList = mockMvc.perform(get("/api/delivery/dispatches?scope=all")
                        .header("Authorization", "Bearer " + riderToken))
                .andExpect(status().isOk())
                .andReturn();
        String cancelDispatchId = null;
        for (JsonNode d : mapper.readTree(cancelDispList.getResponse().getContentAsString()).get("dispatches")) {
            if (cancelOrderId.equals(d.get("orderId").asText())) {
                cancelDispatchId = d.get("dispatchId").asText();
                break;
            }
        }
        assertEquals(true, cancelDispatchId != null);

        mockMvc.perform(patch("/api/delivery/dispatches/" + cancelDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "picked"))))
                .andExpect(status().isOk());

        // Buyer cancels packed/picked order -> transitions to returning_to_seller, stock STILL 9 until Seller confirms parcel back
        mockMvc.perform(post("/api/store/orders/" + cancelOrderId + "/cancel")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("returning_to_seller"));

        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].stock").value(9));

        // Delivery Boy brings cancelled parcel back to Seller -> returned_to_seller; Delivery Boy CANNOT close
        mockMvc.perform(patch("/api/delivery/dispatches/" + cancelDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "returned_to_seller"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("returned_to_seller"));

        mockMvc.perform(patch("/api/delivery/dispatches/" + cancelDispatchId)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "closed_cancelled"))))
                .andExpect(status().isForbidden());

        // Seller confirms parcel back & closes cancelled order -> status 'cancelled', stock restored to 10
        mockMvc.perform(post("/api/store/orders/" + cancelOrderId + "/close-return")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("cancelled"));

        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].stock").value(10));

        // 8. Place Order 2 (qty 1 -> stock 9), Seller packs -> Delivery Boy finishes picked/taken/delivered -> Replacement flow
        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", prodId,
                                "size", "M",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk());

        MvcResult co2 = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Asha Nair",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "12 MG Road",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560001",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String orderId2 = mapper.readTree(co2.getResponse().getContentAsString()).get("orderIds").get(0).asText();

        mockMvc.perform(patch("/api/store/orders/" + orderId2 + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "packed"))))
                .andExpect(status().isOk());

        MvcResult disp2Res = mockMvc.perform(get("/api/delivery/dispatches?scope=all")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String dispatchId2 = null;
        for (JsonNode d : mapper.readTree(disp2Res.getResponse().getContentAsString()).get("dispatches")) {
            if (orderId2.equals(d.get("orderId").asText())) {
                dispatchId2 = d.get("dispatchId").asText();
                break;
            }
        }
        assertEquals(true, dispatchId2 != null);

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId2)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "taken"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/store/orders?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.orderId=='" + orderId2 + "')].status").value("shipped"));

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId2)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/store/orders?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.orderId=='" + orderId2 + "')].status").value("delivered"));

        MvcResult repRes = mockMvc.perform(post("/api/returns")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "type", "replacement",
                                "orderSource", "marketplace",
                                "orderId", orderId2,
                                "replacementSize", "L",
                                "reasonCategory", "Wrong size / option delivered",
                                "reasonDetail", "Need L size instead of M"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String repId = mapper.readTree(repRes.getResponse().getContentAsString())
                .get("request").get("requestId").asText();

        MvcResult repPacked = mockMvc.perform(patch("/api/returns/" + repId)
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "replacement_packed"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.sourceType").value("replacement"))
                .andReturn();
        String repDispatchId = mapper.readTree(repPacked.getResponse().getContentAsString())
                .get("dispatch").get("dispatchId").asText();

        mockMvc.perform(patch("/api/delivery/dispatches/" + repDispatchId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "taken"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/returns?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requests[?(@.requestId=='" + repId + "')].status").value("replacement_out_for_delivery"));

        mockMvc.perform(patch("/api/delivery/dispatches/" + repDispatchId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/returns?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requests[?(@.requestId=='" + repId + "')].status").value("completed"));
    }

    @Test
    void foodCategoryAndServiceEstimationFlowEndToEnd() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Verify Food & Restaurants seeded items & Same-Day delivery SLA on Food checkout
        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.category=='Food & Restaurants')]").exists());

        MvcResult foodCustReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "foodie_" + ts + "@dzone.in",
                                "password", "Food@1234",
                                "displayName", "Riya Eats",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String foodCustToken = mapper.readTree(foodCustReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + foodCustToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", "prod_food_biryani_01",
                                "size", "Regular",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + foodCustToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Riya Eats",
                                "buyerPhone", "9876501234",
                                "shippingAddress", "42 Indiranagar",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560038",
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orders[0].sameDayDelivery").value(true))
                .andExpect(jsonPath("$.orders[0].deliverySla").value("Same-Day · 20–45 mins"));

        mockMvc.perform(get("/api/services/offerings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].visitingCharge").isNumber())
                .andExpect(jsonPath("$[0].serviceCharge").isNumber())
                .andExpect(jsonPath("$[0].estimateMax").isNumber());

        // 2. Service Supplier registers & creates offering with detailed cost breakdown & estimate
        MvcResult supReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "srvpro_" + ts + "@dzone.in",
                                "password", "Pro@1234",
                                "displayName", "Karthik Cooling Pro",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String supToken = mapper.readTree(supReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/services/providers/me")
                        .header("Authorization", "Bearer " + supToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "businessName", "Karthik HVAC Care",
                                "ownerName", "Karthik",
                                "city", "Bengaluru",
                                "areaName", "Indiranagar",
                                "postalCode", "560038",
                                "categories", java.util.List.of("AC & Appliance Repair"),
                                "isOnline", true
                        ))))
                .andExpect(status().isOk());

        MvcResult offRes = mockMvc.perform(post("/api/services/offerings")
                        .header("Authorization", "Bearer " + supToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("category", "AC & Appliance Repair"),
                                Map.entry("title", "Split AC Jet Pump + PCB Diagnostics"),
                                Map.entry("description", "Thorough AC chemical foam wash with doorstep inspection"),
                                Map.entry("durationMins", 75),
                                Map.entry("price", 699),
                                Map.entry("mrp", 1199),
                                Map.entry("visitingCharge", 149),
                                Map.entry("serviceCharge", 550),
                                Map.entry("estimateMin", 699),
                                Map.entry("estimateMax", 1850),
                                Map.entry("pricingUnit", "Per Appliance"),
                                Map.entry("estimateNote", "Visiting fee adjusted against repair bill"),
                                Map.entry("costItems", java.util.List.of(
                                        Map.of("label", "Doorstep Inspection", "amount", 149),
                                        Map.of("label", "Jet Wash & Labor", "amount", 550)
                                )),
                                Map.entry("warrantyDays", 30),
                                Map.entry("stock", 10)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visitingCharge").value(149.0))
                .andExpect(jsonPath("$.serviceCharge").value(550.0))
                .andExpect(jsonPath("$.estimateMax").value(1850.0))
                .andExpect(jsonPath("$.pricingUnit").value("Per Appliance"))
                .andExpect(jsonPath("$.costItems[0].label").value("Doorstep Inspection"))
                .andReturn();
        String offeringId = mapper.readTree(offRes.getResponse().getContentAsString()).get("offeringId").asText();

        // 3. Buyer books the offering -> verify estimate carries onto booking -> Supplier quotes -> Buyer approves
        MvcResult custReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "srvcust_" + ts + "@dzone.in",
                                "password", "Cust@1234",
                                "displayName", "Divya Menon",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String custToken = mapper.readTree(custReg.getResponse().getContentAsString()).get("token").asText();

        MvcResult bookRes = mockMvc.perform(post("/api/services/bookings")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("buyerName", "Divya Menon"),
                                Map.entry("buyerPhone", "9988776655"),
                                Map.entry("serviceAddress", "Flat 302, Indiranagar 100ft Rd"),
                                Map.entry("city", "Bengaluru"),
                                Map.entry("postalCode", "560038"),
                                Map.entry("category", "AC & Appliance Repair"),
                                Map.entry("serviceTitle", "Split AC Jet Pump + PCB Diagnostics"),
                                Map.entry("packageId", offeringId),
                                Map.entry("durationMins", 75),
                                Map.entry("price", 699),
                                Map.entry("paymentMethod", "COD"),
                                Map.entry("scheduledDate", "2026-12-18"),
                                Map.entry("scheduledSlot", "10:00 AM - 12:00 PM")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.visitingCharge").value(149.0))
                .andExpect(jsonPath("$.booking.serviceCharge").value(550.0))
                .andExpect(jsonPath("$.booking.estimatedTotalMax").value(1850.0))
                .andReturn();
        String bookingId = mapper.readTree(bookRes.getResponse().getContentAsString())
                .get("booking").get("bookingId").asText();

        // Provider accepts alert -> submits inspection cost quote -> Customer approves quote
        MvcResult alertsRes = mockMvc.perform(get("/api/services/alerts")
                        .header("Authorization", "Bearer " + supToken))
                .andExpect(status().isOk())
                .andReturn();
        String alertId = null;
        for (JsonNode a : mapper.readTree(alertsRes.getResponse().getContentAsString())) {
            if (bookingId.equals(a.get("bookingId").asText())) {
                alertId = a.get("alertId").asText();
                break;
            }
        }
        assertEquals(true, alertId != null);

        mockMvc.perform(post("/api/services/alerts/" + alertId + "/accept")
                        .header("Authorization", "Bearer " + supToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("accepted"));

        mockMvc.perform(patch("/api/services/bookings/" + bookingId + "/estimate")
                        .header("Authorization", "Bearer " + supToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "visitingCharge", 149,
                                "serviceCharge", 550,
                                "quotedEstimateAmount", 1199,
                                "quotedBreakdownNote", "Inspection ₹149 + Wash ₹550 + Capacitor Replacement ₹500"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estimateStatus").value("quoted"))
                .andExpect(jsonPath("$.quotedEstimateAmount").value(1199.0));

        mockMvc.perform(post("/api/services/bookings/" + bookingId + "/approve-estimate")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estimateStatus").value("approved"))
                .andExpect(jsonPath("$.price").value(1199.0));
    }

    @Test
    void geoapifyConfigAndSeparateVerticalTablesWithCodesWorkEndToEnd() throws Exception {
        // 1. Geoapify public map config & fallback-safe locate endpoint
        mockMvc.perform(get("/api/geo-dispatch/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("geoapify"))
                .andExpect(jsonPath("$.geoapifyApiKey").isNotEmpty())
                .andExpect(jsonPath("$.geoapifyTileTemplate").exists());

        mockMvc.perform(get("/api/geo-dispatch/locate")
                        .param("city", "Bengaluru")
                        .param("postalCode", "560001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").isNotEmpty())
                .andExpect(jsonPath("$.lat").isNumber())
                .andExpect(jsonPath("$.lng").isNumber());

        // 2. Separate vertical SQL tables endpoint returns all 5 verticals & codes
        mockMvc.perform(get("/api/verticals/tables"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tables.length()").value(5))
                .andExpect(jsonPath("$.tables[0].tableName").value("kirana_items"))
                .andExpect(jsonPath("$.tables[0].codePrefix").value("KRN-"))
                .andExpect(jsonPath("$.tables[1].tableName").value("food_items"))
                .andExpect(jsonPath("$.tables[1].codePrefix").value("FOD-"))
                .andExpect(jsonPath("$.tables[2].tableName").value("medicine_items"))
                .andExpect(jsonPath("$.tables[2].codePrefix").value("MED-"))
                .andExpect(jsonPath("$.tables[3].tableName").value("service_offerings"))
                .andExpect(jsonPath("$.tables[3].codePrefix").value("SRV-"))
                .andExpect(jsonPath("$.tables[4].tableName").value("marketplace_other_items"))
                .andExpect(jsonPath("$.tables[4].codePrefix").value("MKT-"));

        // 3. Individual vertical endpoints work cleanly
        mockMvc.perform(get("/api/verticals/kirana"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codePrefix").value("KRN-"))
                .andExpect(jsonPath("$.tableName").value("kirana_items"));

        mockMvc.perform(get("/api/verticals/food"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codePrefix").value("FOD-"))
                .andExpect(jsonPath("$.tableName").value("food_items"));

        mockMvc.perform(get("/api/verticals/medicines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codePrefix").value("MED-"))
                .andExpect(jsonPath("$.tableName").value("medicine_items"));

        mockMvc.perform(get("/api/verticals/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codePrefix").value("SRV-"))
                .andExpect(jsonPath("$.tableName").value("service_offerings"));

        mockMvc.perform(get("/api/verticals/others"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.codePrefix").value("MKT-"))
                .andExpect(jsonPath("$.tableName").value("marketplace_other_items"));

        // 4. Verify Food vertical code (FOD-), create Kirana (KRN-) & Medicine (MED-) items, and verify KRN- order prefix
        MvcResult foodListRes = mockMvc.perform(get("/api/verticals/food"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode foodItems = mapper.readTree(foodListRes.getResponse().getContentAsString()).get("items");
        assertEquals(true, foodItems.size() > 0);
        assertEquals(true, foodItems.get(0).get("itemCode").asText().startsWith("FOD-"));

        MvcResult sellerLoginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "seller@dzone.in",
                                "password", "Demo@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerLoginRes.getResponse().getContentAsString()).get("token").asText();

        MvcResult krnProdRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Aashirvaad Shudh Chakki Atta 5kg",
                                "brand", "Aashirvaad",
                                "category", "Groceries & Essentials",
                                "subCategory", "Atta, Rice & Dal",
                                "description", "Freshly milled whole wheat atta",
                                "price", 249,
                                "mrp", 285,
                                "attributes", Map.of("expiryDate", "2027-06-30", "fssaiLicense", "FSSAI-10019011005"),
                                "sizeStock", Map.of("Standard", 20),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verticalCode").exists())
                .andReturn();
        JsonNode krnProd = mapper.readTree(krnProdRes.getResponse().getContentAsString());
        String kiranaProductId = krnProd.get("productId").asText();

        mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Dolo 650mg Strip of 15",
                                "brand", "Micro Labs",
                                "category", "Health & Wellness",
                                "subCategory", "Fever & Pain Relief",
                                "description", "Paracetamol 650mg tablets",
                                "price", 34,
                                "mrp", 38,
                                "attributes", Map.of("batchNumber", "DL650-B9", "expiryDate", "2027-12-31", "prescriptionType", "OTC (No Prescription)"),
                                "sizeStock", Map.of("Standard", 40),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verticalCode").exists());

        MvcResult krnListRes = mockMvc.perform(get("/api/verticals/kirana"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode krnItems = mapper.readTree(krnListRes.getResponse().getContentAsString()).get("items");
        assertEquals(true, krnItems.size() > 0);
        assertEquals(true, krnItems.get(0).get("itemCode").asText().startsWith("KRN-"));

        MvcResult medListRes = mockMvc.perform(get("/api/verticals/medicines"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode medItems = mapper.readTree(medListRes.getResponse().getContentAsString()).get("items");
        assertEquals(true, medItems.size() > 0);
        assertEquals(true, medItems.get(0).get("itemCode").asText().startsWith("MED-"));

        String email = "verttest_" + System.currentTimeMillis() + "@gmail.com";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "VertPass@123",
                                "displayName", "Vertical Tester",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(regRes.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", kiranaProductId,
                                "size", "Standard",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk());

        MvcResult checkoutRes = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Vertical Tester",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "50 Indiranagar 100ft Rd",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560038",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderIds[0]").exists())
                .andReturn();
        String placedOrderId = mapper.readTree(checkoutRes.getResponse().getContentAsString())
                .get("orderIds").get(0).asText();

        MvcResult myOrdersRes = mockMvc.perform(get("/api/store/orders")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andReturn();
        String placedOrderNumber = "";
        for (JsonNode ord : mapper.readTree(myOrdersRes.getResponse().getContentAsString())) {
            if (placedOrderId.equals(ord.get("orderId").asText())) {
                placedOrderNumber = ord.get("orderNumber").asText();
                break;
            }
        }
        assertEquals(true, placedOrderNumber.startsWith("KRN-"));

        // 5. Separate vertical bags (Food + Medicines), vertical seller search, and Zomato/Swiggy live path tracking
        MvcResult medProdList = mockMvc.perform(get("/api/verticals/medicines"))
                .andExpect(status().isOk())
                .andReturn();
        String medProductId = mapper.readTree(medProdList.getResponse().getContentAsString())
                .get("items").get(0).get("productId").asText();

        MvcResult foodProdList = mockMvc.perform(get("/api/verticals/food"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode foodItemsNode = mapper.readTree(foodProdList.getResponse().getContentAsString()).get("items");
        String foodProductId = foodItemsNode.get(0).get("productId").asText();
        for (JsonNode fi : foodItemsNode) {
            if ("usr_demo_seller".equals(fi.get("sellerId").asText())) {
                foodProductId = fi.get("productId").asText();
                break;
            }
        }

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", foodProductId,
                                "size", "Standard",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vertical").value("food"));

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", medProductId,
                                "size", "Standard",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vertical").value("medicines"));

        // Checkout ONLY the Food bag; Medicines item must remain in cart!
        MvcResult foodCheckoutRes = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Vertical Tester",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "50 Indiranagar 100ft Rd",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560038",
                                "paymentMethod", "COD",
                                "vertical", "food"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orders[0].orderNumber").exists())
                .andReturn();
        JsonNode foodOrdNode = mapper.readTree(foodCheckoutRes.getResponse().getContentAsString()).get("orders").get(0);
        String foodOrderId = foodOrdNode.get("orderId").asText();
        assertEquals(true, foodOrdNode.get("orderNumber").asText().startsWith("FOD-"));

        mockMvc.perform(get("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].vertical").value("medicines"));

        // Separate vertical seller smart-search scoping
        mockMvc.perform(post("/api/pymodel/smart-search")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "query", "biryani",
                                "mode", "product",
                                "vertical", "food",
                                "city", "Bengaluru"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.nearbyVendorMatches").isArray());

        // Seller packs Food order -> Rider pushes live GPS -> Buyer fetches real-time Geoapify route path
        mockMvc.perform(patch("/api/store/orders/" + foodOrderId + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "status", "packed",
                                "trackingCode", "FOD-TRK-101"
                        ))))
                .andExpect(status().isOk());

        MvcResult dispatchesRes = mockMvc.perform(get("/api/delivery/dispatches?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andReturn();
        String foodDispatchId = "";
        for (JsonNode d : mapper.readTree(dispatchesRes.getResponse().getContentAsString()).get("dispatches")) {
            if (foodOrderId.equals(d.get("orderId").asText())) {
                foodDispatchId = d.get("dispatchId").asText();
                break;
            }
        }
        assertEquals(true, !foodDispatchId.isBlank());

        mockMvc.perform(post("/api/delivery/dispatches/" + foodDispatchId + "/location")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "riderLat", 12.9765,
                                "riderLng", 77.6245,
                                "etaMinutes", 9,
                                "deliveryNote", "Near Indiranagar 100ft signal"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.riderLat").value(12.9765))
                .andExpect(jsonPath("$.dispatch.etaMinutes").value(9));

        mockMvc.perform(get("/api/delivery/track/" + foodOrderId)
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.orderNumber").exists())
                .andExpect(jsonPath("$.waypoints.length()").isNumber())
                .andExpect(jsonPath("$.riderLat").value(12.9765))
                .andExpect(jsonPath("$.pickupLat").isNumber())
                .andExpect(jsonPath("$.dropLat").isNumber());

        // 6. Strict 20 km radius cap for Kirana, Food, and Medicines
        mockMvc.perform(get("/api/geo-dispatch/nearby-preview")
                        .param("type", "order")
                        .param("category", "Health & Wellness")
                        .param("city", "Bengaluru")
                        .param("postalCode", "560001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maxRadiusKm").value(20))
                .andExpect(jsonPath("$.rings.length()").value(4))
                .andExpect(jsonPath("$.rings[3].radiusKm").value(20));

        MvcResult foodBroadcastRes = mockMvc.perform(post("/api/geo-dispatch/broadcasts")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "broadcastType", "order",
                                "referenceId", foodOrderId,
                                "referenceNumber", "FOD-RAD20",
                                "category", "Food & Restaurants",
                                "title", "Hyderabadi Dum Biryani",
                                "buyerCity", "Bengaluru",
                                "buyerPostalCode", "560038"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.broadcast.ringsKm.length()").value(4))
                .andExpect(jsonPath("$.broadcast.ringsKm[3]").value(20))
                .andReturn();
        assertEquals(20, mapper.readTree(foodBroadcastRes.getResponse().getContentAsString())
                .get("broadcast").get("ringsKm").get(3).asInt());
    }

    @Test
    void adminSellerProductsAndOutOfStockOverOneMonthAlertWorks() throws Exception {
        MvcResult sellerLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "seller@dzone.in",
                                "password", "Demo@123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerLogin.getResponse().getContentAsString()).get("token").asText();

        MvcResult createdRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Vintage Brass Tea Kettle",
                                "brand", "Heritage Craft",
                                "category", "Home & Kitchen",
                                "subCategory", "Cookware",
                                "description", "Handcrafted brass kettle",
                                "price", 1599,
                                "mrp", 1999,
                                "sizeStock", Map.of("Standard", 0),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stock").value(0))
                .andExpect(jsonPath("$.outOfStockSince").isNotEmpty())
                .andExpect(jsonPath("$.outOfStockAlertOver30Days").value(false))
                .andReturn();
        String productId = mapper.readTree(createdRes.getResponse().getContentAsString()).get("productId").asText();

        // Backdate outOfStockSince to 35 days ago (> 1 month)
        ProductEntity ent = productRepo.findById(productId).orElseThrow();
        ent.setOutOfStockSince(java.time.Instant.now().minusSeconds(35L * 86_400L));
        productRepo.save(ent);

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        MvcResult ovRes = mockMvc.perform(get("/api/store/admin/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sellers").isArray())
                .andExpect(jsonPath("$.products").isArray())
                .andReturn();
        JsonNode ov = mapper.readTree(ovRes.getResponse().getContentAsString());
        boolean foundAlert = false;
        for (JsonNode prod : ov.get("products")) {
            if (productId.equals(prod.get("productId").asText())) {
                assertEquals(true, prod.get("outOfStockDays").asLong() >= 35L);
                assertEquals(true, prod.get("outOfStockAlertOver30Days").asBoolean());
                foundAlert = true;
                break;
            }
        }
        assertEquals(true, foundAlert);

        // Restocking clears OOS duration & >30d alert
        mockMvc.perform(patch("/api/store/products/" + productId)
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "sizeStock", Map.of("Standard", 5),
                                "stock", 5,
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stock").value(5))
                .andExpect(jsonPath("$.outOfStockDays").value(0))
                .andExpect(jsonPath("$.outOfStockAlertOver30Days").value(false));
    }

    @Test
    void verticalMiniAppsIsolateProductsCartsAndOrders() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Dedicated health endpoints for each mini-app
        mockMvc.perform(get("/api/kirana/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tables.items").value("kirana_items"))
                .andExpect(jsonPath("$.tables.cart").value("kirana_cart_items"))
                .andExpect(jsonPath("$.tables.orders").value("kirana_orders"));
        mockMvc.perform(get("/api/food/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tables.items").value("food_items"))
                .andExpect(jsonPath("$.tables.cart").value("food_cart_items"))
                .andExpect(jsonPath("$.tables.orders").value("food_orders"));
        mockMvc.perform(get("/api/pharmacy/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tables.items").value("medicine_items"))
                .andExpect(jsonPath("$.tables.cart").value("medicine_cart_items"))
                .andExpect(jsonPath("$.tables.orders").value("medicine_orders"));
        mockMvc.perform(get("/api/marketplace/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tables.items").value("marketplace_other_items"))
                .andExpect(jsonPath("$.tables.cart").value("marketplace_cart_items"))
                .andExpect(jsonPath("$.tables.orders").value("marketplace_orders"));

        // 2. Register and approve a multi-vertical seller
        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "multiapp_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Multi App Vendor",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Multi App Vendor",
                                "tagline", "Fresh & Fashion",
                                "categoryFocus", "Groceries & Essentials",
                                "registeredCategories", java.util.List.of(
                                        "Groceries & Essentials",
                                        "Food & Restaurants",
                                        "Apparel & Fashion"
                                ),
                                "city", "Bengaluru",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk());

        MvcResult kycRes = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Multi App Vendor",
                                "legalName", "Multi Vendor",
                                "proofType", "PAN Card",
                                "proofNumber", "MVAPP1234L",
                                "documentFileName", "pan.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String kycId = mapper.readTree(kycRes.getResponse().getContentAsString()).get("record").get("kycId").asText();

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(patch("/api/kyc/" + kycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified", "reviewNote", "OK"))))
                .andExpect(status().isOk());

        // Create 1 Kirana product and 1 Food product
        MvcResult krnRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Organic Toor Dal 1kg",
                                "brand", "Kisan Fresh",
                                "category", "Groceries & Essentials",
                                "subCategory", "Staples & Dal",
                                "price", 160,
                                "mrp", 190,
                                "sizeStock", Map.of("Standard", 10),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String krnProductId = mapper.readTree(krnRes.getResponse().getContentAsString()).get("productId").asText();

        MvcResult fodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Masala Dosa Combo",
                                "brand", "Udupi Kitchen",
                                "category", "Food & Restaurants",
                                "subCategory", "South Indian",
                                "price", 140,
                                "mrp", 160,
                                "sizeStock", Map.of("Standard", 10),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String fodProductId = mapper.readTree(fodRes.getResponse().getContentAsString()).get("productId").asText();

        // 3. Verify /api/kirana/products & /api/food/products isolate products by vertical
        String krnCatalog = mockMvc.perform(get("/api/kirana/products")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String fodCatalog = mockMvc.perform(get("/api/food/products")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertEquals(true, krnCatalog.contains(krnProductId));
        assertEquals(false, krnCatalog.contains(fodProductId));
        assertEquals(true, fodCatalog.contains(fodProductId));
        assertEquals(false, fodCatalog.contains(krnProductId));

        // 4. Register buyer, test cross-vertical cart isolation, then checkout Kirana independently of Food bag
        MvcResult buyerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "minibuyer_" + ts + "@dzone.in",
                                "password", "Buyer@123",
                                "displayName", "Mini App Buyer",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(buyerReg.getResponse().getContentAsString()).get("token").asText();

        // Adding food item into kirana cart must fail
        mockMvc.perform(post("/api/kirana/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("productId", fodProductId, "size", "Standard", "quantity", 1))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/kirana/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("productId", krnProductId, "size", "Standard", "quantity", 2))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/food/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("productId", fodProductId, "size", "Standard", "quantity", 1))))
                .andExpect(status().isOk());

        assertEquals(true, kiranaCartRepo.count() >= 1);
        assertEquals(true, foodCartRepo.count() >= 1);

        MvcResult krnCheckout = mockMvc.perform(post("/api/kirana/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Mini App Buyer",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "12 Indiranagar",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560038",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vertical").value("kirana"))
                .andExpect(jsonPath("$.orders[0].orderNumber").exists())
                .andReturn();
        String krnOrdNum = mapper.readTree(krnCheckout.getResponse().getContentAsString()).get("orders").get(0).get("orderNumber").asText();
        assertEquals(true, krnOrdNum.startsWith("KRN-"));
        assertEquals(true, kiranaOrderRepo.count() >= 1);

        // Kirana cart is cleared after kirana checkout, while Food cart still intact
        mockMvc.perform(get("/api/kirana/cart").header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/food/cart").header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(get("/api/kirana/orders").header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(get("/api/food/orders").header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        // 5. /api/verticals/tables reports dedicated apiBase + cart & order table names
        mockMvc.perform(get("/api/verticals/tables"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tables[0].apiBase").value("/api/kirana"))
                .andExpect(jsonPath("$.tables[0].cartTableName").value("kirana_cart_items"))
                .andExpect(jsonPath("$.tables[0].orderTableName").value("kirana_orders"));
    }

    @Test
    void doraUniversalAssistantAndCatalogTrainingWork() throws Exception {
        // Guest buyer calls /api/pymodel/assistant for meal bundle & service matching
        mockMvc.perform(post("/api/pymodel/assistant")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "prompt", "plan pure veg meal under 500"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").exists())
                .andExpect(jsonPath("$.classification.category").value("Food & Restaurants"));

        mockMvc.perform(post("/api/pymodel/assistant")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "prompt", "bijli switch repair urgent plumber"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.intent").value("open_service"))
                .andExpect(jsonPath("$.targetRole").value("service_buyer"));

        // Admin triggers batch Python ML training from SQL DB catalog
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/pymodel/train-catalog")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));
    }

    @Test
    void areaPetrolAndDeliveryPricingSuggestsUntilAdminOverrides() throws Exception {
        // 1. Default suggested petrol & delivery fee before Admin sets overrides (Kakinada vs Delhi)
        mockMvc.perform(get("/api/delivery-pricing/quote?city=Kakinada&vertical=kirana&distanceKm=4.5&subtotal=150"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricingSource").value("suggested"))
                .andExpect(jsonPath("$.configuredByAdmin").value(false))
                .andExpect(jsonPath("$.petrolPricePerLitre").value(109.6))
                .andExpect(jsonPath("$.complimentary").value(false))
                .andExpect(jsonPath("$.finalDeliveryFee").value(34.0));

        mockMvc.perform(get("/api/delivery-pricing/quote?city=Delhi&vertical=food&distanceKm=4.5&subtotal=150"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricingSource").value("suggested"))
                .andExpect(jsonPath("$.petrolPricePerLitre").value(94.77));

        // 2. Free delivery unlocked above threshold
        mockMvc.perform(get("/api/delivery-pricing/quote?city=Kakinada&vertical=kirana&distanceKm=4.5&subtotal=350"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.complimentary").value(true))
                .andExpect(jsonPath("$.finalDeliveryFee").value(0.0));

        // 3. Admin saves override for Kakinada -> pricingSource becomes "admin"
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/delivery-pricing/admin/save")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "city", "Kakinada",
                                "petrolPricePerLitre", 112.50,
                                "bikeMileageKmPerLitre", 45.0,
                                "baseFee", 20.0,
                                "perKmMarginFee", 3.0,
                                "surgeFee", 5.0,
                                "hyperlocalFreeThreshold", 399.0,
                                "marketplaceFreeThreshold", 1999.0
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configuredByAdmin").value(true));

        mockMvc.perform(get("/api/delivery-pricing/quote?city=Kakinada&vertical=kirana&distanceKm=4.5&subtotal=350"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricingSource").value("admin"))
                .andExpect(jsonPath("$.petrolPricePerLitre").value(112.5))
                .andExpect(jsonPath("$.complimentary").value(false))
                .andExpect(jsonPath("$.finalDeliveryFee").value(50.0));

        // 4. Reset Admin override -> cleanly reverts back to "suggested"
        mockMvc.perform(delete("/api/delivery-pricing/admin/city:kakinada")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/delivery-pricing/quote?city=Kakinada&vertical=kirana&distanceKm=4.5&subtotal=350"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricingSource").value("suggested"))
                .andExpect(jsonPath("$.finalDeliveryFee").value(0.0));
    }

    @Test
    void liveGpsDeliveryTrackingStreamsTrailAndCustomerTrackWorks() throws Exception {
        String buyerEmail = "gpsbuyer_" + System.currentTimeMillis() + "@dzone.in";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", buyerEmail,
                                "password", "Secret@123",
                                "displayName", "GPS Buyer",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode regJson = mapper.readTree(regRes.getResponse().getContentAsString());
        String buyerToken = regJson.get("token").asText();
        String buyerUid = regJson.get("user").get("uid").asText();

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        String orderId = "ord_gps_" + System.currentTimeMillis();
        MvcResult createDisp = mockMvc.perform(post("/api/delivery/dispatch")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("sourceType", "marketplace"),
                                Map.entry("orderId", orderId),
                                Map.entry("orderNumber", "FOD-GPS-101"),
                                Map.entry("sellerId", "seller_gps_test"),
                                Map.entry("storeName", "Udupi Tiffin Express"),
                                Map.entry("pickupCity", "Bengaluru"),
                                Map.entry("buyerId", buyerUid),
                                Map.entry("buyerName", "GPS Buyer"),
                                Map.entry("buyerPhone", "9876543210"),
                                Map.entry("shippingAddress", "12 Indiranagar"),
                                Map.entry("shippingCity", "Bengaluru"),
                                Map.entry("shippingPostalCode", "560038"),
                                Map.entry("productId", "prod_gps_1"),
                                Map.entry("productTitle", "Masala Dosa Combo"),
                                Map.entry("totalAmount", 220.0)
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String dispatchId = mapper.readTree(createDisp.getResponse().getContentAsString())
                .path("dispatch").path("dispatchId").asText();

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "taken"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("taken"));

        // Push 2 live GPS fixes separated by > 10m
        mockMvc.perform(post("/api/delivery/dispatches/" + dispatchId + "/location")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "riderLat", 12.9735,
                                "riderLng", 77.6010,
                                "accuracyMeters", 11.4,
                                "speedKmh", 26.5,
                                "headingDeg", 88.0,
                                "gpsSource", "device_gps"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.gpsSource").value("device_gps"));

        mockMvc.perform(post("/api/delivery/dispatches/" + dispatchId + "/location")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "riderLat", 12.9762,
                                "riderLng", 77.6120,
                                "accuracyMeters", 9.2,
                                "speedKmh", 31.0,
                                "headingDeg", 92.0,
                                "gpsSource", "device_gps"
                        ))))
                .andExpect(status().isOk());

        // Customer refines exact live drop GPS pin
        mockMvc.perform(patch("/api/delivery/track/" + orderId + "/drop-location")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "dropLat", 12.9784,
                                "dropLng", 77.6408
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.dropLat").value(12.9784));

        // Customer reads real-time tracking payload
        mockMvc.perform(get("/api/delivery/track/" + orderId)
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.vertical").value("food"))
                .andExpect(jsonPath("$.gpsLiveActive").value(true))
                .andExpect(jsonPath("$.gpsSource").value("device_gps"))
                .andExpect(jsonPath("$.riderLat").value(12.9762))
                .andExpect(jsonPath("$.riderSpeedKmh").value(31.0))
                .andExpect(jsonPath("$.riderAccuracyMeters").value(9.2))
                .andExpect(jsonPath("$.gpsTrail.length()").value(2))
                .andExpect(jsonPath("$.remainingWaypoints[0].lat").isNumber());
    }

    @Test
    void adminEditSoftDeleteInactiveAndDailyMlTrainingWork() throws Exception {
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        String sellerEmail = "mlseller_" + System.currentTimeMillis() + "@dzone.in";
        MvcResult regSeller = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", sellerEmail,
                                "password", "Secret@123",
                                "displayName", "ML Test Seller",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(regSeller.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Admin SoftDelete Test Store",
                                "tagline", "Testing",
                                "categoryFocus", "Apparel & Fashion",
                                "city", "Bengaluru",
                                "gstVerified", true
                        ))))
                .andExpect(status().isOk());

        MvcResult createdProd = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("title", "Original Cotton Kurta"),
                                Map.entry("brand", "TestFab"),
                                Map.entry("category", "Apparel & Fashion"),
                                Map.entry("subCategory", "Kurtas"),
                                Map.entry("description", "Soft handloom cotton kurta"),
                                Map.entry("price", 999),
                                Map.entry("mrp", 1299),
                                Map.entry("stock", 5),
                                Map.entry("sizes", java.util.List.of("M")),
                                Map.entry("sizeStock", Map.of("M", 5)),
                                Map.entry("status", "active")
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String productId = mapper.readTree(createdProd.getResponse().getContentAsString()).get("productId").asText();

        // Admin edits product title & price directly
        mockMvc.perform(patch("/api/store/admin/products/" + productId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Admin Updated Cotton Kurta",
                                "price", 849
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Admin Updated Cotton Kurta"))
                .andExpect(jsonPath("$.price").value(849.0));

        // Admin soft-deletes product -> stays in DB as status='inactive', hidden from active storefront
        mockMvc.perform(delete("/api/store/admin/products/" + productId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.softDeleted").value(true))
                .andExpect(jsonPath("$.status").value("inactive"))
                .andExpect(jsonPath("$.product.status").value("inactive"));

        MvcResult publicProducts = mockMvc.perform(get("/api/store/products")).andExpect(status().isOk()).andReturn();
        String publicBody = publicProducts.getResponse().getContentAsString();
        assertEquals(false, publicBody.contains(productId));

        MvcResult adminOverview = mockMvc.perform(get("/api/store/admin/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String adminBody = adminOverview.getResponse().getContentAsString();
        assertEquals(true, adminBody.contains(productId));

        // Ask question + send suggestion + run daily autotrain -> verify trained in Python & DB
        mockMvc.perform(post("/api/pymodel/assistant")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "prompt", "Do you have organic paracetamol fever relief?",
                                "context", Map.of()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").isNotEmpty());

        mockMvc.perform(post("/api/pymodel/assistant")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "prompt", "Suggestion: please stock sugar-free millet biscuits in kirana",
                                "context", Map.of("signalType", "suggestion")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.intent").value("suggestion_trained"));

        mockMvc.perform(post("/api/pymodel/daily-autotrain")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        mockMvc.perform(get("/api/pymodel/status")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyAutotrainRuns").isNumber())
                .andExpect(jsonPath("$.recentSuggestions[0].text").exists());
    }

    @Test
    void perServiceRateCardAndTaskBookingWorks() throws Exception {
        String proEmail = "ratepro_" + System.currentTimeMillis() + "@dzone.in";
        MvcResult regPro = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", proEmail,
                                "password", "Secret@123",
                                "displayName", "Rate Card Electrician",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String proToken = mapper.readTree(regPro.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/services/providers/me")
                        .header("Authorization", "Bearer " + proToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("businessName", "Sparky Home Electricals"),
                                Map.entry("ownerName", "Rate Card Electrician"),
                                Map.entry("categories", java.util.List.of("Electrician, Plumber & Carpenter")),
                                Map.entry("city", "Bengaluru"),
                                Map.entry("areaName", "Indiranagar"),
                                Map.entry("postalCode", "560038"),
                                Map.entry("lat", 12.9784),
                                Map.entry("lng", 77.6408),
                                Map.entry("hasCoords", true),
                                Map.entry("radiusKm", 15),
                                Map.entry("experienceYears", 5),
                                Map.entry("isOnline", true)
                        ))))
                .andExpect(status().isOk());

        java.util.List<Map<String, Object>> tasks = java.util.List.of(
                Map.of("label", "Checking / Inspection", "amount", 50),
                Map.of("label", "Fixing Fan", "amount", 0),
                Map.of("label", "Fixing Light", "amount", 100)
        );
        MvcResult offRes = mockMvc.perform(post("/api/services/offerings")
                        .header("Authorization", "Bearer " + proToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("category", "Electrician, Plumber & Carpenter"),
                                Map.entry("title", "Electrical Per-Task Rate Card"),
                                Map.entry("description", "Checking 50rs, Fixing Fan 0rs, Fixing Light 100rs"),
                                Map.entry("durationMins", 45),
                                Map.entry("pricingUnit", "Per Service"),
                                Map.entry("costItems", tasks),
                                Map.entry("warrantyDays", 15),
                                Map.entry("stock", 10)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.price").value(0.0))
                .andExpect(jsonPath("$.estimateMax").value(150.0))
                .andExpect(jsonPath("$.costItems.length()").value(3))
                .andReturn();
        String offeringId = mapper.readTree(offRes.getResponse().getContentAsString()).get("offeringId").asText();

        String buyerEmail = "taskbuyer_" + System.currentTimeMillis() + "@dzone.in";
        MvcResult regBuyer = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", buyerEmail,
                                "password", "Secret@123",
                                "displayName", "Task Buyer",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(regBuyer.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/services/bookings")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("buyerName", "Task Buyer"),
                                Map.entry("buyerPhone", "9876501234"),
                                Map.entry("serviceAddress", "100ft Rd, Indiranagar"),
                                Map.entry("city", "Bengaluru"),
                                Map.entry("postalCode", "560038"),
                                Map.entry("lat", 12.9784),
                                Map.entry("lng", 77.6408),
                                Map.entry("hasCoords", true),
                                Map.entry("category", "Electrician, Plumber & Carpenter"),
                                Map.entry("serviceTitle", "Electrical Per-Task Rate Card"),
                                Map.entry("packageId", offeringId),
                                Map.entry("durationMins", 45),
                                Map.entry("selectedTasks", java.util.List.of(
                                        Map.of("label", "Fixing Fan", "amount", 0),
                                        Map.of("label", "Fixing Light", "amount", 100),
                                        Map.of("label", "Checking / Inspection", "amount", 50)
                                )),
                                Map.entry("paymentMethod", "COD")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.price").value(150.0))
                .andExpect(jsonPath("$.booking.selectedTasks.length()").value(3));
    }

    @Test
    void kakinadaToBengaluruIntercityHubAndPartnerWebhookEndToEnd() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Register Seller in Kakinada, KYC verify, create product (stock 5)
        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "kakisel_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Godavari Silk House",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Godavari Silk House",
                                "tagline", "Kakinada Handloom Heritage",
                                "categoryFocus", "Apparel & Fashion",
                                "registeredCategories", java.util.List.of("Apparel & Fashion"),
                                "city", "Kakinada",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk());

        MvcResult kycRes = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Godavari Silk House",
                                "legalName", "Sita Devi",
                                "proofType", "PAN Card",
                                "proofNumber", "ABCPD1234K",
                                "documentFileName", "pan.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String kycId = mapper.readTree(kycRes.getResponse().getContentAsString()).get("record").get("kycId").asText();

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(patch("/api/kyc/" + kycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified"))))
                .andExpect(status().isOk());

        MvcResult prodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Kakinada Uppada Silk Saree",
                                "brand", "Godavari Silk House",
                                "category", "Apparel & Fashion",
                                "subCategory", "Sarees",
                                "description", "Pure handloom Uppada pattu",
                                "price", 4500,
                                "mrp", 6000,
                                "sizeStock", Map.of("Free Size", 5),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String prodId = mapper.readTree(prodRes.getResponse().getContentAsString()).get("productId").asText();

        // Create Delivery Boy in Kakinada
        String riderEmail = "kakirider_" + ts + "@dzone.in";
        mockMvc.perform(post("/api/store/admin/employees")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "fullName", "Raju Kakinada Rider",
                                "email", riderEmail,
                                "phone", "9876543001",
                                "department", "Logistics & Last Mile",
                                "roleTitle", "Delivery Boy",
                                "status", "active"
                        ))))
                .andExpect(status().isOk());
        MvcResult riderReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", riderEmail,
                                "password", "Rider@123",
                                "displayName", "Raju Kakinada Rider",
                                "accountMode", "employee"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String riderToken = mapper.readTree(riderReg.getResponse().getContentAsString()).get("token").asText();

        // 2. Customer in Bengaluru places Order 1 & Order 2
        MvcResult buyerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "blrbuy_" + ts + "@dzone.in",
                                "password", "Buyer@123",
                                "displayName", "Karthik Bengaluru",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(buyerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("productId", prodId, "size", "Free Size", "quantity", 2))))
                .andExpect(status().isOk());

        MvcResult co = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Karthik Bengaluru",
                                "buyerPhone", "9900112233",
                                "shippingAddress", "42 Indiranagar 100ft Rd",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560038",
                                "paymentMethod", "UPI"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String orderId1 = mapper.readTree(co.getResponse().getContentAsString()).get("orderIds").get(0).asText();

        // Verify Logistics Partner Catalog endpoint works
        mockMvc.perform(get("/api/logistics/partners"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.partners[0].name").value("Delhivery"));

        // 3. Seller confirms & packs Order -> auto-classified as "intercity_hub" (Kakinada -> Bengaluru, > 600 km)
        mockMvc.perform(patch("/api/store/orders/" + orderId1 + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "confirmed"))))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/store/orders/" + orderId1 + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "packed"))))
                .andExpect(status().isOk());

        MvcResult dispRes = mockMvc.perform(get("/api/delivery/dispatches?scope=all")
                        .header("Authorization", "Bearer " + riderToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatches[?(@.orderId=='" + orderId1 + "')].deliveryMode").value("intercity_hub"))
                .andReturn();
        String dispatchId1 = "";
        for (JsonNode n : mapper.readTree(dispRes.getResponse().getContentAsString()).get("dispatches")) {
            if (orderId1.equals(n.get("orderId").asText())) {
                dispatchId1 = n.get("dispatchId").asText();
                break;
            }
        }

        // 4. Local Rider picks up from Seller in Kakinada
        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "picked"))))
                .andExpect(status().isOk());

        // Strict intercity rule: Local rider CANNOT mark "taken" or "delivered" directly across cities (400)
        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "taken"))))
                .andExpect(status().isBadRequest());
        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId1)
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isBadRequest());

        // 5. Local Rider hands parcel to Blue Dart Origin Hub in Kakinada with AWB Tracking ID
        String awb = "BDXKAK" + ts;
        mockMvc.perform(post("/api/logistics/dispatches/" + dispatchId1 + "/handover-hub")
                        .header("Authorization", "Bearer " + riderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "courierPartner", "Blue Dart",
                                "courierTrackingId", awb,
                                "hubName", "Blue Dart Kakinada Origin Hub"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("handed_to_hub"))
                .andExpect(jsonPath("$.dispatch.courierPartner").value("Blue Dart"))
                .andExpect(jsonPath("$.dispatch.courierTrackingId").value(awb));

        // 6. Logistics Partner Webhook pushes Hub-to-Hub progression until Hub marks DELIVERED in Bengaluru
        mockMvc.perform(post("/api/logistics/webhook/bluedart")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "waybill", awb,
                                "status", "IN_TRANSIT_TO_DEST_HUB",
                                "hubName", "Vijayawada Line-Haul",
                                "city", "Vijayawada"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("in_transit_hub"));

        mockMvc.perform(post("/api/logistics/webhook/bluedart")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "waybill", awb,
                                "status", "AT_DEST_HUB",
                                "hubName", "Blue Dart Bengaluru Hub",
                                "city", "Bengaluru"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("at_dest_hub"));

        mockMvc.perform(post("/api/logistics/webhook/bluedart")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "waybill", awb,
                                "status", "DELIVERED",
                                "hubName", "Indiranagar Delivery Hub",
                                "city", "Bengaluru"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("delivered"));

        // Verify Buyer Realtime Tracking & Order status reflect Blue Dart Hub delivery
        mockMvc.perform(get("/api/delivery/track/" + orderId1)
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryMode").value("intercity_hub"))
                .andExpect(jsonPath("$.courierPartner").value("Blue Dart"))
                .andExpect(jsonPath("$.courierTrackingId").value(awb))
                .andExpect(jsonPath("$.stage").value("delivered"))
                .andExpect(jsonPath("$.partnerEvents.length()").value(4));

        mockMvc.perform(get("/api/store/orders?scope=buyer")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.orderId=='" + orderId1 + "')].status").value("delivered"));
    }

    @Test
    void adminServiceRegionRestrictionAndExpansionEndToEnd() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Anyone from anywhere can open & browse public endpoints + region status
        mockMvc.perform(get("/api/service-regions/public"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restrictToConfiguredRegions").value(true))
                .andExpect(jsonPath("$.activeCities[0]").value("Bengaluru"));

        mockMvc.perform(get("/api/store/products")).andExpect(status().isOk());
        mockMvc.perform(get("/api/services/offerings")).andExpect(status().isOk());

        // Availability pre-check blocks unexpanded cities and allows configured city (including alias)
        mockMvc.perform(get("/api/service-regions/check").param("city", "Hyderabad"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.serviceable").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("We have not expanded to Hyderabad yet")));

        mockMvc.perform(get("/api/service-regions/check").param("city", "Bangalore"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.serviceable").value(true));

        // 2. Register Buyer and create an active product from a Seller
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "regsel_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Region Test Seller",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Region Test Mart",
                                "tagline", "Fresh City Groceries",
                                "categoryFocus", "Groceries & Essentials",
                                "registeredCategories", java.util.List.of("Groceries & Essentials"),
                                "city", "Bengaluru",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk());

        MvcResult kycRes = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Region Test Mart",
                                "legalName", "Region Test Seller",
                                "proofType", "PAN Card",
                                "proofNumber", "RGXYZ1234K",
                                "documentFileName", "pan.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String kycId = mapper.readTree(kycRes.getResponse().getContentAsString()).get("record").get("kycId").asText();
        mockMvc.perform(patch("/api/kyc/" + kycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified"))))
                .andExpect(status().isOk());

        MvcResult prodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "City Rollout Coffee Pack",
                                "brand", "Region Test Mart",
                                "category", "Groceries & Essentials",
                                "subCategory", "Beverages",
                                "description", "Fresh filter coffee",
                                "price", 340,
                                "mrp", 400,
                                "sizeStock", Map.of("500g", 10),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String prodId = mapper.readTree(prodRes.getResponse().getContentAsString()).get("productId").asText();

        MvcResult buyerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "regbuy_" + ts + "@dzone.in",
                                "password", "Buyer@123",
                                "displayName", "Region Buyer",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(buyerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("productId", prodId, "size", "500g", "quantity", 1))))
                .andExpect(status().isOk());

        // 3. Checkout in Hyderabad fails until Admin adds Hyderabad
        mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Region Buyer",
                                "buyerPhone", "9988776655",
                                "shippingAddress", "10 Banjara Hills",
                                "shippingCity", "Hyderabad",
                                "shippingPostalCode", "500034",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("We have not expanded to Hyderabad yet")));

        // Service booking in Hyderabad also fails until Admin expands
        mockMvc.perform(post("/api/services/bookings")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Region Buyer",
                                "buyerPhone", "9988776655",
                                "serviceAddress", "10 Banjara Hills",
                                "city", "Hyderabad",
                                "postalCode", "500034",
                                "category", "AC & Appliance Repair",
                                "serviceTitle", "AC Checkup",
                                "durationMins", 45,
                                "price", 199,
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("We have not expanded to Hyderabad yet")));

        // 4. Non-admin cannot change service regions (403)
        mockMvc.perform(put("/api/service-regions/admin")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("activeCities", java.util.List.of("Bengaluru", "Hyderabad")))))
                .andExpect(status().isForbidden());

        // 5. Admin adds Hyderabad -> checkout & booking in Hyderabad succeed, while Mumbai is still blocked
        mockMvc.perform(put("/api/service-regions/admin")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "restrictToConfiguredRegions", true,
                                "activeCities", java.util.List.of("Bengaluru", "Hyderabad")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeCities.length()").value(2));

        mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Region Buyer",
                                "buyerPhone", "9988776655",
                                "shippingAddress", "10 Banjara Hills",
                                "shippingCity", "Hyderabad",
                                "shippingPostalCode", "500034",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/services/bookings")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Region Buyer",
                                "buyerPhone", "9988776655",
                                "serviceAddress", "10 Banjara Hills",
                                "city", "Hyderabad",
                                "postalCode", "500034",
                                "category", "AC & Appliance Repair",
                                "serviceTitle", "AC Checkup",
                                "durationMins", 45,
                                "price", 199,
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk());

        // Restore default 1-city config ("Bengaluru") cleanly
        mockMvc.perform(put("/api/service-regions/admin")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "restrictToConfiguredRegions", true,
                                "activeCities", java.util.List.of("Bengaluru")
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    void deliveryPartnerAccessBackfillAndProductLocationEnrichmentWork() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Register Seller in Kakinada (store + VendorLocation PIN 533001), Admin approves KYC & expands Kakinada
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/service-regions/admin")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "restrictToConfiguredRegions", true,
                                "activeCities", java.util.List.of("Bengaluru", "Kakinada")
                        ))))
                .andExpect(status().isOk());

        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "kakinadasel_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Godavari Kakinada Seller",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Kakinada Coastal Store",
                                "tagline", "Fresh coastal goods",
                                "categoryFocus", "Apparel & Fashion",
                                "registeredCategories", java.util.List.of("Apparel & Fashion"),
                                "city", "Kakinada",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/geo-dispatch/vendor-location")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorType", "seller",
                                "businessName", "Kakinada Coastal Store",
                                "city", "Kakinada",
                                "areaName", "Bhanugudi Junction",
                                "postalCode", "533003",
                                "lat", 16.9604,
                                "lng", 82.2381,
                                "hasCoords", true,
                                "isOnline", true
                        ))))
                .andExpect(status().isOk());

        MvcResult sellerKyc = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Kakinada Coastal Store",
                                "legalName", "Godavari Kakinada Seller",
                                "proofType", "PAN Card",
                                "proofNumber", "KKDPA1234K",
                                "documentFileName", "pan.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerKycId = mapper.readTree(sellerKyc.getResponse().getContentAsString()).get("record").get("kycId").asText();
        mockMvc.perform(patch("/api/kyc/" + sellerKycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified"))))
                .andExpect(status().isOk());

        MvcResult prodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Kakinada Khadi Shirt",
                                "brand", "Kakinada Coastal Store",
                                "category", "Apparel & Fashion",
                                "subCategory", "Shirts",
                                "description", "Pure handspun cotton",
                                "price", 1199,
                                "mrp", 1499,
                                "sizeStock", Map.of("L", 5),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String prodId = mapper.readTree(prodRes.getResponse().getContentAsString()).get("productId").asText();

        // 2. Public product catalog endpoints MUST expose sellerCity + sellerPostalCode directly
        mockMvc.perform(get("/api/store/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].sellerCity").value("Kakinada"))
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].sellerPostalCode").value("533003"));
        mockMvc.perform(get("/api/marketplace/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].sellerCity").value("Kakinada"))
                .andExpect(jsonPath("$[?(@.productId=='" + prodId + "')].sellerPostalCode").value("533003"));

        // 3. Verified Delivery Partner (service_supplier KYC verified) can access Delivery Boy queue & update stages
        MvcResult dpReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "dpartner_" + ts + "@dzone.in",
                                "password", "Partner@123",
                                "displayName", "Kakinada Delivery Partner",
                                "accountMode", "service_supplier"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String dpToken = mapper.readTree(dpReg.getResponse().getContentAsString()).get("token").asText();

        // Before KYC approval, Delivery Partner cannot fetch global Delivery Boy queue (403)
        mockMvc.perform(get("/api/delivery/dispatches?scope=all")
                        .header("Authorization", "Bearer " + dpToken))
                .andExpect(status().isForbidden());

        MvcResult dpKyc = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + dpToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "service_supplier",
                                "businessName", "Kakinada Fast Riders",
                                "legalName", "Kakinada Delivery Partner",
                                "proofType", "PAN Card",
                                "proofNumber", "KKDRD9876K",
                                "documentFileName", "id.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String dpKycId = mapper.readTree(dpKyc.getResponse().getContentAsString()).get("record").get("kycId").asText();
        mockMvc.perform(patch("/api/kyc/" + dpKycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified"))))
                .andExpect(status().isOk());

        // Buyer in Kakinada checks out -> Seller packs -> verified Delivery Partner sees & picks -> delivers!
        MvcResult buyerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "kkdbuy_" + ts + "@dzone.in",
                                "password", "Buyer@123",
                                "displayName", "Suresh Kakinada",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(buyerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/cart")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("productId", prodId, "size", "L", "quantity", 1))))
                .andExpect(status().isOk());

        MvcResult co = mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Suresh Kakinada",
                                "buyerPhone", "9848012345",
                                "shippingAddress", "Main Road, Suryaraopeta",
                                "shippingCity", "Kakinada",
                                "shippingPostalCode", "533001",
                                "paymentMethod", "COD"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String orderId = mapper.readTree(co.getResponse().getContentAsString()).get("orderIds").get(0).asText();

        mockMvc.perform(patch("/api/store/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "confirmed"))))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/store/orders/" + orderId + "/status")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "packed"))))
                .andExpect(status().isOk());

        // Verified Delivery Partner fetches queue & advances picked -> taken -> delivered
        MvcResult dpQueue = mockMvc.perform(get("/api/delivery/dispatches?scope=all")
                        .header("Authorization", "Bearer " + dpToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatches[?(@.orderId=='" + orderId + "')].deliveryMode").value("local"))
                .andReturn();
        String dispatchId = "";
        for (JsonNode n : mapper.readTree(dpQueue.getResponse().getContentAsString()).get("dispatches")) {
            if (orderId.equals(n.get("orderId").asText())) {
                dispatchId = n.get("dispatchId").asText();
                break;
            }
        }
        assertEquals(false, dispatchId.isBlank());

        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId)
                        .header("Authorization", "Bearer " + dpToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "picked"))))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId)
                        .header("Authorization", "Bearer " + dpToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "taken"))))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/delivery/dispatches/" + dispatchId)
                        .header("Authorization", "Bearer " + dpToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("stage", "delivered"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatch.stage").value("delivered"));

        // Restore Bengaluru default cleanly for clean suite isolation
        mockMvc.perform(put("/api/service-regions/admin")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "restrictToConfiguredRegions", true,
                                "activeCities", java.util.List.of("Bengaluru")
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    void dzoneCouponsLoyaltySlotsAndShoppingListEndToEnd() throws Exception {
        long ts = System.currentTimeMillis();

        // 1. Public coupons endpoint works without auth
        mockMvc.perform(get("/api/store/coupons"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coupons[0].code").value("DZONE50"));

        // 2. Seller creates active Groceries item (₹500)
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jiosel_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Smart Kirana Mart",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String sellerToken = mapper.readTree(sellerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(put("/api/store/seller/store")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "storeName", "Smart Kirana Mart",
                                "tagline", "DZone Value Staples",
                                "categoryFocus", "Groceries & Essentials",
                                "registeredCategories", java.util.List.of("Groceries & Essentials"),
                                "city", "Bengaluru",
                                "gstVerified", false
                        ))))
                .andExpect(status().isOk());

        MvcResult kycRes = mockMvc.perform(post("/api/kyc/submit")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "vendorRole", "seller",
                                "businessName", "Smart Kirana Mart",
                                "legalName", "Smart Kirana Owner",
                                "proofType", "PAN Card",
                                "proofNumber", "JIOKP1234L",
                                "documentFileName", "pan.png",
                                "documentMimeType", "image/png",
                                "documentDataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String kycId = mapper.readTree(kycRes.getResponse().getContentAsString()).get("record").get("kycId").asText();
        mockMvc.perform(patch("/api/kyc/" + kycId + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "verified"))))
                .andExpect(status().isOk());

        MvcResult prodRes = mockMvc.perform(post("/api/store/products")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "title", "Aashirvaad Superior MP Atta 10kg",
                                "brand", "Aashirvaad",
                                "category", "Groceries & Essentials",
                                "subCategory", "Staples",
                                "description", "Whole wheat chakki atta",
                                "price", 500,
                                "mrp", 620,
                                "sizeStock", Map.of("10kg", 15),
                                "status", "active"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String prodId = mapper.readTree(prodRes.getResponse().getContentAsString()).get("productId").asText();

        // 3. Buyer uses Monthly Shopping List -> Adds all to Cart -> Validates Coupon + Loyalty -> Checks out with Scheduled Slot
        MvcResult buyerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jiobuy_" + ts + "@dzone.in",
                                "password", "Buyer@123",
                                "displayName", "Ramesh Buyer",
                                "accountMode", "buyer"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String buyerToken = mapper.readTree(buyerReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/store/shopping-list/toggle")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "productId", prodId,
                                "size", "10kg",
                                "quantity", 1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.saved").value(true));

        mockMvc.perform(post("/api/store/shopping-list/add-all-to-cart")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.addedCount").value(1));

        mockMvc.perform(post("/api/store/coupons/validate")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "couponCode", "DZONE50",
                                "subtotal", 500,
                                "vertical", "kirana",
                                "redeemLoyaltyPoints", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.couponDiscount").value(50.0))
                .andExpect(jsonPath("$.loyaltyPointsRedeemed").value(50))
                .andExpect(jsonPath("$.finalSubtotal").value(400.0));

        mockMvc.perform(post("/api/store/orders/checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "buyerName", "Ramesh Buyer",
                                "buyerPhone", "9876543210",
                                "shippingAddress", "42 Indiranagar",
                                "shippingCity", "Bengaluru",
                                "shippingPostalCode", "560038",
                                "paymentMethod", "COD",
                                "couponCode", "DZONE50",
                                "redeemLoyaltyPoints", true,
                                "deliverySpeedMode", "scheduled",
                                "deliverySlot", "Tomorrow · 7 AM – 10 AM"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orders[0].couponCode").value("DZONE50"))
                .andExpect(jsonPath("$.orders[0].couponDiscount").value(50.0))
                .andExpect(jsonPath("$.orders[0].loyaltyPointsRedeemed").value(50))
                .andExpect(jsonPath("$.orders[0].totalAmount").value(400.0))
                .andExpect(jsonPath("$.orders[0].deliverySpeedMode").value("scheduled"))
                .andExpect(jsonPath("$.orders[0].deliverySlot").value("Tomorrow · 7 AM – 10 AM"));

        mockMvc.perform(get("/api/kirana/orders")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].couponCode").value("DZONE50"))
                .andExpect(jsonPath("$[0].couponDiscount").value(50.0))
                .andExpect(jsonPath("$[0].loyaltyPointsEarned").value(8))
                .andExpect(jsonPath("$[0].deliverySlot").value("Tomorrow · 7 AM – 10 AM"));
    }

    @Test
    void renderKeepAliveEvery13MinutesConfiguredAndPingsHealthEndpoint() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.keepAlive.enabled").value(true))
                .andExpect(jsonPath("$.keepAlive.intervalMs").value(780000))
                .andExpect(jsonPath("$.keepAlive.intervalMinutes").value(13));

        mockMvc.perform(get("/api/keepalive"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.intervalMinutes").value(13));

        mockMvc.perform(post("/api/keepalive/trigger"))
                .andExpect(status().isUnauthorized());

        String adminToken = mapper.readTree(
                mockMvc.perform(post("/api/auth/quick-signin")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(mapper.writeValueAsString(Map.of(
                                        "email", "jpavisualsmedia@gmail.com",
                                        "displayName", "Platform Admin"
                                ))))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        ).get("token").asText();

        mockMvc.perform(post("/api/keepalive/trigger")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.intervalMinutes").value(13));

        java.util.concurrent.atomic.AtomicInteger hits = new java.util.concurrent.atomic.AtomicInteger(0);
        com.sun.net.httpserver.HttpServer server = com.sun.net.httpserver.HttpServer.create(
                new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/health", exchange -> {
            hits.incrementAndGet();
            byte[] body = "{\"ok\":true}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (java.io.OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });
        server.start();
        try {
            String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort() + "/";
            Map<String, Object> result = keepAliveService.triggerPing(baseUrl);
            assertEquals(1, hits.get());
            assertEquals("ok", result.get("lastOutcome"));
            assertEquals(200, result.get("lastStatusCode"));
            assertEquals("http://127.0.0.1:" + server.getAddress().getPort() + "/api/health", result.get("lastTargetUrl"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void nonDemoSellerCityAutoIncludedWhenRegionNotManuallyLocked() throws Exception {
        long ts = System.currentTimeMillis();
        var prevCfgOpt = serviceRegionConfigRepo.findById("default");
        String prevCsv = prevCfgOpt.map(c -> c.getActiveCitiesCsv()).orElse("Bengaluru");
        String prevUpdatedBy = prevCfgOpt.map(c -> c.getUpdatedByEmail()).orElse(null);

        serviceRegionConfigRepo.findById("default").ifPresent(cfg -> {
            cfg.setActiveCitiesCsv("Bengaluru");
            cfg.setUpdatedByEmail(null);
            serviceRegionConfigRepo.save(cfg);
        });

        MvcResult sellerReg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "kakistore_" + ts + "@dzone.in",
                                "password", "Seller@123",
                                "displayName", "Kakinada Auto Store",
                                "accountMode", "seller"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode regJson = mapper.readTree(sellerReg.getResponse().getContentAsString());
        String sellerToken = regJson.get("token").asText();
        String sellerUid = regJson.get("user").get("uid").asText();

        try {
            mockMvc.perform(put("/api/store/seller/store")
                            .header("Authorization", "Bearer " + sellerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(mapper.writeValueAsString(Map.of(
                                    "storeName", "Coastal Silks Kakinada",
                                    "tagline", "Authentic Kakinada Weaves",
                                    "categoryFocus", "Apparel & Fashion",
                                    "registeredCategories", java.util.List.of("Apparel & Fashion"),
                                    "city", "Kakinada",
                                    "gstVerified", false
                            ))))
                    .andExpect(status().isOk());

            mockMvc.perform(get("/api/service-regions/check").param("city", "Kakinada").param("postalCode", "533001"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.serviceable").value(true));
        } finally {
            sellerStoreRepo.deleteById(sellerUid);
            serviceRegionConfigRepo.findById("default").ifPresent(cfg -> {
                cfg.setActiveCitiesCsv(prevCsv);
                cfg.setUpdatedByEmail(prevUpdatedBy);
                serviceRegionConfigRepo.save(cfg);
            });
        }
    }
}
