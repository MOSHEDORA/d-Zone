package com.dzone.app.classifieds;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "classified_images")
public class ClassifiedImageEntity {
    @Id
    @Column(length = 128)
    private String imageId;

    @Column(nullable = false, length = 128)
    private String ownerId;

    @Column(nullable = false, length = 120)
    private String fileName = "listing.jpg";

    @Column(nullable = false, length = 48)
    private String mimeType = "image/jpeg";

    @Column(columnDefinition = "TEXT", nullable = false)
    private String dataUrl;

    @Column(nullable = false)
    private int sizeBytes = 0;

    @Column(nullable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getImageId() { return imageId; }
    public void setImageId(String imageId) { this.imageId = imageId; }
    public String getOwnerId() { return ownerId; }
    public void setOwnerId(String ownerId) { this.ownerId = ownerId; }
    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }
    public String getMimeType() { return mimeType; }
    public void setMimeType(String mimeType) { this.mimeType = mimeType; }
    public String getDataUrl() { return dataUrl; }
    public void setDataUrl(String dataUrl) { this.dataUrl = dataUrl; }
    public int getSizeBytes() { return sizeBytes; }
    public void setSizeBytes(int sizeBytes) { this.sizeBytes = sizeBytes; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
