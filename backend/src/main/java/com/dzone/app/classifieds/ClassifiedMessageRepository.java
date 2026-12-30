package com.dzone.app.classifieds;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ClassifiedMessageRepository extends JpaRepository<ClassifiedMessageEntity, String> {
    List<ClassifiedMessageEntity> findByThreadIdOrderByCreatedAtAsc(String threadId);
    List<ClassifiedMessageEntity> findBySellerIdOrBuyerIdOrderByCreatedAtDesc(String sellerId, String buyerId);
    List<ClassifiedMessageEntity> findByListingIdAndBuyerIdOrderByCreatedAtAsc(String listingId, String buyerId);
}
