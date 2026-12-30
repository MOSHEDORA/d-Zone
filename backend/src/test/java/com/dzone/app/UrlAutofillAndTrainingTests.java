package com.dzone.app;

import com.dzone.app.service.CatalogMlService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:dzone_url_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "dzone.auth.allow-quick-signin=true",
        "dzone.rate-limit.enabled=false"
})
class UrlAutofillAndTrainingTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private CatalogMlService catalogMlService;

    private static final byte[] ONE_BY_ONE_PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    );

    @Test
    void urlAutofillFetchesMultipleImagesAndTrainsMlModel() throws Exception {
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        // 1. SSRF guard must block private/loopback URLs
        mockMvc.perform(post("/api/pymodel/extract-url")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "url", "http://127.0.0.1:8081/secret",
                                "targetType", "product"
                        ))))
                .andExpect(status().isBadRequest());

        String productHtml = """
                <!doctype html>
                <html>
                <head>
                  <title>Kalanjali Banarasi Silk Saree</title>
                  <meta property="og:title" content="Kalanjali Banarasi Zari Silk Saree" />
                  <meta property="og:description" content="Pure mulberry Banarasi silk saree with rich zari border." />
                  <meta property="og:image" content="https://shop.example.com/images/saree-main.png" />
                  <script type="application/ld+json">
                  {
                    "@context": "https://schema.org",
                    "@type": "Product",
                    "name": "Kalanjali Banarasi Zari Silk Saree",
                    "brand": { "@type": "Brand", "name": "Kalanjali" },
                    "color": "Crimson Red",
                    "material": "Banarasi Silk",
                    "image": [
                      "https://shop.example.com/images/saree-main.png",
                      "https://shop.example.com/images/saree-back.png"
                    ],
                    "offers": {
                      "@type": "Offer",
                      "price": "2499",
                      "highPrice": "3499"
                    }
                  }
                  </script>
                </head>
                <body>
                  <img src="https://shop.example.com/images/saree-detail.png" />
                </body>
                </html>
                """;

        try {
            catalogMlService.setTestTransport((rawUrl, ua, accept, maxBytes) -> {
                if (rawUrl.endsWith(".png")) {
                    return new CatalogMlService.FetchedBytes(rawUrl, "image/png", ONE_BY_ONE_PNG);
                }
                return new CatalogMlService.FetchedBytes(rawUrl, "text/html; charset=utf-8",
                        productHtml.getBytes(StandardCharsets.UTF_8));
            });

            // 2. Direct URL Extraction returns metadata + 3 fetched images
            MvcResult extractRes = mockMvc.perform(post("/api/pymodel/extract-url")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(mapper.writeValueAsString(Map.of(
                                    "url", "https://shop.example.com/products/banarasi-saree",
                                    "targetType", "product",
                                    "includeImages", true
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.title").value("Kalanjali Banarasi Zari Silk Saree"))
                    .andExpect(jsonPath("$.brand").value("Kalanjali"))
                    .andExpect(jsonPath("$.price").value(2499))
                    .andExpect(jsonPath("$.mrp").value(3499))
                    .andExpect(jsonPath("$.photoAutoFetched").value(true))
                    .andExpect(jsonPath("$.fetchedImage.base64").isNotEmpty())
                    .andReturn();

            JsonNode extractJson = mapper.readTree(extractRes.getResponse().getContentAsString());
            assertEquals(3, extractJson.get("fetchedImages").size());
            assertEquals(3, extractJson.get("imageUrls").size());

            // 3. Agent Intake (/api/agent/intake) returns draft + 3 fetched images & sets readyToApply=true
            MvcResult intakeRes = mockMvc.perform(post("/api/agent/intake")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(mapper.writeValueAsString(Map.of(
                                    "mode", "product",
                                    "messages", List.of(Map.of(
                                            "role", "user",
                                            "content", "https://shop.example.com/products/banarasi-saree"
                                    )),
                                    "currentDraft", Map.of(),
                                    "context", Map.of("photoCount", 0)
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.draft.title").value("Kalanjali Banarasi Zari Silk Saree"))
                    .andExpect(jsonPath("$.draft.price").value(2499))
                    .andExpect(jsonPath("$.readyToApply").value(true))
                    .andReturn();

            JsonNode intakeJson = mapper.readTree(intakeRes.getResponse().getContentAsString());
            assertEquals(3, intakeJson.get("fetchedImages").size());

            // 4. SQL ML Status reflects imported URLs & trained rules
            MvcResult statusRes = mockMvc.perform(get("/api/pymodel/status")
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode statusJson = mapper.readTree(statusRes.getResponse().getContentAsString());
            assertTrue(statusJson.get("urlsImportedCount").asInt() >= 2);
            assertTrue(statusJson.get("learnedRulesCount").asInt() >= 2);
            assertTrue(statusJson.get("recentUrls").size() >= 1);
            assertEquals("Kalanjali Banarasi Zari Silk Saree", statusJson.get("recentUrls").get(0).get("title").asText());

            // 5. Instagram OG caption with HTML hex entities (&#x2728;, &#x20b9;450) parses cleanly without '& ;'
            String igHtml = """
                    <!doctype html>
                    <html>
                    <head>
                      <meta property="og:title" content="DivineFashions on Instagram: &quot;&#x2728; Charcoal Bloom Rayon 2-Piece Set &#x2728;&quot;" />
                      <meta property="og:description" content="&#x2728; Charcoal Bloom Rayon 2-Piece Set &#x2728;&#10;&#x1f5a4; Soft &amp; breathable rayon fabric&#10;&#x1f33f; Elegant all-over leaf print&#10;&#x1f4b0; Only &#x20b9;450&#10;#RayonKurti #KurtaSet #DailyWear #DivineFashions" />
                      <meta property="og:image" content="https://instagram.example.com/set.png" />
                    </head>
                    </html>
                    """;
            catalogMlService.setTestTransport((rawUrl, ua, accept, maxBytes) -> {
                if (rawUrl.endsWith(".png")) {
                    return new CatalogMlService.FetchedBytes(rawUrl, "image/png", ONE_BY_ONE_PNG);
                }
                return new CatalogMlService.FetchedBytes(rawUrl, "text/html; charset=utf-8",
                        igHtml.getBytes(StandardCharsets.UTF_8));
            });

            MvcResult igRes = mockMvc.perform(post("/api/pymodel/extract-url")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(mapper.writeValueAsString(Map.of(
                                    "url", "https://www.instagram.com/p/C9TestSet123/",
                                    "targetType", "product",
                                    "includeImages", true
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.title").value("Charcoal Bloom Rayon 2-Piece Set"))
                    .andExpect(jsonPath("$.brand").value("DivineFashions"))
                    .andExpect(jsonPath("$.price").value(450))
                    .andReturn();
            String igBody = igRes.getResponse().getContentAsString();
            assertFalse(igBody.contains("& ;"), "Title/description must not contain broken entity remnants");
        } finally {
            catalogMlService.setTestTransport(null);
        }
    }

    @Test
    void pythonVisionSuggestsColorFabricClothTypeAndTrainsOnline() throws Exception {
        Path visionStatePath = Path.of("..", "python_ml", "data", "vision_model_state.json");
        if (!Files.exists(visionStatePath)) {
            visionStatePath = Path.of("python_ml", "data", "vision_model_state.json");
        }
        byte[] backupBytes = Files.exists(visionStatePath) ? Files.readAllBytes(visionStatePath) : null;
        try {
            runPythonVisionSuggestsAndTrainsAssertions();
        } finally {
            if (backupBytes != null) {
                Files.write(visionStatePath, backupBytes);
            } else {
                Files.deleteIfExists(visionStatePath);
            }
        }
    }

    private void runPythonVisionSuggestsAndTrainsAssertions() throws Exception {
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        // Build synthetic 64x64 draped tall Crimson Red + Gold Zari Saree PNG bytes
        java.awt.image.BufferedImage sareeImg = new java.awt.image.BufferedImage(64, 64, java.awt.image.BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < 64; y++) {
            for (int x = 0; x < 64; x++) {
                boolean border = x < 14 || x >= 50 || y < 4 || y >= 60;
                boolean zariBand = !border && (y >= 46);
                int rgb = border ? 0xFAF9F7 : (zariBand ? 0xD4AF37 : ((y % 4 == 0) ? 0xD62828 : 0xA81818));
                sareeImg.setRGB(x, y, rgb);
            }
        }
        java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(sareeImg, "png", baos);
        String sareeDataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(baos.toByteArray());

        // 1. Analyze Saree Image -> suggests Crimson/Maroon + Gold, Banarasi/Pure Silk, Saree
        MvcResult analyzeRes = mockMvc.perform(post("/api/pymodel/analyze-image")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "imageData", sareeDataUrl,
                                "fileName", "festive-drape.png"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.category").value("Apparel & Fashion"))
                .andExpect(jsonPath("$.color").isNotEmpty())
                .andExpect(jsonPath("$.fabric").isNotEmpty())
                .andExpect(jsonPath("$.subCategory").value("Sarees"))
                .andReturn();
        JsonNode analyzeJson = mapper.readTree(analyzeRes.getResponse().getContentAsString());
        assertTrue(analyzeJson.get("color").asText().toLowerCase().contains("red")
                || analyzeJson.get("color").asText().toLowerCase().contains("crimson")
                || analyzeJson.get("color").asText().toLowerCase().contains("maroon"));

        // 2. Train Python Vision Model with a new Seller sample (Emerald Green · Pure Silk · Saree)
        java.awt.image.BufferedImage greenImg = new java.awt.image.BufferedImage(64, 64, java.awt.image.BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < 64; y++) {
            for (int x = 0; x < 64; x++) {
                boolean border = x < 5 || x >= 59 || y < 5 || y >= 59;
                int rgb = border ? 0xFAF9F7 : ((y % 5 == 0) ? 0x10B981 : 0x059669);
                greenImg.setRGB(x, y, rgb);
            }
        }
        java.io.ByteArrayOutputStream greenBaos = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(greenImg, "png", greenBaos);
        String greenDataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(greenBaos.toByteArray());

        mockMvc.perform(post("/api/pymodel/train-image")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "imageData", greenDataUrl,
                                "color", "Emerald Green",
                                "fabric", "Pure Silk",
                                "clothType", "Saree",
                                "subCategory", "Sarees"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.trainedSamples").isNumber());

        // 3. Agent Intake with attached image auto-populates color, fabric, cloth subCategory, title & visionPrediction
        mockMvc.perform(post("/api/agent/intake")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "mode", "product",
                                "messages", List.of(Map.of(
                                        "role", "user",
                                        "content", "Attached 1 product photo (1 total). Analyze color, fabric & cloth type."
                                )),
                                "currentDraft", Map.of(),
                                "context", Map.of(
                                        "photoCount", 1,
                                        "imageData", greenDataUrl,
                                        "imageFileName", "emerald-silk.png"
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.category").value("Apparel & Fashion"))
                .andExpect(jsonPath("$.draft.color").value("Emerald Green"))
                .andExpect(jsonPath("$.draft.fabric").isNotEmpty())
                .andExpect(jsonPath("$.draft.subCategory").isNotEmpty())
                .andExpect(jsonPath("$.visionPrediction.category").value("Apparel & Fashion"))
                .andExpect(jsonPath("$.visionPrediction.color").value("Emerald Green"));
    }

    @Test
    void googleOAuthClientConfiguredAndAgentDistinguishesQueryFromProductTitle() throws Exception {
        // 1. Google OAuth Client ID is properly resolved (not broken ${...} placeholder)
        mockMvc.perform(get("/api/auth/google-config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(true))
                .andExpect(jsonPath("$.clientId").value("401886441943-sa79olu8mj0kr55viimdm38hc1d5do8p.apps.googleusercontent.com"));

        // 2. "Add Shirt" is an action + cloth type command, NOT a Product Title
        MvcResult addShirtRes = mockMvc.perform(post("/api/agent/intake")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "mode", "product",
                                "messages", List.of(Map.of("role", "user", "content", "Add Shirt")),
                                "currentDraft", Map.of(),
                                "context", Map.of("photoCount", 0)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.category").value("Apparel & Fashion"))
                .andExpect(jsonPath("$.draft.subCategory").value("Shirts"))
                .andReturn();
        JsonNode shirtJson = mapper.readTree(addShirtRes.getResponse().getContentAsString());
        assertFalse(shirtJson.get("draft").hasNonNull("title"), "'Add Shirt' must not set draft.title");
        assertTrue(shirtJson.get("missingFields").toString().contains("Product Title"));

        // 3. Question / query must not become draft.title
        MvcResult questionRes = mockMvc.perform(post("/api/agent/intake")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "mode", "product",
                                "messages", List.of(Map.of("role", "user", "content", "How do I add a shirt?")),
                                "currentDraft", shirtJson.get("draft"),
                                "context", Map.of("photoCount", 0)
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode qJson = mapper.readTree(questionRes.getResponse().getContentAsString());
        assertFalse(qJson.get("draft").hasNonNull("title"), "A question must never become draft.title");

        // 4. Real descriptive listing "Add Charcoal Cotton Formal Shirt ₹1,199" strips "Add " cleanly
        mockMvc.perform(post("/api/agent/intake")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "mode", "product",
                                "messages", List.of(Map.of("role", "user", "content", "Add Charcoal Cotton Formal Shirt ₹1,199")),
                                "currentDraft", Map.of(),
                                "context", Map.of("photoCount", 0)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.title").value("Charcoal Cotton Formal Shirt"))
                .andExpect(jsonPath("$.draft.category").value("Apparel & Fashion"))
                .andExpect(jsonPath("$.draft.subCategory").value("Shirts"))
                .andExpect(jsonPath("$.draft.color").value("Charcoal"))
                .andExpect(jsonPath("$.draft.fabric").value("Cotton"))
                .andExpect(jsonPath("$.draft.price").value(1199));
    }
}
