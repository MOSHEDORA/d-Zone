package com.dzone.app.repository;

import com.dzone.app.model.CartItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CartItemRepository extends JpaRepository<CartItemEntity, String> {
    List<CartItemEntity> findByUserId(String userId);
    void deleteByUserId(String userId);
}
