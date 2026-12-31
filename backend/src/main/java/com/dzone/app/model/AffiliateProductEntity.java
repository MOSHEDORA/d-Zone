package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Multi-store affiliate product catalog entry (Amazon, Flipkart, Myntra, Ajio, Croma, BigBasket).
 * Supports both seeded reference prices and API-synced live prices.
 */
@Entity
@Table(name = "affiliate_products", indexes = {
        @Index(name = "idx_aff_prod_cat_active", columnList = "category,active")
})
public class AffiliateProductEntity {

    @Id
    @Column(name = "product_id", length = 128)
    private String productId;

    @Column(nullable = false, length = 120)
    private String brand = "";

    @Column(nullable = false, length = 260)
    private String title;

    @Column(nullable = false, length = 100)
    private String category = "";

    @Column(name = "sub_category", nullable = false, length = 100)
    private String subCategory = "";

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description = "";

    @Column(nullable = false)
    private double mrp = 0;

    @Column(name = "amazon_price", nullable = false)
    private double amazonPrice = 0;

    @Column(name = "flipkart_price", nullable = false)
    private double flipkartPrice = 0;

    @Column(name = "amazon_rating", nullable = false)
    private double amazonRating = 0;

    @Column(name = "flipkart_rating", nullable = false)
    private double flipkartRating = 0;

    @Column(name = "image_url", nullable = false, length = 600)
    private String imageUrl = "";

    @Column(nullable = false, length = 80)
    private String color = "";

    @Column(nullable = false, length = 120)
    private String fabric = "";

    @Column(name = "amazon_search_query", nullable = false, length = 260)
    private String amazonSearchQuery = "";

    @Column(name = "flipkart_search_query", nullable = false, length = 260)
    private String flipkartSearchQuery = "";

    @Column(name = "amazon_asin", nullable = false, length = 32)
    private String amazonAsin = "";

    @Column(name = "flipkart_pid", nullable = false, length = 64)
    private String flipkartPid = "";

    @Column(name = "amazon_direct_url", nullable = false, length = 600)
    private String amazonDirectUrl = "";

    @Column(name = "flipkart_direct_url", nullable = false, length = 600)
    private String flipkartDirectUrl = "";

    @Column(name = "extra_stores_json", nullable = false, columnDefinition = "TEXT")
    private String extraStoresJson = "[]";

    @Column(name = "highlights_json", nullable = false, columnDefinition = "TEXT")
    private String highlightsJson = "[]";

    @Column(name = "match_keywords_json", nullable = false, columnDefinition = "TEXT")
    private String matchKeywordsJson = "[]";

    @Column(name = "is_reference_price", nullable = false)
    private boolean isReferencePrice = true;

    @Column(nullable = false, length = 48)
    private String source = "seeded_reference";

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getSubCategory() { return subCategory; }
    public void setSubCategory(String subCategory) { this.subCategory = subCategory; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public double getMrp() { return mrp; }
    public void setMrp(double mrp) { this.mrp = mrp; }
    public double getAmazonPrice() { return amazonPrice; }
    public void setAmazonPrice(double amazonPrice) { this.amazonPrice = amazonPrice; }
    public double getFlipkartPrice() { return flipkartPrice; }
    public void setFlipkartPrice(double flipkartPrice) { this.flipkartPrice = flipkartPrice; }
    public double getAmazonRating() { return amazonRating; }
    public void setAmazonRating(double amazonRating) { this.amazonRating = amazonRating; }
    public double getFlipkartRating() { return flipkartRating; }
    public void setFlipkartRating(double flipkartRating) { this.flipkartRating = flipkartRating; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public String getFabric() { return fabric; }
    public void setFabric(String fabric) { this.fabric = fabric; }
    public String getAmazonSearchQuery() { return amazonSearchQuery; }
    public void setAmazonSearchQuery(String amazonSearchQuery) { this.amazonSearchQuery = amazonSearchQuery; }
    public String getFlipkartSearchQuery() { return flipkartSearchQuery; }
    public void setFlipkartSearchQuery(String flipkartSearchQuery) { this.flipkartSearchQuery = flipkartSearchQuery; }
    public String getAmazonAsin() { return amazonAsin; }
    public void setAmazonAsin(String amazonAsin) { this.amazonAsin = amazonAsin; }
    public String getFlipkartPid() { return flipkartPid; }
    public void setFlipkartPid(String flipkartPid) { this.flipkartPid = flipkartPid; }
    public String getAmazonDirectUrl() { return amazonDirectUrl; }
    public void setAmazonDirectUrl(String amazonDirectUrl) { this.amazonDirectUrl = amazonDirectUrl; }
    public String getFlipkartDirectUrl() { return flipkartDirectUrl; }
    public void setFlipkartDirectUrl(String flipkartDirectUrl) { this.flipkartDirectUrl = flipkartDirectUrl; }
    public String getExtraStoresJson() { return extraStoresJson; }
    public void setExtraStoresJson(String extraStoresJson) { this.extraStoresJson = extraStoresJson; }
    public String getHighlightsJson() { return highlightsJson; }
    public void setHighlightsJson(String highlightsJson) { this.highlightsJson = highlightsJson; }
    public String getMatchKeywordsJson() { return matchKeywordsJson; }
    public void setMatchKeywordsJson(String matchKeywordsJson) { this.matchKeywordsJson = matchKeywordsJson; }
    public boolean isReferencePrice() { return isReferencePrice; }
    public void setReferencePrice(boolean referencePrice) { isReferencePrice = referencePrice; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
