package com.dzone.app.verticals.pharmacy;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MedicineCartRepository extends JpaRepository<MedicineCartItemEntity, String> {
    List<MedicineCartItemEntity> findByUserId(String userId);
    void deleteByUserId(String userId);
}
