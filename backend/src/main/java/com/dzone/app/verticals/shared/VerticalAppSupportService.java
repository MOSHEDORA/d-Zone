package com.dzone.app.verticals.shared;

import com.dzone.app.config.AppProperties;
import com.dzone.app.model.*;
import com.dzone.app.repository.*;
import com.dzone.app.security.AuthUserPrincipal;
import com.dzone.app.service.CommissionService;
import com.dzone.app.service.FeatureAvailabilityService;
import com.dzone.app.service.GeoDispatchService;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.ServiceMarketplaceService;
import com.dzone.app.service.ServiceRegionService;
import com.dzone.app.service.VerticalRegistryService;
import com.dzone.app.verticals.food.*;
import com.dzone.app.verticals.kirana.*;
import com.dzone.app.verticals.marketplace.*;
import com.dzone.app.verticals.pharmacy.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;

@Service
public class VerticalAppSupportService {

    private static final Set<String> HYPERLOCAL_VERTICALS = Set.of("kirana", "food", "medicines", "pharmacy");

    private final KiranaItemRepository kiranaItemRepo;
    private final FoodItemRepository foodItemRepo;
    private final MedicineItemRepository medicineItemRepo;
    private final MarketplaceItemRepository marketplaceItemRepo;

    private final KiranaCartRepository kiranaCartRepo;
    private final FoodCartRepository foodCartRepo;
    private final MedicineCartRepository medicineCartRepo;
    private final MarketplaceCartRepository marketplaceCartRepo;

    private final KiranaOrderRepository kiranaOrderRepo;
    private final FoodOrderRepository foodOrderRepo;
    private final MedicineOrderRepository medicineOrderRepo;
    private final MarketplaceOrderRepository marketplaceOrderRepo;

    private final ProductRepository productRepo;
    private final CartItemRepository cartRepo;
    private final OrderRepository orderRepo;
    private final SellerStoreRepository sellerRepo;
    private final VendorLocationRepository vendorLocationRepo;
    private final GeoDispatchService geoDispatchService;
    private final ServiceRegionService serviceRegionService;
    private final VerticalRegistryService verticalRegistryService;
    private final FeatureAvailabilityService featureAvailabilityService;
    private final CommissionService commissionService;
    private final RealtimeEventService sse;
    private final AppProperties properties;

    public VerticalAppSupportService(
            KiranaItemRepository kiranaItemRepo,
            FoodItemRepository foodItemRepo,
            MedicineItemRepository medicineItemRepo,
            MarketplaceItemRepository marketplaceItemRepo,
            KiranaCartRepository kiranaCartRepo,
            FoodCartRepository foodCartRepo,
            MedicineCartRepository medicineCartRepo,
            MarketplaceCartRepository marketplaceCartRepo,
            KiranaOrderRepository kiranaOrderRepo,
            FoodOrderRepository foodOrderRepo,
            MedicineOrderRepository medicineOrderRepo,
            MarketplaceOrderRepository marketplaceOrderRepo,
            ProductRepository productRepo,
            CartItemRepository cartRepo,
            OrderRepository orderRepo,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo,
            GeoDispatchService geoDispatchService,
            ServiceRegionService serviceRegionService,
            VerticalRegistryService verticalRegistryService,
            FeatureAvailabilityService featureAvailabilityService,
            CommissionService commissionService,
            RealtimeEventService sse,
            AppProperties properties
    ) {
        this.kiranaItemRepo = kiranaItemRepo;
        this.foodItemRepo = foodItemRepo;
        this.medicineItemRepo = medicineItemRepo;
        this.marketplaceItemRepo = marketplaceItemRepo;
        this.kiranaCartRepo = kiranaCartRepo;
        this.foodCartRepo = foodCartRepo;
        this.medicineCartRepo = medicineCartRepo;
        this.marketplaceCartRepo = marketplaceCartRepo;
        this.kiranaOrderRepo = kiranaOrderRepo;
        this.foodOrderRepo = foodOrderRepo;
        this.medicineOrderRepo = medicineOrderRepo;
        this.marketplaceOrderRepo = marketplaceOrderRepo;
        this.productRepo = productRepo;
        this.cartRepo = cartRepo;
        this.orderRepo = orderRepo;
        this.sellerRepo = sellerRepo;
        this.vendorLocationRepo = vendorLocationRepo;
        this.geoDispatchService = geoDispatchService;
        this.serviceRegionService = serviceRegionService;
        this.verticalRegistryService = verticalRegistryService;
        this.featureAvailabilityService = featureAvailabilityService;
        this.commissionService = commissionService;
        this.sse = sse;
        this.properties = properties;
    }

