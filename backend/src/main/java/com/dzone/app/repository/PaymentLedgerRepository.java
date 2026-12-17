package com.dzone.app.repository;

import com.dzone.app.model.PaymentLedgerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentLedgerRepository extends JpaRepository<PaymentLedgerEntity, String> {
    List<PaymentLedgerEntity> findByBuyerUidOrderByCreatedAtDesc(String buyerUid);
}
