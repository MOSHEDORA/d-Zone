package com.dzone.app;

import com.dzone.app.service.PythonMlBridge;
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

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:dzone_pybridge_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "dzone.auth.allow-quick-signin=true",
        "dzone.rate-limit.enabled=false"
})
class PythonMlBridgeTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private PythonMlBridge pythonMlBridge;

    @Test
    void standalonePythonEngineRunsThroughSpringBootBridge() throws Exception {
        assertTrue(pythonMlBridge.isAvailable(), "Standalone python_ml/dzone_ml_engine.py should be detected");

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/quick-signin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "email", "jpavisualsmedia@gmail.com",
                                "displayName", "Platform Admin"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = mapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        // 1. /api/pymodel/status reports Python runtime active
        mockMvc.perform(get("/api/pymodel/status")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pythonRuntimeActive").value(true))
                .andExpect(jsonPath("$.engine").value("DORA Python 3 Naive Bayes & TF-IDF Engine"));

        // 2. /api/pymodel/extract-url SSRF check executed inside Python returns 400
        mockMvc.perform(post("/api/pymodel/extract-url")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "url", "http://127.0.0.1:8081/internal",
                                "targetType", "product"
                        ))))
                .andExpect(status().isBadRequest());

        // 3. /api/pymodel/teach trains Python Naive Bayes + SQL rules, and /api/agent/intake classifies it
        String uniqueToken = "kalanjalixyz";
        mockMvc.perform(post("/api/pymodel/teach")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "keyword", uniqueToken,
                                "category", "Furniture & Decor",
                                "text", "Classify " + uniqueToken + " handmade teak decor under Furniture & Decor"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        MvcResult intakeRes = mockMvc.perform(post("/api/agent/intake")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "mode", "product",
                                "messages", List.of(Map.of(
                                        "role", "user",
                                        "content", "Handcrafted " + uniqueToken + " carving ₹2500"
                                )),
                                "currentDraft", Map.of(),
                                "context", Map.of("photoCount", 0)
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode draft = mapper.readTree(intakeRes.getResponse().getContentAsString()).get("draft");
        assertEquals("Furniture & Decor", draft.get("category").asText());
        assertEquals(2500, draft.get("price").asInt());
    }
}
