package com.dzone.app.controller;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.DeliveryDispatchEntity;
import com.dzone.app.repository.DeliveryDispatchRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CourierPartnerService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/logistics")
public class LogisticsPartnerController {

    private final AuthHelper authHelper;
    private final DeliveryDispatchRepository dispatchRepo;
    private final CourierPartnerService courierPartnerService;
    private final AppProperties properties;

    public LogisticsPartnerController(
            AuthHelper authHelper,
            DeliveryDispatchRepository dispatchRepo,
            CourierPartnerService courierPartnerService,
            AppProperties properties
    ) {
        this.authHelper = authHelper;
        this.dispatchRepo = dispatchRepo;
        this.courierPartnerService = courierPartnerService;
        this.properties = properties;
    }

    @GetMapping("/partners")
    public Map<String, Object> listPartners() {
        return Map.of("partners", courierPartnerService.listConfiguredPartners());
    }

    @PostMapping("/dispatches/{dispatchId}/handover-hub")
    public Map<String, Object> handoverToHub(
            @PathVariable String dispatchId,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        authHelper.requireDeliveryAuthorized();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));

        String actorName = p.displayName().isBlank() ? p.email() : p.displayName();
        DeliveryDispatchEntity saved = courierPartnerService.handoverToHub(
                d,
                str(body.get("courierPartner")),
                str(body.get("courierTrackingId")),
                str(body.get("hubName")),
                str(body.get("deliveryNote")),
                actorName
        );
        return Map.of("ok", true, "dispatch", saved);
    }

    @PostMapping("/dispatches/{dispatchId}/hub-event")
    public Map<String, Object> recordHubEvent(
            @PathVariable String dispatchId,
            @RequestBody Map<String, Object> body
    ) {
        authHelper.requireDeliveryAuthorized();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));
        String status = str(body.get("status"));
        if (status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hub status is required.");
        }
        DeliveryDispatchEntity saved = courierPartnerService.applyPartnerEvent(
                d,
                str(body.get("courierPartner")),
                status,
                str(body.get("hubName")),
                str(body.get("city")),
                str(body.get("note")),
                "hub_bridge"
        );
        return Map.of("ok", true, "dispatch", saved);
    }

    @PostMapping("/dispatches/{dispatchId}/sync-hub")
    public Map<String, Object> syncHub(@PathVariable String dispatchId) {
        authHelper.requireDeliveryAuthorized();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));
        return courierPartnerService.pullLivePartnerApiIfConfigured(d);
    }

    /**
     * Webhook callback for external Logistics Partners (Delhivery, Blue Dart, DTDC, XpressBees, Shiprocket).
     * When LOGISTICS_WEBHOOK_SECRET is configured, validates X-Webhook-Secret header; otherwise resolves
     * directly against the verified AWB/Waybill stored in delivery_dispatches.
     */
    @PostMapping("/webhook/{partner}")
    public Map<String, Object> partnerWebhook(
            @PathVariable String partner,
            @RequestHeader(value = "X-Webhook-Secret", required = false) String headerSecret,
            @RequestBody Map<String, Object> body
    ) {
        String expectedSecret = properties.getLogistics().getWebhookSecret();
        if (expectedSecret == null || expectedSecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Logistics webhook secret is not configured.");
        }
        if (headerSecret == null || !java.security.MessageDigest.isEqual(
                expectedSecret.trim().getBytes(java.nio.charset.StandardCharsets.UTF_8),
                headerSecret.trim().getBytes(java.nio.charset.StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid logistics webhook secret.");
        }

        String waybill = str(body.get("courierTrackingId"));
        if (waybill.isBlank()) waybill = str(body.get("waybill"));
        if (waybill.isBlank()) waybill = str(body.get("awb"));
        if (waybill.isBlank()) waybill = str(body.get("trackingId"));
        final String lookupAwb = waybill;

        DeliveryDispatchEntity d = null;
        if (!lookupAwb.isBlank()) {
            d = dispatchRepo.findFirstByCourierTrackingIdIgnoreCase(lookupAwb)
                    .or(() -> dispatchRepo.findFirstByTrackingCodeIgnoreCase(lookupAwb))
                    .orElse(null);
        }
        if (d == null && !str(body.get("dispatchId")).isBlank()) {
            d = dispatchRepo.findById(str(body.get("dispatchId"))).orElse(null);
        }
        if (d == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No dispatch found for waybill / AWB: " + waybill);
        }

        String status = str(body.get("status"));
        if (status.isBlank()) status = str(body.get("event"));
        if (status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Partner webhook payload must include status or event.");
        }

        DeliveryDispatchEntity saved = courierPartnerService.applyPartnerEvent(
                d,
                partner,
                status,
                str(body.get("hubName")),
                str(body.get("city")),
                str(body.get("note")),
                "webhook_push"
        );

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("connectionMethod", "webhook_push");
        out.put("partner", saved.getCourierPartner());
        out.put("waybill", saved.getCourierTrackingId());
        out.put("stage", saved.getStage());
        out.put("hubStatus", saved.getHubStatus());
        out.put("dispatch", saved);
        return out;
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
}
