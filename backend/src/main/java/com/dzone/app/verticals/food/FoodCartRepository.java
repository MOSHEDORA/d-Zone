package com.dzone.app.verticals.food;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FoodCartRepository extends JpaRepository<FoodCartItemEntity, String> {
    List<FoodCartItemEntity> findByUserId(String userId);
    void deleteByUserId(String userId);
}
