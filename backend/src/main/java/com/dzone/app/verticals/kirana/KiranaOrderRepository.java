package com.dzone.app.verticals.kirana;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface KiranaOrderRepository extends JpaRepository<KiranaOrderEntity, String> {
    List<KiranaOrderEntity> findByBuyerIdOrderByCreatedAtDesc(String buyerId);
    List<KiranaOrderEntity> findAllByOrderByCreatedAtDesc();
}
