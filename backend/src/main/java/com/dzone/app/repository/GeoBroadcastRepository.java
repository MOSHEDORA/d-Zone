package com.dzone.app.repository;

import com.dzone.app.model.GeoBroadcastEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GeoBroadcastRepository extends JpaRepository<GeoBroadcastEntity, String> {
    List<GeoBroadcastEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<GeoBroadcastEntity> findAllByOrderByCreatedAtDesc();
}
