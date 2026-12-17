package com.dzone.app.repository;

import com.dzone.app.model.AdminRecordEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminRecordRepository extends JpaRepository<AdminRecordEntity, String> {
    boolean existsByEmailIgnoreCase(String email);
}
