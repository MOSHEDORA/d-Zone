package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;

@Service
public class StoreService {

    private final AppUserRepository userRepo;
    private final CartItemRepository cartRepo;
    private final WishlistItemRepository wishlistRepo;
    private final ShoppingListRepository shoppingListRepo;
    private final SellerStoreRepository sellerRepo;
    private final SellerPayoutAccountRepository payoutAccountRepo;
    private final ProductRepository productRepo;
    private final ProductImageRepository imageRepo;
    private final OrderRepository orderRepo;
    private final PayoutRepository payoutRepo;
    private final EmployeeRepository employeeRepo;
    private final FinanceEntryRepository financeRepo;
    private final DeliveryDispatchRepository dispatchRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final GeoDispatchService geoDispatchService;
    private final RealtimeEventService sse;
    private final AppProperties properties;
    private final VerticalRegistryService verticalRegistryService;
    private final VerticalAppSupportService verticalAppSupportService;
    private final ServiceRegionService serviceRegionService;
    private final FeatureAvailabilityService featureAvailabilityService;
    private final CommissionService commissionService;
    private final AuthHelper authHelper;
    private final SavedAddressRepository savedAddressRepo;
    private final SavedCardRepository savedCardRepo;

    public StoreService(
            AppUserRepository userRepo,
            CartItemRepository cartRepo,
            WishlistItemRepository wishlistRepo,
            ShoppingListRepository shoppingListRepo,
            SellerStoreRepository sellerRepo,
            SellerPayoutAccountRepository payoutAccountRepo,
            ProductRepository productRepo,
            ProductImageRepository imageRepo,
            OrderRepository orderRepo,
            PayoutRepository payoutRepo,
            EmployeeRepository employeeRepo,
            FinanceEntryRepository financeRepo,
            DeliveryDispatchRepository dispatchRepo,
            VendorLocationRepository vendorLocationRepo,
            GeoDispatchService geoDispatchService,
            RealtimeEventService sse,
            AppProperties properties,
            VerticalRegistryService verticalRegistryService,
            VerticalAppSupportService verticalAppSupportService,
            ServiceRegionService serviceRegionService,
            FeatureAvailabilityService featureAvailabilityService,
            CommissionService commissionService,
            AuthHelper authHelper,
            SavedAddressRepository savedAddressRepo,
            SavedCardRepository savedCardRepo
    ) {
        this.userRepo = userRepo;
        this.cartRepo = cartRepo;
        this.wishlistRepo = wishlistRepo;
        this.shoppingListRepo = shoppingListRepo;
        this.sellerRepo = sellerRepo;
        this.payoutAccountRepo = payoutAccountRepo;
        this.productRepo = productRepo;
        this.imageRepo = imageRepo;
        this.orderRepo = orderRepo;
        this.payoutRepo = payoutRepo;
        this.employeeRepo = employeeRepo;
        this.financeRepo = financeRepo;
        this.dispatchRepo = dispatchRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.geoDispatchService = geoDispatchService;
        this.sse = sse;
        this.properties = properties;
        this.verticalRegistryService = verticalRegistryService;
        this.verticalAppSupportService = verticalAppSupportService;
        this.serviceRegionService = serviceRegionService;
        this.featureAvailabilityService = featureAvailabilityService;
        this.commissionService = commissionService;
        this.authHelper = authHelper;
        this.savedAddressRepo = savedAddressRepo;
        this.savedCardRepo = savedCardRepo;
    }

