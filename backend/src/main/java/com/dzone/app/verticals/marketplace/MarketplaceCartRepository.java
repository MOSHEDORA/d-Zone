package com.dzone.app.verticals.marketplace;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MarketplaceCartRepository extends JpaRepository<MarketplaceCartItemEntity, String> {
    List<MarketplaceCartItemEntity> findByUserId(String userId);
    void deleteByUserId(String userId);
}
