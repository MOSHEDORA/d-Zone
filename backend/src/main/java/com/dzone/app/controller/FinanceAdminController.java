package com.dzone.app.controller;

import com.dzone.app.model.CommissionRuleEntity;
import com.dzone.app.model.OrderEntity;
import com.dzone.app.model.PaymentLedgerEntity;
import com.dzone.app.model.PayoutEntity;
import com.dzone.app.repository.OrderRepository;
import com.dzone.app.repository.PaymentLedgerRepository;
import com.dzone.app.repository.PayoutRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CommissionService;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/finance")
public class FinanceAdminController {

    private final AuthHelper authHelper;
    private final CommissionService commissionService;
    private final PaymentLedgerRepository paymentRepo;
    private final OrderRepository orderRepo;
    private final PayoutRepository payoutRepo;

    public FinanceAdminController(
            AuthHelper authHelper,
            CommissionService commissionService,
            PaymentLedgerRepository paymentRepo,
            OrderRepository orderRepo,
            PayoutRepository payoutRepo
    ) {
        this.authHelper = authHelper;
        this.commissionService = commissionService;
        this.paymentRepo = paymentRepo;
        this.orderRepo = orderRepo;
        this.payoutRepo = payoutRepo;
    }

    @GetMapping("/commissions")
    public Map<String, Object> listCommissions() {
        authHelper.requireAdmin();
        return Map.of(
                "defaultFallbackRate", commissionService.resolveCommissionRate(null, null),
                "rules", commissionService.listRules()
        );
    }

    @PostMapping("/commissions")
    public Map<String, Object> upsertCommission(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        CommissionRuleEntity saved = commissionService.upsertRule(admin, body);
        return Map.of("ok", true, "rule", saved);
    }

    @DeleteMapping("/commissions/{ruleId}")
    public Map<String, Object> deleteCommission(@PathVariable String ruleId) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        commissionService.deleteRule(admin, ruleId);
        return Map.of("ok", true);
    }

    @GetMapping("/audit-log")
    public Map<String, Object> getAuditLog() {
        authHelper.requireAdmin();
        return Map.of("entries", commissionService.listRecentAudit());
    }

    @GetMapping("/reconciliation")
    public Map<String, Object> getReconciliation() {
        authHelper.requireAdmin();
        List<PaymentLedgerEntity> payments = paymentRepo.findAllByOrderByCreatedAtDesc();
        List<OrderEntity> orders = orderRepo.findAll();
        List<PayoutEntity> payouts = payoutRepo.findAll();

        double totalCaptured = payments.stream()
                .filter(p -> "paid".equalsIgnoreCase(p.getStatus()) || "refunded".equalsIgnoreCase(p.getStatus()) || "partially_refunded".equalsIgnoreCase(p.getStatus()))
                .mapToDouble(PaymentLedgerEntity::getAmountInr).sum();
        double totalRefunded = payments.stream()
                .mapToDouble(PaymentLedgerEntity::getRefundAmountInr).sum();
        double totalOrderGmv = orders.stream()
                .filter(o -> !"cancelled".equalsIgnoreCase(o.getStatus()))
                .mapToDouble(OrderEntity::getTotalAmount).sum();
        double totalPlatformFees = orders.stream()
                .filter(o -> !"cancelled".equalsIgnoreCase(o.getStatus()))
                .mapToDouble(OrderEntity::getPlatformFee).sum();
        double totalSellerNet = orders.stream()
                .filter(o -> !"cancelled".equalsIgnoreCase(o.getStatus()))
                .mapToDouble(OrderEntity::getSellerNetAmount).sum();
        double totalSettledPayouts = payouts.stream()
                .filter(p -> "settled".equalsIgnoreCase(p.getStatus()))
                .mapToDouble(PayoutEntity::getAmount).sum();
        double pendingPayouts = payouts.stream()
                .filter(p -> "requested".equalsIgnoreCase(p.getStatus()) || "approved".equalsIgnoreCase(p.getStatus()))
                .mapToDouble(PayoutEntity::getAmount).sum();
        long unlinkedPaid = payments.stream()
                .filter(p -> "paid".equalsIgnoreCase(p.getStatus()) && (p.getOrderReferences() == null || p.getOrderReferences().isEmpty()))
                .count();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("totalCapturedInr", round2(totalCaptured));
        out.put("totalRefundedInr", round2(totalRefunded));
        out.put("netCapturedInr", round2(totalCaptured - totalRefunded));
        out.put("totalOrderGmvInr", round2(totalOrderGmv));
        out.put("totalPlatformFeesInr", round2(totalPlatformFees));
        out.put("totalSellerNetInr", round2(totalSellerNet));
        out.put("totalSettledPayoutsInr", round2(totalSettledPayouts));
        out.put("pendingPayoutsInr", round2(pendingPayouts));
        out.put("unlinkedPaidTransactions", unlinkedPaid);
        out.put("settlementNotice", "Multi-seller payouts require Razorpay Route (or approved marketplace nodal/escrow settlement). Do not collect and redistribute seller funds via a personal bank account.");
        out.put("recentPayments", payments.stream().limit(100).toList());
        return out;
    }

    private double round2(double v) { return Math.round(v * 100.0) / 100.0; }
}
