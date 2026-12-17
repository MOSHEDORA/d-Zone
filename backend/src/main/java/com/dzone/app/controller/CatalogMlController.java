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
    public Map<String, Object> extractUrl(@RequestBody Map<String, String> body) {
        return catalogMlService.extractUrl(body.get("url"));
    }

    @PostMapping("/pymodel/ask")
    public Map<String, Object> ask(@RequestBody Map<String, Object> body) {
        authHelper.requireStaff();
        String q = String.valueOf(body.getOrDefault("prompt", body.getOrDefault("question", "")));
        return Map.of(
                "reply", "D-Zone Java ML Engine processed your query: \"" + q + "\". All 4 domain registries and SQL catalog datasets are active.",
                "intent", "assistant",
                "metrics", catalogMlService.getStatus()
        );
    }

    @PostMapping("/pymodel/teach")
    public Map<String, Object> teach(@RequestBody Map<String, String> body) {
        authHelper.requireStaff();
        return catalogMlService.teachRule(body.get("keyword"), body.get("category"), body.get("text"));
    }

    @PostMapping("/pymodel/sync-features")
    public Map<String, Object> syncFeatures() {
        authHelper.requireStaff();
        return Map.of("ok", true, "status", catalogMlService.getStatus());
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