    public String normalizeVertical(String vertical) {
        String v = vertical == null ? "" : vertical.trim().toLowerCase();
        if ("groceries".equals(v) || "kirana".equals(v)) return "kirana";
        if ("food".equals(v)) return "food";
        if ("pharmacy".equals(v) || "medicines".equals(v) || "health".equals(v)) return "medicines";
        return "marketplace";
    }

    public List<ProductEntity> listVerticalProducts(String vertical) {
        String norm = normalizeVertical(vertical);
        List<? extends BaseVerticalItemEntity> rows = switch (norm) {
            case "kirana" -> kiranaItemRepo.findAllByOrderByCreatedAtDesc();
            case "food" -> foodItemRepo.findAllByOrderByCreatedAtDesc();
            case "medicines" -> medicineItemRepo.findAllByOrderByCreatedAtDesc();
            default -> marketplaceItemRepo.findAllByOrderByCreatedAtDesc();
        };
        if (rows.isEmpty()) return List.of();

        List<String> ids = rows.stream().map(BaseVerticalItemEntity::getProductId).toList();
        Map<String, ProductEntity> prodMap = new LinkedHashMap<>();
        for (ProductEntity p : productRepo.findAllById(ids)) {
            prodMap.put(p.getProductId(), p);
        }
        List<ProductEntity> out = new ArrayList<>();
        for (BaseVerticalItemEntity r : rows) {
            ProductEntity p = prodMap.get(r.getProductId());
            if (p != null && "active".equalsIgnoreCase(p.getStatus())) {
                out.add(p);
            }
        }
        return enrichProductLocations(out, sellerRepo, vendorLocationRepo);
    }

    public static List<ProductEntity> enrichProductLocations(
            List<ProductEntity> products,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo
    ) {
        if (products == null || products.isEmpty()) return List.of();
        Map<String, SellerStoreEntity> storeMap = new HashMap<>();
        for (SellerStoreEntity s : sellerRepo.findAll()) {
            storeMap.put(s.getSellerId(), s);
        }
        Map<String, VendorLocationEntity> locMap = new HashMap<>();
        for (VendorLocationEntity vl : vendorLocationRepo.findAll()) {
            if ("seller".equalsIgnoreCase(vl.getVendorType())) {
                locMap.put(vl.getVendorId(), vl);
            }
        }
        for (ProductEntity p : products) {
            String sid = p.getSellerId() == null ? "" : p.getSellerId();
            SellerStoreEntity store = storeMap.get(sid);
            VendorLocationEntity loc = locMap.get(sid);
            String city = "";
            if (loc != null && loc.getCity() != null && !loc.getCity().isBlank()) {
                city = loc.getCity().trim();
            } else if (store != null && store.getCity() != null && !store.getCity().isBlank()) {
                city = store.getCity().trim();
            }
            p.setSellerCity(city);
            p.setSellerAreaName(loc != null && loc.getAreaName() != null ? loc.getAreaName().trim() : "");
            String resolvedSellerPin = "";
            if (loc != null && loc.getPostalCode() != null && !loc.getPostalCode().isBlank()) {
                resolvedSellerPin = loc.getPostalCode().trim();
            } else if (store != null && store.getPostalCode() != null && !store.getPostalCode().isBlank()) {
                resolvedSellerPin = store.getPostalCode().trim();
            }
            p.setSellerPostalCode(resolvedSellerPin);
            if (p.getStockPincode().isBlank() && !resolvedSellerPin.isBlank()) {
                p.setStockPincode(resolvedSellerPin);
            }
        }
        return products;
    }

