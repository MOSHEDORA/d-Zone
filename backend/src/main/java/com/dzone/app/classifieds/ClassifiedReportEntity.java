package com.dzone.app.classifieds;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "classified_reports", indexes = {
        @Index(name = "idx_cls_rep_listing", columnList = "listingId")
})
public class ClassifiedReportEntity {
    @Id
    @Column(length = 128)
    private String reportId;

    @Column(nullable = false, length = 128)
    private String listingId;

    @Column(nullable = false, length = 128)
    private String reporterId;

    @Column(nullable = false, length = 64)
    private String reason;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String details = "";

    @Column(nullable = false, length = 24)
    private String status = "open";

    @Column(nullable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getReportId() { return reportId; }
    public void setReportId(String reportId) { this.reportId = reportId; }
    public String getListingId() { return listingId; }
    public void setListingId(String listingId) { this.listingId = listingId; }
    public String getReporterId() { return reporterId; }
    public void setReporterId(String reporterId) { this.reporterId = reporterId; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getDetails() { return details; }
    public void setDetails(String details) { this.details = details; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
