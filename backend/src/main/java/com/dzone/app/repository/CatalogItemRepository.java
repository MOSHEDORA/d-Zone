package com.dzone.app.repository;

import com.dzone.app.model.CatalogItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CatalogItemRepository extends JpaRepository<CatalogItemEntity, String> {
    List<CatalogItemEntity> findByCategory(String category);
}
