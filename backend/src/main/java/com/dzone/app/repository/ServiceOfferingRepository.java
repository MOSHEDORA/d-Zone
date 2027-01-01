package com.dzone.app.repository;

import com.dzone.app.model.ServiceOfferingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ServiceOfferingRepository extends JpaRepository<ServiceOfferingEntity, String> {
    List<ServiceOfferingEntity> findByStatusOrderByCreatedAtDesc(String status);
    List<ServiceOfferingEntity> findByProviderIdOrderByCreatedAtDesc(String providerId);
    List<ServiceOfferingEntity> findAllByOrderByCreatedAtDesc();
}
