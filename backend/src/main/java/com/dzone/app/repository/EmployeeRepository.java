package com.dzone.app.repository;

import com.dzone.app.model.EmployeeEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface EmployeeRepository extends JpaRepository<EmployeeEntity, String> {
    Optional<EmployeeEntity> findFirstByEmailIgnoreCase(String email);
    List<EmployeeEntity> findAllByOrderByCreatedAtDesc();
}
