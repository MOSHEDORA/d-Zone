package com.dzone.app.repository;

import com.dzone.app.model.SupportTicketEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SupportTicketRepository extends JpaRepository<SupportTicketEntity, String> {
    List<SupportTicketEntity> findByCustomerIdOrderByUpdatedAtDesc(String customerId);
    List<SupportTicketEntity> findAllByOrderByUpdatedAtDesc();
}
