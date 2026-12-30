package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.ServiceAlertEntity;
import com.dzone.app.model.ServiceBookingEntity;
import com.dzone.app.model.ServiceOfferingEntity;
import com.dzone.app.model.ServiceProviderEntity;
import com.dzone.app.model.VendorLocationEntity;
import com.dzone.app.repository.ServiceAlertRepository;
import com.dzone.app.repository.ServiceBookingRepository;
import com.dzone.app.repository.ServiceOfferingRepository;
import com.dzone.app.repository.ServiceProviderRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
public class ServiceMarketplaceService {

    private final ServiceProviderRepository providerRepo;
    private final ServiceOfferingRepository offeringRepo;
    private final ServiceBookingRepository bookingRepo;
    private final ServiceAlertRepository alertRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final RealtimeEventService sse;
    private final AppProperties properties;
    private final VerticalRegistryService verticalRegistryService;
    private final ServiceRegionService serviceRegionService;
    private final FeatureAvailabilityService featureAvailabilityService;
    private final AuthHelper authHelper;

    public ServiceMarketplaceService(
            ServiceProviderRepository providerRepo,
            ServiceOfferingRepository offeringRepo,
            ServiceBookingRepository bookingRepo,
            ServiceAlertRepository alertRepo,
            VendorLocationRepository vendorLocationRepo,
            RealtimeEventService sse,
            AppProperties properties,
            VerticalRegistryService verticalRegistryService,
            ServiceRegionService serviceRegionService,
            FeatureAvailabilityService featureAvailabilityService,
            AuthHelper authHelper
    ) {
        this.providerRepo = providerRepo;
        this.offeringRepo = offeringRepo;
        this.bookingRepo = bookingRepo;
        this.alertRepo = alertRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.sse = sse;
        this.properties = properties;
        this.verticalRegistryService = verticalRegistryService;
        this.serviceRegionService = serviceRegionService;
        this.featureAvailabilityService = featureAvailabilityService;
        this.authHelper = authHelper;
    }

    public ServiceProviderEntity saveProviderProfile(AuthUserPrincipal principal, Map<String, Object> body) {
        ServiceProviderEntity sp = providerRepo.findById(principal.uid()).orElseGet(() -> {
            ServiceProviderEntity e = new ServiceProviderEntity();
            e.setProviderId(principal.uid());
            return e;
        });
        String city = strOr(body.get("city"), "Bengaluru");
        String postalCode = strOr(body.get("postalCode"), "");
        sp.setBusinessName(clamp(strOr(body.get("businessName"), "D-Zone Service Partner"), 80));
        sp.setOwnerName(clamp(strOr(body.get("ownerName"), principal.displayName()), 80));
        sp.setCity(clamp(city, 80));
        sp.setCityKey(normalizeCityKey(city));
        sp.setAreaName(clamp(strOr(body.get("areaName"), city), 80));
        sp.setPostalCode(clamp(postalCode, 16));
        sp.setPinPrefix(extractPinPrefix(postalCode));
        sp.setLat(num(body.get("lat"), 0));
        sp.setLng(num(body.get("lng"), 0));
        sp.setHasCoords(Boolean.TRUE.equals(body.get("hasCoords")) || Math.abs(sp.getLat()) > 0.001);
        sp.setRadiusKm(Math.max(5, Math.min(120, intVal(body.get("radiusKm"), 15))));
        sp.setExperienceYears(Math.max(0, Math.min(60, intVal(body.get("experienceYears"), 1))));
        boolean verified = authHelper.isVerifiedVendor(principal.uid(), "service_supplier");
        boolean homeServicesActive = featureAvailabilityService.isActive("home_services");
        if (!verified || !homeServicesActive) {
            if (Boolean.TRUE.equals(body.get("isOnline")) && !homeServicesActive) {
                featureAvailabilityService.assertActive("home_services");
            }
            sp.setIsOnline(false);
        } else if (body.containsKey("isOnline")) {
            sp.setIsOnline(Boolean.TRUE.equals(body.get("isOnline")));
        }
        if (body.get("categories") instanceof List<?> rawCats) {
            sp.setCategories(new ArrayList<>(rawCats.stream().map(String::valueOf).toList()));
        }
        ServiceProviderEntity saved = providerRepo.save(sp);
        syncVendorLocationFromProvider(saved);
        if (saved.getIsOnline() && verified) {
            backfillSearchingBookingsForProvider(saved);
        }
        sse.publish("services", null);
        sse.publish("geo", null);
        return saved;
    }

