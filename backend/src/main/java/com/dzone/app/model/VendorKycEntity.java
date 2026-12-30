package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "vendor_kyc", indexes = {
        @Index(name = "idx_kyc_user", columnList = "userId"),
        @Index(name = "idx_kyc_status", columnList = "status")
})
public class VendorKycEntity {
    @Id
    @Column(length = 128)
    private String kycId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 160)
    private String userEmail;

    @Column(nullable = false, length = 24)
    private String vendorRole;

    @Column(nullable = false, length = 120)
    private String businessName;

    @Column(nullable = false, length = 100)
    private String legalName;

    @Column(nullable = false, length = 40)
    private String proofType;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(nullable = false, length = 40)
    private String proofNumber = "";

    @Column(nullable = false, length = 40)
    private String proofNumberMasked = "";

    @Column(nullable = false, length = 40)
    private String secondaryProofType = "";

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(nullable = false, length = 40)
    private String secondaryProofNumber = "";

    @Column(nullable = false, length = 40)
    private String secondaryProofNumberMasked = "";

    @Column(nullable = false, length = 128)
    private String documentId;

    @Column(nullable = false, length = 180)
    private String documentFileName;

    @Column(nullable = false, length = 80)
    private String documentMimeType;

    @Column(nullable = false)
    private int documentSizeBytes;

    @Column(nullable = false, length = 24)
    private String status = "pending_review";

    @Column(nullable = false, length = 500)
    private String reviewNote = "";

    @Column(nullable = false, length = 160)
    private String reviewedByEmail = "";

    private Instant reviewedAt;

    @Column(nullable = false)
    private Instant submittedAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (submittedAt == null) submittedAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getKycId() { return kycId; }
    public void setKycId(String kycId) { this.kycId = kycId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }
    public String getVendorRole() { return vendorRole; }
    public void setVendorRole(String vendorRole) { this.vendorRole = vendorRole; }
    public String getBusinessName() { return businessName; }
    public void setBusinessName(String businessName) { this.businessName = businessName; }
    public String getLegalName() { return legalName; }
    public void setLegalName(String legalName) { this.legalName = legalName; }
    public String getProofType() { return proofType; }
    public void setProofType(String proofType) { this.proofType = proofType; }
    public String getProofNumber() { return proofNumber; }
    public void setProofNumber(String proofNumber) { this.proofNumber = proofNumber; }
    public String getProofNumberMasked() { return proofNumberMasked; }
    public void setProofNumberMasked(String proofNumberMasked) { this.proofNumberMasked = proofNumberMasked; }
    public String getSecondaryProofType() { return secondaryProofType; }
    public void setSecondaryProofType(String secondaryProofType) { this.secondaryProofType = secondaryProofType; }
    public String getSecondaryProofNumber() { return secondaryProofNumber; }
    public void setSecondaryProofNumber(String secondaryProofNumber) { this.secondaryProofNumber = secondaryProofNumber; }
    public String getSecondaryProofNumberMasked() { return secondaryProofNumberMasked; }
    public void setSecondaryProofNumberMasked(String secondaryProofNumberMasked) { this.secondaryProofNumberMasked = secondaryProofNumberMasked; }
    public String getDocumentId() { return documentId; }
    public void setDocumentId(String documentId) { this.documentId = documentId; }
    public String getDocumentFileName() { return documentFileName; }
    public void setDocumentFileName(String documentFileName) { this.documentFileName = documentFileName; }
    public String getDocumentMimeType() { return documentMimeType; }
    public void setDocumentMimeType(String documentMimeType) { this.documentMimeType = documentMimeType; }
    public int getDocumentSizeBytes() { return documentSizeBytes; }
    public void setDocumentSizeBytes(int documentSizeBytes) { this.documentSizeBytes = documentSizeBytes; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String reviewNote) { this.reviewNote = reviewNote; }
    public String getReviewedByEmail() { return reviewedByEmail; }
    public void setReviewedByEmail(String reviewedByEmail) { this.reviewedByEmail = reviewedByEmail; }
    public Instant getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Instant reviewedAt) { this.reviewedAt = reviewedAt; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
