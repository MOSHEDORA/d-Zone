package com.dzone.app.volunteer;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface VolunteerRequestRepository extends JpaRepository<VolunteerRequestEntity, String> {
    List<VolunteerRequestEntity> findByStatusNotOrderByCreatedAtDesc(String excludedStatus);
    List<VolunteerRequestEntity> findByCreatorIdOrderByCreatedAtDesc(String creatorId);
}
