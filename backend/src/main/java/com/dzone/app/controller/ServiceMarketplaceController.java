package com.dzone.app.controller;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.ServiceMarketplaceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/services")
public class ServiceMarketplaceController {

    private final ServiceMarketplaceService service;
    private final AuthHelper authHelper;
    private final ServiceProviderRepository providerRepo;
    private final ServiceOfferingRepository offeringRepo;
    private final ServiceBookingRepository bookingRepo;
    private final ServiceAlertRepository alertRepo;
    private final RealtimeEventService sse;

    public ServiceMarketplaceController(
            ServiceMarketplaceService service,
            AuthHelper authHelper,
            ServiceProviderRepository providerRepo,
            ServiceOfferingRepository offeringRepo,
            ServiceBookingRepository bookingRepo,
            ServiceAlertRepository alertRepo,
            RealtimeEventService sse
    ) {
        this.service = service;
        this.authHelper = authHelper;
        this.providerRepo = providerRepo;
        this.offeringRepo = offeringRepo;
        this.bookingRepo = bookingRepo;
        this.alertRepo = alertRepo;
        this.sse = sse;
    }

    @GetMapping("/providers")
    public List<ServiceProviderEntity> listProviders(@RequestParam(defaultValue = "true") boolean onlineOnly) {
        return onlineOnly ? providerRepo.findByIsOnlineTrue() : providerRepo.findAll();
    }

    @GetMapping("/providers/me")
    public ResponseEntity<ServiceProviderEntity> getMyProvider() {
        return providerRepo.findById(authHelper.requirePrincipal().uid())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.ok(null));
    }

    @PutMapping("/providers/me")
    public ServiceProviderEntity saveMyProvider(@RequestBody Map<String, Object> body) {
        return service.saveProviderProfile(authHelper.requirePrincipal(), body);
    }

    @PatchMapping("/providers/me/online")
    public ServiceProviderEntity toggleOnline(@RequestBody Map<String, Boolean> body) {
        return service.toggleOnline(authHelper.requirePrincipal(), Boolean.TRUE.equals(body.get("isOnline")));
    }

    @GetMapping("/offerings")
    public List<ServiceOfferingEntity> listOfferings(@RequestParam(required = false) String providerId) {
        if (providerId != null && !providerId.isBlank()) {
            return offeringRepo.findByProviderIdOrderByCreatedAtDesc(providerId);
        }
        return offeringRepo.findByStatusOrderByCreatedAtDesc("active");
    }

    @PostMapping("/offerings")
    public ServiceOfferingEntity createOffering(@RequestBody Map<String, Object> body) {
        return service.createOrUpdateOffering(authHelper.requirePrincipal(), null, body);
    }

    @PatchMapping("/offerings/{offeringId}")
    public ServiceOfferingEntity updateOffering(@PathVariable String offeringId, @RequestBody Map<String, Object> body) {
        return service.createOrUpdateOffering(authHelper.requirePrincipal(), offeringId, body);
    }

    @GetMapping("/bookings")
    public List<ServiceBookingEntity> listBookings(@RequestParam(defaultValue = "buyer") String scope) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        if ("provider".equalsIgnoreCase(scope)) {
            return bookingRepo.findByAssignedProviderIdOrderByCreatedAtDesc(principal.uid());
        }
        return bookingRepo.findByBuyerIdOrderByCreatedAtDesc(principal.uid());
    }

    @PostMapping("/bookings")
    public Map<String, Object> createBooking(@RequestBody Map<String, Object> body) {
        return service.createBookingWithAlerts(authHelper.requirePrincipal(), body);
    }

    @PatchMapping("/bookings/{bookingId}/status")
    public ServiceBookingEntity advanceBooking(@PathVariable String bookingId, @RequestBody Map<String, String> body) {
        return service.advanceBookingStatus(
                authHelper.requirePrincipal(),
                bookingId,
                body.getOrDefault("status", "en_route"),
                body.get("otp")
        );
    }

    @PatchMapping("/bookings/{bookingId}/estimate")
    public ServiceBookingEntity submitBookingEstimate(@PathVariable String bookingId, @RequestBody Map<String, Object> body) {
        return service.submitBookingEstimate(authHelper.requirePrincipal(), bookingId, body);
    }

    @PostMapping("/bookings/{bookingId}/approve-estimate")
    public ServiceBookingEntity approveBookingEstimate(@PathVariable String bookingId) {
        return service.approveBookingEstimate(authHelper.requirePrincipal(), bookingId);
    }

    @PostMapping("/bookings/{bookingId}/cancel")
    public ServiceBookingEntity cancelBooking(@PathVariable String bookingId) {
        return service.cancelBooking(authHelper.requirePrincipal(), bookingId);
    }

    @GetMapping("/alerts")
    public List<ServiceAlertEntity> listMyAlerts() {
        return alertRepo.findByProviderIdOrderByCreatedAtDesc(authHelper.requirePrincipal().uid());
    }

    @PostMapping("/alerts/{alertId}/seen")
    public ServiceAlertEntity markAlertSeen(@PathVariable String alertId) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        ServiceAlertEntity a = alertRepo.findById(alertId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!a.getProviderId().equals(p.uid())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if ("new".equals(a.getStatus())) {
            a.setStatus("seen");
            alertRepo.save(a);
        }
        return a;
    }

    @PostMapping("/alerts/{alertId}/decline")
    public ServiceAlertEntity declineAlert(@PathVariable String alertId) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        ServiceAlertEntity a = alertRepo.findById(alertId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!a.getProviderId().equals(p.uid())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        a.setStatus("declined");
        ServiceAlertEntity saved = alertRepo.save(a);
        sse.publish("services", p.uid());
        return saved;
    }

    @PostMapping("/alerts/{alertId}/accept")
    public ServiceBookingEntity acceptAlert(@PathVariable String alertId) {
        return service.acceptAlert(authHelper.requirePrincipal(), alertId);
    }
}
