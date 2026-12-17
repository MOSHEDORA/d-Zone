package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "service_alerts", indexes = {
        @Index(name = "idx_sa_provider", columnList = "providerId"),
        @Index(name = "idx_sa_booking", columnList = "bookingId")
})
public class ServiceAlertEntity {
    @Id
    @Column(length = 128)
    private String alertId;

    @Column(nullable = false, length = 128)
    private String bookingId;

    @Column(nullable = false, length = 24)
    private String bookingNumber;

    @Column(nullable = false, length = 128)
    private String providerId;

    @Column(nullable = false, length = 128)
    private String buyerId;

    @Column(nullable = false, length = 80)
    private String category;

    @Column(nullable = false, length = 120)
    private String serviceTitle;

    @Column(nullable = false, length = 120)
    private String areaLabel;

    @Column(nullable = false)
    private double distanceKm;

    @Column(nullable = false, length = 32)
    private String matchReason;

    @Column(nullable = false)
    private double price;

    @Column(nullable = false)
    private double providerNetAmount;

    @Column(nullable = false, length = 20)
    private String scheduledDate;

    @Column(nullable = false, length = 40)
    private String scheduledSlot;

    @Column(nullable = false, length = 24)
    private String status = "new";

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

    public String getAlertId() { return alertId; }
    public void setAlertId(String alertId) { this.alertId = alertId; }
    public String getBookingId() { return bookingId; }
    public void setBookingId(String bookingId) { this.bookingId = bookingId; }
    public String getBookingNumber() { return bookingNumber; }
    public void setBookingNumber(String bookingNumber) { this.bookingNumber = bookingNumber; }
    public String getProviderId() { return providerId; }
    public void setProviderId(String providerId) { this.providerId = providerId; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getServiceTitle() { return serviceTitle; }
    public void setServiceTitle(String serviceTitle) { this.serviceTitle = serviceTitle; }
    public String getAreaLabel() { return areaLabel; }
    public void setAreaLabel(String areaLabel) { this.areaLabel = areaLabel; }
    public double getDistanceKm() { return distanceKm; }
    public void setDistanceKm(double distanceKm) { this.distanceKm = distanceKm; }
    public String getMatchReason() { return matchReason; }
    public void setMatchReason(String matchReason) { this.matchReason = matchReason; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public double getProviderNetAmount() { return providerNetAmount; }
    public void setProviderNetAmount(double providerNetAmount) { this.providerNetAmount = providerNetAmount; }
    public String getScheduledDate() { return scheduledDate; }
    public void setScheduledDate(String scheduledDate) { this.scheduledDate = scheduledDate; }
    public String getScheduledSlot() { return scheduledSlot; }
    public void setScheduledSlot(String scheduledSlot) { this.scheduledSlot = scheduledSlot; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
