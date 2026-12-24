package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "products", indexes = {
        @Index(name = "idx_products_seller", columnList = "sellerId"),
        @Index(name = "idx_products_status", columnList = "status"),
        @Index(name = "idx_products_category", columnList = "category")
})
public class ProductEntity {
    @Id
    @Column(length = 128)
    private String productId;

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 60)
    private String brand;

    @Column(nullable = false, length = 64)
    private String category;

    @Column(nullable = false, length = 60)
    private String subCategory;

    @Column(nullable = false, length = 1000)
    private String description;

    @Column(nullable = false)
    private double price;

    @Column(nullable = false)
    private double mrp;

    @Column(nullable = false)
    private int stock;

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> sizes = new ArrayList<>();

    @Convert(converter = JsonConverters.IntMapConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private Map<String, Integer> sizeStock = new LinkedHashMap<>();

    @Column(nullable = false, length = 40)
    private String color;

    @Column(nullable = false, length = 60)
    private String fabric;

    @Column(nullable = false, length = 500)
    private String imageUrl;

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> imageUrls = new ArrayList<>();

    @Convert(converter = JsonConverters.StringMapConverter.class)
    @Column(columnDefinition = "TEXT")
    private Map<String, String> attributes = new LinkedHashMap<>();

    @Column(nullable = false, length = 20)
    private String status = "active";

    @Column(nullable = false)
    private int soldCount = 0;

    @Column(nullable = false, length = 128)
    private String lastOrderId = "";

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    private Instant outOfStockSince;

    @Column(nullable = false, length = 16)
    private String stockPincode = "";

    @Transient
    private String sellerCity = "";

    @Transient
    private String sellerAreaName = "";

    @Transient
    private String sellerPostalCode = "";

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (stock <= 0 && outOfStockSince == null) outOfStockSince = now;
        if (stock > 0) outOfStockSince = null;
    }

    @PreUpdate
    protected void onUpdate() {
        Instant now = Instant.now();
        updatedAt = now;
        if (stock <= 0 && outOfStockSince == null) outOfStockSince = now;
        if (stock > 0) outOfStockSince = null;
    }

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
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getSubCategory() { return subCategory; }
    public void setSubCategory(String subCategory) { this.subCategory = subCategory; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public double getMrp() { return mrp; }
    public void setMrp(double mrp) { this.mrp = mrp; }
    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
    public List<String> getSizes() { return sizes; }
    public void setSizes(List<String> sizes) { this.sizes = sizes; }
    public Map<String, Integer> getSizeStock() { return sizeStock; }
    public void setSizeStock(Map<String, Integer> sizeStock) { this.sizeStock = sizeStock; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public String getFabric() { return fabric; }
    public void setFabric(String fabric) { this.fabric = fabric; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public List<String> getImageUrls() { return imageUrls; }
    public void setImageUrls(List<String> imageUrls) { this.imageUrls = imageUrls; }
    public Map<String, String> getAttributes() { return attributes; }
    public void setAttributes(Map<String, String> attributes) { this.attributes = attributes != null ? attributes : new LinkedHashMap<>(); }
    @Column(length = 32)
    private String verticalCode = "";

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getVerticalCode() { return verticalCode == null ? "" : verticalCode; }
    public void setVerticalCode(String verticalCode) { this.verticalCode = verticalCode == null ? "" : verticalCode; }
    public int getSoldCount() { return soldCount; }
    public void setSoldCount(int soldCount) { this.soldCount = soldCount; }
    public String getLastOrderId() { return lastOrderId; }
    public void setLastOrderId(String lastOrderId) { this.lastOrderId = lastOrderId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Instant getOutOfStockSince() {
        if (stock > 0) return null;
        if (outOfStockSince != null) return outOfStockSince;
        return updatedAt != null ? updatedAt : createdAt;
    }
    public void setOutOfStockSince(Instant outOfStockSince) { this.outOfStockSince = outOfStockSince; }
    public long getOutOfStockDays() {
        if (stock > 0) return 0L;
        Instant since = getOutOfStockSince();
        if (since == null) return 0L;
        return Math.max(0L, ChronoUnit.DAYS.between(since, Instant.now()));
    }
    public boolean isOutOfStockAlertOver30Days() {
        return stock <= 0 && getOutOfStockDays() >= 30L;
    }
    public String getStockPincode() { return stockPincode == null ? "" : stockPincode; }
    public void setStockPincode(String stockPincode) { this.stockPincode = stockPincode == null ? "" : stockPincode.trim(); }
    public String getSellerCity() { return sellerCity == null ? "" : sellerCity; }
    public void setSellerCity(String sellerCity) { this.sellerCity = sellerCity == null ? "" : sellerCity; }
    public String getSellerAreaName() { return sellerAreaName == null ? "" : sellerAreaName; }
    public void setSellerAreaName(String sellerAreaName) { this.sellerAreaName = sellerAreaName == null ? "" : sellerAreaName; }
    public String getSellerPostalCode() { return sellerPostalCode == null ? "" : sellerPostalCode; }
    public void setSellerPostalCode(String sellerPostalCode) { this.sellerPostalCode = sellerPostalCode == null ? "" : sellerPostalCode; }
}
