import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../theme/dzone_theme.dart';
import '../widgets/quick_tile_switcher.dart';

class FeatureMeta {
  final String featureKey;
  final String displayName;
  final String status;
  final String launchCity;
  final String bannerMessage;
  final String description;

  const FeatureMeta({
    required this.featureKey,
    required this.displayName,
    required this.status,
    this.launchCity = 'Kakinada',
    this.bannerMessage = '',
    this.description = '',
  });

  bool get isActive => status.toUpperCase() == 'ACTIVE';
  bool get isComingSoon => status.toUpperCase() == 'COMING_SOON';
  bool get isHidden => status.toUpperCase() == 'HIDDEN';

  factory FeatureMeta.fromJson(Map<String, dynamic> j) => FeatureMeta(
        featureKey: (j['featureKey'] ?? '').toString(),
        displayName: (j['displayName'] ?? '').toString(),
        status: (j['status'] ?? 'COMING_SOON').toString().toUpperCase(),
        launchCity: (j['launchCity'] ?? 'Kakinada').toString(),
        bannerMessage: (j['bannerMessage'] ?? '').toString(),
        description: (j['description'] ?? '').toString(),
      );
}

class FeatureAvailability {
  final String launchCity;
  final Map<String, FeatureMeta> _byKey;

  const FeatureAvailability({
    required this.launchCity,
    required Map<String, FeatureMeta> byKey,
  }) : _byKey = byKey;

  static const FeatureAvailability defaults = FeatureAvailability(
    launchCity: 'Kakinada',
    byKey: {
      'marketplace': FeatureMeta(
        featureKey: 'marketplace',
        displayName: 'Marketplace',
        status: 'ACTIVE',
      ),
      'kirana': FeatureMeta(
        featureKey: 'kirana',
        displayName: 'Kirana / Groceries',
        status: 'ACTIVE',
      ),
      'reuse': FeatureMeta(
        featureKey: 'reuse',
        displayName: 'D-Zone ReUse',
        status: 'ACTIVE',
      ),
      'food': FeatureMeta(
        featureKey: 'food',
        displayName: 'Food & Dining',
        status: 'COMING_SOON',
        bannerMessage:
            'Food & Dining is launching soon in Kakinada! We are onboarding trusted local restaurants.',
      ),
      'pharmacy': FeatureMeta(
        featureKey: 'pharmacy',
        displayName: 'Health & Pharmacy',
        status: 'COMING_SOON',
        bannerMessage:
            'Health & Pharmacy is launching soon in Kakinada! Licensed local pharmacies are being verified.',
      ),
      'home_services': FeatureMeta(
        featureKey: 'home_services',
        displayName: 'Home Services',
        status: 'COMING_SOON',
        bannerMessage:
            'Home Services is launching soon in Kakinada! Skilled local professionals are registering now.',
      ),
      'logistics': FeatureMeta(
        featureKey: 'logistics',
        displayName: 'Logistics & Delivery',
        status: 'COMING_SOON',
        bannerMessage:
            'Standalone Logistics & Courier booking is launching soon in Kakinada. Local Marketplace & Kirana delivery remains active.',
      ),
      'volunteer': FeatureMeta(
        featureKey: 'volunteer',
        displayName: 'Volunteer & Care Hub',
        status: 'ACTIVE',
      ),
    },
  );

  static String? featureKeyForDestination(AppDestination dest) {
    switch (dest) {
      case AppDestination.marketplace:
        return 'marketplace';
      case AppDestination.groceries:
        return 'kirana';
      case AppDestination.reuse:
        return 'reuse';
      case AppDestination.food:
        return 'food';
      case AppDestination.pharmacy:
        return 'pharmacy';
      case AppDestination.services:
        return 'home_services';
      case AppDestination.volunteer:
        return 'volunteer';
      default:
        return null;
    }
  }

  FeatureMeta metaFor(String key) =>
      _byKey[key] ??
      defaults._byKey[key] ??
      FeatureMeta(featureKey: key, displayName: key, status: 'COMING_SOON', launchCity: launchCity);

