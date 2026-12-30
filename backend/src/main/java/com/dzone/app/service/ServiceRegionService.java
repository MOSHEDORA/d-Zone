package com.dzone.app.service;

import com.dzone.app.model.SellerStoreEntity;
import com.dzone.app.model.ServiceRegionConfigEntity;
import com.dzone.app.model.VendorLocationEntity;
import com.dzone.app.repository.SellerStoreRepository;
import com.dzone.app.repository.ServiceRegionConfigRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
public class ServiceRegionService {

    public static final String DEFAULT_CONFIG_ID = "default";
    public static final String DEFAULT_INITIAL_CITY = "Kakinada";

    public static final List<String> SUGGESTED_CITIES = List.of(
            "Kakinada",
            "Rajahmundry",
            "Vijayawada",
            "Visakhapatnam",
            "Hyderabad",
            "Bengaluru",
            "Chennai",
            "Mumbai",
            "Delhi",
            "Pune",
            "Kolkata",
            "Jaipur",
            "Tirupati"
    );

    private final ServiceRegionConfigRepository configRepo;
    private final SellerStoreRepository sellerRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final RealtimeEventService sse;

    public ServiceRegionService(
            ServiceRegionConfigRepository configRepo,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo,
            RealtimeEventService sse
    ) {
        this.configRepo = configRepo;
        this.sellerRepo = sellerRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.sse = sse;
    }

    public ServiceRegionConfigEntity getOrCreateConfig() {
        ServiceRegionConfigEntity cfg = configRepo.findById(DEFAULT_CONFIG_ID).orElseGet(() -> {
            ServiceRegionConfigEntity created = new ServiceRegionConfigEntity();
            created.setConfigId(DEFAULT_CONFIG_ID);
            created.setRestrictToConfiguredRegions(true);
            String initialCity = sellerRepo.findAll().stream()
                    .filter(s -> s.getCity() != null && !s.getCity().isBlank())
                    .filter(s -> !"usr_demo_seller".equals(s.getSellerId()) && !s.getSellerId().startsWith("usr_demo_"))
                    .map(s -> s.getCity().trim())
                    .findFirst()
                    .orElse(DEFAULT_INITIAL_CITY);
            created.setActiveCitiesCsv(initialCity);
            created.setActivePincodePrefixesCsv("");
            created.setOutOfAreaMessage("");
            return configRepo.save(created);
        });
        if (cfg.getUpdatedByEmail() == null || cfg.getUpdatedByEmail().isBlank()) {
            boolean changed = false;
            List<String> current = new ArrayList<>(parseCsvList(cfg.getActiveCitiesCsv()));
            for (SellerStoreEntity s : sellerRepo.findAll()) {
                if (s.getSellerId() == null || s.getSellerId().startsWith("usr_demo_")) continue;
                String rawCity = s.getCity() == null ? "" : s.getCity().trim();
                if (rawCity.length() < 2) continue;
                if (appendCityIfMissing(current, rawCity)) {
                    changed = true;
                }
            }
            if (changed) {
                cfg.setActiveCitiesCsv(String.join(", ", current));
                cfg = configRepo.save(cfg);
            }
        }
        return cfg;
    }

    @Transactional
    public void syncUnconfiguredDefaultWithSellerCity(String sellerId, String city) {
        if (sellerId == null || sellerId.isBlank() || sellerId.startsWith("usr_demo_")) {
            return;
        }
        String cleanCity = city == null ? "" : city.trim();
        if (cleanCity.length() < 2) {
            return;
        }
        ServiceRegionConfigEntity cfg = getOrCreateConfig();
        if (cfg.getUpdatedByEmail() != null && !cfg.getUpdatedByEmail().isBlank()) {
            return;
        }
        List<String> current = new ArrayList<>(parseCsvList(cfg.getActiveCitiesCsv()));
        if (appendCityIfMissing(current, cleanCity)) {
            cfg.setActiveCitiesCsv(String.join(", ", current));
            configRepo.save(cfg);
            sse.publish("admin", null);
            sse.publish("regions", null);
        }
    }

    private boolean appendCityIfMissing(List<String> list, String cityToAdd) {
        String targetNorm = GeoDispatchService.normalizeCityName(cityToAdd);
        if (targetNorm.isBlank()) return false;
        for (String existing : list) {
            if (GeoDispatchService.normalizeCityName(existing).equals(targetNorm)) {
                return false;
            }
        }
        list.add(cityToAdd.length() > 60 ? cityToAdd.substring(0, 60) : cityToAdd);
        return true;
    }

