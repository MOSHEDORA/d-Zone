package com.dzone.app.controller;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthHelper;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.StoreService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/store")
public class StoreController {

    private final StoreService storeService;
    private final AuthHelper authHelper;
    private final AppUserRepository userRepo;
    private final CartItemRepository cartRepo;
    private final WishlistItemRepository wishlistRepo;
    private final SellerStoreRepository sellerRepo;
    private final SellerPayoutAccountRepository payoutAccountRepo;
    private final ProductRepository productRepo;
    private final ProductImageRepository imageRepo;
    private final OrderRepository orderRepo;
    private final PayoutRepository payoutRepo;
    private final EmployeeRepository employeeRepo;
    private final FinanceEntryRepository financeRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final RealtimeEventService sse;

    public StoreController(
            StoreService storeService,
            AuthHelper authHelper,
            AppUserRepository userRepo,
            CartItemRepository cartRepo,
            WishlistItemRepository wishlistRepo,
            SellerStoreRepository sellerRepo,
            SellerPayoutAccountRepository payoutAccountRepo,
            ProductRepository productRepo,
            ProductImageRepository imageRepo,
            OrderRepository orderRepo,
            PayoutRepository payoutRepo,
            EmployeeRepository employeeRepo,
            FinanceEntryRepository financeRepo,
            VendorLocationRepository vendorLocationRepo,
            RealtimeEventService sse
    ) {
        this.storeService = storeService;
        this.authHelper = authHelper;
        this.userRepo = userRepo;
        this.cartRepo = cartRepo;
        this.wishlistRepo = wishlistRepo;
        this.sellerRepo = sellerRepo;
        this.payoutAccountRepo = payoutAccountRepo;
        this.productRepo = productRepo;
        this.imageRepo = imageRepo;
        this.orderRepo = orderRepo;
        this.payoutRepo = payoutRepo;
        this.employeeRepo = employeeRepo;
        this.financeRepo = financeRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.sse = sse;
    }

    // ---- Users ----
    @GetMapping("/profile")
    public AppUserEntity getMyProfile() {
        return storeService.getProfile(authHelper.requirePrincipal().uid());
    }

    @PutMapping("/profile")
    public AppUserEntity saveMyProfile(@RequestBody Map<String, Object> body) {
        return storeService.ensureAndSaveProfile(authHelper.requirePrincipal(), body);
    }

