package com.dzone.app.classifieds;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ClassifiedImageRepository extends JpaRepository<ClassifiedImageEntity, String> {
}
