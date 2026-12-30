package com.dzone.app.controller;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CatalogMlService;
import com.dzone.app.service.CourierPartnerService;
import com.dzone.app.service.GeoDispatchService;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.ServiceMarketplaceService;
import com.dzone.app.service.StoreService;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
public class CommerceOpsController {

    private final AuthHelper authHelper;
    private final DeliveryDispatchRepository dispatchRepo;
    private final OrderCancellationRepository cancellationRepo;
    private final CustomerReviewRepository reviewRepo;
    private final ReturnRequestRepository returnRepo;
    private final SellerStoreRepository sellerRepo;
    private final OrderRepository orderRepo;
    private final AssistedOrderRepository assistedOrderRepo;
    private final ProductRepository productRepo;
    private final FinanceEntryRepository financeRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final GeoDispatchService geoDispatchService;
    private final RealtimeEventService sse;
    private final VerticalAppSupportService verticalAppSupportService;
    private final CatalogMlService catalogMlService;
    private final CourierPartnerService courierPartnerService;
    private final StoreService storeService;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper = new com.fasterxml.jackson.databind.ObjectMapper();

    private static boolean isValidCoord(double lat, double lng) {
        return Double.isFinite(lat)
                && Double.isFinite(lng)
                && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
                && lat >= -90.0 && lat <= 90.0
                && lng >= -180.0 && lng <= 180.0;
    }

    public CommerceOpsController(
            AuthHelper authHelper,
            DeliveryDispatchRepository dispatchRepo,
            OrderCancellationRepository cancellationRepo,
            CustomerReviewRepository reviewRepo,
            ReturnRequestRepository returnRepo,
            SellerStoreRepository sellerRepo,
            OrderRepository orderRepo,
            AssistedOrderRepository assistedOrderRepo,
            ProductRepository productRepo,
            FinanceEntryRepository financeRepo,
            VendorLocationRepository vendorLocationRepo,
            GeoDispatchService geoDispatchService,
            RealtimeEventService sse,
            VerticalAppSupportService verticalAppSupportService,
            CatalogMlService catalogMlService,
            CourierPartnerService courierPartnerService,
            StoreService storeService
    ) {
        this.authHelper = authHelper;
        this.dispatchRepo = dispatchRepo;
        this.cancellationRepo = cancellationRepo;
        this.reviewRepo = reviewRepo;
        this.returnRepo = returnRepo;
        this.sellerRepo = sellerRepo;
        this.orderRepo = orderRepo;
        this.assistedOrderRepo = assistedOrderRepo;
        this.productRepo = productRepo;
        this.financeRepo = financeRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.geoDispatchService = geoDispatchService;
        this.sse = sse;
        this.verticalAppSupportService = verticalAppSupportService;
        this.catalogMlService = catalogMlService;
        this.courierPartnerService = courierPartnerService;
        this.storeService = storeService;
    }

    // ==================== DELIVERY DISPATCHES ====================

