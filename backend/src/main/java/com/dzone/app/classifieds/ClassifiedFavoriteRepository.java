package com.dzone.app.classifieds;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ClassifiedFavoriteRepository extends JpaRepository<ClassifiedFavoriteEntity, String> {
    List<ClassifiedFavoriteEntity> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<ClassifiedFavoriteEntity> findByUserIdAndListingId(String userId, String listingId);
    long countByListingId(String listingId);
}
