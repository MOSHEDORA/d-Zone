package com.dzone.app;

import com.dzone.app.config.AppProperties;
import com.dzone.app.controller.PaymentController;
import com.dzone.app.model.PaymentLedgerEntity;
import com.dzone.app.model.VendorKycEntity;
import com.dzone.app.repository.PaymentLedgerRepository;
import com.dzone.app.repository.PaymentWebhookEventRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.security.JwtService;
import com.dzone.app.service.AuthService;
import com.dzone.app.service.CommissionService;
import com.dzone.app.service.FeatureAvailabilityService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:dzone_prod_test;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "spring.flyway.enabled=false",
        "dzone.python-ml.enabled=false",
        "dzone.keepalive.enabled=false",
        "dzone.auth.allow-quick-signin=false",
        "dzone.auth.allow-dev-reset-code=false",
        "dzone.payments.razorpay-key-id=rzp_test_dummy",
        "dzone.payments.razorpay-key-secret=test_secret_123456",
        "dzone.payments.razorpay-webhook-secret=whsec_test_987654"
})
class ProductionReadinessTests {

    @Autowired private FeatureAvailabilityService featureService;
    @Autowired private AuthService authService;
    @Autowired private CommissionService commissionService;
    @Autowired private PaymentController paymentController;
    @Autowired private PaymentLedgerRepository paymentRepo;
    @Autowired private PaymentWebhookEventRepository webhookRepo;
    @Autowired private AppProperties properties;

    @Test
    void kakinadaDefaultVerticalsAreConfiguredAndEnforced() {
        assertTrue(featureService.isActive("marketplace"));
        assertTrue(featureService.isActive("kirana"));
        assertTrue(featureService.isActive("reuse"));

        assertFalse(featureService.isActive("food"));
        assertFalse(featureService.isActive("pharmacy"));
        assertFalse(featureService.isActive("home_services"));
        assertFalse(featureService.isActive("logistics"));
        assertFalse(featureService.isActive("volunteer"));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> featureService.assertActive("food"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
        assertTrue(ex.getReason() != null && ex.getReason().contains("Kakinada"));

        // Verify alias normalization
        assertThrows(ResponseStatusException.class, () -> featureService.assertActive("medicines"));
        assertThrows(ResponseStatusException.class, () -> featureService.assertActive("services"));
    }

    @Test
    void quickSigninIsBlockedInProductionMode() {
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.googleOrEmailQuickSignIn("jpavisualsmedia@gmail.com", "Attacker"));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void forgotPasswordDoesNotLeakResetCodeWhenEmailUnconfigured() {
        authService.register("buyer_reset_test@example.com", "Secret123!", "Buyer Test", "buyer");
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.requestPasswordReset("buyer_reset_test@example.com"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatusCode());
    }

    @Test
    void jwtServiceRejectsDefaultOrWeakSecretInPostgresProfile() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("postgres");
        AppProperties badProps = new AppProperties();
        badProps.getJwt().setSecret("short");
        assertThrows(IllegalStateException.class, () -> new JwtService(badProps, prodEnv));
    }

    @Test
    void vendorKycJsonSerializationExcludesRawProofNumbers() throws Exception {
        VendorKycEntity kyc = new VendorKycEntity();
        kyc.setKycId("kyc_test");
        kyc.setProofNumber("123456789012");
        kyc.setProofNumberMasked("XXXXXXXX9012");
        kyc.setSecondaryProofNumber("ABCDE1234F");
        kyc.setSecondaryProofNumberMasked("XXXXXX234F");

        String json = new ObjectMapper().writeValueAsString(kyc);
        assertFalse(json.contains("123456789012"), "Raw Aadhaar must not serialize");
        assertFalse(json.contains("ABCDE1234F"), "Raw PAN must not serialize");
        assertTrue(json.contains("XXXXXXXX9012"));
        assertTrue(json.contains("XXXXXX234F"));
    }

    @Test
    void appUserJsonSerializationExcludesPasswordHash() throws Exception {
        com.dzone.app.model.AppUserEntity user = new com.dzone.app.model.AppUserEntity();
        user.setUid("usr_sec_test");
        user.setEmail("sec@example.com");
        user.setDisplayName("Sec User");
        user.setPasswordHash("$2a$10$supersecretbcrypthashvalue");

        String json = new ObjectMapper().writeValueAsString(user);
        assertFalse(json.contains("supersecretbcrypthashvalue"), "BCrypt passwordHash must never serialize");
        assertFalse(json.contains("passwordHash"), "passwordHash field must be hidden");
        assertTrue(json.contains("sec@example.com"));
    }