    public List<Map<String, Object>> listVerticalSellers(String vertical, Double lat, Double lng, String city) {
        String norm = normalizeVertical(vertical);
        String targetCat = switch (norm) {
            case "kirana" -> "Groceries & Essentials";
            case "food" -> "Food & Restaurants";
            case "medicines" -> "Health & Wellness";
            default -> "";
        };
        boolean enforce20Km = HYPERLOCAL_VERTICALS.contains(norm);
        double buyerLat = lat != null ? lat : 0.0;
        double buyerLng = lng != null ? lng : 0.0;
        boolean hasBuyerCoords = Math.abs(buyerLat) > 0.001 || Math.abs(buyerLng) > 0.001;
        if (!hasBuyerCoords && city != null && !city.isBlank()) {
            Map<String, Object> loc = geoDispatchService.locate(city, "", "");
            buyerLat = ((Number) loc.getOrDefault("lat", 0.0)).doubleValue();
            buyerLng = ((Number) loc.getOrDefault("lng", 0.0)).doubleValue();
            hasBuyerCoords = Math.abs(buyerLat) > 0.001 || Math.abs(buyerLng) > 0.001;
        }

        Set<String> activeSellerIds = new HashSet<>();
        for (ProductEntity p : listVerticalProducts(norm)) {
            if ("active".equals(p.getStatus()) && p.getStock() > 0) {
                activeSellerIds.add(p.getSellerId());
            }
        }

        List<VendorLocationEntity> online = vendorLocationRepo.findByVendorTypeAndIsOnlineTrue("seller");
        List<Map<String, Object>> res = new ArrayList<>();
        for (VendorLocationEntity v : online) {
            boolean matchesCat = targetCat.isBlank()
                    ? v.getCategories().stream().anyMatch(c ->
                        !c.equalsIgnoreCase("Groceries & Essentials") &&
                        !c.equalsIgnoreCase("Food & Restaurants") &&
                        !c.equalsIgnoreCase("Health & Wellness")) || activeSellerIds.contains(v.getVendorId())
                    : v.getCategories().contains(targetCat) || activeSellerIds.contains(v.getVendorId());
            if (!matchesCat) continue;

            double dist = hasBuyerCoords && v.isHasCoords()
                    ? ServiceMarketplaceService.haversineKm(buyerLat, buyerLng, v.getLat(), v.getLng())
                    : -1.0;
            if (enforce20Km && hasBuyerCoords && dist > 20.0) continue;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("vendorId", v.getVendorId());
            row.put("businessName", v.getBusinessName());
            row.put("ownerName", v.getOwnerName());
            row.put("city", v.getCity());
            row.put("areaName", v.getAreaName());
            row.put("postalCode", v.getPostalCode());
            row.put("lat", v.getLat());
            row.put("lng", v.getLng());
            row.put("hasCoords", v.isHasCoords());
            row.put("categories", v.getCategories());
            row.put("distanceKm", dist >= 0 ? Math.round(dist * 100.0) / 100.0 : null);
            row.put("maxRadiusKm", enforce20Km ? 20 : null);
            res.add(row);
        }
        return res;
    }

    public List<? extends BaseVerticalCartEntity> getCart(String vertical, AuthUserPrincipal principal) {
        String norm = normalizeVertical(vertical);
        return switch (norm) {
            case "kirana" -> kiranaCartRepo.findByUserId(principal.uid());
            case "food" -> foodCartRepo.findByUserId(principal.uid());
            case "medicines" -> medicineCartRepo.findByUserId(principal.uid());
            default -> marketplaceCartRepo.findByUserId(principal.uid());
        };
    }

