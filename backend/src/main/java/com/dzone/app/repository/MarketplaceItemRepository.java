package com.dzone.app.repository;

import com.dzone.app.model.MarketplaceItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MarketplaceItemRepository extends JpaRepository<MarketplaceItemEntity, String> {
    List<MarketplaceItemEntity> findAllByOrderByCreatedAtDesc();
}
