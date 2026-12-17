package com.dzone.app.repository;

import com.dzone.app.model.FinanceEntryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FinanceEntryRepository extends JpaRepository<FinanceEntryEntity, String> {
    List<FinanceEntryEntity> findAllByOrderByCreatedAtDesc();
}
