package com.dzone.app.config;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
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
            PasswordEncoder passwordEncoder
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
            store.setRegisteredCategories(List.of("Apparel & Fashion", "Electronics & Audio", "Mobiles & Tablets", "Groceries & Essentials"));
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
            sLoc.setCategories(List.of("Apparel & Fashion", "Electronics & Audio", "Mobiles & Tablets", "Groceries & Essentials"));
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
