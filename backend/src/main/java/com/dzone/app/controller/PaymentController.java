package com.dzone.app.controller;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.PaymentLedgerEntity;
import com.dzone.app.model.PaymentWebhookEventEntity;
import com.dzone.app.repository.PaymentLedgerRepository;
import com.dzone.app.repository.PaymentWebhookEventRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CommissionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);

    private final AppProperties properties;
    private final PaymentLedgerRepository paymentRepo;
    private final PaymentWebhookEventRepository webhookEventRepo;
    private final CommissionService commissionService;
    private final AuthHelper authHelper;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public PaymentController(
            AppProperties properties,
            PaymentLedgerRepository paymentRepo,
            PaymentWebhookEventRepository webhookEventRepo,
            CommissionService commissionService,
            AuthHelper authHelper
    ) {
        this.properties = properties;
        this.paymentRepo = paymentRepo;
        this.webhookEventRepo = webhookEventRepo;
        this.commissionService = commissionService;
        this.authHelper = authHelper;
    }

    @GetMapping("/config")
    public Map<String, Object> getConfig() {
        String keyId = properties.getPayments().getRazorpayKeyId();
        String secret = properties.getPayments().getRazorpayKeySecret();
        boolean configured = keyId != null && !keyId.isBlank() && secret != null && !secret.isBlank();
        String mode = !configured ? "unconfigured" : keyId.startsWith("rzp_live_") ? "live" : "test";
        return Map.of(
                "gateway", "razorpay",
                "configured", configured,
                "mode", mode,
                "keyId", configured ? keyId : "",
                "currency", "INR",
                "supportedMethods", List.of("UPI", "CARD", "COD")
        );
    }

    @PostMapping("/create-order")
    public Map<String, Object> createOrder(
            @RequestHeader(value = "Idempotency-Key", required = false) String headerIdempKey,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String keyId = properties.getPayments().getRazorpayKeyId();
        String secret = properties.getPayments().getRazorpayKeySecret();
        if (keyId == null || keyId.isBlank() || secret == null || secret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Real-time UPI & Card gateway is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
        }

        double amountInr = body.get("amountInr") instanceof Number n ? n.doubleValue() : 0;
        if (!Double.isFinite(amountInr) || amountInr < 1 || amountInr > 500000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment amount.");
        }

        String idempKey = (headerIdempKey != null && !headerIdempKey.isBlank())
                ? clamp(headerIdempKey.trim(), 120)
                : clamp(String.valueOf(body.getOrDefault("idempotencyKey", "")).trim(), 120);
        if (!idempKey.isBlank()) {
            Optional<PaymentLedgerEntity> existing = paymentRepo.findFirstByIdempotencyKeyAndBuyerUid(idempKey, p.uid());
            if (existing.isPresent()) {
                PaymentLedgerEntity e = existing.get();
                return Map.of(
                        "keyId", keyId,
                        "razorpayOrderId", e.getGatewayOrderId(),
                        "amountPaise", e.getAmountPaise(),
                        "currency", e.getCurrency(),
                        "reused", true
                );
            }
        }

        String method = String.valueOf(body.getOrDefault("method", "UPI")).toUpperCase(Locale.ROOT);
        long amountPaise = Math.round(amountInr * 100);
        String receipt = "rcpt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);

        try {
            String auth = Base64.getEncoder().encodeToString((keyId + ":" + secret).getBytes(StandardCharsets.UTF_8));
            String reqJson = mapper.writeValueAsString(Map.of(
                    "amount", amountPaise,
                    "currency", "INR",
                    "receipt", receipt
            ));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.razorpay.com/v1/orders"))
                    .header("Authorization", "Basic " + auth)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(reqJson))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                log.warn("Razorpay order creation returned HTTP {}: {}", resp.statusCode(), resp.body());
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Razorpay order creation failed.");
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> rzp = mapper.readValue(resp.body(), Map.class);
            String rzpOrderId = String.valueOf(rzp.get("id"));

            PaymentLedgerEntity ledger = new PaymentLedgerEntity();
            ledger.setGatewayOrderId(rzpOrderId);
            ledger.setReceipt(receipt);
            ledger.setBuyerUid(p.uid());
            ledger.setBuyerEmail(p.email());
            ledger.setBuyerName(clamp(String.valueOf(body.getOrDefault("customerName", p.displayName())), 80));
            ledger.setBuyerPhone(clamp(String.valueOf(body.getOrDefault("customerPhone", "")), 24));
            ledger.setPurpose(clamp(String.valueOf(body.getOrDefault("purpose", "product_order")), 32));
            ledger.setRequestedMethod(clamp(method, 16));
            ledger.setAmountPaise(amountPaise);
            ledger.setAmountInr(amountInr);
            ledger.setIdempotencyKey(idempKey);
            ledger.setStatus("created");
            paymentRepo.save(ledger);

            commissionService.logAudit(
                    "payment_order_created",
                    p.uid(),
                    p.email(),
                    rzpOrderId,
                    amountInr,
                    "created",
                    "Razorpay order created (" + method + ") receipt=" + receipt
            );

            return Map.of(
                    "keyId", keyId,
                    "razorpayOrderId", rzpOrderId,
                    "amountPaise", amountPaise,
                    "currency", "INR"
            );
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.error("Failed to create Razorpay order", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unable to create Razorpay order.");
        }
    }

    @PostMapping("/verify")
    @Transactional
    public Map<String, Object> verify(@RequestBody Map<String, String> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String orderId = body.getOrDefault("razorpayOrderId", "").trim();
        String paymentId = body.getOrDefault("razorpayPaymentId", "").trim();
        String sig = body.getOrDefault("razorpaySignature", "").trim();
        String secret = properties.getPayments().getRazorpayKeySecret();

        if (secret == null || secret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Payment verification is not configured on the server.");
        }
        if (orderId.isBlank() || paymentId.isBlank() || sig.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order ID, payment ID, and signature are required.");
        }

        PaymentLedgerEntity ledger = paymentRepo.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment order not found."));

        // Prevent IDOR: only the owning buyer (or admin) can verify this payment order
        if (!ledger.getBuyerUid().equals(p.uid()) && !authHelper.resolveAccess(p).isAdmin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not authorized to verify this payment order.");
        }

        // Idempotent success if already verified with the exact same paymentId
        if ("paid".equalsIgnoreCase(ledger.getStatus()) && paymentId.equals(ledger.getPaymentId())) {
            return buildVerifyResponse(ledger, true);
        }

        String expected = hmacSha256(orderId + "|" + paymentId, secret);
        if (!constantTimeEqualsHex(expected, sig)) {
            ledger.setStatus("failed");
            paymentRepo.save(ledger);
            commissionService.logAudit(
                    "payment_verify_failed",
                    p.uid(),
                    p.email(),
                    orderId,
                    ledger.getAmountInr(),
                    "failed",
                    "Signature mismatch for paymentId=" + paymentId
            );
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment signature verification failed.");
        }

        ledger.setPaymentId(paymentId);
        ledger.setActualMethod(ledger.getRequestedMethod());
        ledger.setInstrumentSummary("Razorpay " + ledger.getRequestedMethod());
        ledger.setStatus("paid");
        ledger.setGatewaySignatureVerified(true);
        ledger.setVerifiedAt(Instant.now());
        paymentRepo.save(ledger);

        commissionService.logAudit(
                "payment_verified",
                p.uid(),
                p.email(),
                orderId,
                ledger.getAmountInr(),
                "paid",
                "Verified Razorpay signature for paymentId=" + paymentId
        );

        return buildVerifyResponse(ledger, false);
    }

    @PostMapping("/attach-orders")
    @Transactional
    public Map<String, Object> attachOrders(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String paymentId = String.valueOf(body.getOrDefault("paymentId", "")).trim();
        if (paymentId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "paymentId is required.");
        }
        List<String> refs = body.get("references") instanceof List<?> l
                ? l.stream().map(String::valueOf).map(String::trim).filter(s -> !s.isBlank()).limit(50).toList()
                : List.of();

        PaymentLedgerEntity rec = paymentRepo.findFirstByPaymentId(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment record not found."));

        // Prevent IDOR: only owning buyer or admin can link order references
        if (!rec.getBuyerUid().equals(p.uid()) && !authHelper.resolveAccess(p).isAdmin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to modify this payment record.");
        }

        rec.setOrderReferences(new ArrayList<>(refs));
        paymentRepo.save(rec);
        return Map.of("ok", true);
    }

    @GetMapping("/my")
    public Map<String, Object> myPayments() {
        return Map.of("payments", paymentRepo.findByBuyerUidOrderByCreatedAtDesc(authHelper.requirePrincipal().uid()));
    }

    /**
     * Real Razorpay webhook handler: verifies X-Razorpay-Signature against the raw request body
     * using HMAC-SHA256 (constant-time) and processes events idempotently.
     */
    @PostMapping("/webhook")
    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> webhook(
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventIdHeader,
            @RequestBody String rawBody
    ) {
        String webhookSecret = properties.getPayments().getRazorpayWebhookSecret();
        if (webhookSecret == null || webhookSecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "RAZORPAY_WEBHOOK_SECRET is not configured.");
        }
        if (signature == null || signature.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing X-Razorpay-Signature header.");
        }
        String expected = hmacSha256(rawBody == null ? "" : rawBody, webhookSecret);
        if (!constantTimeEqualsHex(expected, signature.trim())) {
            log.warn("Rejected Razorpay webhook with invalid signature");
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Razorpay webhook signature.");
        }

        try {
            Map<String, Object> payload = mapper.readValue(rawBody, Map.class);
            String eventType = String.valueOf(payload.getOrDefault("event", "unknown"));
            String eventId = (eventIdHeader != null && !eventIdHeader.isBlank())
                    ? clamp(eventIdHeader.trim(), 120)
                    : "rzp_" + hmacSha256(rawBody, "idemp").substring(0, 24);

            if (webhookEventRepo.existsById(eventId)) {
                return Map.of("ok", true, "duplicate", true, "eventId", eventId);
            }

            String gatewayOrderId = "";
            String paymentId = "";
            if (payload.get("payload") instanceof Map<?, ?> pl) {
                if (pl.get("payment") instanceof Map<?, ?> payWrap && payWrap.get("entity") instanceof Map<?, ?> peRaw) {
                    Map<String, Object> pe = (Map<String, Object>) peRaw;
                    gatewayOrderId = String.valueOf(pe.getOrDefault("order_id", "")).trim();
                    paymentId = String.valueOf(pe.getOrDefault("id", "")).trim();
                } else if (pl.get("refund") instanceof Map<?, ?> refWrap && refWrap.get("entity") instanceof Map<?, ?> reRaw) {
                    Map<String, Object> re = (Map<String, Object>) reRaw;
                    paymentId = String.valueOf(re.getOrDefault("payment_id", "")).trim();
                }
            }

            PaymentWebhookEventEntity evt = new PaymentWebhookEventEntity();
            evt.setEventId(eventId);
            evt.setGateway("razorpay");
            evt.setEventType(clamp(eventType, 80));
            evt.setGatewayOrderId(clamp(gatewayOrderId, 128));
            evt.setPaymentId(clamp(paymentId, 128));
            evt.setSignatureValid(true);
            evt.setPayloadJson(rawBody.length() > 8000 ? rawBody.substring(0, 8000) : rawBody);
            evt.setProcessingStatus("processed");
            webhookEventRepo.save(evt);

            if (!gatewayOrderId.isBlank()) {
                final String finalPaymentId = paymentId;
                final String finalOrderId = gatewayOrderId;
                paymentRepo.findById(gatewayOrderId).ifPresent(ledger -> {
                    if ("payment.captured".equalsIgnoreCase(eventType) || "order.paid".equalsIgnoreCase(eventType)) {
                        if (!"paid".equalsIgnoreCase(ledger.getStatus())) {
                            ledger.setStatus("paid");
                            ledger.setGatewaySignatureVerified(true);
                            if (!finalPaymentId.isBlank()) ledger.setPaymentId(finalPaymentId);
                            ledger.setVerifiedAt(Instant.now());
                            paymentRepo.save(ledger);
                            commissionService.logAudit("webhook_payment_captured", "system", "razorpay-webhook", finalOrderId, ledger.getAmountInr(), "paid", "Webhook confirmed capture for " + finalPaymentId);
                        }
                    } else if ("payment.failed".equalsIgnoreCase(eventType) && !"paid".equalsIgnoreCase(ledger.getStatus())) {
                        ledger.setStatus("failed");
                        paymentRepo.save(ledger);
                        commissionService.logAudit("webhook_payment_failed", "system", "razorpay-webhook", finalOrderId, ledger.getAmountInr(), "failed", "Webhook reported failure for " + finalPaymentId);
                    }
                });
            }
            if ("refund.processed".equalsIgnoreCase(eventType) && !paymentId.isBlank()) {
                paymentRepo.findFirstByPaymentId(paymentId).ifPresent(ledger -> {
                    ledger.setRefundStatus("processed");
                    ledger.setStatus("refunded");
                    ledger.setRefundedAt(Instant.now());
                    paymentRepo.save(ledger);
                    commissionService.logAudit("webhook_refund_processed", "system", "razorpay-webhook", ledger.getGatewayOrderId(), ledger.getRefundAmountInr(), "refunded", "Webhook confirmed refund for " + ledger.getPaymentId());
                });
            }

            return Map.of("ok", true, "eventId", eventId, "eventType", eventType);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.error("Failed processing Razorpay webhook", e);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Malformed webhook payload.");
        }
    }

    /**
     * Admin refund action for captured payments. Executes Razorpay Refund API when live keys are set;
     * otherwise records a manual/pending refund entry in the audit ledger without fabricating gateway success.
     */
    @PostMapping("/{gatewayOrderId}/refund")
    @Transactional
    public Map<String, Object> initiateRefund(
            @PathVariable String gatewayOrderId,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();

        PaymentLedgerEntity ledger = paymentRepo.findById(gatewayOrderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment order not found."));
        if (!"paid".equalsIgnoreCase(ledger.getStatus()) && !"partially_refunded".equalsIgnoreCase(ledger.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only paid transactions can be refunded.");
        }

        double maxRefundable = Math.max(0.0, ledger.getAmountInr() - ledger.getRefundAmountInr());
        double refundAmount = body.get("amountInr") instanceof Number n ? n.doubleValue() : maxRefundable;
        if (!Double.isFinite(refundAmount) || refundAmount <= 0 || refundAmount > maxRefundable + 0.01) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid refund amount. Maximum refundable: ₹" + maxRefundable);
        }
        String reason = clamp(String.valueOf(body.getOrDefault("reason", "Admin initiated refund")).trim(), 240);

        String keyId = properties.getPayments().getRazorpayKeyId();
        String secret = properties.getPayments().getRazorpayKeySecret();
        String refundId = "manual_ref_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String refundStatus = "pending_manual";

        if (keyId != null && !keyId.isBlank() && secret != null && !secret.isBlank()
                && ledger.getPaymentId() != null && !ledger.getPaymentId().isBlank()) {
            try {
                String auth = Base64.getEncoder().encodeToString((keyId + ":" + secret).getBytes(StandardCharsets.UTF_8));
                long refundPaise = Math.round(refundAmount * 100);
                String reqJson = mapper.writeValueAsString(Map.of(
                        "amount", refundPaise,
                        "notes", Map.of("reason", reason, "admin", admin.email())
                ));
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create("https://api.razorpay.com/v1/payments/" + ledger.getPaymentId() + "/refund"))
                        .header("Authorization", "Basic " + auth)
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(reqJson))
                        .build();
                HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                    log.warn("Razorpay refund failed HTTP {}: {}", resp.statusCode(), resp.body());
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Razorpay refund API failed. Check Razorpay dashboard.");
                }
                @SuppressWarnings("unchecked")
                Map<String, Object> rzpRef = mapper.readValue(resp.body(), Map.class);
                refundId = String.valueOf(rzpRef.getOrDefault("id", refundId));
                refundStatus = String.valueOf(rzpRef.getOrDefault("status", "processed"));
            } catch (ResponseStatusException e) {
                throw e;
            } catch (Exception e) {
                log.error("Razorpay refund request error", e);
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Unable to contact Razorpay refund API.");
            }
        }

        double totalRefunded = Math.round((ledger.getRefundAmountInr() + refundAmount) * 100.0) / 100.0;
        ledger.setRefundId(clamp(refundId, 128));
        ledger.setRefundAmountInr(totalRefunded);
        ledger.setRefundReason(reason);
        ledger.setRefundStatus(clamp(refundStatus, 32));
        ledger.setRefundedAt(Instant.now());
        ledger.setStatus(totalRefunded + 0.01 >= ledger.getAmountInr() ? "refunded" : "partially_refunded");
        paymentRepo.save(ledger);

        commissionService.logAudit(
                "admin_refund",
                admin.uid(),
                admin.email(),
                gatewayOrderId,
                refundAmount,
                ledger.getRefundStatus(),
                "Refund " + refundId + " (" + reason + ")"
        );

        return Map.of("ok", true, "payment", ledger);
    }

    private Map<String, Object> buildVerifyResponse(PaymentLedgerEntity ledger, boolean idempotentReplay) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("verified", true);
        out.put("idempotentReplay", idempotentReplay);
        out.put("gateway", "razorpay");
        out.put("gatewayOrderId", ledger.getGatewayOrderId());
        out.put("paymentId", ledger.getPaymentId());
        out.put("method", ledger.getRequestedMethod());
        out.put("instrumentSummary", ledger.getInstrumentSummary());
        out.put("amountInr", ledger.getAmountInr());
        out.put("paidAt", ledger.getVerifiedAt() != null ? ledger.getVerifiedAt().toString() : Instant.now().toString());
        out.put("status", ledger.getStatus());
        return out;
    }

    private boolean constantTimeEqualsHex(String expectedHex, String actualHex) {
        if (expectedHex == null || actualHex == null || expectedHex.isBlank() || actualHex.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                expectedHex.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8),
                actualHex.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
    }

    private String hmacSha256(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private String clamp(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
}
