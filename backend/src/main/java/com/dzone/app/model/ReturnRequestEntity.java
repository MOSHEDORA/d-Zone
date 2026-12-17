package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "return_requests", indexes = {
        @Index(name = "idx_rr_buyer", columnList = "buyerId"),
        @Index(name = "idx_rr_seller", columnList = "sellerId")
})
public class ReturnRequestEntity {
    @Id
    @Column(length = 128)
    private String requestId;

    @Column(nullable = false, length = 32)
    private String requestNumber;

    @Column(nullable = false, length = 20)
    private String type;

    @Column(nullable = false, length = 20)
    private String orderSource;

    @Column(nullable = false, length = 128)
    private String orderId;

    @Column(nullable = false, length = 32)
    private String orderNumber;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 140)
    private String productTitle;

    @Column(nullable = false, length = 500)
    private String productImage = "";

    @Column(nullable = false, length = 32)
    private String size = "";

    @Column(nullable = false, length = 32)
    private String replacementSize = "";

    @Column(nullable = false)
    private int quantity;

    @Column(nullable = false)
    private double refundAmount;

    @Column(nullable = false, length = 40)
    private String refundMethod = "";

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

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

    @Column(nullable = false, length = 80)
    private String reasonCategory;

    @Column(nullable = false, length = 500)
    private String reasonDetail;

    @Column(nullable = false, length = 32)
    private String status = "requested";

    @Column(nullable = false, length = 400)
    private String resolutionNote = "";

    @Column(nullable = false, length = 128)
    private String dispatchId = "";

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

    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getRequestNumber() { return requestNumber; }
    public void setRequestNumber(String requestNumber) { this.requestNumber = requestNumber; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getOrderSource() { return orderSource; }
    public void setOrderSource(String orderSource) { this.orderSource = orderSource; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getOrderNumber() { return orderNumber; }
    public void setOrderNumber(String orderNumber) { this.orderNumber = orderNumber; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductTitle() { return productTitle; }
    public void setProductTitle(String productTitle) { this.productTitle = productTitle; }
    public String getProductImage() { return productImage; }
    public void setProductImage(String productImage) { this.productImage = productImage; }
    public String getSize() { return size; }
    public void setSize(String size) { this.size = size; }
    public String getReplacementSize() { return replacementSize; }
    public void setReplacementSize(String replacementSize) { this.replacementSize = replacementSize; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
    public double getRefundAmount() { return refundAmount; }
    public void setRefundAmount(double refundAmount) { this.refundAmount = refundAmount; }
    public String getRefundMethod() { return refundMethod; }
    public void setRefundMethod(String refundMethod) { this.refundMethod = refundMethod; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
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
    public String getReasonCategory() { return reasonCategory; }
    public void setReasonCategory(String reasonCategory) { this.reasonCategory = reasonCategory; }
    public String getReasonDetail() { return reasonDetail; }
    public void setReasonDetail(String reasonDetail) { this.reasonDetail = reasonDetail; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getResolutionNote() { return resolutionNote; }
    public void setResolutionNote(String resolutionNote) { this.resolutionNote = resolutionNote; }
    public String getDispatchId() { return dispatchId; }
    public void setDispatchId(String dispatchId) { this.dispatchId = dispatchId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
