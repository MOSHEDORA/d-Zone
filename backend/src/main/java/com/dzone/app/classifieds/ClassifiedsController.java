package com.dzone.app.classifieds;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.FeatureAvailabilityService;
import com.dzone.app.service.RealtimeEventService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/classifieds")
public class ClassifiedsController {

    private final ClassifiedListingRepository listingRepo;
    private final ClassifiedImageRepository imageRepo;
    private final ClassifiedFavoriteRepository favoriteRepo;
    private final ClassifiedMessageRepository messageRepo;
    private final ClassifiedReportRepository reportRepo;
    private final AuthHelper authHelper;
    private final RealtimeEventService sse;
    private final FeatureAvailabilityService featureAvailabilityService;
    private final ObjectMapper objectMapper;

    public ClassifiedsController(
            ClassifiedListingRepository listingRepo,
            ClassifiedImageRepository imageRepo,
            ClassifiedFavoriteRepository favoriteRepo,
            ClassifiedMessageRepository messageRepo,
            ClassifiedReportRepository reportRepo,
            AuthHelper authHelper,
            RealtimeEventService sse,
            FeatureAvailabilityService featureAvailabilityService,
            ObjectMapper objectMapper
    ) {
        this.listingRepo = listingRepo;
        this.imageRepo = imageRepo;
        this.favoriteRepo = favoriteRepo;
        this.messageRepo = messageRepo;
        this.reportRepo = reportRepo;
        this.authHelper = authHelper;
        this.sse = sse;
        this.featureAvailabilityService = featureAvailabilityService;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/stats")
    public Map<String, Object> getStats() {
        List<ClassifiedListingEntity> all = listingRepo.findAll();
        long active = all.stream().filter(l -> "active".equalsIgnoreCase(l.getStatus())).count();
        long reserved = all.stream().filter(l -> "reserved".equalsIgnoreCase(l.getStatus())).count();
        long sold = all.stream().filter(l -> "sold".equalsIgnoreCase(l.getStatus())).count();
        Set<String> cities = all.stream()
                .filter(l -> !isHiddenStatus(l.getStatus()) && l.getCity() != null && !l.getCity().isBlank())
                .map(ClassifiedListingEntity::getCity)
                .collect(Collectors.toCollection(TreeSet::new));
        return Map.of(
                "activeAds", active,
                "reservedAds", reserved,
                "soldDeals", sold,
                "citiesCount", cities.size(),
                "cities", cities
        );
    }

    @GetMapping("/listings")
    public List<Map<String, Object>> listAds(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String condition,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false) Boolean negotiable,
            @RequestParam(required = false) Boolean freeOnly,
            @RequestParam(defaultValue = "newest") String sort,
            @RequestParam(defaultValue = "false") boolean includeSold
    ) {
        String callerUid = authHelper.optionalPrincipal().map(AuthUserPrincipal::uid).orElse(null);
        Set<String> favSet = callerUid == null
                ? Set.of()
                : favoriteRepo.findByUserIdOrderByCreatedAtDesc(callerUid).stream()
                .map(ClassifiedFavoriteEntity::getListingId)
                .collect(Collectors.toSet());

        String query = q == null ? "" : q.trim().toLowerCase();
        String cat = category == null ? "" : category.trim().toLowerCase();
        String cty = city == null ? "" : city.trim().toLowerCase();
        String cond = condition == null ? "" : condition.trim().toLowerCase();

        List<ClassifiedListingEntity> filtered = listingRepo.findByStatusNotOrderByBumpedAtDesc("removed").stream()
                .filter(l -> {
                    String st = l.getStatus() == null ? "active" : l.getStatus().toLowerCase();
                    if ("paused".equals(st) || "inactive".equals(st)) return false;
                    if (!includeSold && "sold".equals(st)) return false;
                    if (!cat.isEmpty() && !"all".equals(cat) && !l.getCategory().toLowerCase().equals(cat)) return false;
                    if (!cty.isEmpty() && !"all".equals(cty) && !l.getCity().toLowerCase().contains(cty)) return false;
                    if (!cond.isEmpty() && !"all".equals(cond) && !l.getConditionGrade().toLowerCase().equals(cond)) return false;
                    if (Boolean.TRUE.equals(negotiable) && !l.isNegotiable()) return false;
                    if (Boolean.TRUE.equals(freeOnly) && !l.isFreeGiveaway()) return false;
                    if (minPrice != null && l.getPrice() < minPrice) return false;
                    if (maxPrice != null && l.getPrice() > maxPrice) return false;
                    if (!query.isEmpty()) {
                        String hay = (l.getTitle() + " " + l.getBrand() + " " + l.getCategory() + " "
                                + l.getSubCategory() + " " + l.getDescription() + " " + l.getCity() + " " + l.getArea()).toLowerCase();
                        return hay.contains(query);
                    }
                    return true;
                })
                .collect(Collectors.toList());

        switch (sort.toLowerCase()) {
            case "price_asc" -> filtered.sort(Comparator.comparingDouble(ClassifiedListingEntity::getPrice));
            case "price_desc" -> filtered.sort(Comparator.comparingDouble(ClassifiedListingEntity::getPrice).reversed());
            case "popular" -> filtered.sort(Comparator.comparingInt(ClassifiedListingEntity::getViewsCount).reversed());
            default -> filtered.sort(Comparator
                    .comparing(ClassifiedListingEntity::isFeatured).reversed()
                    .thenComparing(ClassifiedListingEntity::getBumpedAt, Comparator.nullsLast(Comparator.reverseOrder())));
        }

        return filtered.stream().map(l -> toDto(l, favSet.contains(l.getListingId()), callerUid)).toList();
    }

