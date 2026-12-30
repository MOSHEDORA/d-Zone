package com.dzone.app.repository;

import com.dzone.app.model.VerticalFeatureConfigEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VerticalFeatureConfigRepository extends JpaRepository<VerticalFeatureConfigEntity, String> {
    List<VerticalFeatureConfigEntity> findAllByOrderBySortOrderAsc();
}
