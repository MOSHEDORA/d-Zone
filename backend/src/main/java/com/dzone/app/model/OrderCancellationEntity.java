package com.dzone.app.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "order_cancellations", indexes = {
        @Index(name = "idx_oc_order", columnList = "orderId"),
        @Index(name = "idx_oc_seller", columnList = "sellerId"),
        @Index(name = "idx_oc_buyer", columnList = "buyerId")
})
public class OrderCancellationEntity {
    @Id
    @Column(length = 128)
    private String cancellationId;

    @Column(nullable = false, length = 128)
    private String orderId;

    @Column(nullable = false, length = 32)
    private String orderNumber;

    @Column(nullable = false, length = 128)
    private String productId;

    @Column(nullable = false, length = 140)
    private String productTitle;

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 80)
    private String storeName;

    @Column(nullable = false, length = 128)
    private String buyerId;

    @Column(nullable = false, length = 80)
    private String buyerName;

    @Column(nullable = false, length = 16)
    private String cancelledBy;

    @Column(nullable = false, length = 80)
    private String reasonCategory;

    @Column(nullable = false, length = 400)
    private String reasonDetail;

    @Column(nullable = false)
    private Instant cancelledAt;

    @PrePersist
    protected void onCreate() {
        if (cancelledAt == null) cancelledAt = Instant.now();
    }

    public String getCancellationId() { return cancellationId; }
    public void setCancellationId(String cancellationId) { this.cancellationId = cancellationId; }
    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }
    public String getOrderNumber() { return orderNumber; }
    public void setOrderNumber(String orderNumber) { this.orderNumber = orderNumber; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getProductTitle() { return productTitle; }
    public void setProductTitle(String productTitle) { this.productTitle = productTitle; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public String getCancelledBy() { return cancelledBy; }
    public void setCancelledBy(String cancelledBy) { this.cancelledBy = cancelledBy; }
    public String getReasonCategory() { return reasonCategory; }
    public void setReasonCategory(String reasonCategory) { this.reasonCategory = reasonCategory; }
    public String getReasonDetail() { return reasonDetail; }
    public void setReasonDetail(String reasonDetail) { this.reasonDetail = reasonDetail; }
    public Instant getCancelledAt() { return cancelledAt; }
    public void setCancelledAt(Instant cancelledAt) { this.cancelledAt = cancelledAt; }
}
