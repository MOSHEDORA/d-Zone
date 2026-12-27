import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/dzone_models.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;
  ApiException(this.message, {this.statusCode});

  @override
  String toString() => message;
}

class DZoneApi {
  String baseUrl;
  String? token;

  DZoneApi({
    this.baseUrl = 'https://dzone-marketplace.onrender.com',
    this.token,
  });

  Uri _uri(String path, [Map<String, String>? query]) {
    final cleanBase = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final cleanPath = path.startsWith('/') ? path : '/$path';
    return Uri.parse('$cleanBase$cleanPath').replace(queryParameters: query);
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

  Future<dynamic> _get(String path, {Map<String, String>? query}) async {
    final res = await http
        .get(_uri(path, query), headers: _headers())
        .timeout(const Duration(seconds: 15));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _post(String path, Map<String, dynamic> payload) async {
    final res = await http
        .post(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(const Duration(seconds: 18));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _patch(String path, Map<String, dynamic> payload) async {
    final res = await http
        .patch(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(const Duration(seconds: 15));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _throwError(res, body);
    return body;
  }

  Future<dynamic> _put(String path, Map<String, dynamic> payload) async {
    final res = await http
        .put(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(const Duration(seconds: 15));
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

  Future<bool> checkHealth() async {
    try {
      final res = await _get('/api/health');
      return res is Map && res['ok'] == true;
    } catch (_) {
      return false;
    }
  }

  // ---- Auth ----
  Future<(String, AuthUser)> login(String email, String password) async {
    final data = await _post('/api/auth/login', {
      'email': email.trim(),
      'password': password,
    }) as Map<String, dynamic>;
    final jwt = data['token']?.toString() ?? '';
    final user = AuthUser.fromJson(Map<String, dynamic>.from(data['user'] as Map));
    return (jwt, user);
  }

  Future<(String, AuthUser)> register({
    required String email,
    required String password,
    required String displayName,
    String accountMode = 'buyer',
  }) async {
    final data = await _post('/api/auth/register', {
      'email': email.trim(),
      'password': password,
      'displayName': displayName.trim(),
      'accountMode': accountMode,
    }) as Map<String, dynamic>;
    final jwt = data['token']?.toString() ?? '';
    final user = AuthUser.fromJson(Map<String, dynamic>.from(data['user'] as Map));
    return (jwt, user);
  }

  Future<AuthUser?> fetchMe() async {
    if (token == null || token!.isEmpty) return null;
    final data = await _get('/api/auth/me') as Map<String, dynamic>;
    if (data['user'] is Map) {
      return AuthUser.fromJson(Map<String, dynamic>.from(data['user'] as Map));
    }
    return null;
  }

  // ---- Profile ----
  Future<UserProfile?> fetchProfile() async {
    final data = await _get('/api/store/profile');
    if (data is Map) return UserProfile.fromJson(Map<String, dynamic>.from(data));
    return null;
  }

  Future<UserProfile?> updateProfile({
    required String displayName,
    required String phone,
    required String addressLine,
    required String city,
    required String postalCode,
    String accountMode = 'buyer',
  }) async {
    final data = await _put('/api/store/profile', {
      'displayName': displayName.trim(),
      'phone': phone.trim(),
      'addressLine': addressLine.trim(),
      'city': city.trim(),
      'postalCode': postalCode.trim(),
      'accountMode': accountMode,
    });
    if (data is Map) return UserProfile.fromJson(Map<String, dynamic>.from(data));
    return null;
  }

  // ---- Catalog & Coupons ----
  Future<List<Product>> fetchProducts({String? sellerId}) async {
    final data = await _get(
      '/api/store/products',
      query: sellerId != null && sellerId.isNotEmpty ? {'sellerId': sellerId} : null,
    );
    if (data is List) {
      return data.whereType<Map>().map((e) => Product.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<Product> createProduct(Map<String, dynamic> payload) async {
    final data = await _post('/api/store/products', payload);
    return Product.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<List<Coupon>> fetchCoupons() async {
    final data = await _get('/api/store/coupons');
    if (data is Map && data['coupons'] is List) {
      return (data['coupons'] as List)
          .whereType<Map>()
          .map((e) => Coupon.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  // ---- Cart & Wishlist ----
  Future<List<CartItem>> fetchCart() async {
    final data = await _get('/api/store/cart');
    if (data is List) {
      return data.whereType<Map>().map((e) => CartItem.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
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

  // ---- Orders ----
  Future<List<OrderRecord>> fetchOrders() async {
    final data = await _get('/api/store/orders');
    if (data is List) {
      return data.whereType<Map>().map((e) => OrderRecord.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<OrderRecord>> checkout({
    required String buyerName,
    required String buyerPhone,
    required String shippingAddress,
    required String shippingCity,
    required String shippingPostalCode,
    required String paymentMethod,
    String? couponCode,
  }) async {
    final data = await _post('/api/store/orders/checkout', {
      'buyerName': buyerName.trim(),
      'buyerPhone': buyerPhone.trim(),
      'shippingAddress': shippingAddress.trim(),
      'shippingCity': shippingCity.trim(),
      'shippingPostalCode': shippingPostalCode.trim(),
      'paymentMethod': paymentMethod,
      if (couponCode != null && couponCode.trim().isNotEmpty) 'couponCode': couponCode.trim(),
    });
    if (data is Map && data['orders'] is List) {
      return (data['orders'] as List)
          .whereType<Map>()
          .map((e) => OrderRecord.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<void> cancelOrder(String orderId) async {
    await _post('/api/store/orders/${Uri.encodeComponent(orderId)}/cancel', {});
  }

  // ---- Services ----
  Future<List<ServiceOffering>> fetchServiceOfferings() async {
    final data = await _get('/api/services/offerings');
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => ServiceOffering.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<List<ServiceProvider>> fetchServiceProviders() async {
    final data = await _get('/api/services/providers');
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => ServiceProvider.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<List<ServiceBooking>> fetchServiceBookings() async {
    final data = await _get('/api/services/bookings');
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => ServiceBooking.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<void> createServiceBooking(Map<String, dynamic> payload) async {
    await _post('/api/services/bookings', payload);
  }

  Future<void> cancelServiceBooking(String bookingId) async {
    await _post('/api/services/bookings/${Uri.encodeComponent(bookingId)}/cancel', {});
  }

  Future<void> toggleSupplierOnline(bool isOnline) async {
    await _patch('/api/services/providers/me/online', {'isOnline': isOnline});
  }

  // ---- Geo Reverse Geocoding & PIN lookup ----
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
      double parseNum(dynamic v) => v is num ? v.toDouble() : double.tryParse(v?.toString() ?? '') ?? 0;
      return GeoLocation(
        city: data['city']?.toString() ?? (isPin ? '' : clean),
        areaName: data['areaName']?.toString() ?? '',
        postalCode: data['postalCode']?.toString() ?? (isPin ? clean : ''),
        formattedAddress: data['formattedAddress']?.toString() ?? clean,
        lat: parseNum(data['lat']),
        lng: parseNum(data['lng']),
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
}
