package com.dzone.app.repository;

import com.dzone.app.model.SavedCardEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SavedCardRepository extends JpaRepository<SavedCardEntity, String> {
    List<SavedCardEntity> findByUserIdOrderByIsDefaultDescLastUsedAtDesc(String userId);
    Optional<SavedCardEntity> findByCardIdAndUserId(String cardId, String userId);
}
