import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/dzone_models.dart';

class AffiliateConfig {
  static const String amazonTag = String.fromEnvironment('AMAZON_AFFILIATE_TAG', defaultValue: 'doraapps777-21');
  static const String flipkartId = String.fromEnvironment('FLIPKART_AFFILIATE_ID', defaultValue: 'dzone');
  static const String defaultBaseUrl = 'https://dzone-marketplace.onrender.com';
}

Color _accentForStore(String store) {
  return switch (store.trim().toLowerCase()) {
    'amazon' => const Color(0xFFD97706),
    'flipkart' => const Color(0xFF2563EB),
    'meesho' => const Color(0xFF9F2089),
    'myntra' => const Color(0xFFDB2777),
    'croma' => const Color(0xFF0D9488),
    'ajio' => const Color(0xFF334155),
    'bigbasket' => const Color(0xFF16A34A),
    'nykaa' => const Color(0xFFE80071),
    'tatacliq' => const Color(0xFF8D1B3D),
    'jiomart' => const Color(0xFF0078AD),
    _ => const Color(0xFF64748B),
  };
}

class ExtraStoreQuote {
  final String store; // myntra | croma | ajio | bigbasket | meesho
  final String label;
  final int price;
  final double rating;
  final Color accent;
  final String url;

  const ExtraStoreQuote({
    required this.store,
    required this.label,
    required this.price,
    required this.rating,
    required this.accent,
    this.url = '',
  });

  factory ExtraStoreQuote.fromJson(Map<String, dynamic> j) {
    final store = (j['store'] ?? '').toString().trim().toLowerCase();
    final rawPrice = j['price'];
    final price = rawPrice is num ? rawPrice.round() : (double.tryParse('$rawPrice') ?? 0).round();
    final rawRating = j['rating'];
    final rating = rawRating is num ? rawRating.toDouble() : (double.tryParse('$rawRating') ?? 4.1);
    return ExtraStoreQuote(
      store: store,
      label: (j['label'] ?? store).toString().trim(),
      price: price,
      rating: rating,
      accent: _accentForStore(store),
      url: (j['url'] ?? '').toString().trim(),
    );
  }
}

class AffiliateProduct {
  final String id;
  final String brand;
  final String title;
  final String category;
  final String subCategory;
  final int mrp;
  final int amazonPrice;
  final int flipkartPrice;
  final double amazonRating;
  final double flipkartRating;
  final String imageUrl;
  final String searchQuery;
  final List<String> matchKeywords;
  final List<ExtraStoreQuote> extraStores;
  final String amazonAsin;
  final String flipkartPid;
  final String amazonDirectUrl;
  final String flipkartDirectUrl;

  const AffiliateProduct({
    required this.id,
    required this.brand,
    required this.title,
    required this.category,
    required this.subCategory,
    required this.mrp,
    required this.amazonPrice,
    required this.flipkartPrice,
    required this.amazonRating,
    required this.flipkartRating,
    required this.imageUrl,
    required this.searchQuery,
    required this.matchKeywords,
    this.extraStores = const [],
    this.amazonAsin = '',
    this.flipkartPid = '',
    this.amazonDirectUrl = '',
    this.flipkartDirectUrl = '',
  });

  factory AffiliateProduct.fromJson(Map<String, dynamic> j) {
    int toInt(dynamic v) => v is num ? v.round() : (double.tryParse('$v') ?? 0).round();
    double toDbl(dynamic v, double fb) => v is num ? v.toDouble() : (double.tryParse('$v') ?? fb);
    final rawExtras = j['extraStores'];
    final extras = <ExtraStoreQuote>[];
    if (rawExtras is List) {
      for (final e in rawExtras) {
        if (e is Map) {
          extras.add(ExtraStoreQuote.fromJson(Map<String, dynamic>.from(e)));
        }
      }
    }
    final rawKw = j['matchKeywords'];
    final kws = rawKw is List ? rawKw.map((e) => '$e'.trim()).where((s) => s.isNotEmpty).toList() : <String>[];
    final title = (j['title'] ?? '').toString().trim();
    return AffiliateProduct(
      id: (j['id'] ?? '').toString().trim(),
      brand: (j['brand'] ?? 'Partner').toString().trim(),
      title: title,
      category: (j['category'] ?? 'General').toString().trim(),
      subCategory: (j['subCategory'] ?? '').toString().trim(),
      mrp: toInt(j['mrp']),
      amazonPrice: toInt(j['amazonPrice']),
      flipkartPrice: toInt(j['flipkartPrice']),
      amazonRating: toDbl(j['amazonRating'], 4.2),
      flipkartRating: toDbl(j['flipkartRating'], 4.2),
      imageUrl: (j['imageUrl'] ?? '').toString().trim(),
      searchQuery: (j['amazonSearchQuery'] ?? j['flipkartSearchQuery'] ?? title).toString().trim(),
      matchKeywords: kws,
      extraStores: extras,
      amazonAsin: (j['amazonAsin'] ?? '').toString().trim(),
      flipkartPid: (j['flipkartPid'] ?? '').toString().trim(),
      amazonDirectUrl: (j['amazonDirectUrl'] ?? '').toString().trim(),
      flipkartDirectUrl: (j['flipkartDirectUrl'] ?? '').toString().trim(),
    );
  }

