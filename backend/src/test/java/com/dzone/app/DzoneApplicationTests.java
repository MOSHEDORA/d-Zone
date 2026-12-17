package com.dzone.app;

import com.dzone.app.config.RenderDatabaseUrlPostProcessor;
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
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:dzone_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL")
class DzoneApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper mapper;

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
}
