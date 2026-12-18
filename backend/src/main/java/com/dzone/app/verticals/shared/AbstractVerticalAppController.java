package com.dzone.app.verticals.shared;

import com.dzone.app.model.ProductEntity;
import com.dzone.app.security.AuthHelper;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Shared endpoint handler extended by each isolated vertical mini-app controller
 * (/api/kirana, /api/food, /api/pharmacy, /api/marketplace).
 */
public abstract class AbstractVerticalAppController {

    private final VerticalAppSupportService support;
    private final AuthHelper authHelper;

    protected AbstractVerticalAppController(VerticalAppSupportService support, AuthHelper authHelper) {
        this.support = support;
        this.authHelper = authHelper;
    }

    protected abstract String verticalKey();
    protected abstract String appName();
    protected abstract String itemsTable();
    protected abstract String cartTable();
    protected abstract String ordersTable();

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Long> counts = support.tableCountsByVertical()
                .getOrDefault(support.normalizeVertical(verticalKey()), Map.of());
        return Map.of(
                "app", appName(),
                "vertical", verticalKey(),
                "tables", Map.of(
                        "items", itemsTable(),
                        "cart", cartTable(),
                        "orders", ordersTable()
                ),
                "counts", counts
        );
    }

    @GetMapping("/products")
    public List<ProductEntity> listProducts() {
        return support.listVerticalProducts(verticalKey());
    }

    @GetMapping("/sellers")
    public List<Map<String, Object>> listSellers(
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng,
            @RequestParam(required = false) String city
    ) {
        return support.listVerticalSellers(verticalKey(), lat, lng, city);
    }

    @GetMapping("/cart")
    public List<? extends BaseVerticalCartEntity> getCart() {
        return support.getCart(verticalKey(), authHelper.requirePrincipal());
    }

    @PostMapping("/cart")
    public BaseVerticalCartEntity addToCart(@RequestBody Map<String, Object> body) {
        return support.addToCart(verticalKey(), authHelper.requirePrincipal(), body);
    }

    @PatchMapping("/cart/{cartItemId}")
    public ResponseEntity<BaseVerticalCartEntity> updateCartQty(
            @PathVariable String cartItemId,
            @RequestBody Map<String, Object> body
    ) {
        int qty = body.get("quantity") instanceof Number n ? n.intValue() : 1;
        BaseVerticalCartEntity updated = support.updateCartQty(verticalKey(), authHelper.requirePrincipal(), cartItemId, qty);
        return updated == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(updated);
    }

    @DeleteMapping("/cart/{cartItemId}")
    public ResponseEntity<Void> removeCartItem(@PathVariable String cartItemId) {
        support.deleteCartItem(verticalKey(), authHelper.requirePrincipal(), cartItemId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/orders")
    public List<? extends BaseVerticalOrderEntity> listOrders() {
        return support.listBuyerOrders(verticalKey(), authHelper.requirePrincipal());
    }

    @PostMapping("/orders/checkout")
    public Map<String, Object> checkout(@RequestBody Map<String, Object> body) {
        return support.checkout(verticalKey(), authHelper.requirePrincipal(), body);
    }
}
