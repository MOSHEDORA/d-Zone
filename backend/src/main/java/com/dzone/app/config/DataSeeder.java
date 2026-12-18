package com.dzone.app.config;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.service.CatalogMlService;
import com.dzone.app.service.VerticalRegistryService;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Component
public class DataSeeder implements CommandLineRunner {

    private final AppProperties properties;
    private final AppUserRepository userRepo;
    private final AdminRecordRepository adminRepo;
    private final EmployeeRepository employeeRepo;
    private final SellerStoreRepository sellerRepo;
    private final ProductRepository productRepo;
    private final VendorKycRepository kycRepo;
    private final ServiceProviderRepository spRepo;
    private final ServiceOfferingRepository soRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final PasswordEncoder passwordEncoder;
    private final VerticalRegistryService verticalRegistryService;
    private final VerticalAppSupportService verticalAppSupportService;
    private final CatalogMlService catalogMlService;

    public DataSeeder(
            AppProperties properties,
            AppUserRepository userRepo,
            AdminRecordRepository adminRepo,
            EmployeeRepository employeeRepo,
            SellerStoreRepository sellerRepo,
            ProductRepository productRepo,
            VendorKycRepository kycRepo,
            ServiceProviderRepository spRepo,
            ServiceOfferingRepository soRepo,
            VendorLocationRepository vendorLocationRepo,
            PasswordEncoder passwordEncoder,
            VerticalRegistryService verticalRegistryService,
            VerticalAppSupportService verticalAppSupportService,
            CatalogMlService catalogMlService
    ) {
        this.properties = properties;
        this.userRepo = userRepo;
        this.adminRepo = adminRepo;
        this.employeeRepo = employeeRepo;
        this.sellerRepo = sellerRepo;
        this.productRepo = productRepo;
        this.kycRepo = kycRepo;
        this.spRepo = spRepo;
        this.soRepo = soRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.passwordEncoder = passwordEncoder;
        this.verticalRegistryService = verticalRegistryService;
        this.verticalAppSupportService = verticalAppSupportService;
        this.catalogMlService = catalogMlService;
    }