    public Map<String, Object> getPublicRegionSummary() {
        ServiceRegionConfigEntity cfg = getOrCreateConfig();
        List<String> cities = parseCsvList(cfg.getActiveCitiesCsv());
        List<String> pinPrefixes = parseCsvList(cfg.getActivePincodePrefixesCsv());
        List<Map<String, Object>> sellerCityZones = detectSellerCityZones();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("restrictToConfiguredRegions", cfg.isRestrictToConfiguredRegions());
        out.put("allowIntercityOrders", cfg.isAllowIntercityOrders());
        out.put("activeCities", cities);
        out.put("activePincodePrefixes", pinPrefixes);
        out.put("detectedSellerCities", sellerCityZones);
        out.put("outOfAreaMessage", cfg.getOutOfAreaMessage());
        out.put("summaryLabel", !cfg.isRestrictToConfiguredRegions()
                ? (cfg.isAllowIntercityOrders() ? "All Cities Open (Pan-India)" : "All Cities Open (In-City Only)")
                : cities.isEmpty()
                    ? "Paused (No active city configured)"
                    : String.join(", ", cities) + (cfg.isAllowIntercityOrders() ? "" : " · In-City Only"));
        out.put("updatedAt", cfg.getUpdatedAt() != null ? cfg.getUpdatedAt().toString() : null);
        return out;
    }

