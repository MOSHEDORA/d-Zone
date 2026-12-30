package com.dzone.app.repository;

import com.dzone.app.model.PaymentWebhookEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentWebhookEventRepository extends JpaRepository<PaymentWebhookEventEntity, String> {
}
