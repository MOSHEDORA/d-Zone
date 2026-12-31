package com.dzone.app.service;

import com.dzone.app.model.VerticalFeatureConfigEntity;
import com.dzone.app.repository.VerticalFeatureConfigRepository;
import com.dzone.app.security.AuthUserPrincipal;
import jakarta.annotation.PostConstruct;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

/**
 * Centralized, database-backed feature availability service for D-Zone business verticals.
 * Initial launch configuration targets Kakinada, Andhra Pradesh with Marketplace, Kirana,
 * and D-Zone ReUse active, while keeping future expansion modules visible as COMING_SOON.
 */
@Service
public class FeatureAvailabilityService {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_COMING_SOON = "COMING_SOON";
    public static final String STATUS_HIDDEN = "HIDDEN";

    public static final Set<String> VALID_STATUSES = Set.of(STATUS_ACTIVE, STATUS_COMING_SOON, STATUS_HIDDEN);
    public static final String DEFAULT_LAUNCH_CITY = "Kakinada";

    private record FeatureSeed(
            String key,
            String displayName,
            String defaultStatus,
            String description,
            String bannerMessage,
            int sortOrder
    ) {}

    private static final List<FeatureSeed> DEFAULT_SEEDS = List.of(
            new FeatureSeed(
                    "marketplace",
                    "Marketplace",
                    STATUS_ACTIVE,
                    "General retail, electronics, clothing, home essentials, and accessories from verified local sellers.",
                    "",
                    1
            ),
            new FeatureSeed(
                    "kirana",
                    "Kirana / Groceries",
                    STATUS_ACTIVE,
                    "Local grocery shops, daily essentials, snacks, and household supplies delivered across Kakinada.",
                    "",
                    2
            ),
            new FeatureSeed(
                    "reuse",
                    "D-Zone ReUse",
                    STATUS_ACTIVE,
                    "Peer-to-peer second-hand buying and selling with free listings, chat, offers, and ad reporting.",
                    "",
                    3
            ),
            new FeatureSeed(
                    "food",
                    "Food & Dining",
                    STATUS_COMING_SOON,
                    "Fresh meals from local restaurants, tiffin centers, and bakeries.",
                    "Food & Dining is launching soon in Kakinada! We are onboarding trusted local restaurants.",
                    4
            ),
            new FeatureSeed(
                    "pharmacy",
                    "Health & Pharmacy",
                    STATUS_COMING_SOON,
                    "OTC wellness essentials and prescription-assisted local pharmacy delivery.",
                    "Health & Pharmacy is launching soon in Kakinada! Licensed local pharmacies are being verified.",
                    5
            ),
            new FeatureSeed(
                    "home_services",
                    "Home Services",
                    STATUS_COMING_SOON,
                    "Verified local electricians, plumbers, AC technicians, mechanics, and home helpers.",
                    "Home Services is launching soon in Kakinada! Skilled local professionals are registering now.",
                    6
            ),
            new FeatureSeed(
                    "logistics",
                    "Logistics & Delivery",
                    STATUS_COMING_SOON,
                    "Standalone parcel booking and third-party courier hub partner module.",
                    "Standalone Logistics & Courier booking is launching soon in Kakinada. Local Marketplace & Kirana delivery remains active.",
                    7
            ),
            new FeatureSeed(
                    "volunteer",
                    "Volunteer & Care Hub",
                    STATUS_ACTIVE,
                    "Community blood donor registry, food sharing alerts, and local volunteer drives.",
                    "",
                    8
            )
    );

    private final VerticalFeatureConfigRepository repo;
    private final RealtimeEventService sse;

    public FeatureAvailabilityService(VerticalFeatureConfigRepository repo, RealtimeEventService sse) {
        this.repo = repo;
        this.sse = sse;
    }

