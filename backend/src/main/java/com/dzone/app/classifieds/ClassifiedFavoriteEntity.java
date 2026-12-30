package com.dzone.app.classifieds;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "classified_favorites", uniqueConstraints = {
        @UniqueConstraint(name = "uk_cls_fav_user_listing", columnNames = {"userId", "listingId"})
})
public class ClassifiedFavoriteEntity {
    @Id
    @Column(length = 128)
    private String favoriteId;

    @Column(nullable = false, length = 128)
    private String userId;

    @Column(nullable = false, length = 128)
    private String listingId;

    @Column(nullable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getFavoriteId() { return favoriteId; }
    public void setFavoriteId(String favoriteId) { this.favoriteId = favoriteId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getListingId() { return listingId; }
    public void setListingId(String listingId) { this.listingId = listingId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