    @GetMapping("/listings/{listingId}")
    @Transactional
    public Map<String, Object> getAd(@PathVariable String listingId, @RequestParam(defaultValue = "true") boolean trackView) {
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        String callerUid = authHelper.optionalPrincipal().map(AuthUserPrincipal::uid).orElse(null);
        if (trackView && (callerUid == null || !callerUid.equals(entity.getSellerId()))) {
            entity.setViewsCount(entity.getViewsCount() + 1);
            listingRepo.save(entity);
        }
        boolean fav = callerUid != null && favoriteRepo.findByUserIdAndListingId(callerUid, listingId).isPresent();
        return toDto(entity, fav, callerUid);
    }

    @GetMapping("/images/{imageId}")
    public ResponseEntity<Map<String, Object>> getImage(@PathVariable String imageId) {
        return imageRepo.findById(imageId)
                .map(img -> ResponseEntity.ok(Map.<String, Object>of(
                        "imageId", img.getImageId(),
                        "dataUrl", img.getDataUrl(),
                        "mimeType", img.getMimeType()
                )))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/images")
    public Map<String, Object> uploadImage(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        String dataUrl = str(body.get("dataUrl"));
        if (!dataUrl.startsWith("data:image/")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valid image data URL required.");
        }
        if (dataUrl.length() > 350_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image is too large after compression.");
        }
        ClassifiedImageEntity img = new ClassifiedImageEntity();
        String id = "cimg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        img.setImageId(id);
        img.setOwnerId(principal.uid());
        img.setFileName(clip(str(body.get("fileName"), "photo.jpg"), 120));
        img.setMimeType(clip(str(body.get("mimeType"), "image/jpeg"), 48));
        img.setDataUrl(dataUrl);
        img.setSizeBytes(dataUrl.length());
        imageRepo.save(img);
        return Map.of("imageId", id, "ref", "classified-img://" + id);
    }

    @GetMapping("/my-ads")
    public List<Map<String, Object>> getMyAds() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        return listingRepo.findBySellerIdOrderByCreatedAtDesc(principal.uid()).stream()
                .filter(l -> !isHiddenStatus(l.getStatus()))
                .map(l -> toDto(l, false, principal.uid()))
                .toList();
    }

