package com.dzone.app.repository;

import com.dzone.app.model.FoodItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FoodItemRepository extends JpaRepository<FoodItemEntity, String> {
    List<FoodItemEntity> findAllByOrderByCreatedAtDesc();
}
