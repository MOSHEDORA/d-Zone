package com.dzone.app.verticals.kirana;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface KiranaCartRepository extends JpaRepository<KiranaCartItemEntity, String> {
    List<KiranaCartItemEntity> findByUserId(String userId);
    void deleteByUserId(String userId);
}
