package com.dzone.app.controller;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.AffiliatePriceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AffiliatePriceController {

    private final AffiliatePriceService affiliateService;
    private final AuthHelper authHelper;

    public AffiliatePriceController(AffiliatePriceService affiliateService, AuthHelper authHelper) {
        this.affiliateService = affiliateService;
        this.authHelper = authHelper;
    }

    @GetMapping("/affiliate/products")
    public List<Map<String, Object>> listProducts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String q
    ) {
        return affiliateService.listProducts(category, q);
    }

    @GetMapping("/affiliate/products/{productId}")
    public Map<String, Object> getProduct(@PathVariable String productId) {
        return affiliateService.getProduct(productId);
    }

    @GetMapping("/affiliate/status")
    public Map<String, Object> getStatus() {
        return affiliateService.getStatus();
    }

    @GetMapping("/affiliate/programs")
    public Map<String, Object> listPrograms() {
        return Map.of("programs", affiliateService.listPrograms());
    }

    @GetMapping("/affiliate/go/{store}")
    public ResponseEntity<?> goAffiliateStore(
            @PathVariable String store,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String productId,
            @RequestParam(required = false) String url,
            @RequestParam(required = false) String format
    ) {
        Map<String, Object> resolved = affiliateService.resolveAffiliateRedirect(store, q, productId, url);
        if ("json".equalsIgnoreCase(format)) {
            return ResponseEntity.ok(resolved);
        }
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(String.valueOf(resolved.get("url"))))
                .build();
    }

    @PostMapping("/affiliate/refresh")
    public Map<String, Object> refreshPrices() {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        return affiliateService.refreshPrices("admin:" + (admin.email() == null ? admin.uid() : admin.email()));
    }

    @PutMapping("/affiliate/admin/products/{productId}")
    public Map<String, Object> updateProductPrices(
            @PathVariable String productId,
            @RequestBody Map<String, Object> body
    ) {
        authHelper.requireAdmin();
        Double amazonPrice = body.get("amazonPrice") instanceof Number n ? n.doubleValue() : null;
        Double flipkartPrice = body.get("flipkartPrice") instanceof Number n ? n.doubleValue() : null;
        String eventLabel = body.get("event") instanceof String s ? s : "";
        LocalDate capturedDate = LocalDate.now();
        if (body.get("capturedDate") instanceof String ds && !ds.isBlank()) {
            try {
                capturedDate = LocalDate.parse(ds.trim());
            } catch (Exception ignored) {
                capturedDate = LocalDate.now();
            }
        }
        return affiliateService.updateProductPrices(productId, amazonPrice, flipkartPrice, capturedDate, eventLabel, "admin_override");
    }

    @GetMapping("/price-history/{productId}")
    public Map<String, Object> getPriceHistory(
            @PathVariable String productId,
            @RequestParam(defaultValue = "90") int days
    ) {
        return affiliateService.getPriceHistory(productId, days);
    }

    @PostMapping("/price-alerts")
    public Map<String, Object> createPriceAlert(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.optionalPrincipal().orElse(null);
        return affiliateService.createAlert(body, principal);
    }

    @GetMapping("/price-alerts")
    public List<Map<String, Object>> listPriceAlerts(@RequestParam(required = false) String productId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(principal).isAdmin();
        return affiliateService.listAlerts(principal, isAdmin, productId);
    }

    @DeleteMapping("/price-alerts/{alertId}")
    public Map<String, Object> deletePriceAlert(@PathVariable String alertId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(principal).isAdmin();
        return affiliateService.deleteAlert(alertId, principal, isAdmin);
    }
}