    @GetMapping("/my-purchases")
    public List<Map<String, Object>> getMyPurchases() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        return listingRepo.findByBuyerIdOrderBySoldAtDesc(principal.uid()).stream()
                .map(l -> toDto(l, false, principal.uid()))
                .toList();
    }

    @PostMapping("/listings")
    public Map<String, Object> createListing(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        featureAvailabilityService.assertActive("reuse");
        String title = str(body.get("title"));
        String category = str(body.get("category"));
        if (title.isBlank() || category.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title and category are required.");
        }
        ClassifiedListingEntity entity = new ClassifiedListingEntity();
        String id = "ad-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        entity.setListingId(id);
        entity.setSellerId(principal.uid());
        entity.setSellerName(clip(str(body.get("sellerName"), principal.displayName() != null ? principal.displayName() : "Member"), 100));
        applyEditableFields(entity, body);
        entity.setStatus("active");
        entity.setBumpedAt(Instant.now());
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", id, "upsert");
        sse.publish("admin", null);
        return toDto(entity, false, principal.uid());
    }

    @PutMapping("/listings/{listingId}")
    public Map<String, Object> updateListing(@PathVariable String listingId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(principal).isAdmin();
        if (!isAdmin) {
            featureAvailabilityService.assertActive("reuse");
        }
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        if (!isAdmin && !entity.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller or an admin can edit this ad.");
        }
        applyEditableFields(entity, body);
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "upsert");
        sse.publish("admin", null);
        return toDto(entity, false, principal.uid());
    }

    @PatchMapping("/listings/{listingId}/status")
    @Transactional
    public Map<String, Object> updateStatus(@PathVariable String listingId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(principal).isAdmin();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        if (!isAdmin && !entity.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller or an admin can update ad status.");
        }
        String status = str(body.get("status"), "active").toLowerCase();
        if (!Set.of("active", "reserved", "sold", "paused", "removed", "inactive").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status.");
        }
        entity.setStatus(status);
        if ("sold".equals(status) || "reserved".equals(status)) {
            String buyerId = str(body.get("buyerId"));
            String buyerName = str(body.get("buyerName"));
            if (!buyerId.isBlank()) entity.setBuyerId(buyerId);
            if (!buyerName.isBlank()) entity.setBuyerName(clip(buyerName, 100));
            if ("sold".equals(status)) {
                entity.setSoldAt(Instant.now());
                Double sp = num(body.get("soldPrice"));
                entity.setSoldPrice(sp != null && sp >= 0 ? sp : entity.getPrice());
                if (!buyerId.isBlank()) {
                    ClassifiedMessageEntity msg = new ClassifiedMessageEntity();
                    msg.setMessageId("cmsg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                    msg.setThreadId(listingId + "__" + buyerId);
                    msg.setListingId(listingId);
                    msg.setListingTitle(entity.getTitle());
                    msg.setListingImage(entity.getImageUrl());
                    msg.setListingPrice(entity.getPrice());
                    msg.setSellerId(entity.getSellerId());
                    msg.setSellerName(entity.getSellerName());
                    msg.setBuyerId(buyerId);
                    msg.setBuyerName(buyerName.isBlank() ? "Buyer" : buyerName);
                    msg.setSenderId(principal.uid());
                    msg.setSenderName(entity.getSellerName());
                    msg.setSenderRole("seller");
                    msg.setMessageType("deal_closed");
                    msg.setText(entity.isFreeGiveaway()
                            ? "Deal closed! Marked as given away to you."
                            : "Deal closed! Marked as sold for ₹" + Math.round(entity.getSoldPrice()) + ".");
                    msg.setOfferAmount(entity.getSoldPrice());
                    msg.setOfferStatus("accepted");
                    messageRepo.save(msg);
                }
            }
        }
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "status");
        sse.publish("admin", null);
        return toDto(entity, false, principal.uid());
    }

    @PostMapping("/listings/{listingId}/bump")
    public Map<String, Object> bumpListing(@PathVariable String listingId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        if (!entity.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller can bump this ad.");
        }
        entity.setBumpedAt(Instant.now());
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "bump");
        return toDto(entity, false, principal.uid());
    }

    @DeleteMapping("/listings/{listingId}")
    public Map<String, Object> deleteListing(@PathVariable String listingId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(principal).isAdmin();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        if (!isAdmin && !entity.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller or an admin can delete this ad.");
        }
        entity.setStatus("inactive");
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "delete");
        sse.publish("admin", null);
        return Map.of("ok", true, "softDeleted", true, "status", entity.getStatus(), "listingId", listingId);
    }

    // ---- Admin Used Products (Classifieds) Moderation ----
    @GetMapping("/admin/listings")
    public List<Map<String, Object>> adminListAds() {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        return listingRepo.findAllByOrderByBumpedAtDesc().stream()
                .map(l -> toDto(l, false, admin.uid()))
                .toList();
    }

    @PatchMapping("/admin/listings/{listingId}")
    public Map<String, Object> adminUpdateAd(@PathVariable String listingId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        applyEditableFields(entity, body);
        if (body.containsKey("status") && body.get("status") != null) {
            String st = str(body.get("status"), "active").toLowerCase();
            if (Set.of("active", "reserved", "sold", "paused", "removed", "inactive").contains(st)) {
                entity.setStatus(st);
            }
        }
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "upsert");
        sse.publish("admin", null);
        return toDto(entity, false, admin.uid());
    }

    @PatchMapping("/admin/listings/{listingId}/status")
    public Map<String, Object> adminUpdateAdStatus(@PathVariable String listingId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal admin = authHelper.requirePrincipal();
        authHelper.requireAdmin();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        String st = str(body.get("status"), "active").toLowerCase();
        if (!Set.of("active", "reserved", "sold", "paused", "removed", "inactive").contains(st)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status.");
        }
        entity.setStatus(st);
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "status");
        sse.publish("admin", null);
        return toDto(entity, false, admin.uid());
    }

    @DeleteMapping("/admin/listings/{listingId}")
    public Map<String, Object> adminSoftDeleteAd(@PathVariable String listingId) {
        authHelper.requireAdmin();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        entity.setStatus("inactive");
        listingRepo.save(entity);
        sse.publishEvent("classifieds", "all", listingId, "delete");
        sse.publish("admin", null);
        return Map.of("ok", true, "softDeleted", true, "status", entity.getStatus(), "listingId", listingId);
    }

    @GetMapping("/favorites")
    public List<Map<String, Object>> getFavorites() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        List<ClassifiedFavoriteEntity> favs = favoriteRepo.findByUserIdOrderByCreatedAtDesc(principal.uid());
        List<Map<String, Object>> out = new ArrayList<>();
        for (ClassifiedFavoriteEntity f : favs) {
            listingRepo.findById(f.getListingId())
                    .filter(l -> !isHiddenStatus(l.getStatus()))
                    .ifPresent(l -> out.add(toDto(l, true, principal.uid())));
        }
        return out;
    }

    @PostMapping("/listings/{listingId}/favorite")
    @Transactional
    public Map<String, Object> toggleFavorite(@PathVariable String listingId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        ClassifiedListingEntity entity = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));
        Optional<ClassifiedFavoriteEntity> existing = favoriteRepo.findByUserIdAndListingId(principal.uid(), listingId);
        boolean favorited;
        if (existing.isPresent()) {
            favoriteRepo.delete(existing.get());
            favorited = false;
        } else {
            ClassifiedFavoriteEntity f = new ClassifiedFavoriteEntity();
            f.setFavoriteId("cfav-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            f.setUserId(principal.uid());
            f.setListingId(listingId);
            favoriteRepo.save(f);
            favorited = true;
        }
        entity.setFavoritesCount((int) favoriteRepo.countByListingId(listingId));
        listingRepo.save(entity);
        sse.publishEvent("classifieds", principal.uid(), listingId, "favorite");
        return Map.of("favorited", favorited, "favoritesCount", entity.getFavoritesCount());
    }

    @GetMapping("/threads")
    public List<Map<String, Object>> listThreads() {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        String uid = principal.uid();
        List<ClassifiedMessageEntity> allMsgs = messageRepo.findBySellerIdOrBuyerIdOrderByCreatedAtDesc(uid, uid);
        Map<String, List<ClassifiedMessageEntity>> grouped = new LinkedHashMap<>();
        for (ClassifiedMessageEntity m : allMsgs) {
            grouped.computeIfAbsent(m.getThreadId(), k -> new ArrayList<>()).add(m);
        }
        List<Map<String, Object>> threads = new ArrayList<>();
        for (Map.Entry<String, List<ClassifiedMessageEntity>> entry : grouped.entrySet()) {
            List<ClassifiedMessageEntity> msgs = entry.getValue();
            ClassifiedMessageEntity latest = msgs.get(0);
            long unread = msgs.stream().filter(m -> !m.isRead() && !uid.equals(m.getSenderId())).count();
            long pendingOffers = msgs.stream()
                    .filter(m -> "offer".equalsIgnoreCase(m.getMessageType()) && "pending".equalsIgnoreCase(m.getOfferStatus()))
                    .count();
            String listingStatus = listingRepo.findById(latest.getListingId())
                    .map(ClassifiedListingEntity::getStatus)
                    .orElse("active");
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("threadId", entry.getKey());
            t.put("listingId", latest.getListingId());
            t.put("listingTitle", latest.getListingTitle());
            t.put("listingImage", latest.getListingImage());
            t.put("listingPrice", latest.getListingPrice());
            t.put("listingStatus", listingStatus);
            t.put("sellerId", latest.getSellerId());
            t.put("sellerName", latest.getSellerName());
            t.put("buyerId", latest.getBuyerId());
            t.put("buyerName", latest.getBuyerName());
            t.put("myRole", uid.equals(latest.getSellerId()) ? "seller" : "buyer");
            t.put("lastMessage", latest.getText());
            t.put("lastMessageType", latest.getMessageType());
            t.put("lastOfferAmount", latest.getOfferAmount());
            t.put("lastMessageAt", latest.getCreatedAt());
            t.put("unreadCount", unread);
            t.put("pendingOffers", pendingOffers);
            threads.add(t);
        }
        return threads;
    }

    @GetMapping("/threads/{threadId}/messages")
    @Transactional
    public List<ClassifiedMessageEntity> getThreadMessages(@PathVariable String threadId) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        List<ClassifiedMessageEntity> msgs = messageRepo.findByThreadIdOrderByCreatedAtAsc(threadId);
        if (!msgs.isEmpty()) {
            ClassifiedMessageEntity first = msgs.get(0);
            if (!principal.uid().equals(first.getSellerId()) && !principal.uid().equals(first.getBuyerId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not a participant in this chat.");
            }
            boolean changed = false;
            for (ClassifiedMessageEntity m : msgs) {
                if (!m.isRead() && !principal.uid().equals(m.getSenderId())) {
                    m.setRead(true);
                    changed = true;
                }
            }
            if (changed) messageRepo.saveAll(msgs);
        }
        return msgs;
    }

    @PostMapping("/listings/{listingId}/messages")
    @Transactional
    public ClassifiedMessageEntity sendMessage(@PathVariable String listingId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        ClassifiedListingEntity listing = listingRepo.findById(listingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found."));

        boolean isSeller = principal.uid().equals(listing.getSellerId());
        String buyerId = isSeller ? str(body.get("buyerId")) : principal.uid();
        if (buyerId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target buyer is required for seller reply.");
        }
        String buyerName = isSeller
                ? str(body.get("buyerName"), "Buyer")
                : str(body.get("senderName"), principal.displayName() != null ? principal.displayName() : "Buyer");

        String msgType = str(body.get("messageType"), "text").toLowerCase();
        String text = str(body.get("text"));
        Double offerAmount = num(body.get("offerAmount"));

        if ("offer".equals(msgType)) {
            if (offerAmount == null || offerAmount < 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valid offer amount required.");
            }
            if (text.isBlank()) {
                text = "Offered ₹" + Math.round(offerAmount) + " for this item.";
            }
        } else if (text.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message text cannot be empty.");
        }

        ClassifiedMessageEntity msg = new ClassifiedMessageEntity();
        msg.setMessageId("cmsg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        msg.setThreadId(listingId + "__" + buyerId);
        msg.setListingId(listingId);
        msg.setListingTitle(listing.getTitle());
        msg.setListingImage(listing.getImageUrl());
        msg.setListingPrice(listing.getPrice());
        msg.setSellerId(listing.getSellerId());
        msg.setSellerName(listing.getSellerName());
        msg.setBuyerId(buyerId);
        msg.setBuyerName(clip(buyerName, 100));
        msg.setSenderId(principal.uid());
        msg.setSenderName(clip(isSeller ? listing.getSellerName() : buyerName, 100));
        msg.setSenderRole(isSeller ? "seller" : "buyer");
        msg.setMessageType(msgType);
        msg.setText(clip(text, 2000));
        if ("offer".equals(msgType)) {
            msg.setOfferAmount(offerAmount);
            msg.setOfferStatus("pending");
        }
        messageRepo.save(msg);

        sse.publishEvent("classifieds", isSeller ? buyerId : listing.getSellerId(), listingId, "message");
        return msg;
    }

    @PatchMapping("/messages/{messageId}/offer")
    @Transactional
    public Map<String, Object> respondOffer(@PathVariable String messageId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        ClassifiedMessageEntity offerMsg = messageRepo.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Offer not found."));
        if (!principal.uid().equals(offerMsg.getSellerId()) && !principal.uid().equals(offerMsg.getBuyerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed to respond to this offer.");
        }
        String action = str(body.get("action"), "").toLowerCase();
        boolean reserveListing = Boolean.TRUE.equals(body.get("reserveListing"));
        Double counterAmount = num(body.get("counterAmount"));

        ClassifiedMessageEntity reply = new ClassifiedMessageEntity();
        reply.setMessageId("cmsg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        reply.setThreadId(offerMsg.getThreadId());
        reply.setListingId(offerMsg.getListingId());
        reply.setListingTitle(offerMsg.getListingTitle());
        reply.setListingImage(offerMsg.getListingImage());
        reply.setListingPrice(offerMsg.getListingPrice());
        reply.setSellerId(offerMsg.getSellerId());
        reply.setSellerName(offerMsg.getSellerName());
        reply.setBuyerId(offerMsg.getBuyerId());
        reply.setBuyerName(offerMsg.getBuyerName());
        boolean isSeller = principal.uid().equals(offerMsg.getSellerId());
        reply.setSenderId(principal.uid());
        reply.setSenderName(isSeller ? offerMsg.getSellerName() : offerMsg.getBuyerName());
        reply.setSenderRole(isSeller ? "seller" : "buyer");

        if ("accept".equals(action)) {
            offerMsg.setOfferStatus("accepted");
            reply.setMessageType("offer_accepted");
            reply.setOfferAmount(offerMsg.getOfferAmount());
            reply.setOfferStatus("accepted");
            reply.setText("Offer of ₹" + Math.round(offerMsg.getOfferAmount() == null ? 0 : offerMsg.getOfferAmount()) + " accepted! Let's coordinate pickup.");
            if (reserveListing && isSeller) {
                listingRepo.findById(offerMsg.getListingId()).ifPresent(l -> {
                    if ("active".equalsIgnoreCase(l.getStatus())) {
                        l.setStatus("reserved");
                        l.setBuyerId(offerMsg.getBuyerId());
                        l.setBuyerName(offerMsg.getBuyerName());
                        listingRepo.save(l);
                    }
                });
            }
        } else if ("decline".equals(action)) {
            offerMsg.setOfferStatus("declined");
            reply.setMessageType("offer_declined");
            reply.setOfferAmount(offerMsg.getOfferAmount());
            reply.setOfferStatus("declined");
            reply.setText("Offer of ₹" + Math.round(offerMsg.getOfferAmount() == null ? 0 : offerMsg.getOfferAmount()) + " was declined.");
        } else if ("counter".equals(action) && counterAmount != null && counterAmount >= 0) {
            offerMsg.setOfferStatus("countered");
            reply.setMessageType("offer");
            reply.setOfferAmount(counterAmount);
            reply.setOfferStatus("pending");
            reply.setText("Counter offer: ₹" + Math.round(counterAmount) + ".");
        } else {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Action must be accept, decline, or counter.");
        }

        messageRepo.save(offerMsg);
        messageRepo.save(reply);
        sse.publishEvent("classifieds", "all", offerMsg.getListingId(), "offer");
        return Map.of("updatedOffer", offerMsg, "reply", reply);
    }

    @PostMapping("/listings/{listingId}/report")
    public Map<String, Object> reportListing(@PathVariable String listingId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        if (!listingRepo.existsById(listingId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Listing not found.");
        }
        String reason = str(body.get("reason"), "Other");
        ClassifiedReportEntity report = new ClassifiedReportEntity();
        report.setReportId("crep-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        report.setListingId(listingId);
        report.setReporterId(principal.uid());
        report.setReason(clip(reason, 64));
        report.setDetails(clip(str(body.get("details")), 1000));
        reportRepo.save(report);
        return Map.of("ok", true, "reportId", report.getReportId());
    }

    private void applyEditableFields(ClassifiedListingEntity entity, Map<String, Object> body) {
        if (body.containsKey("title")) entity.setTitle(clip(str(body.get("title")), 140));
        if (body.containsKey("category")) entity.setCategory(clip(str(body.get("category")), 64));
        if (body.containsKey("subCategory")) entity.setSubCategory(clip(str(body.get("subCategory")), 64));
        if (body.containsKey("brand")) entity.setBrand(clip(str(body.get("brand")), 80));
        if (body.containsKey("conditionGrade")) entity.setConditionGrade(clip(str(body.get("conditionGrade"), "Gently Used"), 32));
        if (body.containsKey("purchaseYear")) {
            Double yr = num(body.get("purchaseYear"));
            entity.setPurchaseYear(yr == null ? null : yr.intValue());
        }
        if (body.containsKey("itemAge")) entity.setItemAge(clip(str(body.get("itemAge")), 48));
        if (body.containsKey("hasBill")) entity.setHasBill(Boolean.TRUE.equals(body.get("hasBill")));
        if (body.containsKey("hasBox")) entity.setHasBox(Boolean.TRUE.equals(body.get("hasBox")));
        if (body.containsKey("hasWarranty")) entity.setHasWarranty(Boolean.TRUE.equals(body.get("hasWarranty")));
        if (body.containsKey("warrantyDetails")) entity.setWarrantyDetails(clip(str(body.get("warrantyDetails")), 120));
        if (body.containsKey("description")) entity.setDescription(clip(str(body.get("description")), 3000));
        if (body.containsKey("freeGiveaway")) entity.setFreeGiveaway(Boolean.TRUE.equals(body.get("freeGiveaway")));
        if (body.containsKey("price")) {
            Double p = num(body.get("price"));
            entity.setPrice(entity.isFreeGiveaway() ? 0.0 : Math.max(0.0, p == null ? 0.0 : p));
        } else if (entity.isFreeGiveaway()) {
            entity.setPrice(0.0);
        }
        if (body.containsKey("negotiable")) entity.setNegotiable(!entity.isFreeGiveaway() && Boolean.TRUE.equals(body.get("negotiable")));
        if (body.containsKey("city")) entity.setCity(clip(str(body.get("city")), 80));
        if (body.containsKey("area")) entity.setArea(clip(str(body.get("area")), 100));
        if (body.containsKey("pincode")) entity.setPincode(clip(str(body.get("pincode")), 16));
        if (body.containsKey("sellerPhone")) entity.setSellerPhone(clip(str(body.get("sellerPhone")), 32));
        if (body.containsKey("hidePhone")) entity.setHidePhone(Boolean.TRUE.equals(body.get("hidePhone")));
        if (body.containsKey("latitude")) entity.setLatitude(num(body.get("latitude")));
        if (body.containsKey("longitude")) entity.setLongitude(num(body.get("longitude")));

        if (body.containsKey("imageUrls") && body.get("imageUrls") instanceof List<?> rawList) {
            List<String> urls = rawList.stream()
                    .map(v -> v == null ? "" : v.toString().trim())
                    .filter(s -> !s.isEmpty())
                    .limit(6)
                    .toList();
            try {
                entity.setImageUrlsJson(objectMapper.writeValueAsString(urls));
            } catch (Exception ignored) {
                entity.setImageUrlsJson("[]");
            }
            if (!urls.isEmpty()) {
                entity.setImageUrl(clip(urls.get(0), 500));
            }
        } else if (body.containsKey("imageUrl")) {
            String url = clip(str(body.get("imageUrl")), 500);
            entity.setImageUrl(url);
            if (!url.isEmpty()) {
                try {
                    entity.setImageUrlsJson(objectMapper.writeValueAsString(List.of(url)));
                } catch (Exception ignored) {
                    entity.setImageUrlsJson("[]");
                }
            }
        }
    }

    private Map<String, Object> toDto(ClassifiedListingEntity l, boolean isFavorited, String callerUid) {
        List<String> urls = new ArrayList<>();
        try {
            if (l.getImageUrlsJson() != null && !l.getImageUrlsJson().isBlank()) {
                urls = objectMapper.readValue(l.getImageUrlsJson(), new TypeReference<List<String>>() {});
            }
        } catch (Exception ignored) {
            // fallback below
        }
        if (urls.isEmpty() && l.getImageUrl() != null && !l.getImageUrl().isBlank()) {
            urls = List.of(l.getImageUrl());
        }
        boolean isOwner = callerUid != null && callerUid.equals(l.getSellerId());
        String visiblePhone = (isOwner || !l.isHidePhone()) ? (l.getSellerPhone() == null ? "" : l.getSellerPhone()) : "";

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("listingId", l.getListingId());
        m.put("sellerId", l.getSellerId());
        m.put("sellerName", l.getSellerName());
        m.put("sellerPhone", visiblePhone);
        m.put("hidePhone", l.isHidePhone());
        m.put("title", l.getTitle());
        m.put("category", l.getCategory());
        m.put("subCategory", l.getSubCategory());
        m.put("brand", l.getBrand());
        m.put("conditionGrade", l.getConditionGrade());
        m.put("purchaseYear", l.getPurchaseYear());
        m.put("itemAge", l.getItemAge());
        m.put("hasBill", l.isHasBill());
        m.put("hasBox", l.isHasBox());
        m.put("hasWarranty", l.isHasWarranty());
        m.put("warrantyDetails", l.getWarrantyDetails());
        m.put("description", l.getDescription());
        m.put("price", l.getPrice());
        m.put("negotiable", l.isNegotiable());
        m.put("freeGiveaway", l.isFreeGiveaway());
        m.put("city", l.getCity());
        m.put("area", l.getArea());
        m.put("pincode", l.getPincode());
        m.put("latitude", l.getLatitude());
        m.put("longitude", l.getLongitude());
        m.put("imageUrl", l.getImageUrl());
        m.put("imageUrls", urls);
        m.put("status", l.getStatus());
        m.put("buyerId", l.getBuyerId());
        m.put("buyerName", l.getBuyerName());
        m.put("soldPrice", l.getSoldPrice());
        m.put("soldAt", l.getSoldAt());
        m.put("viewsCount", l.getViewsCount());
        m.put("favoritesCount", l.getFavoritesCount());
        m.put("isFeatured", l.isFeatured());
        m.put("isFavorited", isFavorited);
        m.put("bumpedAt", l.getBumpedAt());
        m.put("createdAt", l.getCreatedAt());
        m.put("updatedAt", l.getUpdatedAt());
        return m;
    }

    private static boolean isHiddenStatus(String status) {
        if (status == null) return false;
        String s = status.trim().toLowerCase();
        return "removed".equals(s) || "inactive".equals(s);
    }

    private static String str(Object v) { return v == null ? "" : v.toString().trim(); }
    private static String str(Object v, String fallback) { String s = str(v); return s.isEmpty() ? fallback : s; }
    private static String clip(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
    private static Double num(Object v) {
        if (v == null) return null;
        if (v instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(v.toString().trim()); } catch (Exception e) { return null; }
    }
}