    public ServiceProviderEntity toggleOnline(AuthUserPrincipal principal, boolean isOnline) {
        ServiceProviderEntity sp = providerRepo.findById(principal.uid())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Register your service provider profile first."));
        if (isOnline) {
            featureAvailabilityService.assertActive("home_services");
            authHelper.requireVerifiedServiceSupplier(principal.uid());
        }
        sp.setIsOnline(isOnline);
        ServiceProviderEntity saved = providerRepo.save(sp);
        syncVendorLocationFromProvider(saved);
        if (isOnline) {
            backfillSearchingBookingsForProvider(saved);
        }
        sse.publish("services", null);
        sse.publish("geo", null);
        return saved;
    }

    public Optional<ServiceProviderEntity> activateProviderAfterApproval(String userId) {
        Optional<ServiceProviderEntity> opt = providerRepo.findById(userId);
        if (opt.isEmpty()) return Optional.empty();
        ServiceProviderEntity sp = opt.get();
        if (!sp.getIsOnline()) {
            sp.setIsOnline(true);
            sp = providerRepo.save(sp);
        }
        syncVendorLocationFromProvider(sp);
        backfillSearchingBookingsForProvider(sp);
        return Optional.of(sp);
    }

    public List<ServiceAlertEntity> listAlertsForProvider(String providerId) {
        providerRepo.findById(providerId).ifPresent(sp -> {
            if (sp.getIsOnline() && authHelper.isVerifiedVendor(providerId, "service_supplier")) {
                backfillSearchingBookingsForProvider(sp);
            }
        });
        return alertRepo.findByProviderIdOrderByCreatedAtDesc(providerId);
    }

    public int backfillSearchingBookingsForProvider(ServiceProviderEntity sp) {
        if (sp == null || !sp.getIsOnline()) return 0;
        if (!authHelper.isVerifiedVendor(sp.getProviderId(), "service_supplier")) return 0;

        Set<String> existingBookingIds = new HashSet<>();
        for (ServiceAlertEntity existing : alertRepo.findByProviderIdOrderByCreatedAtDesc(sp.getProviderId())) {
            existingBookingIds.add(existing.getBookingId());
        }

        List<ServiceBookingEntity> allBookings = bookingRepo.findAll();
        int created = 0;
        for (ServiceBookingEntity booking : allBookings) {
            if (!"searching".equalsIgnoreCase(booking.getStatus())) continue;
            if (sp.getProviderId().equals(booking.getBuyerId())) continue;
            if (existingBookingIds.contains(booking.getBookingId())) continue;
            if (!providerMatchesCategory(sp.getCategories(), booking.getCategory())) continue;

            MatchOutcome match = evaluateProximityMatch(
                    booking.isHasCoords(), booking.getLat(), booking.getLng(),
                    booking.getPostalCode(), booking.getCity(),
                    sp.isHasCoords(), sp.getLat(), sp.getLng(),
                    sp.getRadiusKm(), sp.getPostalCode(), sp.getCity()
            );
            if (match == null) continue;

            ServiceAlertEntity alert = new ServiceAlertEntity();
            alert.setAlertId(genId("alt"));
            alert.setBookingId(booking.getBookingId());
            alert.setBookingNumber(booking.getBookingNumber());
            alert.setProviderId(sp.getProviderId());
            alert.setBuyerId(booking.getBuyerId());
            alert.setCategory(booking.getCategory());
            alert.setServiceTitle(booking.getServiceTitle());
            alert.setAreaLabel(booking.getCity() + (booking.getPostalCode().isBlank() ? "" : " · PIN " + booking.getPostalCode()));
            alert.setDistanceKm(match.distanceKm());
            alert.setMatchReason(match.reason());
            alert.setPrice(booking.getPrice());
            alert.setProviderNetAmount(booking.getProviderNetAmount());
            alert.setScheduledDate(booking.getScheduledDate());
            alert.setScheduledSlot(booking.getScheduledSlot());
            alert.setStatus("new");
            alertRepo.save(alert);

            booking.setNotifiedCount(booking.getNotifiedCount() + 1);
            bookingRepo.save(booking);
            existingBookingIds.add(booking.getBookingId());
            created++;
        }
        if (created > 0) {
            sse.publish("services", sp.getProviderId());
            sse.publish("services", null);
        }
        return created;
    }

