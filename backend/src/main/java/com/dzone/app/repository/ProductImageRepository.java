package com.dzone.app.repository;

import com.dzone.app.model.ProductImageEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductImageRepository extends JpaRepository<ProductImageEntity, String> {
}