    @PostMapping("/delivery/dispatch")
    public Map<String, Object> createDispatch(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String orderId = str(body.get("orderId"));
        String sourceType = strOr(body.get("sourceType"), "marketplace");
        if (orderId.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "orderId is required.");

        Optional<DeliveryDispatchEntity> existing = dispatchRepo.findFirstByOrderIdAndSourceType(orderId, sourceType);
        if (existing.isPresent()) {
            return Map.of("dispatch", existing.get());
        }

        DeliveryDispatchEntity d = new DeliveryDispatchEntity();
        String sellerId = clamp(strOr(body.get("sellerId"), p.uid()), 128);
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee();
        if (!isStaff && !sellerId.equals(p.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owning seller or D-Zone staff can create a dispatch.");
        }
        String pickupCity = str(body.get("pickupCity"));
        if (pickupCity.isBlank() && !sellerId.isBlank()) {
            pickupCity = sellerRepo.findById(sellerId).map(SellerStoreEntity::getCity).orElse("");
        }
        d.setDispatchId("dsp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        d.setSourceType(clamp(sourceType, 32));
        d.setOrderId(clamp(orderId, 128));
        d.setOrderNumber(clamp(strOr(body.get("orderNumber"), orderId), 48));
        d.setReturnRequestId(clamp(str(body.get("returnRequestId")), 128));
        d.setSellerId(sellerId);
        d.setStoreName(clamp(strOr(body.get("storeName"), "D-Zone Partner"), 80));
        d.setPickupCity(clamp(pickupCity, 80));
        d.setBuyerId(clamp(str(body.get("buyerId")), 128));
        d.setBuyerName(clamp(strOr(body.get("buyerName"), "Customer"), 80));
        d.setBuyerPhone(clamp(str(body.get("buyerPhone")), 24));
        d.setShippingAddress(clamp(str(body.get("shippingAddress")), 200));
        d.setShippingCity(clamp(str(body.get("shippingCity")), 80));
        d.setShippingPostalCode(clamp(str(body.get("shippingPostalCode")), 16));
        d.setProductId(clamp(str(body.get("productId")), 128));
        d.setProductTitle(clamp(strOr(body.get("productTitle"), "Order Item"), 140));
        d.setProductImage(clamp(str(body.get("productImage")), 500));
        d.setItemSummary(clamp(str(body.get("itemSummary")), 240));
        d.setPaymentMethod(clamp(strOr(body.get("paymentMethod"), "UPI"), 16));
        d.setTotalAmount(num(body.get("totalAmount"), 0));
        d.setStage("ready_for_pickup");
        d.setTrackingCode(clamp(strOr(body.get("trackingCode"), "TRK-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase()), 48));
        if ("assisted".equalsIgnoreCase(sourceType)) {
            d.setSameDayDelivery(true);
            d.setDeliverySla("Same-Day · 30–90 mins");
        } else {
            orderRepo.findById(orderId).ifPresentOrElse(ord -> {
                d.setSameDayDelivery(ord.isSameDayDelivery());
                d.setDeliverySla(ord.getDeliverySla().isBlank() ? "Delivery in 2–5 Days" : ord.getDeliverySla());
            }, () -> {
                d.setSameDayDelivery(false);
                d.setDeliverySla("Delivery in 2–5 Days");
            });
        }
        d.setPackedAt(Instant.now());
        populateDispatchCoordinates(d, false);

        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        if ("ready_for_pickup".equalsIgnoreCase(saved.getStage())) {
            geoDispatchService.ensureDeliveryBroadcastForDispatch(saved);
        }
        sse.publish("delivery", null);
        return Map.of("dispatch", saved);
    }

    @GetMapping("/delivery/dispatches")
    @Transactional
    public Map<String, Object> listDispatches(@RequestParam(defaultValue = "all") String scope) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        if ("seller".equalsIgnoreCase(scope)) {
            return Map.of("dispatches", dispatchRepo.findBySellerIdOrderByCreatedAtDesc(p.uid()));
        }
        if ("buyer".equalsIgnoreCase(scope)) {
            return Map.of("dispatches", dispatchRepo.findByBuyerIdOrderByCreatedAtDesc(p.uid()));
        }
        authHelper.requireDeliveryAuthorized();
        backfillMissingDispatchesForReadyOrders();
        geoDispatchService.ensureDeliveryBroadcastsForPendingDispatches();
        return Map.of("dispatches", dispatchRepo.findAllByOrderByCreatedAtDesc());
    }

    private void backfillMissingDispatchesForReadyOrders() {
        List<DeliveryDispatchEntity> existing = dispatchRepo.findAllByOrderByCreatedAtDesc();
        Set<String> trackedMarketplaceOrderIds = new HashSet<>();
        Set<String> trackedAssistedOrderIds = new HashSet<>();
        for (DeliveryDispatchEntity d : existing) {
            if ("assisted".equalsIgnoreCase(d.getSourceType())) {
                trackedAssistedOrderIds.add(d.getOrderId());
            } else if ("marketplace".equalsIgnoreCase(d.getSourceType())) {
                trackedMarketplaceOrderIds.add(d.getOrderId());
            }
        }
        for (OrderEntity ord : orderRepo.findAll()) {
            String st = ord.getStatus() == null ? "" : ord.getStatus().trim().toLowerCase();
            if (!Set.of("packed", "shipped", "returning_to_seller", "returned_to_seller").contains(st)) continue;
            if (trackedMarketplaceOrderIds.contains(ord.getOrderId())) continue;
            DeliveryDispatchEntity d = new DeliveryDispatchEntity();
            d.setDispatchId("dsp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            d.setSourceType("marketplace");
            d.setOrderId(ord.getOrderId());
            d.setOrderNumber(ord.getOrderNumber());
            d.setReturnRequestId("");
            d.setSellerId(ord.getSellerId());
            d.setStoreName(ord.getStoreName());
            String pCity = sellerRepo.findById(ord.getSellerId())
                    .map(SellerStoreEntity::getCity)
                    .filter(c -> !c.isBlank())
                    .orElse(ord.getShippingCity());
            d.setPickupCity(clamp(pCity, 80));
            d.setBuyerId(ord.getBuyerId());
            d.setBuyerName(ord.getBuyerName());
            d.setBuyerPhone(ord.getBuyerPhone());
            d.setShippingAddress(ord.getShippingAddress());
            d.setShippingCity(ord.getShippingCity());
            d.setShippingPostalCode(ord.getShippingPostalCode());
            d.setProductId(ord.getProductId());
            d.setProductTitle(clamp(ord.getProductTitle(), 140));
            d.setProductImage(ord.getProductImage());
            d.setItemSummary(clamp(ord.getProductTitle() + " (" + ord.getSize() + " × " + ord.getQuantity() + ")", 240));
            d.setPaymentMethod(ord.getPaymentMethod());
            d.setTotalAmount(ord.getTotalAmount());
            d.setTrackingCode(clamp(ord.getTrackingCode(), 48));
            d.setDeliverySla(ord.getDeliverySla().isBlank() ? "Delivery in 2–5 Days" : ord.getDeliverySla());
            d.setSameDayDelivery(ord.isSameDayDelivery());
            d.setDeliverySpeedMode(ord.getDeliverySpeedMode());
            d.setDeliverySlot(ord.getDeliverySlot());
            d.setStage(switch (st) {
                case "shipped" -> "taken";
                case "returning_to_seller" -> "returning_to_seller";
                case "returned_to_seller" -> "returned_to_seller";
                default -> "ready_for_pickup";
            });
            d.setPackedAt(ord.getUpdatedAt() != null ? ord.getUpdatedAt() : Instant.now());
            populateDispatchCoordinates(d, false);
            DeliveryDispatchEntity savedOrdDisp = dispatchRepo.save(d);
            if ("ready_for_pickup".equalsIgnoreCase(savedOrdDisp.getStage())) {
                geoDispatchService.ensureDeliveryBroadcastForDispatch(savedOrdDisp);
            }
        }
        for (AssistedOrderEntity ao : assistedOrderRepo.findAll()) {
            String st = ao.getStatus() == null ? "" : ao.getStatus().trim().toLowerCase();
            if (!Set.of("packed", "out_for_delivery", "shipped").contains(st)) continue;
            if (trackedAssistedOrderIds.contains(ao.getOrderId())) continue;
            DeliveryDispatchEntity d = new DeliveryDispatchEntity();
            d.setDispatchId("dsp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            d.setSourceType("assisted");
            d.setOrderId(ao.getOrderId());
            d.setOrderNumber(ao.getOrderNumber());
            d.setReturnRequestId("");
            d.setSellerId("");
            d.setStoreName("kirana".equalsIgnoreCase(ao.getDesk()) ? "D-Zone Kirana & Groceries Desk" : "D-Zone Pharmacy Desk");
            d.setPickupCity(ao.getShippingCity());
            d.setBuyerId(ao.getCustomerId());
            d.setBuyerName(ao.getCustomerName());
            d.setBuyerPhone(ao.getCustomerPhone());
            d.setShippingAddress(ao.getShippingAddress());
            d.setShippingCity(ao.getShippingCity());
            d.setShippingPostalCode(ao.getShippingPostalCode());
            String firstTitle = (ao.getItems() != null && !ao.getItems().isEmpty())
                    ? String.valueOf(ao.getItems().get(0).getOrDefault("title", "Assisted Order"))
                    : "Assisted Order";
            d.setProductTitle(clamp(firstTitle, 140));
            d.setPaymentMethod(ao.getPaymentMethod());
            d.setTotalAmount(ao.getTotalAmount());
            d.setTrackingCode(clamp(ao.getTrackingCode(), 48));
            d.setDeliverySla("Same-Day · 30–90 mins");
            d.setSameDayDelivery(true);
            d.setStage("out_for_delivery".equals(st) || "shipped".equals(st) ? "taken" : "ready_for_pickup");
            d.setPackedAt(ao.getUpdatedAt() != null ? ao.getUpdatedAt() : Instant.now());
            populateDispatchCoordinates(d, false);
            DeliveryDispatchEntity savedAoDisp = dispatchRepo.save(d);
            if ("ready_for_pickup".equalsIgnoreCase(savedAoDisp.getStage())) {
                geoDispatchService.ensureDeliveryBroadcastForDispatch(savedAoDisp);
            }
        }
    }

    @PatchMapping("/delivery/dispatches/{dispatchId}")
    @Transactional
    public Map<String, Object> updateDispatchStage(@PathVariable String dispatchId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee() || authHelper.isVerifiedDeliveryPartner(p.uid());
        boolean isOwningSeller = !d.getSellerId().isBlank() && d.getSellerId().equals(p.uid());
        if (!isStaff && !isOwningSeller) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only assigned Delivery Boy staff or the store seller can access this dispatch.");
        }

        String prevStage = strOr(d.getStage(), "ready_for_pickup").toLowerCase();
        String stage = strOr(body.get("stage"), "picked").toLowerCase();
        if (!Set.of(
                "ready_for_pickup",
                "picked",
                "taken",
                "handed_to_hub",
                "in_transit_hub",
                "at_dest_hub",
                "hub_out_for_delivery",
                "delivered",
                "returning_to_seller",
                "returned_to_seller",
                "closed_cancelled",
                "closed_returned"
        ).contains(stage)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid dispatch stage: " + stage);
        }

        String src = strOr(d.getSourceType(), "marketplace");
        boolean isSellerClosingStage = "closed_cancelled".equals(stage) || "closed_returned".equals(stage);
        String actorName = p.displayName().isBlank() ? p.email() : p.displayName();
        if (isSellerClosingStage) {
            if (!isOwningSeller && !access.isAdmin()) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Only the seller can confirm parcel receipt and close a cancelled or returned order."
                );
            }
            if (!"returned_to_seller".equals(prevStage)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Delivery Boy must mark Returned to Seller before the seller can close this order."
                );
            }
        } else {
            if (!isStaff) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Packed orders go to the Delivery Boy queue. Only the Delivery Boy can pick, deliver, or return parcels to the seller."
                );
            }
            if ("closed_cancelled".equals(prevStage) || "closed_returned".equals(prevStage)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This parcel is already closed by the seller.");
            }
            if ("return_pickup".equals(src) && ("taken".equals(stage) || "delivered".equals(stage) || "handed_to_hub".equals(stage))) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Refund pickups must be brought back to the Seller (returning_to_seller -> returned_to_seller); only the Seller can close & complete the refund."
                );
            }
            if ("intercity_hub".equalsIgnoreCase(strOr(d.getDeliveryMode(), "local"))
                    && ("ready_for_pickup".equals(prevStage) || "picked".equals(prevStage))
                    && ("taken".equals(stage) || "delivered".equals(stage))) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Intercity order (" + strOr(d.getPickupCity(), "Seller City") + " -> " + strOr(d.getShippingCity(), "Buyer City")
                                + ") cannot be delivered directly by a local rider. Hand over to a Courier Hub (Blue Dart / Delhivery) with Tracking ID first."
                );
            }
            if ("returning_to_seller".equals(stage) && "delivered".equals(prevStage) && !"return_pickup".equals(src)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivered orders cannot be marked cancelled-in-transit. Use Refund / Replacement instead.");
            }
        }

        if ("handed_to_hub".equals(stage)) {
            if (!isStaff) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only assigned staff can hand over parcels to a Courier Hub.");
            }
            d.setDeliveryBoyEmail(clamp(p.email(), 160));
            d.setDeliveryBoyName(clamp(actorName, 80));
            populateDispatchCoordinates(d, false);
            DeliveryDispatchEntity handed = courierPartnerService.handoverToHub(
                    d,
                    body.get("courierPartner"),
                    body.get("courierTrackingId"),
                    body.get("hubName"),
                    body.get("deliveryNote"),
                    actorName
            );
            geoDispatchService.markDeliveryBroadcastClaimed(handed.getDispatchId(), p.uid(), actorName);
            return Map.of("dispatch", handed);
        }

        Instant now = Instant.now();
        d.setStage(stage);
        if (!isSellerClosingStage) {
            d.setDeliveryBoyEmail(clamp(p.email(), 160));
            d.setDeliveryBoyName(clamp(actorName, 80));
        }
        if ("picked".equals(stage) || "taken".equals(stage) || "delivered".equals(stage)) {
            if (d.getPickedAt() == null) d.setPickedAt(now);
        }
        if ("taken".equals(stage) || "delivered".equals(stage)) {
            if (d.getTakenAt() == null) d.setTakenAt(now);
        }
        if (("delivered".equals(stage) || "closed_cancelled".equals(stage) || "closed_returned".equals(stage)) && d.getDeliveredAt() == null) {
            d.setDeliveredAt(now);
        }
        if (body.containsKey("deliveryNote") && body.get("deliveryNote") != null) {
            d.setDeliveryNote(clamp(body.get("deliveryNote").trim(), 300));
        }
        if (body.containsKey("trackingCode") && body.get("trackingCode") != null && !body.get("trackingCode").isBlank()) {
            d.setTrackingCode(clamp(body.get("trackingCode").trim(), 48));
        }
        populateDispatchCoordinates(d, false);

        if ("marketplace".equals(src)) {
            orderRepo.findById(d.getOrderId()).ifPresent(ord -> {
                if ("taken".equals(stage) && !"delivered".equals(ord.getStatus()) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("shipped");
                    if (!d.getTrackingCode().isBlank()) ord.setTrackingCode(clamp(d.getTrackingCode(), 40));
                    orderRepo.save(ord);
                    syncVerticalOrder(ord);
                } else if ("delivered".equals(stage) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("delivered");
                    if (!d.getTrackingCode().isBlank()) ord.setTrackingCode(clamp(d.getTrackingCode(), 40));
                    orderRepo.save(ord);
                    syncVerticalOrder(ord);
                } else if ("returning_to_seller".equals(stage) && !"delivered".equals(ord.getStatus()) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("returning_to_seller");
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
                        cancel.setReasonCategory("Cancelled before delivery");
                        cancel.setReasonDetail(clamp(strOr(d.getDeliveryNote(), "Cancelled during delivery — Delivery Boy returning parcel to seller."), 500));
                        cancellationRepo.save(cancel);
                    }
                } else if ("returned_to_seller".equals(stage) && !"delivered".equals(ord.getStatus()) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("returned_to_seller");
                    orderRepo.save(ord);
                    syncVerticalOrder(ord);
                } else if ("closed_cancelled".equals(stage) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("cancelled");
                    orderRepo.save(ord);
                    syncVerticalOrder(ord);
                    storeService.restockProductQuantity(ord.getProductId(), ord.getSize(), ord.getQuantity(), true);
                }
            });
        } else if ("assisted".equals(src)) {
            assistedOrderRepo.findById(d.getOrderId()).ifPresent(ao -> {
                if ("taken".equals(stage) && !"delivered".equals(ao.getStatus())) {
                    ao.setStatus("shipped");
                    if (!d.getTrackingCode().isBlank()) ao.setTrackingCode(clamp(d.getTrackingCode(), 40));
                    assistedOrderRepo.save(ao);
                } else if ("delivered".equals(stage)) {
                    ao.setStatus("delivered");
                    if (!d.getTrackingCode().isBlank()) ao.setTrackingCode(clamp(d.getTrackingCode(), 40));
                    assistedOrderRepo.save(ao);
                } else if ("returning_to_seller".equals(stage) || "returned_to_seller".equals(stage)) {
                    ao.setStatus(stage);
                    assistedOrderRepo.save(ao);
                } else if ("closed_cancelled".equals(stage)) {
                    ao.setStatus("cancelled");
                    assistedOrderRepo.save(ao);
                }
            });
        } else if (("return_pickup".equals(src) || "replacement".equals(src)) && !d.getReturnRequestId().isBlank()) {
            returnRepo.findById(d.getReturnRequestId()).ifPresent(ret -> {
                String prevStatus = ret.getStatus();
                if ("return_pickup".equals(src)) {
                    if ("picked".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("picked_up");
                        ret.setUpdatedAt(now);
                        returnRepo.save(ret);
                    } else if ("returning_to_seller".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("returning_to_seller");
                        ret.setUpdatedAt(now);
                        returnRepo.save(ret);
                    } else if ("returned_to_seller".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("returned_to_seller");
                        ret.setUpdatedAt(now);
                        if (ret.getResolutionNote().isBlank()) {
                            ret.setResolutionNote(clamp("Return item handed back to Seller by " + actorName + ". Awaiting Seller confirmation.", 400));
                        }
                        returnRepo.save(ret);
                    } else if ("closed_returned".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("completed");
                        ret.setUpdatedAt(now);
                        if (ret.getResolutionNote().isBlank()) {
                            ret.setResolutionNote(clamp("Returned parcel confirmed by Seller & refund settled to " + ret.getRefundMethod() + ".", 400));
                        }
                        returnRepo.save(ret);
                        applyRefundCompletionEffects(ret);
                    }
                } else {
                    // replacement dispatch
                    if (("picked".equals(stage) || "taken".equals(stage))
                            && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("replacement_out_for_delivery");
                        ret.setUpdatedAt(now);
                        returnRepo.save(ret);
                    } else if ("delivered".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("completed");
                        ret.setUpdatedAt(now);
                        if (ret.getResolutionNote().isBlank()) {
                            ret.setResolutionNote(clamp("Replacement delivered to customer by " + actorName + ".", 400));
                        }
                        returnRepo.save(ret);
                    } else if ("returning_to_seller".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("returning_to_seller");
                        ret.setUpdatedAt(now);
                        returnRepo.save(ret);
                    } else if ("returned_to_seller".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("returned_to_seller");
                        ret.setUpdatedAt(now);
                        returnRepo.save(ret);
                    } else if ("closed_cancelled".equals(stage) && !"completed".equals(prevStatus)) {
                        ret.setStatus("rejected");
                        ret.setUpdatedAt(now);
                        if (ret.getResolutionNote().isBlank()) {
                            ret.setResolutionNote(clamp("Cancelled replacement returned to Seller & closed.", 400));
                        }
                        returnRepo.save(ret);
                    }
                }
                sse.publish("returns", null);
            });
        }

        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        if (!"ready_for_pickup".equalsIgnoreCase(stage)) {
            geoDispatchService.markDeliveryBroadcastClaimed(saved.getDispatchId(), p.uid(), actorName);
        } else {
            geoDispatchService.ensureDeliveryBroadcastForDispatch(saved);
        }
        sse.publish("delivery", null);
        sse.publish("orders", null);
        return Map.of("dispatch", saved);
    }

    @PostMapping("/delivery/dispatches/{dispatchId}/location")
    @Transactional
    public Map<String, Object> updateDispatchLiveLocation(
            @PathVariable String dispatchId,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee() || authHelper.isVerifiedDeliveryPartner(p.uid());
        boolean isOwningSeller = !d.getSellerId().isBlank() && d.getSellerId().equals(p.uid());
        if (!isStaff && !isOwningSeller) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only assigned staff or the store seller can push rider GPS updates.");
        }

        populateDispatchCoordinates(d, false);
        double lat = num(body.get("riderLat"), 0.0);
        double lng = num(body.get("riderLng"), 0.0);
        if (!isValidCoord(lat, lng)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valid GPS coordinates (riderLat, riderLng) are required.");
        }

        double accuracyMeters = Math.max(0.0, num(body.get("accuracyMeters"), 0.0));
        double speedKmh = Math.max(0.0, num(body.get("speedKmh"), 0.0));
        double headingDeg = num(body.get("headingDeg"), 0.0);
        if (headingDeg < 0 || headingDeg >= 360) {
            headingDeg = ((headingDeg % 360.0) + 360.0) % 360.0;
        }
        String gpsSource = clamp(strOr(body.get("gpsSource"), "device_gps"), 32);

        Instant now = Instant.now();
        d.setRiderLat(lat);
        d.setRiderLng(lng);
        d.setRiderAccuracyMeters(Math.round(accuracyMeters * 10.0) / 10.0);
        d.setRiderSpeedKmh(Math.round(speedKmh * 10.0) / 10.0);
        d.setRiderHeadingDeg(Math.round(headingDeg * 10.0) / 10.0);
        d.setGpsSource(gpsSource);
        d.setLastLocationUpdatedAt(now);

        appendRiderTrailPoint(d, lat, lng, accuracyMeters, speedKmh, headingDeg, now);

        if (body.containsKey("etaMinutes")) {
            d.setEtaMinutes(Math.max(1, intVal(body.get("etaMinutes"), d.getEtaMinutes())));
        } else if (isValidCoord(d.getDropLat(), d.getDropLng())) {
            Map<String, Object> remainingRoute = geoDispatchService.getDrivingRoute(lat, lng, d.getDropLat(), d.getDropLng());
            int routeEta = intVal(remainingRoute.get("etaMinutes"), 0);
            double remKm = num(remainingRoute.get("distanceKm"),
                    ServiceMarketplaceService.haversineKm(lat, lng, d.getDropLat(), d.getDropLng()));
            if (speedKmh >= 4.0 && remKm > 0.05) {
                int speedEta = (int) Math.ceil((remKm / Math.min(55.0, speedKmh)) * 60.0) + 1;
                d.setEtaMinutes(Math.max(1, routeEta > 0 ? Math.round((routeEta + speedEta) / 2.0f) : speedEta));
            } else {
                d.setEtaMinutes(routeEta > 0 ? routeEta : Math.max(2, (int) Math.ceil(remKm * 3.0) + 2));
            }
        }
        if (body.get("deliveryNote") != null && !str(body.get("deliveryNote")).isBlank()) {
            d.setDeliveryNote(clamp(str(body.get("deliveryNote")), 300));
        }
        if (d.getDeliveryBoyName().isBlank()) {
            String actorName = p.displayName().isBlank() ? p.email() : p.displayName();
            d.setDeliveryBoyName(clamp(actorName, 80));
            d.setDeliveryBoyEmail(clamp(p.email(), 160));
        }
        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        sse.publish("delivery", d.getBuyerId());
        sse.publish("delivery", null);
        return Map.of("dispatch", saved);
    }

    @PatchMapping("/delivery/track/{orderRef}/drop-location")
    @Transactional
    public Map<String, Object> refineCustomerDropGps(
            @PathVariable String orderRef,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee();

        double dropLat = num(body.get("dropLat"), 0.0);
        double dropLng = num(body.get("dropLng"), 0.0);
        if (!isValidCoord(dropLat, dropLng)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valid customer GPS drop coordinates are required.");
        }

        DeliveryDispatchEntity dispatch = dispatchRepo.findById(orderRef)
                .or(() -> dispatchRepo.findAllByOrderByCreatedAtDesc().stream()
                        .filter(d -> orderRef.equals(d.getOrderId()) || orderRef.equalsIgnoreCase(d.getOrderNumber()))
                        .findFirst())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Dispatch not found for order."));

        boolean isBuyer = !dispatch.getBuyerId().isBlank() && dispatch.getBuyerId().equals(p.uid());
        if (!isStaff && !isBuyer) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the ordering customer or delivery staff can refine the drop GPS pin.");
        }

        dispatch.setDropLat(dropLat);
        dispatch.setDropLng(dropLng);
        if (isValidCoord(dispatch.getRiderLat(), dispatch.getRiderLng())) {
            Map<String, Object> route = geoDispatchService.getDrivingRoute(
                    dispatch.getRiderLat(), dispatch.getRiderLng(), dropLat, dropLng);
            int eta = intVal(route.get("etaMinutes"), 0);
            if (eta > 0 && !"delivered".equals(dispatch.getStage())) {
                dispatch.setEtaMinutes(eta);
            }
        }
        DeliveryDispatchEntity saved = dispatchRepo.save(dispatch);
        sse.publish("delivery", null);
        return Map.of("dispatch", saved);
    }

    @GetMapping("/delivery/track/{orderRef}")
    public Map<String, Object> trackOrderRealtime(@PathVariable String orderRef) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee();

        Optional<OrderEntity> ordOpt = orderRepo.findById(orderRef);
        Optional<AssistedOrderEntity> assistedOpt = ordOpt.isEmpty() ? assistedOrderRepo.findById(orderRef) : Optional.empty();
        Optional<DeliveryDispatchEntity> dispOpt = dispatchRepo.findById(orderRef);
        if (dispOpt.isEmpty()) {
            dispOpt = dispatchRepo.findAllByOrderByCreatedAtDesc().stream()
                    .filter(d -> orderRef.equals(d.getOrderId()) || orderRef.equalsIgnoreCase(d.getOrderNumber()))
                    .findFirst();
        }
        if (ordOpt.isEmpty() && dispOpt.isPresent()) {
            ordOpt = orderRepo.findById(dispOpt.get().getOrderId());
        }
        if (assistedOpt.isEmpty() && dispOpt.isPresent() && "assisted".equals(dispOpt.get().getSourceType())) {
            assistedOpt = assistedOrderRepo.findById(dispOpt.get().getOrderId());
        }

        final Optional<OrderEntity> finalOrd = ordOpt;
        final Optional<AssistedOrderEntity> finalAssisted = assistedOpt;

        if (finalOrd.isEmpty() && finalAssisted.isEmpty() && dispOpt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found for live tracking.");
        }

        String buyerId = dispOpt.map(DeliveryDispatchEntity::getBuyerId)
                .orElseGet(() -> finalOrd.map(OrderEntity::getBuyerId)
                        .orElseGet(() -> finalAssisted.map(AssistedOrderEntity::getCustomerId).orElse("")));
        String sellerId = dispOpt.map(DeliveryDispatchEntity::getSellerId)
                .orElseGet(() -> finalOrd.map(OrderEntity::getSellerId).orElse(""));
        if (!isStaff && !p.uid().equals(buyerId) && (sellerId.isBlank() || !p.uid().equals(sellerId))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to track this order.");
        }

        DeliveryDispatchEntity trackEntity = dispOpt.orElseGet(() -> {
            DeliveryDispatchEntity tmp = new DeliveryDispatchEntity();
            if (finalOrd.isPresent()) {
                OrderEntity o = finalOrd.get();
                tmp.setOrderId(o.getOrderId());
                tmp.setOrderNumber(o.getOrderNumber());
                tmp.setSellerId(o.getSellerId());
                tmp.setStoreName(o.getStoreName());
                tmp.setPickupCity(sellerRepo.findById(o.getSellerId()).map(SellerStoreEntity::getCity).orElse(o.getShippingCity()));
                tmp.setBuyerId(o.getBuyerId());
                tmp.setBuyerName(o.getBuyerName());
                tmp.setShippingAddress(o.getShippingAddress());
                tmp.setShippingCity(o.getShippingCity());
                tmp.setShippingPostalCode(o.getShippingPostalCode());
                tmp.setProductTitle(o.getProductTitle());
                tmp.setTrackingCode(o.getTrackingCode());
                tmp.setDeliverySla(o.getDeliverySla());
                tmp.setSameDayDelivery(o.isSameDayDelivery());
                tmp.setStage(switch (o.getStatus()) {
                    case "packed" -> "ready_for_pickup";
                    case "shipped" -> "taken";
                    case "delivered" -> "delivered";
                    default -> "placed";
                });
            } else {
                AssistedOrderEntity ao = finalAssisted.get();
                tmp.setOrderId(ao.getOrderId());
                tmp.setOrderNumber(ao.getOrderNumber());
                tmp.setStoreName("medicines".equalsIgnoreCase(ao.getDesk()) ? "D-Zone Pharmacy Desk" : "D-Zone Kirana & Groceries Desk");
                tmp.setPickupCity(ao.getShippingCity());
                tmp.setBuyerId(ao.getCustomerId());
                tmp.setBuyerName(ao.getCustomerName());
                tmp.setShippingAddress(ao.getShippingAddress());
                tmp.setShippingCity(ao.getShippingCity());
                tmp.setShippingPostalCode(ao.getShippingPostalCode());
                String firstTitle = (ao.getItems() != null && !ao.getItems().isEmpty())
                        ? String.valueOf(ao.getItems().get(0).getOrDefault("title", "Desk Order"))
                        : "Desk Order";
                tmp.setProductTitle(clamp(firstTitle, 140));
                tmp.setTrackingCode(ao.getTrackingCode());
                tmp.setDeliverySla("Same-Day · 30–90 mins");
                tmp.setSameDayDelivery(true);
                tmp.setStage(switch (ao.getStatus()) {
                    case "packed" -> "ready_for_pickup";
                    case "out_for_delivery", "shipped" -> "taken";
                    case "delivered" -> "delivered";
                    default -> "placed";
                });
            }
            return tmp;
        });

        populateDispatchCoordinates(trackEntity, false);
        Map<String, Object> route = geoDispatchService.getDrivingRoute(
                trackEntity.getPickupLat(),
                trackEntity.getPickupLng(),
                trackEntity.getDropLat(),
                trackEntity.getDropLng()
        );
        @SuppressWarnings("unchecked")
        List<Map<String, Double>> waypoints = (List<Map<String, Double>>) route.getOrDefault("waypoints", List.of());

        double riderLat = trackEntity.getRiderLat();
        double riderLng = trackEntity.getRiderLng();
        String stage = strOr(trackEntity.getStage(), "placed");
        boolean hasLiveGpsPing = trackEntity.getLastLocationUpdatedAt() != null && isValidCoord(riderLat, riderLng);
        boolean isTerminalStage = "delivered".equals(stage)
                || "returned_to_seller".equals(stage)
                || "closed_cancelled".equals(stage)
                || "closed_returned".equals(stage);
        boolean gpsLiveActive = hasLiveGpsPing
                && !isTerminalStage
                && trackEntity.getLastLocationUpdatedAt().isAfter(Instant.now().minusSeconds(180));

        if (!hasLiveGpsPing && !waypoints.isEmpty()) {
            int idx = switch (stage) {
                case "picked", "returning_to_seller" -> Math.max(0, (waypoints.size() - 1) / 3);
                case "handed_to_hub" -> Math.max(1, (waypoints.size() - 1) / 3);
                case "in_transit_hub" -> Math.max(1, (waypoints.size() - 1) / 2);
                case "taken", "shipped", "out_for_delivery" -> Math.max(1, ((waypoints.size() - 1) * 2) / 3);
                case "at_dest_hub" -> Math.max(1, ((waypoints.size() - 1) * 4) / 5);
                case "hub_out_for_delivery" -> Math.max(1, ((waypoints.size() - 1) * 9) / 10);
                case "delivered" -> waypoints.size() - 1;
                default -> 0;
            };
            Map<String, Double> pt = waypoints.get(Math.min(idx, waypoints.size() - 1));
            riderLat = pt.get("lat");
            riderLng = pt.get("lng");
        }

        List<Map<String, Double>> remainingWaypoints = waypoints;
        double remKm = ServiceMarketplaceService.haversineKm(riderLat, riderLng, trackEntity.getDropLat(), trackEntity.getDropLng());
        int routeEtaFromRider = 0;
        String activeRouteSource = String.valueOf(route.getOrDefault("source", "interpolated_route"));

        if (hasLiveGpsPing && !isTerminalStage && isValidCoord(trackEntity.getDropLat(), trackEntity.getDropLng())) {
            Map<String, Object> remainingRoute = geoDispatchService.getDrivingRoute(
                    riderLat,
                    riderLng,
                    trackEntity.getDropLat(),
                    trackEntity.getDropLng()
            );
            @SuppressWarnings("unchecked")
            List<Map<String, Double>> remPts = (List<Map<String, Double>>) remainingRoute.getOrDefault("waypoints", List.of());
            if (remPts.size() >= 2) {
                remainingWaypoints = remPts;
            }
            double remRoadKm = num(remainingRoute.get("distanceKm"), 0.0);
            if (remRoadKm > 0.05) {
                remKm = remRoadKm;
            }
            routeEtaFromRider = intVal(remainingRoute.get("etaMinutes"), 0);
            activeRouteSource = String.valueOf(remainingRoute.getOrDefault("source", activeRouteSource));
        }

        int totalEta = trackEntity.getEtaMinutes() > 0 ? trackEntity.getEtaMinutes() : ((Number) route.getOrDefault("etaMinutes", 20)).intValue();
        int remEta = "delivered".equals(stage)
                ? 0
                : (routeEtaFromRider > 0 ? routeEtaFromRider : Math.max(2, (int) Math.ceil(remKm * 3.0) + 2));
        if (!hasLiveGpsPing && ("placed".equals(stage) || "ready_for_pickup".equals(stage))) {
            remEta = totalEta;
        }

        String ordNumUpper = trackEntity.getOrderNumber() == null ? "" : trackEntity.getOrderNumber().toUpperCase();
        String vertical = ordNumUpper.startsWith("KRN-")
                ? "kirana"
                : ordNumUpper.startsWith("FOD-")
                    ? "food"
                    : ordNumUpper.startsWith("MED-")
                        ? "medicines"
                        : "others";

        String pickupCityLabel = trackEntity.getPickupCity() == null || trackEntity.getPickupCity().isBlank()
                ? (trackEntity.getStoreName().isBlank() ? "seller store" : trackEntity.getStoreName())
                : trackEntity.getPickupCity();
        String hubLabel = trackEntity.getHubName() != null && !trackEntity.getHubName().isBlank()
                ? trackEntity.getHubName()
                : (pickupCityLabel + " Hub");
        String riderLabel = trackEntity.getDeliveryBoyName() != null && !trackEntity.getDeliveryBoyName().isBlank()
                ? trackEntity.getDeliveryBoyName()
                : "delivery agent";
        String dropCityLabel = trackEntity.getShippingCity() == null || trackEntity.getShippingCity().isBlank()
                ? "your address"
                : trackEntity.getShippingCity();
        String statusHeadline;
        String currentLocationLabel;
        String pendingWithRole;
        String pendingWithName;
        String pendingWithContact = "";
        String pendingWithAction;
        String storeDisplay = trackEntity.getStoreName() != null && !trackEntity.getStoreName().isBlank()
                ? trackEntity.getStoreName()
                : "Seller Store";
        String riderEmail = trackEntity.getDeliveryBoyEmail() == null ? "" : trackEntity.getDeliveryBoyEmail();
        switch (stage) {
            case "placed" -> {
                statusHeadline = "Order Placed · With Seller";
                currentLocationLabel = "With seller in " + pickupCityLabel + " — waiting to confirm";
                pendingWithRole = "Seller";
                pendingWithName = storeDisplay + " (" + pickupCityLabel + ")";
                pendingWithAction = "Confirming your order & starting packing";
            }
            case "confirmed" -> {
                statusHeadline = "Seller Packing Your Order";
                currentLocationLabel = "With seller in " + pickupCityLabel + " · Packing package";
                pendingWithRole = "Seller";
                pendingWithName = storeDisplay + " (" + pickupCityLabel + ")";
                pendingWithAction = "Packing your item & marking Ready for Pickup";
            }
            case "packed", "ready_for_pickup" -> {
                statusHeadline = "Waiting for Delivery Agent Pickup";
                currentLocationLabel = "Packed with seller in " + pickupCityLabel + " · Waiting for delivery agent to pick up";
                pendingWithRole = "Delivery Agent";
                pendingWithName = (trackEntity.getDeliveryBoyName() != null && !trackEntity.getDeliveryBoyName().isBlank())
                        ? trackEntity.getDeliveryBoyName()
                        : "Unassigned · Nearby Rider Pool (" + pickupCityLabel + ")";
                pendingWithContact = riderEmail;
                pendingWithAction = "Picking up packed parcel from " + storeDisplay;
            }
            case "picked" -> {
                statusHeadline = "With Delivery Agent · Picked Up";
                currentLocationLabel = "With " + riderLabel + " · Picked up from seller in " + pickupCityLabel;
                pendingWithRole = "Delivery Agent";
                pendingWithName = riderLabel;
                pendingWithContact = riderEmail;
                pendingWithAction = "Leaving seller store towards your area";
            }
            case "taken" -> {
                statusHeadline = "Ready to Deliver · On the Way";
                currentLocationLabel = "With " + riderLabel + " · Heading to " + dropCityLabel + " (~" + Math.max(1, remEta) + " mins away)";
                pendingWithRole = "Delivery Agent";
                pendingWithName = riderLabel;
                pendingWithContact = riderEmail;
                pendingWithAction = "Delivering package to your doorstep in " + dropCityLabel;
            }
            case "handed_to_hub" -> {
                statusHeadline = "At Origin Hub";
                currentLocationLabel = "With hub team at " + hubLabel + " (" + pickupCityLabel + ")";
                pendingWithRole = "Logistics Hub";
                pendingWithName = (trackEntity.getCourierPartner() != null && !trackEntity.getCourierPartner().isBlank()
                        ? trackEntity.getCourierPartner() + " · " : "") + hubLabel;
                pendingWithContact = trackEntity.getCourierTrackingId() == null ? "" : trackEntity.getCourierTrackingId();
                pendingWithAction = "Sorting & dispatching to " + dropCityLabel + " hub";
            }
            case "in_transit_hub" -> {
                statusHeadline = "In Transit Between Hubs";
                currentLocationLabel = "Moving from " + hubLabel + " towards " + dropCityLabel + " hub";
                pendingWithRole = "Courier Transit";
                pendingWithName = (trackEntity.getCourierPartner() != null && !trackEntity.getCourierPartner().isBlank()
                        ? trackEntity.getCourierPartner() : "Intercity Courier") + " (" + hubLabel + " → " + dropCityLabel + ")";
                pendingWithContact = trackEntity.getCourierTrackingId() == null ? "" : trackEntity.getCourierTrackingId();
                pendingWithAction = "In line-haul transit to destination hub";
            }
            case "at_dest_hub" -> {
                statusHeadline = "At Destination Hub · Ready to Deliver";
                currentLocationLabel = "Arrived at " + dropCityLabel + " hub · Waiting for delivery agent";
                pendingWithRole = "Destination Hub";
                pendingWithName = dropCityLabel + " Hub";
                pendingWithContact = trackEntity.getCourierTrackingId() == null ? "" : trackEntity.getCourierTrackingId();
                pendingWithAction = "Assigning final-mile delivery agent";
            }
            case "hub_out_for_delivery" -> {
                statusHeadline = "With Delivery Agent · Ready to Deliver";
                currentLocationLabel = "With " + riderLabel + " · Out for final delivery in " + dropCityLabel;
                pendingWithRole = "Delivery Agent";
                pendingWithName = riderLabel;
                pendingWithContact = riderEmail;
                pendingWithAction = "Out for doorstep delivery in " + dropCityLabel;
            }
            case "delivered" -> {
                statusHeadline = "Delivered";
                currentLocationLabel = "Delivered to " + dropCityLabel;
                pendingWithRole = "Completed";
                pendingWithName = trackEntity.getBuyerName() == null || trackEntity.getBuyerName().isBlank()
                        ? "Customer" : trackEntity.getBuyerName();
                pendingWithAction = "Order delivered successfully";
            }
            default -> {
                statusHeadline = stage.replace('_', ' ');
                currentLocationLabel = "With seller in " + pickupCityLabel;
                pendingWithRole = "Seller";
                pendingWithName = storeDisplay + " (" + pickupCityLabel + ")";
                pendingWithAction = "Processing order";
            }
        }

        List<Map<String, Object>> gpsTrail = parseGpsTrail(trackEntity.getRiderGpsTrailJson());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("vertical", vertical);
        out.put("dispatchId", trackEntity.getDispatchId());
        out.put("orderId", trackEntity.getOrderId());
        out.put("orderNumber", trackEntity.getOrderNumber());
        out.put("trackingCode", trackEntity.getTrackingCode());
        out.put("productTitle", trackEntity.getProductTitle());
        out.put("storeName", trackEntity.getStoreName());
        out.put("buyerName", trackEntity.getBuyerName());
        out.put("shippingAddress", trackEntity.getShippingAddress());
        out.put("shippingCity", trackEntity.getShippingCity());
        out.put("shippingPostalCode", trackEntity.getShippingPostalCode());
        out.put("stage", stage);
        out.put("statusHeadline", statusHeadline);
        out.put("currentLocationLabel", currentLocationLabel);
        out.put("pendingWithRole", pendingWithRole);
        out.put("pendingWithName", pendingWithName);
        out.put("pendingWithContact", pendingWithContact);
        out.put("pendingWithAction", pendingWithAction);
        out.put("deliverySpeedMode", trackEntity.getDeliverySpeedMode());
        out.put("deliveryBoyName", trackEntity.getDeliveryBoyName());
        out.put("deliveryBoyEmail", trackEntity.getDeliveryBoyEmail());
        out.put("deliveryNote", trackEntity.getDeliveryNote());
        out.put("deliverySla", trackEntity.getDeliverySla());
        out.put("sameDayDelivery", trackEntity.isSameDayDelivery());
        out.put("pickupCity", trackEntity.getPickupCity());
        out.put("deliveryMode", trackEntity.getDeliveryMode());
        out.put("routeDistanceKm", trackEntity.getRouteDistanceKm());
        out.put("courierPartner", trackEntity.getCourierPartner());
        out.put("courierTrackingId", trackEntity.getCourierTrackingId());
        out.put("hubName", trackEntity.getHubName());
        out.put("hubStatus", trackEntity.getHubStatus());
        out.put("hubHandoverAt", trackEntity.getHubHandoverAt() != null ? trackEntity.getHubHandoverAt().toString() : null);
        out.put("hubConnectionMode", trackEntity.getHubConnectionMode());
        out.put("partnerEvents", courierPartnerService.parsePartnerEvents(trackEntity.getPartnerSyncJson()));
        out.put("pickupLat", trackEntity.getPickupLat());
        out.put("pickupLng", trackEntity.getPickupLng());
        out.put("dropLat", trackEntity.getDropLat());
        out.put("dropLng", trackEntity.getDropLng());
        out.put("riderLat", riderLat);
        out.put("riderLng", riderLng);
        out.put("riderAccuracyMeters", trackEntity.getRiderAccuracyMeters());
        out.put("riderSpeedKmh", trackEntity.getRiderSpeedKmh());
        out.put("riderHeadingDeg", trackEntity.getRiderHeadingDeg());
        out.put("gpsSource", trackEntity.getGpsSource());
        out.put("gpsLiveActive", gpsLiveActive);
        out.put("gpsTrail", gpsTrail);
        out.put("distanceKm", route.getOrDefault("distanceKm", remKm));
        out.put("remainingDistanceKm", Math.round(remKm * 100.0) / 100.0);
        out.put("etaMinutes", remEta);
        out.put("routeSource", activeRouteSource);
        out.put("waypoints", waypoints);
        out.put("remainingWaypoints", remainingWaypoints);
        out.put("lastLocationUpdatedAt", trackEntity.getLastLocationUpdatedAt() != null ? trackEntity.getLastLocationUpdatedAt().toString() : null);
        return out;
    }

    // ==================== ORDER CANCELLATIONS ====================

    @PostMapping("/orders/cancellations")
    public Map<String, Object> recordCancellation(@RequestBody Map<String, Object> body) {
        authHelper.requirePrincipal();
        OrderCancellationEntity c = new OrderCancellationEntity();
        c.setCancellationId("cnc_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        c.setOrderId(str(body.get("orderId")));
        c.setOrderNumber(str(body.get("orderNumber")));
        c.setProductId(str(body.get("productId")));
        c.setProductTitle(str(body.get("productTitle")));
        c.setSellerId(str(body.get("sellerId")));
        c.setStoreName(str(body.get("storeName")));
        c.setBuyerId(str(body.get("buyerId")));
        c.setBuyerName(str(body.get("buyerName")));
        c.setCancelledBy(strOr(body.get("cancelledBy"), "buyer"));
        c.setReasonCategory(strOr(body.get("reasonCategory"), "Other"));
        c.setReasonDetail(strOr(body.get("reasonDetail"), "Cancelled"));
        OrderCancellationEntity saved = cancellationRepo.save(c);
        try {
            catalogMlService.recordSignal("feedback", saved.getReasonCategory() + ": " + saved.getReasonDetail(), "", null, saved.getBuyerName(), "cancellation_feedback");
        } catch (Exception ignored) {}
        sse.publish("orders", null);
        return Map.of("cancellation", saved);
    }

    @GetMapping("/orders/cancellations")
    public Map<String, Object> listCancellations(@RequestParam(defaultValue = "buyer") String scope) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        if ("seller".equalsIgnoreCase(scope)) {
            return Map.of("cancellations", cancellationRepo.findBySellerIdOrderByCancelledAtDesc(p.uid()));
        }
        if ("all".equalsIgnoreCase(scope)) {
            authHelper.requireStaff();
            return Map.of("cancellations", cancellationRepo.findAllByOrderByCancelledAtDesc());
        }
        return Map.of("cancellations", cancellationRepo.findByBuyerIdOrderByCancelledAtDesc(p.uid()));
    }

    // ==================== REVIEWS & SELLER SCORES ====================

    @GetMapping("/reviews")
    public Map<String, Object> listReviews(
            @RequestParam(required = false) String productId,
            @RequestParam(required = false) String sellerId,
            @RequestParam(required = false) String buyerId
    ) {
        List<CustomerReviewEntity> list = reviewRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(r -> productId == null || productId.isBlank() || productId.equals(r.getProductId()))
                .filter(r -> sellerId == null || sellerId.isBlank() || sellerId.equals(r.getSellerId()))
                .filter(r -> buyerId == null || buyerId.isBlank() || buyerId.equals(r.getBuyerId()))
                .toList();
        return Map.of("reviews", list);
    }

    @PostMapping("/reviews")
    public Map<String, Object> submitReview(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String orderId = str(body.get("orderId"));
        String sellerId = str(body.get("sellerId"));
        int rating = Math.max(1, Math.min(5, intVal(body.get("rating"), 5)));
        String title = strOr(body.get("title"), "Customer Review");
        String comment = strOr(body.get("comment"), "Verified order feedback.");
        String outcome = "cancelled".equalsIgnoreCase(str(body.get("orderOutcome"))) ? "cancelled" : "delivered";

        CustomerReviewEntity rev = reviewRepo.findByOrderIdAndBuyerId(orderId, p.uid())
                .orElseGet(() -> {
                    CustomerReviewEntity r = new CustomerReviewEntity();
                    r.setReviewId("rev_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                    r.setOrderId(orderId);
                    r.setBuyerId(p.uid());
                    return r;
                });
        rev.setOrderNumber(strOr(body.get("orderNumber"), orderId));
        rev.setProductId(str(body.get("productId")));
        rev.setProductTitle(strOr(body.get("productTitle"), "Product"));
        rev.setSellerId(sellerId);
        rev.setStoreName(strOr(body.get("storeName"), "Store"));
        rev.setBuyerName(p.displayName());
        rev.setRating(rating);
        rev.setTitle(title);
        rev.setComment(comment);
        rev.setOrderOutcome(outcome);

        List<Map<String, Object>> comments = new ArrayList<>(rev.getComments());
        if ("cancelled".equals(outcome) && comments.isEmpty()) {
            String cancelReason = cancellationRepo.findByOrderId(orderId).stream()
                    .findFirst().map(OrderCancellationEntity::getReasonCategory).orElse("Order cancellation");
            rev.setCancellationReason(cancelReason);
            comments.add(Map.of(
                    "commentId", "cmt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10),
                    "authorRole", "auto_system",
                    "authorName", "D-Zone Quality Desk",
                    "body", "We logged your cancellation reason (" + cancelReason + ") with " + rev.getStoreName() + ".",
                    "isAutoReply", true,
                    "cancellationReasonUsed", cancelReason,
                    "createdAt", Instant.now().toString()
            ));
            rev.setComments(comments);
        }

        CustomerReviewEntity saved = reviewRepo.save(rev);
        try {
            catalogMlService.recordSignal("feedback", saved.getProductTitle() + " — " + saved.getTitle() + ": " + saved.getComment(), "", saved.getRating(), saved.getBuyerName(), "customer_reviews");
        } catch (Exception ignored) {}
        sse.publish("reviews", null);
        return Map.of("review", saved, "sellerScore", computeSellerScore(sellerId));
    }

    @PostMapping("/reviews/{reviewId}/reply")
    public Map<String, Object> replyToReview(@PathVariable String reviewId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        CustomerReviewEntity rev = reviewRepo.findById(reviewId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Review not found."));
        String replyBody = body.getOrDefault("body", "").trim();
        if (replyBody.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reply cannot be empty.");

        List<Map<String, Object>> comments = new ArrayList<>(rev.getComments());
        comments.add(Map.of(
                "commentId", "cmt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10),
                "authorRole", rev.getSellerId().equals(p.uid()) ? "seller" : "support",
                "authorName", p.displayName(),
                "body", replyBody,
                "isAutoReply", false,
                "createdAt", Instant.now().toString()
        ));
        rev.setComments(comments);
        CustomerReviewEntity saved = reviewRepo.save(rev);
        try {
            catalogMlService.recordSignal("feedback", replyBody, "", null, p.displayName(), "customer_reviews");
        } catch (Exception ignored) {}
        sse.publish("reviews", null);
        return Map.of("review", saved);
    }

    @GetMapping("/sellers/scores")
    public Map<String, Object> getSellerScores() {
        Map<String, Map<String, Object>> scores = new LinkedHashMap<>();
        for (SellerStoreEntity s : sellerRepo.findAll()) {
            scores.put(s.getSellerId(), computeSellerScore(s.getSellerId()));
        }
        return Map.of("scores", scores);
    }

    private Map<String, Object> computeSellerScore(String sellerId) {
        List<CustomerReviewEntity> revs = reviewRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(r -> sellerId.equals(r.getSellerId()))
                .toList();
        String storeName = sellerRepo.findById(sellerId).map(SellerStoreEntity::getStoreName).orElse("Seller");
        int total = revs.size();
        Map<Integer, Integer> breakdown = new LinkedHashMap<>();
        for (int i = 1; i <= 5; i++) breakdown.put(i, 0);
        double sum = 0;
        int pos = 0;
        for (CustomerReviewEntity r : revs) {
            int rt = Math.max(1, Math.min(5, r.getRating()));
            sum += rt;
            if (rt >= 4) pos++;
            breakdown.put(rt, breakdown.get(rt) + 1);
        }
        double avg = total == 0 ? 0 : Math.round((sum / total) * 10.0) / 10.0;
        int posRate = total == 0 ? 100 : (int) Math.round(((double) pos / total) * 100.0);
        int sellerCancelled = (int) cancellationRepo.findBySellerIdOrderByCancelledAtDesc(sellerId).stream()
                .filter(c -> "seller".equalsIgnoreCase(c.getCancelledBy())).count();
        int score = total == 0 ? 80 : Math.max(20, Math.min(100, (int) Math.round(avg * 20.0 - sellerCancelled * 3.0)));
        String tier = total == 0 ? "New Seller" : score >= 88 ? "Top Rated" : score >= 75 ? "Trusted Seller" : score >= 60 ? "Growing Seller" : "Needs Attention";

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("sellerId", sellerId);
        m.put("storeName", storeName);
        m.put("averageRating", avg);
        m.put("totalReviews", total);
        m.put("positiveReviews", pos);
        m.put("positiveRate", posRate);
        m.put("sellerScore", score);
        m.put("tier", tier);
        m.put("ratingBreakdown", breakdown);
        m.put("sellerCancelledCount", sellerCancelled);
        return m;
    }

    // ==================== RETURN & REPLACEMENT REQUESTS ====================

    @PostMapping("/returns")
    public Map<String, Object> createReturn(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String orderId = clamp(str(body.get("orderId")), 128);
        if (orderId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "orderId is required for return/refund requests.");
        }

        boolean alreadyOpen = returnRepo.findByBuyerIdOrderByCreatedAtDesc(p.uid()).stream()
                .anyMatch(existing -> existing.getOrderId().equals(orderId) && !"rejected".equals(existing.getStatus()));
        if (alreadyOpen) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A refund or replacement request is already active for this order.");
        }

        String orderSource = "assisted".equalsIgnoreCase(str(body.get("orderSource"))) ? "assisted" : "marketplace";
        String sellerId = str(body.get("sellerId"));
        String storeName = str(body.get("storeName"));
        String orderNumber = str(body.get("orderNumber"));
        String productId = str(body.get("productId"));
        String productTitle = str(body.get("productTitle"));
        String productImage = str(body.get("productImage"));
        String size = str(body.get("size"));
        int qty = Math.max(1, intVal(body.get("quantity"), 1));
        double refundAmount = Math.max(0, num(body.get("refundAmount"), 0));
        String buyerName = strOr(body.get("buyerName"), p.displayName());
        String buyerPhone = str(body.get("buyerPhone"));
        String shippingAddress = str(body.get("shippingAddress"));
        String shippingCity = str(body.get("shippingCity"));
        String shippingPostalCode = str(body.get("shippingPostalCode"));

        if ("marketplace".equals(orderSource)) {
            Optional<OrderEntity> ordOpt = orderRepo.findById(orderId);
            if (ordOpt.isPresent()) {
                OrderEntity ord = ordOpt.get();
                if (!ord.getBuyerId().equals(p.uid())) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only request returns for your own orders.");
                }
                if (!"delivered".equals(ord.getStatus())) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Refunds & replacements are available once the order is Delivered.");
                }
                if (sellerId.isBlank()) sellerId = ord.getSellerId();
                if (storeName.isBlank()) storeName = ord.getStoreName();
                if (orderNumber.isBlank()) orderNumber = ord.getOrderNumber();
                if (productId.isBlank()) productId = ord.getProductId();
                if (productTitle.isBlank()) productTitle = ord.getProductTitle();
                if (productImage.isBlank()) productImage = ord.getProductImage();
                if (size.isBlank()) size = ord.getSize();
                qty = Math.max(1, ord.getQuantity());
                if (refundAmount <= 0) refundAmount = ord.getTotalAmount();
                if (buyerName.isBlank()) buyerName = ord.getBuyerName();
                if (buyerPhone.isBlank()) buyerPhone = ord.getBuyerPhone();
                if (shippingAddress.isBlank()) shippingAddress = ord.getShippingAddress();
                if (shippingCity.isBlank()) shippingCity = ord.getShippingCity();
                if (shippingPostalCode.isBlank()) shippingPostalCode = ord.getShippingPostalCode();
            }
        } else {
            Optional<AssistedOrderEntity> aoOpt = assistedOrderRepo.findById(orderId);
            if (aoOpt.isPresent()) {
                AssistedOrderEntity ao = aoOpt.get();
                if (orderNumber.isBlank()) orderNumber = ao.getOrderNumber();
                if (refundAmount <= 0) refundAmount = ao.getTotalAmount();
                if (shippingAddress.isBlank()) shippingAddress = ao.getShippingAddress();
                if (shippingCity.isBlank()) shippingCity = ao.getShippingCity();
                if (shippingPostalCode.isBlank()) shippingPostalCode = ao.getShippingPostalCode();
                if (buyerPhone.isBlank()) buyerPhone = ao.getCustomerPhone();
            }
        }

        ReturnRequestEntity r = new ReturnRequestEntity();
        r.setRequestId("ret_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        r.setRequestNumber("RET-" + UUID.randomUUID().toString().replace("-", "").substring(0, 7).toUpperCase());
        r.setType("replacement".equalsIgnoreCase(str(body.get("type"))) ? "replacement" : "refund");
        r.setOrderSource(orderSource);
        r.setOrderId(orderId);
        r.setOrderNumber(clamp(orderNumber.isBlank() ? orderId : orderNumber, 32));
        r.setProductId(clamp(productId, 128));
        r.setProductTitle(clamp(productTitle.isBlank() ? "Item" : productTitle, 140));
        r.setProductImage(clamp(productImage, 500));
        r.setSize(clamp(size, 32));
        r.setReplacementSize(clamp(str(body.get("replacementSize")), 32));
        r.setQuantity(qty);
        r.setRefundAmount(refundAmount);
        r.setRefundMethod(clamp(strOr(body.get("refundMethod"), "Original Payment Method"), 40));
        r.setSellerId(clamp(sellerId, 128));
        r.setStoreName(clamp(storeName.isBlank() ? "D-Zone Store" : storeName, 80));
        r.setBuyerId(clamp(p.uid(), 128));
        r.setBuyerName(clamp(buyerName.isBlank() ? "Customer" : buyerName, 80));
        r.setBuyerPhone(clamp(buyerPhone, 24));
        r.setShippingAddress(clamp(shippingAddress, 200));
        r.setShippingCity(clamp(shippingCity, 80));
        r.setShippingPostalCode(clamp(shippingPostalCode, 16));
        r.setReasonCategory(clamp(strOr(body.get("reasonCategory"), "Other"), 80));
        r.setReasonDetail(clamp(strOr(body.get("reasonDetail"), "Return requested"), 500));
        r.setStatus("requested");
        ReturnRequestEntity saved = returnRepo.save(r);
        sse.publish("returns", null);
        return Map.of("request", saved);
    }

    @GetMapping("/returns")
    public Map<String, Object> listReturns(@RequestParam(defaultValue = "buyer") String scope) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        if ("seller".equalsIgnoreCase(scope)) {
            return Map.of("requests", returnRepo.findBySellerIdOrderByCreatedAtDesc(p.uid()));
        }
        if ("all".equalsIgnoreCase(scope)) {
            authHelper.requireStaff();
            return Map.of("requests", returnRepo.findAllByOrderByCreatedAtDesc());
        }
        return Map.of("requests", returnRepo.findByBuyerIdOrderByCreatedAtDesc(p.uid()));
    }

    @PatchMapping("/returns/{requestId}")
    @Transactional
    public Map<String, Object> updateReturnStatus(@PathVariable String requestId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        ReturnRequestEntity r = returnRepo.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Return request not found."));
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee();
        boolean isOwningSeller = !r.getSellerId().isBlank() && r.getSellerId().equals(p.uid());
        if (!isStaff && !isOwningSeller) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller or support staff can update return status.");
        }

        String prevStatus = r.getStatus();
        String status = strOr(body.get("status"), r.getStatus());
        if (!Set.of(
                "requested",
                "approved",
                "pickup_scheduled",
                "picked_up",
                "returning_to_seller",
                "returned_to_seller",
                "replacement_packed",
                "replacement_out_for_delivery",
                "completed",
                "rejected"
        ).contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported return status: " + status);
        }

        if ("completed".equals(status)) {
            if (!isOwningSeller && !access.isAdmin()) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Only the seller can close & complete a refund or return after receiving the parcel back."
                );
            }
            if ("refund".equals(r.getType()) && !"returned_to_seller".equals(prevStatus)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Delivery Boy must pick up the item and mark it Returned to Seller before Seller can close the refund."
                );
            }
            if ("replacement".equals(r.getType()) && !"returned_to_seller".equals(prevStatus)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Packed replacement parcels must be marked Delivered by the Delivery Boy."
                );
            }
        }

        Instant now = Instant.now();
        r.setStatus(status);
        if (body.containsKey("resolutionNote") && body.get("resolutionNote") != null) {
            r.setResolutionNote(clamp(body.get("resolutionNote").trim(), 400));
        }

        DeliveryDispatchEntity createdDispatch = null;
        if ("pickup_scheduled".equals(status) || "replacement_packed".equals(status)) {
            String dispatchSource = "replacement_packed".equals(status) ? "replacement" : "return_pickup";
            Optional<DeliveryDispatchEntity> existingDispatch = r.getDispatchId().isBlank()
                    ? Optional.empty()
                    : dispatchRepo.findById(r.getDispatchId())
                            .filter(d -> dispatchSource.equals(d.getSourceType())
                                    && !"delivered".equals(d.getStage())
                                    && !"closed_returned".equals(d.getStage())
                                    && !"closed_cancelled".equals(d.getStage()));

            if (existingDispatch.isPresent()) {
                createdDispatch = existingDispatch.get();
            } else {
                DeliveryDispatchEntity d = new DeliveryDispatchEntity();
                d.setDispatchId("dsp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                d.setSourceType(dispatchSource);
                d.setOrderId(r.getOrderId());
                d.setOrderNumber(clamp(r.getOrderNumber(), 48));
                d.setReturnRequestId(r.getRequestId());
                d.setSellerId(r.getSellerId());
                d.setStoreName(clamp(r.getStoreName(), 80));
                String pickupCity = sellerRepo.findById(r.getSellerId())
                        .map(SellerStoreEntity::getCity)
                        .filter(c -> !c.isBlank())
                        .orElse(r.getShippingCity());
                d.setPickupCity(clamp(pickupCity, 80));
                d.setBuyerId(r.getBuyerId());
                d.setBuyerName(clamp(r.getBuyerName(), 80));
                d.setBuyerPhone(clamp(r.getBuyerPhone(), 24));
                d.setShippingAddress(clamp(r.getShippingAddress(), 200));
                d.setShippingCity(clamp(r.getShippingCity(), 80));
                d.setShippingPostalCode(clamp(r.getShippingPostalCode(), 16));
                d.setProductId(r.getProductId());
                d.setProductTitle(clamp(r.getProductTitle(), 140));
                d.setProductImage(clamp(r.getProductImage(), 500));
                String opt = "replacement".equals(r.getType()) && !r.getReplacementSize().isBlank()
                        ? r.getReplacementSize()
                        : (r.getSize().isBlank() ? "Standard" : r.getSize());
                d.setItemSummary(clamp(r.getProductTitle() + " (" + opt + " × " + r.getQuantity() + ")", 240));
                d.setPaymentMethod("replacement_packed".equals(status) ? "REPLACE" : "REFUND");
                d.setTotalAmount(r.getRefundAmount());
                d.setStage("ready_for_pickup");
                d.setTrackingCode("RET-" + UUID.randomUUID().toString().replace("-", "").substring(0, 7).toUpperCase());
                d.setPackedAt(now);
                createdDispatch = dispatchRepo.save(d);
                r.setDispatchId(createdDispatch.getDispatchId());
            }
        }

        if ("completed".equals(status) || "rejected".equals(status)) {
            r.setUpdatedAt(now);
            if ("completed".equals(status) && !"completed".equals(prevStatus)) {
                if (r.getResolutionNote().isBlank()) {
                    r.setResolutionNote("refund".equals(r.getType())
                            ? clamp("Returned item received by Seller & refund completed to " + r.getRefundMethod() + ".", 400)
                            : clamp("Replacement fulfilled and completed.", 400));
                }
                if (!r.getDispatchId().isBlank()) {
                    dispatchRepo.findById(r.getDispatchId()).ifPresent(d -> {
                        d.setStage("closed_returned");
                        if (d.getDeliveredAt() == null) d.setDeliveredAt(now);
                        dispatchRepo.save(d);
                    });
                }
                applyRefundCompletionEffects(r);
            } else if ("rejected".equals(status) && !r.getDispatchId().isBlank()) {
                dispatchRepo.findById(r.getDispatchId()).ifPresent(d -> {
                    if (!"delivered".equals(d.getStage()) && !"closed_returned".equals(d.getStage())) {
                        d.setStage("closed_cancelled");
                        if (d.getDeliveredAt() == null) d.setDeliveredAt(now);
                        dispatchRepo.save(d);
                    }
                });
            }
        }

        ReturnRequestEntity saved = returnRepo.save(r);
        sse.publish("returns", null);
        sse.publish("delivery", null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("request", saved);
        out.put("dispatch", createdDispatch);
        return out;
    }

    private void applyRefundCompletionEffects(ReturnRequestEntity ret) {
        if (!"refund".equals(ret.getType())) return;

        // Restock inventory once for marketplace returns (synced to vertical tables too)
        if ("marketplace".equals(ret.getOrderSource()) && !ret.getProductId().isBlank()) {
            storeService.restockProductQuantity(ret.getProductId(), ret.getSize(), ret.getQuantity(), false);
        }

        // Record finance refund ledger entry idempotently
        String marker = "Refund settled for " + ret.getRequestNumber();
        boolean alreadyLogged = financeRepo.findAllByOrderByCreatedAtDesc().stream()
                .anyMatch(f -> f.getNotes() != null && f.getNotes().contains(marker));
        if (!alreadyLogged && ret.getRefundAmount() > 0) {
            FinanceEntryEntity fin = new FinanceEntryEntity();
            fin.setEntryId("fin_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            fin.setType("expense");
            fin.setCategory("Customer Refund");
            fin.setAmount(ret.getRefundAmount());
            fin.setAccountName(clamp(strOr(ret.getRefundMethod(), "Original Mode"), 24));
            fin.setCounterparty(clamp(ret.getBuyerName(), 100));
            fin.setRelatedUserId(clamp(ret.getSellerId(), 128));
            fin.setEntryDate(LocalDate.now().toString());
            fin.setNotes(clamp(marker + " (" + ret.getOrderNumber() + ")", 240));
            financeRepo.save(fin);
            sse.publish("admin", null);
        }
    }

    private void populateDispatchCoordinates(DeliveryDispatchEntity d, boolean forceRiderReset) {
        if (Math.abs(d.getPickupLat()) < 0.001 || Math.abs(d.getPickupLng()) < 0.001) {
            Optional<VendorLocationEntity> vLoc = !d.getSellerId().isBlank()
                    ? vendorLocationRepo.findByVendorIdAndVendorType(d.getSellerId(), "seller")
                            .or(() -> vendorLocationRepo.findByVendorIdAndVendorType(d.getSellerId(), "service_provider"))
                    : Optional.empty();
            if (vLoc.isPresent() && vLoc.get().isHasCoords()) {
                d.setPickupLat(vLoc.get().getLat());
                d.setPickupLng(vLoc.get().getLng());
            } else {
                String pCity = !d.getPickupCity().isBlank() ? d.getPickupCity() : d.getShippingCity();
                Map<String, Object> pLoc = geoDispatchService.locate(pCity, "", d.getStoreName());
                d.setPickupLat(num(pLoc.get("lat"), 12.9716));
                d.setPickupLng(num(pLoc.get("lng"), 77.5946));
            }
        }
        if (Math.abs(d.getDropLat()) < 0.001 || Math.abs(d.getDropLng()) < 0.001) {
            Map<String, Object> dLoc = geoDispatchService.locate(
                    d.getShippingCity(),
                    d.getShippingPostalCode(),
                    "",
                    d.getShippingAddress()
            );
            d.setDropLat(num(dLoc.get("lat"), d.getPickupLat() + 0.018));
            d.setDropLng(num(dLoc.get("lng"), d.getPickupLng() + 0.022));
        }
        // Keep visible road separation when city fallback maps pickup and drop to identical centroid
        if (ServiceMarketplaceService.haversineKm(d.getPickupLat(), d.getPickupLng(), d.getDropLat(), d.getDropLng()) < 0.15) {
            d.setDropLat(d.getPickupLat() + 0.0165);
            d.setDropLng(d.getPickupLng() + 0.0215);
        }
        double totalKm = ServiceMarketplaceService.haversineKm(d.getPickupLat(), d.getPickupLng(), d.getDropLat(), d.getDropLng());
        d.setRouteDistanceKm(Math.round(totalKm * 10.0) / 10.0);
        if (d.getCourierTrackingId().isBlank()) {
            d.setDeliveryMode(geoDispatchService.classifyDeliveryMode(
                    d.getPickupCity(),
                    d.getShippingCity(),
                    d.getPickupLat(),
                    d.getPickupLng(),
                    d.getDropLat(),
                    d.getDropLng()
            ));
        } else {
            d.setDeliveryMode("intercity_hub");
        }
        if (forceRiderReset || (Math.abs(d.getRiderLat()) < 0.001 && Math.abs(d.getRiderLng()) < 0.001) || "delivered".equals(d.getStage())) {
            double progress = switch (strOr(d.getStage(), "ready_for_pickup")) {
                case "picked" -> 0.35;
                case "handed_to_hub" -> 0.30;
                case "in_transit_hub" -> 0.55;
                case "taken", "shipped", "out_for_delivery" -> 0.68;
                case "at_dest_hub" -> 0.82;
                case "hub_out_for_delivery" -> 0.92;
                case "delivered" -> 1.0;
                default -> 0.05;
            };
            d.setRiderLat(d.getPickupLat() + (d.getDropLat() - d.getPickupLat()) * progress);
            d.setRiderLng(d.getPickupLng() + (d.getDropLng() - d.getPickupLng()) * progress);
        }
        if (d.getEtaMinutes() <= 0) {
            double km = ServiceMarketplaceService.haversineKm(d.getRiderLat(), d.getRiderLng(), d.getDropLat(), d.getDropLng());
            d.setEtaMinutes("delivered".equals(d.getStage()) ? 0 : Math.max(5, (int) Math.ceil(km * 3.2) + 4));
        }
    }

    private void appendRiderTrailPoint(
            DeliveryDispatchEntity d,
            double lat,
            double lng,
            double accuracyMeters,
            double speedKmh,
            double headingDeg,
            Instant now
    ) {
        List<Map<String, Object>> trail = parseGpsTrail(d.getRiderGpsTrailJson());
        if (!trail.isEmpty()) {
            Map<String, Object> last = trail.get(trail.size() - 1);
            double prevLat = num(last.get("lat"), 0.0);
            double prevLng = num(last.get("lng"), 0.0);
            double movedKm = ServiceMarketplaceService.haversineKm(prevLat, prevLng, lat, lng);
            if (movedKm < 0.008 && trail.size() >= 1) {
                last.put("lat", lat);
                last.put("lng", lng);
                last.put("accuracyMeters", Math.round(accuracyMeters * 10.0) / 10.0);
                last.put("speedKmh", Math.round(speedKmh * 10.0) / 10.0);
                last.put("headingDeg", Math.round(headingDeg * 10.0) / 10.0);
                last.put("recordedAt", now.toString());
                try {
                    d.setRiderGpsTrailJson(objectMapper.writeValueAsString(trail));
                } catch (Exception ignored) {}
                return;
            }
        }
        Map<String, Object> point = new LinkedHashMap<>();
        point.put("lat", lat);
        point.put("lng", lng);
        point.put("accuracyMeters", Math.round(accuracyMeters * 10.0) / 10.0);
        point.put("speedKmh", Math.round(speedKmh * 10.0) / 10.0);
        point.put("headingDeg", Math.round(headingDeg * 10.0) / 10.0);
        point.put("recordedAt", now.toString());
        trail.add(point);
        if (trail.size() > 40) {
            trail = new ArrayList<>(trail.subList(trail.size() - 40, trail.size()));
        }
        try {
            d.setRiderGpsTrailJson(objectMapper.writeValueAsString(trail));
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseGpsTrail(String json) {
        if (json == null || json.isBlank() || "[]".equals(json.trim())) {
            return new ArrayList<>();
        }
        try {
            List<Map<String, Object>> parsed = objectMapper.readValue(json, List.class);
            return parsed != null ? new ArrayList<>(parsed) : new ArrayList<>();
        } catch (Exception e) {
            return new ArrayList<>();
        }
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
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private double num(Object o, double fb) {
        if (o instanceof Number n) return n.doubleValue();
        try { return o == null ? fb : Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
    private int intVal(Object o, int fb) {
        if (o instanceof Number n) return n.intValue();
        try { return o == null ? fb : Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
}