    private record MatchOutcome(double distanceKm, String reason) {}

    private boolean providerMatchesCategory(List<String> providerCats, String targetCategory) {
        if (providerCats == null || providerCats.isEmpty()) return true;
        if (targetCategory == null || targetCategory.isBlank()) return true;
        String target = targetCategory.trim().toLowerCase();
        for (String c : providerCats) {
            if (c != null && c.trim().equalsIgnoreCase(target)) return true;
        }
        return false;
    }

    private MatchOutcome evaluateProximityMatch(
            boolean targetHasCoords, double targetLat, double targetLng,
            String targetPostal, String targetCity,
            boolean spHasCoords, double spLat, double spLng,
            int spRadiusKm, String spPostal, String spCity
    ) {
        double dist = -1;
        String reason = null;
        if (targetHasCoords && spHasCoords
                && (Math.abs(targetLat) > 0.001 || Math.abs(targetLng) > 0.001)
                && (Math.abs(spLat) > 0.001 || Math.abs(spLng) > 0.001)) {
            dist = haversineKm(targetLat, targetLng, spLat, spLng);
            if (dist <= Math.max(5, Math.min(120, spRadiusKm))) {
                reason = "GPS Nearby";
            }
        }
        String cleanTargetPin = targetPostal == null ? "" : targetPostal.replaceAll("\\D", "");
        String cleanSpPin = spPostal == null ? "" : spPostal.replaceAll("\\D", "");
        if (reason == null && cleanTargetPin.length() >= 6 && cleanTargetPin.equals(cleanSpPin)) {
            reason = "Same PIN Code";
        }
        String targetPinPrefix = extractPinPrefix(targetPostal);
        String spPinPrefix = extractPinPrefix(spPostal);
        if (reason == null && !"000".equals(targetPinPrefix) && targetPinPrefix.equals(spPinPrefix)) {
            reason = "Same PIN Zone";
        }
        String targetCityKey = normalizeCityKey(targetCity == null ? "" : targetCity);
        String spCityKey = normalizeCityKey(spCity == null ? "" : spCity);
        if (reason == null && !targetCityKey.isBlank() && !spCityKey.isBlank()
                && (spCityKey.contains(targetCityKey) || targetCityKey.contains(spCityKey))) {
            reason = "Same City";
        }
        return reason == null ? null : new MatchOutcome(dist, reason);
    }

    private void syncVendorLocationFromProvider(ServiceProviderEntity sp) {
        String id = sp.getProviderId() + ":service_provider";
        VendorLocationEntity loc = vendorLocationRepo.findById(id).orElseGet(() -> {
            VendorLocationEntity e = new VendorLocationEntity();
            e.setId(id);
            e.setVendorId(sp.getProviderId());
            e.setVendorType("service_provider");
            return e;
        });
        loc.setBusinessName(sp.getBusinessName());
        loc.setOwnerName(sp.getOwnerName());
        loc.setCategories(new ArrayList<>(sp.getCategories()));
        loc.setCity(sp.getCity());
        loc.setAreaName(sp.getAreaName());
        loc.setPostalCode(sp.getPostalCode());
        loc.setLat(sp.getLat());
        loc.setLng(sp.getLng());
        loc.setHasCoords(sp.isHasCoords());
        loc.setCoordsSource(sp.isHasCoords() ? "gps" : "city_lookup");
        loc.setBaseRadiusKm(sp.getRadiusKm());
        loc.setIsOnline(sp.getIsOnline());
        vendorLocationRepo.save(loc);
    }

