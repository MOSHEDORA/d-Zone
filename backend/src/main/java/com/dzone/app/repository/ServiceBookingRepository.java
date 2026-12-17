package com.dzone.app.repository;

import com.dzone.app.model.ServiceBookingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ServiceBookingRepository extends JpaRepository<ServiceBookingEntity, String> {
    List<ServiceBookingEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<ServiceBookingEntity> findByAssignedProviderIdOrderByCreatedAtDesc(String assignedProviderId);
}
