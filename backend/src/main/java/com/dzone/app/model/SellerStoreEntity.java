package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "seller_stores")
public class SellerStoreEntity {
    @Id
    @Column(length = 128)
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

    @Column(nullable = false, length = 160)
    private String tagline = "";

    @Column(nullable = false, length = 64)
    private String categoryFocus;

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> registeredCategories = new ArrayList<>();

    @Column(nullable = false, length = 200)
    private String addressLine = "";

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false, length = 16)
    private String postalCode = "";

    @Column(nullable = false)
    private boolean gstVerified = false;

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

    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }
    public String getCategoryFocus() { return categoryFocus; }
    public void setCategoryFocus(String categoryFocus) { this.categoryFocus = categoryFocus; }
    public List<String> getRegisteredCategories() { return registeredCategories; }
    public void setRegisteredCategories(List<String> registeredCategories) { this.registeredCategories = registeredCategories; }
    public String getAddressLine() { return addressLine == null ? "" : addressLine; }
    public void setAddressLine(String addressLine) { this.addressLine = addressLine == null ? "" : addressLine.trim(); }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getPostalCode() { return postalCode == null ? "" : postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode == null ? "" : postalCode.trim(); }
    public boolean isGstVerified() { return gstVerified; }
    public void setGstVerified(boolean gstVerified) { this.gstVerified = gstVerified; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
