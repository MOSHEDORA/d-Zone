package com.dzone.app.repository;

import com.dzone.app.model.AreaDeliveryPricingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AreaDeliveryPricingRepository extends JpaRepository<AreaDeliveryPricingEntity, String> {
    Optional<AreaDeliveryPricingEntity> findFirstByAreaKeyIgnoreCase(String areaKey);
    List<AreaDeliveryPricingEntity> findAllByOrderByUpdatedAtDesc();
}
