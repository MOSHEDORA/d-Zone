package com.dzone.app.repository;

import com.dzone.app.model.PaymentLedgerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentLedgerRepository extends JpaRepository<PaymentLedgerEntity, String> {
    List<PaymentLedgerEntity> findByBuyerUidOrderByCreatedAtDesc(String buyerUid);
    List<PaymentLedgerEntity> findAllByOrderByCreatedAtDesc();
    Optional<PaymentLedgerEntity> findFirstByPaymentId(String paymentId);
    Optional<PaymentLedgerEntity> findFirstByIdempotencyKeyAndBuyerUid(String idempotencyKey, String buyerUid);
}