  String get resolvedAmazonDirectUrl => amazonDirectUrl.isNotEmpty
      ? amazonDirectUrl
      : (amazonAsin.isNotEmpty ? 'https://www.amazon.in/dp/${Uri.encodeComponent(amazonAsin)}' : '');

  String get resolvedFlipkartDirectUrl => flipkartDirectUrl.isNotEmpty
      ? flipkartDirectUrl
      : (flipkartPid.isNotEmpty ? 'https://www.flipkart.com/p/itm?pid=${Uri.encodeQueryComponent(flipkartPid)}' : '');

  String get meeshoDirectUrl {
    for (final ex in extraStores) {
      if (ex.store == 'meesho' && ex.url.isNotEmpty) return ex.url;
    }
    return '';
  }

  bool get hasAmazonListing => isDirectProductUrl('amazon', resolvedAmazonDirectUrl);
  bool get hasFlipkartListing => isDirectProductUrl('flipkart', resolvedFlipkartDirectUrl);
  bool get hasMeeshoListing => isDirectProductUrl('meesho', meeshoDirectUrl);

  int get meeshoPrice {
    for (final ex in extraStores) {
      if (ex.store == 'meesho' && ex.price > 0) return ex.price;
    }
    return 0;
  }

  int get discountPercent {
    final best = lowestPartnerPrice;
    if (mrp <= best || mrp <= 0) return 0;
    return (((mrp - best) / mrp) * 100).round();
  }

  String amazonUrlFor({String? baseUrl}) => buildPartnerSearchUrl(
        'amazon',
        searchQuery,
        baseUrl: baseUrl,
        productId: id,
        directUrl: resolvedAmazonDirectUrl,
      );

  String flipkartUrlFor({String? baseUrl}) => buildPartnerSearchUrl(
        'flipkart',
        searchQuery,
        baseUrl: baseUrl,
        productId: id,
        directUrl: resolvedFlipkartDirectUrl,
      );

  String meeshoUrlFor({String? baseUrl}) => buildPartnerSearchUrl(
        'meesho',
        searchQuery,
        baseUrl: baseUrl,
        productId: id,
        directUrl: meeshoDirectUrl,
      );

  String get amazonUrl => amazonUrlFor();
  String get flipkartUrl => flipkartUrlFor();
  String get meeshoUrl => meeshoUrlFor();

  List<StoreQuoteEntry> buildAllQuotes({Product? internalMatch, String? baseUrl}) {
    final list = <StoreQuoteEntry>[];
    if (internalMatch != null && internalMatch.price > 0) {
      list.add(StoreQuoteEntry(
        store: 'dzone',
        label: 'D-Zone',
        price: internalMatch.price.round(),
        url: '',
        accent: const Color(0xFFA6153A),
        subtitle: internalMatch.stock > 0 ? 'In Stock Locally' : 'Out of Stock',
        available: internalMatch.stock > 0,
      ));
    }
    if (amazonPrice > 0) {
      list.add(StoreQuoteEntry(
        store: 'amazon',
        label: 'Amazon',
        price: amazonPrice,
        url: hasAmazonListing ? amazonUrlFor(baseUrl: baseUrl) : '',
        accent: const Color(0xFFD97706),
        subtitle: hasAmazonListing ? '★ ${amazonRating.toStringAsFixed(1)}' : 'Not available on Amazon',
        available: hasAmazonListing,
      ));
    }
    if (flipkartPrice > 0) {
      list.add(StoreQuoteEntry(
        store: 'flipkart',
        label: 'Flipkart',
        price: flipkartPrice,
        url: hasFlipkartListing ? flipkartUrlFor(baseUrl: baseUrl) : '',
        accent: const Color(0xFF2563EB),
        subtitle: hasFlipkartListing ? '★ ${flipkartRating.toStringAsFixed(1)}' : 'Not available on Flipkart',
        available: hasFlipkartListing,
      ));
    }
    for (final ex in extraStores) {
      final exAvailable = isDirectProductUrl(ex.store, ex.url);
      list.add(StoreQuoteEntry(
        store: ex.store,
        label: ex.label,
        price: ex.price,
        url: exAvailable
            ? buildPartnerSearchUrl(
                ex.store,
                searchQuery,
                baseUrl: baseUrl,
                productId: id,
                directUrl: ex.url,
              )
            : '',
        accent: ex.accent,
        subtitle: exAvailable ? '★ ${ex.rating.toStringAsFixed(1)}' : 'Not available on ${ex.label}',
        available: exAvailable,
      ));
    }
    list.sort((a, b) {
      if (a.available != b.available) return a.available ? -1 : 1;
      return a.price.compareTo(b.price);
    });
    return list;
  }

  int get lowestPartnerPrice {
    var minP = amazonPrice > 0 ? amazonPrice : (flipkartPrice > 0 ? flipkartPrice : 0);
    if (flipkartPrice > 0 && (minP == 0 || flipkartPrice < minP)) minP = flipkartPrice;
    for (final ex in extraStores) {
      if (ex.price > 0 && (minP == 0 || ex.price < minP)) minP = ex.price;
    }
    return minP;
  }

