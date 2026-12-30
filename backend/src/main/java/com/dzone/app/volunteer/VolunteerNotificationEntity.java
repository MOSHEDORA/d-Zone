package com.dzone.app.volunteer;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "volunteer_notifications", indexes = {
        @Index(name = "idx_vn_recipient", columnList = "recipientId"),
        @Index(name = "idx_vn_request", columnList = "requestId")
})
public class VolunteerNotificationEntity {
    @Id
    @Column(length = 128)
    private String notificationId;

    @Column(nullable = false, length = 128)
    private String recipientId;

    @Column(nullable = false, length = 128)
    private String requestId;

    @Column(nullable = false, length = 32)
    private String requestType;

    @Column(nullable = false, length = 140)
    private String title;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String message = "";

    @Column(nullable = false, length = 20)
    private String urgency = "normal";

    @Column(length = 12)
    private String bloodGroupNeeded = "";

    @Column(length = 80)
    private String city = "";

    @Column(length = 100)
    private String area = "";

    @Column(length = 140)
    private String matchReason = "";

    @Column(nullable = false, length = 24)
    private String status = "unread";

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getNotificationId() { return notificationId; }
    public void setNotificationId(String notificationId) { this.notificationId = notificationId; }
    public String getRecipientId() { return recipientId; }
    public void setRecipientId(String recipientId) { this.recipientId = recipientId; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getRequestType() { return requestType; }
    public void setRequestType(String requestType) { this.requestType = requestType; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public String getUrgency() { return urgency; }
    public void setUrgency(String urgency) { this.urgency = urgency; }
    public String getBloodGroupNeeded() { return bloodGroupNeeded; }
    public void setBloodGroupNeeded(String bloodGroupNeeded) { this.bloodGroupNeeded = bloodGroupNeeded; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public String getMatchReason() { return matchReason; }
    public void setMatchReason(String matchReason) { this.matchReason = matchReason; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
