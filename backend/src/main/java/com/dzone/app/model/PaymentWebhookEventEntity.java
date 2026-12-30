package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Stores incoming payment gateway webhook event IDs for idempotent processing and auditability.
 */
@Entity
@Table(name = "payment_webhook_events")
public class PaymentWebhookEventEntity {

    @Id
    @Column(length = 128)
    private String eventId;

    @Column(nullable = false, length = 32)
    private String gateway = "razorpay";

    @Column(nullable = false, length = 80)
    private String eventType;

    @Column(nullable = false, length = 128)
    private String gatewayOrderId = "";

    @Column(nullable = false, length = 128)
    private String paymentId = "";

    @Column(nullable = false)
    private boolean signatureValid = false;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String payloadJson = "{}";

    @Column(nullable = false, length = 32)
    private String processingStatus = "processed";

    @Column(nullable = false)
    private Instant receivedAt;

    @PrePersist
    protected void onCreate() {
        if (receivedAt == null) receivedAt = Instant.now();
    }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getGateway() { return gateway; }
    public void setGateway(String gateway) { this.gateway = gateway; }
    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }
    public String getGatewayOrderId() { return gatewayOrderId; }
    public void setGatewayOrderId(String gatewayOrderId) { this.gatewayOrderId = gatewayOrderId; }
    public String getPaymentId() { return paymentId; }
    public void setPaymentId(String paymentId) { this.paymentId = paymentId; }
    public boolean isSignatureValid() { return signatureValid; }
    public void setSignatureValid(boolean signatureValid) { this.signatureValid = signatureValid; }
    public String getPayloadJson() { return payloadJson; }
    public void setPayloadJson(String payloadJson) { this.payloadJson = payloadJson; }
    public String getProcessingStatus() { return processingStatus; }
    public void setProcessingStatus(String processingStatus) { this.processingStatus = processingStatus; }
    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
}
