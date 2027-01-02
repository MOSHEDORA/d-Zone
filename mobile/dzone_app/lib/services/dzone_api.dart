import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import '../models/dzone_models.dart';
import '../widgets/dzone_image.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;
  ApiException(this.message, {this.statusCode});

  @override
  String toString() => message;
}

class DZoneApi {
  static const String envBaseUrl = String.fromEnvironment(
    'DZONE_API_BASE_URL',
    defaultValue: 'https://dzone-marketplace.onrender.com',
  );

  String baseUrl;
  String? token;

  DZoneApi({
    this.baseUrl = envBaseUrl,
    this.token,
  });

  Uri _uri(String path, [Map<String, String>? query]) {
    final cleanBase = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final cleanPath = path.startsWith('/') ? path : '/$path';
    final filtered = query?.entries.where((e) => e.value.isNotEmpty).toList();
    final qp = (filtered == null || filtered.isEmpty) ? null : Map.fromEntries(filtered);
    return Uri.parse('$cleanBase$cleanPath').replace(queryParameters: qp);
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (token != null && token!.isNotEmpty) 'Authorization': 'Bearer $token',
      };

  dynamic _decode(http.Response res) {
    if (res.body.isEmpty) return null;
    try {
      return jsonDecode(res.body);
    } catch (_) {
      return res.body;
    }
  }

  Never _throwError(http.Response res, dynamic body) {
    String msg = 'Request failed (${res.statusCode})';
    if (body is Map) {
      msg = body['message']?.toString() ?? body['error']?.toString() ?? msg;
    }
    throw ApiException(msg, statusCode: res.statusCode);
  }

