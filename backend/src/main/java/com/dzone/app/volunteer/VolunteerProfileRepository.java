package com.dzone.app.volunteer;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface VolunteerProfileRepository extends JpaRepository<VolunteerProfileEntity, String> {
    List<VolunteerProfileEntity> findByIsActiveTrueOrderByUpdatedAtDesc();
}
