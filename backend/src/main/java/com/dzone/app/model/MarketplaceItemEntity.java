package com.dzone.app.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "marketplace_other_items")
public class MarketplaceItemEntity extends BaseVerticalItemEntity {
    @Column(length = 64)
    private String department = "";

    @Column(length = 80)
    private String warrantyOrSpec = "";

    public String getDepartment() { return department == null ? "" : department; }
    public void setDepartment(String department) { this.department = department == null ? "" : department; }
    public String getWarrantyOrSpec() { return warrantyOrSpec == null ? "" : warrantyOrSpec; }
    public void setWarrantyOrSpec(String warrantyOrSpec) { this.warrantyOrSpec = warrantyOrSpec == null ? "" : warrantyOrSpec; }
}
