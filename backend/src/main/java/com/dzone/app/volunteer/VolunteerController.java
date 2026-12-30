package com.dzone.app.volunteer;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.FeatureAvailabilityService;
import com.dzone.app.service.RealtimeEventService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/volunteer")
public class VolunteerController {

    private static final Map<String, Set<String>> COMPATIBLE_RECIPIENTS = Map.of(
            "O-", Set.of("O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"),
            "O+", Set.of("O+", "A+", "B+", "AB+"),
            "A-", Set.of("A-", "A+", "AB-", "AB+"),
            "A+", Set.of("A+", "AB+"),
            "B-", Set.of("B-", "B+", "AB-", "AB+"),
            "B+", Set.of("B+", "AB+"),
            "AB-", Set.of("AB-", "AB+"),
            "AB+", Set.of("AB+")
    );

    private final VolunteerProfileRepository profileRepo;
    private final VolunteerRequestRepository requestRepo;
    private final VolunteerCommitmentRepository commitmentRepo;
    private final VolunteerNotificationRepository notifRepo;
    private final AuthHelper authHelper;
    private final RealtimeEventService sse;
    private final FeatureAvailabilityService featureAvailabilityService;

    public VolunteerController(
            VolunteerProfileRepository profileRepo,
            VolunteerRequestRepository requestRepo,
            VolunteerCommitmentRepository commitmentRepo,
            VolunteerNotificationRepository notifRepo,
            AuthHelper authHelper,
            RealtimeEventService sse,
            FeatureAvailabilityService featureAvailabilityService
    ) {
        this.profileRepo = profileRepo;
        this.requestRepo = requestRepo;
        this.commitmentRepo = commitmentRepo;
        this.notifRepo = notifRepo;
        this.authHelper = authHelper;
        this.sse = sse;
        this.featureAvailabilityService = featureAvailabilityService;
    }

    public static boolean canDonateBlood(String donorGroup, String neededGroup) {
        if (donorGroup == null || neededGroup == null) return false;
        String d = donorGroup.trim().toUpperCase();
        String n = neededGroup.trim().toUpperCase();
        if (d.isEmpty() || n.isEmpty() || "UNKNOWN".equals(d)) return false;
        return COMPATIBLE_RECIPIENTS.getOrDefault(d, Set.of()).contains(n);
    }

    public static boolean isBloodEligibleByDate(String lastDate) {
        if (lastDate == null || lastDate.isBlank()) return true;
        try {
            LocalDate last = LocalDate.parse(lastDate.trim());
            long days = ChronoUnit.DAYS.between(last, LocalDate.now());
            return days >= 90;
        } catch (Exception e) {
            return true;
        }
    }

    @GetMapping("/stats")
    public Map<String, Object> getStats() {
        List<VolunteerProfileEntity> volunteers = profileRepo.findByIsActiveTrueOrderByUpdatedAtDesc();
        List<VolunteerRequestEntity> requests = requestRepo.findAll();

        long activeVolunteers = volunteers.stream().filter(v -> !"busy".equalsIgnoreCase(v.getAvailabilityStatus())).count();
        long bloodDonors = volunteers.stream().filter(VolunteerProfileEntity::isWillingBloodDonate).count();
        long foodHelpers = volunteers.stream()
                .filter(v -> v.isWillingFoodDonate() || v.isWillingFoodDistribute())
                .count();
        long openRequests = requests.stream().filter(r -> "open".equalsIgnoreCase(r.getStatus()) || "in_progress".equalsIgnoreCase(r.getStatus())).count();
        long criticalBlood = requests.stream()
                .filter(r -> "blood".equalsIgnoreCase(r.getRequestType())
                        && ("open".equalsIgnoreCase(r.getStatus()) || "in_progress".equalsIgnoreCase(r.getStatus())))
                .count();
        long mealsShared = requests.stream()
                .filter(r -> !"cancelled".equalsIgnoreCase(r.getStatus()))
                .mapToLong(r -> Math.max(0, r.getMealsCount()))
                .sum();
        long fulfilled = requests.stream().filter(r -> "fulfilled".equalsIgnoreCase(r.getStatus())).count();

        return Map.of(
                "totalVolunteers", volunteers.size(),
                "activeVolunteers", activeVolunteers,
                "bloodDonors", bloodDonors,
                "foodHelpers", foodHelpers,
                "openRequests", openRequests,
                "criticalBloodRequests", criticalBlood,
                "mealsShared", mealsShared,
                "fulfilledDrives", fulfilled
        );
    }

