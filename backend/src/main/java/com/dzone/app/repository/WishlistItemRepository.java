package com.dzone.app.repository;

import com.dzone.app.model.WishlistItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WishlistItemRepository extends JpaRepository<WishlistItemEntity, String> {
    List<WishlistItemEntity> findByUserId(String userId);
    void deleteByUserIdAndProductId(String userId, String productId);
}
