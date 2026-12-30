package com.dzone.app.config;

import com.dzone.app.classifieds.ClassifiedListingEntity;
import com.dzone.app.classifieds.ClassifiedListingRepository;
import com.dzone.app.volunteer.VolunteerProfileEntity;
import com.dzone.app.volunteer.VolunteerProfileRepository;
import com.dzone.app.volunteer.VolunteerRequestEntity;
import com.dzone.app.volunteer.VolunteerRequestRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Seeds isolated demo records for D-Zone ReUse (Pre-Owned Market) and Volunteer Hub
 * strictly when those dedicated tables are empty. Does not touch any e-commerce tables.
 */
@Component
public class CommunityDataSeeder implements ApplicationRunner {

    private final ClassifiedListingRepository classifiedRepo;
    private final VolunteerProfileRepository volunteerProfileRepo;
    private final VolunteerRequestRepository volunteerRequestRepo;

    public CommunityDataSeeder(
            ClassifiedListingRepository classifiedRepo,
            VolunteerProfileRepository volunteerProfileRepo,
            VolunteerRequestRepository volunteerRequestRepo
    ) {
        this.classifiedRepo = classifiedRepo;
        this.volunteerProfileRepo = volunteerProfileRepo;
        this.volunteerRequestRepo = volunteerRequestRepo;
    }

    @Override
    public void run(ApplicationArguments args) {
        seedClassifieds();
        seedVolunteerHub();
    }

    private void seedClassifieds() {
        if (classifiedRepo.count() > 0) return;
        Instant now = Instant.now();

        List<ClassifiedListingEntity> seeds = List.of(
                buildAd("ad-seed-iphone14", "seed-seller-arjun", "Arjun Reddy", "9848011223",
                        "iPhone 14 Pro 256GB — Deep Purple (Mint Condition)",
                        "Mobiles & Tablets", "Smartphones", "Apple", "Like New", 2024, "1.5 years old",
                        true, true, false, "",
                        "Single-hand used iPhone 14 Pro 256GB with 91% battery health. Original box, braided cable, and GST bill available. Zero scratches, always kept in Spigen case with tempered glass.",
                        54500, true, false, "Hyderabad", "Madhapur", "500081",
                        "/assets/classifieds/iphone-used.jpg", true, 184, 29, now.minus(2, ChronoUnit.HOURS)),
                buildAd("ad-seed-royalenfield", "seed-seller-karthik", "Karthik Varma", "9959022334",
                        "Royal Enfield Classic 350 (2023) — Signals Marsh Grey",
                        "Cars & Bikes", "Motorcycles", "Royal Enfield", "Gently Used", 2023, "2.8 years old",
                        true, false, true, "Extended engine warranty valid till May 2027",
                        "Well maintained Classic 350 with only 11,400 km driven. Complete showroom service history, comprehensive insurance valid till Nov 2027, dual-channel ABS, leg guard & touring backrest included.",
                        158000, true, false, "Hyderabad", "Gachibowli", "500032",
                        "/assets/classifieds/bike-used.jpg", true, 312, 47, now.minus(5, ChronoUnit.HOURS)),
                buildAd("ad-seed-sofa", "seed-seller-sneha", "Sneha Kulkarni", "9701033445",
                        "Teak Wood 5-Seater L-Shape Sofa with Washable Covers",
                        "Furniture & Home", "Sofas & Dining", "Urban Ladder", "Gently Used", 2024, "1.2 years old",
                        true, false, false, "",
                        "Relocating to Bengaluru next month, selling our sturdy solid teak 5-seater L-shape sofa with beige linen cushions. Pet-free and smoke-free home. Buyer arranges local tempo pickup.",
                        21500, true, false, "Hyderabad", "Jubilee Hills", "500033",
                        "/assets/classifieds/sofa-used.jpg", false, 142, 22, now.minus(1, ChronoUnit.DAYS)),
                buildAd("ad-seed-macbook", "seed-seller-rohan", "Rohan Deshmukh", "9885044556",
                        "MacBook Air M2 (13-inch, 16GB/512GB) — Midnight",
                        "Electronics & Appliances", "Laptops", "Apple", "Like New", 2025, "10 months old",
                        true, true, true, "Apple Care+ valid till Feb 2027",
                        "Upgrading to M4 Pro for video editing. Cycle count is only 38. Comes with original 35W dual-port charger, box, invoice, and leather sleeve. Price slightly negotiable for serious local buyers.",
                        68000, true, false, "Bengaluru", "Indiranagar", "560038",
                        "/assets/classifieds/laptop-used.jpg", true, 265, 51, now.minus(14, ChronoUnit.HOURS)),
                buildAd("ad-seed-bicycle", "seed-seller-meera", "Meera Nair", "9000055667",
                        "Firefox Hybrid 21-Speed Gear Bicycle (Adult 27.5\")",
                        "Books & Sports", "Bicycles", "Firefox", "Used", 2024, "2 years old",
                        false, false, false, "",
                        "Lightweight aluminum frame hybrid cycle with Shimano 21-speed gears and front disc brake. Recently tuned with new handlebar grips and rear LED taillight. Free helmet included.",
                        7800, true, false, "Hyderabad", "Banjara Hills", "500034",
                        "/assets/classifieds/cycle-used.jpg", false, 96, 15, now.minus(2, ChronoUnit.DAYS)),
                buildAd("ad-seed-books-free", "seed-seller-ananya", "Ananya Rao", "9666066778",
                        "Engineering & Coding Textbook Bundle (12 Books — Giveaway)",
                        "Books & Sports", "Books", "Assorted", "Used", 2023, "3 years old",
                        false, false, false, "",
                        "Giving away 12 clean Computer Science & GATE preparation textbooks (CLRS, OS, DBMS, Networks, Java) for free to any needy student. Pickup from Kukatpally metro station.",
                        0, false, true, "Hyderabad", "Kukatpally", "500072",
                        "/assets/classifieds/books-used.jpg", false, 208, 38, now.minus(8, ChronoUnit.HOURS))
        );
        classifiedRepo.saveAll(seeds);
    }

