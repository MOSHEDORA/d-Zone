package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_email", columnList = "email", unique = true)
})
public class AppUserEntity {
    @Id
    @Column(length = 128)
    private String uid;

    @Column(nullable = false, length = 80)
    private String displayName;

    @Column(nullable = false, unique = true, length = 160)
    private String email;

    @Column(length = 255)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private String passwordHash;

    @Column(nullable = false, length = 24)
    private String phone = "";

    @Column(nullable = false, length = 200)
    private String addressLine = "";

    @Column(nullable = false, length = 80)
    private String city = "";

    @Column(nullable = false, length = 16)
    private String postalCode = "";

    @Column(nullable = false, length = 20)
    private String accountMode = "buyer";

    @Column(nullable = false)
    private boolean emailVerified = true;

    private Integer loyaltyPoints = 50;

    @Column(length = 20)
    private String status = "active";

    private Instant deactivatedAt;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (status == null || status.isBlank()) status = "active";
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
        if (status == null || status.isBlank()) status = "active";
    }

    public String getUid() { return uid; }
    public void setUid(String uid) { this.uid = uid; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getAddressLine() { return addressLine; }
    public void setAddressLine(String addressLine) { this.addressLine = addressLine; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public String getAccountMode() { return accountMode; }
    public void setAccountMode(String accountMode) { this.accountMode = accountMode; }
    public boolean isEmailVerified() { return emailVerified; }
    public void setEmailVerified(boolean emailVerified) { this.emailVerified = emailVerified; }
    public int getLoyaltyPoints() { return loyaltyPoints == null ? 50 : Math.max(0, loyaltyPoints); }
    public void setLoyaltyPoints(Integer loyaltyPoints) { this.loyaltyPoints = loyaltyPoints == null ? 0 : Math.max(0, loyaltyPoints); }
    public String getStatus() { return (status == null || status.isBlank()) ? "active" : status; }
    public void setStatus(String status) { this.status = (status == null || status.isBlank()) ? "active" : status.trim().toLowerCase(); }
    public Instant getDeactivatedAt() { return deactivatedAt; }
    public void setDeactivatedAt(Instant deactivatedAt) { this.deactivatedAt = deactivatedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