    @Transactional
    public BaseVerticalCartEntity addToCart(String vertical, AuthUserPrincipal principal, Map<String, Object> body) {
        String norm = normalizeVertical(vertical);
        featureAvailabilityService.assertActive(norm);
        String productId = str(body.get("productId"));
        String size = clamp(strOr(body.get("size"), "Standard"), 32);
        int qty = Math.max(1, Math.min(20, intVal(body.get("quantity"), 1)));

        ProductEntity product = productRepo.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found."));
        if (!"active".equalsIgnoreCase(product.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, product.getTitle() + " is currently inactive or unavailable.");
        }
        String prodVert = verticalForCategory(product.getCategory());
        if (!norm.equals(prodVert)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Product belongs to '" + prodVert + "' app, not '" + norm + "'.");
        }

        String id = principal.uid() + "__" + productId + "__" + size.replaceAll("[^a-zA-Z0-9_\\-]", "_");
        BaseVerticalCartEntity existing = switch (norm) {
            case "kirana" -> kiranaCartRepo.findById(id).orElse(null);
            case "food" -> foodCartRepo.findById(id).orElse(null);
            case "medicines" -> medicineCartRepo.findById(id).orElse(null);
            default -> marketplaceCartRepo.findById(id).orElse(null);
        };
        BaseVerticalCartEntity target = existing != null ? existing : switch (norm) {
            case "kirana" -> new KiranaCartItemEntity();
            case "food" -> new FoodCartItemEntity();
            case "medicines" -> new MedicineCartItemEntity();
            default -> new MarketplaceCartItemEntity();
        };

        if (existing != null) {
            target.setQuantity(Math.min(20, target.getQuantity() + qty));
        } else {
            target.setCartItemId(id);
            target.setUserId(principal.uid());
            target.setProductId(product.getProductId());
            target.setSellerId(product.getSellerId());
            target.setStoreName(product.getStoreName());
            target.setTitle(product.getTitle());
            target.setBrand(product.getBrand());
            target.setImageUrl(product.getImageUrl());
            target.setSize(size);
            target.setColor(product.getColor());
            target.setPrice(product.getPrice());
            target.setMrp(product.getMrp());
            target.setQuantity(qty);
            target.setCategory(product.getCategory());
            target.setVertical("medicines".equals(norm) ? "medicines" : ("marketplace".equals(norm) ? "others" : norm));
        }

        BaseVerticalCartEntity saved = switch (norm) {
            case "kirana" -> kiranaCartRepo.save((KiranaCartItemEntity) target);
            case "food" -> foodCartRepo.save((FoodCartItemEntity) target);
            case "medicines" -> medicineCartRepo.save((MedicineCartItemEntity) target);
            default -> marketplaceCartRepo.save((MarketplaceCartItemEntity) target);
        };

        // Keep unified cart_items synced cleanly without circular bean dependencies
        CartItemEntity unifiedCart = cartRepo.findById(id).orElseGet(CartItemEntity::new);
        unifiedCart.setCartItemId(saved.getCartItemId());
        unifiedCart.setUserId(saved.getUserId());
        unifiedCart.setProductId(saved.getProductId());
        unifiedCart.setSellerId(saved.getSellerId());
        unifiedCart.setStoreName(saved.getStoreName());
        unifiedCart.setTitle(saved.getTitle());
        unifiedCart.setBrand(saved.getBrand());
        unifiedCart.setImageUrl(saved.getImageUrl());
        unifiedCart.setSize(saved.getSize());
        unifiedCart.setColor(saved.getColor());
        unifiedCart.setPrice(saved.getPrice());
        unifiedCart.setMrp(saved.getMrp());
        unifiedCart.setQuantity(saved.getQuantity());
        unifiedCart.setCategory(saved.getCategory());
        unifiedCart.setVertical(saved.getVertical());
        cartRepo.save(unifiedCart);

        sse.publish("cart", principal.uid());
        return saved;
    }

    @Transactional
    public BaseVerticalCartEntity updateCartQty(String vertical, AuthUserPrincipal principal, String cartItemId, int qty) {
        String norm = normalizeVertical(vertical);
        BaseVerticalCartEntity item = switch (norm) {
            case "kirana" -> kiranaCartRepo.findById(cartItemId).orElse(null);
            case "food" -> foodCartRepo.findById(cartItemId).orElse(null);
            case "medicines" -> medicineCartRepo.findById(cartItemId).orElse(null);
            default -> marketplaceCartRepo.findById(cartItemId).orElse(null);
        };
        if (item == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Cart item not found in " + norm + " bag.");
        }
        if (!item.getUserId().equals(principal.uid())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your cart item.");
        }

        if (qty <= 0) {
            deleteVerticalCartById(norm, cartItemId);
            cartRepo.findById(cartItemId).ifPresent(cartRepo::delete);
            sse.publish("cart", principal.uid());
            return null;
        }
        item.setQuantity(Math.min(20, qty));
        BaseVerticalCartEntity saved = switch (norm) {
            case "kirana" -> kiranaCartRepo.save((KiranaCartItemEntity) item);
            case "food" -> foodCartRepo.save((FoodCartItemEntity) item);
            case "medicines" -> medicineCartRepo.save((MedicineCartItemEntity) item);
            default -> marketplaceCartRepo.save((MarketplaceCartItemEntity) item);
        };
        cartRepo.findById(cartItemId).ifPresent(c -> {
            c.setQuantity(saved.getQuantity());
            cartRepo.save(c);
        });
        sse.publish("cart", principal.uid());
        return saved;
    }

