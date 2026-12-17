package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "admin_records")
public class AdminRecordEntity {
    @Id
    @Column(length = 160)
    private String email;

    @Column(length = 128)
    private String uid = "";

    @Column(nullable = false)
    private boolean primaryAdmin = false;

    @Column(nullable = false)
    private Instant grantedAt;

    @PrePersist
    protected void onCreate() {
        if (grantedAt == null) grantedAt = Instant.now();
    }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getUid() { return uid; }
    public void setUid(String uid) { this.uid = uid; }
    public boolean isPrimaryAdmin() { return primaryAdmin; }
    public void setPrimaryAdmin(boolean primaryAdmin) { this.primaryAdmin = primaryAdmin; }
    public Instant getGrantedAt() { return grantedAt; }
    public void setGrantedAt(Instant grantedAt) { this.grantedAt = grantedAt; }
}
