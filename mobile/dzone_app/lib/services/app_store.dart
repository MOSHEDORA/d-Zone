import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/dzone_models.dart';
import '../theme/dzone_theme.dart';
import 'dzone_api.dart';

class AppStore extends ChangeNotifier {
  static const String _kToken = 'dzone_jwt_token';
  static const String _kUser = 'dzone_auth_user';
  static const String _kServerUrl = 'dzone_server_url';
  static const String _kCity = 'dzone_loc_city';
  static const String _kArea = 'dzone_loc_area';
  static const String _kPin = 'dzone_loc_pin';

  final DZoneApi api = DZoneApi();
  Timer? _syncTimer;

  bool initialized = false;
  bool loadingCatalog = false;
  bool locatingGps = false;
  String? errorMessage;

  AuthUser? user;
  UserProfile? profile;
  StorefrontSection activeSection = StorefrontSection.marketplace;
  bool isQuickDeliveryTab = true;
  bool isInstantServiceMode = true;
  String activeCategory = 'All';
  String searchQuery = '';
  String serviceSearchQuery = '';

  List<Product> products = [];
  List<Coupon> coupons = [];
  List<CartItem> cart = [];
  Set<String> wishlistIds = {};
  List<OrderRecord> orders = [];
  List<ServiceOffering> serviceOfferings = [];
  List<ServiceProvider> serviceProviders = [];
  List<ServiceBooking> serviceBookings = [];

  GeoLocation location = const GeoLocation(
    city: '',
    areaName: '',
    postalCode: '',
    formattedAddress: 'Detecting location...',
    lat: 0,
    lng: 0,
  );

  bool get isSignedIn => user != null && (api.token?.isNotEmpty ?? false);
  int get bagCount => cart.fold(0, (s, c) => s + c.quantity);
  double get bagSubtotal => cart.fold(0, (s, c) => s + c.price * c.quantity);
  int get walletPoints => profile?.loyaltyPoints ?? 50;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final savedUrl = prefs.getString(_kServerUrl);
    if (savedUrl != null && savedUrl.isNotEmpty) {
      api.baseUrl = savedUrl;
    }
    api.token = prefs.getString(_kToken);
    final savedUserJson = prefs.getString(_kUser);
    if (savedUserJson != null && savedUserJson.isNotEmpty) {
      try {
        user = AuthUser.fromJson(jsonDecode(savedUserJson) as Map<String, dynamic>);
      } catch (_) {}
    }

    final savedCity = prefs.getString(_kCity) ?? '';
    final savedArea = prefs.getString(_kArea) ?? '';
    final savedPin = prefs.getString(_kPin) ?? '';
    if (savedCity.isNotEmpty || savedPin.isNotEmpty) {
      location = GeoLocation(
        city: savedCity,
        areaName: savedArea,
        postalCode: savedPin,
        formattedAddress: [savedArea, savedCity, savedPin].where((e) => e.isNotEmpty).join(', '),
        lat: 0,
        lng: 0,
      );
    }

    initialized = true;
    notifyListeners();

    await refreshAll();
    // Silent auto-detect GPS on launch (same behavior as web app)
    unawaited(autoDetectLocation(silent: true));

