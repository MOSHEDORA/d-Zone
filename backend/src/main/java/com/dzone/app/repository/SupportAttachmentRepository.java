package com.dzone.app.repository;

import com.dzone.app.model.SupportAttachmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SupportAttachmentRepository extends JpaRepository<SupportAttachmentEntity, String> {
}
