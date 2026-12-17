package com.dzone.app.repository;

import com.dzone.app.model.VendorLocationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VendorLocationRepository extends JpaRepository<VendorLocationEntity, String> {
    Optional<VendorLocationEntity> findByVendorIdAndVendorType(String vendorId, String vendorType);
    List<VendorLocationEntity> findByVendorTypeAndIsOnlineTrue(String vendorType);
    List<VendorLocationEntity> findByIsOnlineTrue();
}
