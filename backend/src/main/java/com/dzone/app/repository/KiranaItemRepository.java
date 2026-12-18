package com.dzone.app.repository;

import com.dzone.app.model.KiranaItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface KiranaItemRepository extends JpaRepository<KiranaItemEntity, String> {
    List<KiranaItemEntity> findAllByOrderByCreatedAtDesc();
}
