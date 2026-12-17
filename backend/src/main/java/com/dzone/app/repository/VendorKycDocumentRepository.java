package com.dzone.app.repository;

import com.dzone.app.model.VendorKycDocumentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VendorKycDocumentRepository extends JpaRepository<VendorKycDocumentEntity, String> {
}
