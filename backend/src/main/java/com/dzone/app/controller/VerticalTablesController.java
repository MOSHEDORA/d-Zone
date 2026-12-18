package com.dzone.app.controller;

import com.dzone.app.repository.FoodItemRepository;
import com.dzone.app.repository.KiranaItemRepository;
import com.dzone.app.repository.MarketplaceItemRepository;
import com.dzone.app.repository.MedicineItemRepository;
import com.dzone.app.repository.ServiceOfferingRepository;
import com.dzone.app.service.VerticalRegistryService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/verticals")
public class VerticalTablesController {

    private final VerticalRegistryService verticalService;
    private final KiranaItemRepository kiranaRepo;
    private final FoodItemRepository foodRepo;
    private final MedicineItemRepository medicineRepo;
    private final MarketplaceItemRepository marketplaceRepo;
    private final ServiceOfferingRepository serviceOfferingRepo;

    public VerticalTablesController(
            VerticalRegistryService verticalService,
            KiranaItemRepository kiranaRepo,
            FoodItemRepository foodRepo,
            MedicineItemRepository medicineRepo,
            MarketplaceItemRepository marketplaceRepo,
            ServiceOfferingRepository serviceOfferingRepo
    ) {
        this.verticalService = verticalService;
        this.kiranaRepo = kiranaRepo;
        this.foodRepo = foodRepo;
        this.medicineRepo = medicineRepo;
        this.marketplaceRepo = marketplaceRepo;
        this.serviceOfferingRepo = serviceOfferingRepo;
    }

    @GetMapping("/tables")
    public Map<String, Object> listAllVerticalTables() {
        return verticalService.buildVerticalTablesOverview();
    }

    @GetMapping("/kirana")
    public Map<String, Object> listKiranaTable() {
        return Map.of("tableName", "kirana_items", "codePrefix", "KRN-", "items", kiranaRepo.findAllByOrderByCreatedAtDesc());
    }

    @GetMapping("/food")
    public Map<String, Object> listFoodTable() {
        return Map.of("tableName", "food_items", "codePrefix", "FOD-", "items", foodRepo.findAllByOrderByCreatedAtDesc());
    }

    @GetMapping("/medicines")
    public Map<String, Object> listMedicinesTable() {
        return Map.of("tableName", "medicine_items", "codePrefix", "MED-", "items", medicineRepo.findAllByOrderByCreatedAtDesc());
    }

    @GetMapping("/services")
    public Map<String, Object> listServicesTable() {
        return Map.of("tableName", "service_offerings", "codePrefix", "SRV-", "items", serviceOfferingRepo.findByStatusOrderByCreatedAtDesc("active"));
    }

    @GetMapping("/others")
    public Map<String, Object> listMarketplaceOthersTable() {
        return Map.of("tableName", "marketplace_other_items", "codePrefix", "MKT-", "items", marketplaceRepo.findAllByOrderByCreatedAtDesc());
    }
}
