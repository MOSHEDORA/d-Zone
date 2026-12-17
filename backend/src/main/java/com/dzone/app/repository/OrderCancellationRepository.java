package com.dzone.app.repository;

import com.dzone.app.model.OrderCancellationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrderCancellationRepository extends JpaRepository<OrderCancellationEntity, String> {
    List<OrderCancellationEntity> findByBuyerIdOrderByCancelledAtDesc(String buyerId);
    List<OrderCancellationEntity> findBySellerIdOrderByCancelledAtDesc(String sellerId);
    List<OrderCancellationEntity> findAllByOrderByCancelledAtDesc();
    List<OrderCancellationEntity> findByOrderId(String orderId);
}
