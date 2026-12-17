package com.dzone.app.repository;

import com.dzone.app.model.ServiceAlertEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ServiceAlertRepository extends JpaRepository<ServiceAlertEntity, String> {
    List<ServiceAlertEntity> findByProviderIdOrderByCreatedAtDesc(String providerId);
    List<ServiceAlertEntity> findByBookingId(String bookingId);
}
