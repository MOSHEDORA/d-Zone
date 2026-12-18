package com.dzone.app.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "kirana_items")
public class KiranaItemEntity extends BaseVerticalItemEntity {
    @Column(length = 40)
    private String expiryDate = "";

    @Column(length = 80)
    private String fssaiLicense = "";

    @Column(length = 40)
    private String packUnit = "Standard";

    public String getExpiryDate() { return expiryDate == null ? "" : expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate == null ? "" : expiryDate; }
    public String getFssaiLicense() { return fssaiLicense == null ? "" : fssaiLicense; }
    public void setFssaiLicense(String fssaiLicense) { this.fssaiLicense = fssaiLicense == null ? "" : fssaiLicense; }
    public String getPackUnit() { return packUnit == null ? "Standard" : packUnit; }
    public void setPackUnit(String packUnit) { this.packUnit = packUnit == null ? "Standard" : packUnit; }
}
