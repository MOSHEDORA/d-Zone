package com.dzone.app.repository;

import com.dzone.app.model.DeliveryDispatchEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DeliveryDispatchRepository extends JpaRepository<DeliveryDispatchEntity, String> {
    List<DeliveryDispatchEntity> findBySellerIdOrderByCreatedAtDesc(String sellerId);
    List<DeliveryDispatchEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<DeliveryDispatchEntity> findAllByOrderByCreatedAtDesc();
    Optional<DeliveryDispatchEntity> findFirstByOrderIdAndSourceType(String orderId, String sourceType);
    Optional<DeliveryDispatchEntity> findFirstByCourierTrackingIdIgnoreCase(String courierTrackingId);
    Optional<DeliveryDispatchEntity> findFirstByTrackingCodeIgnoreCase(String trackingCode);
}
