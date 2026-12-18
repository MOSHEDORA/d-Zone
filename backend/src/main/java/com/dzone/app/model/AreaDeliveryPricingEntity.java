package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "area_delivery_pricing")
public class AreaDeliveryPricingEntity {

    @Id
    @Column(length = 96)
    private String pricingId;

    @Column(nullable = false, length = 96)
    private String areaKey;

    @Column(nullable = false, length = 80)
    private String city = "";

    @Column(nullable = false, length = 16)
    private String postalCode = "";

    @Column(nullable = false, length = 80)
    private String stateName = "";

    @Column(nullable = false)
    private double petrolPricePerLitre = 104.50;

    @Column(nullable = false)
    private double bikeMileageKmPerLitre = 45.0;

    @Column(nullable = false)
    private double baseFee = 14.0;

    @Column(nullable = false)
    private double perKmMarginFee = 2.0;

    @Column(nullable = false)
    private double surgeFee = 0.0;

    @Column(nullable = false)
    private double hyperlocalFreeThreshold = 299.0;

    @Column(nullable = false)
    private double marketplaceFreeThreshold = 1999.0;

    @Column(nullable = false)
    private boolean configuredByAdmin = false;

    @Column(nullable = false, length = 120)
    private String updatedBy = "";

    @Column(nullable = false, length = 240)
    private String notes = "";

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getPricingId() { return pricingId; }
    public void setPricingId(String pricingId) { this.pricingId = pricingId; }
    public String getAreaKey() { return areaKey; }
    public void setAreaKey(String areaKey) { this.areaKey = areaKey; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public String getStateName() { return stateName; }
    public void setStateName(String stateName) { this.stateName = stateName; }
    public double getPetrolPricePerLitre() { return petrolPricePerLitre; }
    public void setPetrolPricePerLitre(double petrolPricePerLitre) { this.petrolPricePerLitre = petrolPricePerLitre; }
    public double getBikeMileageKmPerLitre() { return bikeMileageKmPerLitre; }
    public void setBikeMileageKmPerLitre(double bikeMileageKmPerLitre) { this.bikeMileageKmPerLitre = bikeMileageKmPerLitre; }
    public double getBaseFee() { return baseFee; }
    public void setBaseFee(double baseFee) { this.baseFee = baseFee; }
    public double getPerKmMarginFee() { return perKmMarginFee; }
    public void setPerKmMarginFee(double perKmMarginFee) { this.perKmMarginFee = perKmMarginFee; }
    public double getSurgeFee() { return surgeFee; }
    public void setSurgeFee(double surgeFee) { this.surgeFee = surgeFee; }
    public double getHyperlocalFreeThreshold() { return hyperlocalFreeThreshold; }
    public void setHyperlocalFreeThreshold(double hyperlocalFreeThreshold) { this.hyperlocalFreeThreshold = hyperlocalFreeThreshold; }
    public double getMarketplaceFreeThreshold() { return marketplaceFreeThreshold; }
    public void setMarketplaceFreeThreshold(double marketplaceFreeThreshold) { this.marketplaceFreeThreshold = marketplaceFreeThreshold; }
    public boolean isConfiguredByAdmin() { return configuredByAdmin; }
    public void setConfiguredByAdmin(boolean configuredByAdmin) { this.configuredByAdmin = configuredByAdmin; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
