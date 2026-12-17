package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "payment_ledger", indexes = {
        @Index(name = "idx_pl_buyer", columnList = "buyerUid")
})
public class PaymentLedgerEntity {
    @Id
    @Column(length = 128)
    private String gatewayOrderId;

    @Column(length = 128)
    private String paymentId = "";

    @Column(nullable = false, length = 64)
    private String receipt;

    @Column(nullable = false, length = 128)
    private String buyerUid;

    @Column(nullable = false, length = 160)
    private String buyerEmail;

    @Column(nullable = false, length = 80)
    private String buyerName;

    @Column(nullable = false, length = 24)
    private String buyerPhone;

    @Column(nullable = false, length = 32)
    private String purpose;

    @Column(nullable = false, length = 16)
    private String requestedMethod;

    @Column(nullable = false, length = 32)
    private String actualMethod = "";

    @Column(nullable = false, length = 120)
    private String instrumentSummary = "";

    @Column(nullable = false)
    private long amountPaise;

    @Column(nullable = false)
    private double amountInr;

    @Column(nullable = false, length = 8)
    private String currency = "INR";

    @Column(nullable = false, length = 20)
    private String status = "created";

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> orderReferences = new ArrayList<>();

    private Instant verifiedAt;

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

    public String getGatewayOrderId() { return gatewayOrderId; }
    public void setGatewayOrderId(String gatewayOrderId) { this.gatewayOrderId = gatewayOrderId; }
    public String getPaymentId() { return paymentId; }
    public void setPaymentId(String paymentId) { this.paymentId = paymentId; }
    public String getReceipt() { return receipt; }
    public void setReceipt(String receipt) { this.receipt = receipt; }
    public String getBuyerUid() { return buyerUid; }
    public void setBuyerUid(String buyerUid) { this.buyerUid = buyerUid; }
    public String getBuyerEmail() { return buyerEmail; }
    public void setBuyerEmail(String buyerEmail) { this.buyerEmail = buyerEmail; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public String getBuyerPhone() { return buyerPhone; }
    public void setBuyerPhone(String buyerPhone) { this.buyerPhone = buyerPhone; }
    public String getPurpose() { return purpose; }
    public void setPurpose(String purpose) { this.purpose = purpose; }
    public String getRequestedMethod() { return requestedMethod; }
    public void setRequestedMethod(String requestedMethod) { this.requestedMethod = requestedMethod; }
    public String getActualMethod() { return actualMethod; }
    public void setActualMethod(String actualMethod) { this.actualMethod = actualMethod; }
    public String getInstrumentSummary() { return instrumentSummary; }
    public void setInstrumentSummary(String instrumentSummary) { this.instrumentSummary = instrumentSummary; }
    public long getAmountPaise() { return amountPaise; }
    public void setAmountPaise(long amountPaise) { this.amountPaise = amountPaise; }
    public double getAmountInr() { return amountInr; }
    public void setAmountInr(double amountInr) { this.amountInr = amountInr; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public List<String> getOrderReferences() { return orderReferences; }
    public void setOrderReferences(List<String> orderReferences) { this.orderReferences = orderReferences; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(Instant verifiedAt) { this.verifiedAt = verifiedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
