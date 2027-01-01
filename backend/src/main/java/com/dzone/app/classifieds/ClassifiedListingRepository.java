package com.dzone.app.classifieds;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ClassifiedListingRepository extends JpaRepository<ClassifiedListingEntity, String> {
    List<ClassifiedListingEntity> findBySellerIdOrderByCreatedAtDesc(String sellerId);
    List<ClassifiedListingEntity> findByBuyerIdOrderBySoldAtDesc(String buyerId);
    List<ClassifiedListingEntity> findByStatusNotOrderByBumpedAtDesc(String excludedStatus);
    List<ClassifiedListingEntity> findAllByOrderByBumpedAtDesc();
}
