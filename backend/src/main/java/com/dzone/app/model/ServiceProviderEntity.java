package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "service_providers", indexes = {
        @Index(name = "idx_sp_online", columnList = "isOnline")
})
public class ServiceProviderEntity {
    @Id
    @Column(length = 128)
    private String providerId;

    @Column(nullable = false, length = 80)
    private String businessName;

    @Column(nullable = false, length = 80)
    private String ownerName;

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> categories = new ArrayList<>();

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false, length = 80)
    private String cityKey;

    @Column(nullable = false, length = 80)
    private String areaName;

    @Column(nullable = false, length = 16)
    private String postalCode;

    @Column(nullable = false, length = 6)
    private String pinPrefix;

    @Column(nullable = false)
    private double lat;

    @Column(nullable = false)
    private double lng;

    @Column(nullable = false)
    private boolean hasCoords;

    @Column(nullable = false)
    private int radiusKm = 15;

    @Column(nullable = false)
    private int experienceYears = 1;

    @Column(nullable = false)
    private boolean isOnline = true;

    @Column(nullable = false)
    private int completedJobs = 0;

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

    public String getProviderId() { return providerId; }
    public void setProviderId(String providerId) { this.providerId = providerId; }
    public String getBusinessName() { return businessName; }
    public void setBusinessName(String businessName) { this.businessName = businessName; }
    public String getOwnerName() { return ownerName; }
    public void setOwnerName(String ownerName) { this.ownerName = ownerName; }
    public List<String> getCategories() { return categories; }
    public void setCategories(List<String> categories) { this.categories = categories; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getCityKey() { return cityKey; }
    public void setCityKey(String cityKey) { this.cityKey = cityKey; }
    public String getAreaName() { return areaName; }
    public void setAreaName(String areaName) { this.areaName = areaName; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public String getPinPrefix() { return pinPrefix; }
    public void setPinPrefix(String pinPrefix) { this.pinPrefix = pinPrefix; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public boolean isHasCoords() { return hasCoords; }
    public void setHasCoords(boolean hasCoords) { this.hasCoords = hasCoords; }
    public int getRadiusKm() { return radiusKm; }
    public void setRadiusKm(int radiusKm) { this.radiusKm = radiusKm; }
    public int getExperienceYears() { return experienceYears; }
    public void setExperienceYears(int experienceYears) { this.experienceYears = experienceYears; }
    public boolean getIsOnline() { return isOnline; }
    public void setIsOnline(boolean isOnline) { this.isOnline = isOnline; }
    public int getCompletedJobs() { return completedJobs; }
    public void setCompletedJobs(int completedJobs) { this.completedJobs = completedJobs; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
