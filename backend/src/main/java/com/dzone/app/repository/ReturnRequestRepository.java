package com.dzone.app.repository;

import com.dzone.app.model.ReturnRequestEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReturnRequestRepository extends JpaRepository<ReturnRequestEntity, String> {
    List<ReturnRequestEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<ReturnRequestEntity> findBySellerIdOrderByCreatedAtDesc(String sellerId);
    List<ReturnRequestEntity> findAllByOrderByCreatedAtDesc();
}