    @PostConstruct
    @Transactional
    public void ensureDefaultsExist() {
        for (FeatureSeed seed : DEFAULT_SEEDS) {
            Optional<VerticalFeatureConfigEntity> existing = repo.findById(seed.key());
            if (existing.isEmpty()) {
                VerticalFeatureConfigEntity e = new VerticalFeatureConfigEntity();
                e.setFeatureKey(seed.key());
                e.setDisplayName(seed.displayName());
                e.setStatus(seed.defaultStatus());
                e.setLaunchCity(DEFAULT_LAUNCH_CITY);
                e.setDescription(seed.description());
                e.setBannerMessage(seed.bannerMessage());
                e.setSortOrder(seed.sortOrder());
                e.setUpdatedByEmail("system-launch-seed");
                repo.save(e);
            } else if ("volunteer".equals(seed.key())) {
                VerticalFeatureConfigEntity e = existing.get();
                String by = e.getUpdatedByEmail();
                boolean untouchedSeed = by.isBlank()
                        || "flyway-v1-seed".equals(by)
                        || "system-launch-seed".equals(by);
                if (untouchedSeed && STATUS_COMING_SOON.equalsIgnoreCase(e.getStatus())) {
                    e.setStatus(STATUS_ACTIVE);
                    e.setBannerMessage("");
                    e.setUpdatedByEmail("system-v3-open-care");
                    repo.save(e);
                }
            }
        }
    }

    public String normalizeKey(String raw) {
        if (raw == null || raw.isBlank()) return "marketplace";
        String k = raw.trim().toLowerCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        return switch (k) {
            case "marketplace", "others", "general", "retail", "mkt" -> "marketplace";
            case "kirana", "groceries", "grocery", "krn" -> "kirana";
            case "reuse", "classifieds", "old_products", "dzone_reuse" -> "reuse";
            case "food", "dining", "restaurants", "fod" -> "food";
            case "pharmacy", "medicines", "medicine", "health", "med" -> "pharmacy";
            case "home_services", "services", "service", "srv" -> "home_services";
            case "logistics", "courier", "parcel" -> "logistics";
            case "volunteer", "care_hub", "volunteer_hub", "community" -> "volunteer";
            default -> k;
        };
    }

    public String featureKeyForProductCategory(String category) {
        String c = category == null ? "" : category.trim().toLowerCase(Locale.ROOT);
        if (c.contains("grocer") || c.contains("kirana") || c.contains("essential")) return "kirana";
        if (c.contains("food") || c.contains("restaurant") || c.contains("dining")) return "food";
        if (c.contains("health") || c.contains("wellness") || c.contains("medicine") || c.contains("pharma")) return "pharmacy";
        return "marketplace";
    }

    public List<VerticalFeatureConfigEntity> listAll() {
        List<VerticalFeatureConfigEntity> list = repo.findAllByOrderBySortOrderAsc();
        if (list.size() < DEFAULT_SEEDS.size()) {
            ensureDefaultsExist();
            list = repo.findAllByOrderBySortOrderAsc();
        }
        return list;
    }

    public Optional<VerticalFeatureConfigEntity> findFeature(String rawKey) {
        String key = normalizeKey(rawKey);
        return repo.findById(key);
    }

    public String getStatus(String rawKey) {
        String key = normalizeKey(rawKey);
        return repo.findById(key)
                .map(VerticalFeatureConfigEntity::getStatus)
                .orElseGet(() -> DEFAULT_SEEDS.stream()
                        .filter(s -> s.key().equals(key))
                        .map(FeatureSeed::defaultStatus)
                        .findFirst()
                        .orElse(STATUS_COMING_SOON));
    }

    public boolean isActive(String rawKey) {
        return STATUS_ACTIVE.equalsIgnoreCase(getStatus(rawKey));
    }