  bool isDestinationActive(AppDestination dest) {
    final key = featureKeyForDestination(dest);
    if (key == null) return true;
    return metaFor(key).isActive;
  }

  bool isDestinationComingSoon(AppDestination dest) {
    final key = featureKeyForDestination(dest);
    if (key == null) return false;
    return metaFor(key).isComingSoon;
  }

  static Future<FeatureAvailability> fetch(String baseUrl) async {
    try {
      final clean = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
      final res = await http
          .get(Uri.parse('$clean/api/features'), headers: {'Accept': 'application/json'})
          .timeout(const Duration(seconds: 8));
      if (res.statusCode != 200 || res.body.isEmpty) return defaults;
      final data = jsonDecode(res.body);
      if (data is! Map<String, dynamic>) return defaults;
      final city = (data['launchCity'] ?? 'Kakinada').toString();
      final list = data['features'];
      final map = <String, FeatureMeta>{...defaults._byKey};
      if (list is List) {
        for (final item in list) {
          if (item is Map<String, dynamic>) {
            final meta = FeatureMeta.fromJson(item);
            if (meta.featureKey.isNotEmpty) map[meta.featureKey] = meta;
          }
        }
      }
      return FeatureAvailability(launchCity: city, byKey: map);
    } catch (_) {
      return defaults;
    }
  }

  static Future<void> showComingSoonDialog(
    BuildContext context,
    FeatureMeta meta, {
    void Function(AppDestination dest)? onExploreActive,
  }) {
    final msg = meta.bannerMessage.isNotEmpty
        ? meta.bannerMessage
        : '${meta.displayName} is launching soon in ${meta.launchCity}, Andhra Pradesh. Orders and partner activation are paused until launch.';

    return showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        titlePadding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
        contentPadding: const EdgeInsets.fromLTRB(20, 12, 20, 10),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFB45309), Color(0xFFD97706)],
                ),
                borderRadius: BorderRadius.circular(99),
                border: Border.all(color: const Color(0xFFFCD34D)),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.lock_rounded, size: 12, color: Color(0xFFFFFBEB)),
                  const SizedBox(width: 5),
                  Text(
                    'LOCKED · COMING SOON · ${meta.launchCity.toUpperCase()}',
                    style: const TextStyle(
                      fontSize: 9.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.6,
                      color: Color(0xFFFFFBEB),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Text(
              meta.displayName,
              style: const TextStyle(
                fontSize: 19,
                fontWeight: FontWeight.w800,
                color: DZoneTheme.ink,
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              msg,
              style: const TextStyle(fontSize: 13.5, height: 1.4, color: Color(0xFF4A443E)),
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFECFDF5),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFA7F3D0)),
              ),
              child: const Row(
                children: [
                  Icon(Icons.verified_rounded, size: 16, color: Color(0xFF047857)),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Live now: Marketplace, Kirana, D-Zone ReUse & Care Hub',
                      style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: Color(0xFF065F46)),
                    ),
                  ),
                ],
              ),
            ),
            if (onExploreActive != null) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  ActionChip(
                    label: const Text('Marketplace', style: TextStyle(fontSize: 11.5)),
                    onPressed: () {
                      Navigator.pop(ctx);
                      onExploreActive(AppDestination.marketplace);
                    },
                  ),
                  ActionChip(
                    label: const Text('Kirana', style: TextStyle(fontSize: 11.5)),
                    onPressed: () {
                      Navigator.pop(ctx);
                      onExploreActive(AppDestination.groceries);
                    },
                  ),
                  ActionChip(
                    label: const Text('Care Hub', style: TextStyle(fontSize: 11.5)),
                    onPressed: () {
                      Navigator.pop(ctx);
                      onExploreActive(AppDestination.volunteer);
                    },
                  ),
                  ActionChip(
                    label: const Text('D-Zone ReUse', style: TextStyle(fontSize: 11.5)),
                    onPressed: () {
                      Navigator.pop(ctx);
                      onExploreActive(AppDestination.reuse);
                    },
                  ),
                ],
              ),
            ],
          ],
        ),
        actions: [
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: DZoneTheme.ink),
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Got it'),
          ),
        ],
      ),
    );
  }
}
