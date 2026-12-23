package com.dzone.app.repository;

import com.dzone.app.model.ShoppingListItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ShoppingListRepository extends JpaRepository<ShoppingListItemEntity, String> {
    List<ShoppingListItemEntity> findByUserIdOrderByUpdatedAtDesc(String userId);
    Optional<ShoppingListItemEntity> findByUserIdAndProductIdAndSize(String userId, String productId, String size);
}
