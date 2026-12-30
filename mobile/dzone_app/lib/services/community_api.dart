import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/community_models.dart';
import 'dzone_api.dart';

/// Isolated REST API client for **D-Zone ReUse** (Pre-Owned Buy & Sell)
/// and **Volunteer & Care Hub** (Blood, Food Donation & Distribution Helpers).
class CommunityApi {
  final DZoneApi coreApi;

  CommunityApi(this.coreApi);

  Uri _uri(String path, [Map<String, String>? query]) {
    final cleanBase = coreApi.baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final cleanPath = path.startsWith('/') ? path : '/$path';
    final filtered = query?.entries.where((e) => e.value.isNotEmpty).toList();
    final qp = (filtered == null || filtered.isEmpty) ? null : Map.fromEntries(filtered);
    return Uri.parse('$cleanBase$cleanPath').replace(queryParameters: qp);
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (coreApi.token != null && coreApi.token!.isNotEmpty)
          'Authorization': 'Bearer ${coreApi.token}',
      };

  dynamic _decode(http.Response res) {
    if (res.body.isEmpty) return null;
    try {
      return jsonDecode(utf8.decode(res.bodyBytes));
    } catch (_) {
      return res.body;
    }
  }

  Never _fail(http.Response res, dynamic body) {
    String msg = 'Request failed (${res.statusCode})';
    if (body is Map) {
      msg = body['error']?.toString() ?? body['message']?.toString() ?? msg;
    }
    throw ApiException(msg, statusCode: res.statusCode);
  }

  Future<dynamic> _get(String path, {Map<String, String>? query}) async {
    final res = await http.get(_uri(path, query), headers: _headers()).timeout(const Duration(seconds: 15));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _fail(res, body);
    return body;
  }

  Future<dynamic> _post(String path, [Map<String, dynamic>? payload]) async {
    final res = await http
        .post(_uri(path), headers: _headers(), body: payload == null ? null : jsonEncode(payload))
        .timeout(const Duration(seconds: 20));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _fail(res, body);
    return body;
  }

  Future<dynamic> _put(String path, Map<String, dynamic> payload) async {
    final res = await http
        .put(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(const Duration(seconds: 20));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _fail(res, body);
    return body;
  }

  Future<dynamic> _patch(String path, Map<String, dynamic> payload) async {
    final res = await http
        .patch(_uri(path), headers: _headers(), body: jsonEncode(payload))
        .timeout(const Duration(seconds: 18));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _fail(res, body);
    return body;
  }

  Future<dynamic> _delete(String path) async {
    final res = await http.delete(_uri(path), headers: _headers()).timeout(const Duration(seconds: 15));
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) _fail(res, body);
    return body;
  }

  // ==================== D-ZONE REUSE (PRE-OWNED MARKET) ====================

