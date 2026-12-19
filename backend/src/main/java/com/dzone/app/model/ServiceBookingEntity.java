package com.dzone.app.model;

import com.dzone.app.model.converter.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "service_bookings", indexes = {
        @Index(name = "idx_sb_buyer", columnList = "buyerId"),
        @Index(name = "idx_sb_provider", columnList = "assignedProviderId")
})
public class ServiceBookingEntity {
    @Id
    @Column(length = 128)
    private String bookingId;

    @Column(nullable = false, length = 24)
    private String bookingNumber;

    @Column(nullable = false, length = 128)
    private String buyerId;

    @Column(nullable = false, length = 80)
    private String buyerName;

    @Column(nullable = false, length = 24)
    private String buyerPhone;

    @Column(nullable = false, length = 200)
    private String serviceAddress;

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false, length = 80)
    private String cityKey;

    @Column(nullable = false, length = 16)
    private String postalCode;

    @Column(nullable = false, length = 6)
    private String pinPrefix;

    @Column(nullable = false)
    private double lat;

    @Column(nullable = false)
    private double lng;

    @Column(nullable = false)
    private boolean hasCoords;

    @Column(nullable = false, length = 80)
    private String category;

    @Column(nullable = false, length = 120)
    private String serviceTitle;

    @Column(nullable = false, length = 128)
    private String packageId;

    @Column(nullable = false)
    private int durationMins;

    @Column(nullable = false)
    private double price;

    @Column(nullable = false)
    private double platformFee;

    @Column(nullable = false)
    private double providerNetAmount;

    private Double visitingCharge = 0.0;

    private Double serviceCharge = 0.0;

    private Double estimatedTotalMin = 0.0;

    private Double estimatedTotalMax = 0.0;

    private Double quotedEstimateAmount = 0.0;

    @Column(length = 400)
    private String quotedBreakdownNote = "";

    @Column(length = 24)
    private String estimateStatus = "initial";

    @Column(nullable = false, length = 16)
    private String paymentMethod;

    @Column(nullable = false, length = 20)
    private String scheduledDate;

    @Column(nullable = false, length = 40)
    private String scheduledSlot;

    @Column(nullable = false, length = 240)
    private String notes = "";

    @Column(nullable = false, length = 24)
    private String status = "searching";

    @Column(nullable = false, length = 128)
    private String assignedProviderId = "";

    @Column(nullable = false, length = 80)
    private String assignedBusinessName = "";

    @Column(nullable = false, length = 4)
    private String completionOtp;

    @Column(nullable = false)
    private int notifiedCount = 0;

    @Convert(converter = JsonConverters.ObjectListConverter.class)
    @Column(columnDefinition = "TEXT")
    private List<Map<String, Object>> selectedTasks = new ArrayList<>();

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

    public String getBookingId() { return bookingId; }
    public void setBookingId(String bookingId) { this.bookingId = bookingId; }
    public String getBookingNumber() { return bookingNumber; }
    public void setBookingNumber(String bookingNumber) { this.bookingNumber = bookingNumber; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public String getBuyerPhone() { return buyerPhone; }
    public void setBuyerPhone(String buyerPhone) { this.buyerPhone = buyerPhone; }
    public String getServiceAddress() { return serviceAddress; }
    public void setServiceAddress(String serviceAddress) { this.serviceAddress = serviceAddress; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getCityKey() { return cityKey; }
    public void setCityKey(String cityKey) { this.cityKey = cityKey; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public String getPinPrefix() { return pinPrefix; }
    public void setPinPrefix(String pinPrefix) { this.pinPrefix = pinPrefix; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public boolean isHasCoords() { return hasCoords; }
    public void setHasCoords(boolean hasCoords) { this.hasCoords = hasCoords; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getServiceTitle() { return serviceTitle; }
    public void setServiceTitle(String serviceTitle) { this.serviceTitle = serviceTitle; }
    public String getPackageId() { return packageId; }
    public void setPackageId(String packageId) { this.packageId = packageId; }
    public int getDurationMins() { return durationMins; }
    public void setDurationMins(int durationMins) { this.durationMins = durationMins; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public double getPlatformFee() { return platformFee; }
    public void setPlatformFee(double platformFee) { this.platformFee = platformFee; }
    public double getProviderNetAmount() { return providerNetAmount; }
    public void setProviderNetAmount(double providerNetAmount) { this.providerNetAmount = providerNetAmount; }
    public double getVisitingCharge() { return visitingCharge == null ? 0.0 : visitingCharge; }
    public void setVisitingCharge(Double visitingCharge) { this.visitingCharge = visitingCharge == null ? 0.0 : visitingCharge; }
    public double getServiceCharge() { return serviceCharge == null ? 0.0 : serviceCharge; }
    public void setServiceCharge(Double serviceCharge) { this.serviceCharge = serviceCharge == null ? 0.0 : serviceCharge; }
    public double getEstimatedTotalMin() { return estimatedTotalMin == null ? 0.0 : estimatedTotalMin; }
    public void setEstimatedTotalMin(Double estimatedTotalMin) { this.estimatedTotalMin = estimatedTotalMin == null ? 0.0 : estimatedTotalMin; }
    public double getEstimatedTotalMax() { return estimatedTotalMax == null ? 0.0 : estimatedTotalMax; }
    public void setEstimatedTotalMax(Double estimatedTotalMax) { this.estimatedTotalMax = estimatedTotalMax == null ? 0.0 : estimatedTotalMax; }
    public double getQuotedEstimateAmount() { return quotedEstimateAmount == null ? 0.0 : quotedEstimateAmount; }
    public void setQuotedEstimateAmount(Double quotedEstimateAmount) { this.quotedEstimateAmount = quotedEstimateAmount == null ? 0.0 : quotedEstimateAmount; }
    public String getQuotedBreakdownNote() { return quotedBreakdownNote == null ? "" : quotedBreakdownNote; }
    public void setQuotedBreakdownNote(String quotedBreakdownNote) { this.quotedBreakdownNote = quotedBreakdownNote; }
    public String getEstimateStatus() { return estimateStatus == null || estimateStatus.isBlank() ? "initial" : estimateStatus; }
    public void setEstimateStatus(String estimateStatus) { this.estimateStatus = estimateStatus; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getScheduledDate() { return scheduledDate; }
    public void setScheduledDate(String scheduledDate) { this.scheduledDate = scheduledDate; }
    public String getScheduledSlot() { return scheduledSlot; }
    public void setScheduledSlot(String scheduledSlot) { this.scheduledSlot = scheduledSlot; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getAssignedProviderId() { return assignedProviderId; }
    public void setAssignedProviderId(String assignedProviderId) { this.assignedProviderId = assignedProviderId; }
    public String getAssignedBusinessName() { return assignedBusinessName; }
    public List<Map<String, Object>> getSelectedTasks() { return selectedTasks == null ? List.of() : selectedTasks; }
    public void setSelectedTasks(List<Map<String, Object>> selectedTasks) { this.selectedTasks = selectedTasks == null ? new ArrayList<>() : selectedTasks; }
    public void setAssignedBusinessName(String assignedBusinessName) { this.assignedBusinessName = assignedBusinessName; }
    public String getCompletionOtp() { return completionOtp; }
    public void setCompletionOtp(String completionOtp) { this.completionOtp = completionOtp; }
    public int getNotifiedCount() { return notifiedCount; }
    public void setNotifiedCount(int notifiedCount) { this.notifiedCount = notifiedCount; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
