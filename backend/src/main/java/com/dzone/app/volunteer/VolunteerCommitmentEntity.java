package com.dzone.app.volunteer;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "volunteer_commitments", uniqueConstraints = {
        @UniqueConstraint(name = "uk_vc_req_vol", columnNames = {"requestId", "volunteerId"})
})
public class VolunteerCommitmentEntity {
    @Id
    @Column(length = 128)
    private String commitmentId;

    @Column(nullable = false, length = 128)
    private String requestId;

    @Column(nullable = false, length = 128)
    private String volunteerId;

    @Column(nullable = false, length = 100)
    private String volunteerName;

    @Column(nullable = false, length = 32)
    private String volunteerPhone = "";

    @Column(length = 12)
    private String volunteerBloodGroup = "";

    @Column(nullable = false, length = 300)
    private String roleNote = "";

    @Column(nullable = false, length = 24)
    private String status = "joined";

    private int mealsContributed = 0;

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

    public String getCommitmentId() { return commitmentId; }
    public void setCommitmentId(String commitmentId) { this.commitmentId = commitmentId; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getVolunteerId() { return volunteerId; }
    public void setVolunteerId(String volunteerId) { this.volunteerId = volunteerId; }
    public String getVolunteerName() { return volunteerName; }
    public void setVolunteerName(String volunteerName) { this.volunteerName = volunteerName; }
    public String getVolunteerPhone() { return volunteerPhone; }
    public void setVolunteerPhone(String volunteerPhone) { this.volunteerPhone = volunteerPhone; }
    public String getVolunteerBloodGroup() { return volunteerBloodGroup; }
    public void setVolunteerBloodGroup(String volunteerBloodGroup) { this.volunteerBloodGroup = volunteerBloodGroup; }
    public String getRoleNote() { return roleNote; }
    public void setRoleNote(String roleNote) { this.roleNote = roleNote; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getMealsContributed() { return mealsContributed; }
    public void setMealsContributed(int mealsContributed) { this.mealsContributed = mealsContributed; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