    @Transactional
    public void deleteCartItem(String vertical, AuthUserPrincipal principal, String cartItemId) {
        updateCartQty(vertical, principal, cartItemId, 0);
    }

    public void syncCartItemFromUnified(CartItemEntity src) {
        if (src == null || src.getCartItemId() == null) return;
        String norm = normalizeVertical(
                (src.getVertical() != null && !src.getVertical().isBlank() && !"others".equalsIgnoreCase(src.getVertical()))
                        ? src.getVertical()
                        : verticalForCategory(src.getCategory())
        );
        BaseVerticalCartEntity dst = switch (norm) {
            case "kirana" -> kiranaCartRepo.findById(src.getCartItemId()).orElseGet(KiranaCartItemEntity::new);
            case "food" -> foodCartRepo.findById(src.getCartItemId()).orElseGet(FoodCartItemEntity::new);
            case "medicines" -> medicineCartRepo.findById(src.getCartItemId()).orElseGet(MedicineCartItemEntity::new);
            default -> marketplaceCartRepo.findById(src.getCartItemId()).orElseGet(MarketplaceCartItemEntity::new);
        };
        dst.setCartItemId(src.getCartItemId());
        dst.setUserId(src.getUserId());
        dst.setProductId(src.getProductId());
        dst.setSellerId(src.getSellerId());
        dst.setStoreName(src.getStoreName());
        dst.setTitle(src.getTitle());
        dst.setBrand(src.getBrand());
        dst.setImageUrl(src.getImageUrl());
        dst.setSize(src.getSize());
        dst.setColor(src.getColor());
        dst.setPrice(src.getPrice());
        dst.setMrp(src.getMrp());
        dst.setQuantity(src.getQuantity());
        dst.setCategory(src.getCategory());
        dst.setVertical(src.getVertical());
        switch (norm) {
            case "kirana" -> kiranaCartRepo.save((KiranaCartItemEntity) dst);
            case "food" -> foodCartRepo.save((FoodCartItemEntity) dst);
            case "medicines" -> medicineCartRepo.save((MedicineCartItemEntity) dst);
            default -> marketplaceCartRepo.save((MarketplaceCartItemEntity) dst);
        }
    }

    public void removeCartItemFromAllDedicated(String cartItemId) {
        if (cartItemId == null || cartItemId.isBlank()) return;
        kiranaCartRepo.findById(cartItemId).ifPresent(kiranaCartRepo::delete);
        foodCartRepo.findById(cartItemId).ifPresent(foodCartRepo::delete);
        medicineCartRepo.findById(cartItemId).ifPresent(medicineCartRepo::delete);
        marketplaceCartRepo.findById(cartItemId).ifPresent(marketplaceCartRepo::delete);
    }

    @Transactional
    public void syncAllOrdersAndCarts() {
        for (CartItemEntity ci : cartRepo.findAll()) {
            syncCartItemFromUnified(ci);
        }
        for (OrderEntity ord : orderRepo.findAll()) {
            String cat = "";
            if (ord.getProductId() != null) {
                cat = productRepo.findById(ord.getProductId()).map(ProductEntity::getCategory).orElse("");
            }
            String norm = verticalForCategory(cat);
            if ("marketplace".equals(norm) && ord.getOrderNumber() != null) {
                if (ord.getOrderNumber().startsWith("KRN-")) norm = "kirana";
                else if (ord.getOrderNumber().startsWith("FOD-")) norm = "food";
                else if (ord.getOrderNumber().startsWith("MED-")) norm = "medicines";
            }
            saveIntoDedicatedOrderTable(norm, ord);
        }
    }

