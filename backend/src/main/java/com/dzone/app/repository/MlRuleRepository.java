package com.dzone.app.repository;

import com.dzone.app.model.MlRuleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MlRuleRepository extends JpaRepository<MlRuleEntity, Long> {
    List<MlRuleEntity> findTop50ByOrderByCreatedAtDesc();
}
