package com.dzone.app.controller;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.AffiliateDiscoverySchedulerService;
import com.dzone.app.service.AffiliatePriceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AffiliatePriceController {

    private final AffiliatePriceService affiliateService;
    private final AffiliateDiscoverySchedulerService discoveryService;
    private final AuthHelper authHelper;

    public AffiliatePriceController(
            AffiliatePriceService affiliateService,
            AffiliateDiscoverySchedulerService discoveryService,
            AuthHelper authHelper
    ) {
        this.affiliateService = affiliateService;
        this.discoveryService = discoveryService;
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
        Map<String, Object> out = new LinkedHashMap<>(affiliateService.getStatus());
        out.put("discovery", discoveryService.getDiscoveryStatus());
        return out;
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
        return affiliateService.updateProductPrices(productId, amazonPrice, flipkartPrice, capturedDate, eventLabel, "admin_override", body);
    }

    @PostMapping("/affiliate/admin/products")
    public Map<String, Object> createAffiliateProduct(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        return affiliateService.createAffiliateProduct(body);
    }

    @GetMapping("/affiliate/admin/products")
    public List<Map<String, Object>> adminListProducts() {
        authHelper.requireAdmin();
        return affiliateService.listAllProductsForAdmin();
    }

    @PatchMapping("/affiliate/admin/products/{productId}/status")
    public Map<String, Object> adminUpdateProductStatus(
            @PathVariable String productId,
            @RequestBody Map<String, Object> body
    ) {
        authHelper.requireAdmin();
        boolean active;
        if (body.containsKey("active") && body.get("active") instanceof Boolean b) {
            active = b;
        } else {
            String st = body.get("status") == null ? "active" : String.valueOf(body.get("status")).trim().toLowerCase();
            active = !"inactive".equals(st) && !"paused".equals(st) && !"false".equals(st);
        }
        return affiliateService.setProductActive(productId, active);
    }

    @DeleteMapping("/affiliate/admin/products/{productId}")
    public Map<String, Object> adminSoftDeleteProduct(@PathVariable String productId) {
        authHelper.requireAdmin();
        return affiliateService.setProductActive(productId, false);
    }

    @GetMapping("/affiliate/admin/amazon/search")
    public Map<String, Object> searchAmazonCatalog(
            @RequestParam(required = false, name = "q") String keywords,
            @RequestParam(required = false) String searchIndex,
            @RequestParam(required = false, defaultValue = "10") Integer itemCount,
            @RequestParam(required = false, defaultValue = "1") Integer itemPage,
            @RequestParam(required = false) String brand,
            @RequestParam(required = false) String browseNodeId
    ) {
        authHelper.requireAdmin();
        return affiliateService.searchAmazonCatalog(keywords, searchIndex, itemCount, itemPage, brand, browseNodeId);
    }

    @PostMapping("/affiliate/admin/amazon/import")
    public Map<String, Object> importAmazonCatalog(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        List<String> asins = new java.util.ArrayList<>();
        if (body.get("asins") instanceof List<?> rawList) {
            for (Object o : rawList) {
                if (o != null) {
                    String s = String.valueOf(o).trim();
                    if (!s.isEmpty()) asins.add(s);
                }
            }
        }
        String keywords = body.get("keywords") instanceof String s ? s : "";
        String searchIndex = body.get("searchIndex") instanceof String s ? s : "";
        Integer limit = body.get("limit") instanceof Number n ? n.intValue() : 10;
        String target = body.get("target") instanceof String s ? s : "both";
        String category = body.get("category") instanceof String s ? s : "";
        return affiliateService.importAmazonItems(asins, keywords, searchIndex, limit, target, category);
    }

    @GetMapping("/affiliate/admin/amazon/feeds")
    public Map<String, Object> listAmazonFeeds() {
        authHelper.requireAdmin();
        return affiliateService.listAmazonFeeds();
    }

    @PostMapping("/affiliate/admin/amazon/feeds/url")
    public Map<String, Object> getAmazonFeedUrl(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        String feedName = body.get("feedName") instanceof String s ? s : "";
        return affiliateService.getAmazonFeedUrl(feedName);
    }

    @PostMapping("/affiliate/admin/discovery/run")
    public Map<String, Object> runAffiliateDiscovery() {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        return discoveryService.runDiscoveryCycle("admin:" + (admin.email() == null ? admin.uid() : admin.email()));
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
