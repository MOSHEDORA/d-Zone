package com.dzone.app.controller;

import com.dzone.app.model.VerticalFeatureConfigEntity;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.FeatureAvailabilityService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/features")
public class FeatureAvailabilityController {

    private final FeatureAvailabilityService featureService;
    private final AuthHelper authHelper;

    public FeatureAvailabilityController(FeatureAvailabilityService featureService, AuthHelper authHelper) {
        this.featureService = featureService;
        this.authHelper = authHelper;
    }

    @GetMapping
    public Map<String, Object> getPublicFeatures() {
        return featureService.buildPublicPayload();
    }

    @GetMapping("/admin")
    public Map<String, Object> getAdminFeatures() {
        authHelper.requireAdmin();
        return featureService.buildPublicPayload();
    }

    @PutMapping("/admin/{featureKey}")
    public Map<String, Object> updateFeature(
            @PathVariable String featureKey,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        VerticalFeatureConfigEntity updated = featureService.updateFeature(admin, featureKey, body);
        return Map.of("ok", true, "feature", updated, "payload", featureService.buildPublicPayload());
    }

    @PatchMapping("/admin/bulk")
    @SuppressWarnings("unchecked")
    public Map<String, Object> bulkUpdate(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        List<Map<String, Object>> updates = body.get("updates") instanceof List<?> list
                ? list.stream()
                        .filter(Map.class::isInstance)
                        .map(item -> (Map<String, Object>) item)
                        .toList()
                : List.of();
        return featureService.bulkUpdate(admin, updates);
    }
}
