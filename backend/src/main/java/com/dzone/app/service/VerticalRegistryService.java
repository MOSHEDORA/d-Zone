package com.dzone.app.service;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class VerticalRegistryService {

    private final ProductRepository productRepo;
    private final KiranaItemRepository kiranaRepo;
    private final FoodItemRepository foodRepo;
    private final MedicineItemRepository medicineRepo;
    private final MarketplaceItemRepository marketplaceRepo;
    private final ServiceOfferingRepository serviceOfferingRepo;
    private final OrderRepository orderRepo;
    private final ServiceBookingRepository serviceBookingRepo;

    public VerticalRegistryService(
            ProductRepository productRepo,
            KiranaItemRepository kiranaRepo,
            FoodItemRepository foodRepo,
            MedicineItemRepository medicineRepo,
            MarketplaceItemRepository marketplaceRepo,
            ServiceOfferingRepository serviceOfferingRepo,
            OrderRepository orderRepo,
            ServiceBookingRepository serviceBookingRepo
    ) {
        this.productRepo = productRepo;
        this.kiranaRepo = kiranaRepo;
        this.foodRepo = foodRepo;
        this.medicineRepo = medicineRepo;
        this.marketplaceRepo = marketplaceRepo;
        this.serviceOfferingRepo = serviceOfferingRepo;
        this.orderRepo = orderRepo;
        this.serviceBookingRepo = serviceBookingRepo;
    }

    public String prefixForCategory(String category) {
        String cat = category == null ? "" : category.trim();
        if ("Groceries & Essentials".equalsIgnoreCase(cat)) return "KRN";
        if ("Food & Restaurants".equalsIgnoreCase(cat)) return "FOD";
        if ("Health & Wellness".equalsIgnoreCase(cat)) return "MED";
        return "MKT";
    }

    public String resolveItemCode(ProductEntity p) {
        String prefix = prefixForCategory(p.getCategory());
        String existing = p.getVerticalCode();
        if (existing != null && existing.startsWith(prefix + "-")) {
            return existing;
        }
        String raw = p.getProductId() == null ? UUID.randomUUID().toString() : p.getProductId();
        String suffix = raw.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
        if (suffix.length() > 8) suffix = suffix.substring(suffix.length() - 8);
        if (suffix.length() < 4) suffix = (suffix + "0000").substring(0, 4);
        return prefix + "-" + suffix;
    }

    public String deliverySlaForCategory(String category) {
        String cat = category == null ? "" : category.trim();
        if ("Groceries & Essentials".equalsIgnoreCase(cat)) return "Same-Day · 15–45 mins";
        if ("Food & Restaurants".equalsIgnoreCase(cat)) return "Same-Day · 20–45 mins";
        if ("Health & Wellness".equalsIgnoreCase(cat)) return "Same-Day · Within 1–2 hrs";
        if ("TVs & Appliances".equalsIgnoreCase(cat) || "Furniture & Decor".equalsIgnoreCase(cat)) {
            return "Delivery in 4–7 Days";
        }
        return "Delivery in 2–5 Days";
    }

    @Transactional
    public void syncProductToVerticalTable(ProductEntity p) {
        if (p == null || p.getProductId() == null) return;
        String code = resolveItemCode(p);
        if (!code.equals(p.getVerticalCode())) {
            p.setVerticalCode(code);
            productRepo.save(p);
        }
        String sla = deliverySlaForCategory(p.getCategory());
        String prefix = prefixForCategory(p.getCategory());
        Map<String, String> attrs = p.getAttributes() == null ? Map.of() : p.getAttributes();

        // Remove stale entries if category changed
        if (!"KRN".equals(prefix)) kiranaRepo.findById(p.getProductId()).ifPresent(kiranaRepo::delete);
        if (!"FOD".equals(prefix)) foodRepo.findById(p.getProductId()).ifPresent(foodRepo::delete);
        if (!"MED".equals(prefix)) medicineRepo.findById(p.getProductId()).ifPresent(medicineRepo::delete);
        if (!"MKT".equals(prefix)) marketplaceRepo.findById(p.getProductId()).ifPresent(marketplaceRepo::delete);

        if ("KRN".equals(prefix)) {
            KiranaItemEntity k = kiranaRepo.findById(p.getProductId()).orElseGet(KiranaItemEntity::new);
            copyCommon(p, k, code, sla);
            k.setExpiryDate(clamp(attrs.getOrDefault("expiryDate", ""), 40));
            k.setFssaiLicense(clamp(attrs.getOrDefault("fssaiLicense", ""), 80));
            k.setPackUnit(clamp(p.getSizes().isEmpty() ? "Standard" : p.getSizes().get(0), 40));
            kiranaRepo.save(k);
        } else if ("FOD".equals(prefix)) {
            FoodItemEntity f = foodRepo.findById(p.getProductId()).orElseGet(FoodItemEntity::new);
            copyCommon(p, f, code, sla);
            f.setDietaryType(clamp(attrs.getOrDefault("dietaryType", "Veg"), 40));
            f.setCuisine(clamp(attrs.getOrDefault("cuisine", p.getSubCategory()), 60));
            f.setPrepTimeMins(clamp(attrs.getOrDefault("prepTimeMins", "20-45 mins"), 40));
            f.setSpiceLevel(clamp(attrs.getOrDefault("spiceLevel", "Medium"), 30));
            foodRepo.save(f);
        } else if ("MED".equals(prefix)) {
            MedicineItemEntity m = medicineRepo.findById(p.getProductId()).orElseGet(MedicineItemEntity::new);
            copyCommon(p, m, code, sla);
            m.setBatchNumber(clamp(attrs.getOrDefault("batchNumber", ""), 60));
            m.setExpiryDate(clamp(attrs.getOrDefault("expiryDate", ""), 40));
            m.setPrescriptionType(clamp(attrs.getOrDefault("prescriptionType", "OTC (No Prescription)"), 60));
            m.setComposition(clamp(attrs.getOrDefault("composition", p.getFabric()), 120));
            medicineRepo.save(m);
        } else {
            MarketplaceItemEntity mkt = marketplaceRepo.findById(p.getProductId()).orElseGet(MarketplaceItemEntity::new);
            copyCommon(p, mkt, code, sla);
            mkt.setDepartment(clamp(p.getCategory(), 64));
            mkt.setWarrantyOrSpec(clamp(p.getFabric(), 80));
            marketplaceRepo.save(mkt);
        }
    }

    @Transactional
    public void syncServiceCode(ServiceOfferingEntity so) {
        if (so == null || so.getOfferingId() == null) return;
        if (so.getServiceCode() == null || !so.getServiceCode().startsWith("SRV-")) {
            String raw = so.getOfferingId().replaceAll("[^A-Za-z0-9]", "").toUpperCase();
            String suffix = raw.length() > 8 ? raw.substring(raw.length() - 8) : raw;
            so.setServiceCode("SRV-" + suffix);
            serviceOfferingRepo.save(so);
        }
    }

    @Transactional
    public void syncAllCatalogToVerticalTables() {
        for (ProductEntity p : productRepo.findAll()) {
            syncProductToVerticalTable(p);
        }
        for (ServiceOfferingEntity so : serviceOfferingRepo.findAll()) {
            syncServiceCode(so);
        }
    }

    public Map<String, Object> buildVerticalTablesOverview() {
        List<KiranaItemEntity> kiranaItems = kiranaRepo.findAllByOrderByCreatedAtDesc();
        List<FoodItemEntity> foodItems = foodRepo.findAllByOrderByCreatedAtDesc();
        List<MedicineItemEntity> medicineItems = medicineRepo.findAllByOrderByCreatedAtDesc();
        List<ServiceOfferingEntity> serviceItems = serviceOfferingRepo.findByStatusOrderByCreatedAtDesc("active");
        List<MarketplaceItemEntity> otherItems = marketplaceRepo.findAllByOrderByCreatedAtDesc();
        List<OrderEntity> allOrders = orderRepo.findAllByOrderByCreatedAtDesc();

        long kiranaOrders = allOrders.stream().filter(o -> o.getOrderNumber().startsWith("KRN-")).count();
        long foodOrders = allOrders.stream().filter(o -> o.getOrderNumber().startsWith("FOD-")).count();
        long medOrders = allOrders.stream().filter(o -> o.getOrderNumber().startsWith("MED-")).count();
        long mktOrders = allOrders.stream().filter(o -> o.getOrderNumber().startsWith("MKT-") || o.getOrderNumber().startsWith("DZ-")).count();
        long serviceOrders = serviceBookingRepo.count();

        List<Map<String, Object>> tables = List.of(
                verticalBlock("kirana", "Kirana & Groceries", "kirana_items", "KRN-", "Same-Day · 15–45 mins", kiranaItems, kiranaOrders),
                verticalBlock("food", "Food & Restaurants", "food_items", "FOD-", "Same-Day · 20–45 mins", foodItems, foodOrders),
                verticalBlock("medicines", "Medicines & Pharmacy", "medicine_items", "MED-", "Same-Day · Within 1–2 hrs", medicineItems, medOrders),
                verticalBlock("services", "Home & Local Services", "service_offerings", "SRV-", "Scheduled / Urgent Same-Day", serviceItems, serviceOrders),
                verticalBlock("others", "Marketplace (All Others)", "marketplace_other_items", "MKT-", "Delivery in 2–7 Days", otherItems, mktOrders)
        );
        return Map.of("tables", tables);
    }

    private Map<String, Object> verticalBlock(
            String key,
            String label,
            String tableName,
            String codePrefix,
            String deliverySla,
            List<?> rows,
            long ordersCount
    ) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("tableName", tableName);
        m.put("codePrefix", codePrefix);
        m.put("deliverySla", deliverySla);
        m.put("itemCount", rows.size());
        m.put("ordersCount", ordersCount);
        m.put("items", rows);
        return m;
    }

    private void copyCommon(ProductEntity p, BaseVerticalItemEntity dst, String code, String sla) {
        dst.setProductId(p.getProductId());
        dst.setItemCode(clamp(code, 32));
        dst.setSellerId(p.getSellerId());
        dst.setStoreName(clamp(p.getStoreName(), 80));
        dst.setTitle(clamp(p.getTitle(), 120));
        dst.setBrand(clamp(p.getBrand(), 60));
        dst.setCategory(clamp(p.getCategory(), 64));
        dst.setSubCategory(clamp(p.getSubCategory(), 60));
        dst.setPrice(p.getPrice());
        dst.setMrp(p.getMrp());
        dst.setStock(p.getStock());
        dst.setDeliverySla(clamp(sla, 48));
        dst.setStatus(p.getStatus());
    }

    private String clamp(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max);
    }
}
