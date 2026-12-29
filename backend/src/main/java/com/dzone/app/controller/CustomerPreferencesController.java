package com.dzone.app.controller;

import com.dzone.app.model.SavedAddressEntity;
import com.dzone.app.model.SavedCardEntity;
import com.dzone.app.repository.SavedAddressRepository;
import com.dzone.app.repository.SavedCardRepository;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CustomerRecommendationService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/store")
public class CustomerPreferencesController {

    private final AuthHelper authHelper;
    private final SavedAddressRepository addressRepo;
    private final SavedCardRepository cardRepo;
    private final CustomerRecommendationService recommendationService;

    public CustomerPreferencesController(
            AuthHelper authHelper,
            SavedAddressRepository addressRepo,
            SavedCardRepository cardRepo,
            CustomerRecommendationService recommendationService
    ) {
        this.authHelper = authHelper;
        this.addressRepo = addressRepo;
        this.cardRepo = cardRepo;
        this.recommendationService = recommendationService;
    }

    // ==================== MY ADDRESSES ====================

    @GetMapping("/addresses")
    public List<SavedAddressEntity> listMyAddresses() {
        String uid = authHelper.requirePrincipal().uid();
        return addressRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
    }

    @PostMapping("/addresses")
    public SavedAddressEntity createOrUpsertAddress(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return upsertAddress(p.uid(), body);
    }

