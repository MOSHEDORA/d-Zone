package com.dzone.app.verticals.food;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FoodOrderRepository extends JpaRepository<FoodOrderEntity, String> {
    List<FoodOrderEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<FoodOrderEntity> findAllByOrderByCreatedAtDesc();
}