    private ClassifiedListingEntity buildAd(
            String id, String sellerId, String sellerName, String phone,
            String title, String category, String subCategory, String brand,
            String condition, int year, String age,
            boolean bill, boolean box, boolean warranty, String warrantyDetails,
            String description, double price, boolean negotiable, boolean freeGiveaway,
            String city, String area, String pincode, String imgUrl,
            boolean featured, int views, int favs, Instant bumpedAt
    ) {
        ClassifiedListingEntity e = new ClassifiedListingEntity();
        e.setListingId(id);
        e.setSellerId(sellerId);
        e.setSellerName(sellerName);
        e.setSellerPhone(phone);
        e.setHidePhone(false);
        e.setTitle(title);
        e.setCategory(category);
        e.setSubCategory(subCategory);
        e.setBrand(brand);
        e.setConditionGrade(condition);
        e.setPurchaseYear(year);
        e.setItemAge(age);
        e.setHasBill(bill);
        e.setHasBox(box);
        e.setHasWarranty(warranty);
        e.setWarrantyDetails(warrantyDetails);
        e.setDescription(description);
        e.setPrice(price);
        e.setNegotiable(negotiable);
        e.setFreeGiveaway(freeGiveaway);
        e.setCity(city);
        e.setArea(area);
        e.setPincode(pincode);
        e.setImageUrl(imgUrl);
        e.setImageUrlsJson("[\"" + imgUrl + "\"]");
        e.setStatus("active");
        e.setFeatured(featured);
        e.setViewsCount(views);
        e.setFavoritesCount(favs);
        e.setBumpedAt(bumpedAt);
        e.setCreatedAt(bumpedAt);
        e.setUpdatedAt(bumpedAt);
        return e;
    }

