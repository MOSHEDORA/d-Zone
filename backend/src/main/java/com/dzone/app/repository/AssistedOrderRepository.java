package com.dzone.app.repository;

import com.dzone.app.model.AssistedOrderEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AssistedOrderRepository extends JpaRepository<AssistedOrderEntity, String> {
    List<AssistedOrderEntity> findByCustomerIdOrderByCreatedAtDesc(String customerId);
    List<AssistedOrderEntity> findAllByOrderByCreatedAtDesc();
}
