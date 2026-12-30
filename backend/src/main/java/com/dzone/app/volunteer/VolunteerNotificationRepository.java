package com.dzone.app.volunteer;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface VolunteerNotificationRepository extends JpaRepository<VolunteerNotificationEntity, String> {
    List<VolunteerNotificationEntity> findByRecipientIdOrderByCreatedAtDesc(String recipientId);
    List<VolunteerNotificationEntity> findByRequestId(String requestId);
    Optional<VolunteerNotificationEntity> findByRequestIdAndRecipientId(String requestId, String recipientId);
}
