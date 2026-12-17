package com.dzone.app.repository;

import com.dzone.app.model.MlEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MlEventRepository extends JpaRepository<MlEventEntity, Long> {
    List<MlEventEntity> findTop100ByOrderByCreatedAtDesc();
    long countByEventType(String eventType);
    List<MlEventEntity> findTop30ByEventTypeOrderByCreatedAtDesc(String eventType);
}
