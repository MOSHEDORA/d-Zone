package com.dzone.app.classifieds;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ClassifiedReportRepository extends JpaRepository<ClassifiedReportEntity, String> {
    List<ClassifiedReportEntity> findByListingIdOrderByCreatedAtDesc(String listingId);
}
