package com.dzone.app.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "food_items")
public class FoodItemEntity extends BaseVerticalItemEntity {
    @Column(length = 40)
    private String dietaryType = "Veg";

    @Column(length = 60)
    private String cuisine = "";

    @Column(length = 40)
    private String prepTimeMins = "20-45 mins";

    @Column(length = 30)
    private String spiceLevel = "Medium";

    public String getDietaryType() { return dietaryType == null ? "Veg" : dietaryType; }
    public void setDietaryType(String dietaryType) { this.dietaryType = dietaryType == null ? "Veg" : dietaryType; }
    public String getCuisine() { return cuisine == null ? "" : cuisine; }
    public void setCuisine(String cuisine) { this.cuisine = cuisine == null ? "" : cuisine; }
    public String getPrepTimeMins() { return prepTimeMins == null ? "20-45 mins" : prepTimeMins; }
    public void setPrepTimeMins(String prepTimeMins) { this.prepTimeMins = prepTimeMins == null ? "20-45 mins" : prepTimeMins; }
    public String getSpiceLevel() { return spiceLevel == null ? "Medium" : spiceLevel; }
    public void setSpiceLevel(String spiceLevel) { this.spiceLevel = spiceLevel == null ? "Medium" : spiceLevel; }
}