    @GetMapping("/profile/me")
    public ResponseEntity<Map<String, Object>> getMyProfile() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        return profileRepo.findById(principal.uid())
                .map(p -> ResponseEntity.ok(profileToDto(p, true)))
                .orElse(ResponseEntity.ok(null));
    }

    @PutMapping("/profile/me")
    @Transactional
    public Map<String, Object> saveMyProfile(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("volunteer");
        VolunteerProfileEntity p = profileRepo.findById(principal.uid()).orElseGet(() -> {
            VolunteerProfileEntity fresh = new VolunteerProfileEntity();
            fresh.setUserId(principal.uid());
            fresh.setFullName(principal.displayName() != null ? principal.displayName() : "Volunteer");
            return fresh;
        });

        if (body.containsKey("fullName")) p.setFullName(clip(str(body.get("fullName"), p.getFullName()), 100));
        if (body.containsKey("phone")) p.setPhone(clip(str(body.get("phone")), 32));
        if (body.containsKey("city")) p.setCity(clip(str(body.get("city")), 80));
        if (body.containsKey("area")) p.setArea(clip(str(body.get("area")), 100));
        if (body.containsKey("pincode")) p.setPincode(clip(str(body.get("pincode")), 16));
        if (body.containsKey("bloodGroup")) p.setBloodGroup(clip(str(body.get("bloodGroup"), "Unknown").toUpperCase(), 12));
        if (body.containsKey("willingBloodDonate")) p.setWillingBloodDonate(bool(body.get("willingBloodDonate")));
        if (body.containsKey("lastBloodDonationDate")) p.setLastBloodDonationDate(clip(str(body.get("lastBloodDonationDate")), 24));
        if (body.containsKey("age")) {
            Double a = num(body.get("age"));
            p.setAge(a == null ? null : a.intValue());
        }
        if (body.containsKey("weightKg")) {
            Double w = num(body.get("weightKg"));
            p.setWeightKg(w == null ? null : w.intValue());
        }
        if (body.containsKey("willingFoodDonate")) p.setWillingFoodDonate(bool(body.get("willingFoodDonate")));
        if (body.containsKey("willingFoodDistribute")) p.setWillingFoodDistribute(bool(body.get("willingFoodDistribute")));
        if (body.containsKey("willingClothesDonate")) p.setWillingClothesDonate(bool(body.get("willingClothesDonate")));
        if (body.containsKey("willingMedicineHelp")) p.setWillingMedicineHelp(bool(body.get("willingMedicineHelp")));
        if (body.containsKey("willingTransportHelp")) p.setWillingTransportHelp(bool(body.get("willingTransportHelp")));
        if (body.containsKey("willingShelterHelp")) p.setWillingShelterHelp(bool(body.get("willingShelterHelp")));
        if (body.containsKey("hasVehicle")) p.setHasVehicle(bool(body.get("hasVehicle")));
        if (body.containsKey("vehicleType")) p.setVehicleType(clip(str(body.get("vehicleType"), "None"), 32));
        if (body.containsKey("availabilityStatus")) {
            String st = str(body.get("availabilityStatus"), "available").toLowerCase();
            if (!Set.of("available", "weekends", "busy").contains(st)) st = "available";
            p.setAvailabilityStatus(st);
        }
        if (body.containsKey("preferredTimeSlot")) p.setPreferredTimeSlot(clip(str(body.get("preferredTimeSlot"), "Anytime"), 32));
        if (body.containsKey("notifyBlood")) p.setNotifyBlood(bool(body.get("notifyBlood")));
        if (body.containsKey("notifyFood")) p.setNotifyFood(bool(body.get("notifyFood")));
        if (body.containsKey("notifyDrives")) p.setNotifyDrives(bool(body.get("notifyDrives")));
        if (body.containsKey("bio")) p.setBio(clip(str(body.get("bio")), 500));
        p.setActive(true);
        profileRepo.save(p);

        // Backfill alerts for currently open requests matching this newly available volunteer
        if (!"busy".equalsIgnoreCase(p.getAvailabilityStatus())) {
            int backfilled = backfillMatchingNotifications(p);
            if (backfilled > 0) {
                sse.publishEvent("volunteer", p.getUserId(), "", "notification");
            }
        }
        sse.publishEvent("volunteer", "all", p.getUserId(), "profile");
        return profileToDto(p, true);
    }

    @PatchMapping("/profile/me/availability")
    @Transactional
    public Map<String, Object> updateAvailability(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("volunteer");
        VolunteerProfileEntity p = profileRepo.findById(principal.uid())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Please register your volunteer profile first."));
        String st = str(body.get("availabilityStatus"), "available").toLowerCase();
        if (!Set.of("available", "weekends", "busy").contains(st)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid availability status.");
        }
        p.setAvailabilityStatus(st);
        profileRepo.save(p);
        if (!"busy".equalsIgnoreCase(st)) {
            backfillMatchingNotifications(p);
        }
        sse.publishEvent("volunteer", "all", p.getUserId(), "availability");
        return profileToDto(p, true);
    }

    @GetMapping("/directory")
    public List<Map<String, Object>> listDirectory(
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String city,
            @RequestParam(defaultValue = "false") boolean availableOnly
    ) {
        String callerUid = authHelper.optionalPrincipal().map(AuthUserPrincipal::uid).orElse(null);
        String bg = bloodGroup == null ? "" : bloodGroup.trim().toUpperCase();
        String r = role == null ? "" : role.trim().toLowerCase();
        String cty = city == null ? "" : city.trim().toLowerCase();

        return profileRepo.findByIsActiveTrueOrderByUpdatedAtDesc().stream()
                .filter(p -> {
                    if (availableOnly && "busy".equalsIgnoreCase(p.getAvailabilityStatus())) return false;
                    if (!cty.isEmpty() && !"all".equals(cty) && !p.getCity().toLowerCase().contains(cty)) return false;
                    if (!bg.isEmpty() && !"ALL".equals(bg)) {
                        if (!p.isWillingBloodDonate() || !canDonateBlood(p.getBloodGroup(), bg)) return false;
                    }
                    if (!r.isEmpty() && !"all".equals(r)) {
                        return switch (r) {
                            case "blood" -> p.isWillingBloodDonate();
                            case "food_donor" -> p.isWillingFoodDonate();
                            case "food_helper" -> p.isWillingFoodDistribute();
                            case "clothes" -> p.isWillingClothesDonate();
                            case "medical" -> p.isWillingMedicineHelp();
                            case "transport" -> p.isWillingTransportHelp() || p.isHasVehicle();
                            case "shelter" -> p.isWillingShelterHelp();
                            default -> true;
                        };
                    }
                    return true;
                })
                .map(p -> profileToDto(p, callerUid != null && callerUid.equals(p.getUserId())))
                .toList();
    }

    @GetMapping("/requests")
    public List<Map<String, Object>> listRequests(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) String urgency,
            @RequestParam(defaultValue = "false") boolean includeClosed
    ) {
        String callerUid = authHelper.optionalPrincipal().map(AuthUserPrincipal::uid).orElse(null);
        String t = type == null ? "" : type.trim().toLowerCase();
        String cty = city == null ? "" : city.trim().toLowerCase();
        String bg = bloodGroup == null ? "" : bloodGroup.trim().toUpperCase();
        String urg = urgency == null ? "" : urgency.trim().toLowerCase();

        List<VolunteerRequestEntity> all = requestRepo.findByStatusNotOrderByCreatedAtDesc("cancelled");
        return all.stream()
                .filter(req -> {
                    if (!includeClosed && "fulfilled".equalsIgnoreCase(req.getStatus())) return false;
                    if (!t.isEmpty() && !"all".equals(t) && !req.getRequestType().equalsIgnoreCase(t)) return false;
                    if (!cty.isEmpty() && !"all".equals(cty) && !req.getCity().toLowerCase().contains(cty)) return false;
                    if (!urg.isEmpty() && !"all".equals(urg) && !req.getUrgency().equalsIgnoreCase(urg)) return false;
                    if (!bg.isEmpty() && !"ALL".equals(bg)) {
                        if (!"blood".equalsIgnoreCase(req.getRequestType()) || !bg.equalsIgnoreCase(req.getBloodGroupNeeded())) return false;
                    }
                    return true;
                })
                .sorted(Comparator
                        .comparingInt((VolunteerRequestEntity r) -> urgencyRank(r.getUrgency()))
                        .thenComparing(VolunteerRequestEntity::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(req -> requestToDto(req, callerUid))
                .toList();
    }

    @PostMapping("/requests")
    @Transactional
    public Map<String, Object> createRequest(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("volunteer");
        String requestType = str(body.get("requestType"), "food_donation").toLowerCase();
        if (!Set.of("blood", "food_donation", "food_distribution", "clothes", "medical_aid", "shelter_drive").contains(requestType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid request type.");
        }
        String title = str(body.get("title"));
        if (title.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title is required.");
        }

        VolunteerRequestEntity req = new VolunteerRequestEntity();
        String id = "vreq-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        req.setRequestId(id);
        req.setRequestType(requestType);
        req.setTitle(clip(title, 140));
        req.setDescription(clip(str(body.get("description")), 3000));
        req.setCreatorId(principal.uid());
        req.setCreatorName(clip(str(body.get("creatorName"), principal.displayName() != null ? principal.displayName() : "Community Member"), 100));
        req.setContactPhone(clip(str(body.get("contactPhone")), 32));
        String urg = str(body.get("urgency"), "blood".equals(requestType) ? "urgent" : "normal").toLowerCase();
        req.setUrgency(Set.of("critical", "urgent", "normal").contains(urg) ? urg : "normal");
        req.setStatus("open");
        req.setCity(clip(str(body.get("city")), 80));
        req.setArea(clip(str(body.get("area")), 100));
        req.setAddress(clip(str(body.get("address")), 220));
        req.setPincode(clip(str(body.get("pincode")), 16));
        req.setBloodGroupNeeded(clip(str(body.get("bloodGroupNeeded")).toUpperCase(), 12));
        req.setUnitsNeeded(Math.max(0, intVal(body.get("unitsNeeded"), "blood".equals(requestType) ? 1 : 0)));
        req.setHospitalName(clip(str(body.get("hospitalName")), 140));
        req.setFoodType(clip(str(body.get("foodType")), 48));
        req.setDietaryType(clip(str(body.get("dietaryType")), 24));
        req.setQuantityLabel(clip(str(body.get("quantityLabel")), 80));
        req.setMealsCount(Math.max(0, intVal(body.get("mealsCount"), 0)));
        req.setNeedsDistributionHelpers(body.containsKey("needsDistributionHelpers") ? bool(body.get("needsDistributionHelpers")) : true);
        req.setHelpersNeeded(Math.max(1, intVal(body.get("helpersNeeded"), 2)));
        req.setHelpersJoined(0);
        req.setEventDate(clip(str(body.get("eventDate")), 32));
        req.setEventTime(clip(str(body.get("eventTime")), 48));
        req.setExpiresAt(clip(str(body.get("expiresAt")), 48));
        req.setImageUrl(clip(str(body.get("imageUrl")), 500));

        java.time.Instant now = java.time.Instant.now();
        req.setCreatedAt(now);
        req.setUpdatedAt(now);
        req = requestRepo.save(req);

        // Fan-out smart notifications to available matching volunteers
        int notified = dispatchNotificationsForRequest(req);
        req.setNotifiedCount(notified);
        req.setUpdatedAt(java.time.Instant.now());
        req = requestRepo.save(req);

        sse.publishEvent("volunteer", "all", id, "request_created");
        return requestToDto(req, principal.uid());
    }

    @PatchMapping("/requests/{requestId}/status")
    @Transactional
    public Map<String, Object> updateRequestStatus(@PathVariable String requestId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("volunteer");
        VolunteerRequestEntity req = requestRepo.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Request not found."));
        if (!req.getCreatorId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the requester can update this request.");
        }
        String status = str(body.get("status"), "open").toLowerCase();
        if (!Set.of("open", "in_progress", "fulfilled", "cancelled").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status.");
        }
        req.setStatus(status);
        requestRepo.save(req);

        // If fulfilled, award impact credits to joined helpers
        if ("fulfilled".equals(status)) {
            List<VolunteerCommitmentEntity> commits = commitmentRepo.findByRequestIdOrderByCreatedAtDesc(requestId);
            int perHelperMeals = commits.isEmpty() ? 0 : Math.max(0, req.getMealsCount() / commits.size());
            for (VolunteerCommitmentEntity c : commits) {
                if ("joined".equalsIgnoreCase(c.getStatus()) || "on_the_way".equalsIgnoreCase(c.getStatus())) {
                    c.setStatus("completed");
                    if (c.getMealsContributed() == 0 && perHelperMeals > 0) {
                        c.setMealsContributed(perHelperMeals);
                    }
                    commitmentRepo.save(c);
                    profileRepo.findById(c.getVolunteerId()).ifPresent(vp -> {
                        vp.setCompletedHelpsCount(vp.getCompletedHelpsCount() + 1);
                        if ("blood".equalsIgnoreCase(req.getRequestType())) {
                            vp.setBloodDonationsCount(vp.getBloodDonationsCount() + 1);
                        } else if (req.getRequestType().startsWith("food")) {
                            vp.setMealsDistributedCount(vp.getMealsDistributedCount() + Math.max(5, c.getMealsContributed()));
                        }
                        profileRepo.save(vp);
                    });
                }
            }
        }

        sse.publishEvent("volunteer", "all", requestId, "status");
        return requestToDto(req, principal.uid());
    }

    @PostMapping("/requests/{requestId}/join")
    @Transactional
    public Map<String, Object> joinRequest(@PathVariable String requestId, @RequestBody(required = false) Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("volunteer");
        Map<String, Object> payload = body == null ? Map.of() : body;
        VolunteerRequestEntity req = requestRepo.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Request not found."));

        VolunteerProfileEntity prof = profileRepo.findById(principal.uid()).orElse(null);

        VolunteerCommitmentEntity c = commitmentRepo.findByRequestIdAndVolunteerId(requestId, principal.uid())
                .orElseGet(() -> {
                    VolunteerCommitmentEntity fresh = new VolunteerCommitmentEntity();
                    fresh.setCommitmentId("vcom-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
                    fresh.setRequestId(requestId);
                    fresh.setVolunteerId(principal.uid());
                    return fresh;
                });

        c.setVolunteerName(clip(str(payload.get("volunteerName"),
                prof != null ? prof.getFullName() : (principal.displayName() != null ? principal.displayName() : "Volunteer")), 100));
        c.setVolunteerPhone(clip(str(payload.get("volunteerPhone"), prof != null ? prof.getPhone() : ""), 32));
        c.setVolunteerBloodGroup(clip(str(payload.get("volunteerBloodGroup"), prof != null ? prof.getBloodGroup() : ""), 12));
        c.setRoleNote(clip(str(payload.get("roleNote"),
                "blood".equalsIgnoreCase(req.getRequestType()) ? "Ready to donate blood" : "Available to help & distribute"), 300));
        c.setStatus("joined");
        commitmentRepo.save(c);

        // Update matching notification if present
        notifRepo.findByRequestIdAndRecipientId(requestId, principal.uid()).ifPresent(n -> {
            n.setStatus("joined");
            notifRepo.save(n);
        });

        // Notify creator that a volunteer joined!
        if (!req.getCreatorId().equals(principal.uid())) {
            VolunteerNotificationEntity creatorNotif = new VolunteerNotificationEntity();
            creatorNotif.setNotificationId("vn-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            creatorNotif.setRecipientId(req.getCreatorId());
            creatorNotif.setRequestId(requestId);
            creatorNotif.setRequestType(req.getRequestType());
            creatorNotif.setTitle(c.getVolunteerName() + " joined your request!");
            creatorNotif.setMessage(c.getVolunteerName()
                    + (c.getVolunteerBloodGroup() != null && !c.getVolunteerBloodGroup().isBlank() && !"Unknown".equalsIgnoreCase(c.getVolunteerBloodGroup())
                    ? " (" + c.getVolunteerBloodGroup() + ")" : "")
                    + " volunteered for \"" + req.getTitle() + "\": " + c.getRoleNote());
            creatorNotif.setUrgency(req.getUrgency());
            creatorNotif.setBloodGroupNeeded(req.getBloodGroupNeeded());
            creatorNotif.setCity(req.getCity());
            creatorNotif.setArea(req.getArea());
            creatorNotif.setMatchReason("Helper Joined");
            creatorNotif.setStatus("unread");
            notifRepo.save(creatorNotif);
        }

        long joinedCount = commitmentRepo.countByRequestIdAndStatusNot(requestId, "withdrawn");
        req.setHelpersJoined((int) joinedCount);
        if ("open".equalsIgnoreCase(req.getStatus()) && joinedCount > 0) {
            req.setStatus("in_progress");
        }
        requestRepo.save(req);

        sse.publishEvent("volunteer", "all", requestId, "joined");
        return Map.of("commitment", c, "request", requestToDto(req, principal.uid()));
    }

    @PostMapping("/requests/{requestId}/withdraw")
    @Transactional
    public Map<String, Object> withdrawFromRequest(@PathVariable String requestId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("volunteer");
        VolunteerRequestEntity req = requestRepo.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Request not found."));
        commitmentRepo.findByRequestIdAndVolunteerId(requestId, principal.uid()).ifPresent(c -> {
            c.setStatus("withdrawn");
            commitmentRepo.save(c);
        });
        long joinedCount = commitmentRepo.countByRequestIdAndStatusNot(requestId, "withdrawn");
        req.setHelpersJoined((int) joinedCount);
        if ("in_progress".equalsIgnoreCase(req.getStatus()) && joinedCount == 0) {
            req.setStatus("open");
        }
        requestRepo.save(req);
        sse.publishEvent("volunteer", "all", requestId, "withdrawn");
        return requestToDto(req, principal.uid());
    }

    @GetMapping("/requests/{requestId}/commitments")
    public List<VolunteerCommitmentEntity> getCommitments(@PathVariable String requestId) {
        return commitmentRepo.findByRequestIdOrderByCreatedAtDesc(requestId).stream()
                .filter(c -> !"withdrawn".equalsIgnoreCase(c.getStatus()))
                .toList();
    }

    @GetMapping("/my-commitments")
    public List<Map<String, Object>> getMyCommitments() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        List<VolunteerCommitmentEntity> commits = commitmentRepo.findByVolunteerIdOrderByCreatedAtDesc(principal.uid());
        List<Map<String, Object>> out = new ArrayList<>();
        for (VolunteerCommitmentEntity c : commits) {
            if ("withdrawn".equalsIgnoreCase(c.getStatus())) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("commitment", c);
            requestRepo.findById(c.getRequestId()).ifPresent(req -> row.put("request", requestToDto(req, principal.uid())));
            out.add(row);
        }
        return out;
    }

    @GetMapping("/notifications")
    public List<VolunteerNotificationEntity> getMyNotifications() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        return notifRepo.findByRecipientIdOrderByCreatedAtDesc(principal.uid());
    }

    @PatchMapping("/notifications/{notificationId}/status")
    public VolunteerNotificationEntity updateNotificationStatus(
            @PathVariable String notificationId,
            @RequestBody Map<String, Object> body
    ) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        VolunteerNotificationEntity n = notifRepo.findById(notificationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification not found."));
        if (!n.getRecipientId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your notification.");
        }
        String st = str(body.get("status"), "read").toLowerCase();
        if (!Set.of("read", "declined", "joined", "unread").contains(st)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid notification status.");
        }
        n.setStatus(st);
        notifRepo.save(n);
        sse.publishEvent("volunteer", principal.uid(), n.getRequestId(), "notif_update");
        return n;
    }

    @PostMapping("/notifications/mark-all-read")
    @Transactional
    public Map<String, Object> markAllRead() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        List<VolunteerNotificationEntity> list = notifRepo.findByRecipientIdOrderByCreatedAtDesc(principal.uid());
        int updated = 0;
        for (VolunteerNotificationEntity n : list) {
            if ("unread".equalsIgnoreCase(n.getStatus())) {
                n.setStatus("read");
                updated++;
            }
        }
        notifRepo.saveAll(list);
        return Map.of("ok", true, "updated", updated);
    }

    private int dispatchNotificationsForRequest(VolunteerRequestEntity req) {
        List<VolunteerProfileEntity> volunteers = profileRepo.findByIsActiveTrueOrderByUpdatedAtDesc();
        int count = 0;
        for (VolunteerProfileEntity v : volunteers) {
            if (v.getUserId().equals(req.getCreatorId())) continue;
            if ("busy".equalsIgnoreCase(v.getAvailabilityStatus())) continue;

            String matchReason = computeMatchReason(v, req);
            if (matchReason == null) continue;
            if (notifRepo.findByRequestIdAndRecipientId(req.getRequestId(), v.getUserId()).isPresent()) continue;

            VolunteerNotificationEntity n = new VolunteerNotificationEntity();
            n.setNotificationId("vn-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            n.setRecipientId(v.getUserId());
            n.setRequestId(req.getRequestId());
            n.setRequestType(req.getRequestType());
            n.setTitle(req.getTitle());
            n.setMessage(buildAlertMessage(req));
            n.setUrgency(req.getUrgency());
            n.setBloodGroupNeeded(req.getBloodGroupNeeded());
            n.setCity(req.getCity());
            n.setArea(req.getArea());
            n.setMatchReason(matchReason);
            n.setStatus("unread");
            notifRepo.save(n);
            count++;
        }
        return count;
    }

    private int backfillMatchingNotifications(VolunteerProfileEntity v) {
        List<VolunteerRequestEntity> openReqs = requestRepo.findByStatusNotOrderByCreatedAtDesc("cancelled").stream()
                .filter(r -> "open".equalsIgnoreCase(r.getStatus()) || "in_progress".equalsIgnoreCase(r.getStatus()))
                .toList();
        int count = 0;
        for (VolunteerRequestEntity req : openReqs) {
            if (req.getCreatorId().equals(v.getUserId())) continue;
            String matchReason = computeMatchReason(v, req);
            if (matchReason == null) continue;
            if (notifRepo.findByRequestIdAndRecipientId(req.getRequestId(), v.getUserId()).isPresent()) continue;
            VolunteerNotificationEntity n = new VolunteerNotificationEntity();
            n.setNotificationId("vn-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            n.setRecipientId(v.getUserId());
            n.setRequestId(req.getRequestId());
            n.setRequestType(req.getRequestType());
            n.setTitle(req.getTitle());
            n.setMessage(buildAlertMessage(req));
            n.setUrgency(req.getUrgency());
            n.setBloodGroupNeeded(req.getBloodGroupNeeded());
            n.setCity(req.getCity());
            n.setArea(req.getArea());
            n.setMatchReason(matchReason);
            n.setStatus("unread");
            notifRepo.save(n);
            count++;
        }
        return count;
    }

    private String computeMatchReason(VolunteerProfileEntity v, VolunteerRequestEntity req) {
        boolean cityMatch = req.getCity() == null || req.getCity().isBlank()
                || v.getCity() == null || v.getCity().isBlank()
                || v.getCity().trim().equalsIgnoreCase(req.getCity().trim());
        String locLabel = req.getCity() == null || req.getCity().isBlank() ? "nearby" : req.getCity();

        return switch (req.getRequestType().toLowerCase()) {
            case "blood" -> {
                if (!v.isWillingBloodDonate() || !v.isNotifyBlood()) yield null;
                if (!isBloodEligibleByDate(v.getLastBloodDonationDate())) yield null;
                if (canDonateBlood(v.getBloodGroup(), req.getBloodGroupNeeded()) && cityMatch) {
                    yield v.getBloodGroup().equalsIgnoreCase(req.getBloodGroupNeeded())
                            ? "Exact " + v.getBloodGroup() + " donor in " + locLabel
                            : "Compatible " + v.getBloodGroup() + " donor for " + req.getBloodGroupNeeded();
                }
                yield null;
            }
            case "food_donation", "food_distribution" -> {
                if (!v.isNotifyFood()) yield null;
                if (!cityMatch) yield null;
                if (v.isWillingFoodDistribute()) {
                    yield v.isHasVehicle()
                            ? "Food Distributor (" + v.getVehicleType() + ") in " + locLabel
                            : "Food Distribution Helper in " + locLabel;
                }
                if (v.isWillingFoodDonate() || v.isWillingTransportHelp()) {
                    yield "Food & Pickup Helper in " + locLabel;
                }
                yield null;
            }
            case "clothes" -> (v.isNotifyDrives() && cityMatch && (v.isWillingClothesDonate() || v.isWillingTransportHelp()))
                    ? "Clothes & Essentials Helper in " + locLabel : null;
            case "medical_aid" -> (v.isNotifyDrives() && cityMatch && (v.isWillingMedicineHelp() || v.isWillingTransportHelp()))
                    ? "Medical Relief Helper in " + locLabel : null;
            case "shelter_drive" -> (v.isNotifyDrives() && cityMatch && (v.isWillingShelterHelp() || v.isWillingFoodDistribute()))
                    ? "Shelter & Relief Volunteer in " + locLabel : null;
            default -> null;
        };
    }

    private String buildAlertMessage(VolunteerRequestEntity req) {
        String loc = StreamJoiner(req.getArea(), req.getCity());
        return switch (req.getRequestType().toLowerCase()) {
            case "blood" -> req.getUrgency().toUpperCase() + ": Need " + Math.max(1, req.getUnitsNeeded())
                    + " unit(s) of " + req.getBloodGroupNeeded()
                    + (req.getHospitalName().isBlank() ? "" : " at " + req.getHospitalName())
                    + (loc.isBlank() ? "" : " (" + loc + ")") + ".";
            case "food_donation" -> (req.getQuantityLabel().isBlank() ? "Surplus food ready" : req.getQuantityLabel())
                    + " available for pickup & distribution"
                    + (loc.isBlank() ? "" : " in " + loc) + ". Needs " + req.getHelpersNeeded() + " helper(s).";
            case "food_distribution" -> "Community food distribution drive"
                    + (req.getEventDate().isBlank() ? "" : " on " + req.getEventDate())
                    + (loc.isBlank() ? "" : " at " + loc) + ". Join to help serve meals.";
            default -> req.getTitle() + (loc.isBlank() ? "" : " · " + loc) + ". Helpers needed!";
        };
    }

    private String StreamJoiner(String a, String b) {
        if (a != null && !a.isBlank() && b != null && !b.isBlank()) return a + ", " + b;
        if (a != null && !a.isBlank()) return a;
        return b == null ? "" : b;
    }

    private Map<String, Object> profileToDto(VolunteerProfileEntity p, boolean includePrivate) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("userId", p.getUserId());
        m.put("fullName", p.getFullName());
        m.put("phone", includePrivate ? p.getPhone() : maskPhone(p.getPhone()));
        m.put("city", p.getCity());
        m.put("area", p.getArea());
        m.put("pincode", p.getPincode());
        m.put("bloodGroup", p.getBloodGroup());
        m.put("willingBloodDonate", p.isWillingBloodDonate());
        m.put("lastBloodDonationDate", p.getLastBloodDonationDate());
        m.put("bloodEligible", p.isWillingBloodDonate() && isBloodEligibleByDate(p.getLastBloodDonationDate()));
        m.put("age", p.getAge());
        m.put("weightKg", p.getWeightKg());
        m.put("willingFoodDonate", p.isWillingFoodDonate());
        m.put("willingFoodDistribute", p.isWillingFoodDistribute());
        m.put("willingClothesDonate", p.isWillingClothesDonate());
        m.put("willingMedicineHelp", p.isWillingMedicineHelp());
        m.put("willingTransportHelp", p.isWillingTransportHelp());
        m.put("willingShelterHelp", p.isWillingShelterHelp());
        m.put("hasVehicle", p.isHasVehicle());
        m.put("vehicleType", p.getVehicleType());
        m.put("availabilityStatus", p.getAvailabilityStatus());
        m.put("preferredTimeSlot", p.getPreferredTimeSlot());
        m.put("notifyBlood", p.isNotifyBlood());
        m.put("notifyFood", p.isNotifyFood());
        m.put("notifyDrives", p.isNotifyDrives());
        m.put("bio", p.getBio());
        m.put("completedHelpsCount", p.getCompletedHelpsCount());
        m.put("mealsDistributedCount", p.getMealsDistributedCount());
        m.put("bloodDonationsCount", p.getBloodDonationsCount());
        m.put("updatedAt", p.getUpdatedAt());
        return m;
    }

    private Map<String, Object> requestToDto(VolunteerRequestEntity r, String callerUid) {
        boolean hasJoined = false;
        String myCommitStatus = null;
        if (callerUid != null) {
            Optional<VolunteerCommitmentEntity> c = commitmentRepo.findByRequestIdAndVolunteerId(r.getRequestId(), callerUid);
            if (c.isPresent() && !"withdrawn".equalsIgnoreCase(c.get().getStatus())) {
                hasJoined = true;
                myCommitStatus = c.get().getStatus();
            }
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("requestId", r.getRequestId());
        m.put("requestType", r.getRequestType());
        m.put("title", r.getTitle());
        m.put("description", r.getDescription());
        m.put("creatorId", r.getCreatorId());
        m.put("creatorName", r.getCreatorName());
        m.put("contactPhone", callerUid != null ? r.getContactPhone() : maskPhone(r.getContactPhone()));
        m.put("urgency", r.getUrgency());
        m.put("status", r.getStatus());
        m.put("city", r.getCity());
        m.put("area", r.getArea());
        m.put("address", r.getAddress());
        m.put("pincode", r.getPincode());
        m.put("bloodGroupNeeded", r.getBloodGroupNeeded());
        m.put("unitsNeeded", r.getUnitsNeeded());
        m.put("hospitalName", r.getHospitalName());
        m.put("foodType", r.getFoodType());
        m.put("dietaryType", r.getDietaryType());
        m.put("quantityLabel", r.getQuantityLabel());
        m.put("mealsCount", r.getMealsCount());
        m.put("needsDistributionHelpers", r.isNeedsDistributionHelpers());
        m.put("helpersNeeded", r.getHelpersNeeded());
        m.put("helpersJoined", r.getHelpersJoined());
        m.put("eventDate", r.getEventDate());
        m.put("eventTime", r.getEventTime());
        m.put("expiresAt", r.getExpiresAt());
        m.put("imageUrl", r.getImageUrl());
        m.put("notifiedCount", r.getNotifiedCount());
        m.put("hasJoined", hasJoined);
        m.put("myCommitmentStatus", myCommitStatus);
        m.put("createdAt", r.getCreatedAt());
        m.put("updatedAt", r.getUpdatedAt());
        return m;
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 6) return "";
        return phone.substring(0, 2) + "••••••" + phone.substring(phone.length() - 2);
    }

    private static int urgencyRank(String u) {
        if ("critical".equalsIgnoreCase(u)) return 0;
        if ("urgent".equalsIgnoreCase(u)) return 1;
        return 2;
    }

    private static String str(Object v) { return v == null ? "" : v.toString().trim(); }
    private static String str(Object v, String fallback) { String s = str(v); return s.isEmpty() ? fallback : s; }
    private static String clip(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
    private static boolean bool(Object v) {
        if (v instanceof Boolean b) return b;
        return "true".equalsIgnoreCase(str(v));
    }
    private static Double num(Object v) {
        if (v == null) return null;
        if (v instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(v.toString().trim()); } catch (Exception e) { return null; }
    }
    private static int intVal(Object v, int fallback) {
        Double n = num(v);
        return n == null ? fallback : n.intValue();
    }
}
