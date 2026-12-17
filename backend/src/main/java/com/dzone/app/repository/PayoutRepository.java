package com.dzone.app.repository;

import com.dzone.app.model.PayoutEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PayoutRepository extends JpaRepository<PayoutEntity, String> {
    List<PayoutEntity> findBySellerIdOrderByCreatedAtDesc(String sellerId);
    List<PayoutEntity> findAllByOrderByCreatedAtDesc();
}
