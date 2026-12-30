package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.DeliveryDispatchEntity;
import com.dzone.app.model.OrderCancellationEntity;
import com.dzone.app.model.OrderEntity;
import com.dzone.app.model.ProductEntity;
import com.dzone.app.repository.DeliveryDispatchRepository;
import com.dzone.app.repository.OrderCancellationRepository;
import com.dzone.app.repository.OrderRepository;
import com.dzone.app.repository.ProductRepository;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class CourierPartnerService {

    public record PartnerMeta(String code, String name, String awbPrefix, String trackBaseUrl) {}

    public static final List<PartnerMeta> PARTNERS = List.of(
            new PartnerMeta("delhivery", "Delhivery", "DLV", "https://www.delhivery.com/track/package/"),
            new PartnerMeta("bluedart", "Blue Dart", "BDX", "https://www.bluedart.com/tracking?trackNo="),
            new PartnerMeta("dtdc", "DTDC", "DTD", "https://www.dtdc.in/tracking.asp?strCnno="),
            new PartnerMeta("xpressbees", "XpressBees", "XPB", "https://www.xpressbees.com/track?awb="),
            new PartnerMeta("ecom", "Ecom Express", "ECM", "https://ecomexpress.in/tracking/?awb_field="),
            new PartnerMeta("indiapost", "India Post", "INP", "https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx")
    );

    private final DeliveryDispatchRepository dispatchRepo;
    private final OrderRepository orderRepo;
    private final OrderCancellationRepository cancellationRepo;
    private final ProductRepository productRepo;
    private final VerticalAppSupportService verticalAppSupportService;
    private final StoreService storeService;
    private final RealtimeEventService sse;
    private final AppProperties properties;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6))
            .build();

    public CourierPartnerService(
            DeliveryDispatchRepository dispatchRepo,
            OrderRepository orderRepo,
            OrderCancellationRepository cancellationRepo,
            ProductRepository productRepo,
            VerticalAppSupportService verticalAppSupportService,
            StoreService storeService,
            RealtimeEventService sse,
            AppProperties properties
    ) {
        this.dispatchRepo = dispatchRepo;
        this.orderRepo = orderRepo;
        this.cancellationRepo = cancellationRepo;
        this.productRepo = productRepo;
        this.verticalAppSupportService = verticalAppSupportService;
        this.storeService = storeService;
        this.sse = sse;
        this.properties = properties;
    }

    public List<Map<String, Object>> listConfiguredPartners() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (PartnerMeta pm : PARTNERS) {
            boolean liveToken = isPartnerTokenConfigured(pm.code());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", pm.code());
            m.put("name", pm.name());
            m.put("awbPrefix", pm.awbPrefix());
            m.put("trackBaseUrl", pm.trackBaseUrl());
            m.put("webhookEndpoint", "/api/logistics/webhook/" + pm.code());
            m.put("liveApiConfigured", liveToken);
            m.put("connectionMethod", liveToken ? "REST API Pull + Webhook Push" : "Webhook Push + Hub Bridge");
            out.add(m);
        }
        return out;
    }

    public PartnerMeta resolvePartner(String raw) {
        String key = raw == null ? "" : raw.trim().toLowerCase().replaceAll("[^a-z]", "");
        for (PartnerMeta pm : PARTNERS) {
            if (pm.code().equals(key) || pm.name().toLowerCase().replaceAll("[^a-z]", "").equals(key)) {
                return pm;
            }
        }
        if (key.isBlank()) {
            return PARTNERS.get(0);
        }
        return new PartnerMeta(key, raw.trim(), "HUB", "");
    }

    private boolean isPartnerTokenConfigured(String code) {
        return switch (code) {
            case "delhivery" -> properties.getLogistics().getDelhiveryToken() != null && !properties.getLogistics().getDelhiveryToken().isBlank();
            case "bluedart" -> properties.getLogistics().getBluedartApiKey() != null && !properties.getLogistics().getBluedartApiKey().isBlank();
            default -> properties.getLogistics().getShiprocketToken() != null && !properties.getLogistics().getShiprocketToken().isBlank();
        };
    }

    @Transactional
    public DeliveryDispatchEntity handoverToHub(
            DeliveryDispatchEntity d,
            String partnerRaw,
            String trackingIdRaw,
            String hubNameRaw,
            String noteRaw,
            String actorName
    ) {
        PartnerMeta partner = resolvePartner(partnerRaw);
        String trackingId = trackingIdRaw == null ? "" : trackingIdRaw.trim();
        if (trackingId.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Please enter the Courier Hub Tracking / AWB ID before handing over to " + partner.name() + "."
            );
        }
        if (trackingId.length() > 64) {
            trackingId = trackingId.substring(0, 64);
        }

        Instant now = Instant.now();
        String originCity = d.getPickupCity().isBlank() ? "Origin" : d.getPickupCity();
        String resolvedHub = (hubNameRaw != null && !hubNameRaw.isBlank())
                ? clamp(hubNameRaw.trim(), 120)
                : clamp(partner.name() + " " + originCity + " Origin Hub", 120);

        d.setDeliveryMode("intercity_hub");
        d.setCourierPartner(partner.name());
        d.setCourierTrackingId(trackingId);
        d.setTrackingCode(clamp(trackingId, 48));
        d.setHubName(resolvedHub);
        d.setStage("handed_to_hub");
        d.setHubStatus("AT_ORIGIN_HUB");
        d.setHubHandoverAt(now);
        d.setHubConnectionMode(isPartnerTokenConfigured(partner.code()) ? "rest_api_pull" : "webhook_push");
        if (d.getPickedAt() == null) d.setPickedAt(now);
        if (d.getTakenAt() == null) d.setTakenAt(now);
        if (noteRaw != null && !noteRaw.isBlank()) {
            d.setDeliveryNote(clamp(noteRaw.trim(), 300));
        } else {
            d.setDeliveryNote(clamp("Handed to " + resolvedHub + " (AWB: " + trackingId + ") by " + actorName, 300));
        }

        appendPartnerEvent(
                d,
                partner.name(),
                trackingId,
                "AT_ORIGIN_HUB",
                resolvedHub,
                originCity,
                "Local rider handed parcel to origin hub for intercity transit to " + d.getShippingCity(),
                "rider_handover"
        );

        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        syncMarketplaceOrderWithHub(saved, "shipped", trackingId);
        sse.publishEvent("delivery", null, saved.getDispatchId(), "hub_handover");
        sse.publishEvent("orders", null, saved.getOrderId(), "order_shipped_hub");
        return saved;
    }

    @Transactional
    public DeliveryDispatchEntity applyPartnerEvent(
            DeliveryDispatchEntity d,
            String partnerRaw,
            String statusRaw,
            String hubNameRaw,
            String cityRaw,
            String noteRaw,
            String source
    ) {
        String normStatus = normalizeCarrierStatus(statusRaw);
        Instant now = Instant.now();
        String partnerName = !str(partnerRaw).isBlank()
                ? resolvePartner(partnerRaw).name()
                : (!d.getCourierPartner().isBlank() ? d.getCourierPartner() : "Logistics Hub");

        if (d.getCourierPartner().isBlank()) {
            d.setCourierPartner(partnerName);
        }
        String hubLabel = !str(hubNameRaw).isBlank()
                ? clamp(hubNameRaw.trim(), 120)
                : (!d.getHubName().isBlank() ? d.getHubName() : partnerName + " Hub");
        String scanCity = !str(cityRaw).isBlank()
                ? cityRaw.trim()
                : ("AT_DEST_HUB".equals(normStatus) || "OUT_FOR_DELIVERY".equals(normStatus) || "DELIVERED".equals(normStatus)
                    ? d.getShippingCity()
                    : d.getPickupCity());

        d.setHubName(hubLabel);
        d.setHubStatus(normStatus);
        if (d.getHubConnectionMode().isBlank()) {
            d.setHubConnectionMode("webhook_push".equals(source) ? "webhook_push" : "hub_bridge");
        }

        String defaultNote;
        switch (normStatus) {
            case "AT_ORIGIN_HUB" -> {
                d.setStage("handed_to_hub");
                defaultNote = "Received at " + hubLabel + " (" + scanCity + ")";
                syncMarketplaceOrderWithHub(d, "shipped", d.getCourierTrackingId());
            }
            case "IN_TRANSIT_TO_DEST_HUB" -> {
                d.setStage("in_transit_hub");
                if (d.getPickedAt() == null) d.setPickedAt(now);
                if (d.getTakenAt() == null) d.setTakenAt(now);
                defaultNote = "Line-haul transit from " + d.getPickupCity() + " toward " + d.getShippingCity() + " via " + partnerName;
                syncMarketplaceOrderWithHub(d, "shipped", d.getCourierTrackingId());
            }
            case "AT_DEST_HUB" -> {
                d.setStage("at_dest_hub");
                defaultNote = "Arrived at destination hub: " + hubLabel + " (" + scanCity + ")";
                syncMarketplaceOrderWithHub(d, "shipped", d.getCourierTrackingId());
            }
            case "OUT_FOR_DELIVERY" -> {
                d.setStage("hub_out_for_delivery");
                defaultNote = partnerName + " destination hub agent out for delivery in " + d.getShippingCity();
                syncMarketplaceOrderWithHub(d, "shipped", d.getCourierTrackingId());
            }
            case "DELIVERED" -> {
                d.setStage("delivered");
                if (d.getPickedAt() == null) d.setPickedAt(now);
                if (d.getTakenAt() == null) d.setTakenAt(now);
                if (d.getDeliveredAt() == null) d.setDeliveredAt(now);
                d.setEtaMinutes(0);
                defaultNote = "Delivered to " + d.getBuyerName() + " in " + d.getShippingCity() + " by " + partnerName + " Hub";
                syncMarketplaceOrderWithHub(d, "delivered", d.getCourierTrackingId());
            }
            case "RTO_RETURNING" -> {
                d.setStage("returning_to_seller");
                defaultNote = "RTO initiated by " + partnerName + " — returning from " + scanCity + " to seller (" + d.getPickupCity() + ")";
                syncMarketplaceOrderCancellation(d, "returning_to_seller", defaultNote);
            }
            case "RTO_DELIVERED_TO_SELLER" -> {
                d.setStage("returned_to_seller");
                defaultNote = "RTO parcel arrived back at " + d.getStoreName() + " (" + d.getPickupCity() + ") — awaiting Seller close";
                syncMarketplaceOrderCancellation(d, "returned_to_seller", defaultNote);
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported logistics hub status: " + statusRaw);
        }

        String finalNote = !str(noteRaw).isBlank() ? clamp(noteRaw.trim(), 300) : clamp(defaultNote, 300);
        d.setDeliveryNote(finalNote);
        appendPartnerEvent(d, partnerName, d.getCourierTrackingId(), normStatus, hubLabel, scanCity, finalNote, source);

        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        sse.publishEvent("delivery", null, saved.getDispatchId(), "hub_" + normStatus.toLowerCase());
        sse.publishEvent("orders", null, saved.getOrderId(), "hub_" + normStatus.toLowerCase());
        return saved;
    }

    public Map<String, Object> pullLivePartnerApiIfConfigured(DeliveryDispatchEntity d) {
        PartnerMeta pm = resolvePartner(d.getCourierPartner());
        String awb = d.getCourierTrackingId();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("partner", pm.name());
        out.put("awb", awb);
        out.put("webhookUrl", "/api/logistics/webhook/" + pm.code());

        if ("delhivery".equals(pm.code()) && isPartnerTokenConfigured("delhivery") && !awb.isBlank()) {
            try {
                String url = "https://track.delhivery.com/api/v1/packages/json/?waybill="
                        + URLEncoder.encode(awb, StandardCharsets.UTF_8);
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .header("Authorization", "Token " + properties.getLogistics().getDelhiveryToken().trim())
                        .header("Accept", "application/json")
                        .GET()
                        .build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() == 200) {
                    JsonNode root = mapper.readTree(resp.body());
                    JsonNode shipment = root.path("ShipmentData").path(0).path("Shipment");
                    String status = shipment.path("Status").path("Status").asText("");
                    String loc = shipment.path("Status").path("StatusLocation").asText(d.getShippingCity());
                    if (!status.isBlank()) {
                        DeliveryDispatchEntity updated = applyPartnerEvent(d, pm.name(), status, loc, loc, "Live Delhivery REST API pull: " + status, "rest_api_pull");
                        out.put("liveApiUsed", true);
                        out.put("dispatch", updated);
                        out.put("partnerStatus", status);
                        return out;
                    }
                }
            } catch (Exception ignored) {
            }
        }

        out.put("liveApiUsed", false);
        out.put("connectionMode", d.getHubConnectionMode().isBlank() ? "webhook_push" : d.getHubConnectionMode());
        out.put("message", "No external carrier token configured in environment; partner scans arrive via webhook (" + out.get("webhookUrl") + ") or Hub Bridge.");
        out.put("dispatch", d);
        return out;
    }

    public List<Map<String, Object>> parsePartnerEvents(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return mapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private void appendPartnerEvent(
            DeliveryDispatchEntity d,
            String partner,
            String awb,
            String status,
            String hubName,
            String city,
            String note,
            String source
    ) {
        List<Map<String, Object>> logs = new ArrayList<>(parsePartnerEvents(d.getPartnerSyncJson()));
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("partner", partner);
        entry.put("awb", awb);
        entry.put("status", status);
        entry.put("hubName", hubName);
        entry.put("city", city);
        entry.put("note", note);
        entry.put("source", source);
        entry.put("at", Instant.now().toString());
        logs.add(entry);
        if (logs.size() > 30) {
            logs = new ArrayList<>(logs.subList(logs.size() - 30, logs.size()));
        }
        try {
            d.setPartnerSyncJson(mapper.writeValueAsString(logs));
        } catch (Exception ignored) {
        }
    }

    public String normalizeCarrierStatus(String raw) {
        String s = raw == null ? "" : raw.trim().toUpperCase().replace('-', '_').replace(' ', '_');
        if (s.contains("DELIVERED") && !s.contains("RTO") && !s.contains("UNDELIVERED")) return "DELIVERED";
        if (s.equals("DL") || s.equals("POD")) return "DELIVERED";
        if (s.contains("OUT_FOR_DELIVERY") || s.equals("OFD") || s.equals("HUB_OUT_FOR_DELIVERY")) return "OUT_FOR_DELIVERY";
        if (s.contains("IN_TRANSIT") || s.contains("DISPATCHED") || s.equals("LINE_HAUL")) return "IN_TRANSIT_TO_DEST_HUB";
        if (s.contains("DEST_HUB") || s.contains("REACHED_DEST") || s.contains("DESTINATION")) return "AT_DEST_HUB";
        if (s.contains("ORIGIN_HUB") || s.equals("HANDED_TO_HUB") || s.equals("MANIFESTED") || s.equals("PICKED_UP")) return "AT_ORIGIN_HUB";
        if (s.contains("RTO_DELIVERED") || s.contains("RETURNED_TO_SELLER")) return "RTO_DELIVERED_TO_SELLER";
        if (s.contains("RTO") || s.contains("CANCEL") || s.contains("UNDELIVERED")) return "RTO_RETURNING";
        return s;
    }

    private void syncMarketplaceOrderWithHub(DeliveryDispatchEntity d, String nextOrderStatus, String tracking) {
        if (!"marketplace".equalsIgnoreCase(str(d.getSourceType()))) return;
        orderRepo.findById(d.getOrderId()).ifPresent(ord -> {
            if ("cancelled".equals(ord.getStatus())) return;
            ord.setStatus(nextOrderStatus);
            if (tracking != null && !tracking.isBlank()) {
                ord.setTrackingCode(clamp(tracking, 40));
            }
            orderRepo.save(ord);
            syncVerticalOrder(ord);
        });
    }

    private void syncMarketplaceOrderCancellation(DeliveryDispatchEntity d, String nextOrderStatus, String reasonNote) {
        if (!"marketplace".equalsIgnoreCase(str(d.getSourceType()))) return;
        orderRepo.findById(d.getOrderId()).ifPresent(ord -> {
            if ("delivered".equals(ord.getStatus()) || "cancelled".equals(ord.getStatus())) return;
            ord.setStatus(nextOrderStatus);
            orderRepo.save(ord);
            syncVerticalOrder(ord);
            if (cancellationRepo.findByOrderId(ord.getOrderId()).isEmpty()) {
                OrderCancellationEntity cancel = new OrderCancellationEntity();
                cancel.setCancellationId("can_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                cancel.setOrderId(ord.getOrderId());
                cancel.setOrderNumber(clamp(ord.getOrderNumber(), 48));
                cancel.setProductId(clamp(ord.getProductId(), 128));
                cancel.setProductTitle(clamp(ord.getProductTitle(), 140));
                cancel.setSellerId(clamp(ord.getSellerId(), 128));
                cancel.setStoreName(clamp(ord.getStoreName(), 80));
                cancel.setBuyerId(clamp(ord.getBuyerId(), 128));
                cancel.setBuyerName(clamp(ord.getBuyerName(), 80));
                cancel.setCancelledBy("delivery");
                cancel.setReasonCategory("Intercity Hub RTO / Cancelled");
                cancel.setReasonDetail(clamp(reasonNote, 500));
                cancellationRepo.save(cancel);
            }
        });
    }

    private void syncVerticalOrder(OrderEntity ord) {
        if (ord == null) return;
        String cat = ord.getProductId() != null
                ? productRepo.findById(ord.getProductId()).map(ProductEntity::getCategory).orElse("")
                : "";
        String norm = VerticalAppSupportService.verticalForCategory(cat);
        if ("marketplace".equals(norm) && ord.getOrderNumber() != null) {
            if (ord.getOrderNumber().startsWith("KRN-")) norm = "kirana";
            else if (ord.getOrderNumber().startsWith("FOD-")) norm = "food";
            else if (ord.getOrderNumber().startsWith("MED-")) norm = "medicines";
        }
        verticalAppSupportService.saveIntoDedicatedOrderTable(norm, ord);
    }

    private String clamp(String s, int max) { return s == null ? "" : (s.length() <= max ? s : s.substring(0, max)); }
    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
}