    public void assertActive(String rawKey) {
        String key = normalizeKey(rawKey);
        Optional<VerticalFeatureConfigEntity> opt = repo.findById(key);
        String status = opt.map(VerticalFeatureConfigEntity::getStatus).orElseGet(() -> getStatus(key));
        if (STATUS_ACTIVE.equalsIgnoreCase(status)) {
            return;
        }
        String displayName = opt.map(VerticalFeatureConfigEntity::getDisplayName)
                .orElseGet(() -> DEFAULT_SEEDS.stream()
                        .filter(s -> s.key().equals(key))
                        .map(FeatureSeed::displayName)
                        .findFirst()
                        .orElse(key));
        String city = opt.map(VerticalFeatureConfigEntity::getLaunchCity).orElse(DEFAULT_LAUNCH_CITY);
        String banner = opt.map(VerticalFeatureConfigEntity::getBannerMessage).orElse("");
        String message = !banner.isBlank()
                ? banner
                : displayName + " is coming soon in " + city + ". Orders and partner activation are paused until launch.";
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, message);
    }

    public Map<String, Object> buildPublicPayload() {
        List<VerticalFeatureConfigEntity> all = listAll();
        Map<String, String> statusMap = new LinkedHashMap<>();
        List<String> active = new ArrayList<>();
        List<String> comingSoon = new ArrayList<>();
        String launchCity = DEFAULT_LAUNCH_CITY;

        for (VerticalFeatureConfigEntity e : all) {
            statusMap.put(e.getFeatureKey(), e.getStatus());
            if (!e.getLaunchCity().isBlank()) launchCity = e.getLaunchCity();
            if (STATUS_ACTIVE.equalsIgnoreCase(e.getStatus())) {
                active.add(e.getFeatureKey());
            } else if (STATUS_COMING_SOON.equalsIgnoreCase(e.getStatus())) {
                comingSoon.add(e.getFeatureKey());
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("launchCity", launchCity);
        out.put("statusMap", statusMap);
        out.put("activeVerticals", active);
        out.put("comingSoonVerticals", comingSoon);
        out.put("features", all);
        return out;
    }

    @Transactional
    public VerticalFeatureConfigEntity updateFeature(
            AuthUserPrincipal admin,
            String rawKey,
            Map<String, Object> body
    ) {
        String key = normalizeKey(rawKey);
        VerticalFeatureConfigEntity entity = repo.findById(key)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown vertical feature key: " + rawKey));

        if (body.containsKey("status") && body.get("status") != null) {
            String nextStatus = String.valueOf(body.get("status")).trim().toUpperCase(Locale.ROOT);
            if (!VALID_STATUSES.contains(nextStatus)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status. Allowed: ACTIVE, COMING_SOON, HIDDEN.");
            }
            entity.setStatus(nextStatus);
        }
        if (body.containsKey("launchCity") && body.get("launchCity") != null) {
            String city = String.valueOf(body.get("launchCity")).trim();
            if (!city.isEmpty()) entity.setLaunchCity(city.length() <= 80 ? city : city.substring(0, 80));
        }
        if (body.containsKey("bannerMessage") && body.get("bannerMessage") != null) {
            String msg = String.valueOf(body.get("bannerMessage")).trim();
            entity.setBannerMessage(msg.length() <= 320 ? msg : msg.substring(0, 320));
        }
        entity.setUpdatedByEmail(admin != null && admin.email() != null ? admin.email() : "admin");
        VerticalFeatureConfigEntity saved = repo.save(entity);
        sse.publishEvent("features", null, saved.getFeatureKey(), saved.getStatus());
        sse.publish("admin", null);
        return saved;
    }

    @Transactional
    public Map<String, Object> bulkUpdate(AuthUserPrincipal admin, List<Map<String, Object>> updates) {
        List<VerticalFeatureConfigEntity> saved = new ArrayList<>();
        for (Map<String, Object> u : updates) {
            Object rawKey = u.get("featureKey");
            if (rawKey == null || String.valueOf(rawKey).isBlank()) continue;
            saved.add(updateFeature(admin, String.valueOf(rawKey), u));
        }
        return Map.of("ok", true, "updated", saved, "payload", buildPublicPayload());
    }
}
