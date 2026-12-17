package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "payouts", indexes = {
        @Index(name = "idx_payouts_seller", columnList = "sellerId")
})
public class PayoutEntity {
    @Id
    @Column(length = 128)
    private String payoutId;

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false)
    private double amount;

    @Column(nullable = false, length = 32)
    private String method;

    @Column(nullable = false, length = 80)
    private String destinationMasked;

    @Column(nullable = false, length = 32)
    private String referenceNo;

    @Column(nullable = false, length = 24)
    private String status = "requested";

    @Column(nullable = false, length = 160)
    private String note = "";

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getPayoutId() { return payoutId; }
    public void setPayoutId(String payoutId) { this.payoutId = payoutId; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public double getAmount() { return amount; }
    public void setAmount(double amount) { this.amount = amount; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public String getDestinationMasked() { return destinationMasked; }
    public void setDestinationMasked(String destinationMasked) { this.destinationMasked = destinationMasked; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
