package com.dzone.app.repository;

import com.dzone.app.model.PriceDropAlertEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PriceDropAlertRepository extends JpaRepository<PriceDropAlertEntity, String> {
    List<PriceDropAlertEntity> findByUserUidOrderByCreatedAtDesc(String userUid);
    List<PriceDropAlertEntity> findByUserUidAndProductIdOrderByCreatedAtDesc(String userUid, String productId);
    List<PriceDropAlertEntity> findByProductIdAndStatus(String productId, String status);
    List<PriceDropAlertEntity> findByProductIdOrderByCreatedAtDesc(String productId);
    List<PriceDropAlertEntity> findAllByOrderByCreatedAtDesc();
    List<PriceDropAlertEntity> findByStatus(String status);
}
