package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "delivery_dispatches", indexes = {
        @Index(name = "idx_dd_order", columnList = "orderId"),
        @Index(name = "idx_dd_seller", columnList = "sellerId"),
        @Index(name = "idx_dd_buyer", columnList = "buyerId")
})
public class DeliveryDispatchEntity {
    @Id
    @Column(length = 128)
    private String dispatchId;

    @Column(nullable = false, length = 32)
    private String sourceType = "marketplace";

    @Column(nullable = false, length = 128)
    private String orderId;

    @Column(nullable = false, length = 48)
    private String orderNumber;

    @Column(length = 128)
    private String returnRequestId = "";

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

    @Column(nullable = false, length = 80)
    private String pickupCity = "";

    @Column(nullable = false, length = 128)
    private String buyerId;

    @Column(nullable = false, length = 80)
    private String buyerName;

    @Column(nullable = false, length = 24)
    private String buyerPhone;

    @Column(nullable = false, length = 200)
    private String shippingAddress;

    @Column(nullable = false, length = 80)
    private String shippingCity;

    @Column(nullable = false, length = 16)
    private String shippingPostalCode;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 140)
    private String productTitle;

    @Column(nullable = false, length = 500)
    private String productImage = "";

    @Column(nullable = false, length = 240)
    private String itemSummary = "";

    @Column(nullable = false, length = 16)
    private String paymentMethod = "UPI";

    @Column(nullable = false)
    private double totalAmount;

    @Column(nullable = false, length = 32)
    private String stage = "ready_for_pickup";

    @Column(nullable = false, length = 48)
    private String trackingCode = "";

    @Column(nullable = false, length = 160)
    private String deliveryBoyEmail = "";

    @Column(nullable = false, length = 80)
    private String deliveryBoyName = "";

    @Column(length = 48)
    private String deliverySla = "";

    private Boolean sameDayDelivery = false;

    @Column(nullable = false)
    private Instant packedAt;

    private Instant pickedAt;
    private Instant takenAt;
    private Instant deliveredAt;

    @Column(nullable = false, length = 300)
    private String deliveryNote = "";

    private Double pickupLat = 0.0;
    private Double pickupLng = 0.0;
    private Double dropLat = 0.0;
    private Double dropLng = 0.0;
    private Double riderLat = 0.0;
    private Double riderLng = 0.0;
    private Double riderAccuracyMeters = 0.0;
    private Double riderSpeedKmh = 0.0;
    private Double riderHeadingDeg = 0.0;

    @Column(nullable = false, length = 32)
    private String gpsSource = "";

    @Column(columnDefinition = "TEXT")
    private String riderGpsTrailJson = "[]";

    private Integer etaMinutes = 0;
    private Instant lastLocationUpdatedAt;

    @Column(length = 24)
    private String deliveryMode = "local";

    private Double routeDistanceKm = 0.0;

    @Column(length = 48)
    private String courierPartner = "";

    @Column(length = 64)
    private String courierTrackingId = "";

    @Column(length = 120)
    private String hubName = "";

    @Column(length = 48)
    private String hubStatus = "";

    private Instant hubHandoverAt;

    @Column(length = 32)
    private String hubConnectionMode = "";

    @Column(columnDefinition = "TEXT")
    private String partnerSyncJson = "[]";

    @Column(length = 24)
    private String deliverySpeedMode = "normal";

    @Column(length = 80)
    private String deliverySlot = "";

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (packedAt == null) packedAt = now;
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getDispatchId() { return dispatchId; }
    public void setDispatchId(String dispatchId) { this.dispatchId = dispatchId; }
    public String getSourceType() { return sourceType; }
    public void setSourceType(String sourceType) { this.sourceType = sourceType; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getOrderNumber() { return orderNumber; }
    public void setOrderNumber(String orderNumber) { this.orderNumber = orderNumber; }
    public String getReturnRequestId() { return returnRequestId; }
    public void setReturnRequestId(String returnRequestId) { this.returnRequestId = returnRequestId; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getPickupCity() { return pickupCity; }
    public void setPickupCity(String pickupCity) { this.pickupCity = pickupCity; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public String getBuyerPhone() { return buyerPhone; }
    public void setBuyerPhone(String buyerPhone) { this.buyerPhone = buyerPhone; }
    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }
    public String getShippingCity() { return shippingCity; }
    public void setShippingCity(String shippingCity) { this.shippingCity = shippingCity; }
    public String getShippingPostalCode() { return shippingPostalCode; }
    public void setShippingPostalCode(String shippingPostalCode) { this.shippingPostalCode = shippingPostalCode; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductTitle() { return productTitle; }
    public void setProductTitle(String productTitle) { this.productTitle = productTitle; }
    public String getProductImage() { return productImage; }
    public void setProductImage(String productImage) { this.productImage = productImage; }
    public String getItemSummary() { return itemSummary; }
    public void setItemSummary(String itemSummary) { this.itemSummary = itemSummary; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(double totalAmount) { this.totalAmount = totalAmount; }
    public String getStage() { return stage; }
    public void setStage(String stage) { this.stage = stage; }
    public String getTrackingCode() { return trackingCode; }
    public void setTrackingCode(String trackingCode) { this.trackingCode = trackingCode; }
    public String getDeliveryBoyEmail() { return deliveryBoyEmail; }
    public void setDeliveryBoyEmail(String deliveryBoyEmail) { this.deliveryBoyEmail = deliveryBoyEmail; }
    public String getDeliveryBoyName() { return deliveryBoyName; }
    public void setDeliveryBoyName(String deliveryBoyName) { this.deliveryBoyName = deliveryBoyName; }
    public String getDeliverySla() { return deliverySla == null ? "" : deliverySla; }
    public void setDeliverySla(String deliverySla) { this.deliverySla = deliverySla == null ? "" : deliverySla; }
    public boolean isSameDayDelivery() { return Boolean.TRUE.equals(sameDayDelivery); }
    public void setSameDayDelivery(Boolean sameDayDelivery) { this.sameDayDelivery = Boolean.TRUE.equals(sameDayDelivery); }
    public Instant getPackedAt() { return packedAt; }
    public void setPackedAt(Instant packedAt) { this.packedAt = packedAt; }
    public Instant getPickedAt() { return pickedAt; }
    public void setPickedAt(Instant pickedAt) { this.pickedAt = pickedAt; }
    public Instant getTakenAt() { return takenAt; }
    public void setTakenAt(Instant takenAt) { this.takenAt = takenAt; }
    public Instant getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(Instant deliveredAt) { this.deliveredAt = deliveredAt; }
    public String getDeliveryNote() { return deliveryNote; }
    public void setDeliveryNote(String deliveryNote) { this.deliveryNote = deliveryNote; }
    public double getPickupLat() { return pickupLat == null ? 0.0 : pickupLat; }
    public void setPickupLat(Double pickupLat) { this.pickupLat = pickupLat == null ? 0.0 : pickupLat; }
    public double getPickupLng() { return pickupLng == null ? 0.0 : pickupLng; }
    public void setPickupLng(Double pickupLng) { this.pickupLng = pickupLng == null ? 0.0 : pickupLng; }
    public double getDropLat() { return dropLat == null ? 0.0 : dropLat; }
    public void setDropLat(Double dropLat) { this.dropLat = dropLat == null ? 0.0 : dropLat; }
    public double getDropLng() { return dropLng == null ? 0.0 : dropLng; }
    public void setDropLng(Double dropLng) { this.dropLng = dropLng == null ? 0.0 : dropLng; }
    public double getRiderLat() { return riderLat == null ? 0.0 : riderLat; }
    public void setRiderLat(Double riderLat) { this.riderLat = riderLat == null ? 0.0 : riderLat; }
    public double getRiderLng() { return riderLng == null ? 0.0 : riderLng; }
    public void setRiderLng(Double riderLng) { this.riderLng = riderLng == null ? 0.0 : riderLng; }
    public double getRiderAccuracyMeters() { return riderAccuracyMeters == null ? 0.0 : riderAccuracyMeters; }
    public void setRiderAccuracyMeters(Double riderAccuracyMeters) { this.riderAccuracyMeters = riderAccuracyMeters == null ? 0.0 : riderAccuracyMeters; }
    public double getRiderSpeedKmh() { return riderSpeedKmh == null ? 0.0 : riderSpeedKmh; }
    public void setRiderSpeedKmh(Double riderSpeedKmh) { this.riderSpeedKmh = riderSpeedKmh == null ? 0.0 : riderSpeedKmh; }
    public double getRiderHeadingDeg() { return riderHeadingDeg == null ? 0.0 : riderHeadingDeg; }
    public void setRiderHeadingDeg(Double riderHeadingDeg) { this.riderHeadingDeg = riderHeadingDeg == null ? 0.0 : riderHeadingDeg; }
    public String getGpsSource() { return gpsSource == null ? "" : gpsSource; }
    public void setGpsSource(String gpsSource) { this.gpsSource = gpsSource == null ? "" : gpsSource; }
    public String getRiderGpsTrailJson() { return (riderGpsTrailJson == null || riderGpsTrailJson.isBlank()) ? "[]" : riderGpsTrailJson; }
    public void setRiderGpsTrailJson(String riderGpsTrailJson) { this.riderGpsTrailJson = (riderGpsTrailJson == null || riderGpsTrailJson.isBlank()) ? "[]" : riderGpsTrailJson; }
    public int getEtaMinutes() { return etaMinutes == null ? 0 : etaMinutes; }
    public void setEtaMinutes(Integer etaMinutes) { this.etaMinutes = etaMinutes == null ? 0 : etaMinutes; }
    public Instant getLastLocationUpdatedAt() { return lastLocationUpdatedAt; }
    public void setLastLocationUpdatedAt(Instant lastLocationUpdatedAt) { this.lastLocationUpdatedAt = lastLocationUpdatedAt; }
    public String getDeliveryMode() { return (deliveryMode == null || deliveryMode.isBlank()) ? "local" : deliveryMode; }
    public void setDeliveryMode(String deliveryMode) { this.deliveryMode = (deliveryMode == null || deliveryMode.isBlank()) ? "local" : deliveryMode; }
    public double getRouteDistanceKm() { return routeDistanceKm == null ? 0.0 : routeDistanceKm; }
    public void setRouteDistanceKm(Double routeDistanceKm) { this.routeDistanceKm = routeDistanceKm == null ? 0.0 : routeDistanceKm; }
    public String getCourierPartner() { return courierPartner == null ? "" : courierPartner; }
    public void setCourierPartner(String courierPartner) { this.courierPartner = courierPartner == null ? "" : courierPartner; }
    public String getCourierTrackingId() { return courierTrackingId == null ? "" : courierTrackingId; }
    public void setCourierTrackingId(String courierTrackingId) { this.courierTrackingId = courierTrackingId == null ? "" : courierTrackingId; }
    public String getHubName() { return hubName == null ? "" : hubName; }
    public void setHubName(String hubName) { this.hubName = hubName == null ? "" : hubName; }
    public String getHubStatus() { return hubStatus == null ? "" : hubStatus; }
    public void setHubStatus(String hubStatus) { this.hubStatus = hubStatus == null ? "" : hubStatus; }
    public Instant getHubHandoverAt() { return hubHandoverAt; }
    public void setHubHandoverAt(Instant hubHandoverAt) { this.hubHandoverAt = hubHandoverAt; }
    public String getHubConnectionMode() { return hubConnectionMode == null ? "" : hubConnectionMode; }
    public void setHubConnectionMode(String hubConnectionMode) { this.hubConnectionMode = hubConnectionMode == null ? "" : hubConnectionMode; }
    public String getPartnerSyncJson() { return (partnerSyncJson == null || partnerSyncJson.isBlank()) ? "[]" : partnerSyncJson; }
    public void setPartnerSyncJson(String partnerSyncJson) { this.partnerSyncJson = (partnerSyncJson == null || partnerSyncJson.isBlank()) ? "[]" : partnerSyncJson; }
    public String getDeliverySpeedMode() { return (deliverySpeedMode == null || deliverySpeedMode.isBlank()) ? "normal" : deliverySpeedMode; }
    public void setDeliverySpeedMode(String deliverySpeedMode) { this.deliverySpeedMode = (deliverySpeedMode == null || deliverySpeedMode.isBlank()) ? "normal" : deliverySpeedMode; }
    public String getDeliverySlot() { return deliverySlot == null ? "" : deliverySlot; }
    public void setDeliverySlot(String deliverySlot) { this.deliverySlot = deliverySlot == null ? "" : deliverySlot; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
