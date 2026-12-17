package com.dzone.app.controller;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.RealtimeEventService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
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
    private final RealtimeEventService sse;

    public CommerceOpsController(
            AuthHelper authHelper,
            DeliveryDispatchRepository dispatchRepo,
            OrderCancellationRepository cancellationRepo,
            CustomerReviewRepository reviewRepo,
            ReturnRequestRepository returnRepo,
            SellerStoreRepository sellerRepo,
            OrderRepository orderRepo,
            RealtimeEventService sse
    ) {
        this.authHelper = authHelper;
        this.dispatchRepo = dispatchRepo;
        this.cancellationRepo = cancellationRepo;
        this.reviewRepo = reviewRepo;
        this.returnRepo = returnRepo;
        this.sellerRepo = sellerRepo;
        this.orderRepo = orderRepo;
        this.sse = sse;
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
        d.setDispatchId("dsp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        d.setSourceType(sourceType);
        d.setOrderId(orderId);
        d.setOrderNumber(strOr(body.get("orderNumber"), orderId));
        d.setReturnRequestId(str(body.get("returnRequestId")));
        d.setSellerId(strOr(body.get("sellerId"), p.uid()));
        d.setStoreName(strOr(body.get("storeName"), "D-Zone Partner"));
        d.setPickupCity(str(body.get("pickupCity")));
        d.setBuyerId(str(body.get("buyerId")));
        d.setBuyerName(strOr(body.get("buyerName"), "Customer"));
        d.setBuyerPhone(str(body.get("buyerPhone")));
        d.setShippingAddress(str(body.get("shippingAddress")));
        d.setShippingCity(str(body.get("shippingCity")));
        d.setShippingPostalCode(str(body.get("shippingPostalCode")));
        d.setProductId(str(body.get("productId")));
        d.setProductTitle(strOr(body.get("productTitle"), "Order Item"));
        d.setProductImage(str(body.get("productImage")));
        d.setItemSummary(str(body.get("itemSummary")));
        d.setPaymentMethod(strOr(body.get("paymentMethod"), "UPI"));
        d.setTotalAmount(num(body.get("totalAmount"), 0));
        d.setStage("ready_for_pickup");
        d.setTrackingCode(strOr(body.get("trackingCode"), "TRK-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase()));
        d.setPackedAt(Instant.now());

        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        sse.publish("delivery", null);
        return Map.of("dispatch", saved);
    }

    @GetMapping("/delivery/dispatches")
    public Map<String, Object> listDispatches(@RequestParam(defaultValue = "all") String scope) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        if ("seller".equalsIgnoreCase(scope)) {
            return Map.of("dispatches", dispatchRepo.findBySellerIdOrderByCreatedAtDesc(p.uid()));
        }
        if ("buyer".equalsIgnoreCase(scope)) {
            return Map.of("dispatches", dispatchRepo.findByBuyerIdOrderByCreatedAtDesc(p.uid()));
        }
        authHelper.requireStaff();
        return Map.of("dispatches", dispatchRepo.findAllByOrderByCreatedAtDesc());
    }

    @PatchMapping("/delivery/dispatches/{dispatchId}")
    public Map<String, Object> updateDispatchStage(@PathVariable String dispatchId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        authHelper.requireStaff();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));
        String stage = body.getOrDefault("stage", "picked");
        Instant now = Instant.now();
        d.setStage(stage);
        d.setDeliveryBoyEmail(p.email());
        d.setDeliveryBoyName(p.displayName());
        if ("picked".equals(stage) && d.getPickedAt() == null) d.setPickedAt(now);
        if ("taken".equals(stage) && d.getTakenAt() == null) d.setTakenAt(now);
        if ("delivered".equals(stage) && d.getDeliveredAt() == null) d.setDeliveredAt(now);
        if (body.containsKey("deliveryNote") && body.get("deliveryNote") != null) d.setDeliveryNote(body.get("deliveryNote"));
        if (body.containsKey("trackingCode") && body.get("trackingCode") != null && !body.get("trackingCode").isBlank()) {
            d.setTrackingCode(body.get("trackingCode"));
        }

        if ("marketplace".equals(d.getSourceType())) {
            orderRepo.findById(d.getOrderId()).ifPresent(ord -> {
                if ("taken".equals(stage) && !"delivered".equals(ord.getStatus())) {
                    ord.setStatus("shipped");
                    ord.setTrackingCode(d.getTrackingCode());
                    orderRepo.save(ord);
                } else if ("delivered".equals(stage)) {
                    ord.setStatus("delivered");
                    ord.setTrackingCode(d.getTrackingCode());
                    orderRepo.save(ord);
                }
            });
        }

        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        sse.publish("delivery", null);
        sse.publish("orders", null);
        return Map.of("dispatch", saved);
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
        ReturnRequestEntity r = new ReturnRequestEntity();
        r.setRequestId("ret_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        r.setRequestNumber("RET-" + UUID.randomUUID().toString().replace("-", "").substring(0, 7).toUpperCase());
        r.setType("replacement".equalsIgnoreCase(str(body.get("type"))) ? "replacement" : "refund");
        r.setOrderSource("assisted".equalsIgnoreCase(str(body.get("orderSource"))) ? "assisted" : "marketplace");
        r.setOrderId(str(body.get("orderId")));
        r.setOrderNumber(str(body.get("orderNumber")));
        r.setProductId(str(body.get("productId")));
        r.setProductTitle(strOr(body.get("productTitle"), "Item"));
        r.setProductImage(str(body.get("productImage")));
        r.setSize(str(body.get("size")));
        r.setReplacementSize(str(body.get("replacementSize")));
        r.setQuantity(Math.max(1, intVal(body.get("quantity"), 1)));
        r.setRefundAmount(Math.max(0, num(body.get("refundAmount"), 0)));
        r.setRefundMethod(strOr(body.get("refundMethod"), "Original Payment Method"));
        r.setSellerId(str(body.get("sellerId")));
        r.setStoreName(strOr(body.get("storeName"), "Store"));
        r.setBuyerId(p.uid());
        r.setBuyerName(strOr(body.get("buyerName"), p.displayName()));
        r.setBuyerPhone(str(body.get("buyerPhone")));
        r.setShippingAddress(str(body.get("shippingAddress")));
        r.setShippingCity(str(body.get("shippingCity")));
        r.setShippingPostalCode(str(body.get("shippingPostalCode")));
        r.setReasonCategory(strOr(body.get("reasonCategory"), "Other"));
        r.setReasonDetail(strOr(body.get("reasonDetail"), "Return requested"));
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
    public Map<String, Object> updateReturnStatus(@PathVariable String requestId, @RequestBody Map<String, String> body) {
        authHelper.requirePrincipal();
        ReturnRequestEntity r = returnRepo.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Return request not found."));
        String status = body.getOrDefault("status", r.getStatus());
        r.setStatus(status);
        if (body.containsKey("resolutionNote") && body.get("resolutionNote") != null) {
            r.setResolutionNote(body.get("resolutionNote"));
        }

        DeliveryDispatchEntity createdDispatch = null;
        if ("pickup_scheduled".equals(status) || "replacement_packed".equals(status)) {
            DeliveryDispatchEntity d = new DeliveryDispatchEntity();
            d.setDispatchId("dsp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            d.setSourceType("replacement_packed".equals(status) ? "replacement" : "return_pickup");
            d.setOrderId(r.getOrderId());
            d.setOrderNumber(r.getOrderNumber());
            d.setReturnRequestId(r.getRequestId());
            d.setSellerId(r.getSellerId());
            d.setStoreName(r.getStoreName());
            d.setBuyerId(r.getBuyerId());
            d.setBuyerName(r.getBuyerName());
            d.setBuyerPhone(r.getBuyerPhone());
            d.setShippingAddress(r.getShippingAddress());
            d.setShippingCity(r.getShippingCity());
            d.setShippingPostalCode(r.getShippingPostalCode());
            d.setProductId(r.getProductId());
            d.setProductTitle(r.getProductTitle());
            d.setProductImage(r.getProductImage());
            d.setPaymentMethod("COD");
            d.setTotalAmount(r.getRefundAmount());
            d.setStage("ready_for_pickup");
            d.setTrackingCode("RET-" + UUID.randomUUID().toString().replace("-", "").substring(0, 7).toUpperCase());
            d.setPackedAt(Instant.now());
            createdDispatch = dispatchRepo.save(d);
            r.setDispatchId(createdDispatch.getDispatchId());
        }

        ReturnRequestEntity saved = returnRepo.save(r);
        sse.publish("returns", null);
        sse.publish("delivery", null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("request", saved);
        out.put("dispatch", createdDispatch);
        return out;
    }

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