  Future<ReuseStats> fetchReuseStats() async {
    final data = await _get('/api/classifieds/stats');
    return ReuseStats.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<List<ReuseListing>> fetchReuseListings({
    String q = '',
    String category = 'All',
    String city = 'All',
    String condition = 'All',
    bool negotiable = false,
    bool freeOnly = false,
    String sort = 'newest',
  }) async {
    final data = await _get('/api/classifieds/listings', query: {
      if (q.trim().isNotEmpty) 'q': q.trim(),
      if (category != 'All') 'category': category,
      if (city != 'All') 'city': city,
      if (condition != 'All') 'condition': condition,
      if (negotiable) 'negotiable': 'true',
      if (freeOnly) 'freeOnly': 'true',
      'sort': sort,
    });
    if (data is List) {
      return data.whereType<Map>().map((e) => ReuseListing.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<ReuseListing> fetchReuseDetail(String listingId) async {
    final data = await _get('/api/classifieds/listings/${Uri.encodeComponent(listingId)}', query: {'trackView': 'true'});
    return ReuseListing.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<String> uploadReuseImage({
    required String dataUrl,
    required String fileName,
    required String mimeType,
  }) async {
    final data = await _post('/api/classifieds/images', {
      'dataUrl': dataUrl,
      'fileName': fileName,
      'mimeType': mimeType,
    });
    return (data as Map)['ref']?.toString() ?? '';
  }

  Future<ReuseListing> createReuseListing(Map<String, dynamic> payload) async {
    final data = await _post('/api/classifieds/listings', payload);
    return ReuseListing.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<ReuseListing> updateReuseStatus(
    String listingId, {
    required String status,
    double? soldPrice,
    String? buyerName,
    String? buyerId,
  }) async {
    final data = await _patch('/api/classifieds/listings/${Uri.encodeComponent(listingId)}/status', {
      'status': status,
      if (soldPrice != null) 'soldPrice': soldPrice,
      if (buyerName != null && buyerName.isNotEmpty) 'buyerName': buyerName,
      if (buyerId != null && buyerId.isNotEmpty) 'buyerId': buyerId,
    });
    return ReuseListing.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<ReuseListing> bumpReuseListing(String listingId) async {
    final data = await _post('/api/classifieds/listings/${Uri.encodeComponent(listingId)}/bump', {});
    return ReuseListing.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> deleteReuseListing(String listingId) async {
    await _delete('/api/classifieds/listings/${Uri.encodeComponent(listingId)}');
  }

  Future<List<ReuseListing>> fetchMyReuseAds() async {
    final data = await _get('/api/classifieds/my-ads');
    if (data is List) {
      return data.whereType<Map>().map((e) => ReuseListing.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<ReuseListing>> fetchMyReusePurchases() async {
    final data = await _get('/api/classifieds/my-purchases');
    if (data is List) {
      return data.whereType<Map>().map((e) => ReuseListing.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<ReuseListing>> fetchReuseFavorites() async {
    final data = await _get('/api/classifieds/favorites');
    if (data is List) {
      return data.whereType<Map>().map((e) => ReuseListing.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<Map<String, dynamic>> toggleReuseFavorite(String listingId) async {
    final data = await _post('/api/classifieds/listings/${Uri.encodeComponent(listingId)}/favorite', {});
    return Map<String, dynamic>.from(data as Map);
  }

  Future<List<ReuseThread>> fetchReuseThreads() async {
    final data = await _get('/api/classifieds/threads');
    if (data is List) {
      return data.whereType<Map>().map((e) => ReuseThread.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<ReuseMessage>> fetchThreadMessages(String threadId) async {
    final data = await _get('/api/classifieds/threads/${Uri.encodeComponent(threadId)}/messages');
    if (data is List) {
      return data.whereType<Map>().map((e) => ReuseMessage.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<ReuseMessage> sendReuseMessage(
    String listingId, {
    String? buyerId,
    String? buyerName,
    String? senderName,
    String messageType = 'text',
    String text = '',
    double? offerAmount,
  }) async {
    final data = await _post('/api/classifieds/listings/${Uri.encodeComponent(listingId)}/messages', {
      if (buyerId != null && buyerId.isNotEmpty) 'buyerId': buyerId,
      if (buyerName != null && buyerName.isNotEmpty) 'buyerName': buyerName,
      if (senderName != null && senderName.isNotEmpty) 'senderName': senderName,
      'messageType': messageType,
      'text': text,
      if (offerAmount != null) 'offerAmount': offerAmount,
    });
    return ReuseMessage.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> respondReuseOffer(
    String messageId, {
    required String action,
    double? counterAmount,
    bool reserveListing = false,
  }) async {
    await _patch('/api/classifieds/messages/${Uri.encodeComponent(messageId)}/offer', {
      'action': action,
      if (counterAmount != null) 'counterAmount': counterAmount,
      'reserveListing': reserveListing,
    });
  }

  Future<void> reportReuseListing(String listingId, String reason, String details) async {
    await _post('/api/classifieds/listings/${Uri.encodeComponent(listingId)}/report', {
      'reason': reason,
      'details': details,
    });
  }

  // ==================== VOLUNTEER & CARE HUB ====================

  Future<VolunteerStats> fetchVolunteerStats() async {
    final data = await _get('/api/volunteer/stats');
    return VolunteerStats.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<VolunteerProfile?> fetchMyVolunteerProfile() async {
    final data = await _get('/api/volunteer/profile/me');
    if (data == null || (data is String && data.isEmpty)) return null;
    if (data is Map) return VolunteerProfile.fromJson(Map<String, dynamic>.from(data));
    return null;
  }

  Future<VolunteerProfile> saveMyVolunteerProfile(Map<String, dynamic> payload) async {
    final data = await _put('/api/volunteer/profile/me', payload);
    return VolunteerProfile.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<VolunteerProfile> updateVolunteerAvailability(String status) async {
    final data = await _patch('/api/volunteer/profile/me/availability', {
      'availabilityStatus': status,
    });
    return VolunteerProfile.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<List<VolunteerProfile>> fetchVolunteerDirectory({
    String bloodGroup = 'ALL',
    String role = 'all',
    bool availableOnly = false,
  }) async {
    final data = await _get('/api/volunteer/directory', query: {
      if (bloodGroup != 'ALL') 'bloodGroup': bloodGroup,
      if (role != 'all') 'role': role,
      if (availableOnly) 'availableOnly': 'true',
    });
    if (data is List) {
      return data.whereType<Map>().map((e) => VolunteerProfile.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<VolunteerRequest>> fetchVolunteerRequests({
    String type = 'all',
    String city = 'All',
    String bloodGroup = 'ALL',
  }) async {
    final data = await _get('/api/volunteer/requests', query: {
      if (type != 'all') 'type': type,
      if (city != 'All') 'city': city,
      if (bloodGroup != 'ALL') 'bloodGroup': bloodGroup,
    });
    if (data is List) {
      return data.whereType<Map>().map((e) => VolunteerRequest.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<VolunteerRequest> createVolunteerRequest(Map<String, dynamic> payload) async {
    final data = await _post('/api/volunteer/requests', payload);
    return VolunteerRequest.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<VolunteerRequest> updateVolunteerRequestStatus(String requestId, String status) async {
    final data = await _patch('/api/volunteer/requests/${Uri.encodeComponent(requestId)}/status', {
      'status': status,
    });
    return VolunteerRequest.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> joinVolunteerRequest(
    String requestId, {
    String? volunteerName,
    String? volunteerPhone,
    String? volunteerBloodGroup,
    String? roleNote,
  }) async {
    await _post('/api/volunteer/requests/${Uri.encodeComponent(requestId)}/join', {
      if (volunteerName != null && volunteerName.isNotEmpty) 'volunteerName': volunteerName,
      if (volunteerPhone != null && volunteerPhone.isNotEmpty) 'volunteerPhone': volunteerPhone,
      if (volunteerBloodGroup != null && volunteerBloodGroup.isNotEmpty) 'volunteerBloodGroup': volunteerBloodGroup,
      if (roleNote != null && roleNote.isNotEmpty) 'roleNote': roleNote,
    });
  }

  Future<void> withdrawVolunteerRequest(String requestId) async {
    await _post('/api/volunteer/requests/${Uri.encodeComponent(requestId)}/withdraw', {});
  }

  Future<List<VolunteerCommitment>> fetchRequestCommitments(String requestId) async {
    final data = await _get('/api/volunteer/requests/${Uri.encodeComponent(requestId)}/commitments');
    if (data is List) {
      return data.whereType<Map>().map((e) => VolunteerCommitment.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<VolunteerNotificationItem>> fetchVolunteerNotifications() async {
    final data = await _get('/api/volunteer/notifications');
    if (data is List) {
      return data.whereType<Map>().map((e) => VolunteerNotificationItem.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<void> updateNotificationStatus(String notificationId, String status) async {
    await _patch('/api/volunteer/notifications/${Uri.encodeComponent(notificationId)}/status', {
      'status': status,
    });
  }

  Future<void> markAllVolunteerNotificationsRead() async {
    await _post('/api/volunteer/notifications/mark-all-read', {});
  }
}
