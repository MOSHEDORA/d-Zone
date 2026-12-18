package com.dzone.app.controller;

import com.dzone.app.model.AreaDeliveryPricingEntity;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.DeliveryPricingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/delivery-pricing")
public class DeliveryPricingController {

    private final DeliveryPricingService pricingService;
    private final AuthHelper authHelper;

    public DeliveryPricingController(DeliveryPricingService pricingService, AuthHelper authHelper) {
        this.pricingService = pricingService;
        this.authHelper = authHelper;
    }

    @GetMapping("/quote")
    public Map<String, Object> quote(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String postalCode,
            @RequestParam(required = false) Double distanceKm,
            @RequestParam(defaultValue = "others") String vertical,
            @RequestParam(defaultValue = "0") double subtotal
    ) {
        return pricingService.calculateQuote(city, postalCode, distanceKm, vertical, subtotal);
    }

    @GetMapping("/areas")
    public Map<String, Object> listAreas() {
        return pricingService.listAllRatesAndSuggestions();
    }

    @PostMapping("/admin/save")
    public AreaDeliveryPricingEntity saveAdminPricing(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        return pricingService.saveAdminPricing(admin, body);
    }

    @DeleteMapping("/admin/{pricingId}")
    public ResponseEntity<Void> deleteAdminPricing(@PathVariable String pricingId) {
        authHelper.requireAdmin();
        pricingService.deleteAdminPricing(pricingId);
        return ResponseEntity.noContent().build();
    }
}
