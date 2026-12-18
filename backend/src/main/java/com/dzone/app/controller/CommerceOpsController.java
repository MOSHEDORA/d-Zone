package com.dzone.app.controller;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.RealtimeEventService;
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
    private final RealtimeEventService sse;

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
            RealtimeEventService sse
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
        String sellerId = clamp(strOr(body.get("sellerId"), p.uid()), 128);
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
    @Transactional
    public Map<String, Object> updateDispatchStage(@PathVariable String dispatchId, @RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        DeliveryDispatchEntity d = dispatchRepo.findById(dispatchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery dispatch not found."));
        AuthHelper.CallerAccess access = authHelper.resolveAccess(p);
        boolean isStaff = access.isAdmin() || access.isEmployee();
        boolean isOwningSeller = !d.getSellerId().isBlank() && d.getSellerId().equals(p.uid());
        if (!isStaff && !isOwningSeller) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only assigned staff or the store seller can update delivery dispatches.");
        }

        String stage = strOr(body.get("stage"), "picked").toLowerCase();
        if (!Set.of("ready_for_pickup", "picked", "taken", "delivered").contains(stage)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid dispatch stage: " + stage);
        }

        Instant now = Instant.now();
        d.setStage(stage);
        String actorName = p.displayName().isBlank() ? p.email() : p.displayName();
        d.setDeliveryBoyEmail(clamp(p.email(), 160));
        d.setDeliveryBoyName(clamp(actorName, 80));
        if ("picked".equals(stage) || "taken".equals(stage) || "delivered".equals(stage)) {
            if (d.getPickedAt() == null) d.setPickedAt(now);
        }
        if ("taken".equals(stage) || "delivered".equals(stage)) {
            if (d.getTakenAt() == null) d.setTakenAt(now);
        }
        if ("delivered".equals(stage) && d.getDeliveredAt() == null) {
            d.setDeliveredAt(now);
        }
        if (body.containsKey("deliveryNote") && body.get("deliveryNote") != null) {
            d.setDeliveryNote(clamp(body.get("deliveryNote").trim(), 300));
        }
        if (body.containsKey("trackingCode") && body.get("trackingCode") != null && !body.get("trackingCode").isBlank()) {
            d.setTrackingCode(clamp(body.get("trackingCode").trim(), 48));
        }

        String src = strOr(d.getSourceType(), "marketplace");
        if ("marketplace".equals(src)) {
            orderRepo.findById(d.getOrderId()).ifPresent(ord -> {
                if ("taken".equals(stage) && !"delivered".equals(ord.getStatus()) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("shipped");
                    if (!d.getTrackingCode().isBlank()) ord.setTrackingCode(clamp(d.getTrackingCode(), 40));
                    orderRepo.save(ord);
                } else if ("delivered".equals(stage) && !"cancelled".equals(ord.getStatus())) {
                    ord.setStatus("delivered");
                    if (!d.getTrackingCode().isBlank()) ord.setTrackingCode(clamp(d.getTrackingCode(), 40));
                    orderRepo.save(ord);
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
                }
            });
        } else if (("return_pickup".equals(src) || "replacement".equals(src)) && !d.getReturnRequestId().isBlank()) {
            returnRepo.findById(d.getReturnRequestId()).ifPresent(ret -> {
                String prevStatus = ret.getStatus();
                if ("return_pickup".equals(src)) {
                    if (("picked".equals(stage) || "taken".equals(stage))
                            && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("picked_up");
                        returnRepo.save(ret);
                    } else if ("delivered".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("completed");
                        ret.setUpdatedAt(now);
                        if (ret.getResolutionNote().isBlank()) {
                            ret.setResolutionNote(clamp("Return pickup completed by " + actorName + " & settled.", 400));
                        }
                        returnRepo.save(ret);
                        applyRefundCompletionEffects(ret);
                    }
                } else {
                    // replacement dispatch
                    if (("picked".equals(stage) || "taken".equals(stage))
                            && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("delivered".equals(stage) ? "completed" : "replacement_out_for_delivery");
                        returnRepo.save(ret);
                    }
                    if ("delivered".equals(stage) && !"completed".equals(prevStatus) && !"rejected".equals(prevStatus)) {
                        ret.setStatus("completed");
                        ret.setUpdatedAt(now);
                        if (ret.getResolutionNote().isBlank()) {
                            ret.setResolutionNote(clamp("Replacement delivered to customer by " + actorName + ".", 400));
                        }
                        returnRepo.save(ret);
                    }
                }
                sse.publish("returns", null);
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
        if (!Set.of("requested", "pickup_scheduled", "picked_up", "replacement_packed", "replacement_out_for_delivery", "completed", "rejected").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported return status: " + status);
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
                            .filter(d -> dispatchSource.equals(d.getSourceType()) && !"delivered".equals(d.getStage()));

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
                            ? clamp("Refund completed to " + r.getRefundMethod() + ".", 400)
                            : clamp("Replacement fulfilled and completed.", 400));
                }
                applyRefundCompletionEffects(r);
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

        // Restock inventory once for marketplace returns
        if ("marketplace".equals(ret.getOrderSource()) && !ret.getProductId().isBlank()) {
            productRepo.findById(ret.getProductId()).ifPresent(prod -> {
                int addQty = Math.max(1, ret.getQuantity());
                Map<String, Integer> sizeStock = new LinkedHashMap<>(prod.getSizeStock());
                String key = ret.getSize();
                if (!key.isBlank() && sizeStock.containsKey(key)) {
                    sizeStock.put(key, sizeStock.getOrDefault(key, 0) + addQty);
                    prod.setSizeStock(sizeStock);
                }
                int newStock = Math.max(0, prod.getStock()) + addQty;
                prod.setStock(newStock);
                if (newStock > 0 && "out_of_stock".equals(prod.getStatus())) {
                    prod.setStatus("active");
                }
                productRepo.save(prod);
                sse.publish("products", null);
            });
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