    public Map<String, Map<String, Long>> tableCountsByVertical() {
        Map<String, Map<String, Long>> out = new LinkedHashMap<>();
        out.put("kirana", Map.of("items", kiranaItemRepo.count(), "cart", kiranaCartRepo.count(), "orders", kiranaOrderRepo.count()));
        out.put("food", Map.of("items", foodItemRepo.count(), "cart", foodCartRepo.count(), "orders", foodOrderRepo.count()));
        out.put("medicines", Map.of("items", medicineItemRepo.count(), "cart", medicineCartRepo.count(), "orders", medicineOrderRepo.count()));
        out.put("marketplace", Map.of("items", marketplaceItemRepo.count(), "cart", marketplaceCartRepo.count(), "orders", marketplaceOrderRepo.count()));
        return out;
    }

    @Transactional
    public List<? extends BaseVerticalOrderEntity> listBuyerOrders(String vertical, AuthUserPrincipal principal) {
        String norm = normalizeVertical(vertical);
        return switch (norm) {
            case "kirana" -> kiranaOrderRepo.findByBuyerIdOrderByCreatedAtDesc(principal.uid());
            case "food" -> foodOrderRepo.findByBuyerIdOrderByCreatedAtDesc(principal.uid());
            case "medicines" -> medicineOrderRepo.findByBuyerIdOrderByCreatedAtDesc(principal.uid());
            default -> marketplaceOrderRepo.findByBuyerIdOrderByCreatedAtDesc(principal.uid());
        };
    }