    public ServiceOfferingEntity createOrUpdateOffering(AuthUserPrincipal principal, String offeringIdOpt, Map<String, Object> body) {
        featureAvailabilityService.assertActive("home_services");
        authHelper.requireVerifiedServiceSupplier(principal.uid());
        ServiceProviderEntity sp = providerRepo.findById(principal.uid())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Register as a service supplier first."));
        ServiceOfferingEntity off;
        if (offeringIdOpt != null && !offeringIdOpt.isBlank()) {
            off = offeringRepo.findById(offeringIdOpt)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Service offering not found."));
            if (!off.getProviderId().equals(principal.uid())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only edit your own service offerings.");
            }
        } else {
            off = new ServiceOfferingEntity();
            off.setOfferingId(strOr(body.get("offeringId"), genId("srv")));
            off.setProviderId(principal.uid());
            off.setBusinessName(sp.getBusinessName());
            off.setCity(sp.getCity());
        }
        if (body.containsKey("category")) off.setCategory(clamp(str(body.get("category")), 80));
        if (body.containsKey("title")) off.setTitle(clamp(str(body.get("title")), 120));
        if (body.containsKey("description")) off.setDescription(clamp(str(body.get("description")), 500));
        if (body.containsKey("durationMins")) off.setDurationMins(Math.max(15, intVal(body.get("durationMins"), 60)));

        if (body.get("costItems") instanceof List<?> rawItems) {
            List<Map<String, Object>> cleaned = new ArrayList<>();
            for (Object entryObj : rawItems) {
                if (cleaned.size() >= 25) break;
                if (entryObj instanceof Map<?, ?> m) {
                    String label = clamp(str(m.get("label")), 80);
                    double amt = Math.max(0, num(m.get("amount"), 0));
                    String note = clamp(str(m.get("note")), 120);
                    if (!label.isBlank()) {
                        Map<String, Object> item = new LinkedHashMap<>();
                        item.put("label", label);
                        item.put("amount", amt);
                        if (!note.isBlank()) item.put("note", note);
                        cleaned.add(item);
                    }
                }
            }
            off.setCostItems(cleaned);
        }

        double visitChg = body.containsKey("visitingCharge") ? Math.max(0, num(body.get("visitingCharge"), 0)) : off.getVisitingCharge();
        double srvChg = body.containsKey("serviceCharge") ? Math.max(0, num(body.get("serviceCharge"), 0)) : off.getServiceCharge();
        if (body.containsKey("price")) {
            off.setPrice(Math.max(0, num(body.get("price"), 0)));
            if (!body.containsKey("serviceCharge") && visitChg >= 0) {
                srvChg = Math.max(0, off.getPrice() - visitChg);
            }
        } else if (!off.getCostItems().isEmpty()) {
            double minTask = off.getCostItems().stream()
                    .mapToDouble(c -> num(c.get("amount"), 0))
                    .min()
                    .orElse(0);
            off.setPrice(Math.max(0, minTask));
        } else if (visitChg + srvChg > 0) {
            off.setPrice(visitChg + srvChg);
        } else if (off.getPrice() <= 0) {
            off.setPrice(499);
        }
        off.setVisitingCharge(visitChg);
        off.setServiceCharge(srvChg);

        double sumRateCard = off.getCostItems().stream().mapToDouble(c -> num(c.get("amount"), 0)).sum();
        double maxRateTask = off.getCostItems().stream().mapToDouble(c -> num(c.get("amount"), 0)).max().orElse(0);
        double defaultEstMax = Math.max(off.getPrice(), sumRateCard > 0 ? sumRateCard : maxRateTask);
        double estMin = body.containsKey("estimateMin") ? Math.max(0, num(body.get("estimateMin"), off.getPrice())) : off.getEstimateMin();
        double estMax = body.containsKey("estimateMax")
                ? Math.max(estMin, num(body.get("estimateMax"), defaultEstMax))
                : (off.getEstimateMax() > 0 ? off.getEstimateMax() : defaultEstMax);
        if (estMin <= 0) estMin = off.getPrice();
        if (estMax < Math.max(estMin, maxRateTask)) {
            estMax = Math.max(estMin, sumRateCard > 0 ? sumRateCard : maxRateTask);
        }
        off.setEstimateMin(estMin);
        off.setEstimateMax(estMax);

        if (body.containsKey("pricingUnit")) off.setPricingUnit(clamp(strOr(body.get("pricingUnit"), "Per Service"), 40));
        if (body.containsKey("estimateNote")) off.setEstimateNote(clamp(str(body.get("estimateNote")), 300));

        if (body.containsKey("mrp")) off.setMrp(Math.max(off.getPrice(), num(body.get("mrp"), off.getPrice())));
        if (off.getMrp() < off.getPrice()) off.setMrp(off.getPrice());
        if (body.containsKey("warrantyDays")) off.setWarrantyDays(Math.max(0, intVal(body.get("warrantyDays"), 15)));
        if (body.containsKey("stock")) off.setStock(Math.max(0, intVal(body.get("stock"), 10)));
        if (body.containsKey("status")) off.setStatus("paused".equalsIgnoreCase(str(body.get("status"))) ? "paused" : "active");

        ServiceOfferingEntity saved = offeringRepo.save(off);
        verticalRegistryService.syncServiceCode(saved);
        sse.publish("services", null);
        return saved;
    }

