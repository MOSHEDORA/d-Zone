package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Daily recorded price snapshot per product and store for Buyhatke-style price history tracking.
 */
@Entity
@Table(
        name = "price_history_snapshots",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_price_snapshot_prod_store_date", columnNames = {"product_id", "store", "captured_date"})
        },
        indexes = {
                @Index(name = "idx_price_hist_prod_date", columnList = "product_id,captured_date"),
                @Index(name = "idx_price_hist_captured_at", columnList = "captured_at")
        }
)
public class PriceHistorySnapshotEntity {

    @Id
    @Column(name = "snapshot_id", length = 160)
    private String snapshotId;

    @Column(name = "product_id", nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 32)
    private String store;

    @Column(nullable = false)
    private double price;

    @Column(name = "captured_date", nullable = false)
    private LocalDate capturedDate;

    @Column(name = "event_label", nullable = false, length = 80)
    private String eventLabel = "";

    @Column(nullable = false, length = 48)
    private String source = "seeded_reference";

    @Column(name = "captured_at", nullable = false)
    private Instant capturedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        capturedAt = Instant.now();
    }

    public String getSnapshotId() { return snapshotId; }
    public void setSnapshotId(String snapshotId) { this.snapshotId = snapshotId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getStore() { return store; }
    public void setStore(String store) { this.store = store; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public LocalDate getCapturedDate() { return capturedDate; }
    public void setCapturedDate(LocalDate capturedDate) { this.capturedDate = capturedDate; }
    public String getEventLabel() { return eventLabel; }
    public void setEventLabel(String eventLabel) { this.eventLabel = eventLabel; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public Instant getCapturedAt() { return capturedAt; }
    public void setCapturedAt(Instant capturedAt) { this.capturedAt = capturedAt; }
}
