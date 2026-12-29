package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Stores ONLY safe masked card metadata (brand, last4 digits, expiry, cardholder name).
 * Full card numbers (PAN) and CVV codes are NEVER stored.
 */
@Entity
@Table(name = "saved_cards", indexes = {
        @Index(name = "idx_saved_card_user", columnList = "userId")
})
public class SavedCardEntity {
    @Id
    @Column(length = 128)
    private String cardId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 60)
    private String label = "";

    @Column(nullable = false, length = 120)
    private String cardholderName = "";

    @Column(nullable = false, length = 32)
    private String brand = "Card";

    @Column(nullable = false, length = 4)
    private String last4 = "";

    @Column(nullable = false)
    private int expiryMonth = 1;

    @Column(nullable = false)
    private int expiryYear = 2028;

    @Column(nullable = false)
    private boolean isDefault = false;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Column(nullable = false)
    private Instant lastUsedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (lastUsedAt == null) lastUsedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getCardId() { return cardId; }
    public void setCardId(String cardId) { this.cardId = cardId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getCardholderName() { return cardholderName; }
    public void setCardholderName(String cardholderName) { this.cardholderName = cardholderName; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getLast4() { return last4; }
    public void setLast4(String last4) { this.last4 = last4; }
    public int getExpiryMonth() { return expiryMonth; }
    public void setExpiryMonth(int expiryMonth) { this.expiryMonth = expiryMonth; }
    public int getExpiryYear() { return expiryYear; }
    public void setExpiryYear(int expiryYear) { this.expiryYear = expiryYear; }
    public boolean isDefault() { return isDefault; }
    public void setDefault(boolean aDefault) { isDefault = aDefault; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Instant getLastUsedAt() { return lastUsedAt; }
    public void setLastUsedAt(Instant lastUsedAt) { this.lastUsedAt = lastUsedAt; }
}
