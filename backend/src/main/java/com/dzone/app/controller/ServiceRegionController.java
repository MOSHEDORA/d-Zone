package com.dzone.app.controller;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.ServiceRegionService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/service-regions")
public class ServiceRegionController {

    private final ServiceRegionService regionService;
    private final AuthHelper authHelper;

    public ServiceRegionController(ServiceRegionService regionService, AuthHelper authHelper) {
        this.regionService = regionService;
        this.authHelper = authHelper;
    }

    @GetMapping("/public")
    public Map<String, Object> publicRegions() {
        return regionService.getPublicRegionSummary();
    }

    @GetMapping("/check")
    public Map<String, Object> checkRegion(
            @RequestParam(required = false, defaultValue = "") String city,
            @RequestParam(required = false, defaultValue = "") String postalCode
    ) {
        return regionService.checkAvailability(city, postalCode);
    }

    @GetMapping("/admin")
    public Map<String, Object> adminRegions() {
        authHelper.requireAdmin();
        return regionService.getAdminRegionConfig();
    }

    @PutMapping("/admin")
    public Map<String, Object> updateAdminRegions(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        return regionService.updateAdminRegionConfig(admin, body);
    }
}
