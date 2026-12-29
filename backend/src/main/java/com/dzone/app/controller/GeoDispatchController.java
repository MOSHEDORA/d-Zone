package com.dzone.app.controller;

import com.dzone.app.model.VendorLocationEntity;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.GeoDispatchService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/geo-dispatch")
public class GeoDispatchController {

    private final GeoDispatchService geoService;
    private final AuthHelper authHelper;
    private final VendorLocationRepository locationRepo;

    public GeoDispatchController(
            GeoDispatchService geoService,
            AuthHelper authHelper,
            VendorLocationRepository locationRepo
    ) {
        this.geoService = geoService;
        this.authHelper = authHelper;
        this.locationRepo = locationRepo;
    }

    @GetMapping("/reverse-geocode")
    public Map<String, Object> reverseGeocode(@RequestParam double lat, @RequestParam double lng) {
        return geoService.reverseGeocode(lat, lng);
    }

    @GetMapping("/locate")
    public Map<String, Object> locate(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String postalCode,
            @RequestParam(required = false) String areaName,
            @RequestParam(required = false) String text
    ) {
        return geoService.locate(city, postalCode, areaName, text);
    }

    @GetMapping("/config")
    public Map<String, Object> geoConfig() {
        return geoService.getPublicMapConfig();
    }

    @GetMapping("/quick-range")
    public Map<String, Object> checkQuickRange(
            @RequestParam(required = false, defaultValue = "") String sellerCity,
            @RequestParam(required = false, defaultValue = "") String sellerPin,
            @RequestParam(required = false, defaultValue = "0") double sellerLat,
            @RequestParam(required = false, defaultValue = "0") double sellerLng,
            @RequestParam(required = false, defaultValue = "") String buyerCity,
            @RequestParam(required = false, defaultValue = "") String buyerPin,
            @RequestParam(required = false, defaultValue = "0") double buyerLat,
            @RequestParam(required = false, defaultValue = "0") double buyerLng
    ) {
        return geoService.evaluateQuickDeliveryEligibility(
                sellerCity, sellerPin, sellerLat, sellerLng,
                buyerCity, buyerPin, buyerLat, buyerLng
        );
    }

    @PostMapping("/vendor-location")
    public Map<String, Object> upsertVendorLocation(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("location", geoService.upsertVendorLocation(p, body));
    }

    @GetMapping("/vendor-location")
    public Map<String, Object> getMyVendorLocation(@RequestParam(defaultValue = "service_provider") String vendorType) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        VendorLocationEntity loc = locationRepo.findByVendorIdAndVendorType(p.uid(), vendorType).orElse(null);
        return java.util.Collections.singletonMap("location", loc);
    }

    @GetMapping("/online-vendors")
    public Map<String, Object> getOnlineVendors(@RequestParam(defaultValue = "service_provider") String vendorType) {
        List<VendorLocationEntity> vendors = locationRepo.findByVendorTypeAndIsOnlineTrue(vendorType);
        return Map.of("vendors", vendors);
    }

    @GetMapping("/nearby-preview")
    public Map<String, Object> nearbyPreview(
            @RequestParam(defaultValue = "service") String type,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String postalCode,
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng
    ) {
        return geoService.nearbyPreview(type, category, city, postalCode, lat, lng);
    }

    @PostMapping("/broadcasts")
    public Map<String, Object> createBroadcast(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("broadcast", geoService.createBroadcast(p, body));
    }

    @GetMapping("/broadcasts")
    public Map<String, Object> listBroadcasts(
            @RequestParam(defaultValue = "buyer") String scope,
            @RequestParam(required = false) String type
    ) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        var access = authHelper.resolveAccess(p);
        return Map.of("broadcasts", geoService.listBroadcasts(p, access.isAdmin() || access.isEmployee(), scope, type));
    }

    @PostMapping("/broadcasts/{broadcastId}/respond")
    public Map<String, Object> respond(@PathVariable String broadcastId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("broadcast", geoService.respondToBroadcast(p, broadcastId, body.getOrDefault("action", "accept"), body.get("declineReason")));
    }

    @PostMapping("/broadcasts/{broadcastId}/escalate")
    public Map<String, Object> escalate(@PathVariable String broadcastId, @RequestBody(required = false) Map<String, Object> body) {
        authHelper.requirePrincipal();
        boolean force = body != null && Boolean.TRUE.equals(body.get("forceAppTeam"));
        return Map.of("broadcast", geoService.escalateNow(broadcastId, force));
    }

    @PatchMapping("/broadcasts/{broadcastId}/app-team")
    public Map<String, Object> updateAppTeam(@PathVariable String broadcastId, @RequestBody Map<String, String> body) {
        authHelper.requireStaff();
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("broadcast", geoService.updateAppTeamStatus(p, broadcastId, body.getOrDefault("appTeamStatus", "claimed"), body.get("note")));
    }

    @PostMapping("/broadcasts/{broadcastId}/cancel")
    public Map<String, Object> cancel(@PathVariable String broadcastId) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return Map.of("broadcast", geoService.cancelBroadcast(p, broadcastId));
    }
}
