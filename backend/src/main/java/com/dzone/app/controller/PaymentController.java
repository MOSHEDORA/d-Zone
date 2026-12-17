package com.dzone.app.controller;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.PaymentLedgerEntity;
import com.dzone.app.repository.PaymentLedgerRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final AppProperties properties;
    private final PaymentLedgerRepository paymentRepo;
    private final AuthHelper authHelper;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public PaymentController(AppProperties properties, PaymentLedgerRepository paymentRepo, AuthHelper authHelper) {
        this.properties = properties;
        this.paymentRepo = paymentRepo;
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
    public Map<String, Object> createOrder(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String keyId = properties.getPayments().getRazorpayKeyId();
        String secret = properties.getPayments().getRazorpayKeySecret();
        if (keyId == null || keyId.isBlank() || secret == null || secret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Real-time UPI & Card gateway is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
        }

        double amountInr = body.get("amountInr") instanceof Number n ? n.doubleValue() : 0;
        if (amountInr < 1 || amountInr > 500000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment amount.");
        }
        String method = String.valueOf(body.getOrDefault("method", "UPI")).toUpperCase();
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
            ledger.setBuyerName(String.valueOf(body.getOrDefault("customerName", p.displayName())));
            ledger.setBuyerPhone(String.valueOf(body.getOrDefault("customerPhone", "")));
            ledger.setPurpose(String.valueOf(body.getOrDefault("purpose", "product_order")));
            ledger.setRequestedMethod(method);
            ledger.setAmountPaise(amountPaise);
            ledger.setAmountInr(amountInr);
            ledger.setStatus("created");
            paymentRepo.save(ledger);

            return Map.of(
                    "keyId", keyId,
                    "razorpayOrderId", rzpOrderId,
                    "amountPaise", amountPaise,
                    "currency", "INR"
            );
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unable to create Razorpay order.");
        }
    }

    @PostMapping("/verify")
    public Map<String, Object> verify(@RequestBody Map<String, String> body) {
        authHelper.requirePrincipal();
        String orderId = body.getOrDefault("razorpayOrderId", "");
        String paymentId = body.getOrDefault("razorpayPaymentId", "");
        String sig = body.getOrDefault("razorpaySignature", "");
        String secret = properties.getPayments().getRazorpayKeySecret();

        PaymentLedgerEntity ledger = paymentRepo.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment order not found."));

        String expected = hmacSha256(orderId + "|" + paymentId, secret);
        if (!expected.equalsIgnoreCase(sig)) {
            ledger.setStatus("failed");
            paymentRepo.save(ledger);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment signature verification failed.");
        }

        ledger.setPaymentId(paymentId);
        ledger.setActualMethod(ledger.getRequestedMethod());
        ledger.setInstrumentSummary("Razorpay " + ledger.getRequestedMethod());
        ledger.setStatus("paid");
        ledger.setVerifiedAt(Instant.now());
        paymentRepo.save(ledger);

        return Map.of(
                "verified", true,
                "gateway", "razorpay",
                "gatewayOrderId", orderId,
                "paymentId", paymentId,
                "method", ledger.getRequestedMethod(),
                "instrumentSummary", ledger.getInstrumentSummary(),
                "amountInr", ledger.getAmountInr(),
                "paidAt", ledger.getVerifiedAt().toString(),
                "status", "paid"
        );
    }

    @PostMapping("/attach-orders")
    @SuppressWarnings("unchecked")
    public Map<String, Object> attachOrders(@RequestBody Map<String, Object> body) {
        authHelper.requirePrincipal();
        String paymentId = String.valueOf(body.getOrDefault("paymentId", ""));
        List<String> refs = body.get("references") instanceof List<?> l
                ? l.stream().map(String::valueOf).toList() : List.of();
        for (PaymentLedgerEntity rec : paymentRepo.findAll()) {
            if (paymentId.equals(rec.getPaymentId())) {
                rec.setOrderReferences(new ArrayList<>(refs));
                paymentRepo.save(rec);
            }
        }
        return Map.of("ok", true);
    }

    @GetMapping("/my")
    public Map<String, Object> myPayments() {
        return Map.of("payments", paymentRepo.findByBuyerUidOrderByCreatedAtDesc(authHelper.requirePrincipal().uid()));
    }

    @PostMapping("/webhook")
    public Map<String, Object> webhook() {
        return Map.of("ok", true);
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
}