    // Periodic background sync so Web + Android + iPhone stay synced like Flipkart/Amazon
    _syncTimer?.cancel();
    _syncTimer = Timer.periodic(const Duration(seconds: 25), (_) {
      unawaited(refreshAll(silent: true));
    });
  }

  @override
  void dispose() {
    _syncTimer?.cancel();
    super.dispose();
  }

  Future<void> setServerUrl(String url) async {
    final clean = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean.isEmpty) return;
    api.baseUrl = clean.startsWith('http') ? clean : 'https://$clean';
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kServerUrl, api.baseUrl);
    notifyListeners();
    await refreshAll();
  }

  Future<void> refreshAll({bool silent = false}) async {
    if (!silent) {
      loadingCatalog = true;
      errorMessage = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([
        api.fetchProducts(),
        api.fetchCoupons(),
        api.fetchServiceOfferings(),
        api.fetchServiceProviders(),
      ]);
      products = results[0] as List<Product>;
      coupons = results[1] as List<Coupon>;
      serviceOfferings = results[2] as List<ServiceOffering>;
      serviceProviders = results[3] as List<ServiceProvider>;

      if (isSignedIn) {
        final authed = await Future.wait([
          api.fetchProfile().catchError((_) => profile),
          api.fetchCart().catchError((_) => cart),
          api.fetchWishlistIds().catchError((_) => wishlistIds.toList()),
          api.fetchOrders().catchError((_) => orders),
          api.fetchServiceBookings().catchError((_) => serviceBookings),
        ]);
        profile = authed[0] as UserProfile?;
        cart = authed[1] as List<CartItem>;
        wishlistIds = (authed[2] as List<String>).toSet();
        orders = authed[3] as List<OrderRecord>;
        serviceBookings = authed[4] as List<ServiceBooking>;
      }
      errorMessage = null;
    } catch (e) {
      if (!silent) errorMessage = e.toString();
    } finally {
      loadingCatalog = false;
      notifyListeners();
    }
  }

  void setSection(StorefrontSection section) {
    activeSection = section;
    activeCategory = 'All';
    if (section == StorefrontSection.food || section == StorefrontSection.groceries) {
      isQuickDeliveryTab = true;
    }
    notifyListeners();
  }

  void setQuickTab(bool quick) {
    if (!quick && (activeSection == StorefrontSection.food || activeSection == StorefrontSection.groceries)) {
      return;
    }
    isQuickDeliveryTab = quick;
    notifyListeners();
  }

  void setInstantServiceMode(bool instant) {
    isInstantServiceMode = instant;
    notifyListeners();
  }

  void setCategory(String cat) {
    activeCategory = cat;
    notifyListeners();
  }

  void setSearchQuery(String q) {
    searchQuery = q;
    notifyListeners();
  }

  void setServiceSearchQuery(String q) {
    serviceSearchQuery = q;
    notifyListeners();
  }

  bool isProductNearBuyer(Product p) {
    if (p.isQuickOnly) return true;
    final bPin = location.postalCode.replaceAll(RegExp(r'\D'), '');
    final sPin = p.stockPincode.replaceAll(RegExp(r'\D'), '');
    if (bPin.length == 6 && sPin.length == 6) {
      if (bPin.substring(0, 3) == sPin.substring(0, 3)) return true;
    }
    final bCity = location.city.trim().toLowerCase();
    final sCity = p.sellerCity.trim().toLowerCase();
    if (bCity.isNotEmpty && sCity.isNotEmpty && bCity == sCity) return true;
    return bPin.isEmpty && bCity.isEmpty;
  }

  List<Product> get sectionProducts {
    return products.where((p) {
      switch (activeSection) {
        case StorefrontSection.groceries:
          return p.isGrocery;
        case StorefrontSection.food:
          return p.isFood;
        case StorefrontSection.pharmacy:
          return p.isPharmacy;
        case StorefrontSection.marketplace:
          return !p.isGrocery && !p.isFood && !p.isPharmacy;
      }
    }).toList();
  }

  int get quickCount => sectionProducts.where(isProductNearBuyer).length;
  int get normalCount => sectionProducts.where((p) => !isProductNearBuyer(p)).length;

  List<Product> get filteredProducts {
    final q = searchQuery.trim().toLowerCase();
    return sectionProducts.where((p) {
      if (activeSection == StorefrontSection.food || activeSection == StorefrontSection.groceries) {
        // Locked to Quick delivery only
      } else {
        final near = isProductNearBuyer(p);
        if (isQuickDeliveryTab && !near) return false;
        if (!isQuickDeliveryTab && near) return false;
      }
      if (activeCategory != 'All' && p.category.toLowerCase() != activeCategory.toLowerCase()) {
        return false;
      }
      if (q.isNotEmpty) {
        final hay = '${p.title} ${p.brand} ${p.category} ${p.subCategory} ${p.storeName} ${p.stockPincode}'.toLowerCase();
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();
  }

  Future<void> autoDetectLocation({bool silent = false}) async {
    locatingGps = true;
    if (!silent) notifyListeners();
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        if (!silent) errorMessage = 'Enable GPS / Location Services on your device.';
        return;
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied && !silent) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );
      final resolved = await api.reverseGeocode(pos.latitude, pos.longitude, pos.accuracy);
      location = resolved;
      await _persistLocation(resolved);
    } catch (e) {
      if (!silent) errorMessage = 'Could not detect GPS location: $e';
    } finally {
      locatingGps = false;
      notifyListeners();
    }
  }

  Future<void> setManualLocation(String input) async {
    if (input.trim().isEmpty) return;
    locatingGps = true;
    notifyListeners();
    try {
      final resolved = await api.locateQuery(input);
      location = resolved;
      await _persistLocation(resolved);
    } finally {
      locatingGps = false;
      notifyListeners();
    }
  }

  Future<void> _persistLocation(GeoLocation loc) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kCity, loc.city);
    await prefs.setString(_kArea, loc.areaName);
    await prefs.setString(_kPin, loc.postalCode);
  }

  Future<void> login(String email, String password) async {
    final (jwt, u) = await api.login(email, password);
    await _saveAuth(jwt, u);
    await refreshAll();
  }

  Future<void> register(String email, String password, String name, String mode) async {
    final (jwt, u) = await api.register(
      email: email,
      password: password,
      displayName: name,
      accountMode: mode,
    );
    await _saveAuth(jwt, u);
    await refreshAll();
  }

  Future<void> _saveAuth(String jwt, AuthUser u) async {
    api.token = jwt;
    user = u;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kToken, jwt);
    await prefs.setString(_kUser, jsonEncode(u.toJson()));
    notifyListeners();
  }

  Future<void> signOut() async {
    api.token = null;
    user = null;
    profile = null;
    cart = [];
    wishlistIds = {};
    orders = [];
    serviceBookings = [];
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kToken);
    await prefs.remove(_kUser);
    notifyListeners();
  }

  Future<void> addToBag(Product product, String size) async {
    await api.addToCart(productId: product.productId, size: size, quantity: 1);
    cart = await api.fetchCart();
    notifyListeners();
  }

  Future<void> updateCartQty(CartItem item, int qty) async {
    if (qty <= 0) {
      await api.removeCartItem(item.cartItemId);
    } else {
      await api.updateCartQty(item.cartItemId, qty);
    }
    cart = await api.fetchCart();
    notifyListeners();
  }

  Future<void> toggleWishlist(String productId) async {
    await api.toggleWishlist(productId);
    wishlistIds = (await api.fetchWishlistIds()).toSet();
    notifyListeners();
  }

  Future<List<OrderRecord>> placeOrder({
    required String name,
    required String phone,
    required String address,
    required String city,
    required String postalCode,
    required String paymentMethod,
    String? couponCode,
  }) async {
    final created = await api.checkout(
      buyerName: name,
      buyerPhone: phone,
      shippingAddress: address,
      shippingCity: city,
      shippingPostalCode: postalCode,
      paymentMethod: paymentMethod,
      couponCode: couponCode,
    );
    cart = await api.fetchCart();
    orders = await api.fetchOrders();
    notifyListeners();
    return created;
  }

  Future<void> cancelOrder(String orderId) async {
    await api.cancelOrder(orderId);
    orders = await api.fetchOrders();
    notifyListeners();
  }

  Future<void> updateProfile({
    required String displayName,
    required String phone,
    required String addressLine,
    required String city,
    required String postalCode,
    required String accountMode,
  }) async {
    profile = await api.updateProfile(
      displayName: displayName,
      phone: phone,
      addressLine: addressLine,
      city: city,
      postalCode: postalCode,
      accountMode: accountMode,
    );
    notifyListeners();
  }

  Future<void> bookService(Map<String, dynamic> payload) async {
    await api.createServiceBooking(payload);
    serviceBookings = await api.fetchServiceBookings();
    notifyListeners();
  }
}
