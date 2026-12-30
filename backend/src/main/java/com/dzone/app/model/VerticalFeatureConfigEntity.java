package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Admin-configurable launch availability state for each D-Zone business vertical.
 * Status values: ACTIVE, COMING_SOON, HIDDEN.
 */
@Entity
@Table(name = "vertical_feature_config")
public class VerticalFeatureConfigEntity {

    @Id
    @Column(length = 40)
    private String featureKey;

    @Column(nullable = false, length = 80)
    private String displayName;

    @Column(nullable = false, length = 24)
    private String status = "COMING_SOON";

    @Column(nullable = false, length = 80)
    private String launchCity = "Kakinada";

    @Column(nullable = false, length = 320)
    private String bannerMessage = "";

    @Column(nullable = false, length = 240)
    private String description = "";

    @Column(nullable = false)
    private int sortOrder = 0;

    @Column(nullable = false, length = 160)
    private String updatedByEmail = "";

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getFeatureKey() { return featureKey; }
    public void setFeatureKey(String featureKey) { this.featureKey = featureKey; }

    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getLaunchCity() { return launchCity; }
    public void setLaunchCity(String launchCity) { this.launchCity = launchCity; }

    public String getBannerMessage() { return bannerMessage == null ? "" : bannerMessage; }
    public void setBannerMessage(String bannerMessage) { this.bannerMessage = bannerMessage == null ? "" : bannerMessage; }

    public String getDescription() { return description == null ? "" : description; }
    public void setDescription(String description) { this.description = description == null ? "" : description; }

    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }

    public String getUpdatedByEmail() { return updatedByEmail == null ? "" : updatedByEmail; }
    public void setUpdatedByEmail(String updatedByEmail) { this.updatedByEmail = updatedByEmail == null ? "" : updatedByEmail; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