    @Override
    public void run(String... args) {
        String primaryAdmin = properties.getAccess().getPrimaryAdminEmail().trim().toLowerCase();
        if (!primaryAdmin.isBlank() && !adminRepo.existsByEmailIgnoreCase(primaryAdmin)) {
            AdminRecordEntity rec = new AdminRecordEntity();
            rec.setEmail(primaryAdmin);
            rec.setUid("usr_primary_admin");
            rec.setPrimaryAdmin(true);
            adminRepo.save(rec);
        }

        // Seed primary admin user if absent
        seedUserIfAbsent("usr_primary_admin", primaryAdmin, "Platform Admin", "buyer", "Admin@123");

        // Seed demo accounts for instant local verification across all roles
        seedUserIfAbsent("usr_demo_buyer", "buyer@dzone.in", "Aarav Sharma", "buyer", "Demo@123");
        seedUserIfAbsent("usr_demo_seller", "seller@dzone.in", "Priya Retail Hub", "seller", "Demo@123");
        seedUserIfAbsent("usr_demo_supplier", "partner@dzone.in", "Vikram Home Care", "buyer", "Demo@123");
        seedUserIfAbsent("usr_demo_employee", "staff@dzone.in", "Rohan Support Desk", "buyer", "Demo@123");

        if (employeeRepo.findFirstByEmailIgnoreCase("staff@dzone.in").isEmpty()) {
            EmployeeEntity emp = new EmployeeEntity();
            emp.setEmployeeId("emp_demo_staff");
            emp.setFullName("Rohan Support Desk");
            emp.setEmail("staff@dzone.in");
            emp.setPhone("+91 9876543210");
            emp.setRoleTitle("Senior Support & Dispatch Lead");
            emp.setDepartment("Customer Support");
            emp.setMonthlySalary(42000);
            emp.setStatus("active");
            emp.setJoinedDate("2026-01-15");
            emp.setNotes("Default seeded operations staff member.");
            employeeRepo.save(emp);
        }

        if (sellerRepo.findById("usr_demo_seller").isEmpty()) {
            SellerStoreEntity store = new SellerStoreEntity();
            store.setSellerId("usr_demo_seller");
            store.setStoreName("D-Zone Flagship Store");
            store.setTagline("Curated electronics, essentials, and Indian apparel");
            store.setCategoryFocus("Multi-Category Superstore");
            store.setRegisteredCategories(List.of("Apparel & Fashion", "Electronics & Audio", "Mobiles & Tablets", "Groceries & Essentials", "Food & Restaurants"));
            store.setCity("Bengaluru");
            store.setGstVerified(true);
            sellerRepo.save(store);

            VendorKycEntity kyc = new VendorKycEntity();
            kyc.setKycId("kyc_usr_demo_seller_seller");
            kyc.setUserId("usr_demo_seller");
            kyc.setUserEmail("seller@dzone.in");
            kyc.setVendorRole("seller");
            kyc.setBusinessName("D-Zone Flagship Store");
            kyc.setLegalName("Priya Retail Hub Pvt Ltd");
            kyc.setProofType("PAN Card");
            kyc.setProofNumber("ABCDE1234F");
            kyc.setProofNumberMasked("XXXXXX234F");
            kyc.setDocumentId("doc_demo_seller");
            kyc.setDocumentFileName("pan-verified.pdf");
            kyc.setDocumentMimeType("application/pdf");
            kyc.setDocumentSizeBytes(1024);
            kyc.setStatus("verified");
            kyc.setReviewNote("Auto-verified demo seller store");
            kyc.setReviewedByEmail(primaryAdmin);
            kycRepo.save(kyc);
        }

        if (productRepo.count() == 0) {
            ProductEntity p1 = new ProductEntity();
            p1.setProductId("prod_demo_kurta_01");
            p1.setSellerId("usr_demo_seller");
            p1.setStoreName("D-Zone Flagship Store");
            p1.setTitle("Handloom Cotton Festive Kurta Set");
            p1.setBrand("Vastra Heritage");
            p1.setCategory("Apparel & Fashion");
            p1.setSubCategory("Menswear & Ethnic");
            p1.setDescription("Breathable 100% handloom cotton kurta with tailored Mandarin collar and matching churidar.");
            p1.setPrice(1499);
            p1.setMrp(2499);
            p1.setStock(25);
            p1.setSizes(List.of("S", "M", "L", "XL"));
            p1.setSizeStock(Map.of("S", 5, "M", 8, "L", 7, "XL", 5));
            p1.setColor("Ivory Gold");
            p1.setFabric("Pure Handloom Cotton");
            p1.setImageUrl("https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80");
            p1.setImageUrls(List.of("https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80"));
            p1.setStatus("active");
            productRepo.save(p1);

            ProductEntity p2 = new ProductEntity();
            p2.setProductId("prod_demo_audio_02");
            p2.setSellerId("usr_demo_seller");
            p2.setStoreName("D-Zone Flagship Store");
            p2.setTitle("SonicPulse ANC Wireless Over-Ear Headphones");
            p2.setBrand("SonicPulse");
            p2.setCategory("Electronics & Audio");
            p2.setSubCategory("Wireless Headphones");
            p2.setDescription("40dB hybrid active noise cancellation, 50-hour battery life, and USB-C fast charging.");
            p2.setPrice(3499);
            p2.setMrp(5999);
            p2.setStock(18);
            p2.setSizes(List.of("Standard"));
            p2.setSizeStock(Map.of("Standard", 18));
            p2.setColor("Matte Obsidian");
            p2.setFabric("Acoustic Polymer & Memory Foam");
            p2.setImageUrl("https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80");
            p2.setImageUrls(List.of("https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80"));
            p2.setStatus("active");
            productRepo.save(p2);
        }

        // Seed signature Food & Restaurants dishes idempotently if absent
        if (productRepo.findAll().stream().noneMatch(p -> "Food & Restaurants".equals(p.getCategory()))) {
            ProductEntity f1 = new ProductEntity();
            f1.setProductId("prod_food_biryani_01");
            f1.setSellerId("usr_demo_seller");
            f1.setStoreName("Deccan Spice Kitchen");
            f1.setTitle("Hyderabadi Shahi Dum Biryani Bowl");
            f1.setBrand("Deccan Spice Kitchen");
            f1.setCategory("Food & Restaurants");
            f1.setSubCategory("Biryani & Pulao");
            f1.setDescription("Slow-cooked aromatic basmati rice layered with saffron, caramelized onions, raita & mirchi ka salan.");
            f1.setPrice(279);
            f1.setMrp(349);
            f1.setStock(40);
            f1.setSizes(List.of("Regular", "Full Plate", "Family Pack"));
            f1.setSizeStock(Map.of("Regular", 18, "Full Plate", 14, "Family Pack", 8));
            f1.setColor("Medium Spice");
            f1.setFabric("Hyderabadi Dum Style");
            f1.setAttributes(Map.of(
                    "dietaryType", "Non-Veg",
                    "cuisine", "Biryani & Mughlai",
                    "prepTimeMins", "20-25 mins",
                    "spiceLevel", "Medium",
                    "servingSize", "Serves 1-2 · 640 kcal"
            ));
            f1.setImageUrl("https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80");
            f1.setImageUrls(List.of("https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80"));
            f1.setStatus("active");
            productRepo.save(f1);

            ProductEntity f2 = new ProductEntity();
            f2.setProductId("prod_food_paneer_02");
            f2.setSellerId("usr_demo_seller");
            f2.setStoreName("Saffron Tandoor Pure Veg");
            f2.setTitle("Paneer Tikka Masala & 2 Butter Naan Combo");
            f2.setBrand("Saffron Tandoor Pure Veg");
            f2.setCategory("Food & Restaurants");
            f2.setSubCategory("North Indian & Curries");
            f2.setDescription("Char-grilled cottage cheese cubes simmered in rich tomato-cashew gravy with hot tandoori butter naan.");
            f2.setPrice(249);
            f2.setMrp(319);
            f2.setStock(45);
            f2.setSizes(List.of("Combo Pack", "Full Plate"));
            f2.setSizeStock(Map.of("Combo Pack", 25, "Full Plate", 20));
            f2.setColor("Pure Veg");
            f2.setFabric("Pure Veg Clay Tandoor");
            f2.setAttributes(Map.of(
                    "dietaryType", "Veg",
                    "cuisine", "North Indian",
                    "prepTimeMins", "18-22 mins",
                    "spiceLevel", "Mild",
                    "servingSize", "Serves 1-2 · 580 kcal"
            ));
            f2.setImageUrl("https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80");
            f2.setImageUrls(List.of("https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80"));
            f2.setStatus("active");
            productRepo.save(f2);

            ProductEntity f3 = new ProductEntity();
            f3.setProductId("prod_food_dosa_03");
            f3.setSellerId("usr_demo_seller");
            f3.setStoreName("Udupi Tiffin Express");
            f3.setTitle("Ghee Roast Masala Dosa & Sambar Platter");
            f3.setBrand("Udupi Tiffin Express");
            f3.setCategory("Food & Restaurants");
            f3.setSubCategory("South Indian Tiffins");
            f3.setDescription("Golden crisp fermented crepe filled with spiced potato masala, coconut chutney & hot tiffin sambar.");
            f3.setPrice(149);
            f3.setMrp(199);
            f3.setStock(50);
            f3.setSizes(List.of("Regular", "Combo Pack"));
            f3.setSizeStock(Map.of("Regular", 30, "Combo Pack", 20));
            f3.setColor("Pure Veg");
            f3.setFabric("Ghee Roast Crisp");
            f3.setAttributes(Map.of(
                    "dietaryType", "Veg",
                    "cuisine", "South Indian",
                    "prepTimeMins", "12-15 mins",
                    "spiceLevel", "Medium",
                    "servingSize", "Serves 1 · 390 kcal"
            ));
            f3.setImageUrl("https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80");
            f3.setImageUrls(List.of("https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80"));
            f3.setStatus("active");
            productRepo.save(f3);
        }

        if (spRepo.findById("usr_demo_supplier").isEmpty()) {
            ServiceProviderEntity sp = new ServiceProviderEntity();
            sp.setProviderId("usr_demo_supplier");
            sp.setBusinessName("Vikram Pro Home Care");
            sp.setOwnerName("Vikram Rao");
            sp.setCategories(List.of("AC & Appliance Repair", "Electrician, Plumber & Carpenter", "Cleaning & Pest Control"));
            sp.setCity("Bengaluru");
            sp.setCityKey("bengaluru");
            sp.setAreaName("Indiranagar");
            sp.setPostalCode("560038");
            sp.setPinPrefix("560");
            sp.setLat(12.9784);
            sp.setLng(77.6408);
            sp.setHasCoords(true);
            sp.setRadiusKm(25);
            sp.setExperienceYears(6);
            sp.setIsOnline(true);
            sp.setCompletedJobs(42);
            spRepo.save(sp);

            VendorKycEntity kyc = new VendorKycEntity();
            kyc.setKycId("kyc_usr_demo_supplier_service_supplier");
            kyc.setUserId("usr_demo_supplier");
            kyc.setUserEmail("partner@dzone.in");
            kyc.setVendorRole("service_supplier");
            kyc.setBusinessName("Vikram Pro Home Care");
            kyc.setLegalName("Vikram Rao");
            kyc.setProofType("Aadhaar Card");
            kyc.setProofNumber("123456789012");
            kyc.setProofNumberMasked("XXXXXXXX9012");
            kyc.setDocumentId("doc_demo_supplier");
            kyc.setDocumentFileName("aadhaar-verified.pdf");
            kyc.setDocumentMimeType("application/pdf");
            kyc.setDocumentSizeBytes(1024);
            kyc.setStatus("verified");
            kyc.setReviewNote("Auto-verified demo service supplier");
            kyc.setReviewedByEmail(primaryAdmin);
            kycRepo.save(kyc);

            ServiceOfferingEntity off = new ServiceOfferingEntity();
            off.setOfferingId("srv_demo_ac_01");
            off.setProviderId("usr_demo_supplier");
            off.setBusinessName("Vikram Pro Home Care");
            off.setCategory("AC & Appliance Repair");
            off.setTitle("Foam-Jet Split AC Deep Service & Gas Check");
            off.setDescription("Complete indoor & outdoor unit pressure wash, drain line flush, and cooling coil inspection with 30-day warranty.");
            off.setDurationMins(60);
            off.setPrice(599);
            off.setMrp(999);
            off.setVisitingCharge(149.0);
            off.setServiceCharge(450.0);
            off.setEstimateMin(599.0);
            off.setEstimateMax(1499.0);
            off.setPricingUnit("Per Split AC");
            off.setEstimateNote("Visiting fee included in base service. Any refrigerant gas top-up or capacitor replacement quoted after inspection.");
            off.setCostItems(List.of(
                    Map.of("label", "Doorstep Inspection & Diagnostics", "amount", 149),
                    Map.of("label", "Foam-Jet Indoor & Outdoor Wash", "amount", 450),
                    Map.of("label", "Optional Gas Top-Up (If Needed)", "amount", 900)
            ));
            off.setWarrantyDays(30);
            off.setCity("Bengaluru");
            off.setStock(15);
            off.setStatus("active");
            soRepo.save(off);
        }

        if (vendorLocationRepo.findById("usr_demo_supplier:service_provider").isEmpty()) {
            VendorLocationEntity loc = new VendorLocationEntity();
            loc.setId("usr_demo_supplier:service_provider");
            loc.setVendorId("usr_demo_supplier");
            loc.setVendorType("service_provider");
            loc.setBusinessName("Vikram Pro Home Care");
            loc.setOwnerName("Vikram Rao");
            loc.setCategories(List.of("AC & Appliance Repair", "Electrician, Plumber & Carpenter", "Cleaning & Pest Control"));
            loc.setCity("Bengaluru");
            loc.setAreaName("Indiranagar");
            loc.setPostalCode("560038");
            loc.setLat(12.9784);
            loc.setLng(77.6408);
            loc.setHasCoords(true);
            loc.setCoordsSource("gps");
            loc.setBaseRadiusKm(25);
            loc.setIsOnline(true);
            vendorLocationRepo.save(loc);
        }

        if (vendorLocationRepo.findById("usr_demo_seller:seller").isEmpty()) {
            VendorLocationEntity sLoc = new VendorLocationEntity();
            sLoc.setId("usr_demo_seller:seller");
            sLoc.setVendorId("usr_demo_seller");
            sLoc.setVendorType("seller");
            sLoc.setBusinessName("D-Zone Flagship Store");
            sLoc.setOwnerName("Priya Retail Hub");
            sLoc.setCategories(List.of("Apparel & Fashion", "Electronics & Audio", "Mobiles & Tablets", "Groceries & Essentials", "Food & Restaurants"));
            sLoc.setCity("Bengaluru");
            sLoc.setAreaName("MG Road");
            sLoc.setPostalCode("560001");
            sLoc.setLat(12.9756);
            sLoc.setLng(77.6066);
            sLoc.setHasCoords(true);
            sLoc.setCoordsSource("gps");
            sLoc.setBaseRadiusKm(25);
            sLoc.setIsOnline(true);
            vendorLocationRepo.save(sLoc);
        }

        verticalRegistryService.syncAllCatalogToVerticalTables();
        verticalAppSupportService.syncAllOrdersAndCarts();
        catalogMlService.trainFromDatabaseCatalog();
    }

    private void seedUserIfAbsent(String uid, String email, String name, String mode, String rawPass) {
        if (email == null || email.isBlank()) return;
        if (userRepo.findByEmailIgnoreCase(email).isPresent()) return;
        AppUserEntity u = new AppUserEntity();
        u.setUid(uid);
        u.setEmail(email);
        u.setDisplayName(name);
        u.setPasswordHash(passwordEncoder.encode(rawPass));
        u.setPhone("+91 9000000000");
        u.setAddressLine("MG Road, Indiranagar");
        u.setCity("Bengaluru");
        u.setPostalCode("560038");
        u.setAccountMode(mode);
        u.setEmailVerified(true);
        userRepo.save(u);
    }
}
