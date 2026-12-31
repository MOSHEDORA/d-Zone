import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/dzone_models.dart';

class AffiliateConfig {
  static const String amazonTag = String.fromEnvironment('AMAZON_AFFILIATE_TAG', defaultValue: 'doraapps777-21');
  static const String flipkartId = String.fromEnvironment('FLIPKART_AFFILIATE_ID', defaultValue: 'dzone');
  static const String defaultBaseUrl = 'https://dzone-marketplace.onrender.com';
}

class ExtraStoreQuote {
  final String store; // myntra | croma | ajio | bigbasket
  final String label;
  final int price;
  final double rating;
  final Color accent;

  const ExtraStoreQuote({
    required this.store,
    required this.label,
    required this.price,
    required this.rating,
    required this.accent,
  });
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
  });

  String get amazonUrl => buildPartnerSearchUrl('amazon', searchQuery, productId: id);
  String get flipkartUrl => buildPartnerSearchUrl('flipkart', searchQuery, productId: id);

  List<StoreQuoteEntry> buildAllQuotes({Product? internalMatch}) {
    final list = <StoreQuoteEntry>[];
    if (internalMatch != null && internalMatch.price > 0) {
      list.add(StoreQuoteEntry(
        store: 'dzone',
        label: 'D-Zone',
        price: internalMatch.price.round(),
        url: '',
        accent: const Color(0xFFA6153A),
        subtitle: internalMatch.stock > 0 ? 'In Stock Locally' : 'Out of Stock',
      ));
    }
    list.add(StoreQuoteEntry(
      store: 'amazon',
      label: 'Amazon',
      price: amazonPrice,
      url: amazonUrl,
      accent: const Color(0xFFD97706),
      subtitle: '★ ${amazonRating.toStringAsFixed(1)}',
    ));
    list.add(StoreQuoteEntry(
      store: 'flipkart',
      label: 'Flipkart',
      price: flipkartPrice,
      url: flipkartUrl,
      accent: const Color(0xFF2563EB),
      subtitle: '★ ${flipkartRating.toStringAsFixed(1)}',
    ));
    for (final ex in extraStores) {
      list.add(StoreQuoteEntry(
        store: ex.store,
        label: ex.label,
        price: ex.price,
        url: buildPartnerSearchUrl(ex.store, searchQuery, productId: id),
        accent: ex.accent,
        subtitle: '★ ${ex.rating.toStringAsFixed(1)}',
      ));
    }
    list.sort((a, b) => a.price.compareTo(b.price));
    return list;
  }

  int get lowestPartnerPrice {
    var minP = math.min(amazonPrice, flipkartPrice);
    for (final ex in extraStores) {
      minP = math.min(minP, ex.price);
    }
    return minP;
  }

  String get lowestPartnerName {
    final q = buildAllQuotes();
    return q.isNotEmpty ? q.first.label : 'Amazon';
  }
}

class StoreQuoteEntry {
  final String store;
  final String label;
  final int price;
  final String url;
  final Color accent;
  final String subtitle;

  const StoreQuoteEntry({
    required this.store,
    required this.label,
    required this.price,
    required this.url,
    required this.accent,
    required this.subtitle,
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

/// Routes every outbound partner store open through the backend Affiliate
/// Program Router (`/api/affiliate/go/{store}`) so no raw untagged links are
/// emitted by the mobile client.
String buildPartnerSearchUrl(String store, String query, {String? baseUrl, String? productId}) {
  final cleanBase = (baseUrl ?? AffiliateConfig.defaultBaseUrl).trim().replaceAll(RegExp(r'/+$'), '');
  final st = store.trim().toLowerCase();
  final q = Uri.encodeQueryComponent(query.trim());
  final pid = productId?.trim() ?? '';
  if (pid.isNotEmpty) {
    return '$cleanBase/api/affiliate/go/$st?productId=${Uri.encodeQueryComponent(pid)}&q=$q';
  }
  return '$cleanBase/api/affiliate/go/$st?q=$q';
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

AffiliateProduct? findMatchingAffiliateForProduct(Product p) {
  final hay = '${p.title} ${p.brand} ${p.subCategory} ${p.description}'.toLowerCase();
  for (final aff in kAffiliateCatalog) {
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
    imageUrl: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Apple iPhone 15 128 GB Black',
    matchKeywords: ['iphone 15', 'iphone15'],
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
    imageUrl: 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Samsung Galaxy S24 FE 5G 128GB',
    matchKeywords: ['galaxy s24', 's24 fe'],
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
    imageUrl: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Sony WH-1000XM5 Noise Cancelling Headphones',
    matchKeywords: ['sony wh-1000xm5', 'xm5'],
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
    imageUrl: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'boAt Airdopes 141 ANC',
    matchKeywords: ['boat airdopes', 'airdopes 141'],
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
    imageUrl: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Allen Solly Men White Slim Fit Linen Shirt',
    matchKeywords: ['white linen shirt', 'allen solly shirt'],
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
    imageUrl: 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Levis 511 Slim Fit Indigo Jeans',
    matchKeywords: ['levis 511', 'indigo jeans'],
    extraStores: [
      ExtraStoreQuote(store: 'myntra', label: 'Myntra', price: 2199, rating: 4.4, accent: Color(0xFFDB2777)),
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
    imageUrl: 'https://images.unsplash.com/photo-1585515320310-259814833e62?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Philips Digital Air Fryer HD9252 4.1L',
    matchKeywords: ['philips air fryer', 'air fryer'],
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
    imageUrl: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Samsung 55 inch Crystal 4K Smart TV',
    matchKeywords: ['samsung 55', 'crystal 4k'],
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
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=640&q=80',
    searchQuery: 'Noise ColorFit Pro 5 Max Smartwatch',
    matchKeywords: ['noise colorfit', 'smartwatch'],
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
    extraStores: [ExtraStoreQuote(store: 'bigbasket', label: 'BigBasket', price: 659, rating: 4.4, accent: Color(0xFF16A34A))],
  ),
];
