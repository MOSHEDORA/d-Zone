package com.dzone.app.service;

import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;

@Service
public class CustomerRecommendationService {

    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "for", "with", "from", "your", "new", "set", "pack", "size",
            "men", "women", "kids", "all", "one", "best", "top", "buy", "free", "cod"
    );

    private final ProductRepository productRepo;
    private final ProductViewRepository viewRepo;
    private final CartItemRepository cartRepo;
    private final OrderRepository orderRepo;
    private final SellerStoreRepository sellerRepo;
    private final VendorLocationRepository vendorLocationRepo;

    public CustomerRecommendationService(
            ProductRepository productRepo,
            ProductViewRepository viewRepo,
            CartItemRepository cartRepo,
            OrderRepository orderRepo,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo
    ) {
        this.productRepo = productRepo;
        this.viewRepo = viewRepo;
        this.cartRepo = cartRepo;
        this.orderRepo = orderRepo;
        this.sellerRepo = sellerRepo;
        this.vendorLocationRepo = vendorLocationRepo;
    }

    public ProductViewEntity recordProductView(String userId, String productId) {
        if (userId == null || userId.isBlank() || productId == null || productId.isBlank()) {
            return null;
        }
        ProductEntity prod = productRepo.findById(productId).orElse(null);
        if (prod == null) return null;

        ProductViewEntity view = viewRepo.findByUserIdAndProductId(userId, productId)
                .orElseGet(() -> {
                    ProductViewEntity v = new ProductViewEntity();
                    v.setViewId("pv_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
                    v.setUserId(userId);
                    v.setProductId(productId);
                    v.setViewCount(0);
                    return v;
                });

        view.setCategory(nullSafe(prod.getCategory()));
        view.setSubCategory(nullSafe(prod.getSubCategory()));
        view.setBrand(nullSafe(prod.getBrand()));
        view.setPrice(prod.getPrice());
        view.setViewCount(view.getViewCount() + 1);
        view.setLastViewedAt(Instant.now());
        ProductViewEntity saved = viewRepo.save(view);

        // Cap stored history to the 50 most recently viewed products per user
        List<ProductViewEntity> allViews = viewRepo.findByUserIdOrderByLastViewedAtDesc(userId);
        if (allViews.size() > 50) {
            viewRepo.deleteAll(allViews.subList(50, allViews.size()));
        }
        return saved;
    }

    public Map<String, Object> recommend(String userId, String seedProductId, int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 24));
        List<ProductEntity> active = productRepo.findByStatusOrderByCreatedAtDesc("active");
        if (active.isEmpty()) {
            return Map.of("ok", true, "source", "empty", "reason", "No products available yet.", "products", List.of());
        }

        Map<String, ProductEntity> byId = new LinkedHashMap<>();
        for (ProductEntity p : active) byId.put(p.getProductId(), p);

        ProductEntity seed = (seedProductId != null && !seedProductId.isBlank())
                ? byId.get(seedProductId)
                : null;

        Map<String, Double> categoryWeights = new HashMap<>();
        Map<String, Double> subCategoryWeights = new HashMap<>();
        Map<String, Double> brandWeights = new HashMap<>();
        Map<String, Double> fabricWeights = new HashMap<>();
        Map<String, Double> colorWeights = new HashMap<>();
        Map<String, Double> tokenWeights = new HashMap<>();
        List<Double> refPrices = new ArrayList<>();
        Set<String> excludeIds = new HashSet<>();

        int ordersCount = 0;
        int cartCount = 0;
        int viewsCount = 0;

        if (seed != null) {
            excludeIds.add(seed.getProductId());
            accumulateProduct(seed, 5.0, categoryWeights, subCategoryWeights, brandWeights, fabricWeights, colorWeights, tokenWeights, refPrices);
        }

        if (userId != null && !userId.isBlank()) {
            List<OrderEntity> orders = orderRepo.findByBuyerIdOrderByCreatedAtDesc(userId);
            for (int i = 0; i < Math.min(orders.size(), 20); i++) {
                OrderEntity o = orders.get(i);
                ordersCount++;
                if (seed == null) excludeIds.add(o.getProductId());
                ProductEntity p = byId.get(o.getProductId());
                double w = (seed == null ? 3.2 : 0.8) * Math.max(0.5, 1.0 - (i * 0.03));
                if (p != null) {
                    accumulateProduct(p, w, categoryWeights, subCategoryWeights, brandWeights, fabricWeights, colorWeights, tokenWeights, refPrices);
                } else {
                    accumulateTokens(o.getProductTitle(), w, tokenWeights);
                }
            }

            List<CartItemEntity> cart = cartRepo.findByUserId(userId);
            for (CartItemEntity ci : cart) {
                cartCount++;
                if (seed == null) excludeIds.add(ci.getProductId());
                ProductEntity p = byId.get(ci.getProductId());
                double w = seed == null ? 2.6 : 0.6;
                if (p != null) {
                    accumulateProduct(p, w, categoryWeights, subCategoryWeights, brandWeights, fabricWeights, colorWeights, tokenWeights, refPrices);
                } else {
                    accumulateTokens(ci.getTitle(), w, tokenWeights);
                }
            }

            List<ProductViewEntity> views = viewRepo.findByUserIdOrderByLastViewedAtDesc(userId);
            for (int i = 0; i < Math.min(views.size(), 25); i++) {
                ProductViewEntity v = views.get(i);
                viewsCount++;
                ProductEntity p = byId.get(v.getProductId());
                double w = (seed == null ? 1.4 : 0.4)
                        * Math.min(2.0, 1.0 + Math.log1p(Math.max(1, v.getViewCount())) * 0.3)
                        * Math.max(0.4, 1.0 - (i * 0.03));
                if (p != null) {
                    accumulateProduct(p, w, categoryWeights, subCategoryWeights, brandWeights, fabricWeights, colorWeights, tokenWeights, refPrices);
                } else {
                    addWeight(categoryWeights, v.getCategory(), w * 0.7);
                    addWeight(subCategoryWeights, v.getSubCategory(), w * 0.9);
                    addWeight(brandWeights, v.getBrand(), w * 0.6);
                    if (v.getPrice() > 0) refPrices.add(v.getPrice());
                }
            }
        }

        double avgPrice = refPrices.isEmpty() ? 0.0 : refPrices.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
        boolean hasSignal = seed != null || ordersCount > 0 || cartCount > 0 || viewsCount > 0;

        List<Map.Entry<ProductEntity, Double>> scored = new ArrayList<>();
        for (ProductEntity candidate : active) {
            if (excludeIds.contains(candidate.getProductId())) continue;
            double score = 0.0;
            if (hasSignal) {
                score += categoryWeights.getOrDefault(norm(candidate.getCategory()), 0.0) * 12.0;
                score += subCategoryWeights.getOrDefault(norm(candidate.getSubCategory()), 0.0) * 18.0;
                score += brandWeights.getOrDefault(norm(candidate.getBrand()), 0.0) * 9.0;
                score += fabricWeights.getOrDefault(norm(candidate.getFabric()), 0.0) * 6.0;
                score += colorWeights.getOrDefault(norm(candidate.getColor()), 0.0) * 3.5;

                for (String tok : tokenize(candidate.getTitle() + " " + candidate.getSubCategory())) {
                    score += tokenWeights.getOrDefault(tok, 0.0) * 4.5;
                }

                if (avgPrice > 0 && candidate.getPrice() > 0) {
                    double ratio = Math.abs(candidate.getPrice() - avgPrice) / avgPrice;
                    if (ratio <= 0.35) score += 8.0;
                    else if (ratio <= 0.65) score += 3.5;
                }
            }
            // Mild popularity / availability tie-breaker
            if (candidate.getStock() > 0) score += 3.0;
            score += Math.min(8.0, candidate.getSoldCount() * 0.2);

            if (seed != null || !hasSignal || score > 3.0) {
                scored.add(Map.entry(candidate, score));
            }
        }

        // If strict filter excluded everything, relax to include any other active products
        if (scored.isEmpty()) {
            for (ProductEntity candidate : active) {
                if (seed != null && candidate.getProductId().equals(seed.getProductId())) continue;
                scored.add(Map.entry(candidate, (candidate.getStock() > 0 ? 2.0 : 0.0) + candidate.getSoldCount() * 0.1));
            }
        }

        scored.sort((a, b) -> Double.compare(b.getValue(), a.getValue()));
        List<ProductEntity> picked = new ArrayList<>();
        for (int i = 0; i < Math.min(scored.size(), safeLimit); i++) {
            picked.add(scored.get(i).getKey());
        }
        picked = VerticalAppSupportService.enrichProductLocations(picked, sellerRepo, vendorLocationRepo);

        String reason;
        String source;
        if (seed != null) {
            source = "similar_product";
            reason = "Similar to " + seed.getTitle();
        } else if (ordersCount > 0 || cartCount > 0 || viewsCount > 0) {
            source = "personalized";
            List<String> parts = new ArrayList<>();
            if (ordersCount > 0) parts.add("orders");
            if (cartCount > 0) parts.add("cart");
            if (viewsCount > 0) parts.add("views");
            reason = "Based on your " + String.join(", ", parts);
        } else {
            source = "popular";
            reason = "Popular picks across D-Zone";
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("source", source);
        out.put("reason", reason);
        out.put("signals", Map.of("orders", ordersCount, "cart", cartCount, "views", viewsCount));
        out.put("products", picked);
        return out;
    }

    private void accumulateProduct(
            ProductEntity p,
            double weight,
            Map<String, Double> catW,
            Map<String, Double> subCatW,
            Map<String, Double> brandW,
            Map<String, Double> fabricW,
            Map<String, Double> colorW,
            Map<String, Double> tokenW,
            List<Double> refPrices
    ) {
        addWeight(catW, p.getCategory(), weight);
        addWeight(subCatW, p.getSubCategory(), weight);
        addWeight(brandW, p.getBrand(), weight);
        addWeight(fabricW, p.getFabric(), weight);
        addWeight(colorW, p.getColor(), weight);
        accumulateTokens(p.getTitle() + " " + p.getSubCategory(), weight, tokenW);
        if (p.getPrice() > 0) refPrices.add(p.getPrice());
    }

    private void accumulateTokens(String text, double weight, Map<String, Double> tokenW) {
        for (String tok : tokenize(text)) {
            addWeight(tokenW, tok, weight * 0.5);
        }
    }

    private static void addWeight(Map<String, Double> map, String raw, double weight) {
        String key = norm(raw);
        if (key.isEmpty()) return;
        map.merge(key, weight, Double::sum);
    }

    private static String norm(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    private static String nullSafe(String raw) {
        return raw == null ? "" : raw.trim();
    }

    private static Set<String> tokenize(String raw) {
        Set<String> tokens = new HashSet<>();
        if (raw == null || raw.isBlank()) return tokens;
        for (String part : raw.toLowerCase(Locale.ROOT).split("[^a-z0-9]+")) {
            if (part.length() >= 3 && !STOP_WORDS.contains(part)) {
                tokens.add(part);
            }
        }
        return tokens;
    }
}
