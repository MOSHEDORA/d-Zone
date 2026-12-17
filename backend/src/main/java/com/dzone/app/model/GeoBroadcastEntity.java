package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "geo_broadcasts", indexes = {
        @Index(name = "idx_gb_buyer", columnList = "buyerId"),
        @Index(name = "idx_gb_status", columnList = "status")
})
public class GeoBroadcastEntity {
    @Id
    @Column(length = 128)
    private String broadcastId;

    @Column(nullable = false, length = 16)
    private String broadcastType;

    @Column(nullable = false, length = 128)
    private String referenceId;

    @Column(nullable = false, length = 48)
    private String referenceNumber;

    @Column(nullable = false, length = 80)
    private String category;

    @Column(nullable = false, length = 140)
    private String title;

    @Column(nullable = false, length = 300)
    private String itemSummary = "";

    @Column(nullable = false)
    private double amount;

    @Column(nullable = false, length = 20)
    private String paymentMethod = "UPI";

    @Column(nullable = false, length = 128)
    private String preferredVendorId = "";

    @Column(nullable = false, length = 128)
    private String buyerId;

    @Column(nullable = false, length = 80)
    private String buyerName;

    @Column(nullable = false, length = 24)
    private String buyerPhone = "";

    @Column(nullable = false, length = 200)
    private String buyerAddress = "";

    @Column(nullable = false, length = 80)
    private String buyerCity = "";

    @Column(nullable = false, length = 16)
    private String buyerPostalCode = "";

    @Column(nullable = false)
    private double buyerLat;

    @Column(nullable = false)
    private double buyerLng;

    @Column(nullable = false)
    private boolean buyerHasGps;

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> ringsKmRaw = new ArrayList<>();

    @Column(nullable = false)
    private int ringTimeoutSeconds = 45;

    @Column(nullable = false)
    private int currentRingIndex = 0;

    @Column(nullable = false)
    private int currentRadiusKm = 5;

    private Instant nextEscalateAt;
    private Instant appTeamEscalateAt;
    private Instant escalatedToAppTeamAt;

    @Column(length = 32)
    private String appTeamStatus = "none";

    @Column(length = 160)
    private String appTeamAssigneeEmail = "";

    @Column(length = 80)
    private String appTeamAssigneeName = "";

    @Column(length = 300)
    private String appTeamNote = "";

    @Column(length = 128)
    private String supportTicketId = "";

    @Column(length = 32)
    private String supportTicketNumber = "";

    @Column(length = 128)
    private String deliveryDispatchId = "";

    @Column(nullable = false, length = 32)
    private String status = "searching";

    @Column(nullable = false, length = 128)
    private String acceptedByVendorId = "";

    @Column(nullable = false, length = 80)
    private String acceptedByName = "";

    private Double acceptedDistanceKm;
    private Integer acceptedRingIndex;

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<Map<String, Object>> pings = new ArrayList<>();

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<Map<String, Object>> escalationLog = new ArrayList<>();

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

