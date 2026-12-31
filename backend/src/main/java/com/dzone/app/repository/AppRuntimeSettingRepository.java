package com.dzone.app.repository;

import com.dzone.app.model.AppRuntimeSettingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AppRuntimeSettingRepository extends JpaRepository<AppRuntimeSettingEntity, String> {
    List<AppRuntimeSettingEntity> findAllByOrderByCategoryAscEnvKeyAsc();
}
