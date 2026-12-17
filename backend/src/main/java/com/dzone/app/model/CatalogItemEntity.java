package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "catalog_items", indexes = {
        @Index(name = "idx_ci_category", columnList = "category")
})
public class CatalogItemEntity {
    @Id
    @Column(length = 128)
    private String id;

    @Column(nullable = false, length = 64)
    private String category;

    @Column(nullable = false, length = 80)
    private String brand;

    @Column(nullable = false, length = 160)
    private String title;

    @Column(nullable = false, length = 80)
    private String subCategory;

    @Column(nullable = false, length = 120)
    private String detailLabel;

    @Column(nullable = false)
    private double mrp;

    @Column(nullable = false, length = 1000)
    private String description;

    @Column(nullable = false, length = 80)
    private String sourceName;

    @Column(nullable = false, length = 400)
    private String sourceUrl;

    @Column(length = 400)
    private String brandWebsite = "";

    @Column(length = 500)
    private String imageUrl = "";

    @Column(length = 500)
    private String fallbackImageUrl = "";

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> marketplaces = new ArrayList<>();

    @Column(length = 32)
    private String publishedAt = "";

    @Column(length = 40)
    private String lastRefreshedAt = "";

    @Column(nullable = false)
    private boolean isNewLaunch = false;

    @Convert(converter = JsonConverters.StringListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<String> matchKeywords = new ArrayList<>();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getSubCategory() { return subCategory; }
    public void setSubCategory(String subCategory) { this.subCategory = subCategory; }
    public String getDetailLabel() { return detailLabel; }
    public void setDetailLabel(String detailLabel) { this.detailLabel = detailLabel; }
    public double getMrp() { return mrp; }
    public void setMrp(double mrp) { this.mrp = mrp; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getSourceName() { return sourceName; }
    public void setSourceName(String sourceName) { this.sourceName = sourceName; }
    public String getSourceUrl() { return sourceUrl; }
    public void setSourceUrl(String sourceUrl) { this.sourceUrl = sourceUrl; }
    public String getBrandWebsite() { return brandWebsite; }
    public void setBrandWebsite(String brandWebsite) { this.brandWebsite = brandWebsite; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getFallbackImageUrl() { return fallbackImageUrl; }
    public void setFallbackImageUrl(String fallbackImageUrl) { this.fallbackImageUrl = fallbackImageUrl; }
    public List<String> getMarketplaces() { return marketplaces; }
    public void setMarketplaces(List<String> marketplaces) { this.marketplaces = marketplaces; }
    public String getPublishedAt() { return publishedAt; }
    public void setPublishedAt(String publishedAt) { this.publishedAt = publishedAt; }
    public String getLastRefreshedAt() { return lastRefreshedAt; }
    public void setLastRefreshedAt(String lastRefreshedAt) { this.lastRefreshedAt = lastRefreshedAt; }
    public boolean isNewLaunch() { return isNewLaunch; }
    public void setNewLaunch(boolean newLaunch) { isNewLaunch = newLaunch; }
    public List<String> getMatchKeywords() { return matchKeywords; }
    public void setMatchKeywords(List<String> matchKeywords) { this.matchKeywords = matchKeywords; }
}