    @Transactional
    public Map<String, Object> checkout(String vertical, AuthUserPrincipal principal, Map<String, Object> body) {
        String norm = normalizeVertical(vertical);
        featureAvailabilityService.assertActive(norm);
        List<? extends BaseVerticalCartEntity> items = getCart(norm, principal);
        if (items.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Your " + norm + " shopping bag is empty.");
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
        String rawSpeedMode = str(body.get("deliverySpeedMode")).toLowerCase();
        String deliverySpeedMode = "quick".equals(rawSpeedMode)
                ? "quick"
                : ("scheduled".equals(rawSpeedMode) ? "scheduled" : "normal");
        String deliverySlot = clamp(str(body.get("deliverySlot")), 80);

        double feeRate = properties.getCommerce().getPlatformFeeRate();
        List<Map<String, Object>> createdSummaries = new ArrayList<>();
        List<String> orderNumbers = new ArrayList<>();

        for (BaseVerticalCartEntity ci : items) {
            ProductEntity prod = productRepo.findById(ci.getProductId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product no longer exists: " + ci.getTitle()));
            if (!"active".equals(prod.getStatus())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, prod.getTitle() + " is currently paused.");
            }
            Map<String, Integer> ss = new LinkedHashMap<>(prod.getSizeStock());
            int sizeAvail = ss.getOrDefault(ci.getSize(), prod.getStock());
            if (prod.getStock() < ci.getQuantity() || sizeAvail < ci.getQuantity()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Insufficient stock for " + prod.getTitle() + " (" + ci.getSize() + ").");
            }
            if (ss.containsKey(ci.getSize())) {
                ss.put(ci.getSize(), Math.max(0, sizeAvail - ci.getQuantity()));
                prod.setSizeStock(ss);
            }
            prod.setStock(Math.max(0, prod.getStock() - ci.getQuantity()));
            if (prod.getStock() <= 0 && prod.getOutOfStockSince() == null) {
                prod.setOutOfStockSince(Instant.now());
            }
            prod.setSoldCount(prod.getSoldCount() + ci.getQuantity());

            double unitPrice = prod.getPrice();
            double totalAmount = Math.round(unitPrice * ci.getQuantity() * 100.0) / 100.0;
            double effectiveFeeRate = commissionService.resolveCommissionRate(prod.getSellerId(), prod.getCategory());
            double platformFee = Math.round(totalAmount * effectiveFeeRate * 100.0) / 100.0;
            double sellerNet = Math.round((totalAmount - platformFee) * 100.0) / 100.0;

            String prefix = switch (norm) {
                case "kirana" -> "KRN";
                case "food" -> "FOD";
                case "medicines" -> "MED";
                default -> "MKT";
            };
            String orderId = "ord_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
            String orderNumber = prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();

            prod.setLastOrderId(orderId);
            productRepo.save(prod);
            verticalRegistryService.syncProductToVerticalTable(prod);

            OrderEntity unified = new OrderEntity();
            unified.setOrderId(orderId);
            unified.setOrderNumber(orderNumber);
            unified.setBuyerId(principal.uid());
            unified.setBuyerName(buyerName);
            unified.setBuyerPhone(buyerPhone);
            unified.setShippingAddress(shippingAddress);
            unified.setShippingCity(shippingCity);
            unified.setShippingPostalCode(shippingPostalCode);
            unified.setSellerId(prod.getSellerId());
            unified.setStoreName(prod.getStoreName());
            unified.setProductId(prod.getProductId());
            unified.setProductTitle(prod.getTitle());
            unified.setProductImage(prod.getImageUrl());
            unified.setSize(ci.getSize());
            unified.setQuantity(ci.getQuantity());
            unified.setUnitPrice(unitPrice);
            unified.setTotalAmount(totalAmount);
            unified.setPlatformFee(platformFee);
            unified.setCommissionRate(effectiveFeeRate);
            String reqIdempKey = clamp(str(body.get("idempotencyKey")), 120);
            if (!reqIdempKey.isBlank()) unified.setIdempotencyKey(reqIdempKey);
            unified.setSellerNetAmount(sellerNet);
            unified.setPaymentMethod(paymentMethod);
            unified.setStatus("placed");
            unified.setTrackingCode("");
            String sla = verticalRegistryService.deliverySlaForCategory(prod.getCategory());
            boolean sameDay = HYPERLOCAL_VERTICALS.contains(norm);
            unified.setDeliverySpeedMode(deliverySpeedMode);
            String effectiveSlot = !deliverySlot.isBlank()
                    ? deliverySlot
                    : (sameDay ? "Express · Same-Day" : "Standard (2–5 Days)");
            unified.setDeliverySlot(effectiveSlot);
            unified.setSameDayDelivery(sameDay && !"scheduled".equals(deliverySpeedMode));
            unified.setDeliverySla("scheduled".equals(deliverySpeedMode) && !deliverySlot.isBlank()
                    ? "Scheduled · " + deliverySlot
                    : sla);
            orderRepo.save(unified);

            // Save directly into the vertical's dedicated SQL order table
            saveIntoDedicatedOrderTable(norm, unified);

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("orderId", orderId);
            summary.put("orderNumber", orderNumber);
            summary.put("sellerId", prod.getSellerId());
            summary.put("storeName", prod.getStoreName());
            summary.put("productId", prod.getProductId());
            summary.put("productTitle", prod.getTitle());
            summary.put("category", prod.getCategory());
            summary.put("size", ci.getSize());
            summary.put("quantity", ci.getQuantity());
            summary.put("totalAmount", totalAmount);
            summary.put("deliverySla", sla);
            summary.put("sameDayDelivery", sameDay);
            createdSummaries.add(summary);
            orderNumbers.add(orderNumber);

            cartRepo.findById(ci.getCartItemId()).ifPresent(cartRepo::delete);
        }

        switch (norm) {
            case "kirana" -> kiranaCartRepo.deleteByUserId(principal.uid());
            case "food" -> foodCartRepo.deleteByUserId(principal.uid());
            case "medicines" -> medicineCartRepo.deleteByUserId(principal.uid());
            default -> marketplaceCartRepo.deleteByUserId(principal.uid());
        }

        sse.publish("orders", null);
        sse.publish("products", null);
        sse.publish("cart", principal.uid());
        return Map.of("vertical", norm, "orderIds", orderNumbers, "orders", createdSummaries);
    }

    public void saveIntoDedicatedOrderTable(String vertical, OrderEntity src) {
        if (src == null || src.getOrderId() == null) return;
        String norm = normalizeVertical(vertical);
        BaseVerticalOrderEntity dst = switch (norm) {
            case "kirana" -> kiranaOrderRepo.findById(src.getOrderId()).orElseGet(KiranaOrderEntity::new);
            case "food" -> foodOrderRepo.findById(src.getOrderId()).orElseGet(FoodOrderEntity::new);
            case "medicines" -> medicineOrderRepo.findById(src.getOrderId()).orElseGet(MedicineOrderEntity::new);
            default -> marketplaceOrderRepo.findById(src.getOrderId()).orElseGet(MarketplaceOrderEntity::new);
        };
        dst.setOrderId(src.getOrderId());
        dst.setOrderNumber(src.getOrderNumber());
        dst.setBuyerId(src.getBuyerId());
        dst.setBuyerName(src.getBuyerName());
        dst.setBuyerPhone(src.getBuyerPhone());
        dst.setShippingAddress(src.getShippingAddress());
        dst.setShippingCity(src.getShippingCity());
        dst.setShippingPostalCode(src.getShippingPostalCode());
        dst.setSellerId(src.getSellerId());
        dst.setStoreName(src.getStoreName());
        dst.setProductId(src.getProductId());
        dst.setProductTitle(src.getProductTitle());
        dst.setProductImage(src.getProductImage());
        dst.setSize(src.getSize());
        dst.setQuantity(src.getQuantity());
        dst.setUnitPrice(src.getUnitPrice());
        dst.setTotalAmount(src.getTotalAmount());
        dst.setPlatformFee(src.getPlatformFee());
        dst.setSellerNetAmount(src.getSellerNetAmount());
        dst.setPaymentMethod(src.getPaymentMethod());
        dst.setStatus(src.getStatus());
        dst.setTrackingCode(src.getTrackingCode());
        dst.setDeliverySla(src.getDeliverySla());
        dst.setSameDayDelivery(src.isSameDayDelivery());
        dst.setCouponCode(src.getCouponCode());
        dst.setCouponDiscount(src.getCouponDiscount());
        dst.setLoyaltyPointsRedeemed(src.getLoyaltyPointsRedeemed());
        dst.setLoyaltyPointsEarned(src.getLoyaltyPointsEarned());
        dst.setDeliverySpeedMode(src.getDeliverySpeedMode());
        dst.setDeliverySlot(src.getDeliverySlot());
        if (dst.getCreatedAt() == null) {
            dst.setCreatedAt(src.getCreatedAt() != null ? src.getCreatedAt() : Instant.now());
        }
        dst.setUpdatedAt(src.getUpdatedAt() != null ? src.getUpdatedAt() : Instant.now());
        switch (norm) {
            case "kirana" -> kiranaOrderRepo.save((KiranaOrderEntity) dst);
            case "food" -> foodOrderRepo.save((FoodOrderEntity) dst);
            case "medicines" -> medicineOrderRepo.save((MedicineOrderEntity) dst);
            default -> marketplaceOrderRepo.save((MarketplaceOrderEntity) dst);
        }
    }

    private void deleteVerticalCartById(String norm, String id) {
        switch (norm) {
            case "kirana" -> kiranaCartRepo.deleteById(id);
            case "food" -> foodCartRepo.deleteById(id);
            case "medicines" -> medicineCartRepo.deleteById(id);
            default -> marketplaceCartRepo.deleteById(id);
        }
    }

    public static String verticalForCategory(String category) {
        String c = category == null ? "" : category.trim();
        if ("Groceries & Essentials".equalsIgnoreCase(c)) return "kirana";
        if ("Food & Restaurants".equalsIgnoreCase(c)) return "food";
        if ("Health & Wellness".equalsIgnoreCase(c)) return "medicines";
        return "marketplace";
    }

    private String str(Object o) { return o == null ? "" : String.valueOf(o).trim(); }
    private String strOr(Object o, String fb) { String s = str(o); return s.isEmpty() ? fb : s; }
    private String clamp(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
    private int intVal(Object o, int fb) {
        if (o instanceof Number n) return n.intValue();
        try { return o == null ? fb : Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return fb; }
    }
}
