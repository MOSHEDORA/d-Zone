package com.dzone.app.repository;

import com.dzone.app.model.OrderEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrderRepository extends JpaRepository<OrderEntity, String> {
    List<OrderEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<OrderEntity> findBySellerIdOrderByCreatedAtDesc(String sellerId);
    List<OrderEntity> findAllByOrderByCreatedAtDesc();
}
