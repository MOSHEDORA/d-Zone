package com.dzone.app.controller;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CatalogMlService;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class CatalogMlController {

    private final CatalogMlService catalogMlService;
    private final AuthHelper authHelper;

    public CatalogMlController(CatalogMlService catalogMlService, AuthHelper authHelper) {
        this.catalogMlService = catalogMlService;
        this.authHelper = authHelper;
    }

    @GetMapping("/catalog/online")
    public Map<String, Object> getOnlineCatalog() {
        return catalogMlService.refreshFromDatasets(false);
    }

    @PostMapping("/catalog/refresh")
    public Map<String, Object> refreshCatalog() {
        return catalogMlService.refreshFromDatasets(true);
    }

    @PostMapping("/catalog/auto-discover")
    public Map<String, Object> autoDiscover(@RequestBody Map<String, String> body) {
        return catalogMlService.autoDiscover(body.get("query"), body.get("category"));
    }

    @PostMapping("/catalog/resolve-images")
    public Map<String, Object> resolveImages(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<String> ids = body.get("productIds") instanceof List<?> list
                ? list.stream().map(String::valueOf).toList()
                : List.of();
        return catalogMlService.resolveImages(ids);
    }

    @GetMapping("/catalog/health")
    public Map<String, Object> catalogHealth() {
        return Map.of("ok", true, "backend", "spring-boot-java-catalog", "timestamp", Instant.now().toString());
    }

    @GetMapping("/pymodel/status")
    public Map<String, Object> getStatus() {
        authHelper.requireStaff();
        return catalogMlService.getStatus();
    }

    @PostMapping("/pymodel/signal")
    public Map<String, Object> signal(@RequestBody Map<String, Object> body) {
        String email = authHelper.optionalPrincipal().map(AuthUserPrincipal::email).orElse("");
        Integer rating = body.get("rating") instanceof Number n ? n.intValue() : null;
        return catalogMlService.recordSignal(
                String.valueOf(body.getOrDefault("eventType", "activity")),
                String.valueOf(body.getOrDefault("text", "")),
                String.valueOf(body.getOrDefault("category", "")),
                rating,
                email,
                String.valueOf(body.getOrDefault("featureKey", ""))
        );
    }

    @PostMapping("/pymodel/extract-url")
    public Map<String, Object> extractUrl(@RequestBody Map<String, Object> body) {
        String url = body.get("url") == null ? "" : String.valueOf(body.get("url"));
        String targetType = body.get("targetType") == null ? "product" : String.valueOf(body.get("targetType"));
        boolean includeImages = !Boolean.FALSE.equals(body.get("includeImages"));
        return catalogMlService.extractUrl(url, targetType, includeImages);
    }

    @PostMapping("/pymodel/ask")
    public Map<String, Object> ask(@RequestBody Map<String, Object> body) {
        authHelper.requireStaff();
        String q = String.valueOf(body.getOrDefault("prompt", body.getOrDefault("question", "")));
        return catalogMlService.ask(q);
    }

    @PostMapping("/pymodel/assistant")
    public Map<String, Object> assistant(@RequestBody Map<String, Object> body) {
        String email = authHelper.optionalPrincipal().map(AuthUserPrincipal::email).orElse("");
        return catalogMlService.runUniversalAssistant(body, email);
    }

    @PostMapping("/pymodel/train-catalog")
    public Map<String, Object> trainCatalog() {
        authHelper.requireStaff();
        return catalogMlService.trainFromDatabaseCatalog();
    }

    @PostMapping("/pymodel/teach")
    public Map<String, Object> teach(@RequestBody Map<String, String> body) {
        authHelper.requireStaff();
        return catalogMlService.teachRule(body.get("keyword"), body.get("category"), body.get("text"));
    }

    @PostMapping("/pymodel/sync-features")
    public Map<String, Object> syncFeatures() {
        authHelper.requireStaff();
        catalogMlService.runDailyFullPythonTraining();
        return Map.of("ok", true, "status", catalogMlService.getStatus());
    }

    @PostMapping("/pymodel/daily-autotrain")
    public Map<String, Object> triggerDailyAutotrain() {
        authHelper.requireStaff();
        return catalogMlService.runDailyFullPythonTraining();
    }

    @PostMapping("/pymodel/analyze-image")
    public Map<String, Object> analyzeImage(@RequestBody Map<String, Object> body) {
        authHelper.requirePrincipal();
        String imageData = body.get("imageData") == null
                ? String.valueOf(body.getOrDefault("dataUrl", ""))
                : String.valueOf(body.get("imageData"));
        String fileName = String.valueOf(body.getOrDefault("fileName", ""));
        String hintText = String.valueOf(body.getOrDefault("hintText", ""));
        String categoryHint = String.valueOf(body.getOrDefault("categoryHint", ""));
        return catalogMlService.analyzeProductImage(imageData, fileName, hintText, categoryHint);
    }

    @PostMapping("/pymodel/train-image")
    public Map<String, Object> trainImage(@RequestBody Map<String, Object> body) {
        authHelper.requirePrincipal();
        String imageData = body.get("imageData") == null
                ? String.valueOf(body.getOrDefault("dataUrl", ""))
                : String.valueOf(body.get("imageData"));
        return catalogMlService.trainVisionSample(
                imageData,
                String.valueOf(body.getOrDefault("color", "")),
                String.valueOf(body.getOrDefault("fabric", "")),
                String.valueOf(body.getOrDefault("clothType", "")),
                String.valueOf(body.getOrDefault("subCategory", "")),
                String.valueOf(body.getOrDefault("title", ""))
        );
    }

    @PostMapping("/pymodel/smart-search")
    public Map<String, Object> smartSearch(@RequestBody Map<String, Object> body) {
        return catalogMlService.smartSearch(body);
    }

    @PostMapping("/pymodel/service-apply-agent")
    public Map<String, Object> serviceApplyAgent(@RequestBody Map<String, Object> body) {
        authHelper.requirePrincipal();
        return catalogMlService.serviceApplyAgent(body);
    }

    @PostMapping("/agent/intake")
    @SuppressWarnings("unchecked")
    public Map<String, Object> agentIntake(@RequestBody Map<String, Object> body) {
        String mode = String.valueOf(body.getOrDefault("mode", "product"));
        List<Map<String, String>> messages = body.get("messages") instanceof List<?> l ? (List<Map<String, String>>) l : List.of();
        Map<String, Object> draft = body.get("currentDraft") instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
        Map<String, Object> context = body.get("context") instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
        return catalogMlService.runIntakeAgent(mode, messages, draft, context);
    }
}
