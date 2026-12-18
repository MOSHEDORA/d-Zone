package com.dzone.app.verticals.marketplace;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MarketplaceOrderRepository extends JpaRepository<MarketplaceOrderEntity, String> {
    List<MarketplaceOrderEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<MarketplaceOrderEntity> findAllByOrderByCreatedAtDesc();
}
