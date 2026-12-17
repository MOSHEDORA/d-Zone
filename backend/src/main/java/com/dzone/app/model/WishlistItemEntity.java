package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "wishlist_items", indexes = {
        @Index(name = "idx_wishlist_user", columnList = "userId")
})
public class WishlistItemEntity {
    @Id
    @Column(length = 128)
    private String wishlistId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 60)
    private String brand;

    @Column(nullable = false, length = 64)
    private String category;

    @Column(nullable = false)
    private double price;

    @Column(nullable = false)
    private double mrp;

    @Column(nullable = false, length = 500)
    private String imageUrl;

    @Column(nullable = false)
    private Instant addedAt;

    @PrePersist
    protected void onCreate() {
        if (addedAt == null) addedAt = Instant.now();
    }

    public String getWishlistId() { return wishlistId; }
    public void setWishlistId(String wishlistId) { this.wishlistId = wishlistId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public double getMrp() { return mrp; }
    public void setMrp(double mrp) { this.mrp = mrp; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public Instant getAddedAt() { return addedAt; }
    public void setAddedAt(Instant addedAt) { this.addedAt = addedAt; }
}
