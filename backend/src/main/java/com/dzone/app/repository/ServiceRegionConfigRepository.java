package com.dzone.app.repository;

import com.dzone.app.model.ServiceRegionConfigEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ServiceRegionConfigRepository extends JpaRepository<ServiceRegionConfigEntity, String> {
}
