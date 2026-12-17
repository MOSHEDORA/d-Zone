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
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:dzone_url_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL")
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
}
