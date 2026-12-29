package com.dzone.app.repository;

import com.dzone.app.model.ProductViewEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProductViewRepository extends JpaRepository<ProductViewEntity, String> {
    List<ProductViewEntity> findByUserIdOrderByLastViewedAtDesc(String userId);
    Optional<ProductViewEntity> findByUserIdAndProductId(String userId, String productId);
}
