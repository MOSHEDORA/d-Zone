import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/dzone_models.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import 'dzone_api.dart';

class AppStore extends ChangeNotifier {
  static const String _kToken = 'dzone_jwt_token';
  static const String _kUser = 'dzone_auth_user';
  static const String _kSavedAccounts = 'dzone_saved_accounts_v1';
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

  // Auth & Role Access
  AuthUser? user;
  List<SavedAccountSession> savedAccounts = [];
  UserProfile? profile;
  AccessProfile access = const AccessProfile();
  GoogleAuthConfig googleConfig = const GoogleAuthConfig(configured: false, clientId: '');
  PaymentConfig paymentConfig = const PaymentConfig();

  // Storefront Navigation & Filters
  StorefrontSection activeSection = StorefrontSection.marketplace;
  bool isQuickDeliveryTab = false;
  bool isInstantServiceMode = true;
  String activeCategory = 'All';
  String searchQuery = '';
  String serviceSearchQuery = '';
  String sortKey = 'featured';

  // Buyer Catalog & Orders
  List<Product> products = [];
  List<Coupon> coupons = [];
  List<CartItem> cart = [];
  Set<String> wishlistIds = {};
  List<ShoppingListItem> shoppingList = [];
  List<OrderRecord> orders = [];
  List<ReturnRequest> buyerReturns = [];
  List<ServiceOffering> serviceOfferings = [];
  List<ServiceProvider> serviceProviders = [];
  List<ServiceBooking> serviceBookings = [];
  List<ServiceBooking> providerBookings = [];
  List<SupportTicket> supportTickets = [];

  // Seller & Service Supplier State
  SellerStore? sellerStore;
  SellerPayoutProfile? payoutProfile;
  List<Product> sellerProducts = [];
  List<OrderRecord> sellerOrders = [];
  List<DeliveryDispatch> sellerDispatches = [];
  List<PayoutRecord> sellerPayouts = [];
  List<ReturnRequest> sellerReturns = [];
  List<CustomerReview> sellerReviews = [];
  Map<String, SellerScore> sellerScores = {};
  VendorKycRecord? sellerKyc;
  VendorKycRecord? serviceSupplierKyc;
  ServiceProvider? myServiceProvider;
  List<ServiceAlert> serviceAlerts = [];
  List<GeoBroadcast> vendorBroadcasts = [];

  GeoLocation location = const GeoLocation(
    city: '',
    areaName: '',
    postalCode: '',
    formattedAddress: 'Detecting location...',
    lat: 0,
    lng: 0,
  );

  bool get isSignedIn => user != null && (api.token?.isNotEmpty ?? false);
  bool get isAdmin => access.isAdmin;
  bool get isEmployee => access.isEmployee;
  bool get isStaff => access.isAdmin || access.isEmployee;
  bool get isSellerMode =>
      (profile?.accountMode ?? user?.accountMode ?? 'buyer') == 'seller' || sellerStore != null;
  int get bagCount => cart.fold(0, (s, c) => s + c.quantity);
  double get bagSubtotal => cart.fold(0, (s, c) => s + c.price * c.quantity);
  int get walletPoints => profile?.loyaltyPoints ?? 50;

