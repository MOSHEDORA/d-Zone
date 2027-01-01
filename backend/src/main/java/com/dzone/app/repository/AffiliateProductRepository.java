package com.dzone.app.repository;

import com.dzone.app.model.AffiliateProductEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AffiliateProductRepository extends JpaRepository<AffiliateProductEntity, String> {
    List<AffiliateProductEntity> findByActiveTrueOrderByCategoryAscTitleAsc();
    List<AffiliateProductEntity> findByActiveTrueAndCategoryIgnoreCaseOrderByTitleAsc(String category);
    List<AffiliateProductEntity> findAllByOrderByCategoryAscTitleAsc();
}
