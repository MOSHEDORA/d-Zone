package com.dzone.app.repository;

import com.dzone.app.model.ServiceProviderEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ServiceProviderRepository extends JpaRepository<ServiceProviderEntity, String> {
    List<ServiceProviderEntity> findByIsOnlineTrue();
}
