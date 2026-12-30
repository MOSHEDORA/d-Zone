package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Configurable platform commission percentage rules.
 * scopeType: "seller" (highest priority), "category", or "default".
 * commissionRate: decimal between 0.0 and 0.50 (e.g., 0.08 = 8%).
 */
@Entity
@Table(name = "commission_rules", indexes = {
        @Index(name = "idx_comm_scope", columnList = "scopeType,scopeValue")
})
public class CommissionRuleEntity {

    @Id
    @Column(length = 128)
    private String ruleId;

    @Column(nullable = false, length = 24)
    private String scopeType;

    @Column(nullable = false, length = 128)
    private String scopeValue;

    @Column(nullable = false)
    private double commissionRate;

    @Column(nullable = false)
    private boolean active = true;

    @Column(nullable = false, length = 240)
    private String notes = "";

    @Column(nullable = false, length = 160)
    private String updatedByEmail = "";

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getRuleId() { return ruleId; }
    public void setRuleId(String ruleId) { this.ruleId = ruleId; }
    public String getScopeType() { return scopeType; }
    public void setScopeType(String scopeType) { this.scopeType = scopeType; }
    public String getScopeValue() { return scopeValue; }
    public void setScopeValue(String scopeValue) { this.scopeValue = scopeValue; }
    public double getCommissionRate() { return commissionRate; }
    public void setCommissionRate(double commissionRate) { this.commissionRate = commissionRate; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getUpdatedByEmail() { return updatedByEmail; }
    public void setUpdatedByEmail(String updatedByEmail) { this.updatedByEmail = updatedByEmail; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