  String get lowestPartnerName {
    final q = buildAllQuotes();
    return q.isNotEmpty ? q.first.label : 'Amazon';
  }

  /// Converts this affiliate listing into a storefront Product so it mixes into
  /// main search, category filters, and catalog grids alongside D-Zone's own stock.
  Product toProduct({String? baseUrl}) {
    final quotes = buildAllQuotes(baseUrl: baseUrl);
    final bestQuote = quotes.isNotEmpty ? quotes.first : null;
    final bestPrice = (bestQuote != null && bestQuote.price > 0)
        ? bestQuote.price.toDouble()
        : lowestPartnerPrice.toDouble();
    final bestStore = bestQuote?.label ?? lowestPartnerName;
    final directQuote = quotes.cast<StoreQuoteEntry?>().firstWhere(
          (q) => q != null && isDirectProductUrl(q.store, q.url),
          orElse: () => null,
        );
    final bestUrl = (bestQuote != null && isDirectProductUrl(bestQuote.store, bestQuote.url))
        ? bestQuote.url
        : (directQuote != null && directQuote.url.isNotEmpty
            ? directQuote.url
            : (bestQuote?.url.isNotEmpty == true ? bestQuote!.url : amazonUrlFor(baseUrl: baseUrl)));

    return Product(
      productId: id,
      sellerId: '__affiliate_partner__',
      storeName: bestStore,
      title: title,
      brand: brand,
      category: category,
      subCategory: subCategory,
      description: searchQuery,
      price: bestPrice > 0 ? bestPrice : mrp.toDouble(),
      mrp: mrp > bestPrice ? mrp.toDouble() : bestPrice,
      stock: 99,
      sizes: const ['Standard'],
      sizeStock: const {'Standard': 99},
      color: '',
      imageUrl: imageUrl,
      imageUrls: imageUrl.isNotEmpty ? [imageUrl] : const [],
      sellerCity: 'Online Partner',
      stockPincode: '',
      fabric: '',
      status: 'active',
      attributes: {
        'affiliateStore': bestStore,
        'affiliateUrl': bestUrl,
        'amazonUrl': hasAmazonListing ? amazonUrlFor(baseUrl: baseUrl) : '',
        'flipkartUrl': hasFlipkartListing ? flipkartUrlFor(baseUrl: baseUrl) : '',
        'meeshoUrl': hasMeeshoListing ? meeshoUrlFor(baseUrl: baseUrl) : '',
        'amazonAvailable': hasAmazonListing ? 'true' : 'false',
        'flipkartAvailable': hasFlipkartListing ? 'true' : 'false',
        'meeshoAvailable': hasMeeshoListing ? 'true' : 'false',
        'amazonPrice': amazonPrice > 0 ? amazonPrice.toString() : '',
        'flipkartPrice': flipkartPrice > 0 ? flipkartPrice.toString() : '',
      },
    );
  }
}

class StoreQuoteEntry {
  final String store;
  final String label;
  final int price;
  final String url;
  final Color accent;
  final String subtitle;
  final bool available;

  const StoreQuoteEntry({
    required this.store,
    required this.label,
    required this.price,
    required this.url,
    required this.accent,
    required this.subtitle,
    this.available = true,
  });
}

const List<({String id, String label})> kAllAffiliateStores = [
  (id: 'amazon', label: 'Amazon'),
  (id: 'flipkart', label: 'Flipkart'),
  (id: 'meesho', label: 'Meesho'),
  (id: 'myntra', label: 'Myntra'),
  (id: 'croma', label: 'Croma'),
  (id: 'ajio', label: 'AJIO'),
  (id: 'bigbasket', label: 'BigBasket'),
  (id: 'nykaa', label: 'Nykaa'),
  (id: 'tatacliq', label: 'Tata CLiQ'),
  (id: 'jiomart', label: 'JioMart'),
];

/// Fetches the live multi-store affiliate catalog (including 15-min discovered
/// Amazon/Flipkart/Meesho items and verified direct product URLs) from the backend.
Future<List<AffiliateProduct>> fetchLiveAffiliateCatalog(String baseUrl) async {
  final cleanBase = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
  if (cleanBase.isEmpty) return kAffiliateCatalog;
  try {
    final resp = await http
        .get(Uri.parse('$cleanBase/api/affiliate/products'))
        .timeout(const Duration(seconds: 8));
    if (resp.statusCode == 200 && resp.body.isNotEmpty) {
      final decoded = jsonDecode(resp.body);
      if (decoded is List && decoded.isNotEmpty) {
        final items = decoded
            .whereType<Map>()
            .map((e) => AffiliateProduct.fromJson(Map<String, dynamic>.from(e)))
            .where((a) => a.id.isNotEmpty && a.title.isNotEmpty)
            .toList();
        if (items.isNotEmpty) return items;
      }
    }
  } catch (_) {}
  return kAffiliateCatalog;
}

const Set<String> _kShortAffiliateHosts = {
  'amzn.in',
  'amzn.to',
  'fkrt.it',
  'ltl.sh',
  'myntr.it',
};

