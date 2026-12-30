package com.dzone.app.repository;

import com.dzone.app.model.CommissionRuleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CommissionRuleRepository extends JpaRepository<CommissionRuleEntity, String> {
    Optional<CommissionRuleEntity> findFirstByScopeTypeIgnoreCaseAndScopeValueIgnoreCaseAndActiveTrue(String scopeType, String scopeValue);
    List<CommissionRuleEntity> findAllByOrderByScopeTypeAscScopeValueAsc();
}
