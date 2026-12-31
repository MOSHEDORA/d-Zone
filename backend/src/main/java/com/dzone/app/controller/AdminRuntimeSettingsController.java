package com.dzone.app.controller;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.RuntimeSettingsService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Admin-only endpoints for managing API keys and runtime environment variables
 * securely from the Admin Panel without editing server files.
 */
@RestController
@RequestMapping("/api/admin/settings/env")
public class AdminRuntimeSettingsController {

    private final RuntimeSettingsService settingsService;
    private final AuthHelper authHelper;

    public AdminRuntimeSettingsController(RuntimeSettingsService settingsService, AuthHelper authHelper) {
        this.settingsService = settingsService;
        this.authHelper = authHelper;
    }

    @GetMapping
    public Map<String, Object> listSettings() {
        authHelper.requireAdmin();
        return settingsService.listForAdmin();
    }

    @PutMapping
    @SuppressWarnings("unchecked")
    public Map<String, Object> saveSettings(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        List<Map<String, Object>> entries = body.get("entries") instanceof List<?> list
                ? list.stream()
                        .filter(Map.class::isInstance)
                        .map(item -> (Map<String, Object>) item)
                        .toList()
                : List.of();
        return settingsService.saveBatch(admin, entries);
    }

    @DeleteMapping("/{envKey}")
    public Map<String, Object> resetSetting(@PathVariable String envKey) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        return settingsService.deleteOverride(admin, envKey);
    }
}
