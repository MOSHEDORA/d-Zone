package com.dzone.app.repository;

import com.dzone.app.model.PriceHistorySnapshotEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface PriceHistorySnapshotRepository extends JpaRepository<PriceHistorySnapshotEntity, String> {
    List<PriceHistorySnapshotEntity> findByProductIdAndCapturedDateGreaterThanEqualOrderByCapturedDateAsc(
            String productId,
            LocalDate fromDate
    );

    Optional<PriceHistorySnapshotEntity> findByProductIdAndStoreAndCapturedDate(
            String productId,
            String store,
            LocalDate capturedDate
    );

    long deleteByCapturedDateBefore(LocalDate cutoffDate);
}
