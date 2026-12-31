package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Saved user price-drop alert (supports guest browser alerts and signed-in email/WhatsApp alerts).
 */
@Entity
@Table(name = "price_drop_alerts", indexes = {
        @Index(name = "idx_price_alert_prod_status", columnList = "product_id,status"),
        @Index(name = "idx_price_alert_user", columnList = "user_uid,created_at")
})
public class PriceDropAlertEntity {

    @Id
    @Column(name = "alert_id", length = 128)
    private String alertId;

    @Column(name = "user_uid", nullable = false, length = 128)
    private String userUid = "";

    @Column(name = "user_email", nullable = false, length = 160)
    private String userEmail = "";

    @Column(name = "product_id", nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 260)
    private String title = "";

    @Column(name = "image_url", nullable = false, length = 600)
    private String imageUrl = "";

    @Column(name = "current_price", nullable = false)
    private double currentPrice = 0;

    @Column(name = "target_price", nullable = false)
    private double targetPrice;

    @Column(name = "amazon_url", nullable = false, length = 700)
    private String amazonUrl = "";

    @Column(name = "flipkart_url", nullable = false, length = 700)
    private String flipkartUrl = "";

    @Column(nullable = false, length = 24)
    private String channel = "browser";

    @Column(nullable = false, length = 180)
    private String contact = "";

    @Column(nullable = false, length = 24)
    private String status = "active";

    @Column(name = "triggered_price")
    private Double triggeredPrice;

    @Column(name = "triggered_at")
    private Instant triggeredAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getAlertId() { return alertId; }
    public void setAlertId(String alertId) { this.alertId = alertId; }
    public String getUserUid() { return userUid; }
    public void setUserUid(String userUid) { this.userUid = userUid; }
    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public double getCurrentPrice() { return currentPrice; }
    public void setCurrentPrice(double currentPrice) { this.currentPrice = currentPrice; }
    public double getTargetPrice() { return targetPrice; }
    public void setTargetPrice(double targetPrice) { this.targetPrice = targetPrice; }
    public String getAmazonUrl() { return amazonUrl; }
    public void setAmazonUrl(String amazonUrl) { this.amazonUrl = amazonUrl; }
    public String getFlipkartUrl() { return flipkartUrl; }
    public void setFlipkartUrl(String flipkartUrl) { this.flipkartUrl = flipkartUrl; }
    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }
    public String getContact() { return contact; }
    public void setContact(String contact) { this.contact = contact; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Double getTriggeredPrice() { return triggeredPrice; }
    public void setTriggeredPrice(Double triggeredPrice) { this.triggeredPrice = triggeredPrice; }
    public Instant getTriggeredAt() { return triggeredAt; }
    public void setTriggeredAt(Instant triggeredAt) { this.triggeredAt = triggeredAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
