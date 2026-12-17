package com.dzone.app.repository;

import com.dzone.app.model.CustomerReviewEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CustomerReviewRepository extends JpaRepository<CustomerReviewEntity, String> {
    List<CustomerReviewEntity> findAllByOrderByCreatedAtDesc();
    Optional<CustomerReviewEntity> findByOrderIdAndBuyerId(String orderId, String buyerId);
}