    private void seedVolunteerHub() {
        if (volunteerProfileRepo.count() == 0) {
            List<VolunteerProfileEntity> donors = List.of(
                    buildVolunteer("seed-vol-1", "Ravi Teja", "9848123456", "Hyderabad", "Madhapur", "500081",
                            "O-", true, "2026-06-15", 28, 72, true, true, true, false, true, false,
                            true, "Two-Wheeler", "available", "Anytime", "Regular blood donor & weekend food distributor.", 9, 140, 4),
                    buildVolunteer("seed-vol-2", "Priya Sharma", "9848654321", "Hyderabad", "Banjara Hills", "500034",
                            "B+", true, "2026-07-20", 26, 58, true, true, true, true, false, true,
                            false, "None", "available", "Evening", "Coordinates surplus meal pickups from local caterers.", 14, 320, 3),
                    buildVolunteer("seed-vol-3", "Imran Siddiqui", "9700987654", "Hyderabad", "Gachibowli", "500032",
                            "A+", true, "", 31, 76, true, true, false, false, true, true,
                            true, "Car", "available", "Anytime", "Has hatchback car — happy to carry food crates & emergency aid.", 11, 210, 2),
                    buildVolunteer("seed-vol-4", "Divya Menon", "9611223344", "Bengaluru", "Koramangala", "560034",
                            "AB+", true, "2026-08-01", 29, 60, false, true, true, true, true, false,
                            true, "Two-Wheeler", "weekends", "Morning", "Weekend community kitchen volunteer & medical aid runner.", 7, 95, 2)
            );
            volunteerProfileRepo.saveAll(donors);
        }

        if (volunteerRequestRepo.count() == 0) {
            String today = LocalDate.now().toString();
            String tomorrow = LocalDate.now().plusDays(1).toString();
            List<VolunteerRequestEntity> reqs = List.of(
                    buildReq("vreq-seed-blood1", "blood", "Urgent O- Blood Needed for Emergency Surgery",
                            "Patient undergoing orthopedic surgery at Apollo Jubilee Hills needs 2 units of O- (or compatible) whole blood before 7 PM today. Attendant available at blood bank reception.",
                            "seed-vol-2", "Priya Sharma", "9848654321", "critical", "open",
                            "Hyderabad", "Jubilee Hills", "Apollo Hospitals Blood Bank, Road No. 72", "500033",
                            "O-", 2, "Apollo Hospitals", "", "", "2 Units", 0,
                            false, 2, 0, today, "Before 7:00 PM", today + " 19:00",
                            "/assets/volunteer/blood-drive.jpg", 3),
                    buildReq("vreq-seed-food1", "food_donation", "50 Fresh Veg Meal Boxes Ready for Distribution",
                            "Corporate lunch wrapped up early — 50 hygienic sealed veg biryani & curd rice boxes ready for pickup. Looking for 3 volunteers with bikes or a car to distribute near Secunderabad railway shelter.",
                            "seed-vol-3", "Imran Siddiqui", "9700987654", "urgent", "open",
                            "Hyderabad", "Madhapur", "Cyber Towers Gate 2, Hitech City", "500081",
                            "", 0, "", "Cooked Meals", "Pure Veg", "50 Meal Boxes", 50,
                            true, 3, 1, today, "Pickup within 3 hrs", today + " 20:00",
                            "/assets/volunteer/food-share.jpg", 4),
                    buildReq("vreq-seed-drive1", "food_distribution", "Sunday Morning Breakfast Drive — Govt Hospital Gate",
                            "Serving hot idli, sambar, and drinking water to 120 patient attendants outside Gandhi Hospital. Come join our friendly volunteer crew for packing and serving!",
                            "seed-vol-1", "Ravi Teja", "9848123456", "normal", "open",
                            "Hyderabad", "Secunderabad", "Gandhi Hospital Main Gate", "500003",
                            "", 0, "", "Cooked Meals", "Pure Veg", "120 Breakfast Plates", 120,
                            true, 8, 3, tomorrow, "7:30 AM – 10:00 AM", tomorrow + " 10:00",
                            "/assets/volunteer/food-share.jpg", 5),
                    buildReq("vreq-seed-blood2", "blood", "Platelets / B+ Donor Needed for Dengue Recovery",
                            "Requesting 1 unit of B+ blood / SDP platelets at Yashoda Hospital Somajiguda tomorrow morning. Family will reimburse travel expenses.",
                            "seed-vol-1", "Ravi Teja", "9848123456", "urgent", "open",
                            "Hyderabad", "Somajiguda", "Yashoda Hospitals, Raj Bhavan Road", "500082",
                            "B+", 1, "Yashoda Hospitals", "", "", "1 Unit", 0,
                            false, 1, 0, tomorrow, "9:00 AM – 12:00 PM", tomorrow + " 12:00",
                            "/assets/volunteer/blood-drive.jpg", 2),
                    buildReq("vreq-seed-clothes1", "clothes", "Winter Blankets & Kids Clothes Collection Drive",
                            "Collecting gently used sweaters, blankets, and school shoes for 45 children at Asha Home. Helpers welcome to sort and drop off packets.",
                            "seed-vol-4", "Divya Menon", "9611223344", "normal", "open",
                            "Bengaluru", "Koramangala", "BDA Complex Community Hall", "560034",
                            "", 0, "", "", "", "45 Kits Target", 0,
                            true, 5, 2, tomorrow, "4:00 PM – 6:30 PM", "",
                            "/assets/volunteer/community-help.jpg", 2)
            );
            volunteerRequestRepo.saveAll(reqs);
        }
    }

