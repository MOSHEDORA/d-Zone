package com.dzone.app.repository;

import com.dzone.app.model.MedicineItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MedicineItemRepository extends JpaRepository<MedicineItemEntity, String> {
    List<MedicineItemEntity> findAllByOrderByCreatedAtDesc();
}