    public String getBroadcastId() { return broadcastId; }
    public void setBroadcastId(String broadcastId) { this.broadcastId = broadcastId; }
    public String getBroadcastType() { return broadcastType; }
    public void setBroadcastType(String broadcastType) { this.broadcastType = broadcastType; }
    public String getReferenceId() { return referenceId; }
    public void setReferenceId(String referenceId) { this.referenceId = referenceId; }
    public String getReferenceNumber() { return referenceNumber; }
    public void setReferenceNumber(String referenceNumber) { this.referenceNumber = referenceNumber; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getItemSummary() { return itemSummary; }
    public void setItemSummary(String itemSummary) { this.itemSummary = itemSummary; }
    public double getAmount() { return amount; }
    public void setAmount(double amount) { this.amount = amount; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getPreferredVendorId() { return preferredVendorId; }
    public void setPreferredVendorId(String preferredVendorId) { this.preferredVendorId = preferredVendorId; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public String getBuyerPhone() { return buyerPhone; }
    public void setBuyerPhone(String buyerPhone) { this.buyerPhone = buyerPhone; }
    public String getBuyerAddress() { return buyerAddress; }
    public void setBuyerAddress(String buyerAddress) { this.buyerAddress = buyerAddress; }
    public String getBuyerCity() { return buyerCity; }
    public void setBuyerCity(String buyerCity) { this.buyerCity = buyerCity; }
    public String getBuyerPostalCode() { return buyerPostalCode; }
    public void setBuyerPostalCode(String buyerPostalCode) { this.buyerPostalCode = buyerPostalCode; }
    public double getBuyerLat() { return buyerLat; }
    public void setBuyerLat(double buyerLat) { this.buyerLat = buyerLat; }
    public double getBuyerLng() { return buyerLng; }
    public void setBuyerLng(double buyerLng) { this.buyerLng = buyerLng; }
    public boolean isBuyerHasGps() { return buyerHasGps; }
    public void setBuyerHasGps(boolean buyerHasGps) { this.buyerHasGps = buyerHasGps; }
    public List<String> getRingsKmRaw() { return ringsKmRaw; }
    public void setRingsKmRaw(List<String> ringsKmRaw) { this.ringsKmRaw = ringsKmRaw; }
    public int getRingTimeoutSeconds() { return ringTimeoutSeconds; }
    public void setRingTimeoutSeconds(int ringTimeoutSeconds) { this.ringTimeoutSeconds = ringTimeoutSeconds; }
    public int getCurrentRingIndex() { return currentRingIndex; }
    public void setCurrentRingIndex(int currentRingIndex) { this.currentRingIndex = currentRingIndex; }
    public int getCurrentRadiusKm() { return currentRadiusKm; }
    public void setCurrentRadiusKm(int currentRadiusKm) { this.currentRadiusKm = currentRadiusKm; }
    public Instant getNextEscalateAt() { return nextEscalateAt; }
    public void setNextEscalateAt(Instant nextEscalateAt) { this.nextEscalateAt = nextEscalateAt; }
    public Instant getAppTeamEscalateAt() { return appTeamEscalateAt; }
    public void setAppTeamEscalateAt(Instant appTeamEscalateAt) { this.appTeamEscalateAt = appTeamEscalateAt; }
    public Instant getEscalatedToAppTeamAt() { return escalatedToAppTeamAt; }
    public void setEscalatedToAppTeamAt(Instant escalatedToAppTeamAt) { this.escalatedToAppTeamAt = escalatedToAppTeamAt; }
    public String getAppTeamStatus() { return appTeamStatus; }
    public void setAppTeamStatus(String appTeamStatus) { this.appTeamStatus = appTeamStatus; }
    public String getAppTeamAssigneeEmail() { return appTeamAssigneeEmail; }
    public void setAppTeamAssigneeEmail(String appTeamAssigneeEmail) { this.appTeamAssigneeEmail = appTeamAssigneeEmail; }
    public String getAppTeamAssigneeName() { return appTeamAssigneeName; }
    public void setAppTeamAssigneeName(String appTeamAssigneeName) { this.appTeamAssigneeName = appTeamAssigneeName; }
    public String getAppTeamNote() { return appTeamNote; }
    public void setAppTeamNote(String appTeamNote) { this.appTeamNote = appTeamNote; }
    public String getSupportTicketId() { return supportTicketId; }
    public void setSupportTicketId(String supportTicketId) { this.supportTicketId = supportTicketId; }
    public String getSupportTicketNumber() { return supportTicketNumber; }
    public void setSupportTicketNumber(String supportTicketNumber) { this.supportTicketNumber = supportTicketNumber; }
    public String getDeliveryDispatchId() { return deliveryDispatchId; }
    public void setDeliveryDispatchId(String deliveryDispatchId) { this.deliveryDispatchId = deliveryDispatchId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getAcceptedByVendorId() { return acceptedByVendorId; }
    public void setAcceptedByVendorId(String acceptedByVendorId) { this.acceptedByVendorId = acceptedByVendorId; }
    public String getAcceptedByName() { return acceptedByName; }
    public void setAcceptedByName(String acceptedByName) { this.acceptedByName = acceptedByName; }
    public Double getAcceptedDistanceKm() { return acceptedDistanceKm; }
    public void setAcceptedDistanceKm(Double acceptedDistanceKm) { this.acceptedDistanceKm = acceptedDistanceKm; }
    public Integer getAcceptedRingIndex() { return acceptedRingIndex; }
    public void setAcceptedRingIndex(Integer acceptedRingIndex) { this.acceptedRingIndex = acceptedRingIndex; }
    public List<Map<String, Object>> getPings() { return pings; }
    public void setPings(List<Map<String, Object>> pings) { this.pings = pings; }
    public List<Map<String, Object>> getEscalationLog() { return escalationLog; }
    public void setEscalationLog(List<Map<String, Object>> escalationLog) { this.escalationLog = escalationLog; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
