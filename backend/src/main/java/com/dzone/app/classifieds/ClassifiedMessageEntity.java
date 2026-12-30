package com.dzone.app.classifieds;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "classified_messages", indexes = {
        @Index(name = "idx_cls_msg_thread", columnList = "threadId"),
        @Index(name = "idx_cls_msg_seller", columnList = "sellerId"),
        @Index(name = "idx_cls_msg_buyer", columnList = "buyerId"),
        @Index(name = "idx_cls_msg_listing", columnList = "listingId")
})
public class ClassifiedMessageEntity {
    @Id
    @Column(length = 128)
    private String messageId;

    @Column(nullable = false, length = 260)
    private String threadId;

    @Column(nullable = false, length = 128)
    private String listingId;

    @Column(nullable = false, length = 140)
    private String listingTitle;

    @Column(nullable = false, length = 500)
    private String listingImage = "";

    @Column(nullable = false)
    private double listingPrice = 0.0;

    @Column(nullable = false, length = 128)
    private String sellerId;

    @Column(nullable = false, length = 100)
    private String sellerName;

    @Column(nullable = false, length = 128)
    private String buyerId;

    @Column(nullable = false, length = 100)
    private String buyerName;

    @Column(nullable = false, length = 128)
    private String senderId;

    @Column(nullable = false, length = 100)
    private String senderName;

    @Column(nullable = false, length = 16)
    private String senderRole;

    @Column(nullable = false, length = 24)
    private String messageType = "text";

    @Column(columnDefinition = "TEXT", nullable = false)
    private String text = "";

    private Double offerAmount;

    @Column(length = 24)
    private String offerStatus;

    @Column(nullable = false)
    private boolean isRead = false;

    @Column(nullable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getMessageId() { return messageId; }
    public void setMessageId(String messageId) { this.messageId = messageId; }
    public String getThreadId() { return threadId; }
    public void setThreadId(String threadId) { this.threadId = threadId; }
    public String getListingId() { return listingId; }
    public void setListingId(String listingId) { this.listingId = listingId; }
    public String getListingTitle() { return listingTitle; }
    public void setListingTitle(String listingTitle) { this.listingTitle = listingTitle; }
    public String getListingImage() { return listingImage; }
    public void setListingImage(String listingImage) { this.listingImage = listingImage; }
    public double getListingPrice() { return listingPrice; }
    public void setListingPrice(double listingPrice) { this.listingPrice = listingPrice; }
    public String getSellerId() { return sellerId; }
    public void setSellerId(String sellerId) { this.sellerId = sellerId; }
    public String getSellerName() { return sellerName; }
    public void setSellerName(String sellerName) { this.sellerName = sellerName; }
    public String getBuyerId() { return buyerId; }
    public void setBuyerId(String buyerId) { this.buyerId = buyerId; }
    public String getBuyerName() { return buyerName; }
    public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
    public String getSenderId() { return senderId; }
    public void setSenderId(String senderId) { this.senderId = senderId; }
    public String getSenderName() { return senderName; }
    public void setSenderName(String senderName) { this.senderName = senderName; }
    public String getSenderRole() { return senderRole; }
    public void setSenderRole(String senderRole) { this.senderRole = senderRole; }
    public String getMessageType() { return messageType; }
    public void setMessageType(String messageType) { this.messageType = messageType; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
    public Double getOfferAmount() { return offerAmount; }
    public void setOfferAmount(Double offerAmount) { this.offerAmount = offerAmount; }
    public String getOfferStatus() { return offerStatus; }
    public void setOfferStatus(String offerStatus) { this.offerStatus = offerStatus; }
    public boolean isRead() { return isRead; }
    public void setRead(boolean read) { isRead = read; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
