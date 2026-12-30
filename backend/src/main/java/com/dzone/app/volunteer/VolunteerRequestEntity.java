package com.dzone.app.volunteer;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "volunteer_requests", indexes = {
        @Index(name = "idx_vr_type", columnList = "requestType"),
        @Index(name = "idx_vr_status", columnList = "status"),
        @Index(name = "idx_vr_city", columnList = "city")
})
public class VolunteerRequestEntity {
    @Id
    @Column(length = 128)
    private String requestId;

    @Column(nullable = false, length = 32)
    private String requestType;

    @Column(nullable = false, length = 140)
    private String title;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String description = "";

    @Column(nullable = false, length = 128)
    private String creatorId;

    @Column(nullable = false, length = 100)
    private String creatorName;

    @Column(nullable = false, length = 32)
    private String contactPhone = "";

    @Column(nullable = false, length = 20)
    private String urgency = "normal";

    @Column(nullable = false, length = 24)
    private String status = "open";

    @Column(nullable = false, length = 80)
    private String city = "";

    @Column(nullable = false, length = 100)
    private String area = "";

    @Column(nullable = false, length = 220)
    private String address = "";

    @Column(nullable = false, length = 16)
    private String pincode = "";

    @Column(length = 12)
    private String bloodGroupNeeded = "";

    private int unitsNeeded = 0;

    @Column(length = 140)
    private String hospitalName = "";

    @Column(length = 48)
    private String foodType = "";

    @Column(length = 24)
    private String dietaryType = "";

    @Column(length = 80)
    private String quantityLabel = "";

    private int mealsCount = 0;

    @Column(nullable = false)
    private boolean needsDistributionHelpers = true;

    private int helpersNeeded = 1;
    private int helpersJoined = 0;

    @Column(length = 32)
    private String eventDate = "";

    @Column(length = 48)
    private String eventTime = "";

    @Column(length = 48)
    private String expiresAt = "";

    @Column(length = 500)
    private String imageUrl = "";

    private int notifiedCount = 0;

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

    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getRequestType() { return requestType; }
    public void setRequestType(String requestType) { this.requestType = requestType; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCreatorId() { return creatorId; }
    public void setCreatorId(String creatorId) { this.creatorId = creatorId; }
    public String getCreatorName() { return creatorName; }
    public void setCreatorName(String creatorName) { this.creatorName = creatorName; }
    public String getContactPhone() { return contactPhone; }
    public void setContactPhone(String contactPhone) { this.contactPhone = contactPhone; }
    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }
    public String getBloodGroupNeeded() { return bloodGroupNeeded; }
    public void setBloodGroupNeeded(String bloodGroupNeeded) { this.bloodGroupNeeded = bloodGroupNeeded; }
    public int getUnitsNeeded() { return unitsNeeded; }
    public void setUnitsNeeded(int unitsNeeded) { this.unitsNeeded = unitsNeeded; }
    public String getHospitalName() { return hospitalName; }
    public void setHospitalName(String hospitalName) { this.hospitalName = hospitalName; }
    public String getFoodType() { return foodType; }
    public void setFoodType(String foodType) { this.foodType = foodType; }
    public String getDietaryType() { return dietaryType; }
    public void setDietaryType(String dietaryType) { this.dietaryType = dietaryType; }
    public String getQuantityLabel() { return quantityLabel; }
    public void setQuantityLabel(String quantityLabel) { this.quantityLabel = quantityLabel; }
    public int getMealsCount() { return mealsCount; }
    public void setMealsCount(int mealsCount) { this.mealsCount = mealsCount; }
    public boolean isNeedsDistributionHelpers() { return needsDistributionHelpers; }
    public void setNeedsDistributionHelpers(boolean needsDistributionHelpers) { this.needsDistributionHelpers = needsDistributionHelpers; }
    public int getHelpersNeeded() { return helpersNeeded; }
    public void setHelpersNeeded(int helpersNeeded) { this.helpersNeeded = helpersNeeded; }
    public int getHelpersJoined() { return helpersJoined; }
    public void setHelpersJoined(int helpersJoined) { this.helpersJoined = helpersJoined; }
    public String getEventDate() { return eventDate; }
    public void setEventDate(String eventDate) { this.eventDate = eventDate; }
    public String getEventTime() { return eventTime; }
    public void setEventTime(String eventTime) { this.eventTime = eventTime; }
    public String getExpiresAt() { return expiresAt; }
    public void setExpiresAt(String expiresAt) { this.expiresAt = expiresAt; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public int getNotifiedCount() { return notifiedCount; }
    public void setNotifiedCount(int notifiedCount) { this.notifiedCount = notifiedCount; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
