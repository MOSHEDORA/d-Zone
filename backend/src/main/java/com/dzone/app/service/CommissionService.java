package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.CommissionRuleEntity;
import com.dzone.app.model.FinancialAuditLogEntity;
import com.dzone.app.repository.CommissionRuleRepository;
import com.dzone.app.repository.FinancialAuditLogRepository;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

/**
 * Resolves configurable commission percentages (seller override -> category rule -> default rule -> PLATFORM_FEE_RATE)
 * and records an append-only financial audit trail.
 */
@Service
public class CommissionService {

    private final CommissionRuleRepository ruleRepo;
    private final FinancialAuditLogRepository auditRepo;
    private final AppProperties properties;

    public CommissionService(
            CommissionRuleRepository ruleRepo,
            FinancialAuditLogRepository auditRepo,
            AppProperties properties
    ) {
        this.ruleRepo = ruleRepo;
        this.auditRepo = auditRepo;
        this.properties = properties;
    }

    public double resolveCommissionRate(String sellerId, String category) {
        if (sellerId != null && !sellerId.isBlank()) {
            Optional<CommissionRuleEntity> sellerRule = ruleRepo
                    .findFirstByScopeTypeIgnoreCaseAndScopeValueIgnoreCaseAndActiveTrue("seller", sellerId.trim());
            if (sellerRule.isPresent()) return clampRate(sellerRule.get().getCommissionRate());
        }
        if (category != null && !category.isBlank()) {
            Optional<CommissionRuleEntity> catRule = ruleRepo
                    .findFirstByScopeTypeIgnoreCaseAndScopeValueIgnoreCaseAndActiveTrue("category", category.trim());
            if (catRule.isPresent()) return clampRate(catRule.get().getCommissionRate());
        }
        Optional<CommissionRuleEntity> defaultRule = ruleRepo
                .findFirstByScopeTypeIgnoreCaseAndScopeValueIgnoreCaseAndActiveTrue("default", "global");
        if (defaultRule.isPresent()) return clampRate(defaultRule.get().getCommissionRate());

        return clampRate(properties.getCommerce().getPlatformFeeRate());
    }

    public List<CommissionRuleEntity> listRules() {
        return ruleRepo.findAllByOrderByScopeTypeAscScopeValueAsc();
    }

    @Transactional
    public CommissionRuleEntity upsertRule(AuthUserPrincipal admin, Map<String, Object> body) {
        String scopeType = str(body.get("scopeType")).toLowerCase(Locale.ROOT);
        if (!Set.of("default", "category", "seller").contains(scopeType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "scopeType must be default, category, or seller.");
        }
        String scopeValue = "default".equals(scopeType) ? "global" : str(body.get("scopeValue"));
        if (scopeValue.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "scopeValue is required for category or seller rules.");
        }
        double rate = num(body.get("commissionRate"), -1);
        if (rate < 0.0 || rate > 0.50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "commissionRate must be between 0.0 and 0.50 (0% to 50%).");
        }
        boolean active = !Boolean.FALSE.equals(body.get("active"));
        String notes = clamp(str(body.get("notes")), 240);

        String ruleId = (scopeType + ":" + scopeValue.toLowerCase(Locale.ROOT))
                .replaceAll("[^a-zA-Z0-9:_\\-]", "_");
        final String finalRuleId = ruleId.length() > 120 ? ruleId.substring(0, 120) : ruleId;

        CommissionRuleEntity rule = ruleRepo.findById(finalRuleId).orElseGet(() -> {
            CommissionRuleEntity e = new CommissionRuleEntity();
            e.setRuleId(finalRuleId);
            return e;
        });
        rule.setScopeType(scopeType);
        rule.setScopeValue(scopeValue);
        rule.setCommissionRate(Math.round(rate * 10000.0) / 10000.0);
        rule.setActive(active);
        rule.setNotes(notes);
        rule.setUpdatedByEmail(admin != null ? admin.email() : "admin");
        CommissionRuleEntity saved = ruleRepo.save(rule);

        logAudit(
                "commission_rule_updated",
                admin != null ? admin.uid() : "",
                admin != null ? admin.email() : "admin",
                saved.getRuleId(),
                0.0,
                saved.isActive() ? "active" : "inactive",
                "Commission " + scopeType + "=" + scopeValue + " set to " + (saved.getCommissionRate() * 100.0) + "%"
        );
        return saved;
    }

    @Transactional
    public void deleteRule(AuthUserPrincipal admin, String ruleId) {
        ruleRepo.findById(ruleId).ifPresent(rule -> {
            ruleRepo.delete(rule);
            logAudit(
                    "commission_rule_deleted",
                    admin != null ? admin.uid() : "",
                    admin != null ? admin.email() : "admin",
                    ruleId,
                    0.0,
                    "deleted",
                    "Removed commission rule " + rule.getScopeType() + "=" + rule.getScopeValue()
            );
        });
    }

    public FinancialAuditLogEntity logAudit(
            String eventType,
            String actorUid,
            String actorEmail,
            String referenceId,
            double amountInr,
            String status,
            String summary
    ) {
        FinancialAuditLogEntity entry = new FinancialAuditLogEntity();
        entry.setAuditId("fa_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        entry.setEventType(clamp(eventType == null ? "event" : eventType, 48));
        entry.setActorUid(clamp(actorUid == null ? "" : actorUid, 128));
        entry.setActorEmail(clamp(actorEmail == null ? "" : actorEmail, 160));
        entry.setReferenceId(clamp(referenceId == null ? "" : referenceId, 128));
        entry.setAmountInr(Math.round(amountInr * 100.0) / 100.0);
        entry.setCurrency("INR");
        entry.setStatus(clamp(status == null ? "" : status, 32));
        entry.setSummary(clamp(summary == null ? "" : summary, 500));
        return auditRepo.save(entry);
    }

    public List<FinancialAuditLogEntity> listRecentAudit() {
        return auditRepo.findTop200ByOrderByCreatedAtDesc();
    }

    private double clampRate(double r) {
        if (!Double.isFinite(r) || r < 0.0) return 0.0;
        return Math.min(0.50, r);
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String clamp(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
    private double num(Object o, double fb) {
        if (o instanceof Number n) return n.doubleValue();
        try { return o == null ? fb : Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
}
