package com.dzone.app.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "service_region_config")
public class ServiceRegionConfigEntity {

    @Id
    @Column(length = 48)
    private String configId = "default";

    @Column(nullable = false)
    private boolean restrictToConfiguredRegions = true;

    @Column
    private Boolean allowIntercityOrders = Boolean.FALSE;

    @Column(columnDefinition = "TEXT")
    private String activeCitiesCsv = "Bengaluru";

    @Column(columnDefinition = "TEXT")
    private String activePincodePrefixesCsv = "";

    @Column(length = 320)
    private String outOfAreaMessage = "";

    @Column(length = 160)
    private String updatedByEmail = "";

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getConfigId() { return configId; }
    public void setConfigId(String configId) { this.configId = configId; }

    public boolean isRestrictToConfiguredRegions() { return restrictToConfiguredRegions; }
    public void setRestrictToConfiguredRegions(boolean restrictToConfiguredRegions) {
        this.restrictToConfiguredRegions = restrictToConfiguredRegions;
    }

    public boolean isAllowIntercityOrders() { return Boolean.TRUE.equals(allowIntercityOrders); }
    public void setAllowIntercityOrders(Boolean allowIntercityOrders) {
        this.allowIntercityOrders = Boolean.TRUE.equals(allowIntercityOrders);
    }

    public String getActiveCitiesCsv() { return activeCitiesCsv == null ? "" : activeCitiesCsv; }
    public void setActiveCitiesCsv(String activeCitiesCsv) {
        this.activeCitiesCsv = activeCitiesCsv == null ? "" : activeCitiesCsv;
    }

    public String getActivePincodePrefixesCsv() {
        return activePincodePrefixesCsv == null ? "" : activePincodePrefixesCsv;
    }
    public void setActivePincodePrefixesCsv(String activePincodePrefixesCsv) {
        this.activePincodePrefixesCsv = activePincodePrefixesCsv == null ? "" : activePincodePrefixesCsv;
    }

    public String getOutOfAreaMessage() { return outOfAreaMessage == null ? "" : outOfAreaMessage; }
    public void setOutOfAreaMessage(String outOfAreaMessage) {
        this.outOfAreaMessage = outOfAreaMessage == null ? "" : outOfAreaMessage;
    }

    public String getUpdatedByEmail() { return updatedByEmail == null ? "" : updatedByEmail; }
    public void setUpdatedByEmail(String updatedByEmail) {
        this.updatedByEmail = updatedByEmail == null ? "" : updatedByEmail;
    }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
