package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "support_tickets", indexes = {
        @Index(name = "idx_st_customer", columnList = "customerId"),
        @Index(name = "idx_st_status", columnList = "status")
})
public class SupportTicketEntity {
    @Id
    @Column(length = 128)
    private String ticketId;

    @Column(nullable = false, length = 32)
    private String ticketNumber;

    @Column(nullable = false, length = 128)
    private String customerId;

    @Column(nullable = false, length = 80)
    private String customerName;

    @Column(nullable = false, length = 160)
    private String customerEmail;

    @Column(nullable = false, length = 24)
    private String customerPhone = "";

    @Column(nullable = false, length = 80)
    private String category;

    @Column(nullable = false, length = 20)
    private String priority;

    @Column(nullable = false, length = 32)
    private String status = "open";

    @Column(nullable = false, length = 140)
    private String subject;

    @Column(nullable = false, length = 2000)
    private String description;

    @Column(nullable = false, length = 32)
    private String referenceType = "none";

    @Column(nullable = false, length = 128)
    private String referenceId = "";

    @Column(nullable = false, length = 140)
    private String referenceLabel = "";

    @Column(nullable = false, length = 24)
    private String createdByRole = "customer";

    @Column(nullable = false, length = 160)
    private String assignedToEmail = "";

    @Column(nullable = false, length = 80)
    private String assignedToName = "";

    @Column(nullable = false)
    private Instant firstResponseDueAt;

    private Instant firstRespondedAt;

    @Column(nullable = false)
    private Instant resolutionDueAt;

    private Instant resolvedAt;

    private Instant closedAt;

    @Column(nullable = false, length = 400)
    private String slaBreachReason = "";

    @Column(nullable = false, length = 400)
    private String escalationReason = "";

    @Column(nullable = false, length = 1000)
    private String resolutionSummary = "";

    @Column(nullable = false)
    private int reopenCount = 0;

    private Integer customerRating;

    @Column(nullable = false, length = 500)
    private String customerFeedback = "";

    @Column(length = 24)
    private String orderDesk = "general";

    @Column(length = 80)
    private String routedDeskLabel = "";

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<Map<String, Object>> attachments = new ArrayList<>();

    @Convert(converter = JsonConverters.ObjectMapConverter.class)
    @Column(columnDefinition = "TEXT")
    private Map<String, Object> deliveryDetails;

    @Convert(converter = JsonConverters.ObjectMapConverter.class)
    @Column(columnDefinition = "TEXT")
    private Map<String, Object> callConfirmation;

    @Column(length = 128)
    private String assistedOrderId;

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<Map<String, Object>> messages = new ArrayList<>();

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT", nullable = false)
    private List<Map<String, Object>> auditLog = new ArrayList<>();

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

    public String getTicketId() { return ticketId; }
    public void setTicketId(String ticketId) { this.ticketId = ticketId; }
    public String getTicketNumber() { return ticketNumber; }
    public void setTicketNumber(String ticketNumber) { this.ticketNumber = ticketNumber; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getReferenceType() { return referenceType; }
    public void setReferenceType(String referenceType) { this.referenceType = referenceType; }
    public String getReferenceId() { return referenceId; }
    public void setReferenceId(String referenceId) { this.referenceId = referenceId; }
    public String getReferenceLabel() { return referenceLabel; }
    public void setReferenceLabel(String referenceLabel) { this.referenceLabel = referenceLabel; }
    public String getCreatedByRole() { return createdByRole; }
    public void setCreatedByRole(String createdByRole) { this.createdByRole = createdByRole; }
    public String getAssignedToEmail() { return assignedToEmail; }
    public void setAssignedToEmail(String assignedToEmail) { this.assignedToEmail = assignedToEmail; }
    public String getAssignedToName() { return assignedToName; }
    public void setAssignedToName(String assignedToName) { this.assignedToName = assignedToName; }
    public Instant getFirstResponseDueAt() { return firstResponseDueAt; }
    public void setFirstResponseDueAt(Instant firstResponseDueAt) { this.firstResponseDueAt = firstResponseDueAt; }
    public Instant getFirstRespondedAt() { return firstRespondedAt; }
    public void setFirstRespondedAt(Instant firstRespondedAt) { this.firstRespondedAt = firstRespondedAt; }
    public Instant getResolutionDueAt() { return resolutionDueAt; }
    public void setResolutionDueAt(Instant resolutionDueAt) { this.resolutionDueAt = resolutionDueAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }
    public String getSlaBreachReason() { return slaBreachReason; }
    public void setSlaBreachReason(String slaBreachReason) { this.slaBreachReason = slaBreachReason; }
    public String getEscalationReason() { return escalationReason; }
    public void setEscalationReason(String escalationReason) { this.escalationReason = escalationReason; }
    public String getResolutionSummary() { return resolutionSummary; }
    public void setResolutionSummary(String resolutionSummary) { this.resolutionSummary = resolutionSummary; }
    public int getReopenCount() { return reopenCount; }
    public void setReopenCount(int reopenCount) { this.reopenCount = reopenCount; }
    public Integer getCustomerRating() { return customerRating; }
    public void setCustomerRating(Integer customerRating) { this.customerRating = customerRating; }
    public String getCustomerFeedback() { return customerFeedback; }
    public void setCustomerFeedback(String customerFeedback) { this.customerFeedback = customerFeedback; }
    public String getOrderDesk() { return orderDesk; }
    public void setOrderDesk(String orderDesk) { this.orderDesk = orderDesk; }
    public String getRoutedDeskLabel() { return routedDeskLabel; }
    public void setRoutedDeskLabel(String routedDeskLabel) { this.routedDeskLabel = routedDeskLabel; }
    public List<Map<String, Object>> getAttachments() { return attachments; }
    public void setAttachments(List<Map<String, Object>> attachments) { this.attachments = attachments; }
    public Map<String, Object> getDeliveryDetails() { return deliveryDetails; }
    public void setDeliveryDetails(Map<String, Object> deliveryDetails) { this.deliveryDetails = deliveryDetails; }
    public Map<String, Object> getCallConfirmation() { return callConfirmation; }
    public void setCallConfirmation(Map<String, Object> callConfirmation) { this.callConfirmation = callConfirmation; }
    public String getAssistedOrderId() { return assistedOrderId; }
    public void setAssistedOrderId(String assistedOrderId) { this.assistedOrderId = assistedOrderId; }
    public List<Map<String, Object>> getMessages() { return messages; }
    public void setMessages(List<Map<String, Object>> messages) { this.messages = messages; }
    public List<Map<String, Object>> getAuditLog() { return auditLog; }
    public void setAuditLog(List<Map<String, Object>> auditLog) { this.auditLog = auditLog; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
