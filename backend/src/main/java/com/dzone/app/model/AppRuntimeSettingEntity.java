package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Encrypted Admin-managed runtime environment variable / API key override.
 * Values are encrypted at rest with AES-256-GCM before storage so plaintext
 * secrets are never written to the database.
 */
@Entity
@Table(name = "app_runtime_settings")
public class AppRuntimeSettingEntity {

    @Id
    @Column(name = "env_key", length = 80)
    private String envKey;

    @Column(name = "encrypted_value", nullable = false, columnDefinition = "TEXT")
    private String encryptedValue = "";

    @Column(name = "is_secret", nullable = false)
    private boolean isSecret = true;

    @Column(name = "category", nullable = false, length = 40)
    private String category = "custom";

    @Column(name = "updated_by_email", nullable = false, length = 160)
    private String updatedByEmail = "";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        updatedAt = Instant.now();
    }

    public String getEnvKey() { return envKey; }
    public void setEnvKey(String envKey) { this.envKey = envKey; }

    public String getEncryptedValue() { return encryptedValue == null ? "" : encryptedValue; }
    public void setEncryptedValue(String encryptedValue) { this.encryptedValue = encryptedValue == null ? "" : encryptedValue; }

    public boolean isSecret() { return isSecret; }
    public void setSecret(boolean secret) { isSecret = secret; }

    public String getCategory() { return category == null ? "custom" : category; }
    public void setCategory(String category) { this.category = category == null ? "custom" : category; }

    public String getUpdatedByEmail() { return updatedByEmail == null ? "" : updatedByEmail; }
    public void setUpdatedByEmail(String updatedByEmail) { this.updatedByEmail = updatedByEmail == null ? "" : updatedByEmail; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