  Future<dynamic> _get(String path, {Map<String, String>? query, int timeoutSec = 15}) async {
    final res = await http
        .get(_uri(path, query), headers: _headers())
        .timeout(Duration(seconds: timeoutSec));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _post(String path, Map<String, dynamic> payload, {int timeoutSec = 20}) async {
    final res = await http
        .post(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(Duration(seconds: timeoutSec));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _patch(String path, Map<String, dynamic> payload, {int timeoutSec = 18}) async {
    final res = await http
        .patch(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(Duration(seconds: timeoutSec));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _put(String path, Map<String, dynamic> payload, {int timeoutSec = 18}) async {
    final res = await http
        .put(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(Duration(seconds: timeoutSec));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _delete(String path) async {
    final res = await http
        .delete(_uri(path), headers: _headers())
        .timeout(const Duration(seconds: 15));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Map<String, dynamic> _asMap(dynamic v) =>
      v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

  List<T> _asList<T>(dynamic v, T Function(Map<String, dynamic>) mapper) {
    if (v is List) {
      return v.whereType<Map>().map((e) => mapper(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<bool> checkHealth() async {
    try {
      final res = await _get('/api/health');
      return res is Map && res['ok'] == true;
    } catch (_) {
      return false;
    }
  }

  // ==================== AUTH & ACCESS ====================

  Future<GoogleAuthConfig> fetchGoogleConfig() async {
    final data = _asMap(await _get('/api/auth/google-config'));
    return GoogleAuthConfig.fromJson(data);
  }

  Future<(String, AuthUser)> login(String email, String password) async {
    final data = _asMap(await _post('/api/auth/login', {
      'email': email.trim(),
      'password': password,
    }));
    final jwt = data['token']?.toString() ?? '';
    final user = AuthUser.fromJson(_asMap(data['user']));
    return (jwt, user);
  }

  Future<(String, AuthUser)> register({
    required String email,
    required String password,
    required String displayName,
    String accountMode = 'buyer',
  }) async {
    final data = _asMap(await _post('/api/auth/register', {
      'email': email.trim(),
      'password': password,
      'displayName': displayName.trim(),
      'accountMode': accountMode,
    }));
    final jwt = data['token']?.toString() ?? '';
    final user = AuthUser.fromJson(_asMap(data['user']));
    return (jwt, user);
  }

  Future<(String, AuthUser)> signInWithGoogleIdToken({
    required String idToken,
    String? email,
    String? displayName,
  }) async {
    final data = _asMap(await _post('/api/auth/gmail', {
      'idToken': idToken,
      if (email != null && email.isNotEmpty) 'email': email,
      if (displayName != null && displayName.isNotEmpty) 'displayName': displayName,
    }));
    final jwt = data['token']?.toString() ?? '';
    final user = AuthUser.fromJson(_asMap(data['user']));
    return (jwt, user);
  }

  Future<(String, AuthUser)> quickSignIn(String email, String? displayName) async {
    final data = _asMap(await _post('/api/auth/quick-signin', {
      'email': email.trim(),
      if (displayName != null && displayName.trim().isNotEmpty) 'displayName': displayName.trim(),
    }));
    final jwt = data['token']?.toString() ?? '';
    final user = AuthUser.fromJson(_asMap(data['user']));
    return (jwt, user);
  }

  Future<PasswordResetResult> requestPasswordReset(String email) async {
    final data = _asMap(await _post('/api/auth/forgot-password', {'email': email.trim()}));
    return PasswordResetResult.fromJson(data);
  }

  Future<String> confirmPasswordReset({
    required String email,
    required String code,
    required String newPassword,
  }) async {
    final data = _asMap(await _post('/api/auth/reset-password', {
      'email': email.trim(),
      'code': code.trim(),
      'newPassword': newPassword,
    }));
    return data['message']?.toString() ?? 'Password reset successfully.';
  }

  Future<AuthUser?> fetchMe() async {
    if (token == null || token!.isEmpty) return null;
    final data = _asMap(await _get('/api/auth/me'));
    if (data['user'] is Map) {
      return AuthUser.fromJson(_asMap(data['user']));
    }
    return null;
  }

  Future<AccessProfile> fetchAccessProfile() async {
    final data = _asMap(await _get('/api/access/me'));
    return AccessProfile.fromJson(data);
  }

  // ==================== PROFILE ====================

  Future<UserProfile?> fetchProfile() async {
    final data = await _get('/api/store/profile');
    if (data is Map) return UserProfile.fromJson(Map<String, dynamic>.from(data));
    return null;
  }

  Future<UserProfile?> updateProfile({
    required String displayName,
    String email = '',
    required String phone,
    required String addressLine,
    required String city,
    required String postalCode,
    String accountMode = 'buyer',
  }) async {
    final data = await _put('/api/store/profile', {
      'displayName': displayName.trim(),
      if (email.trim().isNotEmpty) 'email': email.trim(),
      'phone': phone.trim(),
      'addressLine': addressLine.trim(),
      'city': city.trim(),
      'postalCode': postalCode.trim(),
      'accountMode': accountMode,
    });
    if (data is Map) return UserProfile.fromJson(Map<String, dynamic>.from(data));
    return null;
  }

  // ==================== SELLER STORE, PAYOUTS & KYC ====================

  Future<SellerStore?> fetchSellerStore(String sellerId) async {
    try {
      final data = await _get('/api/store/sellers/${Uri.encodeComponent(sellerId)}');
      if (data is Map && data['sellerId'] != null) {
        return SellerStore.fromJson(Map<String, dynamic>.from(data));
      }
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<SellerStore> saveSellerStore(Map<String, dynamic> payload) async {
    final data = _asMap(await _put('/api/store/seller/store', payload));
    return SellerStore.fromJson(data);
  }

  Future<SellerStore> registerSellerCategories(List<String> categories) async {
    final data = _asMap(await _post('/api/store/seller/categories', {'categories': categories}));
    return SellerStore.fromJson(data);
  }

  Future<SellerPayoutProfile?> fetchMyPayoutProfile() async {
    final data = await _get('/api/store/seller/payout-profile');
    if (data is Map && data.isNotEmpty) {
      return SellerPayoutProfile.fromJson(Map<String, dynamic>.from(data));
    }
    return null;
  }

  Future<SellerPayoutProfile> saveMyPayoutProfile(Map<String, dynamic> payload) async {
    final data = _asMap(await _put('/api/store/seller/payout-profile', payload));
    return SellerPayoutProfile.fromJson(data);
  }

  Future<List<PayoutRecord>> fetchPayouts({String scope = 'seller'}) async {
    final data = await _get('/api/store/payouts', query: {'scope': scope});
    return _asList(data, PayoutRecord.fromJson);
  }

  Future<PayoutRecord> requestPayout({
    required double amount,
    required String method,
    String referenceNote = '',
  }) async {
    final data = _asMap(await _post('/api/store/payouts', {
      'amount': amount,
      'method': method,
      'referenceNote': referenceNote,
    }));
    return PayoutRecord.fromJson(data);
  }

  Future<PayoutRecord> updatePayoutStatus(String payoutId, String status) async {
    final data = _asMap(
      await _patch('/api/store/payouts/${Uri.encodeComponent(payoutId)}/status', {'status': status}),
    );
    return PayoutRecord.fromJson(data);
  }

  Future<({VendorKycRecord? seller, VendorKycRecord? serviceSupplier})> fetchMyKyc() async {
    final data = _asMap(await _get('/api/kyc/me'));
    return (
      seller: data['seller'] is Map ? VendorKycRecord.fromJson(_asMap(data['seller'])) : null,
      serviceSupplier: data['service_supplier'] is Map
          ? VendorKycRecord.fromJson(_asMap(data['service_supplier']))
          : null,
    );
  }

  Future<VendorKycRecord> submitKyc({
    required String vendorRole,
    required String businessName,
    required String legalName,
    required String proofType,
    required String proofNumber,
    String secondaryProofType = '',
    String secondaryProofNumber = '',
    required String documentFileName,
    required String documentMimeType,
    required String documentDataUrl,
  }) async {
    final data = _asMap(await _post(
      '/api/kyc/submit',
      {
        'vendorRole': vendorRole,
        'businessName': businessName.trim(),
        'legalName': legalName.trim(),
        'proofType': proofType,
        'proofNumber': proofNumber.trim(),
        'secondaryProofType': secondaryProofType,
        'secondaryProofNumber': secondaryProofNumber.trim(),
        'documentFileName': documentFileName,
        'documentMimeType': documentMimeType,
        'documentDataUrl': documentDataUrl,
      },
      timeoutSec: 30,
    ));
    return VendorKycRecord.fromJson(data['record'] is Map ? _asMap(data['record']) : data);
  }

  Future<List<VendorKycRecord>> fetchAllKycSubmissions() async {
    final data = _asMap(await _get('/api/kyc/submissions'));
    return _asList(data['submissions'], VendorKycRecord.fromJson);
  }

  Future<VendorKycRecord> reviewKyc({
    required String kycId,
    required String decision,
    required String reviewNote,
  }) async {
    final data = _asMap(await _patch('/api/kyc/${Uri.encodeComponent(kycId)}/review', {
      'decision': decision,
      'reviewNote': reviewNote.trim(),
    }));
    return VendorKycRecord.fromJson(data['record'] is Map ? _asMap(data['record']) : data);
  }

  // ==================== CATALOG & PRODUCT MANAGEMENT ====================

  Future<List<Product>> fetchProducts({String? sellerId}) async {
    final data = await _get(
      '/api/store/products',
      query: sellerId != null && sellerId.isNotEmpty ? {'sellerId': sellerId} : null,
    );
    return _asList(data, Product.fromJson);
  }

  Future<Product> createProduct(Map<String, dynamic> payload) async {
    final data = _asMap(await _post('/api/store/products', payload));
    return Product.fromJson(data);
  }

  Future<Product> updateProduct(String productId, Map<String, dynamic> payload) async {
    final data = _asMap(await _patch('/api/store/products/${Uri.encodeComponent(productId)}', payload));
    return Product.fromJson(data);
  }

  Future<void> deleteProduct(String productId) async {
    await _delete('/api/store/products/${Uri.encodeComponent(productId)}');
  }

  Future<String> uploadProductImage({
    required String fileName,
    required String mimeType,
    required String dataUrl,
  }) async {
    final data = _asMap(await _post(
      '/api/store/product-images',
      {
        'fileName': fileName,
        'mimeType': mimeType,
        'dataUrl': dataUrl,
      },
      timeoutSec: 30,
    ));
    final id = toStrVal(data['imageId']);
    if (id.isNotEmpty) {
      final rel = '/api/store/product-images/$id';
      DZoneImage.seedCache(DZoneImage.resolveFullUrl(rel, baseUrl), dataUrl);
      return rel;
    }
    final fallback = toStrVal(data['url'], toStrVal(data['dataUrl']));
    if (fallback.isNotEmpty) {
      DZoneImage.seedCache(DZoneImage.resolveFullUrl(fallback, baseUrl), dataUrl);
    }
    return fallback;
  }

  Future<List<Coupon>> fetchCoupons() async {
    final data = _asMap(await _get('/api/store/coupons'));
    return _asList(data['coupons'], Coupon.fromJson);
  }

  Future<CouponValidationResult> validateCoupon({
    required String couponCode,
    required double subtotal,
    String vertical = 'all',
    bool redeemLoyaltyPoints = false,
  }) async {
    final data = _asMap(await _post('/api/store/coupons/validate', {
      'couponCode': couponCode.trim().toUpperCase(),
      'subtotal': subtotal,
      'vertical': vertical,
      'redeemLoyaltyPoints': redeemLoyaltyPoints,
    }));
    return CouponValidationResult.fromJson(data);
  }

  // ==================== CART, WISHLIST & SHOPPING LIST ====================

  Future<List<CartItem>> fetchCart() async {
    final data = await _get('/api/store/cart');
    return _asList(data, CartItem.fromJson);
  }

  Future<void> addToCart({
    required String productId,
    required String size,
    int quantity = 1,
  }) async {
    await _post('/api/store/cart', {
      'productId': productId,
      'size': size,
      'quantity': quantity,
    });
  }

  Future<void> updateCartQty(String cartItemId, int quantity) async {
    await _patch('/api/store/cart/${Uri.encodeComponent(cartItemId)}', {
      'quantity': quantity,
    });
  }

  Future<void> removeCartItem(String cartItemId) async {
    await _delete('/api/store/cart/${Uri.encodeComponent(cartItemId)}');
  }

  Future<List<String>> fetchWishlistIds() async {
    final data = await _get('/api/store/wishlist');
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => e['productId']?.toString() ?? '')
          .where((id) => id.isNotEmpty)
          .toList();
    }
    return [];
  }

  Future<void> toggleWishlist(String productId) async {
    await _post('/api/store/wishlist/toggle', {'productId': productId});
  }

  Future<List<ShoppingListItem>> fetchShoppingList() async {
    final data = await _get('/api/store/shopping-list');
    return _asList(data, ShoppingListItem.fromJson);
  }

  Future<void> toggleShoppingList(Product product, {String? size, int quantity = 1}) async {
    await _post('/api/store/shopping-list/toggle', {
      'productId': product.productId,
      'size': size ?? (product.sizes.isNotEmpty ? product.sizes.first : 'Standard'),
      'quantity': quantity,
    });
  }

  Future<void> toggleShoppingListById(String productId, {String size = 'Standard', int quantity = 1}) async {
    await _post('/api/store/shopping-list/toggle', {
      'productId': productId,
      'size': size,
      'quantity': quantity,
    });
  }

  Future<void> addAllShoppingListToCart() async {
    await _post('/api/store/shopping-list/add-all-to-cart', {});
  }

  // ==================== ORDERS, PAYMENTS, TRACKING, RETURNS & REVIEWS ====================

  Future<PaymentConfig> fetchPaymentConfig() async {
    final data = _asMap(await _get('/api/payments/config'));
    return PaymentConfig.fromJson(data);
  }

  Future<DeliveryPricingQuote> fetchDeliveryQuote({
    String city = '',
    String postalCode = '',
    String vertical = 'others',
    double subtotal = 0,
  }) async {
    final data = _asMap(await _get('/api/delivery-pricing/quote', query: {
      'city': city,
      'postalCode': postalCode,
      'vertical': vertical,
      'subtotal': subtotal.toStringAsFixed(2),
    }));
    return DeliveryPricingQuote.fromJson(data);
  }

  Future<ServiceRegionCheck> checkServiceRegion({
    required String city,
    String postalCode = '',
  }) async {
    final data = _asMap(await _get('/api/service-regions/check', query: {
      'city': city,
      'postalCode': postalCode,
    }));
    return ServiceRegionCheck.fromJson(data);
  }

  Future<ServiceRegionCheck> fetchPublicServiceRegions() async {
    final data = _asMap(await _get('/api/service-regions/public'));
    return ServiceRegionCheck.fromJson(data);
  }

  Future<Map<String, dynamic>> fetchAdminServiceRegions() async {
    return _asMap(await _get('/api/service-regions/admin'));
  }

  Future<Map<String, dynamic>> updateAdminServiceRegions(Map<String, dynamic> payload) async {
    return _asMap(await _put('/api/service-regions/admin', payload));
  }

  Future<Map<String, dynamic>> fetchAdminFeatures() async {
    return _asMap(await _get('/api/features/admin'));
  }

  Future<Map<String, dynamic>> updateAdminFeature(String featureKey, Map<String, dynamic> patch) async {
    return _asMap(await _put('/api/features/admin/${Uri.encodeComponent(featureKey)}', patch));
  }

  Future<Map<String, dynamic>> fetchAdminEnvSettings() async {
    return _asMap(await _get('/api/admin/settings/env'));
  }

  Future<Map<String, dynamic>> saveAdminEnvSettings(List<Map<String, dynamic>> entries) async {
    return _asMap(await _put('/api/admin/settings/env', {'entries': entries}));
  }

  Future<Map<String, dynamic>> resetAdminEnvSetting(String envKey) async {
    return _asMap(await _delete('/api/admin/settings/env/${Uri.encodeComponent(envKey)}'));
  }

  Future<InfraStatus> fetchInfraStatus() async {
    final data = _asMap(await _get('/api/infra/status'));
    return InfraStatus.fromJson(data);
  }

  Future<({int indexedDocs, InfraStatus status})> reindexSolr() async {
    final data = _asMap(await _post('/api/search/reindex', {}));
    final solrMap = _asMap(data['solr']);
    return (
      indexedDocs: toIntVal(data['indexedDocs']),
      status: InfraStatus.fromJson({'solr': solrMap}),
    );
  }

  Future<({String engine, List<Product> products})> searchProductsViaSolr({
    String q = '',
    String category = '',
    String city = '',
    String stockPincode = '',
    int limit = 80,
  }) async {
    final data = _asMap(await _get('/api/search/products', query: {
      if (q.trim().isNotEmpty) 'q': q.trim(),
      if (category.trim().isNotEmpty && category != 'All') 'category': category.trim(),
      if (city.trim().isNotEmpty) 'city': city.trim(),
      if (stockPincode.trim().isNotEmpty) 'stockPincode': stockPincode.trim(),
      'limit': limit.toString(),
    }));
    return (
      engine: toStrVal(data['engine'], 'sql-fallback'),
      products: _asList(data['products'], Product.fromJson),
    );
  }

  Future<QuickRangeResult> checkQuickRange({
    String sellerCity = '',
    String sellerPin = '',
    double sellerLat = 0,
    double sellerLng = 0,
    String buyerCity = '',
    String buyerPin = '',
    double buyerLat = 0,
    double buyerLng = 0,
  }) async {
    final data = _asMap(await _get('/api/geo-dispatch/quick-range', query: {
      'sellerCity': sellerCity,
      'sellerPin': sellerPin,
      if (sellerLat != 0) 'sellerLat': sellerLat.toString(),
      if (sellerLng != 0) 'sellerLng': sellerLng.toString(),
      'buyerCity': buyerCity,
      'buyerPin': buyerPin,
      if (buyerLat != 0) 'buyerLat': buyerLat.toString(),
      if (buyerLng != 0) 'buyerLng': buyerLng.toString(),
    }));
    return QuickRangeResult.fromJson(data);
  }

  Future<Map<String, dynamic>> fetchGeoMapConfig() async {
    return _asMap(await _get('/api/geo-dispatch/config'));
  }

  Future<List<OrderRecord>> fetchOrders({String scope = 'buyer'}) async {
    final data = await _get('/api/store/orders', query: {'scope': scope});
    return _asList(data, OrderRecord.fromJson);
  }

  Future<List<OrderRecord>> checkout({
    required String buyerName,
    required String buyerPhone,
    required String shippingAddress,
    required String shippingCity,
    required String shippingPostalCode,
    required String paymentMethod,
    String? couponCode,
    bool redeemLoyaltyPoints = false,
    String deliverySpeedMode = 'normal',
    String? deliverySlot,
    double? dropLat,
    double? dropLng,
    String? savedCardId,
    String? cardBrand,
    String? cardLast4,
    String? cardHolder,
    int? cardExpiryMonth,
    int? cardExpiryYear,
  }) async {
    final data = _asMap(await _post('/api/store/orders/checkout', {
      'buyerName': buyerName.trim(),
      'buyerPhone': buyerPhone.trim(),
      'shippingAddress': shippingAddress.trim(),
      'shippingCity': shippingCity.trim(),
      'shippingPostalCode': shippingPostalCode.trim(),
      'paymentMethod': paymentMethod,
      if (couponCode != null && couponCode.trim().isNotEmpty) 'couponCode': couponCode.trim(),
      'redeemLoyaltyPoints': redeemLoyaltyPoints,
      'deliverySpeedMode': deliverySpeedMode,
      if (deliverySlot != null && deliverySlot.trim().isNotEmpty) 'deliverySlot': deliverySlot.trim(),
      if (dropLat != null && dropLat != 0) 'dropLat': dropLat,
      if (dropLng != null && dropLng != 0) 'dropLng': dropLng,
      if (savedCardId != null && savedCardId.isNotEmpty) 'savedCardId': savedCardId,
      if (cardLast4 != null && cardLast4.length == 4) ...{
        'cardBrand': cardBrand ?? 'Card',
        'cardLast4': cardLast4,
        if (cardHolder != null && cardHolder.trim().isNotEmpty) 'cardHolder': cardHolder.trim(),
        if (cardExpiryMonth != null) 'cardExpiryMonth': cardExpiryMonth,
        if (cardExpiryYear != null) 'cardExpiryYear': cardExpiryYear,
      },
    }));
    return _asList(data['orders'], OrderRecord.fromJson);
  }

  // ==================== MY ADDRESSES, CARDS & RECOMMENDATIONS ====================

  Future<List<SavedAddress>> fetchSavedAddresses() async {
    final data = await _get('/api/store/addresses');
    return _asList(data, SavedAddress.fromJson);
  }

  Future<SavedAddress> saveAddress(Map<String, dynamic> payload, {String? addressId}) async {
    final data = addressId != null && addressId.isNotEmpty
        ? _asMap(await _put('/api/store/addresses/${Uri.encodeComponent(addressId)}', payload))
        : _asMap(await _post('/api/store/addresses', payload));
    return SavedAddress.fromJson(data);
  }

  Future<void> deleteSavedAddress(String addressId) async {
    await _delete('/api/store/addresses/${Uri.encodeComponent(addressId)}');
  }

  Future<List<SavedCard>> fetchSavedCards() async {
    final data = await _get('/api/store/cards');
    return _asList(data, SavedCard.fromJson);
  }

  Future<SavedCard> saveCard(Map<String, dynamic> payload, {String? cardId}) async {
    final data = cardId != null && cardId.isNotEmpty
        ? _asMap(await _put('/api/store/cards/${Uri.encodeComponent(cardId)}', payload))
        : _asMap(await _post('/api/store/cards', payload));
    return SavedCard.fromJson(data);
  }

  Future<void> deleteSavedCard(String cardId) async {
    await _delete('/api/store/cards/${Uri.encodeComponent(cardId)}');
  }

  Future<void> recordProductView(String productId) async {
    await _post('/api/store/product-views', {'productId': productId});
  }

  Future<ProductRecommendations> fetchRecommendations({
    String productId = '',
    int limit = 8,
  }) async {
    final data = _asMap(await _get('/api/store/recommendations', query: {
      if (productId.isNotEmpty) 'productId': productId,
      'limit': limit.toString(),
    }));
    return ProductRecommendations.fromJson(data);
  }

  Future<OrderRecord> updateOrderStatus({
    required String orderId,
    required String status,
    String? trackingCode,
  }) async {
    final data = _asMap(await _patch('/api/store/orders/${Uri.encodeComponent(orderId)}/status', {
      'status': status,
      if (trackingCode != null && trackingCode.trim().isNotEmpty) 'trackingCode': trackingCode.trim(),
    }));
    return OrderRecord.fromJson(data);
  }

  Future<void> cancelOrder(String orderId) async {
    await _post('/api/store/orders/${Uri.encodeComponent(orderId)}/cancel', {});
  }

  Future<OrderRecord> closeOrderReturn(String orderId) async {
    final data = _asMap(await _post('/api/store/orders/${Uri.encodeComponent(orderId)}/close-return', {}));
    return OrderRecord.fromJson(data);
  }

  Future<void> recordCancellationReason(Map<String, dynamic> payload) async {
    await _post('/api/orders/cancellations', payload);
  }

  Future<OrderTrackingInfo> trackOrder(String orderRef) async {
    final data = _asMap(await _get('/api/delivery/track/${Uri.encodeComponent(orderRef)}'));
    return OrderTrackingInfo.fromJson(data);
  }

  Future<void> updateDropLocation(String orderRef, double lat, double lng) async {
    await _patch('/api/delivery/track/${Uri.encodeComponent(orderRef)}/drop-location', {
      'dropLat': lat,
      'dropLng': lng,
    });
  }

  Future<List<DeliveryDispatch>> fetchDispatches({String scope = 'all'}) async {
    final data = _asMap(await _get('/api/delivery/dispatches', query: {'scope': scope}));
    return _asList(data['dispatches'], DeliveryDispatch.fromJson);
  }

  Future<DeliveryDispatch> createDispatch(Map<String, dynamic> payload) async {
    final data = _asMap(await _post('/api/delivery/dispatch', payload));
    return DeliveryDispatch.fromJson(data['dispatch'] is Map ? _asMap(data['dispatch']) : data);
  }

  Future<DeliveryDispatch> updateDispatchStage({
    required String dispatchId,
    required String stage,
    String? deliveryNote,
    String? trackingCode,
  }) async {
    final data = _asMap(await _patch('/api/delivery/dispatches/${Uri.encodeComponent(dispatchId)}', {
      'stage': stage,
      if (deliveryNote != null && deliveryNote.trim().isNotEmpty) 'deliveryNote': deliveryNote.trim(),
      if (trackingCode != null && trackingCode.trim().isNotEmpty) 'trackingCode': trackingCode.trim(),
    }));
    return DeliveryDispatch.fromJson(data['dispatch'] is Map ? _asMap(data['dispatch']) : data);
  }

  Future<void> pushRiderLocation({
    required String dispatchId,
    required double lat,
    required double lng,
    double accuracyMeters = 0,
  }) async {
    await _post('/api/delivery/dispatches/${Uri.encodeComponent(dispatchId)}/location', {
      'riderLat': lat,
      'riderLng': lng,
      'accuracyMeters': accuracyMeters,
      'gpsSource': 'mobile_gps',
    });
  }

  Future<List<ReturnRequest>> fetchReturns({String scope = 'buyer'}) async {
    final data = _asMap(await _get('/api/returns', query: {'scope': scope}));
    return _asList(data['requests'], ReturnRequest.fromJson);
  }

  Future<ReturnRequest> createReturnRequest(Map<String, dynamic> payload) async {
    final data = _asMap(await _post('/api/returns', payload));
    return ReturnRequest.fromJson(data['request'] is Map ? _asMap(data['request']) : data);
  }

  Future<ReturnRequest> updateReturnStatus({
    required String requestId,
    required String status,
    String? resolutionNote,
  }) async {
    final data = _asMap(await _patch('/api/returns/${Uri.encodeComponent(requestId)}', {
      'status': status,
      if (resolutionNote != null) 'resolutionNote': resolutionNote,
    }));
    return ReturnRequest.fromJson(data['request'] is Map ? _asMap(data['request']) : data);
  }

  Future<List<CustomerReview>> fetchReviews({String? productId, String? sellerId}) async {
    final data = _asMap(await _get('/api/reviews', query: {
      if (productId != null && productId.isNotEmpty) 'productId': productId,
      if (sellerId != null && sellerId.isNotEmpty) 'sellerId': sellerId,
    }));
    return _asList(data['reviews'], CustomerReview.fromJson);
  }

  Future<CustomerReview> submitReview(Map<String, dynamic> payload) async {
    final data = _asMap(await _post('/api/reviews', payload));
    return CustomerReview.fromJson(data['review'] is Map ? _asMap(data['review']) : data);
  }

  Future<CustomerReview> replyToReview(String reviewId, String body) async {
    final data = _asMap(await _post('/api/reviews/${Uri.encodeComponent(reviewId)}/reply', {'body': body.trim()}));
    return CustomerReview.fromJson(data['review'] is Map ? _asMap(data['review']) : data);
  }

  Future<Map<String, SellerScore>> fetchSellerScores() async {
    final data = _asMap(await _get('/api/sellers/scores'));
    final rawScores = data['scores'];
    if (rawScores is Map) {
      return rawScores.map((k, v) => MapEntry(k.toString(), SellerScore.fromJson(_asMap(v))));
    }
    return {};
  }

  // ==================== SERVICES ====================

  Future<List<ServiceOffering>> fetchServiceOfferings() async {
    final data = await _get('/api/services/offerings');
    return _asList(data, ServiceOffering.fromJson);
  }

  Future<List<ServiceProvider>> fetchServiceProviders() async {
    final data = await _get('/api/services/providers');
    return _asList(data, ServiceProvider.fromJson);
  }

  Future<ServiceProvider?> fetchMyServiceProvider() async {
    try {
      final data = await _get('/api/services/providers/me');
      if (data is Map && data['providerId'] != null) {
        return ServiceProvider.fromJson(Map<String, dynamic>.from(data));
      }
      return null;
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<void> saveMyServiceProvider(Map<String, dynamic> payload) async {
    await _put('/api/services/providers/me', payload);
  }

  Future<void> toggleSupplierOnline(bool isOnline) async {
    await _patch('/api/services/providers/me/online', {'isOnline': isOnline});
  }

  Future<ServiceOffering> createServiceOffering(Map<String, dynamic> payload) async {
    final data = _asMap(await _post('/api/services/offerings', payload));
    return ServiceOffering.fromJson(data);
  }

  Future<void> updateServiceOffering(String offeringId, Map<String, dynamic> payload) async {
    await _patch('/api/services/offerings/${Uri.encodeComponent(offeringId)}', payload);
  }

  Future<List<ServiceBooking>> fetchServiceBookings({String scope = 'buyer'}) async {
    final data = await _get('/api/services/bookings', query: {'scope': scope});
    return _asList(data, ServiceBooking.fromJson);
  }

  Future<void> createServiceBooking(Map<String, dynamic> payload) async {
    await _post('/api/services/bookings', payload);
  }

  Future<void> updateServiceBookingStatus(String bookingId, String status, {String? otp}) async {
    await _patch('/api/services/bookings/${Uri.encodeComponent(bookingId)}/status', {
      'status': status,
      if (otp != null && otp.trim().isNotEmpty) 'otp': otp.trim(),
    });
  }

  Future<void> submitServiceEstimate({
    required String bookingId,
    required double visitingCharge,
    required double serviceCharge,
    required double quotedEstimateAmount,
    required String quotedBreakdownNote,
  }) async {
    await _patch('/api/services/bookings/${Uri.encodeComponent(bookingId)}/estimate', {
      'visitingCharge': visitingCharge,
      'serviceCharge': serviceCharge,
      'quotedEstimateAmount': quotedEstimateAmount,
      'quotedBreakdownNote': quotedBreakdownNote.trim(),
    });
  }

  Future<void> approveServiceEstimate(String bookingId) async {
    await _post('/api/services/bookings/${Uri.encodeComponent(bookingId)}/approve-estimate', {});
  }

  Future<void> cancelServiceBooking(String bookingId) async {
    await _post('/api/services/bookings/${Uri.encodeComponent(bookingId)}/cancel', {});
  }

  Future<List<ServiceAlert>> fetchServiceAlerts() async {
    final data = await _get('/api/services/alerts');
    return _asList(data, ServiceAlert.fromJson);
  }

  Future<void> acceptServiceAlert(String alertId) async {
    await _post('/api/services/alerts/${Uri.encodeComponent(alertId)}/accept', {});
  }

  Future<void> declineServiceAlert(String alertId) async {
    await _post('/api/services/alerts/${Uri.encodeComponent(alertId)}/decline', {});
  }

  // ==================== GEO DISPATCH ====================

  Future<List<GeoBroadcast>> fetchGeoBroadcasts({required String scope, String? type}) async {
    final data = _asMap(await _get('/api/geo-dispatch/broadcasts', query: {
      'scope': scope,
      if (type != null && type.isNotEmpty) 'type': type,
    }));
    return _asList(data['broadcasts'], GeoBroadcast.fromJson);
  }

  Future<void> upsertVendorLocation(Map<String, dynamic> payload) async {
    await _post('/api/geo-dispatch/vendor-location', payload);
  }

  Future<void> respondGeoBroadcast(String broadcastId, String action) async {
    await _post('/api/geo-dispatch/broadcasts/${Uri.encodeComponent(broadcastId)}/respond', {
      'action': action,
    });
  }

  Future<void> updateAppTeamBroadcast(String broadcastId, String status, {String note = ''}) async {
    await _patch('/api/geo-dispatch/broadcasts/${Uri.encodeComponent(broadcastId)}/app-team', {
      'appTeamStatus': status,
      if (note.isNotEmpty) 'note': note,
    });
  }

  Future<GeoLocation> reverseGeocode(double lat, double lng, double accuracy) async {
    final data = await _get('/api/geo-dispatch/reverse-geocode', query: {
      'lat': lat.toStringAsFixed(6),
      'lng': lng.toStringAsFixed(6),
    });
    if (data is Map) {
      return GeoLocation(
        city: data['city']?.toString() ?? '',
        areaName: data['areaName']?.toString() ?? '',
        postalCode: data['postalCode']?.toString() ?? '',
        formattedAddress: data['formattedAddress']?.toString() ?? '',
        lat: lat,
        lng: lng,
        accuracyMeters: accuracy,
        fromGps: true,
      );
    }
    return GeoLocation(
      city: '',
      areaName: '',
      postalCode: '',
      formattedAddress: '${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)}',
      lat: lat,
      lng: lng,
      accuracyMeters: accuracy,
      fromGps: true,
    );
  }

  Future<GeoLocation> locateQuery(String text) async {
    final clean = text.trim();
    final isPin = RegExp(r'^\d{6}$').hasMatch(clean);
    final data = await _get('/api/geo-dispatch/locate', query: {
      if (isPin) 'postalCode': clean else 'city': clean,
      'addressText': clean,
    });
    if (data is Map) {
      return GeoLocation(
        city: data['city']?.toString() ?? (isPin ? '' : clean),
        areaName: data['areaName']?.toString() ?? '',
        postalCode: data['postalCode']?.toString() ?? (isPin ? clean : ''),
        formattedAddress: data['formattedAddress']?.toString() ?? clean,
        lat: toDoubleVal(data['lat']),
        lng: toDoubleVal(data['lng']),
        fromGps: false,
      );
    }
    return GeoLocation(
      city: isPin ? '' : clean,
      areaName: '',
      postalCode: isPin ? clean : '',
      formattedAddress: clean,
      lat: 0,
      lng: 0,
    );
  }

  // ==================== SUPPORT DESK ====================

  Future<List<SupportTicket>> fetchSupportTickets({String scope = 'mine'}) async {
    final data = _asMap(await _get('/api/support/tickets', query: {'scope': scope}));
    return _asList(data['tickets'], SupportTicket.fromJson);
  }

  Future<SupportTicket> createSupportTicket(Map<String, dynamic> payload) async {
    final data = _asMap(await _post('/api/support/tickets', payload, timeoutSec: 25));
    return SupportTicket.fromJson(data['ticket'] is Map ? _asMap(data['ticket']) : data);
  }

  Future<SupportTicket> postSupportMessage(String ticketId, String body, {bool isInternal = false}) async {
    final data = _asMap(await _post('/api/support/tickets/${Uri.encodeComponent(ticketId)}/messages', {
      'body': body.trim(),
      'isInternal': isInternal,
    }));
    return SupportTicket.fromJson(data['ticket'] is Map ? _asMap(data['ticket']) : data);
  }

  Future<SupportTicket> updateSupportTicket(String ticketId, Map<String, dynamic> updates) async {
    final data = _asMap(await _patch('/api/support/tickets/${Uri.encodeComponent(ticketId)}', updates));
    return SupportTicket.fromJson(data['ticket'] is Map ? _asMap(data['ticket']) : data);
  }

  Future<List<AssistedOrder>> fetchAssistedOrders({String scope = 'mine'}) async {
    final data = _asMap(await _get('/api/support/assisted-orders', query: {'scope': scope}));
    return _asList(data['orders'], AssistedOrder.fromJson);
  }

  // ==================== DORA AI & PYTHON ML ====================

  Future<DoraReply> askDora(String prompt, {Map<String, dynamic>? context}) async {
    final data = _asMap(await _post(
      '/api/pymodel/assistant',
      {
        'prompt': prompt.trim(),
        'context': context ?? {},
      },
      timeoutSec: 25,
    ));
    return DoraReply.fromJson(data);
  }

  Future<ExtractedProductDraft> extractProductUrl(String url) async {
    final data = _asMap(await _post(
      '/api/pymodel/extract-url',
      {'url': url.trim(), 'targetType': 'product', 'includeImages': true},
      timeoutSec: 30,
    ));
    return ExtractedProductDraft.fromJson(data);
  }

  // ==================== ADMIN PORTAL ====================

  Future<AdminOverview> fetchAdminOverview() async {
    final data = _asMap(await _get('/api/store/admin/overview', timeoutSec: 25));
    return AdminOverview.fromJson(data);
  }

  Future<Product> adminUpdateProduct(String productId, Map<String, dynamic> patch) async {
    final data = _asMap(await _patch('/api/store/admin/products/${Uri.encodeComponent(productId)}', patch));
    return Product.fromJson(data);
  }

  Future<void> adminDeleteProduct(String productId) async {
    await _delete('/api/store/admin/products/${Uri.encodeComponent(productId)}');
  }

  Future<void> adminUpdateUserMode(String uid, String accountMode) async {
    await _patch('/api/store/admin/users/${Uri.encodeComponent(uid)}/account-mode', {
      'accountMode': accountMode,
    });
  }

  Future<void> adminSoftDeleteUser(String uid) async {
    await _delete('/api/store/admin/users/${Uri.encodeComponent(uid)}');
  }

  Future<void> adminUpdateUserStatus(String uid, String status) async {
    await _patch('/api/store/admin/users/${Uri.encodeComponent(uid)}/status', {
      'status': status,
    });
  }

  Future<List<Map<String, dynamic>>> fetchAdminClassifiedListings() async {
    final data = await _get('/api/classifieds/admin/listings', timeoutSec: 25);
    return _asList(data, (e) => e);
  }

  Future<void> adminUpdateClassifiedStatus(String listingId, String status) async {
    await _patch('/api/classifieds/admin/listings/${Uri.encodeComponent(listingId)}/status', {
      'status': status,
    });
  }

  Future<void> adminSoftDeleteClassified(String listingId) async {
    await _delete('/api/classifieds/admin/listings/${Uri.encodeComponent(listingId)}');
  }

  Future<List<Map<String, dynamic>>> fetchAdminServiceOfferings() async {
    final data = await _get('/api/services/admin/offerings', timeoutSec: 25);
    return _asList(data, (e) => e);
  }

  Future<void> adminUpdateServiceStatus(String offeringId, String status) async {
    await _patch('/api/services/admin/offerings/${Uri.encodeComponent(offeringId)}/status', {
      'status': status,
    });
  }

  Future<void> adminSoftDeleteService(String offeringId) async {
    await _delete('/api/services/admin/offerings/${Uri.encodeComponent(offeringId)}');
  }

  Future<List<Map<String, dynamic>>> fetchAdminAffiliateProducts() async {
    final data = await _get('/api/affiliate/admin/products', timeoutSec: 25);
    return _asList(data, (e) => e);
  }

  Future<Map<String, dynamic>> adminCreateAffiliateProduct(Map<String, dynamic> payload) async {
    return _asMap(await _post('/api/affiliate/admin/products', payload, timeoutSec: 25));
  }

  Future<Map<String, dynamic>> adminUpdateAffiliateProduct(
    String productId,
    Map<String, dynamic> payload,
  ) async {
    return _asMap(await _put('/api/affiliate/admin/products/${Uri.encodeComponent(productId)}', payload, timeoutSec: 25));
  }

  Future<Map<String, dynamic>> adminRunAffiliateDiscovery() async {
    return _asMap(await _post('/api/affiliate/admin/discovery/run', {}, timeoutSec: 30));
  }

  Future<void> adminUpdateAffiliateStatus(String productId, bool active) async {
    await _patch('/api/affiliate/admin/products/${Uri.encodeComponent(productId)}/status', {
      'active': active,
      'status': active ? 'active' : 'inactive',
    });
  }

  Future<void> adminSoftDeleteAffiliateProduct(String productId) async {
    await _delete('/api/affiliate/admin/products/${Uri.encodeComponent(productId)}');
  }

  Future<void> adminCreateEmployee(Map<String, dynamic> payload) async {
    await _post('/api/store/admin/employees', payload);
  }

  Future<void> adminDeleteEmployee(String employeeId) async {
    await _delete('/api/store/admin/employees/${Uri.encodeComponent(employeeId)}');
  }

  Future<void> adminCreateFinanceEntry(Map<String, dynamic> payload) async {
    await _post('/api/store/admin/finance', payload);
  }

  Future<void> adminDeleteFinanceEntry(String entryId) async {
    await _delete('/api/store/admin/finance/${Uri.encodeComponent(entryId)}');
  }

  // ==================== EXTRA WEB PARITY HELPERS ====================

  Future<VisionAnalysisResult> analyzeProductImage({
    required String dataUrl,
    String fileName = 'product.jpg',
    String hintText = '',
  }) async {
    final data = _asMap(await _post(
      '/api/pymodel/analyze-image',
      {
        'imageData': dataUrl,
        'fileName': fileName,
        'hintText': hintText,
      },
      timeoutSec: 25,
    ));
    return VisionAnalysisResult.fromJson(data);
  }

  Future<void> trainProductImage({
    required String dataUrl,
    String color = '',
    String fabric = '',
    String clothType = '',
    String subCategory = '',
    String title = '',
  }) async {
    await _post(
      '/api/pymodel/train-image',
      {
        'imageData': dataUrl,
        'color': color,
        'fabric': fabric,
        'clothType': clothType,
        'subCategory': subCategory,
        'title': title,
      },
      timeoutSec: 15,
    );
  }

  Future<void> createGeoBroadcast(Map<String, dynamic> payload) async {
    await _post('/api/geo-dispatch/broadcasts', payload);
  }

  Future<void> handoverToHub({
    required String dispatchId,
    required String courierPartner,
    required String courierTrackingId,
    String hubName = '',
    String deliveryNote = '',
  }) async {
    await _post('/api/logistics/dispatches/${Uri.encodeComponent(dispatchId)}/handover-hub', {
      'courierPartner': courierPartner,
      'courierTrackingId': courierTrackingId.trim(),
      if (hubName.trim().isNotEmpty) 'hubName': hubName.trim(),
      if (deliveryNote.trim().isNotEmpty) 'deliveryNote': deliveryNote.trim(),
    });
  }

  Future<void> recordHubEvent({
    required String dispatchId,
    required String status,
    String hubName = '',
    String city = '',
    String note = '',
  }) async {
    await _post('/api/logistics/dispatches/${Uri.encodeComponent(dispatchId)}/hub-event', {
      'status': status,
      if (hubName.trim().isNotEmpty) 'hubName': hubName.trim(),
      if (city.trim().isNotEmpty) 'city': city.trim(),
      if (note.trim().isNotEmpty) 'note': note.trim(),
    });
  }

  Future<Map<String, dynamic>> syncHub(String dispatchId) async {
    return _asMap(await _post('/api/logistics/dispatches/${Uri.encodeComponent(dispatchId)}/sync-hub', {}));
  }

  Future<Uint8List> fetchBinaryBytes(String path) async {
    final res = await http.get(_uri(path), headers: _headers()).timeout(const Duration(seconds: 25));
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException('Failed to download file (${res.statusCode})', statusCode: res.statusCode);
    }
    return res.bodyBytes;
  }

  Future<void> sendMlSignal({
    required String eventType,
    String text = '',
    String category = '',
    int? rating,
  }) async {
    await _post('/api/pymodel/signal', {
      'eventType': eventType,
      if (text.trim().isNotEmpty) 'text': text.trim(),
      if (category.trim().isNotEmpty) 'category': category.trim(),
      if (rating != null) 'rating': rating,
    });
  }
}