    @Transactional
    public Map<String, Object> createBookingWithAlerts(AuthUserPrincipal principal, Map<String, Object> body) {
        featureAvailabilityService.assertActive("home_services");
        String category = clamp(strOr(body.get("category"), "AC & Appliance Repair"), 80);
        String city = clamp(strOr(body.get("city"), "Bengaluru"), 80);
        String postalCode = clamp(str(body.get("postalCode")), 16);
        serviceRegionService.assertServiceable(city, postalCode);
        double lat = num(body.get("lat"), 0);
        double lng = num(body.get("lng"), 0);
        boolean hasCoords = Boolean.TRUE.equals(body.get("hasCoords")) || Math.abs(lat) > 0.001;
        List<Map<String, Object>> parsedTasks = new ArrayList<>();
        if (body.get("selectedTasks") instanceof List<?> rawTasks) {
            for (Object obj : rawTasks) {
                if (parsedTasks.size() >= 25) break;
                if (obj instanceof Map<?, ?> m) {
                    String label = clamp(str(m.get("label")), 80);
                    double amt = Math.max(0, num(m.get("amount"), 0));
                    if (!label.isBlank()) {
                        Map<String, Object> t = new LinkedHashMap<>();
                        t.put("label", label);
                        t.put("amount", amt);
                        parsedTasks.add(t);
                    }
                }
            }
        }
        double defaultPrice = parsedTasks.isEmpty()
                ? Math.max(0, num(body.get("price"), 499))
                : parsedTasks.stream().mapToDouble(t -> num(t.get("amount"), 0)).sum();
        double price = body.containsKey("price") && parsedTasks.isEmpty()
                ? Math.max(0, num(body.get("price"), defaultPrice))
                : defaultPrice;
        double fee = Math.round(price * properties.getCommerce().getPlatformFeeRate() * 100.0) / 100.0;
        double net = Math.round((price - fee) * 100.0) / 100.0;

        String bookingId = genId("sbk");
        String bookingNumber = "SRV-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
        String otp = String.valueOf(1000 + new Random().nextInt(9000));

        ServiceBookingEntity booking = new ServiceBookingEntity();
        booking.setBookingId(bookingId);
        booking.setBookingNumber(bookingNumber);
        booking.setBuyerId(principal.uid());
        booking.setBuyerName(clamp(strOr(body.get("buyerName"), principal.displayName()), 80));
        booking.setBuyerPhone(clamp(str(body.get("buyerPhone")), 24));
        booking.setServiceAddress(clamp(str(body.get("serviceAddress")), 200));
        booking.setCity(city);
        booking.setCityKey(normalizeCityKey(city));
        booking.setPostalCode(postalCode);
        booking.setPinPrefix(extractPinPrefix(postalCode));
        booking.setLat(lat);
        booking.setLng(lng);
        booking.setHasCoords(hasCoords);
        booking.setCategory(category);
        booking.setServiceTitle(clamp(strOr(body.get("serviceTitle"), category), 120));
        booking.setPackageId(clamp(strOr(body.get("packageId"), "direct_request"), 128));
        booking.setDurationMins(Math.max(15, intVal(body.get("durationMins"), 60)));
        booking.setPrice(price);
        booking.setPlatformFee(fee);
        booking.setProviderNetAmount(net);
        booking.setSelectedTasks(parsedTasks);
        double visitChg = Math.max(0, num(body.get("visitingCharge"), 0));
        double srvChg = Math.max(0, num(body.get("serviceCharge"), price));
        double estMin = Math.max(0, num(body.get("estimatedTotalMin"), price));
        double estMax = Math.max(estMin, num(body.get("estimatedTotalMax"), estMin));
        if (!"direct_request".equals(booking.getPackageId())) {
            Optional<ServiceOfferingEntity> linked = offeringRepo.findById(booking.getPackageId());
            if (linked.isPresent()) {
                ServiceOfferingEntity lo = linked.get();
                if (!body.containsKey("visitingCharge")) visitChg = lo.getVisitingCharge();
                if (!body.containsKey("serviceCharge")) srvChg = lo.getServiceCharge() > 0 ? lo.getServiceCharge() : Math.max(0, price - visitChg);
                if (!body.containsKey("estimatedTotalMin")) estMin = lo.getEstimateMin() > 0 ? lo.getEstimateMin() : price;
                if (!body.containsKey("estimatedTotalMax")) estMax = lo.getEstimateMax() >= estMin ? lo.getEstimateMax() : estMin;
            }
        }
        booking.setVisitingCharge(visitChg);
        booking.setServiceCharge(srvChg);
        booking.setEstimatedTotalMin(estMin);
        booking.setEstimatedTotalMax(estMax);
        booking.setEstimateStatus("initial");
        booking.setPaymentMethod(clamp(strOr(body.get("paymentMethod"), "UPI"), 16));
        booking.setScheduledDate(clamp(strOr(body.get("scheduledDate"), "2026-12-17"), 20));
        booking.setScheduledSlot(clamp(strOr(body.get("scheduledSlot"), "10:00 AM - 12:00 PM"), 40));
        booking.setNotes(clamp(str(body.get("notes")), 240));
        booking.setStatus("searching");
        booking.setCompletionOtp(otp);

        // Decrement offering stock if linked to a specific package
        if (!"direct_request".equals(booking.getPackageId())) {
            offeringRepo.findById(booking.getPackageId()).ifPresent(off -> {
                if (off.getStock() > 0) {
                    off.setStock(off.getStock() - 1);
                    off.setLastBookingId(bookingId);
                    offeringRepo.save(off);
                }
            });
        }

        // Match surrounding online providers
        List<ServiceProviderEntity> online = providerRepo.findByIsOnlineTrue();
        List<ServiceAlertEntity> createdAlerts = new ArrayList<>();
        String targetPinPrefix = extractPinPrefix(postalCode);
        String targetCityKey = normalizeCityKey(city);

        for (ServiceProviderEntity sp : online) {
            if (sp.getProviderId().equals(principal.uid())) continue;
            if (!authHelper.isVerifiedVendor(sp.getProviderId(), "service_supplier")) continue;
            if (!sp.getCategories().isEmpty() && !sp.getCategories().contains(category)) continue;

            double dist = -1;
            String reason = null;
            if (hasCoords && sp.isHasCoords() && (Math.abs(sp.getLat()) > 0.001 || Math.abs(sp.getLng()) > 0.001)) {
                dist = haversineKm(lat, lng, sp.getLat(), sp.getLng());
                if (dist <= Math.max(5, Math.min(120, sp.getRadiusKm()))) {
                    reason = "GPS Nearby";
                }
            }
            if (reason == null && !targetPinPrefix.equals("000") && targetPinPrefix.equals(sp.getPinPrefix())) {
                reason = "Same PIN Zone";
            }
            if (reason == null && !targetCityKey.isBlank() &&
                    (sp.getCityKey().contains(targetCityKey) || targetCityKey.contains(sp.getCityKey()))) {
                reason = "Same City";
            }
            if (reason == null) continue;

            ServiceAlertEntity alert = new ServiceAlertEntity();
            alert.setAlertId(genId("alt"));
            alert.setBookingId(bookingId);
            alert.setBookingNumber(bookingNumber);
            alert.setProviderId(sp.getProviderId());
            alert.setBuyerId(principal.uid());
            alert.setCategory(category);
            alert.setServiceTitle(booking.getServiceTitle());
            alert.setAreaLabel(city + (postalCode.isBlank() ? "" : " · PIN " + postalCode));
            alert.setDistanceKm(dist);
            alert.setMatchReason(reason);
            alert.setPrice(price);
            alert.setProviderNetAmount(net);
            alert.setScheduledDate(booking.getScheduledDate());
            alert.setScheduledSlot(booking.getScheduledSlot());
            alert.setStatus("new");
            createdAlerts.add(alertRepo.save(alert));
            if (createdAlerts.size() >= 30) break;
        }

        booking.setNotifiedCount(createdAlerts.size());
        ServiceBookingEntity savedBooking = bookingRepo.save(booking);
        sse.publish("services", null);
        return Map.of("booking", savedBooking, "alertsSent", createdAlerts.size());
    }

