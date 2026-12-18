package com.dzone.app.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "medicine_items")
public class MedicineItemEntity extends BaseVerticalItemEntity {
    @Column(length = 60)
    private String batchNumber = "";

    @Column(length = 40)
    private String expiryDate = "";

    @Column(length = 60)
    private String prescriptionType = "OTC (No Prescription)";

    @Column(length = 120)
    private String composition = "";

    public String getBatchNumber() { return batchNumber == null ? "" : batchNumber; }
    public void setBatchNumber(String batchNumber) { this.batchNumber = batchNumber == null ? "" : batchNumber; }
    public String getExpiryDate() { return expiryDate == null ? "" : expiryDate; }
    public void setExpiryDate(String expiryDate) { this.expiryDate = expiryDate == null ? "" : expiryDate; }
    public String getPrescriptionType() { return prescriptionType == null ? "OTC" : prescriptionType; }
    public void setPrescriptionType(String prescriptionType) { this.prescriptionType = prescriptionType == null ? "OTC" : prescriptionType; }
    public String getComposition() { return composition == null ? "" : composition; }
    public void setComposition(String composition) { this.composition = composition == null ? "" : composition; }
}