    public AppUserEntity getProfile(String uid) {
        return userRepo.findById(uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User profile not found."));
    }

    public AppUserEntity ensureAndSaveProfile(AuthUserPrincipal principal, Map<String, Object> body) {
        AppUserEntity user = userRepo.findById(principal.uid()).orElseGet(() -> {
            AppUserEntity u = new AppUserEntity();
            u.setUid(principal.uid());
            u.setEmail(principal.email());
            u.setDisplayName(principal.displayName().isBlank() ? "D-Zone Member" : principal.displayName());
            u.setEmailVerified(principal.emailVerified());
            return u;
        });
        if (body.containsKey("displayName") && body.get("displayName") != null) {
            String dn = String.valueOf(body.get("displayName")).trim();
            if (!dn.isEmpty()) user.setDisplayName(clamp(dn, 80));
        }
        if (body.containsKey("email") && body.get("email") != null) {
            String em = String.valueOf(body.get("email")).trim().toLowerCase();
            if (em.contains("@")) user.setEmail(clamp(em, 160));
        }
        if (body.containsKey("phone")) user.setPhone(clamp(str(body.get("phone")), 24));
        if (body.containsKey("addressLine")) user.setAddressLine(clamp(str(body.get("addressLine")), 200));
        if (body.containsKey("city")) user.setCity(clamp(str(body.get("city")), 80));
        if (body.containsKey("postalCode")) user.setPostalCode(clamp(str(body.get("postalCode")), 16));
        if (body.containsKey("accountMode")) {
            user.setAccountMode(AuthService.normalizeAccountMode(str(body.get("accountMode"))));
        }
        AppUserEntity saved = userRepo.save(user);
        sse.publish("profile", saved.getUid());
        return saved;
    }

    public SellerStoreEntity saveSellerStore(AuthUserPrincipal principal, Map<String, Object> body) {
        String storeName = clamp(str(body.get("storeName")), 80);
        String city = clamp(str(body.get("city")), 80);
        if (storeName.length() < 2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Store name must be at least 2 characters.");
        if (city.length() < 2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Store city must be at least 2 characters.");

        SellerStoreEntity store = sellerRepo.findById(principal.uid()).orElseGet(() -> {
            SellerStoreEntity s = new SellerStoreEntity();
            s.setSellerId(principal.uid());
            return s;
        });
        store.setStoreName(storeName);
        store.setTagline(clamp(str(body.get("tagline")), 160));
        store.setCategoryFocus(clamp(strOr(body.get("categoryFocus"), "Multi-Category Superstore"), 64));
        if (body.containsKey("addressLine")) {
            store.setAddressLine(clamp(str(body.get("addressLine")), 200));
        }
        store.setCity(city);
        if (body.containsKey("postalCode")) {
            store.setPostalCode(clamp(str(body.get("postalCode")).replaceAll("\\s+", ""), 16));
        }
        store.setGstVerified(Boolean.TRUE.equals(body.get("gstVerified")));
        if (body.get("registeredCategories") instanceof List<?> rawCats) {
            List<String> cats = rawCats.stream().map(String::valueOf).map(String::trim).filter(s -> !s.isEmpty()).distinct().limit(12).toList();
            if (!cats.isEmpty()) store.setRegisteredCategories(new ArrayList<>(cats));
        }
        if (store.getRegisteredCategories().isEmpty()) {
            store.setRegisteredCategories(new ArrayList<>(List.of("Apparel & Fashion")));
        }
        SellerStoreEntity saved = sellerRepo.save(store);
        vendorLocationRepo.findByVendorIdAndVendorType(saved.getSellerId(), "seller").ifPresent(loc -> {
            boolean changed = false;
            if (!saved.getCity().isBlank() && !saved.getCity().equals(loc.getCity())) {
                loc.setCity(saved.getCity());
                changed = true;
            }
            if (!saved.getPostalCode().isBlank() && !saved.getPostalCode().equals(loc.getPostalCode())) {
                loc.setPostalCode(saved.getPostalCode());
                changed = true;
            }
            if (changed) {
                vendorLocationRepo.save(loc);
            }
        });
        serviceRegionService.syncUnconfiguredDefaultWithSellerCity(saved.getSellerId(), saved.getCity());
        sse.publish("seller", principal.uid());
        sse.publishEvent("products", null, "", "reindex");
        return saved;
    }

    public SellerStoreEntity registerSellerCategories(AuthUserPrincipal principal, List<String> categories) {
        SellerStoreEntity store = sellerRepo.findById(principal.uid())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Create your seller store first."));
        List<String> clean = categories.stream().map(String::trim).filter(s -> !s.isEmpty()).distinct().limit(12).toList();
        if (clean.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one category.");
        store.setRegisteredCategories(new ArrayList<>(clean));
        SellerStoreEntity saved = sellerRepo.save(store);
        serviceRegionService.syncUnconfiguredDefaultWithSellerCity(saved.getSellerId(), saved.getCity());
        sse.publish("seller", principal.uid());
        return saved;
    }

    public SellerPayoutAccountEntity savePayoutAccount(AuthUserPrincipal principal, Map<String, Object> body) {
        if (sellerRepo.findById(principal.uid()).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Register a seller store first.");
        }
        SellerPayoutAccountEntity acc = payoutAccountRepo.findById(principal.uid()).orElseGet(() -> {
            SellerPayoutAccountEntity a = new SellerPayoutAccountEntity();
            a.setSellerId(principal.uid());
            return a;
        });
        String beneficiary = clamp(str(body.get("beneficiaryName")), 80);
        String bankName = clamp(str(body.get("bankName")), 80);
        String last4 = clamp(str(body.get("accountLast4")).replaceAll("\\D", ""), 4);
        String ifsc = clamp(str(body.get("ifscCode")).toUpperCase(), 16);
        if (beneficiary.length() < 2 || bankName.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Beneficiary and bank name are required.");
        }
        if (last4.length() != 4) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Account last 4 digits must be 4 numbers.");
        }
        acc.setBeneficiaryName(beneficiary);
        acc.setBankName(bankName);
        acc.setAccountLast4(last4);
        acc.setIfscCode(ifsc.isEmpty() ? "SBIN0000" : ifsc);
        acc.setUpiId(clamp(str(body.get("upiId")), 80));
        acc.setGstNumber(clamp(str(body.get("gstNumber")).toUpperCase(), 20));
        acc.setSettlementCycle(clamp(strOr(body.get("settlementCycle"), "T+2 Days"), 24));
        SellerPayoutAccountEntity saved = payoutAccountRepo.save(acc);
        sse.publish("seller", principal.uid());
        return saved;
    }

    public ProductEntity createOrUpdateProduct(AuthUserPrincipal principal, String productIdOpt, Map<String, Object> body) {
        return createOrUpdateProduct(principal, productIdOpt, body, false);
    }

    public ProductEntity createOrUpdateProduct(AuthUserPrincipal principal, String productIdOpt, Map<String, Object> body, boolean isAdmin) {
        boolean isUpdate = productIdOpt != null && !productIdOpt.isBlank();
        if (!isAdmin) {
            authHelper.requireVerifiedSeller(principal.uid());
        }
        SellerStoreEntity store = sellerRepo.findById(principal.uid()).orElse(null);
        if (!isAdmin && store == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only registered sellers can list products.");
        }
        ProductEntity p;
        if (isUpdate) {
            p = productRepo.findById(productIdOpt)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
            if (!isAdmin && !p.getSellerId().equals(principal.uid())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only update your own products.");
            }
            if (store == null && !p.getSellerId().isBlank()) {
                store = sellerRepo.findById(p.getSellerId()).orElse(null);
            }
        } else {
            if (store == null) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only registered sellers can list products.");
            }
            p = new ProductEntity();
            p.setProductId(strOr(body.get("productId"), genId("prod")));
            p.setSellerId(principal.uid());
            p.setStoreName(store.getStoreName());
        }

        if (body.containsKey("title")) p.setTitle(clamp(str(body.get("title")), 120));
        if (body.containsKey("brand")) p.setBrand(clamp(str(body.get("brand")), 60));
        if (body.containsKey("category")) p.setCategory(clamp(str(body.get("category")), 64));
        if (body.containsKey("subCategory")) p.setSubCategory(clamp(str(body.get("subCategory")), 60));
        if (body.containsKey("description")) p.setDescription(clamp(str(body.get("description")), 1000));
        if (body.containsKey("price")) p.setPrice(Math.max(1, num(body.get("price"), 1)));
        if (body.containsKey("mrp")) p.setMrp(Math.max(p.getPrice(), num(body.get("mrp"), p.getPrice())));
        if (body.containsKey("color")) p.setColor(clamp(strOr(body.get("color"), "Standard"), 40));
        if (body.containsKey("fabric")) p.setFabric(clamp(strOr(body.get("fabric"), "Standard"), 60));
        if (body.containsKey("status")) {
            String st = str(body.get("status")).toLowerCase();
            if ("inactive".equals(st)) {
                p.setStatus("inactive");
            } else if ("paused".equals(st)) {
                p.setStatus("paused");
            } else {
                p.setStatus("active");
            }
        }

        String fallbackStoreName = store != null ? store.getStoreName() : (p.getStoreName() != null && !p.getStoreName().isBlank() ? p.getStoreName() : "D-Zone Store");
        if (p.getTitle() == null || p.getTitle().isBlank()) p.setTitle("Seller Product");
        if (p.getBrand() == null || p.getBrand().isBlank()) p.setBrand(clamp(fallbackStoreName, 60));
        if (p.getCategory() == null || p.getCategory().isBlank()) p.setCategory("Apparel & Fashion");
        if (!isAdmin) {
            featureAvailabilityService.assertActive(featureAvailabilityService.featureKeyForProductCategory(p.getCategory()));
        }
        if (p.getSubCategory() == null || p.getSubCategory().isBlank()) p.setSubCategory("General");
        if (p.getDescription() == null) p.setDescription("");
        if (p.getColor() == null || p.getColor().isBlank()) p.setColor("Standard");
        if (p.getFabric() == null || p.getFabric().isBlank()) p.setFabric("Standard");
        if (p.getStatus() == null || p.getStatus().isBlank()) p.setStatus("active");
        if (p.getPrice() <= 0) p.setPrice(Math.max(1, num(body.get("price"), 1)));
        if (p.getMrp() < p.getPrice()) p.setMrp(p.getPrice());

        if (body.get("sizeStock") instanceof Map<?, ?> rawMap) {
            Map<String, Integer> sizeStock = new LinkedHashMap<>();
            List<String> sizes = new ArrayList<>();
            int total = 0;
            for (Map.Entry<?, ?> entry : rawMap.entrySet()) {
                String sz = String.valueOf(entry.getKey());
                int q = Math.max(0, intVal(entry.getValue(), 0));
                sizeStock.put(sz, q);
                if (q > 0) sizes.add(sz);
                total += q;
            }
            p.setSizeStock(sizeStock);
            if (!sizes.isEmpty()) p.setSizes(sizes);
            p.setStock(total);
        } else if (body.containsKey("stock")) {
            p.setStock(Math.max(0, intVal(body.get("stock"), 0)));
        }

        if (body.get("sizes") instanceof List<?> rawSizes && p.getSizes().isEmpty()) {
            p.setSizes(rawSizes.stream().map(String::valueOf).toList());
        }
        if (p.getSizes().isEmpty()) {
            p.setSizes(new ArrayList<>(List.of("Standard")));
        }

        if (body.get("imageUrls") instanceof List<?> rawImgs) {
            List<String> imgs = rawImgs.stream().map(String::valueOf).map(String::trim).filter(s -> !s.isEmpty()).limit(6).toList();
            if (!imgs.isEmpty()) {
                p.setImageUrls(new ArrayList<>(imgs));
                p.setImageUrl(imgs.get(0));
            }
        }
        if (body.containsKey("imageUrl") && (p.getImageUrl() == null || p.getImageUrl().isBlank())) {
            p.setImageUrl(clamp(str(body.get("imageUrl")), 500));
        }
        if (p.getImageUrl() == null || p.getImageUrl().isBlank()) {
            p.setImageUrl("https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80");
        }
        if (p.getImageUrls().isEmpty()) {
            p.setImageUrls(new ArrayList<>(List.of(p.getImageUrl())));
        }

        if (body.get("attributes") instanceof Map<?, ?> rawAttrs) {
            Map<String, String> cleanAttrs = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : rawAttrs.entrySet()) {
                String k = clamp(str(entry.getKey()), 40);
                String v = clamp(str(entry.getValue()), 120);
                if (!k.isBlank() && !v.isBlank()) {
                    cleanAttrs.put(k, v);
                }
            }
            p.setAttributes(cleanAttrs);
        } else if (p.getAttributes() == null) {
            p.setAttributes(new LinkedHashMap<>());
        }
        Map<String, String> normalizedAttrs = new LinkedHashMap<>(p.getAttributes());
        boolean quickOnlyCat = "Groceries & Essentials".equalsIgnoreCase(p.getCategory())
                || "Food & Restaurants".equalsIgnoreCase(p.getCategory());
        String requestedDeliveryType = body.containsKey("deliveryType")
                ? str(body.get("deliveryType")).toLowerCase()
                : normalizedAttrs.getOrDefault("deliveryType", "").toLowerCase();
        normalizedAttrs.put("deliveryType", (quickOnlyCat || "quick".equals(requestedDeliveryType)) ? "quick" : "normal");
        p.setAttributes(normalizedAttrs);

        if (body.containsKey("stockPincode")) {
            String rawPin = clamp(str(body.get("stockPincode")).replaceAll("\\s+", ""), 16);
            p.setStockPincode(rawPin);
        }
        if (p.getStockPincode().isBlank()) {
            String resolvedSellerPin = resolveDefaultSellerPostalCode(p.getSellerId(), store);
            if (!resolvedSellerPin.isBlank()) {
                p.setStockPincode(resolvedSellerPin);
            }
        }

        if (p.getStock() <= 0) {
            if (p.getOutOfStockSince() == null) {
                p.setOutOfStockSince(java.time.Instant.now());
            }
        } else {
            p.setOutOfStockSince(null);
        }

        ProductEntity saved = productRepo.save(p);
        verticalRegistryService.syncProductToVerticalTable(saved);
        VerticalAppSupportService.enrichProductLocations(List.of(saved), sellerRepo, vendorLocationRepo);
        sse.publishEvent("products", null, saved.getProductId(), "upsert");
        sse.publish("admin", null);
        return saved;
    }

    private String resolveDefaultSellerPostalCode(String sellerId, SellerStoreEntity store) {
        if (sellerId != null && !sellerId.isBlank()) {
            String locPin = vendorLocationRepo.findByVendorIdAndVendorType(sellerId, "seller")
                    .map(VendorLocationEntity::getPostalCode)
                    .map(String::trim)
                    .orElse("");
            if (!locPin.isBlank()) return clamp(locPin.replaceAll("\\s+", ""), 16);
        }
        if (store != null && store.getPostalCode() != null && !store.getPostalCode().isBlank()) {
            return clamp(store.getPostalCode().replaceAll("\\s+", ""), 16);
        }
        if (sellerId != null && !sellerId.isBlank()) {
            String userPin = userRepo.findById(sellerId)
                    .map(AppUserEntity::getPostalCode)
                    .map(String::trim)
                    .orElse("");
            if (!userPin.isBlank()) return clamp(userPin.replaceAll("\\s+", ""), 16);
        }
        return "";
    }

    @Transactional
    public ProductEntity deactivateProduct(AuthUserPrincipal principal, boolean isAdmin, String productId) {
        ProductEntity p = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
        if (!isAdmin && !p.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the store seller or an admin can delete/deactivate this product.");
        }
        // Soft-delete: keep product row and order history in database marked as 'inactive'
        p.setStatus("inactive");
        ProductEntity saved = productRepo.save(p);
        verticalRegistryService.syncProductToVerticalTable(saved);
        sse.publishEvent("products", null, saved.getProductId(), "delete");
        sse.publish("admin", null);
        return saved;
    }

    public ProductImageEntity uploadProductImage(AuthUserPrincipal principal, Map<String, Object> body) {
        String dataUrl = str(body.get("dataUrl"));
        if (!dataUrl.startsWith("data:image/")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid image data URL.");
        }
        ProductImageEntity img = new ProductImageEntity();
        img.setImageId(strOr(body.get("imageId"), genId("img")));
        img.setSellerId(principal.uid());
        img.setFileName(clamp(strOr(body.get("fileName"), "product.jpg"), 120));
        img.setMimeType(clamp(strOr(body.get("mimeType"), "image/jpeg"), 40));
        img.setDataUrl(dataUrl);
        img.setSizeBytes(dataUrl.length());
        return imageRepo.save(img);
    }

    public CartItemEntity addOrIncrementCart(AuthUserPrincipal principal, Map<String, Object> body) {
        String productId = str(body.get("productId"));
        String size = strOr(body.get("size"), "Standard");
        int qty = Math.max(1, intVal(body.get("quantity"), 1));
        ProductEntity product = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
        if (!"active".equalsIgnoreCase(product.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, product.getTitle() + " is currently inactive or unavailable.");
        }
        featureAvailabilityService.assertActive(featureAvailabilityService.featureKeyForProductCategory(product.getCategory()));

        String cartItemId = productId + "__" + size.replaceAll("[^a-zA-Z0-9_\\-]", "_");
        CartItemEntity item = cartRepo.findById(principal.uid() + "__" + cartItemId).orElse(null);
        if (item != null) {
            item.setQuantity(Math.min(20, item.getQuantity() + qty));
        } else {
            item = new CartItemEntity();
            item.setCartItemId(principal.uid() + "__" + cartItemId);
            item.setUserId(principal.uid());
            item.setProductId(product.getProductId());
            item.setSellerId(product.getSellerId());
            item.setStoreName(product.getStoreName());
            item.setTitle(product.getTitle());
            item.setBrand(product.getBrand());
            item.setImageUrl(product.getImageUrl());
            item.setSize(size);
            item.setColor(product.getColor());
            item.setPrice(product.getPrice());
            item.setMrp(product.getMrp());
            item.setQuantity(Math.min(20, qty));
        }
        item.setCategory(product.getCategory());
        item.setVertical(verticalKeyForCategory(product.getCategory()));
        CartItemEntity saved = cartRepo.save(item);
        verticalAppSupportService.syncCartItemFromUnified(saved);
        sse.publish("cart", principal.uid());
        return saved;
    }

    private String verticalKeyForCategory(String category) {
        String prefix = verticalRegistryService.prefixForCategory(category);
        if ("KRN".equals(prefix)) return "kirana";
        if ("FOD".equals(prefix)) return "food";
        if ("MED".equals(prefix)) return "medicines";
        return "others";
    }

    public CartItemEntity updateCartQty(AuthUserPrincipal principal, String cartItemId, int quantity) {
        CartItemEntity item = cartRepo.findById(cartItemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cart item not found."));
        if (!item.getUserId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your cart item.");
        }
        if (quantity <= 0) {
            cartRepo.delete(item);
            verticalAppSupportService.removeCartItemFromAllDedicated(item.getCartItemId());
            sse.publish("cart", principal.uid());
            return null;
        }
        item.setQuantity(Math.min(20, quantity));
        CartItemEntity saved = cartRepo.save(item);
        verticalAppSupportService.syncCartItemFromUnified(saved);
        sse.publish("cart", principal.uid());
        return saved;
    }

    @Transactional
    public boolean toggleWishlist(AuthUserPrincipal principal, Map<String, Object> body) {
        String productId = str(body.get("productId"));
        String wishId = principal.uid() + "__" + productId;
        Optional<WishlistItemEntity> existing = wishlistRepo.findById(wishId);
        if (existing.isPresent()) {
            wishlistRepo.delete(existing.get());
            sse.publish("wishlist", principal.uid());
            return false;
        }
        ProductEntity product = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
        if (!"active".equalsIgnoreCase(product.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, product.getTitle() + " is currently inactive or unavailable.");
        }
        WishlistItemEntity item = new WishlistItemEntity();
        item.setWishlistId(wishId);
        item.setUserId(principal.uid());
        item.setProductId(productId);
        item.setTitle(product.getTitle());
        item.setBrand(product.getBrand());
        item.setCategory(product.getCategory());
        item.setPrice(product.getPrice());
        item.setMrp(product.getMrp());
        item.setImageUrl(product.getImageUrl());
        wishlistRepo.save(item);
        sse.publish("wishlist", principal.uid());
        return true;
    }

    // ==================== DZONE COUPONS, REWARDS & SHOPPING LIST ====================

    public List<Map<String, Object>> listStoreCoupons() {
        return List.of(
                Map.of(
                        "code", "DZONE50",
                        "title", "Flat ₹50 OFF",
                        "description", "Instant ₹50 savings on any bag of ₹399 or above",
                        "minOrder", 399,
                        "discountType", "flat",
                        "discountValue", 50,
                        "maxDiscount", 50,
                        "vertical", "all"
                ),
                Map.of(
                        "code", "FRESH25",
                        "title", "Fresh Basket ₹25 OFF",
                        "description", "₹25 OFF on Groceries, Food & Pharmacy orders ₹249+",
                        "minOrder", 249,
                        "discountType", "flat",
                        "discountValue", 25,
                        "maxDiscount", 25,
                        "vertical", "hyperlocal"
                ),
                Map.of(
                        "code", "SMART10",
                        "title", "10% Super Saver",
                        "description", "10% OFF up to ₹200 on orders ₹999+",
                        "minOrder", 999,
                        "discountType", "percent",
                        "discountValue", 10,
                        "maxDiscount", 200,
                        "vertical", "all"
                ),
                Map.of(
                        "code", "SUPER150",
                        "title", "Smart Bazaar ₹150 OFF",
                        "description", "₹150 OFF on Marketplace orders ₹1,499+",
                        "minOrder", 1499,
                        "discountType", "flat",
                        "discountValue", 150,
                        "maxDiscount", 150,
                        "vertical", "others"
                )
        );
    }

    public Map<String, Object> validateCouponAndRewards(
            AuthUserPrincipal principal,
            String rawCode,
            double subtotal,
            String vertical,
            boolean redeemLoyalty
    ) {
        double safeSubtotal = Math.max(0.0, subtotal);
        String code = rawCode == null ? "" : rawCode.trim().toUpperCase();
        String normVert = vertical == null ? "all" : vertical.trim().toLowerCase();

        double couponDiscount = 0.0;
        String appliedCode = "";
        String message = "";

        if (!code.isBlank()) {
            Map<String, Object> matched = listStoreCoupons().stream()
                    .filter(c -> code.equalsIgnoreCase(String.valueOf(c.get("code"))))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid promo coupon code: " + code));
            double minOrder = num(matched.get("minOrder"), 0.0);
            String targetVert = String.valueOf(matched.get("vertical"));
            if ("hyperlocal".equals(targetVert) && !"kirana".equals(normVert) && !"food".equals(normVert) && !"medicines".equals(normVert) && !"all".equals(normVert)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, code + " applies only to Groceries, Food & Pharmacy bags.");
            }
            if ("others".equals(targetVert) && !"others".equals(normVert) && !"marketplace".equals(normVert) && !"all".equals(normVert)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, code + " applies only to Marketplace bags.");
            }
            if (safeSubtotal < minOrder) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, code + " requires a minimum bag subtotal of ₹" + Math.round(minOrder) + ".");
            }
            double val = num(matched.get("discountValue"), 0.0);
            double maxDisc = num(matched.get("maxDiscount"), val);
            if ("percent".equals(matched.get("discountType"))) {
                couponDiscount = Math.min(maxDisc, Math.round((safeSubtotal * val / 100.0) * 100.0) / 100.0);
            } else {
                couponDiscount = Math.min(safeSubtotal, val);
            }
            appliedCode = code;
            message = "Coupon " + code + " applied: You save ₹" + Math.round(couponDiscount) + "!";
        }

        int availablePoints = principal != null
                ? userRepo.findById(principal.uid()).map(AppUserEntity::getLoyaltyPoints).orElse(50)
                : 0;
        double afterCoupon = Math.max(0.0, safeSubtotal - couponDiscount);
        int maxRedeemable = (int) Math.floor(afterCoupon * 0.20);
        int pointsRedeemed = redeemLoyalty ? Math.min(availablePoints, maxRedeemable) : 0;

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("couponCode", appliedCode);
        out.put("couponDiscount", Math.round(couponDiscount * 100.0) / 100.0);
        out.put("availableLoyaltyPoints", availablePoints);
        out.put("loyaltyPointsRedeemed", pointsRedeemed);
        out.put("loyaltyDiscount", (double) pointsRedeemed);
        out.put("totalDiscount", Math.round((couponDiscount + pointsRedeemed) * 100.0) / 100.0);
        out.put("finalSubtotal", Math.round(Math.max(0.0, safeSubtotal - couponDiscount - pointsRedeemed) * 100.0) / 100.0);
        out.put("estimatedPointsEarned", Math.max(1, (int) Math.floor(Math.max(0.0, safeSubtotal - couponDiscount - pointsRedeemed) * 0.02)));
        out.put("message", message);
        return out;
    }

    public List<ShoppingListItemEntity> getShoppingList(String userId) {
        return shoppingListRepo.findByUserIdOrderByUpdatedAtDesc(userId);
    }

    @Transactional
    public Map<String, Object> toggleShoppingListItem(AuthUserPrincipal principal, Map<String, Object> body) {
        String productId = str(body.get("productId"));
        String size = clamp(strOr(body.get("size"), "Free Size"), 24);
        int qty = Math.max(1, Math.min(20, intVal(body.get("quantity"), 1)));
        if (productId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "productId is required.");
        }
        Optional<ShoppingListItemEntity> existing = shoppingListRepo.findByUserIdAndProductIdAndSize(principal.uid(), productId, size);
        if (existing.isPresent()) {
            shoppingListRepo.delete(existing.get());
            sse.publish("shopping_list", principal.uid());
            return Map.of("saved", false, "items", getShoppingList(principal.uid()));
        }
        ProductEntity prod = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
        ShoppingListItemEntity item = new ShoppingListItemEntity();
        item.setListItemId(genId("sli"));
        item.setUserId(principal.uid());
        item.setProductId(productId);
        item.setSize(size);
        item.setQuantity(qty);
        item.setTitle(clamp(prod.getTitle(), 140));
        item.setImageUrl(clamp(prod.getImageUrl(), 500));
        item.setCategory(clamp(prod.getCategory(), 80));
        shoppingListRepo.save(item);
        sse.publish("shopping_list", principal.uid());
        return Map.of("saved", true, "items", getShoppingList(principal.uid()));
    }

    @Transactional
    public Map<String, Object> addShoppingListToCart(AuthUserPrincipal principal) {
        List<ShoppingListItemEntity> list = shoppingListRepo.findByUserIdOrderByUpdatedAtDesc(principal.uid());
        int addedCount = 0;
        for (ShoppingListItemEntity entry : list) {
            Optional<ProductEntity> prodOpt = productRepo.findById(entry.getProductId());
            if (prodOpt.isEmpty() || !"active".equalsIgnoreCase(prodOpt.get().getStatus()) || prodOpt.get().getStock() <= 0) {
                continue;
            }
            addOrIncrementCart(principal, Map.of(
                    "productId", entry.getProductId(),
                    "size", entry.getSize(),
                    "quantity", entry.getQuantity()
            ));
            addedCount += 1;
        }
        return Map.of("addedCount", addedCount, "cart", cartRepo.findByUserId(principal.uid()));
    }

    @Transactional
    public List<Map<String, Object>> checkout(AuthUserPrincipal principal, Map<String, Object> body) {
        List<CartItemEntity> allCart = cartRepo.findByUserId(principal.uid());
        if (allCart.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Your shopping bag is empty.");
        }

        // Support separate vertical shopping bag checkout (kirana / food / medicines / others) or specific cartItemIds
        Set<String> requestedIds = new HashSet<>();
        if (body.get("cartItemIds") instanceof List<?> rawIds) {
            for (Object o : rawIds) {
                if (o != null) requestedIds.add(String.valueOf(o).trim());
            }
        }
        String requestedVertical = str(body.get("vertical")).toLowerCase();

        List<CartItemEntity> cart = allCart.stream().filter(ci -> {
            if (!requestedIds.isEmpty()) {
                return requestedIds.contains(ci.getCartItemId());
            }
            if (!requestedVertical.isBlank() && !"all".equals(requestedVertical)) {
                String itemVert = ci.getVertical();
                if (itemVert == null || itemVert.isBlank() || "others".equals(itemVert)) {
                    Optional<ProductEntity> prodOpt = productRepo.findById(ci.getProductId());
                    if (prodOpt.isPresent()) {
                        itemVert = verticalKeyForCategory(prodOpt.get().getCategory());
                    }
                }
                return requestedVertical.equalsIgnoreCase(itemVert);
            }
            return true;
        }).toList();

        if (cart.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No items found in the selected shopping bag.");
        }
        String buyerName = clamp(strOr(body.get("buyerName"), principal.displayName()), 80);
        String buyerPhone = clamp(str(body.get("buyerPhone")), 24);
        String shippingAddress = clamp(str(body.get("shippingAddress")), 200);
        String shippingCity = clamp(str(body.get("shippingCity")), 80);
        String shippingPostalCode = clamp(str(body.get("shippingPostalCode")), 16);
        String paymentMethod = clamp(strOr(body.get("paymentMethod"), "COD").toUpperCase(), 16);
        if (buyerPhone.length() < 6 || shippingAddress.length() < 4 || shippingCity.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Complete shipping phone, address, and city are required.");
        }
        serviceRegionService.assertServiceable(shippingCity, shippingPostalCode);

        double feeRate = properties.getCommerce().getPlatformFeeRate();
        String couponCodeInput = str(body.get("couponCode")).toUpperCase();
        boolean redeemLoyalty = Boolean.TRUE.equals(body.get("redeemLoyaltyPoints"));
        String rawSpeedMode = str(body.get("deliverySpeedMode")).toLowerCase();
        String deliverySpeedMode = "quick".equals(rawSpeedMode)
                ? "quick"
                : ("scheduled".equals(rawSpeedMode) ? "scheduled" : "normal");
        String deliverySlot = clamp(str(body.get("deliverySlot")), 80);

        // Pre-validate stock and compute bag gross subtotal for coupon & loyalty rewards
        double bagGrossSubtotal = 0.0;
        List<ProductEntity> cartProducts = new ArrayList<>();
        for (CartItemEntity ci : cart) {
            ProductEntity prod = productRepo.findById(ci.getProductId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product no longer exists: " + ci.getTitle()));
            if (!"active".equals(prod.getStatus())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, prod.getTitle() + " is currently paused or inactive.");
            }
            featureAvailabilityService.assertActive(featureAvailabilityService.featureKeyForProductCategory(prod.getCategory()));
            Map<String, Integer> ss = new LinkedHashMap<>(prod.getSizeStock());
            int sizeAvail = ss.getOrDefault(ci.getSize(), prod.getStock());
            if (prod.getStock() < ci.getQuantity() || sizeAvail < ci.getQuantity()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Insufficient stock for " + prod.getTitle() + " (" + ci.getSize() + ").");
            }
            SellerStoreEntity pStore = sellerRepo.findById(prod.getSellerId()).orElse(null);
            VendorLocationEntity pLocEntity = vendorLocationRepo.findByVendorIdAndVendorType(prod.getSellerId(), "seller").orElse(null);
            String sellerPin = !prod.getStockPincode().isBlank()
                    ? prod.getStockPincode()
                    : resolveDefaultSellerPostalCode(prod.getSellerId(), pStore);
            String sellerCity = (pLocEntity != null && pLocEntity.getCity() != null && !pLocEntity.getCity().isBlank())
                    ? pLocEntity.getCity()
                    : (pStore != null && pStore.getCity() != null ? pStore.getCity() : "");
            serviceRegionService.assertOrderRouteAllowed(
                    prod.getTitle(), sellerCity, sellerPin, shippingCity, shippingPostalCode
            );
            if ("quick".equals(deliverySpeedMode)) {
                boolean quickOnlyCat = "Groceries & Essentials".equalsIgnoreCase(prod.getCategory())
                        || "Food & Restaurants".equalsIgnoreCase(prod.getCategory());
                boolean quickEnabled = quickOnlyCat
                        || "quick".equalsIgnoreCase(prod.getAttributes().getOrDefault("deliveryType", ""));
                if (!quickEnabled) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Quick Delivery is not enabled for " + prod.getTitle() + ". Please select Normal Delivery."
                    );
                }
                double sellerLat = (pLocEntity != null && pLocEntity.isHasCoords()) ? pLocEntity.getLat() : 0.0;
                double sellerLng = (pLocEntity != null && pLocEntity.isHasCoords()) ? pLocEntity.getLng() : 0.0;
                double dropLatReq = num(body.get("dropLat"), 0.0);
                double dropLngReq = num(body.get("dropLng"), 0.0);
                Map<String, Object> range = geoDispatchService.evaluateQuickDeliveryEligibility(
                        sellerCity, sellerPin, sellerLat, sellerLng,
                        shippingCity, shippingPostalCode, dropLatReq, dropLngReq
                );
                if (!Boolean.TRUE.equals(range.get("eligible"))) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            String.valueOf(range.getOrDefault("reason", "Quick Delivery is not available for your delivery location. Please select Normal Delivery."))
                    );
                }
            }
            bagGrossSubtotal += prod.getPrice() * ci.getQuantity();
            cartProducts.add(prod);
        }

        double totalCouponDiscount = 0.0;
        String appliedCouponCode = "";
        int totalLoyaltyRedeemed = 0;
        if (!couponCodeInput.isBlank() || redeemLoyalty) {
            Map<String, Object> benefit = validateCouponAndRewards(
                    principal,
                    couponCodeInput,
                    bagGrossSubtotal,
                    requestedVertical.isBlank() ? "all" : requestedVertical,
                    redeemLoyalty
            );
            appliedCouponCode = str(benefit.get("couponCode"));
            totalCouponDiscount = num(benefit.get("couponDiscount"), 0.0);
            totalLoyaltyRedeemed = intVal(benefit.get("loyaltyPointsRedeemed"), 0);
        }

        AppUserEntity buyerUser = userRepo.findById(principal.uid()).orElse(null);
        int totalPointsEarnedAll = 0;
        List<Map<String, Object>> createdSummaries = new ArrayList<>();

        for (int idx = 0; idx < cart.size(); idx++) {
            CartItemEntity ci = cart.get(idx);
            ProductEntity prod = cartProducts.get(idx);
            Map<String, Integer> ss = new LinkedHashMap<>(prod.getSizeStock());
            int sizeAvail = ss.getOrDefault(ci.getSize(), prod.getStock());
            if (ss.containsKey(ci.getSize())) {
                ss.put(ci.getSize(), Math.max(0, sizeAvail - ci.getQuantity()));
                prod.setSizeStock(ss);
            }
            prod.setStock(Math.max(0, prod.getStock() - ci.getQuantity()));
            if (prod.getStock() <= 0 && prod.getOutOfStockSince() == null) {
                prod.setOutOfStockSince(java.time.Instant.now());
            }
            prod.setSoldCount(prod.getSoldCount() + ci.getQuantity());

            double unitPrice = prod.getPrice();
            double lineGross = Math.round(unitPrice * ci.getQuantity() * 100.0) / 100.0;
            double weight = bagGrossSubtotal > 0 ? (lineGross / bagGrossSubtotal) : 0.0;
            double lineCouponDisc = Math.round((totalCouponDiscount * weight) * 100.0) / 100.0;
            int lineLoyaltyRedeemed = (int) Math.round(totalLoyaltyRedeemed * weight);
            double totalAmount = Math.round(Math.max(0.0, lineGross - lineCouponDisc - lineLoyaltyRedeemed) * 100.0) / 100.0;
            double effectiveFeeRate = commissionService.resolveCommissionRate(prod.getSellerId(), prod.getCategory());
            double platformFee = Math.round(totalAmount * effectiveFeeRate * 100.0) / 100.0;
            double sellerNet = Math.round((totalAmount - platformFee) * 100.0) / 100.0;
            int linePointsEarned = totalAmount >= 50 ? Math.max(1, (int) Math.floor(totalAmount * 0.02)) : 0;
            totalPointsEarnedAll += linePointsEarned;

            String orderId = genId("ord");
            String verticalPrefix = verticalRegistryService.prefixForCategory(prod.getCategory());
            String orderNumber = verticalPrefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
            prod.setLastOrderId(orderId);
            productRepo.save(prod);
            verticalRegistryService.syncProductToVerticalTable(prod);

            OrderEntity order = new OrderEntity();
            order.setOrderId(orderId);
            order.setOrderNumber(orderNumber);
            order.setBuyerId(principal.uid());
            order.setBuyerName(buyerName);
            order.setBuyerPhone(buyerPhone);
            order.setShippingAddress(shippingAddress);
            order.setShippingCity(shippingCity);
            order.setShippingPostalCode(shippingPostalCode);
            order.setSellerId(prod.getSellerId());
            order.setStoreName(prod.getStoreName());
            order.setProductId(prod.getProductId());
            order.setProductTitle(prod.getTitle());
            order.setProductImage(prod.getImageUrl());
            order.setSize(ci.getSize());
            order.setQuantity(ci.getQuantity());
            order.setUnitPrice(unitPrice);
            order.setTotalAmount(totalAmount);
            order.setPlatformFee(platformFee);
            order.setCommissionRate(effectiveFeeRate);
            String reqIdempKey = clamp(str(body.get("idempotencyKey")), 120);
            if (!reqIdempKey.isBlank()) order.setIdempotencyKey(reqIdempKey);
            order.setSellerNetAmount(sellerNet);
            order.setPaymentMethod(paymentMethod);
            order.setStatus("placed");
            order.setTrackingCode("");
            order.setCouponCode(appliedCouponCode);
            order.setCouponDiscount(lineCouponDisc);
            order.setLoyaltyPointsRedeemed(lineLoyaltyRedeemed);
            order.setLoyaltyPointsEarned(linePointsEarned);
            order.setDeliverySpeedMode(deliverySpeedMode);
            String[] sla = resolveDeliverySla(prod.getCategory());
            boolean prodQuickOnly = "Groceries & Essentials".equalsIgnoreCase(prod.getCategory())
                    || "Food & Restaurants".equalsIgnoreCase(prod.getCategory());
            boolean prodQuickEnabled = prodQuickOnly
                    || "quick".equalsIgnoreCase(prod.getAttributes().getOrDefault("deliveryType", ""));
            boolean isSameDay = Boolean.parseBoolean(sla[0]) && prodQuickEnabled;
            String effectiveSlot = !deliverySlot.isBlank()
                    ? deliverySlot
                    : (isSameDay && "quick".equals(deliverySpeedMode) ? "Express · Same-Day" : "Standard (2–5 Days)");
            order.setDeliverySlot(effectiveSlot);
            order.setSameDayDelivery(isSameDay && "quick".equals(deliverySpeedMode));
            order.setDeliverySla("scheduled".equals(deliverySpeedMode) && !deliverySlot.isBlank()
                    ? "Scheduled · " + deliverySlot
                    : ("quick".equals(deliverySpeedMode) && prodQuickEnabled ? sla[1] : (Boolean.parseBoolean(sla[0]) ? "Standard (2–5 Days)" : sla[1])));
            orderRepo.save(order);
            verticalAppSupportService.saveIntoDedicatedOrderTable(
                    VerticalAppSupportService.verticalForCategory(prod.getCategory()),
                    order
            );

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("orderId", orderId);
            summary.put("orderNumber", orderNumber);
            summary.put("sellerId", prod.getSellerId());
            summary.put("storeName", prod.getStoreName());
            summary.put("productId", prod.getProductId());
            summary.put("productTitle", prod.getTitle());
            summary.put("size", ci.getSize());
            summary.put("quantity", ci.getQuantity());
            summary.put("totalAmount", totalAmount);
            summary.put("couponCode", appliedCouponCode);
            summary.put("couponDiscount", lineCouponDisc);
            summary.put("loyaltyPointsRedeemed", lineLoyaltyRedeemed);
            summary.put("loyaltyPointsEarned", linePointsEarned);
            summary.put("deliverySpeedMode", deliverySpeedMode);
            summary.put("deliverySlot", effectiveSlot);
            summary.put("deliverySla", order.getDeliverySla());
            summary.put("sameDayDelivery", order.isSameDayDelivery());
            createdSummaries.add(summary);
        }

        if (buyerUser != null) {
            int updatedPts = Math.max(0, buyerUser.getLoyaltyPoints() - totalLoyaltyRedeemed) + totalPointsEarnedAll;
            buyerUser.setLoyaltyPoints(updatedPts);
            userRepo.save(buyerUser);
            sse.publish("profile", principal.uid());
        }

        List<String> checkedOutIds = cart.stream().map(CartItemEntity::getCartItemId).toList();
        cartRepo.deleteAllById(checkedOutIds);
        checkedOutIds.forEach(verticalAppSupportService::removeCartItemFromAllDedicated);
        autoSaveCheckoutAddressAndCard(principal.uid(), buyerName, buyerPhone, shippingAddress, shippingCity, shippingPostalCode, paymentMethod, body);
        String primaryOrderId = createdSummaries.isEmpty() ? "" : str(createdSummaries.get(0).get("orderId"));
        sse.publishEvent("orders", null, primaryOrderId, "order_created");
        sse.publishEvent("products", null, "", "reindex");
        sse.publishEvent("general", principal.uid(), primaryOrderId, "cart_cleared");
        sse.publish("cart", principal.uid());
        return createdSummaries;
    }

    private void autoSaveCheckoutAddressAndCard(
            String uid,
            String buyerName,
            String buyerPhone,
            String shippingAddress,
            String shippingCity,
            String shippingPostalCode,
            String paymentMethod,
            Map<String, Object> body
    ) {
        try {
            if (shippingAddress != null && shippingAddress.trim().length() >= 3 && shippingCity != null && shippingCity.trim().length() >= 2) {
                List<SavedAddressEntity> existing = savedAddressRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
                String normKey = (shippingAddress.trim() + "|" + shippingCity.trim() + "|" + (shippingPostalCode == null ? "" : shippingPostalCode.trim()))
                        .toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
                SavedAddressEntity addr = existing.stream()
                        .filter(a -> (a.getAddressLine() + "|" + a.getCity() + "|" + a.getPostalCode())
                                .toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").equals(normKey))
                        .findFirst()
                        .orElse(null);
                if (addr == null) {
                    addr = new SavedAddressEntity();
                    addr.setAddressId("addr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                    addr.setUserId(uid);
                    addr.setLabel(clamp(str(body.getOrDefault("addressLabel", "Home")), 40));
                    addr.setDefault(existing.isEmpty());
                }
                if (buyerName != null && !buyerName.isBlank()) addr.setRecipientName(clamp(buyerName, 120));
                if (buyerPhone != null && !buyerPhone.isBlank()) addr.setPhone(clamp(buyerPhone, 40));
                addr.setAddressLine(clamp(shippingAddress.trim(), 400));
                addr.setCity(clamp(shippingCity.trim(), 100));
                addr.setPostalCode(clamp(shippingPostalCode == null ? "" : shippingPostalCode.trim(), 20));
                addr.setLastUsedAt(Instant.now());
                addr.setUpdatedAt(Instant.now());
                savedAddressRepo.save(addr);
            }
        } catch (Exception ignored) {
            // Never fail checkout if saving address metadata fails
        }

        try {
            if ("CARD".equalsIgnoreCase(paymentMethod)) {
                String savedCardId = str(body.get("savedCardId")).trim();
                if (!savedCardId.isBlank()) {
                    savedCardRepo.findByCardIdAndUserId(savedCardId, uid).ifPresent(c -> {
                        c.setLastUsedAt(Instant.now());
                        savedCardRepo.save(c);
                    });
                } else {
                    String last4 = str(body.get("cardLast4")).replaceAll("\\D", "");
                    if (last4.length() >= 4) {
                        last4 = last4.substring(last4.length() - 4);
                        String brand = str(body.get("cardBrand")).trim();
                        if (brand.isBlank()) brand = "Card";
                        String holder = str(body.get("cardHolder")).trim();
                        int expM = intVal(body.get("cardExpiryMonth"), 12);
                        int expY = intVal(body.get("cardExpiryYear"), 2029);
                        if (expY >= 0 && expY < 100) expY += 2000;
                        String finalLast4 = last4;
                        String finalBrand = clamp(brand, 32);
                        List<SavedCardEntity> existingCards = savedCardRepo.findByUserIdOrderByIsDefaultDescLastUsedAtDesc(uid);
                        SavedCardEntity card = existingCards.stream()
                                .filter(c -> finalLast4.equals(c.getLast4()) && c.getBrand().equalsIgnoreCase(finalBrand))
                                .findFirst()
                                .orElse(null);
                        if (card == null) {
                            card = new SavedCardEntity();
                            card.setCardId("card_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                            card.setUserId(uid);
                            card.setLabel(finalBrand + " ••" + finalLast4);
                            card.setDefault(existingCards.isEmpty());
                        }
                        if (!holder.isBlank()) card.setCardholderName(clamp(holder, 120));
                        card.setBrand(finalBrand);
                        card.setLast4(finalLast4);
                        card.setExpiryMonth(Math.max(1, Math.min(12, expM)));
                        card.setExpiryYear(Math.max(2024, Math.min(2099, expY)));
                        card.setLastUsedAt(Instant.now());
                        card.setUpdatedAt(Instant.now());
                        savedCardRepo.save(card);
                    }
                }
            }
        } catch (Exception ignored) {
            // Never fail checkout if saving masked card metadata fails
        }
    }

    @Transactional
    public OrderEntity advanceOrderStatus(AuthUserPrincipal principal, String orderId, String nextStatus, String trackingCode) {
        OrderEntity order = orderRepo.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found."));
        if (!order.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller can advance fulfillment.");
        }
        authHelper.requireVerifiedSeller(principal.uid());
        if ("delivered".equals(order.getStatus()) || "cancelled".equals(order.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Terminal orders cannot be modified.");
        }
        String normalizedStatus = str(nextStatus).toLowerCase();
        if ("shipped".equals(normalizedStatus) || "delivered".equals(normalizedStatus)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Packed orders go to the Delivery Boy queue. Only the Delivery Boy can mark Delivered or take cancelled parcels back to the seller."
            );
        }
        if (!Set.of("confirmed", "packed", "cancelled").contains(normalizedStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported order status: " + nextStatus);
        }

        if ("cancelled".equals(normalizedStatus)) {
            String currentStatus = str(order.getStatus()).toLowerCase();
            if ("returned_to_seller".equals(currentStatus)) {
                return closeReturnedCancelledOrder(principal, orderId);
            }
            if ("packed".equals(currentStatus) || "shipped".equals(currentStatus)) {
                return initiateReturnToSellerForCancellation(order, "Seller cancelled after packing — Delivery Boy returning parcel to seller.");
            }
            if ("returning_to_seller".equals(currentStatus)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivery Boy must mark Returned to Seller before closing this order.");
            }
            order.setStatus("cancelled");
            OrderEntity saved = orderRepo.save(order);
            syncDedicatedOrder(saved);
            restockProductQuantity(order.getProductId(), order.getSize(), order.getQuantity(), true);
            sse.publish("orders", null);
            return saved;
        }

        order.setStatus(normalizedStatus);
        String effectiveTracking = (trackingCode != null && !trackingCode.isBlank())
                ? clamp(trackingCode.trim(), 40)
                : (!order.getTrackingCode().isBlank()
                    ? order.getTrackingCode()
                    : "DZX" + order.getOrderNumber().replaceAll("^(DZ|DF|KRN|FOD|MED|SRV|MKT)-", ""));
        if ("packed".equals(normalizedStatus)) {
            order.setTrackingCode(effectiveTracking);
        }
        OrderEntity saved = orderRepo.save(order);
        syncDedicatedOrder(saved);

        if ("packed".equals(normalizedStatus)) {
            syncDispatchForMarketplaceOrder(principal, saved, normalizedStatus, effectiveTracking);
        }

        sse.publishEvent("orders", null, saved.getOrderId(), "order_" + normalizedStatus);
        return saved;
    }

    private void syncDispatchForMarketplaceOrder(
            AuthUserPrincipal principal,
            OrderEntity order,
            String orderStatus,
            String trackingCode
    ) {
        Instant now = Instant.now();
        DeliveryDispatchEntity d = dispatchRepo
                .findFirstByOrderIdAndSourceType(order.getOrderId(), "marketplace")
                .orElseGet(() -> {
                    DeliveryDispatchEntity created = new DeliveryDispatchEntity();
                    created.setDispatchId(genId("dsp"));
                    created.setSourceType("marketplace");
                    created.setOrderId(order.getOrderId());
                    created.setOrderNumber(order.getOrderNumber());
                    created.setReturnRequestId("");
                    created.setSellerId(order.getSellerId());
                    created.setStoreName(order.getStoreName());
                    created.setPickupCity(sellerRepo.findById(order.getSellerId())
                            .map(SellerStoreEntity::getCity)
                            .filter(c -> !c.isBlank())
                            .orElse(order.getShippingCity()));
                    created.setBuyerId(order.getBuyerId());
                    created.setBuyerName(order.getBuyerName());
                    created.setBuyerPhone(order.getBuyerPhone());
                    created.setShippingAddress(order.getShippingAddress());
                    created.setShippingCity(order.getShippingCity());
                    created.setShippingPostalCode(order.getShippingPostalCode());
                    created.setProductId(order.getProductId());
                    created.setProductTitle(clamp(order.getProductTitle(), 140));
                    created.setProductImage(order.getProductImage());
                    created.setItemSummary(clamp(order.getProductTitle() + " (" + order.getSize() + " × " + order.getQuantity() + ")", 240));
                    created.setPaymentMethod(order.getPaymentMethod());
                    created.setTotalAmount(order.getTotalAmount());
                    created.setDeliverySla(order.getDeliverySla().isBlank() ? "Delivery in 2–5 Days" : order.getDeliverySla());
                    created.setSameDayDelivery(order.isSameDayDelivery());
                    created.setDeliverySpeedMode(order.getDeliverySpeedMode());
                    created.setDeliverySlot(order.getDeliverySlot());
                    created.setPackedAt(now);
                    return created;
                });

        if (trackingCode != null && !trackingCode.isBlank()) {
            d.setTrackingCode(clamp(trackingCode, 48));
        }
        if ("packed".equals(orderStatus)) {
            if (d.getStage() == null || d.getStage().isBlank()) {
                d.setStage("ready_for_pickup");
            }
            if (d.getPackedAt() == null) d.setPackedAt(now);
        }

        populateDispatchModeAndCoords(d);
        DeliveryDispatchEntity saved = dispatchRepo.save(d);
        if ("ready_for_pickup".equalsIgnoreCase(saved.getStage())) {
            geoDispatchService.ensureDeliveryBroadcastForDispatch(saved);
        }
        sse.publishEvent("delivery", null, saved.getDispatchId(), "dispatch_" + saved.getStage());
    }

    private OrderEntity initiateReturnToSellerForCancellation(OrderEntity order, String note) {
        Instant now = Instant.now();
        order.setStatus("returning_to_seller");
        OrderEntity saved = orderRepo.save(order);
        syncDedicatedOrder(saved);

        DeliveryDispatchEntity d = dispatchRepo
                .findFirstByOrderIdAndSourceType(order.getOrderId(), "marketplace")
                .orElseGet(() -> {
                    DeliveryDispatchEntity created = new DeliveryDispatchEntity();
                    created.setDispatchId(genId("dsp"));
                    created.setSourceType("marketplace");
                    created.setOrderId(order.getOrderId());
                    created.setOrderNumber(order.getOrderNumber());
                    created.setReturnRequestId("");
                    created.setSellerId(order.getSellerId());
                    created.setStoreName(order.getStoreName());
                    created.setPickupCity(sellerRepo.findById(order.getSellerId())
                            .map(SellerStoreEntity::getCity)
                            .filter(c -> !c.isBlank())
                            .orElse(order.getShippingCity()));
                    created.setBuyerId(order.getBuyerId());
                    created.setBuyerName(order.getBuyerName());
                    created.setBuyerPhone(order.getBuyerPhone());
                    created.setShippingAddress(order.getShippingAddress());
                    created.setShippingCity(order.getShippingCity());
                    created.setShippingPostalCode(order.getShippingPostalCode());
                    created.setProductId(order.getProductId());
                    created.setProductTitle(clamp(order.getProductTitle(), 140));
                    created.setProductImage(order.getProductImage());
                    created.setItemSummary(clamp(order.getProductTitle() + " (" + order.getSize() + " × " + order.getQuantity() + ")", 240));
                    created.setPaymentMethod(order.getPaymentMethod());
                    created.setTotalAmount(order.getTotalAmount());
                    created.setDeliverySla(order.getDeliverySla().isBlank() ? "Delivery in 2–5 Days" : order.getDeliverySla());
                    created.setSameDayDelivery(order.isSameDayDelivery());
                    created.setTrackingCode(order.getTrackingCode());
                    created.setPackedAt(now);
                    return created;
                });

        d.setStage("returning_to_seller");
        d.setDeliveryNote(clamp(note, 300));
        populateDispatchModeAndCoords(d);
        dispatchRepo.save(d);
        sse.publish("orders", null);
        sse.publish("delivery", null);
        return saved;
    }

    @Transactional
    public OrderEntity closeReturnedCancelledOrder(AuthUserPrincipal principal, String orderId) {
        OrderEntity order = orderRepo.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found."));
        if (!order.getSellerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the seller can close a returned cancelled order.");
        }
        Optional<DeliveryDispatchEntity> dispOpt = dispatchRepo.findFirstByOrderIdAndSourceType(orderId, "marketplace");
        boolean dispReturned = dispOpt.map(d -> "returned_to_seller".equals(d.getStage())).orElse(false);
        if (!"returned_to_seller".equals(order.getStatus()) && !dispReturned) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Delivery Boy must mark the cancelled parcel as Returned to Seller before Seller can close it."
            );
        }

        Instant now = Instant.now();
        order.setStatus("cancelled");
        OrderEntity saved = orderRepo.save(order);
        syncDedicatedOrder(saved);

        dispOpt.ifPresent(d -> {
            d.setStage("closed_cancelled");
            if (d.getDeliveredAt() == null) d.setDeliveredAt(now);
            if (d.getDeliveryNote().isBlank()) {
                d.setDeliveryNote("Parcel received back by Seller & cancelled order closed.");
            }
            dispatchRepo.save(d);
        });

        restockProductQuantity(order.getProductId(), order.getSize(), order.getQuantity(), true);
        sse.publish("orders", null);
        sse.publish("delivery", null);
        return saved;
    }

    public void restockProductQuantity(String productId, String size, int quantity, boolean decrementSold) {
        if (productId == null || productId.isBlank()) return;
        int addQty = Math.max(1, quantity);
        productRepo.findById(productId).ifPresent(prod -> {
            int newStock = Math.max(0, prod.getStock()) + addQty;
            prod.setStock(newStock);
            if (newStock > 0) {
                prod.setOutOfStockSince(null);
                if ("out_of_stock".equals(prod.getStatus())) {
                    prod.setStatus("active");
                }
            }
            if (decrementSold) {
                prod.setSoldCount(Math.max(0, prod.getSoldCount() - addQty));
            }
            Map<String, Integer> ss = new LinkedHashMap<>(prod.getSizeStock());
            if (size != null && !size.isBlank() && ss.containsKey(size)) {
                ss.put(size, ss.getOrDefault(size, 0) + addQty);
                prod.setSizeStock(ss);
            }
            productRepo.save(prod);
            verticalRegistryService.syncProductToVerticalTable(prod);
            sse.publishEvent("products", null, prod.getProductId(), "upsert");
        });
    }

    @Transactional
    public OrderEntity cancelOrderByBuyer(AuthUserPrincipal principal, String orderId) {
        OrderEntity order = orderRepo.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found."));
        if (!order.getBuyerId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the buyer can cancel this order.");
        }
        String status = str(order.getStatus()).toLowerCase();
        if ("placed".equals(status) || "confirmed".equals(status)) {
            order.setStatus("cancelled");
            OrderEntity saved = orderRepo.save(order);
            syncDedicatedOrder(saved);
            restockProductQuantity(order.getProductId(), order.getSize(), order.getQuantity(), true);
            sse.publish("orders", null);
            return saved;
        }
        if ("packed".equals(status) || "shipped".equals(status)) {
            return initiateReturnToSellerForCancellation(
                    order,
                    "Buyer cancelled after packing — Delivery Boy returning parcel to seller."
            );
        }
        if ("returning_to_seller".equals(status) || "returned_to_seller".equals(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cancellation return-to-seller is already in progress.");
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivered or closed orders cannot be cancelled. Request a Refund or Replacement instead.");
    }

    private void syncDedicatedOrder(OrderEntity saved) {
        if (saved == null) return;
        String cat = saved.getProductId() != null
                ? productRepo.findById(saved.getProductId()).map(ProductEntity::getCategory).orElse("")
                : "";
        String norm = VerticalAppSupportService.verticalForCategory(cat);
        if ("marketplace".equals(norm) && saved.getOrderNumber() != null) {
            if (saved.getOrderNumber().startsWith("KRN-")) norm = "kirana";
            else if (saved.getOrderNumber().startsWith("FOD-")) norm = "food";
            else if (saved.getOrderNumber().startsWith("MED-")) norm = "medicines";
        }
        verticalAppSupportService.saveIntoDedicatedOrderTable(norm, saved);
    }

    public PayoutEntity requestPayout(AuthUserPrincipal principal, Map<String, Object> body) {
        authHelper.requireVerifiedSeller(principal.uid());
        if (sellerRepo.findById(principal.uid()).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seller store required.");
        }
        double amount = num(body.get("amount"), 0);
        if (amount <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payout amount must be positive.");
        PayoutEntity p = new PayoutEntity();
        p.setPayoutId(genId("pay"));
        p.setSellerId(principal.uid());
        p.setAmount(amount);
        p.setMethod(clamp(strOr(body.get("method"), "Bank Transfer"), 32));
        p.setDestinationMasked(clamp(strOr(body.get("destinationMasked"), "Bank A/C"), 80));
        p.setReferenceNo("PAY-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase());
        p.setStatus("requested");
        p.setNote(clamp(str(body.get("note")), 160));
        PayoutEntity saved = payoutRepo.save(p);
        sse.publish("payouts", principal.uid());
        return saved;
    }

    public PayoutEntity updatePayoutStatus(String payoutId, String status) {
        PayoutEntity p = payoutRepo.findById(payoutId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payout not found."));
        if ("settled".equals(p.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Settled payouts cannot be modified.");
        }
        p.setStatus(status);
        PayoutEntity saved = payoutRepo.save(p);
        sse.publish("payouts", p.getSellerId());
        return saved;
    }

    public EmployeeEntity saveEmployee(String empIdOpt, Map<String, Object> body) {
        EmployeeEntity emp = (empIdOpt != null && !empIdOpt.isBlank())
                ? employeeRepo.findById(empIdOpt).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee not found."))
                : new EmployeeEntity();
        if (emp.getEmployeeId() == null) emp.setEmployeeId(genId("emp"));
        if (body.containsKey("fullName")) emp.setFullName(clamp(str(body.get("fullName")), 80));
        else if (emp.getFullName() == null) emp.setFullName(clamp(str(body.get("name")), 80));
        if (body.containsKey("email")) emp.setEmail(clamp(str(body.get("email")).toLowerCase(), 160));
        if (body.containsKey("phone")) emp.setPhone(clamp(str(body.get("phone")), 24));
        if (body.containsKey("roleTitle")) emp.setRoleTitle(clamp(str(body.get("roleTitle")), 80));
        else if (emp.getRoleTitle() == null) emp.setRoleTitle("Staff");
        if (body.containsKey("department")) emp.setDepartment(clamp(strOr(body.get("department"), "Operations"), 60));
        else if (emp.getDepartment() == null) emp.setDepartment("Operations");
        if (body.containsKey("monthlySalary")) emp.setMonthlySalary(Math.max(0, num(body.get("monthlySalary"), 0)));
        if (body.containsKey("status")) emp.setStatus(clamp(strOr(body.get("status"), "active"), 24));
        if (body.containsKey("joinedDate")) emp.setJoinedDate(clamp(strOr(body.get("joinedDate"), java.time.LocalDate.now().toString()), 20));
        else if (emp.getJoinedDate() == null || emp.getJoinedDate().isBlank()) emp.setJoinedDate(java.time.LocalDate.now().toString());
        if (body.containsKey("notes")) emp.setNotes(clamp(str(body.get("notes")), 240));
        EmployeeEntity saved = employeeRepo.save(emp);
        sse.publish("admin", null);
        return saved;
    }

    public FinanceEntryEntity createFinanceEntry(Map<String, Object> body) {
        FinanceEntryEntity f = new FinanceEntryEntity();
        f.setEntryId(genId("fin"));
        f.setType(clamp(strOr(body.get("type"), "expense"), 24));
        f.setCategory(clamp(strOr(body.get("category"), "Other"), 60));
        f.setAmount(Math.max(0, num(body.get("amount"), 0)));
        f.setAccountName(clamp(strOr(body.get("accountName"), "Bank"), 24));
        f.setCounterparty(clamp(str(body.get("counterparty")), 100));
        f.setRelatedUserId(clamp(str(body.get("relatedUserId")), 128));
        f.setEntryDate(clamp(strOr(body.get("entryDate"), "2026-01-01"), 20));
        f.setNotes(clamp(str(body.get("notes")), 240));
        FinanceEntryEntity saved = financeRepo.save(f);
        sse.publish("admin", null);
        return saved;
    }

    private void populateDispatchModeAndCoords(DeliveryDispatchEntity d) {
        if (Math.abs(d.getPickupLat()) < 0.001 || Math.abs(d.getPickupLng()) < 0.001) {
            Optional<VendorLocationEntity> vLoc = !d.getSellerId().isBlank()
                    ? vendorLocationRepo.findByVendorIdAndVendorType(d.getSellerId(), "seller")
                            .or(() -> vendorLocationRepo.findByVendorIdAndVendorType(d.getSellerId(), "service_provider"))
                    : Optional.empty();
            if (vLoc.isPresent() && vLoc.get().isHasCoords()) {
                d.setPickupLat(vLoc.get().getLat());
                d.setPickupLng(vLoc.get().getLng());
            } else {
                SellerStoreEntity st = !d.getSellerId().isBlank() ? sellerRepo.findById(d.getSellerId()).orElse(null) : null;
                ProductEntity prod = !d.getOrderId().isBlank()
                        ? orderRepo.findById(d.getOrderId()).flatMap(o -> productRepo.findById(o.getProductId())).orElse(null)
                        : null;
                String pPin = (prod != null && !prod.getStockPincode().isBlank())
                        ? prod.getStockPincode()
                        : resolveDefaultSellerPostalCode(d.getSellerId(), st);
                String pCity = !d.getPickupCity().isBlank()
                        ? d.getPickupCity()
                        : (st != null && st.getCity() != null && !st.getCity().isBlank() ? st.getCity() : d.getShippingCity());
                Map<String, Object> pLoc = geoDispatchService.locate(pCity, pPin, d.getStoreName());
                d.setPickupLat(num(pLoc.get("lat"), 12.9716));
                d.setPickupLng(num(pLoc.get("lng"), 77.5946));
            }
        }
        if (Math.abs(d.getDropLat()) < 0.001 || Math.abs(d.getDropLng()) < 0.001) {
            Map<String, Object> dLoc = geoDispatchService.locate(
                    d.getShippingCity(),
                    d.getShippingPostalCode(),
                    "",
                    d.getShippingAddress()
            );
            d.setDropLat(num(dLoc.get("lat"), d.getPickupLat() + 0.018));
            d.setDropLng(num(dLoc.get("lng"), d.getPickupLng() + 0.022));
        }
        double km = ServiceMarketplaceService.haversineKm(d.getPickupLat(), d.getPickupLng(), d.getDropLat(), d.getDropLng());
        d.setRouteDistanceKm(Math.round(km * 10.0) / 10.0);
        if (d.getCourierTrackingId() != null && !d.getCourierTrackingId().isBlank()) {
            d.setDeliveryMode("intercity_hub");
        } else {
            d.setDeliveryMode(geoDispatchService.classifyDeliveryMode(
                    d.getPickupCity(),
                    d.getShippingCity(),
                    d.getPickupLat(),
                    d.getPickupLng(),
                    d.getDropLat(),
                    d.getDropLng()
            ));
        }
        if (d.getEtaMinutes() <= 0 && !"delivered".equals(d.getStage())) {
            d.setEtaMinutes(Math.max(5, (int) Math.ceil(km * 3.2) + 4));
        }
    }

    private String[] resolveDeliverySla(String category) {
        String cat = category == null ? "" : category.trim();
        if ("Groceries & Essentials".equalsIgnoreCase(cat)) {
            return new String[]{"true", "Same-Day · 15–45 mins"};
        }
        if ("Food & Restaurants".equalsIgnoreCase(cat)) {
            return new String[]{"true", "Same-Day · 20–45 mins"};
        }
        if ("Health & Wellness".equalsIgnoreCase(cat)) {
            return new String[]{"true", "Same-Day · Within 1–2 hrs"};
        }
        if ("TVs & Appliances".equalsIgnoreCase(cat) || "Furniture & Decor".equalsIgnoreCase(cat)) {
            return new String[]{"false", "Delivery in 4–7 Days"};
        }
        return new String[]{"false", "Delivery in 2–5 Days"};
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