    @Transactional
    public ServiceBookingEntity acceptAlert(AuthUserPrincipal principal, String alertId) {
        featureAvailabilityService.assertActive("home_services");
        authHelper.requireVerifiedServiceSupplier(principal.uid());
        ServiceAlertEntity alert = alertRepo.findById(alertId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Service alert not found."));
        if (!alert.getProviderId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your alert.");
        }
        ServiceBookingEntity booking = bookingRepo.findById(alert.getBookingId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
        if (!"searching".equals(booking.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This job was already accepted or cancelled.");
        }
        ServiceProviderEntity sp = providerRepo.findById(principal.uid())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Provider profile not found."));

        booking.setStatus("accepted");
        booking.setAssignedProviderId(principal.uid());
        booking.setAssignedBusinessName(sp.getBusinessName());
        ServiceBookingEntity saved = bookingRepo.save(booking);

        for (ServiceAlertEntity other : alertRepo.findByBookingId(booking.getBookingId())) {
            if (other.getAlertId().equals(alertId)) {
                other.setStatus("accepted");
            } else if ("new".equals(other.getStatus()) || "seen".equals(other.getStatus())) {
                other.setStatus("expired");
            }
            alertRepo.save(other);
        }
        sse.publish("services", null);
        return saved;
    }

    public ServiceBookingEntity advanceBookingStatus(AuthUserPrincipal principal, String bookingId, String nextStatus, String otp) {
        ServiceBookingEntity booking = bookingRepo.findById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
        if (!booking.getAssignedProviderId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the assigned provider can update booking status.");
        }
        if ("completed".equals(nextStatus)) {
            if (otp == null || !otp.trim().equals(booking.getCompletionOtp())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid 4-digit completion OTP from customer.");
            }
            providerRepo.findById(principal.uid()).ifPresent(sp -> {
                sp.setCompletedJobs(sp.getCompletedJobs() + 1);
                providerRepo.save(sp);
            });
        }
        booking.setStatus(nextStatus);
        ServiceBookingEntity saved = bookingRepo.save(booking);
        sse.publish("services", null);
        return saved;
    }

    @Transactional
    public ServiceBookingEntity submitBookingEstimate(AuthUserPrincipal principal, String bookingId, Map<String, Object> body) {
        ServiceBookingEntity booking = bookingRepo.findById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
        if (!booking.getAssignedProviderId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the assigned service supplier can submit a cost estimate.");
        }
        if ("completed".equals(booking.getStatus()) || "cancelled".equals(booking.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Estimate cannot be updated on closed bookings.");
        }
        double visitChg = body.containsKey("visitingCharge") ? Math.max(0, num(body.get("visitingCharge"), booking.getVisitingCharge())) : booking.getVisitingCharge();
        double srvChg = body.containsKey("serviceCharge") ? Math.max(0, num(body.get("serviceCharge"), booking.getServiceCharge())) : booking.getServiceCharge();
        double quotedTotal = num(body.get("quotedEstimateAmount"), visitChg + srvChg);
        if (quotedTotal <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Quoted estimate total must be greater than zero.");
        }
        booking.setVisitingCharge(visitChg);
        booking.setServiceCharge(srvChg);
        booking.setQuotedEstimateAmount(quotedTotal);
        if (body.containsKey("estimatedTotalMin")) booking.setEstimatedTotalMin(Math.max(0, num(body.get("estimatedTotalMin"), quotedTotal)));
        if (body.containsKey("estimatedTotalMax")) booking.setEstimatedTotalMax(Math.max(booking.getEstimatedTotalMin(), num(body.get("estimatedTotalMax"), quotedTotal)));
        if (body.containsKey("quotedBreakdownNote")) {
            booking.setQuotedBreakdownNote(clamp(str(body.get("quotedBreakdownNote")), 400));
        }
        booking.setEstimateStatus("quoted");
        ServiceBookingEntity saved = bookingRepo.save(booking);
        sse.publish("services", null);
        return saved;
    }

    @Transactional
    public ServiceBookingEntity approveBookingEstimate(AuthUserPrincipal principal, String bookingId) {
        ServiceBookingEntity booking = bookingRepo.findById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
        if (!booking.getBuyerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the customer can approve this cost estimate.");
        }
        if (!"quoted".equals(booking.getEstimateStatus()) || booking.getQuotedEstimateAmount() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No pending supplier estimate quote found.");
        }
        double updatedTotal = booking.getQuotedEstimateAmount();
        double fee = Math.round(updatedTotal * properties.getCommerce().getPlatformFeeRate() * 100.0) / 100.0;
        double net = Math.round((updatedTotal - fee) * 100.0) / 100.0;
        booking.setPrice(updatedTotal);
        booking.setPlatformFee(fee);
        booking.setProviderNetAmount(net);
        booking.setEstimateStatus("approved");
        ServiceBookingEntity saved = bookingRepo.save(booking);
        sse.publish("services", null);
        return saved;
    }

    public ServiceBookingEntity cancelBooking(AuthUserPrincipal principal, String bookingId) {
        ServiceBookingEntity booking = bookingRepo.findById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found."));
        if (!booking.getBuyerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the buyer can cancel this booking.");
        }
        if (!"searching".equals(booking.getStatus()) && !"accepted".equals(booking.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Booking cannot be cancelled in its current stage.");
        }
        booking.setStatus("cancelled");
        ServiceBookingEntity saved = bookingRepo.save(booking);
        for (ServiceAlertEntity a : alertRepo.findByBookingId(bookingId)) {
            if ("new".equals(a.getStatus()) || "seen".equals(a.getStatus())) {
                a.setStatus("expired");
                alertRepo.save(a);
            }
        }
        sse.publish("services", null);
        return saved;
    }

    public static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(6371.0 * c * 10.0) / 10.0;
    }

    private String normalizeCityKey(String city) {
        return city.trim().toLowerCase().replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ").trim();
    }

    private String extractPinPrefix(String postal) {
        String digits = postal == null ? "" : postal.replaceAll("\\D", "");
        return digits.length() >= 3 ? digits.substring(0, 3) : "000";
    }

    private String genId(String prefix) {
        return prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private String clamp(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
    private double num(Object o, double fb) {
        if (o instanceof Number n) return n.doubleValue();
        try { return o == null ? fb : Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
    private int intVal(Object o, int fb) {
        if (o instanceof Number n) return n.intValue();
        try { return o == null ? fb : Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
}