    private VolunteerProfileEntity buildVolunteer(
            String uid, String name, String phone, String city, String area, String pincode,
            String bloodGroup, boolean blood, String lastDate, int age, int weight,
            boolean foodDonate, boolean foodDist, boolean clothes, boolean med, boolean transport, boolean shelter,
            boolean hasVehicle, String vehicleType, String availability, String slot, String bio,
            int helps, int meals, int bloodCount
    ) {
        VolunteerProfileEntity p = new VolunteerProfileEntity();
        p.setUserId(uid);
        p.setFullName(name);
        p.setPhone(phone);
        p.setCity(city);
        p.setArea(area);
        p.setPincode(pincode);
        p.setBloodGroup(bloodGroup);
        p.setWillingBloodDonate(blood);
        p.setLastBloodDonationDate(lastDate);
        p.setAge(age);
        p.setWeightKg(weight);
        p.setWillingFoodDonate(foodDonate);
        p.setWillingFoodDistribute(foodDist);
        p.setWillingClothesDonate(clothes);
        p.setWillingMedicineHelp(med);
        p.setWillingTransportHelp(transport);
        p.setWillingShelterHelp(shelter);
        p.setHasVehicle(hasVehicle);
        p.setVehicleType(vehicleType);
        p.setAvailabilityStatus(availability);
        p.setPreferredTimeSlot(slot);
        p.setBio(bio);
        p.setCompletedHelpsCount(helps);
        p.setMealsDistributedCount(meals);
        p.setBloodDonationsCount(bloodCount);
        p.setActive(true);
        return p;
    }

    private VolunteerRequestEntity buildReq(
            String id, String type, String title, String desc, String creatorId, String creatorName, String phone,
            String urgency, String status, String city, String area, String address, String pincode,
            String bloodGroup, int units, String hospital, String foodType, String diet, String qty, int meals,
            boolean needsHelpers, int helpersNeeded, int helpersJoined,
            String eventDate, String eventTime, String expiresAt, String imageUrl, int notified
    ) {
        VolunteerRequestEntity r = new VolunteerRequestEntity();
        r.setRequestId(id);
        r.setRequestType(type);
        r.setTitle(title);
        r.setDescription(desc);
        r.setCreatorId(creatorId);
        r.setCreatorName(creatorName);
        r.setContactPhone(phone);
        r.setUrgency(urgency);
        r.setStatus(status);
        r.setCity(city);
        r.setArea(area);
        r.setAddress(address);
        r.setPincode(pincode);
        r.setBloodGroupNeeded(bloodGroup);
        r.setUnitsNeeded(units);
        r.setHospitalName(hospital);
        r.setFoodType(foodType);
        r.setDietaryType(diet);
        r.setQuantityLabel(qty);
        r.setMealsCount(meals);
        r.setNeedsDistributionHelpers(needsHelpers);
        r.setHelpersNeeded(helpersNeeded);
        r.setHelpersJoined(helpersJoined);
        r.setEventDate(eventDate);
        r.setEventTime(eventTime);
        r.setExpiresAt(expiresAt);
        r.setImageUrl(imageUrl);
        r.setNotifiedCount(notified);
        return r;
    }
}
