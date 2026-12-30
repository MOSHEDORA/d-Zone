package com.dzone.app.repository;

import com.dzone.app.model.FinancialAuditLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FinancialAuditLogRepository extends JpaRepository<FinancialAuditLogEntity, String> {
    List<FinancialAuditLogEntity> findTop200ByOrderByCreatedAtDesc();
    List<FinancialAuditLogEntity> findByReferenceIdOrderByCreatedAtDesc(String referenceId);
}