    @PutMapping("/addresses/{addressId}")
    public SavedAddressEntity updateAddress(@PathVariable String addressId, @RequestBody Map<String, Object> body) {
        String uid = authHelper.requirePrincipal().uid();
        SavedAddressEntity addr = addressRepo.findByAddressIdAndUserId(addressId, uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Address not found."));

        if (body.containsKey("label")) addr.setLabel(clamp(str(body.get("label")), 40, "Home"));
        if (body.containsKey("recipientName")) addr.setRecipientName(clamp(str(body.get("recipientName")), 120, ""));
        if (body.containsKey("phone")) addr.setPhone(clamp(str(body.get("phone")), 40, ""));
        if (body.containsKey("addressLine")) {
            String line = str(body.get("addressLine")).trim();
            if (line.length() < 3) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid street address.");
            addr.setAddressLine(clamp(line, 400, ""));
        }
        if (body.containsKey("city")) {
            String city = str(body.get("city")).trim();
            if (city.length() < 2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid city.");
            addr.setCity(clamp(city, 100, ""));
        }
        if (body.containsKey("postalCode")) addr.setPostalCode(clamp(str(body.get("postalCode")), 20, ""));
        if (Boolean.TRUE.equals(body.get("isDefault"))) {
            clearDefaultAddresses(uid);
            addr.setDefault(true);
        } else if (body.containsKey("isDefault") && Boolean.FALSE.equals(body.get("isDefault"))) {
            addr.setDefault(false);
        }
        addr.setUpdatedAt(Instant.now());
        addr.setLastUsedAt(Instant.now());
        return addressRepo.save(addr);
    }

    @DeleteMapping("/addresses/{addressId}")
    public Map<String, Object> deleteAddress(@PathVariable String addressId) {
        String uid = authHelper.requirePrincipal().uid();
        SavedAddressEntity addr = addressRepo.findByAddressIdAndUserId(addressId, uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Address not found."));
        boolean wasDefault = addr.isDefault();
        addressRepo.delete(addr);
        if (wasDefault) {
            List<SavedAddressEntity> remaining = addressRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
            if (!remaining.isEmpty()) {
                SavedAddressEntity next = remaining.get(0);
                next.setDefault(true);
                addressRepo.save(next);
            }
        }
        return Map.of("ok", true);
    }

    // ==================== MY BANK CARDS (MASKED ONLY) ====================

    @GetMapping("/cards")
    public List<SavedCardEntity> listMyCards() {
        String uid = authHelper.requirePrincipal().uid();
        return cardRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
    }

    @PostMapping("/cards")
    public SavedCardEntity createOrUpsertCard(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return upsertCard(p.uid(), body);
    }

    @PutMapping("/cards/{cardId}")
    public SavedCardEntity updateCard(@PathVariable String cardId, @RequestBody Map<String, Object> body) {
        String uid = authHelper.requirePrincipal().uid();
        SavedCardEntity card = cardRepo.findByCardIdAndUserId(cardId, uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Saved card not found."));
        if (body.containsKey("label")) card.setLabel(clamp(str(body.get("label")), 60, ""));
        if (body.containsKey("cardholderName")) card.setCardholderName(clamp(str(body.get("cardholderName")), 120, ""));
        if (body.containsKey("expiryMonth")) {
            int m = intVal(body.get("expiryMonth"), card.getExpiryMonth());
            if (m < 1 || m > 12) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expiry month must be 1–12.");
            card.setExpiryMonth(m);
        }
        if (body.containsKey("expiryYear")) {
            int y = normalizeExpiryYear(intVal(body.get("expiryYear"), card.getExpiryYear()));
            card.setExpiryYear(y);
        }
        if (Boolean.TRUE.equals(body.get("isDefault"))) {
            clearDefaultCards(uid);
            card.setDefault(true);
        } else if (body.containsKey("isDefault") && Boolean.FALSE.equals(body.get("isDefault"))) {
            card.setDefault(false);
        }
        card.setUpdatedAt(Instant.now());
        card.setLastUsedAt(Instant.now());
        return cardRepo.save(card);
    }

    @DeleteMapping("/cards/{cardId}")
    public Map<String, Object> deleteCard(@PathVariable String cardId) {
        String uid = authHelper.requirePrincipal().uid();
        SavedCardEntity card = cardRepo.findByCardIdAndUserId(cardId, uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Saved card not found."));
        boolean wasDefault = card.isDefault();
        cardRepo.delete(card);
        if (wasDefault) {
            List<SavedCardEntity> remaining = cardRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
            if (!remaining.isEmpty()) {
                SavedCardEntity next = remaining.get(0);
                next.setDefault(true);
                cardRepo.save(next);
            }
        }
        return Map.of("ok", true);
    }

    // ==================== PRODUCT VIEWS & RECOMMENDATIONS ====================

    @PostMapping("/product-views")
    public Map<String, Object> recordProductView(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        String productId = str(body.get("productId")).trim();
        if (productId.isBlank()) {
            return Map.of("ok", false);
        }
        var saved = recommendationService.recordProductView(p.uid(), productId);
        return Map.of("ok", saved != null);
    }

    @GetMapping("/recommendations")
    public Map<String, Object> getRecommendations(
            @RequestParam(required = false, defaultValue = "") String productId,
            @RequestParam(required = false, defaultValue = "8") int limit
    ) {
        String uid = "";
        try {
            uid = authHelper.requirePrincipal().uid();
        } catch (Exception ignored) {
            // Guests still get similar-product / popular recommendations
        }
        return recommendationService.recommend(uid, productId, limit);
    }

    // ==================== REUSABLE HELPERS ====================

    public SavedAddressEntity upsertAddress(String uid, Map<String, Object> body) {
        String line = str(body.get("addressLine")).trim();
        String city = str(body.get("city")).trim();
        String pin = str(body.get("postalCode")).trim();
        String name = str(body.get("recipientName")).trim();
        String phone = str(body.get("phone")).trim();
        String label = clamp(str(body.get("label")), 40, "Home");
        boolean makeDefault = Boolean.TRUE.equals(body.get("isDefault"));

        if (line.length() < 3 || city.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid street address and city.");
        }

        List<SavedAddressEntity> existingList = addressRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
        String normKey = (line + "|" + city + "|" + pin).toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        SavedAddressEntity target = existingList.stream()
                .filter(a -> (a.getAddressLine() + "|" + a.getCity() + "|" + a.getPostalCode())
                        .toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").equals(normKey))
                .findFirst()
                .orElse(null);

        if (target == null) {
            target = new SavedAddressEntity();
            target.setAddressId("addr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            target.setUserId(uid);
            target.setDefault(existingList.isEmpty() || makeDefault);
        }
        if (makeDefault) {
            clearDefaultAddresses(uid);
            target.setDefault(true);
        }
        target.setLabel(label);
        if (!name.isBlank()) target.setRecipientName(clamp(name, 120, ""));
        if (!phone.isBlank()) target.setPhone(clamp(phone, 40, ""));
        target.setAddressLine(clamp(line, 400, ""));
        target.setCity(clamp(city, 100, ""));
        target.setPostalCode(clamp(pin, 20, ""));
        target.setLastUsedAt(Instant.now());
        target.setUpdatedAt(Instant.now());
        return addressRepo.save(target);
    }

    public SavedCardEntity upsertCard(String uid, Map<String, Object> body) {
        String rawCard = str(body.get("cardNumber")).replaceAll("\\D", "");
        String providedLast4 = str(body.get("last4")).replaceAll("\\D", "");
        String last4 = rawCard.length() >= 4
                ? rawCard.substring(rawCard.length() - 4)
                : (providedLast4.length() >= 4 ? providedLast4.substring(providedLast4.length() - 4) : "");
        if (last4.length() != 4) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid card number or last 4 digits.");
        }

        String brand = str(body.get("brand")).trim();
        if (brand.isBlank()) {
            brand = detectBrand(rawCard.isEmpty() ? last4 : rawCard);
        }
        final String finalBrand = clamp(brand, 32, "Card");
        int expMonth = intVal(body.get("expiryMonth"), 12);
        if (expMonth < 1 || expMonth > 12) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Expiry month must be 1–12.");
        }
        int expYear = normalizeExpiryYear(intVal(body.get("expiryYear"), 2029));
        String holder = clamp(str(body.get("cardholderName")), 120, "");
        String label = clamp(str(body.get("label")), 60, finalBrand + " ••" + last4);
        boolean makeDefault = Boolean.TRUE.equals(body.get("isDefault"));

        List<SavedCardEntity> existingList = cardRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
        SavedCardEntity target = existingList.stream()
                .filter(c -> last4.equals(c.getLast4()) && c.getBrand().equalsIgnoreCase(finalBrand))
                .findFirst()
                .orElse(null);

        if (target == null) {
            target = new SavedCardEntity();
            target.setCardId("card_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            target.setUserId(uid);
            target.setDefault(existingList.isEmpty() || makeDefault);
        }
        if (makeDefault) {
            clearDefaultCards(uid);
            target.setDefault(true);
        }
        target.setLabel(label);
        if (!holder.isBlank()) target.setCardholderName(holder);
        target.setBrand(finalBrand);
        target.setLast4(last4);
        target.setExpiryMonth(expMonth);
        target.setExpiryYear(expYear);
        target.setLastUsedAt(Instant.now());
        target.setUpdatedAt(Instant.now());
        return cardRepo.save(target);
    }

    private void clearDefaultAddresses(String uid) {
        for (SavedAddressEntity a : addressRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid)) {
            if (a.isDefault()) {
                a.setDefault(false);
                addressRepo.save(a);
            }
        }
    }

    private void clearDefaultCards(String uid) {
        for (SavedCardEntity c : cardRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid)) {
            if (c.isDefault()) {
                c.setDefault(false);
                cardRepo.save(c);
            }
        }
    }

    private static String detectBrand(String digits) {
        if (digits.startsWith("4")) return "Visa";
        if (digits.matches("^(5[1-5]|2[2-7]).*")) return "Mastercard";
        if (digits.matches("^(34|37).*")) return "Amex";
        if (digits.matches("^(60|65|81|82|508).*")) return "RuPay";
        return "Card";
    }

    private static int normalizeExpiryYear(int y) {
        if (y >= 0 && y < 100) return 2000 + y;
        return Math.max(2024, Math.min(2099, y));
    }

    private static String str(Object v) {
        return v == null ? "" : String.valueOf(v);
    }

    private static String clamp(String v, int max, String fallback) {
        String s = v == null ? "" : v.trim();
        if (s.isEmpty()) return fallback;
        return s.length() > max ? s.substring(0, max) : s;
    }

    private static int intVal(Object v, int fallback) {
        if (v instanceof Number n) return n.intValue();
        try {
            return v == null ? fallback : Integer.parseInt(String.valueOf(v).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
