package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "service_offerings", indexes = {
        @Index(name = "idx_so_provider", columnList = "providerId"),
        @Index(name = "idx_so_status", columnList = "status")
})
public class ServiceOfferingEntity {
    @Id
    @Column(length = 128)
    private String offeringId;

    @Column(nullable = false, length = 128)
    private String providerId;

    @Column(nullable = false, length = 80)
    private String businessName;

    @Column(nullable = false, length = 80)
    private String category;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 500)
    private String description;

    @Column(nullable = false)
    private int durationMins;

    @Column(nullable = false)
    private double price;

    @Column(nullable = false)
    private double mrp;

    private Double visitingCharge = 0.0;

    private Double serviceCharge = 0.0;

    private Double estimateMin = 0.0;

    private Double estimateMax = 0.0;

    @Column(length = 40)
    private String pricingUnit = "Per Visit";

    @Column(length = 300)
    private String estimateNote = "";

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT")
    private List<Map<String, Object>> costItems = new ArrayList<>();

    @Column(nullable = false)
    private int warrantyDays;

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false)
    private int stock = 10;

    @Column(nullable = false, length = 128)
    private String lastBookingId = "";

    @Column(nullable = false, length = 20)
    private String status = "active";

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

    public String getOfferingId() { return offeringId; }
    public void setOfferingId(String offeringId) { this.offeringId = offeringId; }
    public String getProviderId() { return providerId; }
    public void setProviderId(String providerId) { this.providerId = providerId; }
    public String getBusinessName() { return businessName; }
    public void setBusinessName(String businessName) { this.businessName = businessName; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public int getDurationMins() { return durationMins; }
    public void setDurationMins(int durationMins) { this.durationMins = durationMins; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public double getMrp() { return mrp; }
    public void setMrp(double mrp) { this.mrp = mrp; }
    public double getVisitingCharge() { return visitingCharge == null ? 0.0 : visitingCharge; }
    public void setVisitingCharge(Double visitingCharge) { this.visitingCharge = visitingCharge == null ? 0.0 : visitingCharge; }
    public double getServiceCharge() { return serviceCharge == null ? 0.0 : serviceCharge; }
    public void setServiceCharge(Double serviceCharge) { this.serviceCharge = serviceCharge == null ? 0.0 : serviceCharge; }
    public double getEstimateMin() { return estimateMin == null ? 0.0 : estimateMin; }
    public void setEstimateMin(Double estimateMin) { this.estimateMin = estimateMin == null ? 0.0 : estimateMin; }
    public double getEstimateMax() { return estimateMax == null ? 0.0 : estimateMax; }
    public void setEstimateMax(Double estimateMax) { this.estimateMax = estimateMax == null ? 0.0 : estimateMax; }
    public String getPricingUnit() { return pricingUnit == null || pricingUnit.isBlank() ? "Per Visit" : pricingUnit; }
    public void setPricingUnit(String pricingUnit) { this.pricingUnit = pricingUnit; }
    public String getEstimateNote() { return estimateNote == null ? "" : estimateNote; }
    public void setEstimateNote(String estimateNote) { this.estimateNote = estimateNote; }
    public List<Map<String, Object>> getCostItems() { return costItems == null ? List.of() : costItems; }
    public void setCostItems(List<Map<String, Object>> costItems) { this.costItems = costItems == null ? new ArrayList<>() : costItems; }
    public int getWarrantyDays() { return warrantyDays; }
    public void setWarrantyDays(int warrantyDays) { this.warrantyDays = warrantyDays; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
    public String getLastBookingId() { return lastBookingId; }
    public void setLastBookingId(String lastBookingId) { this.lastBookingId = lastBookingId; }
    @Column(length = 32)
    private String serviceCode = "";

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getServiceCode() { return serviceCode == null ? "" : serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode == null ? "" : serviceCode; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
