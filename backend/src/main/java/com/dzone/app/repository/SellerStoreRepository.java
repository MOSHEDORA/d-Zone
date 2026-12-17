package com.dzone.app.repository;

import com.dzone.app.model.SellerStoreEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SellerStoreRepository extends JpaRepository<SellerStoreEntity, String> {
}
