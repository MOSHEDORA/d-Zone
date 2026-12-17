package com.dzone.app.repository;

import com.dzone.app.model.PasswordResetTokenEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetTokenEntity, String> {
    List<PasswordResetTokenEntity> findByEmailIgnoreCaseAndUsedFalse(String email);
    Optional<PasswordResetTokenEntity> findFirstByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(String email);
}
