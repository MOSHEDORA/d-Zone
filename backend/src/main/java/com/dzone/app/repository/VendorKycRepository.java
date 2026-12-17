package com.dzone.app.repository;

import com.dzone.app.model.VendorKycEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VendorKycRepository extends JpaRepository<VendorKycEntity, String> {
    List<VendorKycEntity> findByUserId(String userId);
    Optional<VendorKycEntity> findByUserIdAndVendorRole(String userId, String vendorRole);
    List<VendorKycEntity> findAllByOrderByUpdatedAtDesc();
    long countByStatus(String status);
}
