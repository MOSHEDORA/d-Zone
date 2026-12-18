package com.dzone.app.service;

import com.dzone.app.model.AreaDeliveryPricingEntity;
import com.dzone.app.repository.AreaDeliveryPricingRepository;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class DeliveryPricingService {

    public record SuggestedFuelBaseline(String city, String stateName, double petrolPricePerLitre) {}

    private static final List<SuggestedFuelBaseline> CITY_SUGGESTIONS = List.of(
            new SuggestedFuelBaseline("Kakinada", "Andhra Pradesh", 109.60),
            new SuggestedFuelBaseline("Rajahmundry", "Andhra Pradesh", 109.45),
            new SuggestedFuelBaseline("Vijayawada", "Andhra Pradesh", 109.25),
            new SuggestedFuelBaseline("Visakhapatnam", "Andhra Pradesh", 108.95),
            new SuggestedFuelBaseline("Tirupati", "Andhra Pradesh", 109.35),
            new SuggestedFuelBaseline("Hyderabad", "Telangana", 107.46),
            new SuggestedFuelBaseline("Bengaluru", "Karnataka", 102.92),
            new SuggestedFuelBaseline("Mysuru", "Karnataka", 102.60),
            new SuggestedFuelBaseline("Chennai", "Tamil Nadu", 100.80),
            new SuggestedFuelBaseline("Coimbatore", "Tamil Nadu", 101.20),
            new SuggestedFuelBaseline("Mumbai", "Maharashtra", 103.50),
            new SuggestedFuelBaseline("Pune", "Maharashtra", 104.20),
            new SuggestedFuelBaseline("New Delhi", "Delhi", 94.77),
            new SuggestedFuelBaseline("Delhi", "Delhi", 94.77),
            new SuggestedFuelBaseline("Noida", "Uttar Pradesh", 94.65),
            new SuggestedFuelBaseline("Lucknow", "Uttar Pradesh", 94.65),
            new SuggestedFuelBaseline("Kolkata", "West Bengal", 105.01),
            new SuggestedFuelBaseline("Kochi", "Kerala", 107.56),
            new SuggestedFuelBaseline("Jaipur", "Rajasthan", 104.72),
            new SuggestedFuelBaseline("Ahmedabad", "Gujarat", 94.65),
            new SuggestedFuelBaseline("Indore", "Madhya Pradesh", 106.47),
            new SuggestedFuelBaseline("Patna", "Bihar", 105.23),
            new SuggestedFuelBaseline("Bhubaneswar", "Odisha", 101.11),
            new SuggestedFuelBaseline("Chandigarh", "Chandigarh", 94.30)
    );

    private final AreaDeliveryPricingRepository pricingRepo;

    public DeliveryPricingService(AreaDeliveryPricingRepository pricingRepo) {
        this.pricingRepo = pricingRepo;
    }

    public SuggestedFuelBaseline suggestBaselineForArea(String city, String postalCode) {
        String c = city == null ? "" : city.trim().toLowerCase();
        String pin = postalCode == null ? "" : postalCode.trim();

        for (SuggestedFuelBaseline b : CITY_SUGGESTIONS) {
            String bc = b.city().toLowerCase();
            if (!c.isBlank() && (c.equals(bc) || c.contains(bc) || bc.contains(c)
                    || ("bangalore".equals(c) && "bengaluru".equals(bc)))) {
                return b;
            }
        }

        if (pin.length() >= 2) {
            int p2 = -1;
            try { p2 = Integer.parseInt(pin.substring(0, 2)); } catch (Exception ignored) {}
            if (p2 >= 51 && p2 <= 53) return new SuggestedFuelBaseline(cityOr(city, "Andhra Pradesh"), "Andhra Pradesh", 109.50);
            if (p2 == 50) return new SuggestedFuelBaseline(cityOr(city, "Telangana"), "Telangana", 107.46);
            if (p2 >= 56 && p2 <= 59) return new SuggestedFuelBaseline(cityOr(city, "Karnataka"), "Karnataka", 102.92);
            if (p2 == 11) return new SuggestedFuelBaseline(cityOr(city, "Delhi"), "Delhi", 94.77);
            if (p2 >= 40 && p2 <= 44) return new SuggestedFuelBaseline(cityOr(city, "Maharashtra"), "Maharashtra", 103.80);
            if (p2 >= 60 && p2 <= 64) return new SuggestedFuelBaseline(cityOr(city, "Tamil Nadu"), "Tamil Nadu", 100.90);
            if (p2 >= 67 && p2 <= 69) return new SuggestedFuelBaseline(cityOr(city, "Kerala"), "Kerala", 107.56);
            if (p2 >= 70 && p2 <= 74) return new SuggestedFuelBaseline(cityOr(city, "West Bengal"), "West Bengal", 105.01);
            if (p2 >= 30 && p2 <= 34) return new SuggestedFuelBaseline(cityOr(city, "Rajasthan"), "Rajasthan", 104.72);
            if (p2 >= 20 && p2 <= 28) return new SuggestedFuelBaseline(cityOr(city, "Uttar Pradesh"), "Uttar Pradesh", 94.65);
            if (p2 >= 36 && p2 <= 39) return new SuggestedFuelBaseline(cityOr(city, "Gujarat"), "Gujarat", 94.65);
        }

        return new SuggestedFuelBaseline(cityOr(city, "Standard Area"), "India Baseline", 104.50);
    }

    public Map<String, Object> calculateQuote(
            String city,
            String postalCode,
            Double distanceKm,
            String vertical,
            double subtotal
    ) {
        String cleanCity = city == null ? "" : city.trim();
        String cleanPin = postalCode == null ? "" : postalCode.trim();
        String vert = vertical == null ? "others" : vertical.trim().toLowerCase();
        boolean isMarketplace = "marketplace".equals(vert) || "others".equals(vert);

        // Lookup priority: Admin PIN override -> Admin City override -> Admin Global Default -> Suggested Baseline
        Optional<AreaDeliveryPricingEntity> adminRule = Optional.empty();
        if (!cleanPin.isBlank()) {
            adminRule = pricingRepo.findFirstByAreaKeyIgnoreCase("pin:" + cleanPin)
                    .filter(AreaDeliveryPricingEntity::isConfiguredByAdmin);
        }
        if (adminRule.isEmpty() && !cleanCity.isBlank()) {
            adminRule = pricingRepo.findFirstByAreaKeyIgnoreCase("city:" + cleanCity.toLowerCase())
                    .filter(AreaDeliveryPricingEntity::isConfiguredByAdmin);
        }
        if (adminRule.isEmpty()) {
            adminRule = pricingRepo.findFirstByAreaKeyIgnoreCase("default")
                    .filter(AreaDeliveryPricingEntity::isConfiguredByAdmin);
        }

        SuggestedFuelBaseline baseline = suggestBaselineForArea(cleanCity, cleanPin);

        boolean fromAdmin = adminRule.isPresent();
        double petrolRate = fromAdmin ? adminRule.get().getPetrolPricePerLitre() : baseline.petrolPricePerLitre();
        double mileage = fromAdmin ? Math.max(15.0, adminRule.get().getBikeMileageKmPerLitre()) : 45.0;
        double baseFee = fromAdmin ? Math.max(0.0, adminRule.get().getBaseFee()) : 14.0;
        double perKmMargin = fromAdmin ? Math.max(0.0, adminRule.get().getPerKmMarginFee()) : 2.0;
        double surgeFee = fromAdmin ? Math.max(0.0, adminRule.get().getSurgeFee()) : 0.0;
        double freeThreshold = fromAdmin
                ? (isMarketplace ? adminRule.get().getMarketplaceFreeThreshold() : adminRule.get().getHyperlocalFreeThreshold())
                : (isMarketplace ? 1999.0 : 299.0);

        double effectiveDistanceKm = (distanceKm != null && distanceKm > 0.1)
                ? round2(distanceKm)
                : (isMarketplace ? 16.0 : 4.5);

        double fuelCostPerKm = round2(petrolRate / mileage);
        double fuelCost = round2(effectiveDistanceKm * fuelCostPerKm);
        double riderHandlingCost = isMarketplace
                ? round2(Math.max(25.0, baseFee * 2.0) + Math.min(85.0, effectiveDistanceKm * perKmMargin * 1.4))
                : round2(baseFee + effectiveDistanceKm * perKmMargin);

        double rawDeliveryFee = Math.max(10.0, Math.round(fuelCost + riderHandlingCost + surgeFee));
        boolean complimentary = subtotal > 0 && freeThreshold > 0 && subtotal >= freeThreshold;
        double finalDeliveryFee = complimentary ? 0.0 : rawDeliveryFee;

        String areaLabel = !cleanCity.isBlank()
                ? (!cleanPin.isBlank() ? cleanCity + " (" + cleanPin + ")" : cleanCity)
                : (!cleanPin.isBlank() ? "PIN " + cleanPin : baseline.city());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("areaLabel", areaLabel);
        out.put("city", !cleanCity.isBlank() ? cleanCity : baseline.city());
        out.put("postalCode", cleanPin);
        out.put("stateName", fromAdmin && !adminRule.get().getStateName().isBlank() ? adminRule.get().getStateName() : baseline.stateName());
        out.put("vertical", vert);
        out.put("pricingSource", fromAdmin ? "admin" : "suggested");
        out.put("configuredByAdmin", fromAdmin);
        out.put("petrolPricePerLitre", round2(petrolRate));
        out.put("bikeMileageKmPerLitre", round2(mileage));
        out.put("fuelCostPerKm", fuelCostPerKm);
        out.put("effectiveDistanceKm", effectiveDistanceKm);
        out.put("fuelCost", fuelCost);
        out.put("baseFee", round2(baseFee));
        out.put("perKmMarginFee", round2(perKmMargin));
        out.put("riderHandlingCost", riderHandlingCost);
        out.put("surgeFee", round2(surgeFee));
        out.put("rawDeliveryFee", rawDeliveryFee);
        out.put("freeDeliveryThreshold", round2(freeThreshold));
        out.put("complimentary", complimentary);
        out.put("finalDeliveryFee", finalDeliveryFee);
        out.put("suggestionNote", fromAdmin
                ? "Admin-configured area petrol & delivery tariff applied."
                : "Suggested baseline rate (" + baseline.stateName() + " ₹" + round2(petrolRate) + "/L) — active until Admin overrides.");
        return out;
    }

    public Map<String, Object> listAllRatesAndSuggestions() {
        List<AreaDeliveryPricingEntity> adminOverrides = pricingRepo.findAllByOrderByUpdatedAtDesc();
        Set<String> overriddenCities = new HashSet<>();
        for (AreaDeliveryPricingEntity e : adminOverrides) {
            if (!e.getCity().isBlank()) overriddenCities.add(e.getCity().trim().toLowerCase());
        }

        List<Map<String, Object>> suggestedDefaults = new ArrayList<>();
        for (SuggestedFuelBaseline b : CITY_SUGGESTIONS) {
            boolean hasOverride = overriddenCities.contains(b.city().toLowerCase());
            Map<String, Object> sampleQuote = calculateQuote(b.city(), "", 4.5, "kirana", 0.0);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("city", b.city());
            row.put("stateName", b.stateName());
            row.put("petrolPricePerLitre", b.petrolPricePerLitre());
            row.put("fuelCostPerKm", sampleQuote.get("fuelCostPerKm"));
            row.put("sampleHyperlocalFee", sampleQuote.get("rawDeliveryFee"));
            row.put("hasAdminOverride", hasOverride);
            suggestedDefaults.add(row);
        }

        return Map.of(
                "adminOverrides", adminOverrides,
                "suggestedBaselines", suggestedDefaults
        );
    }

    public AreaDeliveryPricingEntity saveAdminPricing(AuthUserPrincipal admin, Map<String, Object> body) {
        String rawPin = str(body.get("postalCode"));
        String rawCity = str(body.get("city"));
        String areaKey = !rawPin.isBlank()
                ? "pin:" + rawPin
                : (!rawCity.isBlank() ? "city:" + rawCity.toLowerCase() : "default");

        AreaDeliveryPricingEntity ent = pricingRepo.findFirstByAreaKeyIgnoreCase(areaKey)
                .orElseGet(AreaDeliveryPricingEntity::new);
        ent.setPricingId(areaKey.replaceAll("[^a-zA-Z0-9:_\\-]", "_"));
        ent.setAreaKey(areaKey);
        ent.setCity(clamp(rawCity, 80));
        ent.setPostalCode(clamp(rawPin, 16));
        ent.setStateName(clamp(strOr(body.get("stateName"), suggestBaselineForArea(rawCity, rawPin).stateName()), 80));
        ent.setPetrolPricePerLitre(Math.max(50.0, num(body.get("petrolPricePerLitre"), suggestBaselineForArea(rawCity, rawPin).petrolPricePerLitre())));
        ent.setBikeMileageKmPerLitre(Math.max(15.0, num(body.get("bikeMileageKmPerLitre"), 45.0)));
        ent.setBaseFee(Math.max(0.0, num(body.get("baseFee"), 14.0)));
        ent.setPerKmMarginFee(Math.max(0.0, num(body.get("perKmMarginFee"), 2.0)));
        ent.setSurgeFee(Math.max(0.0, num(body.get("surgeFee"), 0.0)));
        ent.setHyperlocalFreeThreshold(Math.max(0.0, num(body.get("hyperlocalFreeThreshold"), 299.0)));
        ent.setMarketplaceFreeThreshold(Math.max(0.0, num(body.get("marketplaceFreeThreshold"), 1999.0)));
        ent.setConfiguredByAdmin(true);
        ent.setUpdatedBy(clamp(admin != null ? admin.email() : "admin", 120));
        ent.setNotes(clamp(str(body.get("notes")), 240));
        return pricingRepo.save(ent);
    }

    public void deleteAdminPricing(String pricingId) {
        pricingRepo.findById(pricingId).ifPresent(pricingRepo::delete);
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private String cityOr(String c, String fb) {
        return (c == null || c.trim().isEmpty()) ? fb : c.trim();
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private String clamp(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
    private double num(Object o, double fb) {
        if (o instanceof Number n) return n.doubleValue();
        try { return o == null ? fb : Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
}