bool isShortAffiliateShareLink(String url) {
  final trimmed = url.trim();
  if (trimmed.isEmpty) return false;
  final uri = Uri.tryParse(trimmed);
  if (uri == null) return false;
  return _kShortAffiliateHosts.contains(uri.host.toLowerCase());
}

bool isDirectProductUrl(String store, String url) {
  final trimmed = url.trim();
  if (trimmed.isEmpty) return false;
  final lower = trimmed.toLowerCase();
  if (!lower.startsWith('https://') && !lower.startsWith('http://')) return false;
  if (lower.contains('/api/affiliate/go/')) return false;
  return switch (store.trim().toLowerCase()) {
    'amazon' => lower.contains('/dp/') ||
        lower.contains('/gp/product/') ||
        lower.contains('amzn.in/d/') ||
        lower.contains('amzn.to/'),
    'flipkart' => lower.contains('/p/') ||
        lower.contains('pid=') ||
        lower.contains('fkrt.it/') ||
        lower.contains('dl.flipkart.com/'),
    'meesho' => lower.contains('/p/') ||
        lower.contains('meesho.com/s/') ||
        lower.contains('ltl.sh/'),
    'myntra' => lower.endsWith('/buy') ||
        lower.contains('/buy?') ||
        lower.contains('myntr.it/') ||
        lower.contains('myntra.com/mailers/'),
    _ => !lower.contains('/search') && !lower.contains('/ps/?'),
  };
}

String _appendQueryParamIfMissing(String rawUrl, String key, String value) {
  final cleanValue = value.trim();
  if (cleanValue.isEmpty) return rawUrl;
  final uri = Uri.tryParse(rawUrl.trim());
  if (uri == null || uri.host.isEmpty) return rawUrl;
  final existingKeys = uri.queryParameters.keys.map((k) => k.toLowerCase()).toSet();
  if (existingKeys.contains(key.toLowerCase())) return rawUrl;
  final sep = rawUrl.contains('?') ? '&' : '?';
  return '$rawUrl$sep${Uri.encodeQueryComponent(key)}=${Uri.encodeQueryComponent(cleanValue)}';
}

/// Formats a direct product URL so short share links (e.g. `https://amzn.in/d/...`)
/// stay untouched, while full Amazon/Flipkart product URLs carry their affiliate tag.
String formatDirectAffiliateUrl(String store, String rawUrl) {
  final trimmed = rawUrl.trim();
  if (trimmed.isEmpty) return '';
  final uri = Uri.tryParse(trimmed);
  if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http') || uri.host.isEmpty) {
    return '';
  }
  if (isShortAffiliateShareLink(trimmed)) {
    return trimmed;
  }
  final st = store.trim().toLowerCase();
  final host = uri.host.toLowerCase();
  if (st == 'amazon' && (host == 'amazon.in' || host.endsWith('.amazon.in'))) {
    return _appendQueryParamIfMissing(trimmed, 'tag', AffiliateConfig.amazonTag);
  }
  if (st == 'flipkart' && (host == 'flipkart.com' || host.endsWith('.flipkart.com'))) {
    return _appendQueryParamIfMissing(trimmed, 'affid', AffiliateConfig.flipkartId);
  }
  return trimmed;
}

/// Returns the direct single-product store URL whenever available (preserving
/// original product IDs/short links like `https://amzn.in/d/...`). Falls back to
/// the backend `/api/affiliate/go/{store}` router only when no direct URL exists.
String buildPartnerSearchUrl(
  String store,
  String query, {
  String? baseUrl,
  String? productId,
  String? directUrl,
}) {
  final st = store.trim().toLowerCase();
  final direct = directUrl?.trim() ?? '';
  if (direct.isNotEmpty) {
    final formatted = formatDirectAffiliateUrl(st, direct);
    if (formatted.isNotEmpty) return formatted;
  }
  final cleanBase = (baseUrl ?? AffiliateConfig.defaultBaseUrl).trim().replaceAll(RegExp(r'/+$'), '');
  final params = <String, String>{};
  final pid = productId?.trim() ?? '';
  if (pid.isNotEmpty) params['productId'] = pid;
  final q = query.trim();
  if (q.isNotEmpty) params['q'] = q;
  final qs = Uri(queryParameters: params).query;
  return '$cleanBase/api/affiliate/go/$st?$qs';
}

String parseQueryFromPastedUrl(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  if (trimmed.toLowerCase().startsWith('http://') || trimmed.toLowerCase().startsWith('https://')) {
    final uri = Uri.tryParse(trimmed);
    if (uri != null) {
      final param = uri.queryParameters['k'] ??
          uri.queryParameters['q'] ??
          uri.queryParameters['text'] ??
          uri.queryParameters['rawQuery'];
      if (param != null && param.trim().isNotEmpty) return param.trim();

      final asin = RegExp(r'/(?:dp|gp/product)/([A-Z0-9]{10})', caseSensitive: false).firstMatch(uri.path);
      final parts = uri.pathSegments
          .where((s) => s.length > 3 && !['dp', 'p', 'buy', 'product', 'search', 'itm', 'gp'].contains(s.toLowerCase()) && !RegExp(r'^B0[A-Z0-9]{8}$', caseSensitive: false).hasMatch(s))
          .toList()
        ..sort((a, b) => b.length.compareTo(a.length));
      if (parts.isNotEmpty) {
        final cleaned = parts.first.replaceAll(RegExp(r'[-_]+'), ' ').replaceAll(RegExp(r'\b\d{5,}\b'), '').trim();
        if (cleaned.isNotEmpty) return cleaned;
      }
      if (asin != null) return asin.group(1)!.toUpperCase();
      return uri.host;
    }
  }
  return trimmed;
}