    // ---- Sellers & Payout Account ----
    @GetMapping("/sellers/{sellerId}")
    public ResponseEntity<SellerStoreEntity> getSeller(@PathVariable String sellerId) {
        return sellerRepo.findById(sellerId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/seller/store")
    public SellerStoreEntity saveSellerStore(@RequestBody Map<String, Object> body) {
        return storeService.saveSellerStore(authHelper.requirePrincipal(), body);
    }

    @PostMapping("/seller/categories")
    public SellerStoreEntity registerCategories(@RequestBody Map<String, List<String>> body) {
        return storeService.registerSellerCategories(authHelper.requirePrincipal(), body.getOrDefault("categories", List.of()));
    }

    @GetMapping("/seller/payout-profile")
    public ResponseEntity<SellerPayoutAccountEntity> getMyPayoutAccount() {
        String uid = authHelper.requirePrincipal().uid();
        return payoutAccountRepo.findById(uid).map(ResponseEntity::ok).orElse(ResponseEntity.ok(null));
    }

    @PutMapping("/seller/payout-profile")
    public SellerPayoutAccountEntity savePayoutAccount(@RequestBody Map<String, Object> body) {
        return storeService.savePayoutAccount(authHelper.requirePrincipal(), body);
    }

    // ---- Products & Images ----
    @GetMapping("/products")
    public List<ProductEntity> listActiveProducts(@RequestParam(required = false) String sellerId) {
        List<ProductEntity> list = (sellerId != null && !sellerId.isBlank())
                ? productRepo.findBySellerIdOrderByCreatedAtDesc(sellerId)
                : productRepo.findByStatusOrderByCreatedAtDesc("active");
        return com.dzone.app.verticals.shared.VerticalAppSupportService.enrichProductLocations(list, sellerRepo, vendorLocationRepo);
    }

    @PostMapping("/products")
    public ProductEntity createProduct(@RequestBody Map<String, Object> body) {
        return storeService.createOrUpdateProduct(authHelper.requirePrincipal(), null, body);
    }

    @PatchMapping("/products/{productId}")
    public ProductEntity updateProduct(@PathVariable String productId, @RequestBody Map<String, Object> body) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(p).isAdmin();
        return storeService.createOrUpdateProduct(p, productId, body, isAdmin);
    }

    @DeleteMapping("/products/{productId}")
    public Map<String, Object> softDeleteProduct(@PathVariable String productId) {
        AuthUserPrincipal p = authHelper.requirePrincipal();
        boolean isAdmin = authHelper.resolveAccess(p).isAdmin();
        ProductEntity saved = storeService.deactivateProduct(p, isAdmin, productId);
        return Map.of("ok", true, "softDeleted", true, "status", saved.getStatus(), "product", saved);
    }

    @PostMapping("/product-images")
    public ProductImageEntity uploadProductImage(@RequestBody Map<String, Object> body) {
        return storeService.uploadProductImage(authHelper.requirePrincipal(), body);
    }

    @GetMapping("/product-images/{imageId}")
    public ResponseEntity<ProductImageEntity> getProductImage(@PathVariable String imageId) {
        return imageRepo.findById(imageId).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    // ---- Cart & Wishlist ----
    @GetMapping("/cart")
    public List<CartItemEntity> getMyCart() {
        return cartRepo.findByUserId(authHelper.requirePrincipal().uid());
    }

    @PostMapping("/cart")
    public CartItemEntity addToCart(@RequestBody Map<String, Object> body) {
        return storeService.addOrIncrementCart(authHelper.requirePrincipal(), body);
    }

    @PatchMapping("/cart/{cartItemId}")
    public ResponseEntity<?> updateCartQty(@PathVariable String cartItemId, @RequestBody Map<String, Integer> body) {
        CartItemEntity updated = storeService.updateCartQty(authHelper.requirePrincipal(), cartItemId, body.getOrDefault("quantity", 0));
        return ResponseEntity.ok(updated != null ? updated : Map.of("removed", true));
    }

    @DeleteMapping("/cart/{cartItemId}")
    public ResponseEntity<Map<String, Object>> removeCartItem(@PathVariable String cartItemId) {
        storeService.updateCartQty(authHelper.requirePrincipal(), cartItemId, 0);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/wishlist")
    public List<WishlistItemEntity> getMyWishlist() {
        return wishlistRepo.findByUserId(authHelper.requirePrincipal().uid());
    }

    @PostMapping("/wishlist/toggle")
    public Map<String, Object> toggleWishlist(@RequestBody Map<String, Object> body) {
        boolean saved = storeService.toggleWishlist(authHelper.requirePrincipal(), body);
        return Map.of("saved", saved);
    }

    // ---- DZone Coupons, Rewards & Monthly Shopping List ----
    @GetMapping("/coupons")
    public Map<String, Object> listCoupons() {
        return Map.of("coupons", storeService.listStoreCoupons());
    }

    @PostMapping("/coupons/validate")
    public Map<String, Object> validateCoupon(@RequestBody Map<String, Object> body) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        String code = body.get("couponCode") == null ? "" : String.valueOf(body.get("couponCode"));
        double subtotal = body.get("subtotal") instanceof Number n ? n.doubleValue() : 0.0;
        String vertical = body.get("vertical") == null ? "all" : String.valueOf(body.get("vertical"));
        boolean redeemLoyalty = Boolean.TRUE.equals(body.get("redeemLoyaltyPoints"));
        return storeService.validateCouponAndRewards(principal, code, subtotal, vertical, redeemLoyalty);
    }

    @GetMapping("/shopping-list")
    public List<ShoppingListItemEntity> getShoppingList() {
        return storeService.getShoppingList(authHelper.requirePrincipal().uid());
    }

    @PostMapping("/shopping-list/toggle")
    public Map<String, Object> toggleShoppingList(@RequestBody Map<String, Object> body) {
        return storeService.toggleShoppingListItem(authHelper.requirePrincipal(), body);
    }

    @PostMapping("/shopping-list/add-all-to-cart")
    public Map<String, Object> addShoppingListToCart() {
        return storeService.addShoppingListToCart(authHelper.requirePrincipal());
    }

    // ---- Orders & Checkout ----
    @GetMapping("/orders")
    public List<OrderEntity> listOrders(@RequestParam(defaultValue = "buyer") String scope) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        if ("seller".equalsIgnoreCase(scope)) {
            return orderRepo.findBySellerIdOrderByCreatedAtDesc(principal.uid());
        }
        if ("all".equalsIgnoreCase(scope)) {
            authHelper.requireDeliveryAuthorized();
            return orderRepo.findAllByOrderByCreatedAtDesc();
        }
        return orderRepo.findByBuyerIdOrderByCreatedAtDesc(principal.uid());
    }

    @PostMapping("/orders/checkout")
    public Map<String, Object> checkout(@RequestBody Map<String, Object> body) {
        List<Map<String, Object>> orders = storeService.checkout(authHelper.requirePrincipal(), body);
        return Map.of("orders", orders, "orderIds", orders.stream().map(o -> o.get("orderId")).toList());
    }

    @PatchMapping("/orders/{orderId}/status")
    public OrderEntity advanceOrderStatus(@PathVariable String orderId, @RequestBody Map<String, String> body) {
        return storeService.advanceOrderStatus(
                authHelper.requirePrincipal(),
                orderId,
                body.getOrDefault("status", "confirmed"),
                body.get("trackingCode")
        );
    }

    @PostMapping("/orders/{orderId}/cancel")
    public OrderEntity cancelOrder(@PathVariable String orderId) {
        return storeService.cancelOrderByBuyer(authHelper.requirePrincipal(), orderId);
    }

    @PostMapping("/orders/{orderId}/close-return")
    public OrderEntity closeReturnedCancelledOrder(@PathVariable String orderId) {
        return storeService.closeReturnedCancelledOrder(authHelper.requirePrincipal(), orderId);
    }

    // ---- Payouts ----
    @GetMapping("/payouts")
    public List<PayoutEntity> listPayouts(@RequestParam(defaultValue = "seller") String scope) {
        AuthUserPrincipal principal = authHelper.requirePrincipal();
        if ("all".equalsIgnoreCase(scope)) {
            authHelper.requireAdmin();
            return payoutRepo.findAllByOrderByCreatedAtDesc();
        }
        return payoutRepo.findBySellerIdOrderByCreatedAtDesc(principal.uid());
    }

    @PostMapping("/payouts")
    public PayoutEntity requestPayout(@RequestBody Map<String, Object> body) {
        return storeService.requestPayout(authHelper.requirePrincipal(), body);
    }

    @PatchMapping("/payouts/{payoutId}/status")
    public PayoutEntity updatePayoutStatus(@PathVariable String payoutId, @RequestBody Map<String, String> body) {
        authHelper.requireAdmin();
        return storeService.updatePayoutStatus(payoutId, body.getOrDefault("status", "settled"));
    }

    // ---- Admin Portal Endpoints ----
    @GetMapping("/admin/overview")
    public Map<String, Object> getAdminOverview() {
        authHelper.requireAdmin();
        return Map.of(
                "users", userRepo.findAll(),
                "sellers", sellerRepo.findAll(),
                "products", productRepo.findAllByOrderByCreatedAtDesc(),
                "orders", orderRepo.findAllByOrderByCreatedAtDesc(),
                "payouts", payoutRepo.findAllByOrderByCreatedAtDesc(),
                "employees", employeeRepo.findAllByOrderByCreatedAtDesc(),
                "financeLedger", financeRepo.findAllByOrderByCreatedAtDesc()
        );
    }

    @GetMapping("/admin/sellers/{sellerId}/payout-profile")
    public ResponseEntity<SellerPayoutAccountEntity> getSellerPayoutByAdmin(@PathVariable String sellerId) {
        authHelper.requireAdmin();
        return payoutAccountRepo.findById(sellerId).map(ResponseEntity::ok).orElse(ResponseEntity.ok(null));
    }

    @PatchMapping("/admin/products/{productId}")
    public ProductEntity adminUpdateProduct(@PathVariable String productId, @RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        AuthUserPrincipal p = authHelper.requirePrincipal();
        return storeService.createOrUpdateProduct(p, productId, body, true);
    }

    @DeleteMapping("/admin/products/{productId}")
    public Map<String, Object> adminSoftDeleteProduct(@PathVariable String productId) {
        authHelper.requireAdmin();
        AuthUserPrincipal p = authHelper.requirePrincipal();
        ProductEntity saved = storeService.deactivateProduct(p, true, productId);
        return Map.of("ok", true, "softDeleted", true, "status", saved.getStatus(), "product", saved);
    }

    @PatchMapping("/admin/users/{uid}/account-mode")
    public AppUserEntity updateUserAccountMode(@PathVariable String uid, @RequestBody Map<String, String> body) {
        authHelper.requireAdmin();
        AppUserEntity u = userRepo.findById(uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        String mode = body.getOrDefault("accountMode", "buyer");
        u.setAccountMode(com.dzone.app.service.AuthService.normalizeAccountMode(mode));
        AppUserEntity saved = userRepo.save(u);
        sse.publish("admin", null);
        return saved;
    }

    @DeleteMapping("/admin/users/{uid}")
    public Map<String, Object> adminSoftDeleteUser(@PathVariable String uid) {
        authHelper.requireAdmin();
        AuthUserPrincipal actor = authHelper.requirePrincipal();
        if (actor.uid().equals(uid)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot deactivate your own admin account.");
        }
        AppUserEntity u = userRepo.findById(uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        if (authHelper.isPrimaryAdminEmail(u.getEmail())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The primary owner admin account cannot be deactivated.");
        }
        u.setStatus("inactive");
        u.setDeactivatedAt(java.time.Instant.now());
        AppUserEntity saved = userRepo.save(u);
        sse.publish("admin", null);
        sse.publish("profile", saved.getUid());
        return Map.of("ok", true, "softDeleted", true, "status", saved.getStatus(), "user", saved);
    }

    @PatchMapping("/admin/users/{uid}/status")
    public AppUserEntity adminUpdateUserStatus(@PathVariable String uid, @RequestBody Map<String, String> body) {
        authHelper.requireAdmin();
        AuthUserPrincipal actor = authHelper.requirePrincipal();
        AppUserEntity u = userRepo.findById(uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        String nextStatus = body.getOrDefault("status", "active").trim().toLowerCase();
        if (!"active".equals(nextStatus) && !"inactive".equals(nextStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Status must be 'active' or 'inactive'.");
        }
        if ("inactive".equals(nextStatus)) {
            if (actor.uid().equals(uid)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot deactivate your own admin account.");
            }
            if (authHelper.isPrimaryAdminEmail(u.getEmail())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The primary owner admin account cannot be deactivated.");
            }
            u.setDeactivatedAt(java.time.Instant.now());
        } else {
            u.setDeactivatedAt(null);
        }
        u.setStatus(nextStatus);
        AppUserEntity saved = userRepo.save(u);
        sse.publish("admin", null);
        sse.publish("profile", saved.getUid());
        return saved;
    }

    @PostMapping("/admin/employees")
    public EmployeeEntity createEmployee(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        return storeService.saveEmployee(null, body);
    }

    @PatchMapping("/admin/employees/{employeeId}")
    public EmployeeEntity updateEmployee(@PathVariable String employeeId, @RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        return storeService.saveEmployee(employeeId, body);
    }

    @DeleteMapping("/admin/employees/{employeeId}")
    public Map<String, Object> deleteEmployee(@PathVariable String employeeId) {
        authHelper.requireAdmin();
        employeeRepo.deleteById(employeeId);
        sse.publish("admin", null);
        return Map.of("ok", true);
    }

    @PostMapping("/admin/finance")
    public FinanceEntryEntity createFinance(@RequestBody Map<String, Object> body) {
        authHelper.requireAdmin();
        return storeService.createFinanceEntry(body);
    }

    @DeleteMapping("/admin/finance/{entryId}")
    public Map<String, Object> deleteFinance(@PathVariable String entryId) {
        authHelper.requireAdmin();
        financeRepo.deleteById(entryId);
        sse.publish("admin", null);
        return Map.of("ok", true);
    }
}