    private List<Map<String, Object>> detectSellerCityZones() {
        Map<String, Set<String>> pinsByCity = new LinkedHashMap<>();
        Map<String, Integer> countByCity = new LinkedHashMap<>();
        Map<String, String> displayCityByKey = new LinkedHashMap<>();
        for (SellerStoreEntity s : sellerRepo.findAll()) {
            String rawCity = s.getCity() == null ? "" : s.getCity().trim();
            if (rawCity.isBlank()) continue;
            String key = GeoDispatchService.normalizeCityName(rawCity);
            displayCityByKey.putIfAbsent(key, rawCity);
            countByCity.merge(key, 1, Integer::sum);
            pinsByCity.computeIfAbsent(key, k -> new LinkedHashSet<>());
        }
        for (VendorLocationEntity vl : vendorLocationRepo.findAll()) {
            if (!"seller".equalsIgnoreCase(vl.getVendorType())) continue;
            String rawCity = vl.getCity() == null ? "" : vl.getCity().trim();
            if (rawCity.isBlank()) continue;
            String key = GeoDispatchService.normalizeCityName(rawCity);
            displayCityByKey.putIfAbsent(key, rawCity);
            if (vl.getPostalCode() != null && !vl.getPostalCode().isBlank()) {
                pinsByCity.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(vl.getPostalCode().trim());
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (String key : displayCityByKey.keySet()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("city", displayCityByKey.get(key));
            m.put("storeCount", countByCity.getOrDefault(key, 1));
            m.put("postalCodes", new ArrayList<>(pinsByCity.getOrDefault(key, Set.of())));
            out.add(m);
        }
        return out;
    }

    public Map<String, Object> getAdminRegionConfig() {
        ServiceRegionConfigEntity cfg = getOrCreateConfig();
        Map<String, Object> out = new LinkedHashMap<>(getPublicRegionSummary());
        out.put("suggestedCities", SUGGESTED_CITIES);
        out.put("updatedByEmail", cfg.getUpdatedByEmail());
        return out;
    }

    @Transactional
    public Map<String, Object> updateAdminRegionConfig(AuthUserPrincipal admin, Map<String, Object> body) {
        ServiceRegionConfigEntity cfg = getOrCreateConfig();
        if (body.containsKey("restrictToConfiguredRegions")) {
            cfg.setRestrictToConfiguredRegions(Boolean.TRUE.equals(body.get("restrictToConfiguredRegions")));
        }
        if (body.containsKey("allowIntercityOrders")) {
            cfg.setAllowIntercityOrders(Boolean.TRUE.equals(body.get("allowIntercityOrders")));
        }

        List<String> nextCities = parseCitiesInput(body.get("activeCities"), body.get("activeCitiesCsv"));
        if (body.containsKey("activeCities") || body.containsKey("activeCitiesCsv")) {
            if (cfg.isRestrictToConfiguredRegions() && nextCities.isEmpty()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Add at least one active city/region or turn off region restriction."
                );
            }
            cfg.setActiveCitiesCsv(String.join(", ", nextCities));
        }

        if (body.containsKey("activePincodePrefixes") || body.containsKey("activePincodePrefixesCsv")) {
            List<String> prefixes = parsePinsInput(body.get("activePincodePrefixes"), body.get("activePincodePrefixesCsv"));
            cfg.setActivePincodePrefixesCsv(String.join(", ", prefixes));
        }

        if (body.containsKey("outOfAreaMessage")) {
            String msg = body.get("outOfAreaMessage") == null ? "" : String.valueOf(body.get("outOfAreaMessage")).trim();
            cfg.setOutOfAreaMessage(msg.length() <= 320 ? msg : msg.substring(0, 320));
        }

        cfg.setUpdatedByEmail(admin.email());
        configRepo.save(cfg);
        sse.publishEvent("admin", null, DEFAULT_CONFIG_ID, "regions_updated");
        sse.publishEvent("regions", null, DEFAULT_CONFIG_ID, cfg.isAllowIntercityOrders() ? "intercity_enabled" : "intercity_blocked");
        return getAdminRegionConfig();
    }

    public Map<String, Object> checkAvailability(String city, String postalCode) {
        ServiceRegionConfigEntity cfg = getOrCreateConfig();
        List<String> cities = parseCsvList(cfg.getActiveCitiesCsv());
        List<String> pinPrefixes = parseCsvList(cfg.getActivePincodePrefixesCsv());
        String cleanCity = city == null ? "" : city.trim();
        String cleanPin = postalCode == null ? "" : postalCode.trim().replaceAll("\\s+", "");

        boolean allowed = isCityAndPinAllowed(cfg, cities, pinPrefixes, cleanCity, cleanPin);
        String msg = allowed ? "" : buildUnavailableMessage(cfg, cities, pinPrefixes, cleanCity, cleanPin);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("serviceable", allowed);
        out.put("restrictToConfiguredRegions", cfg.isRestrictToConfiguredRegions());
        out.put("allowIntercityOrders", cfg.isAllowIntercityOrders());
        out.put("requestedCity", cleanCity);
        out.put("requestedPostalCode", cleanPin);
        out.put("activeCities", cities);
        out.put("activePincodePrefixes", pinPrefixes);
        out.put("message", msg);
        return out;
    }

    public void assertServiceable(String city, String postalCode) {
        Map<String, Object> check = checkAvailability(city, postalCode);
        if (!Boolean.TRUE.equals(check.get("serviceable"))) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    String.valueOf(check.get("message"))
            );
        }
    }

    public boolean isIntercityRoute(String sellerCity, String sellerPin, String buyerCity, String buyerPin) {
        String sCity = GeoDispatchService.normalizeCityName(sellerCity);
        String bCity = GeoDispatchService.normalizeCityName(buyerCity);
        String sPin = sellerPin == null ? "" : sellerPin.replaceAll("\\D", "");
        String bPin = buyerPin == null ? "" : buyerPin.replaceAll("\\D", "");

        if (!sPin.isEmpty() && !bPin.isEmpty() && sPin.length() >= 6 && sPin.equals(bPin)) {
            return false;
        }
        if (!sCity.isEmpty() && !bCity.isEmpty()) {
            return !(sCity.equals(bCity) || sCity.contains(bCity) || bCity.contains(sCity));
        }
        if (sPin.length() >= 3 && bPin.length() >= 3) {
            return !sPin.substring(0, 3).equals(bPin.substring(0, 3));
        }
        return false;
    }

    public void assertOrderRouteAllowed(String productTitle, String sellerCity, String sellerPin, String buyerCity, String buyerPin) {
        ServiceRegionConfigEntity cfg = getOrCreateConfig();
        if (cfg.isAllowIntercityOrders()) {
            return;
        }
        if (isIntercityRoute(sellerCity, sellerPin, buyerCity, buyerPin)) {
            String fromLabel = (sellerCity == null || sellerCity.isBlank()) ? (sellerPin == null ? "Seller location" : "PIN " + sellerPin) : sellerCity.trim();
            String toLabel = (buyerCity == null || buyerCity.isBlank()) ? (buyerPin == null ? "your location" : "PIN " + buyerPin) : buyerCity.trim();
            String itemLabel = (productTitle == null || productTitle.isBlank()) ? "This item" : productTitle.trim();
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Intercity orders are currently paused by Admin (in-city delivery only). "
                            + itemLabel + " ships from " + fromLabel + " and cannot be ordered to " + toLabel
                            + " right now. Please order from sellers in your city."
            );
        }
    }

    private boolean isCityAndPinAllowed(
            ServiceRegionConfigEntity cfg,
            List<String> activeCities,
            List<String> pinPrefixes,
            String requestedCity,
            String requestedPin
    ) {
        if (!cfg.isRestrictToConfiguredRegions()) {
            return true;
        }
        if (activeCities.isEmpty() && pinPrefixes.isEmpty()) {
            return false;
        }

        boolean cityMatches = true;
        if (!activeCities.isEmpty()) {
            String reqNorm = GeoDispatchService.normalizeCityName(requestedCity);
            if (reqNorm.isBlank()) {
                cityMatches = false;
            } else {
                cityMatches = false;
                for (String allowedCity : activeCities) {
                    String allowedNorm = GeoDispatchService.normalizeCityName(allowedCity);
                    if (!allowedNorm.isBlank() && (
                            reqNorm.equals(allowedNorm)
                                    || reqNorm.startsWith(allowedNorm + " ")
                                    || reqNorm.endsWith(" " + allowedNorm)
                    )) {
                        cityMatches = true;
                        break;
                    }
                }
            }
        }

        boolean pinMatches = true;
        if (!pinPrefixes.isEmpty()) {
            if (requestedPin.isBlank()) {
                pinMatches = false;
            } else {
                pinMatches = pinPrefixes.stream().anyMatch(p -> !p.isBlank() && requestedPin.startsWith(p));
            }
        }

        return cityMatches && pinMatches;
    }

    private String buildUnavailableMessage(
            ServiceRegionConfigEntity cfg,
            List<String> activeCities,
            List<String> pinPrefixes,
            String requestedCity,
            String requestedPin
    ) {
        String place = !requestedCity.isBlank()
                ? requestedCity
                : (!requestedPin.isBlank() ? "PIN " + requestedPin : "your location");
        String allowedList = activeCities.isEmpty() ? "Configured Regions" : String.join(", ", activeCities);
        String pinHint = pinPrefixes.isEmpty() ? "" : " (PIN zones: " + String.join(", ", pinPrefixes) + ")";

        String custom = cfg.getOutOfAreaMessage();
        if (!custom.isBlank()) {
            return custom
                    .replace("{city}", place)
                    .replace("{cities}", allowedList + pinHint);
        }
        return "We have not expanded to " + place + " yet. Bookings & orders are currently available only in: " + allowedList + pinHint + ".";
    }

    private List<String> parseCsvList(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        LinkedHashSet<String> set = new LinkedHashSet<>();
        for (String part : csv.split("[,;\n]+")) {
            String trimmed = part.trim();
            if (!trimmed.isBlank()) {
                set.add(trimmed);
            }
        }
        return new ArrayList<>(set);
    }

    private List<String> parseCitiesInput(Object listObj, Object csvObj) {
        LinkedHashMap<String, String> dedup = new LinkedHashMap<>();
        if (listObj instanceof List<?> rawList) {
            for (Object item : rawList) {
                addCityClean(dedup, item == null ? "" : String.valueOf(item));
            }
        }
        if (csvObj != null) {
            for (String p : String.valueOf(csvObj).split("[,;\n]+")) {
                addCityClean(dedup, p);
            }
        }
        return new ArrayList<>(dedup.values());
    }

    private void addCityClean(Map<String, String> dedup, String raw) {
        String clean = raw == null ? "" : raw.trim();
        if (clean.length() < 2) return;
        String key = GeoDispatchService.normalizeCityName(clean);
        if (!key.isBlank() && !dedup.containsKey(key)) {
            dedup.put(key, clean.length() > 60 ? clean.substring(0, 60) : clean);
        }
    }

    private List<String> parsePinsInput(Object listObj, Object csvObj) {
        LinkedHashSet<String> set = new LinkedHashSet<>();
        if (listObj instanceof List<?> rawList) {
            for (Object item : rawList) {
                if (item != null) {
                    String digits = String.valueOf(item).replaceAll("[^0-9]", "");
                    if (!digits.isBlank()) set.add(digits);
                }
            }
        }
        if (csvObj != null) {
            for (String p : String.valueOf(csvObj).split("[,;\n]+")) {
                String digits = p.replaceAll("[^0-9]", "");
                if (!digits.isBlank()) set.add(digits);
            }
        }
        return new ArrayList<>(set);
    }
}
