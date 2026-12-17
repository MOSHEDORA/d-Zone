package com.dzone.app.repository;

import com.dzone.app.model.SellerPayoutAccountEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SellerPayoutAccountRepository extends JpaRepository<SellerPayoutAccountEntity, String> {
}
