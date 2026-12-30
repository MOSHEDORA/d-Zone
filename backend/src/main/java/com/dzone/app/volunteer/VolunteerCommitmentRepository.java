package com.dzone.app.volunteer;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface VolunteerCommitmentRepository extends JpaRepository<VolunteerCommitmentEntity, String> {
    List<VolunteerCommitmentEntity> findByRequestIdOrderByCreatedAtDesc(String requestId);
    List<VolunteerCommitmentEntity> findByVolunteerIdOrderByCreatedAtDesc(String volunteerId);
    Optional<VolunteerCommitmentEntity> findByRequestIdAndVolunteerId(String requestId, String volunteerId);
    long countByRequestIdAndStatusNot(String requestId, String excludedStatus);
}
