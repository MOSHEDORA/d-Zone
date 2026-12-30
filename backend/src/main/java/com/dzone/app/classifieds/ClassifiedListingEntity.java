package com.dzone.app.classifieds;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "classified_listings", indexes = {
        @Index(name = "idx_cls_status", columnList = "status"),
        @Index(name = "idx_cls_category", columnList = "category"),
        @Index(name = "idx_cls_seller", columnList = "sellerId"),
        @Index(name = "idx_cls_city", columnList = "city")
})
public class ClassifiedListingEntity {
    @Id
    @Column(length = 128)
    private String listingId;

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 100)
    private String sellerName;

    @Column(nullable = false, length = 32)
    private String sellerPhone = "";

    @Column(nullable = false)
    private boolean hidePhone = false;

    @Column(nullable = false, length = 140)
    private String title;

    @Column(nullable = false, length = 64)
    private String category;

    @Column(nullable = false, length = 64)
    private String subCategory = "";

    @Column(nullable = false, length = 80)
    private String brand = "";

    @Column(nullable = false, length = 32)
    private String conditionGrade = "Gently Used";

    private Integer purchaseYear;

    @Column(nullable = false, length = 48)
    private String itemAge = "";

    @Column(nullable = false)
    private boolean hasBill = false;

    @Column(nullable = false)
    private boolean hasBox = false;

    @Column(nullable = false)
    private boolean hasWarranty = false;

    @Column(nullable = false, length = 120)
    private String warrantyDetails = "";

    @Column(columnDefinition = "TEXT", nullable = false)
    private String description = "";

    @Column(nullable = false)
    private double price = 0.0;

    @Column(nullable = false)
    private boolean negotiable = true;

    @Column(nullable = false)
    private boolean freeGiveaway = false;

    @Column(nullable = false, length = 80)
    private String city = "";

    @Column(nullable = false, length = 100)
    private String area = "";

    @Column(nullable = false, length = 16)
    private String pincode = "";

    private Double latitude;
    private Double longitude;

    @Column(nullable = false, length = 500)
    private String imageUrl = "";

    @Column(columnDefinition = "TEXT", nullable = false)
    private String imageUrlsJson = "[]";

    @Column(nullable = false, length = 24)
    private String status = "active";

    @Column(length = 128)
    private String buyerId;

    @Column(length = 100)
    private String buyerName;

    private Double soldPrice;
    private Instant soldAt;

    @Column(nullable = false)
    private int viewsCount = 0;

    @Column(nullable = false)
    private int favoritesCount = 0;

    @Column(nullable = false)
    private boolean isFeatured = false;

    @Column(nullable = false)
    private Instant bumpedAt;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (bumpedAt == null) bumpedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getListingId() { return listingId; }
    public void setListingId(String listingId) { this.listingId = listingId; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getSellerName() { return sellerName; }
    public void setSellerName(String sellerName) { this.sellerName = sellerName; }
    public String getSellerPhone() { return sellerPhone; }
    public void setSellerPhone(String sellerPhone) { this.sellerPhone = sellerPhone; }
    public boolean isHidePhone() { return hidePhone; }
    public void setHidePhone(boolean hidePhone) { this.hidePhone = hidePhone; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getSubCategory() { return subCategory; }
    public void setSubCategory(String subCategory) { this.subCategory = subCategory; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getConditionGrade() { return conditionGrade; }
    public void setConditionGrade(String conditionGrade) { this.conditionGrade = conditionGrade; }
    public Integer getPurchaseYear() { return purchaseYear; }
    public void setPurchaseYear(Integer purchaseYear) { this.purchaseYear = purchaseYear; }
    public String getItemAge() { return itemAge; }
    public void setItemAge(String itemAge) { this.itemAge = itemAge; }
    public boolean isHasBill() { return hasBill; }
    public void setHasBill(boolean hasBill) { this.hasBill = hasBill; }
    public boolean isHasBox() { return hasBox; }
    public void setHasBox(boolean hasBox) { this.hasBox = hasBox; }
    public boolean isHasWarranty() { return hasWarranty; }
    public void setHasWarranty(boolean hasWarranty) { this.hasWarranty = hasWarranty; }
    public String getWarrantyDetails() { return warrantyDetails; }
    public void setWarrantyDetails(String warrantyDetails) { this.warrantyDetails = warrantyDetails; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public boolean isNegotiable() { return negotiable; }
    public void setNegotiable(boolean negotiable) { this.negotiable = negotiable; }
    public boolean isFreeGiveaway() { return freeGiveaway; }
    public void setFreeGiveaway(boolean freeGiveaway) { this.freeGiveaway = freeGiveaway; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }
    public Double getLatitude() { return latitude; }
    public void setLatitude(Double latitude) { this.latitude = latitude; }
    public Double getLongitude() { return longitude; }
    public void setLongitude(Double longitude) { this.longitude = longitude; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getImageUrlsJson() { return imageUrlsJson; }
    public void setImageUrlsJson(String imageUrlsJson) { this.imageUrlsJson = imageUrlsJson; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public Double getSoldPrice() { return soldPrice; }
    public void setSoldPrice(Double soldPrice) { this.soldPrice = soldPrice; }
    public Instant getSoldAt() { return soldAt; }
    public void setSoldAt(Instant soldAt) { this.soldAt = soldAt; }
    public int getViewsCount() { return viewsCount; }
    public void setViewsCount(int viewsCount) { this.viewsCount = viewsCount; }
    public int getFavoritesCount() { return favoritesCount; }
    public void setFavoritesCount(int favoritesCount) { this.favoritesCount = favoritesCount; }
    public boolean isFeatured() { return isFeatured; }
    public void setFeatured(boolean featured) { isFeatured = featured; }
    public Instant getBumpedAt() { return bumpedAt; }
    public void setBumpedAt(Instant bumpedAt) { this.bumpedAt = bumpedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