    @Test
    void commissionRulePrecedenceAndAuditTrailWork() {
        AuthUserPrincipal admin = new AuthUserPrincipal("adm_1", "admin@dzone.test", "Admin", true);
        commissionService.upsertRule(admin, Map.of(
                "scopeType", "default",
                "commissionRate", 0.08
        ));
        commissionService.upsertRule(admin, Map.of(
                "scopeType", "category",
                "scopeValue", "Groceries & Essentials",
                "commissionRate", 0.05
        ));
        commissionService.upsertRule(admin, Map.of(
                "scopeType", "seller",
                "scopeValue", "sel_vip",
                "commissionRate", 0.03
        ));

        assertEquals(0.03, commissionService.resolveCommissionRate("sel_vip", "Groceries & Essentials"), 0.0001);
        assertEquals(0.05, commissionService.resolveCommissionRate("sel_other", "Groceries & Essentials"), 0.0001);
        assertEquals(0.08, commissionService.resolveCommissionRate("sel_other", "Electronics"), 0.0001);
        assertFalse(commissionService.listRecentAudit().isEmpty());
    }

    @Test
    void paymentVerifyEnforcesOwnershipHmacAndIdempotency() {
        PaymentLedgerEntity ledger = new PaymentLedgerEntity();
        ledger.setGatewayOrderId("order_test_001");
        ledger.setReceipt("rcpt_001");
        ledger.setBuyerUid("buyer_owner");
        ledger.setBuyerEmail("owner@example.com");
        ledger.setBuyerName("Owner");
        ledger.setBuyerPhone("9999999999");
        ledger.setPurpose("product_order");
        ledger.setRequestedMethod("UPI");
        ledger.setAmountPaise(50000);
        ledger.setAmountInr(500.0);
        ledger.setStatus("created");
        paymentRepo.save(ledger);

        // 1. Different buyer (IDOR attempt) must be rejected with 403
        setAuth("attacker_uid", "attacker@example.com");
        ResponseStatusException idor = assertThrows(ResponseStatusException.class,
                () -> paymentController.verify(Map.of(
                        "razorpayOrderId", "order_test_001",
                        "razorpayPaymentId", "pay_001",
                        "razorpaySignature", "deadbeef"
                )));
        assertEquals(HttpStatus.FORBIDDEN, idor.getStatusCode());

        // 2. Owner with valid HMAC succeeds
        setAuth("buyer_owner", "owner@example.com");
        String validSig = hmacSha256("order_test_001|pay_001", properties.getPayments().getRazorpayKeySecret());
        Map<String, Object> first = paymentController.verify(Map.of(
                "razorpayOrderId", "order_test_001",
                "razorpayPaymentId", "pay_001",
                "razorpaySignature", validSig
        ));
        assertEquals(Boolean.TRUE, first.get("verified"));
        assertEquals(Boolean.FALSE, first.get("idempotentReplay"));

        // 3. Replaying same verification is idempotent
        Map<String, Object> replay = paymentController.verify(Map.of(
                "razorpayOrderId", "order_test_001",
                "razorpayPaymentId", "pay_001",
                "razorpaySignature", validSig
        ));
        assertEquals(Boolean.TRUE, replay.get("idempotentReplay"));
        SecurityContextHolder.clearContext();
    }

    @Test
    void razorpayWebhookValidatesSignatureAndProcessesIdempotently() {
        String body = "{\"event\":\"payment.captured\",\"payload\":{\"payment\":{\"entity\":{\"id\":\"pay_wh_1\",\"order_id\":\"order_wh_1\"}}}}";

        // Missing/invalid signature rejected
        ResponseStatusException bad = assertThrows(ResponseStatusException.class,
                () -> paymentController.webhook("invalid_sig", "evt_1", body));
        assertEquals(HttpStatus.UNAUTHORIZED, bad.getStatusCode());

        // Valid signature accepted and duplicate suppressed
        String validSig = hmacSha256(body, properties.getPayments().getRazorpayWebhookSecret());
        Map<String, Object> res1 = paymentController.webhook(validSig, "evt_test_001", body);
        assertEquals(Boolean.TRUE, res1.get("ok"));
        assertTrue(webhookRepo.existsById("evt_test_001"));

        Map<String, Object> res2 = paymentController.webhook(validSig, "evt_test_001", body);
        assertEquals(Boolean.TRUE, res2.get("duplicate"));
    }

    private void setAuth(String uid, String email) {
        AuthUserPrincipal p = new AuthUserPrincipal(uid, email, "User", true);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(p, null, List.of())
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
            throw new RuntimeException(e);
        }
    }
}