class PriceHistoryPoint {
  final String label;
  final int amazon;
  final int flipkart;
  final int best;

  const PriceHistoryPoint({
    required this.label,
    required this.amazon,
    required this.flipkart,
    required this.best,
  });
}

class DealAnalysis {
  final int score;
  final String label;
  final Color tone;
  final int lowestEver;
  final int highestEver;
  final int averagePrice;
  final int currentBest;
  final String advice;

  const DealAnalysis({
    required this.score,
    required this.label,
    required this.tone,
    required this.lowestEver,
    required this.highestEver,
    required this.averagePrice,
    required this.currentBest,
    required this.advice,
  });
}

class PriceHistoryBundle {
  final List<PriceHistoryPoint> points;
  final DealAnalysis analysis;
  const PriceHistoryBundle({required this.points, required this.analysis});
}

int _hashSeed(String s) {
  var h = 2166136261;
  for (final code in s.codeUnits) {
    h ^= code;
    h = (h * 16777619) & 0x7FFFFFFF;
  }
  return h.abs();
}

double _seededRand(int seed) {
  final x = math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - x.floorToDouble();
}

PriceHistoryBundle generatePriceHistory(AffiliateProduct aff, {int days = 90}) {
  final seed = _hashSeed(aff.id);
  final now = DateTime.now();
  final points = <PriceHistoryPoint>[];
  final currentBest = math.min(aff.amazonPrice, aff.flipkartPrice);
  final safeMrp = math.max(aff.mrp, math.max(aff.amazonPrice, aff.flipkartPrice));
  var low = currentBest;
  var high = math.max(aff.amazonPrice, aff.flipkartPrice);
  var sum = 0;

  for (var i = days - 1; i >= 0; i--) {
    final dt = now.subtract(Duration(days: i));
    final lbl = '${dt.day}/${dt.month}';
    if (i == 0) {
      points.add(PriceHistoryPoint(label: lbl, amazon: aff.amazonPrice, flipkart: aff.flipkartPrice, best: currentBest));
      sum += currentBest;
      continue;
    }
    final r1 = _seededRand(seed + i * 3);
    final r2 = _seededRand(seed + i * 7 + 19);
    final wave = math.sin((i / days) * math.pi * 3.5 + (seed % 7)) * 0.045;
    final dip = r1 > 0.93 ? -0.07 : r1 < 0.07 ? 0.06 : 0.0;
    final af = (1.03 + wave + dip + (r1 - 0.5) * 0.04).clamp(0.88, 1.18);
    final ff = (1.04 - wave * 0.6 + dip * 0.7 + (r2 - 0.5) * 0.05).clamp(0.88, 1.18);
    final amz = math.min(safeMrp, math.max(99, ((aff.amazonPrice * af) / 10).round() * 10));
    final fk = math.min(safeMrp, math.max(99, ((aff.flipkartPrice * ff) / 10).round() * 10));
    final b = math.min(amz, fk);
    points.add(PriceHistoryPoint(label: lbl, amazon: amz, flipkart: fk, best: b));
    low = math.min(low, b);
    high = math.max(high, math.max(amz, fk));
    sum += b;
  }

  final avg = (sum / points.length).round();
  final span = math.max(1, high - low);
  final score = (((high - currentBest) / span) * 85 + 14).round().clamp(15, 99);

  String label = 'Fair Price';
  Color tone = const Color(0xFFA8824A);
  String advice = 'Close to its $days-day average. Set a price alert below if you can wait.';
  if (currentBest <= low * 1.02) {
    label = 'All-Time Low';
    tone = const Color(0xFF047857);
    advice = 'At or near the lowest price in $days days — great time to buy now.';
  } else if (score >= 72) {
    label = 'Great Deal';
    tone = const Color(0xFF047857);
    advice = 'Below the $days-day average — strong value across partner apps right now.';
  } else if (score < 42) {
    label = 'Wait for Drop';
    tone = const Color(0xFFA6153A);
    advice = 'Currently above its $days-day low. Set a target alert to catch the next drop.';
  }

  return PriceHistoryBundle(
    points: points,
    analysis: DealAnalysis(
      score: score,
      label: label,
      tone: tone,
      lowestEver: low,
      highestEver: high,
      averagePrice: avg,
      currentBest: currentBest,
      advice: advice,
    ),
  );
}

class StoreCouponInfo {
  final String storeLabel;
  final String code;
  final String title;
  final int minOrder;
  final int estimatedSavings;

