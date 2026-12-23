package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "shopping_list_items", indexes = {
        @Index(name = "idx_slist_user", columnList = "userId")
})
public class ShoppingListItemEntity {

    @Id
    @Column(length = 128)
    private String listItemId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 24)
    private String size = "Free Size";

    @Column(nullable = false)
    private int quantity = 1;

    @Column(length = 140)
    private String title = "";

    @Column(length = 500)
    private String imageUrl = "";

    @Column(length = 80)
    private String category = "";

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

    public String getListItemId() { return listItemId; }
    public void setListItemId(String listItemId) { this.listItemId = listItemId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getSize() { return size == null ? "Free Size" : size; }
    public void setSize(String size) { this.size = size == null ? "Free Size" : size; }
    public int getQuantity() { return Math.max(1, quantity); }
    public void setQuantity(int quantity) { this.quantity = Math.max(1, quantity); }
    public String getTitle() { return title == null ? "" : title; }
    public void setTitle(String title) { this.title = title == null ? "" : title; }
    public String getImageUrl() { return imageUrl == null ? "" : imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl == null ? "" : imageUrl; }
    public String getCategory() { return category == null ? "" : category; }
    public void setCategory(String category) { this.category = category == null ? "" : category; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
