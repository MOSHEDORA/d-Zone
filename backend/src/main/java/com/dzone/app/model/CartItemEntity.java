package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "cart_items", indexes = {
        @Index(name = "idx_cart_user", columnList = "userId")
})
public class CartItemEntity {
    @Id
    @Column(length = 128)
    private String cartItemId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 60)
    private String brand;

    @Column(nullable = false, length = 500)
    private String imageUrl;

    @Column(nullable = false, length = 32)
    private String size;

    @Column(nullable = false, length = 40)
    private String color;

    @Column(nullable = false)
    private double price;

    @Column(nullable = false)
    private double mrp;

    @Column(nullable = false)
    private int quantity;

    @Column(length = 64)
    private String category = "";

    @Column(length = 32)
    private String vertical = "others";

    @Column(nullable = false)
    private Instant addedAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (addedAt == null) addedAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getCartItemId() { return cartItemId; }
    public void setCartItemId(String cartItemId) { this.cartItemId = cartItemId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getSize() { return size; }
    public void setSize(String size) { this.size = size; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public double getMrp() { return mrp; }
    public void setMrp(double mrp) { this.mrp = mrp; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
    public String getCategory() { return category == null ? "" : category; }
    public void setCategory(String category) { this.category = category == null ? "" : category; }
    public String getVertical() { return (vertical == null || vertical.isBlank()) ? "others" : vertical; }
    public void setVertical(String vertical) { this.vertical = (vertical == null || vertical.isBlank()) ? "others" : vertical; }
    public Instant getAddedAt() { return addedAt; }
    public void setAddedAt(Instant addedAt) { this.addedAt = addedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