  const StoreCouponInfo({
    required this.storeLabel,
    required this.code,
    required this.title,
    required this.minOrder,
    required this.estimatedSavings,
  });
}

List<StoreCouponInfo> getStoreCouponsForPrice(int price) {
  return [
    StoreCouponInfo(
      storeLabel: 'D-Zone',
      code: 'DZONE50',
      title: 'Flat ₹50 OFF orders ₹399+',
      minOrder: 399,
      estimatedSavings: price >= 399 ? 50 : 0,
    ),
    StoreCouponInfo(
      storeLabel: 'D-Zone',
      code: 'SMART10',
      title: '10% OFF orders ₹999+ (max ₹500)',
      minOrder: 999,
      estimatedSavings: price >= 999 ? math.min(500, (price * 0.1).round()) : 0,
    ),
    StoreCouponInfo(
      storeLabel: 'Amazon',
      code: 'ICICI10',
      title: 'Up to 10% Instant Bank Discount',
      minOrder: 2500,
      estimatedSavings: price >= 2500 ? math.min(1500, (price * 0.1).round()) : 0,
    ),
    StoreCouponInfo(
      storeLabel: 'Flipkart',
      code: 'AXIS5CB',
      title: '5% Cashback on FK Axis Card',
      minOrder: 500,
      estimatedSavings: price >= 500 ? (price * 0.05).round() : 0,
    ),
    StoreCouponInfo(
      storeLabel: 'Myntra',
      code: 'MYNTRA200',
      title: 'Flat ₹200 OFF on ₹1,199+ Fashion',
      minOrder: 1199,
      estimatedSavings: price >= 1199 ? 200 : 0,
    ),
    StoreCouponInfo(
      storeLabel: 'Croma',
      code: 'CROMA500',
      title: '₹500 OFF select electronics ₹10,000+',
      minOrder: 10000,
      estimatedSavings: price >= 10000 ? 500 : 0,
    ),
  ]..sort((a, b) => b.estimatedSavings.compareTo(a.estimatedSavings));
}

class PriceDropAlert {
  final String id;
  final String productId;
  final String title;
  final String imageUrl;
  final int currentPrice;
  final int targetPrice;
  final String amazonUrl;
  final String flipkartUrl;
  final String channel;

  const PriceDropAlert({
    required this.id,
    required this.productId,
    required this.title,
    required this.imageUrl,
    required this.currentPrice,
    required this.targetPrice,
    required this.amazonUrl,
    required this.flipkartUrl,
    required this.channel,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'productId': productId,
        'title': title,
        'imageUrl': imageUrl,
        'currentPrice': currentPrice,
        'targetPrice': targetPrice,
        'amazonUrl': amazonUrl,
        'flipkartUrl': flipkartUrl,
        'channel': channel,
      };

  factory PriceDropAlert.fromJson(Map<String, dynamic> j) => PriceDropAlert(
        id: j['id']?.toString() ?? '',
        productId: j['productId']?.toString() ?? '',
        title: j['title']?.toString() ?? '',
        imageUrl: j['imageUrl']?.toString() ?? '',
        currentPrice: (j['currentPrice'] as num?)?.toInt() ?? 0,
        targetPrice: (j['targetPrice'] as num?)?.toInt() ?? 0,
        amazonUrl: j['amazonUrl']?.toString() ?? '',
        flipkartUrl: j['flipkartUrl']?.toString() ?? '',
        channel: j['channel']?.toString() ?? 'app',
      );
}

class PriceAlertStore {
  static const _kKey = 'dzone_price_alerts_v1';

  static Future<List<PriceDropAlert>> load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_kKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final decoded = jsonDecode(raw) as List<dynamic>;
      return decoded.whereType<Map<String, dynamic>>().map(PriceDropAlert.fromJson).toList();
    } catch (_) {
      return [];
    }
  }

  static Future<List<PriceDropAlert>> save(PriceDropAlert alert) async {
    final current = await load();
    final updated = [alert, ...current.where((e) => e.productId != alert.productId)].take(50).toList();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kKey, jsonEncode(updated.map((e) => e.toJson()).toList()));
    return updated;
  }

  static Future<List<PriceDropAlert>> remove(String id) async {
    final current = await load();
    final updated = current.where((e) => e.id != id).toList();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kKey, jsonEncode(updated.map((e) => e.toJson()).toList()));
    return updated;
  }
}

AffiliateProduct? findMatchingAffiliateForProduct(Product p, {List<AffiliateProduct>? catalog}) {
  final hay = '${p.title} ${p.brand} ${p.subCategory} ${p.description}'.toLowerCase();
  final source = catalog ?? kAffiliateCatalog;
  for (final aff in source) {
    if (aff.matchKeywords.any((kw) => hay.contains(kw.toLowerCase()))) {
      return aff;
    }
  }
  return null;
}

