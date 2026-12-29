package com.dzone.app.repository;

import com.dzone.app.model.SavedAddressEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SavedAddressRepository extends JpaRepository<SavedAddressEntity, String> {
    List<SavedAddressEntity> findByUserIdOrderByIsDefaultDescLastUsedAtDesc(String userId);
    Optional<SavedAddressEntity> findByAddressIdAndUserId(String addressId, String userId);
}
