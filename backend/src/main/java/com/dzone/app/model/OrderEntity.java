package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "orders", indexes = {
        @Index(name = "idx_orders_buyer", columnList = "buyerId"),
        @Index(name = "idx_orders_seller", columnList = "sellerId"),
        @Index(name = "idx_orders_status", columnList = "status")
})
public class OrderEntity {
    @Id
    @Column(length = 128)
    private String orderId;

    @Column(nullable = false, length = 24)
    private String orderNumber;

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
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 120)
    private String productTitle;

    @Column(nullable = false, length = 500)
    private String productImage;

    @Column(nullable = false, length = 32)
    private String size;

    @Column(nullable = false)
    private int quantity;

    @Column(nullable = false)
    private double unitPrice;

    @Column(nullable = false)
    private double totalAmount;

    @Column(nullable = false)
    private double platformFee;

    @Column(nullable = false)
    private double sellerNetAmount;

    @Column(nullable = false, length = 16)
    private String paymentMethod;

    @Column(nullable = false, length = 24)
    private String status = "placed";

    @Column(nullable = false, length = 40)
    private String trackingCode = "";

    @Column(length = 48)
    private String deliverySla = "";

    private Boolean sameDayDelivery = false;

    @Column(length = 32)
    private String couponCode = "";

    private Double couponDiscount = 0.0;

    private Integer loyaltyPointsRedeemed = 0;

    private Integer loyaltyPointsEarned = 0;

    @Column(length = 24)
    private String deliverySpeedMode = "normal";

    @Column(length = 80)
    private String deliverySlot = "";

    private Double commissionRate;

    @Column(length = 128)
    private String idempotencyKey;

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

    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getOrderNumber() { return orderNumber; }
    public void setOrderNumber(String orderNumber) { this.orderNumber = orderNumber; }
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
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductTitle() { return productTitle; }
    public void setProductTitle(String productTitle) { this.productTitle = productTitle; }
    public String getProductImage() { return productImage; }
    public void setProductImage(String productImage) { this.productImage = productImage; }
    public String getSize() { return size; }
    public void setSize(String size) { this.size = size; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
    public double getUnitPrice() { return unitPrice; }
    public void setUnitPrice(double unitPrice) { this.unitPrice = unitPrice; }
    public double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(double totalAmount) { this.totalAmount = totalAmount; }
    public double getPlatformFee() { return platformFee; }
    public void setPlatformFee(double platformFee) { this.platformFee = platformFee; }
    public double getSellerNetAmount() { return sellerNetAmount; }
    public void setSellerNetAmount(double sellerNetAmount) { this.sellerNetAmount = sellerNetAmount; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getTrackingCode() { return trackingCode; }
    public void setTrackingCode(String trackingCode) { this.trackingCode = trackingCode; }
    public String getDeliverySla() { return deliverySla == null ? "" : deliverySla; }
    public void setDeliverySla(String deliverySla) { this.deliverySla = deliverySla == null ? "" : deliverySla; }
    public boolean isSameDayDelivery() { return Boolean.TRUE.equals(sameDayDelivery); }
    public void setSameDayDelivery(Boolean sameDayDelivery) { this.sameDayDelivery = Boolean.TRUE.equals(sameDayDelivery); }
    public String getCouponCode() { return couponCode == null ? "" : couponCode; }
    public void setCouponCode(String couponCode) { this.couponCode = couponCode == null ? "" : couponCode; }
    public double getCouponDiscount() { return couponDiscount == null ? 0.0 : couponDiscount; }
    public void setCouponDiscount(Double couponDiscount) { this.couponDiscount = couponDiscount == null ? 0.0 : couponDiscount; }
    public int getLoyaltyPointsRedeemed() { return loyaltyPointsRedeemed == null ? 0 : loyaltyPointsRedeemed; }
    public void setLoyaltyPointsRedeemed(Integer loyaltyPointsRedeemed) { this.loyaltyPointsRedeemed = loyaltyPointsRedeemed == null ? 0 : loyaltyPointsRedeemed; }
    public int getLoyaltyPointsEarned() { return loyaltyPointsEarned == null ? 0 : loyaltyPointsEarned; }
    public void setLoyaltyPointsEarned(Integer loyaltyPointsEarned) { this.loyaltyPointsEarned = loyaltyPointsEarned == null ? 0 : loyaltyPointsEarned; }
    public String getDeliverySpeedMode() { return (deliverySpeedMode == null || deliverySpeedMode.isBlank()) ? "normal" : deliverySpeedMode; }
    public void setDeliverySpeedMode(String deliverySpeedMode) { this.deliverySpeedMode = (deliverySpeedMode == null || deliverySpeedMode.isBlank()) ? "normal" : deliverySpeedMode; }
    public String getDeliverySlot() { return deliverySlot == null ? "" : deliverySlot; }
    public void setDeliverySlot(String deliverySlot) { this.deliverySlot = deliverySlot == null ? "" : deliverySlot; }
    public Double getCommissionRate() { return commissionRate; }
    public void setCommissionRate(Double commissionRate) { this.commissionRate = commissionRate; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
