package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "vendor_locations", indexes = {
        @Index(name = "idx_vl_vendor_type", columnList = "vendorId, vendorType")
})
public class VendorLocationEntity {
    @Id
    @Column(length = 160)
    private String id; // vendorId + ":" + vendorType

    @Column(nullable = false, length = 128)
    private String vendorId;

    @Column(nullable = false, length = 24)
    private String vendorType;

    @Column(nullable = false, length = 80)
    private String businessName;

    @Column(nullable = false, length = 80)
    private String ownerName = "";

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> categories = new ArrayList<>();

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false, length = 80)
    private String areaName = "";

    @Column(nullable = false, length = 16)
    private String postalCode = "";

    @Column(nullable = false)
    private double lat;

    @Column(nullable = false)
    private double lng;

    @Column(nullable = false)
    private boolean hasCoords;

    @Column(nullable = false, length = 24)
    private String coordsSource = "city_lookup";

    @Column(nullable = false)
    private int baseRadiusKm = 15;

    @Column(nullable = false)
    private boolean isOnline = true;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getVendorId() { return vendorId; }
    public void setVendorId(String vendorId) { this.vendorId = vendorId; }
    public String getVendorType() { return vendorType; }
    public void setVendorType(String vendorType) { this.vendorType = vendorType; }
    public String getBusinessName() { return businessName; }
    public void setBusinessName(String businessName) { this.businessName = businessName; }
    public String getOwnerName() { return ownerName; }
    public void setOwnerName(String ownerName) { this.ownerName = ownerName; }
    public List<String> getCategories() { return categories; }
    public void setCategories(List<String> categories) { this.categories = categories; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getAreaName() { return areaName; }
    public void setAreaName(String areaName) { this.areaName = areaName; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public boolean isHasCoords() { return hasCoords; }
    public void setHasCoords(boolean hasCoords) { this.hasCoords = hasCoords; }
    public String getCoordsSource() { return coordsSource; }
    public void setCoordsSource(String coordsSource) { this.coordsSource = coordsSource; }
    public int getBaseRadiusKm() { return baseRadiusKm; }
    public void setBaseRadiusKm(int baseRadiusKm) { this.baseRadiusKm = baseRadiusKm; }
    public boolean getIsOnline() { return isOnline; }
    public void setIsOnline(boolean isOnline) { this.isOnline = isOnline; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