  List<Product> get wishlistProducts =>
      products.where((p) => wishlistIds.contains(p.productId)).toList();

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final savedUrl = prefs.getString(_kServerUrl);
    if (savedUrl != null && savedUrl.isNotEmpty) {
      api.baseUrl = savedUrl;
    }
    DZoneImage.defaultBaseUrl = api.baseUrl;
    api.token = prefs.getString(_kToken);
    final savedUserJson = prefs.getString(_kUser);
    if (savedUserJson != null && savedUserJson.isNotEmpty) {
      try {
        user = AuthUser.fromJson(jsonDecode(savedUserJson) as Map<String, dynamic>);
      } catch (_) {}
    }
    await _loadSavedAccounts(prefs);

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
    unawaited(autoDetectLocation(silent: true));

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
    DZoneImage.defaultBaseUrl = api.baseUrl;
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
        api.fetchGoogleConfig().catchError((_) => googleConfig),
        api.fetchPaymentConfig().catchError((_) => paymentConfig),
        api.fetchSellerScores().catchError((_) => sellerScores),
      ]);
      products = results[0] as List<Product>;
      coupons = results[1] as List<Coupon>;
      serviceOfferings = results[2] as List<ServiceOffering>;
      serviceProviders = results[3] as List<ServiceProvider>;
      googleConfig = results[4] as GoogleAuthConfig;
      paymentConfig = results[5] as PaymentConfig;
      sellerScores = results[6] as Map<String, SellerScore>;

      if (isSignedIn) {
        try {
          profile = await api.fetchProfile();
        } on ApiException catch (e) {
          if (e.statusCode == 401) {
            await signOut(removeCurrent: true);
            errorMessage = 'Session expired. Please sign in again or switch to another saved account.';
            return;
          }
        } catch (_) {}

        final authed = await Future.wait([
          api.fetchAccessProfile().catchError((_) => access),
          api.fetchCart().catchError((_) => cart),
          api.fetchWishlistIds().catchError((_) => wishlistIds.toList()),
          api.fetchShoppingList().catchError((_) => shoppingList),
          api.fetchOrders(scope: 'buyer').catchError((_) => orders),
          api.fetchReturns(scope: 'buyer').catchError((_) => buyerReturns),
          api.fetchServiceBookings(scope: 'buyer').catchError((_) => serviceBookings),
          api.fetchSupportTickets(scope: 'mine').catchError((_) => supportTickets),
          api.fetchMyKyc().catchError((_) => (seller: sellerKyc, serviceSupplier: serviceSupplierKyc)),
          api.fetchSellerStore(user!.uid).catchError((_) => sellerStore),
          api.fetchMyServiceProvider().catchError((_) => myServiceProvider),
        ]);
        access = authed[0] as AccessProfile;
        cart = authed[1] as List<CartItem>;
        wishlistIds = (authed[2] as List<String>).toSet();
        shoppingList = authed[3] as List<ShoppingListItem>;
        orders = authed[4] as List<OrderRecord>;
        buyerReturns = authed[5] as List<ReturnRequest>;
        serviceBookings = authed[6] as List<ServiceBooking>;
        supportTickets = authed[7] as List<SupportTicket>;
        final kycPair = authed[8] as ({VendorKycRecord? seller, VendorKycRecord? serviceSupplier});
        sellerKyc = kycPair.seller;
        serviceSupplierKyc = kycPair.serviceSupplier;
        sellerStore = authed[9] as SellerStore?;
        myServiceProvider = authed[10] as ServiceProvider?;
      }
      errorMessage = null;
    } catch (e) {
      if (!silent) errorMessage = e.toString();
    } finally {
      loadingCatalog = false;
      notifyListeners();
    }
  }

  Future<void> refreshSellerWorkspace() async {
    if (!isSignedIn) return;
    final res = await Future.wait([
      api.fetchSellerStore(user!.uid).catchError((_) => sellerStore),
      api.fetchMyPayoutProfile().catchError((_) => payoutProfile),
      api.fetchProducts(sellerId: user!.uid).catchError((_) => sellerProducts),
      api.fetchOrders(scope: 'seller').catchError((_) => sellerOrders),
      api.fetchDispatches(scope: 'seller').catchError((_) => sellerDispatches),
      api.fetchPayouts(scope: 'seller').catchError((_) => sellerPayouts),
      api.fetchReturns(scope: 'seller').catchError((_) => sellerReturns),
      api.fetchReviews(sellerId: user!.uid).catchError((_) => sellerReviews),
      api.fetchSellerScores().catchError((_) => sellerScores),
      api.fetchMyKyc().catchError((_) => (seller: sellerKyc, serviceSupplier: serviceSupplierKyc)),
      api.fetchGeoBroadcasts(scope: 'vendor').catchError((_) => vendorBroadcasts),
      api.fetchProducts().catchError((_) => products),
    ]);
    sellerStore = res[0] as SellerStore?;
    payoutProfile = res[1] as SellerPayoutProfile?;
    sellerProducts = res[2] as List<Product>;
    sellerOrders = res[3] as List<OrderRecord>;
    sellerDispatches = res[4] as List<DeliveryDispatch>;
    sellerPayouts = res[5] as List<PayoutRecord>;
    sellerReturns = res[6] as List<ReturnRequest>;
    sellerReviews = res[7] as List<CustomerReview>;
    sellerScores = res[8] as Map<String, SellerScore>;
    final kycPair = res[9] as ({VendorKycRecord? seller, VendorKycRecord? serviceSupplier});
    sellerKyc = kycPair.seller;
    serviceSupplierKyc = kycPair.serviceSupplier;
    vendorBroadcasts = res[10] as List<GeoBroadcast>;
    products = res[11] as List<Product>;
    notifyListeners();
  }

  Future<void> refreshServiceSupplierWorkspace() async {
    if (!isSignedIn) return;
    final res = await Future.wait([
      api.fetchMyServiceProvider().catchError((_) => myServiceProvider),
      api.fetchServiceOfferings().catchError((_) => serviceOfferings),
      api.fetchServiceAlerts().catchError((_) => serviceAlerts),
      api.fetchServiceBookings(scope: 'provider').catchError((_) => providerBookings),
      api.fetchMyKyc().catchError((_) => (seller: sellerKyc, serviceSupplier: serviceSupplierKyc)),
    ]);
    myServiceProvider = res[0] as ServiceProvider?;
    serviceOfferings = res[1] as List<ServiceOffering>;
    serviceAlerts = res[2] as List<ServiceAlert>;
    providerBookings = res[3] as List<ServiceBooking>;
    final kycPair = res[4] as ({VendorKycRecord? seller, VendorKycRecord? serviceSupplier});
    sellerKyc = kycPair.seller;
    serviceSupplierKyc = kycPair.serviceSupplier;
    notifyListeners();
  }

  // ==================== FILTERS ====================

  void setSection(StorefrontSection section) {
    activeSection = section;
    activeCategory = 'All';
    isQuickDeliveryTab = section == StorefrontSection.food || section == StorefrontSection.groceries;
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

  void setSortKey(String key) {
    sortKey = key;
    notifyListeners();
  }

  static const double kQuickDeliveryMaxKm = 20.0;

  static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
    const r = 6371.0;
    final dLat = (lat2 - lat1) * math.pi / 180.0;
    final dLng = (lng2 - lng1) * math.pi / 180.0;
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(lat1 * math.pi / 180.0) *
            math.cos(lat2 * math.pi / 180.0) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return r * c;
  }

  QuickRangeResult checkQuickRangeForProduct(
    Product p, {
    required String buyerCity,
    required String buyerPin,
    double sellerLat = 0,
    double sellerLng = 0,
    double buyerLat = 0,
    double buyerLng = 0,
  }) {
    final sPin = p.stockPincode.replaceAll(RegExp(r'\D'), '');
    final bPin = buyerPin.replaceAll(RegExp(r'\D'), '');
    final sCity = p.sellerCity.trim();
    final bCity = buyerCity.trim();

    if (!p.isQuickDeliveryEnabled && !p.isQuickOnly) {
      return QuickRangeResult(
        eligible: false,
        maxKm: kQuickDeliveryMaxKm,
        sellerPin: sPin,
        buyerPin: bPin,
        sellerCity: sCity,
        buyerCity: bCity,
        reason: '"${p.title}" is only offered with Normal Delivery.',
      );
    }

    if (sellerLat.abs() > 0.001 &&
        sellerLng.abs() > 0.001 &&
        buyerLat.abs() > 0.001 &&
        buyerLng.abs() > 0.001) {
      final km = (haversineKm(sellerLat, sellerLng, buyerLat, buyerLng) * 10).round() / 10;
      final ok = km <= kQuickDeliveryMaxKm;
      return QuickRangeResult(
        eligible: ok,
        distanceKm: km,
        maxKm: kQuickDeliveryMaxKm,
        sellerPin: sPin,
        buyerPin: bPin,
        sellerCity: sCity,
        buyerCity: bCity,
        reason: ok
            ? 'Quick Delivery available (~$km km away, within ${kQuickDeliveryMaxKm.toInt()} km range).'
            : 'Quick Delivery is only available within ${kQuickDeliveryMaxKm.toInt()} km of the seller. '
                '${sPin.isNotEmpty ? "PIN $sPin" : sCity} to ${bPin.isNotEmpty ? "PIN $bPin" : bCity} '
                'is ~${km.round()} km away. Please choose Normal Delivery.',
      );
    }

    if (sPin.length == 6 && bPin.length == 6) {
      final sameArea = sPin.substring(0, 3) == bPin.substring(0, 3);
      return QuickRangeResult(
        eligible: sameArea,
        distanceKm: -1,
        maxKm: kQuickDeliveryMaxKm,
        sellerPin: sPin,
        buyerPin: bPin,
        sellerCity: sCity,
        buyerCity: bCity,
        reason: sameArea
            ? 'Quick Delivery available in PIN zone ($sPin → $bPin).'
            : 'Quick Delivery is only available within ${kQuickDeliveryMaxKm.toInt()} km of the seller. '
                'PIN $sPin and PIN $bPin are in different delivery zones. Please choose Normal Delivery.',
      );
    }

    if (sCity.isNotEmpty && bCity.isNotEmpty) {
      final sameCity = sCity.toLowerCase() == bCity.toLowerCase();
      return QuickRangeResult(
        eligible: sameCity,
        distanceKm: -1,
        maxKm: kQuickDeliveryMaxKm,
        sellerPin: sPin,
        buyerPin: bPin,
        sellerCity: sCity,
        buyerCity: bCity,
        reason: sameCity
            ? 'Quick Delivery available in $bCity.'
            : 'Quick Delivery is only available within ${kQuickDeliveryMaxKm.toInt()} km of the seller '
                '($sCity to $bCity requires Normal Delivery).',
      );
    }

    return QuickRangeResult(
      eligible: false,
      distanceKm: -1,
      maxKm: kQuickDeliveryMaxKm,
      sellerPin: sPin,
      buyerPin: bPin,
      sellerCity: sCity,
      buyerCity: bCity,
      reason: 'Enter your 6-digit PIN code or city to check Quick Delivery availability (within 20 km).',
    );
  }

  bool isProductNearBuyer(Product p) {
    if (p.isQuickOnly) return true;
    if (!p.isQuickDeliveryEnabled) return false;
    final bPin = location.postalCode.replaceAll(RegExp(r'\D'), '');
    final sPin = p.stockPincode.replaceAll(RegExp(r'\D'), '');
    if (bPin.length == 6 && sPin.length == 6) {
      if (bPin.substring(0, 3) == sPin.substring(0, 3)) return true;
    }
    final bCity = location.city.trim().toLowerCase();
    final sCity = p.sellerCity.trim().toLowerCase();
    if (bCity.isNotEmpty && sCity.isNotEmpty && bCity == sCity) return true;
    return false;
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
  int get normalCount => sectionProducts.where((p) => !p.isQuickOnly).length;

  List<Product> get filteredProducts {
    final q = searchQuery.trim().toLowerCase();
    final list = sectionProducts.where((p) {
      if (activeSection == StorefrontSection.food || activeSection == StorefrontSection.groceries) {
        // Locked to Quick delivery only
      } else {
        if (isQuickDeliveryTab && !isProductNearBuyer(p)) return false;
        if (!isQuickDeliveryTab && p.isQuickOnly) return false;
      }
      if (activeCategory != 'All' && p.category.toLowerCase() != activeCategory.toLowerCase()) {
        return false;
      }
      if (q.isNotEmpty) {
        final hay = '${p.title} ${p.brand} ${p.category} ${p.subCategory} ${p.storeName} ${p.stockPincode} ${p.color} ${p.fabric}'.toLowerCase();
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();

    switch (sortKey) {
      case 'price-asc':
        list.sort((a, b) => a.price.compareTo(b.price));
        break;
      case 'price-desc':
        list.sort((a, b) => b.price.compareTo(a.price));
        break;
      case 'discount-desc':
        list.sort((a, b) => b.discountPercent.compareTo(a.discountPercent));
        break;
      default:
        break;
    }
    return list;
  }

  // ==================== LOCATION ====================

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

  // ==================== AUTH ACTIONS ====================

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

  Future<void> signInWithGoogle() async {
    var cfg = googleConfig;
    if (!cfg.configured || cfg.clientId.isEmpty) {
      cfg = await api.fetchGoogleConfig().catchError((_) => cfg);
      googleConfig = cfg;
    }
    if (!cfg.configured || cfg.clientId.isEmpty) {
      throw ApiException('Google OAuth is not configured on this server yet. Please use email & password sign-in.');
    }

    final gsi = GoogleSignIn(
      scopes: const ['email', 'profile'],
      serverClientId: cfg.clientId,
    );
    await gsi.signOut().catchError((_) => null);
    final account = await gsi.signIn();
    if (account == null) {
      throw ApiException('Google sign-in cancelled.');
    }
    final authTokens = await account.authentication;
    final idToken = authTokens.idToken;
    if (idToken == null || idToken.isEmpty) {
      throw ApiException(
        'Google did not return a verified ID token. Ensure this app\'s Android SHA-1 / iOS Client ID is added in Google Cloud Console, or sign in with your Gmail & password.',
      );
    }
    final (jwt, u) = await api.signInWithGoogleIdToken(
      idToken: idToken,
      email: account.email,
      displayName: account.displayName,
    );
    await _saveAuth(jwt, u);
    await refreshAll();
  }

  Future<void> _loadSavedAccounts(SharedPreferences prefs) async {
    final raw = prefs.getString(_kSavedAccounts);
    final loaded = <SavedAccountSession>[];
    if (raw != null && raw.isNotEmpty) {
      try {
        final decoded = jsonDecode(raw);
        if (decoded is List) {
          for (final item in decoded) {
            if (item is Map<String, dynamic>) {
              final acc = SavedAccountSession.fromJson(item);
              if (acc.uid.isNotEmpty && acc.token.isNotEmpty) {
                loaded.add(acc);
              }
            }
          }
        }
      } catch (_) {}
    }
    if (user != null && (api.token?.isNotEmpty ?? false) && !loaded.any((a) => a.uid == user!.uid)) {
      loaded.insert(
        0,
        SavedAccountSession(
          uid: user!.uid,
          email: user!.email,
          displayName: user!.displayName,
          accountMode: user!.accountMode,
          emailVerified: user!.emailVerified,
          token: api.token!,
          lastUsedAt: DateTime.now().toIso8601String(),
        ),
      );
      await prefs.setString(_kSavedAccounts, jsonEncode(loaded.map((e) => e.toJson()).toList()));
    }
    savedAccounts = loaded;
  }

  Future<void> _persistSavedAccounts(SharedPreferences prefs) async {
    await prefs.setString(
      _kSavedAccounts,
      jsonEncode(savedAccounts.map((e) => e.toJson()).toList()),
    );
  }

  Future<void> _saveAuth(String jwt, AuthUser u) async {
    api.token = jwt;
    user = u;
    final entry = SavedAccountSession(
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      accountMode: u.accountMode,
      emailVerified: u.emailVerified,
      token: jwt,
      lastUsedAt: DateTime.now().toIso8601String(),
    );
    savedAccounts = [entry, ...savedAccounts.where((a) => a.uid != u.uid)];
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kToken, jwt);
    await prefs.setString(_kUser, jsonEncode(u.toJson()));
    await _persistSavedAccounts(prefs);
    notifyListeners();
  }

  Future<void> switchToAccount(String uid) async {
    final idx = savedAccounts.indexWhere((a) => a.uid == uid);
    if (idx < 0) {
      throw ApiException('Saved account not found on this device.');
    }
    final target = savedAccounts[idx];
    if (target.token.isEmpty) {
      throw ApiException('Session token missing. Please sign in again.');
    }
    _clearWorkspaceState();
    final updated = SavedAccountSession(
      uid: target.uid,
      email: target.email,
      displayName: target.displayName,
      accountMode: target.accountMode,
      emailVerified: target.emailVerified,
      token: target.token,
      lastUsedAt: DateTime.now().toIso8601String(),
    );
    savedAccounts = [updated, ...savedAccounts.where((a) => a.uid != uid)];
    api.token = updated.token;
    user = updated.toAuthUser();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kToken, updated.token);
    await prefs.setString(_kUser, jsonEncode(user!.toJson()));
    await _persistSavedAccounts(prefs);
    notifyListeners();
    await refreshAll();
  }

  Future<void> removeSavedAccount(String uid) async {
    final wasActive = user?.uid == uid;
    savedAccounts = savedAccounts.where((a) => a.uid != uid).toList();
    final prefs = await SharedPreferences.getInstance();
    await _persistSavedAccounts(prefs);
    if (wasActive) {
      await signOut(removeCurrent: true);
    } else {
      notifyListeners();
    }
  }

  void _clearWorkspaceState() {
    profile = null;
    access = const AccessProfile();
    cart = [];
    wishlistIds = {};
    shoppingList = [];
    orders = [];
    buyerReturns = [];
    serviceBookings = [];
    providerBookings = [];
    supportTickets = [];
    sellerStore = null;
    payoutProfile = null;
    sellerProducts = [];
    sellerOrders = [];
    sellerDispatches = [];
    sellerPayouts = [];
    sellerReturns = [];
    sellerReviews = [];
    sellerKyc = null;
    serviceSupplierKyc = null;
    myServiceProvider = null;
    serviceAlerts = [];
    vendorBroadcasts = [];
    searchQuery = '';
    serviceSearchQuery = '';
    activeCategory = 'All';
    sortKey = 'featured';
  }

  Future<void> signOut({bool removeCurrent = false}) async {
    final currentUid = user?.uid;
    api.token = null;
    user = null;
    _clearWorkspaceState();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kToken);
    await prefs.remove(_kUser);
    if (removeCurrent && currentUid != null && currentUid.isNotEmpty) {
      savedAccounts = savedAccounts.where((a) => a.uid != currentUid).toList();
      await _persistSavedAccounts(prefs);
    }
    notifyListeners();
  }

  // ==================== BUYER ACTIONS ====================

  Future<void> addToBag(Product product, String size, {int quantity = 1}) async {
    await api.addToCart(productId: product.productId, size: size, quantity: quantity);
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

  Future<void> toggleShoppingList(Product product, {String? size, int quantity = 1}) async {
    await api.toggleShoppingList(product, size: size, quantity: quantity);
    shoppingList = await api.fetchShoppingList();
    notifyListeners();
  }

  Future<void> toggleShoppingListById(String productId, {String size = 'Standard', int quantity = 1}) async {
    await api.toggleShoppingListById(productId, size: size, quantity: quantity);
    shoppingList = await api.fetchShoppingList();
    notifyListeners();
  }

  Future<void> addAllShoppingListToBag() async {
    await api.addAllShoppingListToCart();
    cart = await api.fetchCart();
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
    bool redeemLoyaltyPoints = false,
    String deliverySpeedMode = 'normal',
    String? deliverySlot,
    double? dropLat,
    double? dropLng,
  }) async {
    final created = await api.checkout(
      buyerName: name,
      buyerPhone: phone,
      shippingAddress: address,
      shippingCity: city,
      shippingPostalCode: postalCode,
      paymentMethod: paymentMethod,
      couponCode: couponCode,
      redeemLoyaltyPoints: redeemLoyaltyPoints,
      deliverySpeedMode: deliverySpeedMode,
      deliverySlot: deliverySlot,
      dropLat: dropLat,
      dropLng: dropLng,
    );
    // Notify nearby sellers via expanding-radius geo-broadcast (matches web app)
    for (final ord in created) {
      unawaited(
        api.createGeoBroadcast({
          'referenceId': ord.orderId,
          'referenceNumber': ord.orderNumber,
          'broadcastType': 'order',
          'title': ord.productTitle,
          'itemSummary': '${ord.quantity} × ${ord.productTitle}',
          'amount': ord.totalAmount,
          'paymentMethod': paymentMethod,
          'preferredVendorId': ord.sellerId,
          'buyerName': name,
          'buyerPhone': phone,
          'buyerAddress': address,
          'buyerCity': city,
          'buyerPostalCode': postalCode,
          if (location.lat != 0 || location.lng != 0) 'buyerLat': location.lat,
          if (location.lat != 0 || location.lng != 0) 'buyerLng': location.lng,
          'buyerHasGps': location.fromGps && (location.lat != 0 || location.lng != 0),
        }).catchError((_) {}),
      );
    }
    cart = await api.fetchCart();
    orders = await api.fetchOrders(scope: 'buyer');
    profile = await api.fetchProfile().catchError((_) => profile);
    notifyListeners();
    return created;
  }

  Future<void> cancelOrder(OrderRecord order, {String reason = 'Changed my mind', String detail = ''}) async {
    await api.cancelOrder(order.orderId);
    try {
      await api.recordCancellationReason({
        'orderId': order.orderId,
        'orderNumber': order.orderNumber,
        'productId': order.productId,
        'productTitle': order.productTitle,
        'sellerId': order.sellerId,
        'storeName': order.storeName,
        'buyerId': user?.uid ?? '',
        'buyerName': profile?.displayName ?? user?.displayName ?? '',
        'cancelledBy': 'buyer',
        'reasonCategory': reason,
        'reasonDetail': detail,
      });
    } catch (_) {}
    orders = await api.fetchOrders(scope: 'buyer');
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
      email: user?.email ?? '',
      phone: phone,
      addressLine: addressLine,
      city: city,
      postalCode: postalCode,
      accountMode: accountMode,
    );
    if (accountMode == 'seller' && isSignedIn) {
      unawaited(refreshSellerWorkspace());
    }
    notifyListeners();
  }

  Future<void> bookService(Map<String, dynamic> payload) async {
    await api.createServiceBooking(payload);
    serviceBookings = await api.fetchServiceBookings(scope: 'buyer');
    notifyListeners();
  }

  Future<void> cancelServiceBooking(String bookingId) async {
    await api.cancelServiceBooking(bookingId);
    serviceBookings = await api.fetchServiceBookings(scope: 'buyer');
    notifyListeners();
  }

  Future<void> approveServiceEstimate(String bookingId) async {
    await api.approveServiceEstimate(bookingId);
    serviceBookings = await api.fetchServiceBookings(scope: 'buyer');
    notifyListeners();
  }

  Future<void> refreshSellerScores() async {
    try {
      sellerScores = await api.fetchSellerScores();
      notifyListeners();
    } catch (_) {}
  }

  Future<void> refreshSupportTickets() async {
    if (!isSignedIn) return;
    supportTickets = await api.fetchSupportTickets(scope: 'mine');
    notifyListeners();
  }
}
