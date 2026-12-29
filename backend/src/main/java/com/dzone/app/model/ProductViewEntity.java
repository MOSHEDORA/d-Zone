package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "product_views", indexes = {
        @Index(name = "idx_pview_user", columnList = "userId"),
        @Index(name = "idx_pview_user_prod", columnList = "userId, productId")
})
public class ProductViewEntity {
    @Id
    @Column(length = 128)
    private String viewId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 80)
    private String category = "";

    @Column(nullable = false, length = 80)
    private String subCategory = "";

    @Column(nullable = false, length = 80)
    private String brand = "";

    @Column(nullable = false)
    private double price = 0.0;

    @Column(nullable = false)
    private int viewCount = 1;

    @Column(nullable = false)
    private Instant lastViewedAt;

    @PrePersist
    protected void onCreate() {
        if (lastViewedAt == null) lastViewedAt = Instant.now();
    }

    public String getViewId() { return viewId; }
    public void setViewId(String viewId) { this.viewId = viewId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getSubCategory() { return subCategory; }
    public void setSubCategory(String subCategory) { this.subCategory = subCategory; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public int getViewCount() { return viewCount; }
    public void setViewCount(int viewCount) { this.viewCount = viewCount; }
    public Instant getLastViewedAt() { return lastViewedAt; }
    public void setLastViewedAt(Instant lastViewedAt) { this.lastViewedAt = lastViewedAt; }
}
