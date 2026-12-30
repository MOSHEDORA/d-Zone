package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Append-only financial audit trail for payments, webhooks, refunds, payouts, and commission changes.
 */
@Entity
@Table(name = "financial_audit_log", indexes = {
        @Index(name = "idx_fin_audit_ref", columnList = "referenceId"),
        @Index(name = "idx_fin_audit_created", columnList = "createdAt")
})
public class FinancialAuditLogEntity {

    @Id
    @Column(length = 128)
    private String auditId;

    @Column(nullable = false, length = 48)
    private String eventType;

    @Column(nullable = false, length = 128)
    private String actorUid = "";

    @Column(nullable = false, length = 160)
    private String actorEmail = "";

    @Column(nullable = false, length = 128)
    private String referenceId = "";

    @Column(nullable = false)
    private double amountInr = 0.0;

    @Column(nullable = false, length = 8)
    private String currency = "INR";

    @Column(nullable = false, length = 32)
    private String status = "";

    @Column(nullable = false, length = 500)
    private String summary = "";

    @Column(nullable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getAuditId() { return auditId; }
    public void setAuditId(String auditId) { this.auditId = auditId; }
    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }
    public String getActorUid() { return actorUid; }
    public void setActorUid(String actorUid) { this.actorUid = actorUid; }
    public String getActorEmail() { return actorEmail; }
    public void setActorEmail(String actorEmail) { this.actorEmail = actorEmail; }
    public String getReferenceId() { return referenceId; }
    public void setReferenceId(String referenceId) { this.referenceId = referenceId; }
    public double getAmountInr() { return amountInr; }
    public void setAmountInr(double amountInr) { this.amountInr = amountInr; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
