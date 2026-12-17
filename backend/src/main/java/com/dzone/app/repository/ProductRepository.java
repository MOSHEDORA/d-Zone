package com.dzone.app.repository;

import com.dzone.app.model.ProductEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProductRepository extends JpaRepository<ProductEntity, String> {
    List<ProductEntity> findByStatusOrderByCreatedAtDesc(String status);
    List<ProductEntity> findBySellerIdOrderByCreatedAtDesc(String sellerId);
    List<ProductEntity> findAllByOrderByCreatedAtDesc();
}
