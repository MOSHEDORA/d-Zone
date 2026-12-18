package com.dzone.app.verticals.pharmacy;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MedicineOrderRepository extends JpaRepository<MedicineOrderEntity, String> {
    List<MedicineOrderEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<MedicineOrderEntity> findAllByOrderByCreatedAtDesc();
}