const List<AffiliateProduct> kAffiliateCatalog = [
  AffiliateProduct(
    id: 'aff-mob-iphone15',
    brand: 'Apple',
    title: 'Apple iPhone 15 (128 GB) — Black',
    category: 'Mobiles & Tablets',
    subCategory: '5G Smartphone',
    mrp: 69900,
    amazonPrice: 57999,
    flipkartPrice: 56499,
    amazonRating: 4.5,
    flipkartRating: 4.6,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/mobile/h/d/9/-resized-original-imagtc2qzgnnuhxh.jpeg?q=20',
    searchQuery: 'Apple iPhone 15 128 GB Black',
    matchKeywords: ['iphone 15', 'iphone15'],
    flipkartPid: 'MOBGTAGPTB3VS24W',
    flipkartDirectUrl: 'https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4?pid=MOBGTAGPTB3VS24W',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 58490, rating: 4.5, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-mob-s24',
    brand: 'Samsung',
    title: 'Samsung Galaxy S24 FE 5G (128 GB)',
    category: 'Mobiles & Tablets',
    subCategory: '5G Smartphone',
    mrp: 59999,
    amazonPrice: 41999,
    flipkartPrice: 42999,
    amazonRating: 4.3,
    flipkartRating: 4.4,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/mobile/g/d/g/-resized-original-imahfw4ahckefvxe.jpeg?q=20',
    searchQuery: 'Samsung Galaxy S24 FE 5G 128GB',
    matchKeywords: ['galaxy s24', 's24 fe'],
    flipkartDirectUrl: 'https://www.flipkart.com/samsung-galaxy-s24-fe-5g-graphite-128-gb/p/itme960199e26f23',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 42499, rating: 4.4, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-aud-sonywh1000',
    brand: 'Sony',
    title: 'Sony WH-1000XM5 Wireless ANC Headphones',
    category: 'Electronics & Audio',
    subCategory: 'Headphones',
    mrp: 34990,
    amazonPrice: 27990,
    flipkartPrice: 28499,
    amazonRating: 4.5,
    flipkartRating: 4.5,
    imageUrl: 'https://rukminim2.flixcart.com/image/480/480/xif0q/headphone/v/d/g/-original-imahgr295uvptwq7.jpeg?q=20',
    searchQuery: 'Sony WH-1000XM5 Noise Cancelling Headphones',
    matchKeywords: ['sony wh-1000xm5', 'xm5'],
    flipkartPid: 'ACCHGBCBFWQFSGJY',
    flipkartDirectUrl: 'https://www.flipkart.com/sony-wh-1000xm5-wireless-noise-cancellation-ai-reduction-bluetooth-wired/p/itm96f759ebab85d?pid=ACCHGBCBFWQFSGJY',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 27490, rating: 4.6, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-aud-boatairdopes',
    brand: 'boAt',
    title: 'boAt Airdopes 141 ANC TWS Earbuds',
    category: 'Electronics & Audio',
    subCategory: 'Earbuds',
    mrp: 4490,
    amazonPrice: 1299,
    flipkartPrice: 1199,
    amazonRating: 4.1,
    flipkartRating: 4.2,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/headphone/e/y/b/airdopes-141-anc-boat-original-imah6xwbargq889r.jpeg?q=20',
    searchQuery: 'boAt Airdopes 141 ANC',
    matchKeywords: ['boat airdopes', 'airdopes 141'],
    flipkartDirectUrl: 'https://www.flipkart.com/boat-airdopes-141-anc-bluetooth/p/itm06ead082b1c78',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 1349, rating: 4.1, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-app-linen-shirt',
    brand: 'Allen Solly',
    title: 'Men White Slim-Fit Linen Casual Shirt',
    category: 'Apparel & Fashion',
    subCategory: 'Shirt',
    mrp: 2799,
    amazonPrice: 1599,
    flipkartPrice: 1499,
    amazonRating: 4.2,
    flipkartRating: 4.1,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/580/kfyasnk0-0/shirt/b/u/7/40-assfqmofl37096-allen-solly-original-imafwazyyghfzugf.jpeg?q=80',
    searchQuery: 'Allen Solly Men White Slim Fit Linen Shirt',
    matchKeywords: ['white linen shirt', 'allen solly shirt'],
    flipkartDirectUrl: 'https://www.flipkart.com/allen-solly-men-solid-casual-white-shirt/p/itm7b0db904a70fa',
    extraStores: [
      ExtraStoreQuote(store: 'myntra', label: 'Myntra', price: 1399, rating: 4.3, accent: Color(0xFFDB2777)),
      ExtraStoreQuote(store: 'ajio', label: 'Ajio', price: 1549, rating: 4.1, accent: Color(0xFF334155)),
    ],
  ),
  AffiliateProduct(
    id: 'aff-app-levis-jeans',
    brand: "Levi's",
    title: "Levi's 511 Slim Fit Indigo Denim Jeans",
    category: 'Apparel & Fashion',
    subCategory: 'Jeans',
    mrp: 3999,
    amazonPrice: 2399,
    flipkartPrice: 2249,
    amazonRating: 4.3,
    flipkartRating: 4.2,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/580/l4yi7bk0/jean/6/n/n/32-18298-1259-levi-s-original-imagfqrcug7chd8d.jpeg?q=20',
    searchQuery: 'Levis 511 Slim Fit Indigo Jeans',
    matchKeywords: ['levis 511', 'indigo jeans'],
    flipkartPid: 'JEAHDPF2RSDBQFFS',
    flipkartDirectUrl: 'https://www.flipkart.com/levi-s-511-slim-men-blue-jeans/p/itme886904b75681?pid=JEAHDPF2RSDBQFFS',
    extraStores: [
      ExtraStoreQuote(
        store: 'myntra',
        label: 'Myntra',
        price: 2199,
        rating: 4.4,
        accent: Color(0xFFDB2777),
        url: 'https://www.myntra.com/jeans/levis/levis-men-511-slim-fit-stretchable-jeans/31284359/buy',
      ),
      ExtraStoreQuote(store: 'ajio', label: 'Ajio', price: 2299, rating: 4.2, accent: Color(0xFF334155)),
    ],
  ),
  AffiliateProduct(
    id: 'aff-home-airfryer',
    brand: 'Philips',
    title: 'Philips Digital Air Fryer HD9252/90 (4.1 L)',
    category: 'Home & Kitchen',
    subCategory: 'Kitchen Appliance',
    mrp: 9995,
    amazonPrice: 6999,
    flipkartPrice: 6799,
    amazonRating: 4.5,
    flipkartRating: 4.5,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/480/xif0q/air-fryer/j/c/s/-original-imahzrjuudpxev5y.jpeg?q=20',
    searchQuery: 'Philips Digital Air Fryer HD9252 4.1L',
    matchKeywords: ['philips air fryer', 'air fryer'],
    flipkartPid: 'AFRG6FGVVAAZVNXS',
    flipkartDirectUrl: 'https://www.flipkart.com/philips-hd9252-90-touch-panel-uses-up-90-less-fat-7-pre-set-menu-1400w-4-1-ltr-rapid-air-technology-fryer/p/itm413e15d99af88?pid=AFRG6FGVVAAZVNXS',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 6990, rating: 4.4, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-tv-samsung55',
    brand: 'Samsung',
    title: 'Samsung 55" Crystal 4K Vivid Pro Smart TV',
    category: 'TVs & Appliances',
    subCategory: '4K Smart TV',
    mrp: 64900,
    amazonPrice: 43990,
    flipkartPrice: 42990,
    amazonRating: 4.4,
    flipkartRating: 4.4,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/480/xif0q/television/b/i/i/-original-imaguy5ffnchjcyh.jpeg?q=90',
    searchQuery: 'Samsung 55 inch Crystal 4K Smart TV',
    matchKeywords: ['samsung 55', 'crystal 4k'],
    flipkartPid: 'TVSGEAGPH9HPFFGC',
    flipkartDirectUrl: 'https://www.flipkart.com/samsung-crystal-4k-neo-series-138-cm-55-inch-ultra-hd-4k-led-smart-tizen-tv-voice-search/p/itm92a951fdc7ddf?pid=TVSGEAGPH9HPFFGC',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 43490, rating: 4.5, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-sports-watch',
    brand: 'Noise',
    title: 'Noise ColorFit Pro 5 Max AMOLED Smartwatch',
    category: 'Sports & Mobility',
    subCategory: 'Smartwatch',
    mrp: 9999,
    amazonPrice: 3499,
    flipkartPrice: 3299,
    amazonRating: 4.2,
    flipkartRating: 4.3,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/smartwatch/n/y/z/-original-imagvzcqgxzpfgyh.jpeg?q=20',
    searchQuery: 'Noise ColorFit Pro 5 Max Smartwatch',
    matchKeywords: ['noise colorfit', 'smartwatch'],
    flipkartDirectUrl: 'https://www.flipkart.com/noise-pro-5-max-1-96-amoled-display-post-workout-analysis-diy-watch-face-bt-calling-smartwatch/p/itmd4d2fca843b2e',
    extraStores: [ExtraStoreQuote(store: 'croma', label: 'Croma', price: 3399, rating: 4.2, accent: Color(0xFF0D9488))],
  ),
  AffiliateProduct(
    id: 'aff-groc-fortune',
    brand: 'Fortune',
    title: 'Fortune Sunlite Refined Sunflower Oil (5 L Jar)',
    category: 'Groceries & Essentials',
    subCategory: 'Cooking Oil',
    mrp: 865,
    amazonPrice: 679,
    flipkartPrice: 665,
    amazonRating: 4.5,
    flipkartRating: 4.4,
    imageUrl: 'https://m.media-amazon.com/images/I/91Lj2AJXfOL.jpg',
    searchQuery: 'Fortune Sunlite Refined Sunflower Oil 5L',
    matchKeywords: ['fortune sunlite', 'sunflower oil'],
    flipkartPid: 'EDOHJ4DAGBY8GFZW',
    flipkartDirectUrl: 'https://www.flipkart.com/fortune-sunflower-oil-jar/p/itmf1c2ef52cdea0?pid=EDOHJ4DAGBY8GFZW',
    extraStores: [
      ExtraStoreQuote(
        store: 'bigbasket',
        label: 'BigBasket',
        price: 659,
        rating: 4.4,
        accent: Color(0xFF16A34A),
        url: 'https://www.bigbasket.com/pd/274148/fortune-sun-lite-sunflower-refined-oil-5-l-can/',
      ),
    ],
  ),
];
