import 'package:flutter/material.dart';
import '../models/dzone_models.dart';

enum GarmentSlot { top, bottom, full }

class ColorInfo {
  final String name;
  final Color color;
  final String family;
  final double hue;
  final double sat;
  final double light;

  const ColorInfo({
    required this.name,
    required this.color,
    required this.family,
    required this.hue,
    required this.sat,
    required this.light,
  });
}

class OutfitEvaluation {
  final double scoreOutOf10;
  final double stars;
  final String verdict;
  final bool isGood;
  final Color toneColor;
  final double colorScore;
  final double formalityScore;
  final double fabricScore;
  final double proportionScore;
  final ColorInfo topColor;
  final ColorInfo bottomColor;
  final String headline;
  final List<String> advice;
  final String stylingTip;
  final String occasionTag;

  const OutfitEvaluation({
    required this.scoreOutOf10,
    required this.stars,
    required this.verdict,
    required this.isGood,
    required this.toneColor,
    required this.colorScore,
    required this.formalityScore,
    required this.fabricScore,
    required this.proportionScore,
    required this.topColor,
    required this.bottomColor,
    required this.headline,
    required this.advice,
    required this.stylingTip,
    required this.occasionTag,
  });
}

const List<MapEntry<List<String>, ColorInfo>> _kColorDictionary = [
  MapEntry(['ivory', 'cream', 'off white', 'off-white', 'ecru'], ColorInfo(name: 'Ivory', color: Color(0xFFF3EDE0), family: 'neutral_light', hue: 40, sat: 42, light: 92)),
  MapEntry(['white', 'pearl', 'snow'], ColorInfo(name: 'White', color: Color(0xFFF8F8F6), family: 'neutral_light', hue: 60, sat: 8, light: 97)),
  MapEntry(['black', 'jet', 'obsidian', 'noir'], ColorInfo(name: 'Black', color: Color(0xFF1B1918), family: 'neutral_dark', hue: 20, sat: 6, light: 10)),
  MapEntry(['charcoal', 'graphite', 'slate', 'dark grey'], ColorInfo(name: 'Charcoal', color: Color(0xFF3D3E40), family: 'neutral_dark', hue: 220, sat: 3, light: 25)),
  MapEntry(['grey', 'gray', 'ash', 'silver'], ColorInfo(name: 'Grey', color: Color(0xFF9A9B9E), family: 'neutral_mid', hue: 225, sat: 2, light: 61)),
  MapEntry(['beige', 'khaki', 'sand', 'taupe', 'stone', 'camel', 'tan'], ColorInfo(name: 'Beige', color: Color(0xFFCBB89D), family: 'earth', hue: 35, sat: 31, light: 71)),
  MapEntry(['brown', 'chocolate', 'coffee', 'espresso', 'rust', 'mocha'], ColorInfo(name: 'Brown', color: Color(0xFF6E4735), family: 'earth', hue: 19, sat: 35, light: 32)),
  MapEntry(['olive', 'army', 'moss', 'sage'], ColorInfo(name: 'Olive', color: Color(0xFF5D6644), family: 'earth', hue: 76, sat: 20, light: 33)),
  MapEntry(['navy', 'midnight'], ColorInfo(name: 'Navy', color: Color(0xFF1E2A4A), family: 'neutral_dark', hue: 224, sat: 42, light: 20)),
  MapEntry(['indigo', 'denim', 'raw blue'], ColorInfo(name: 'Indigo', color: Color(0xFF2F4670), family: 'denim', hue: 219, sat: 41, light: 31)),
  MapEntry(['sky blue', 'light blue', 'ice blue', 'chambray'], ColorInfo(name: 'Sky Blue', color: Color(0xFF90B9DB), family: 'pastel', hue: 207, sat: 51, light: 71)),
  MapEntry(['teal', 'turquoise', 'aqua', 'cyan'], ColorInfo(name: 'Teal', color: Color(0xFF1D6F72), family: 'cool', hue: 182, sat: 59, light: 28)),
  MapEntry(['blue', 'cobalt', 'royal blue'], ColorInfo(name: 'Blue', color: Color(0xFF2A5CAA), family: 'cool', hue: 217, sat: 60, light: 42)),
  MapEntry(['burgundy', 'maroon', 'wine', 'crimson', 'oxblood'], ColorInfo(name: 'Maroon', color: Color(0xFF7A1C2C), family: 'jewel', hue: 350, sat: 63, light: 30)),
  MapEntry(['red', 'scarlet', 'ruby', 'brick'], ColorInfo(name: 'Red', color: Color(0xFFB8292F), family: 'warm', hue: 357, sat: 64, light: 44)),
  MapEntry(['coral', 'peach', 'terracotta'], ColorInfo(name: 'Terracotta', color: Color(0xFFC96A4A), family: 'warm', hue: 15, sat: 54, light: 54)),
  MapEntry(['orange', 'amber', 'saffron'], ColorInfo(name: 'Orange', color: Color(0xFFD96B27), family: 'warm', hue: 23, sat: 70, light: 50)),
  MapEntry(['mustard', 'ochre', 'gold'], ColorInfo(name: 'Mustard', color: Color(0xFFC7922B), family: 'earth', hue: 40, sat: 64, light: 47)),
  MapEntry(['yellow', 'lemon'], ColorInfo(name: 'Yellow', color: Color(0xFFE6C235), family: 'warm', hue: 48, sat: 78, light: 55)),
  MapEntry(['emerald', 'forest', 'dark green'], ColorInfo(name: 'Forest Green', color: Color(0xFF1F5C45), family: 'jewel', hue: 157, sat: 50, light: 24)),
  MapEntry(['mint', 'pistachio'], ColorInfo(name: 'Mint', color: Color(0xFF9FD1B5), family: 'pastel', hue: 146, sat: 36, light: 72)),
  MapEntry(['green', 'lime'], ColorInfo(name: 'Green', color: Color(0xFF2F7D4A), family: 'cool', hue: 141, sat: 45, light: 34)),
  MapEntry(['lavender', 'lilac'], ColorInfo(name: 'Lavender', color: Color(0xFFB6A1CC), family: 'pastel', hue: 269, sat: 30, light: 72)),
  MapEntry(['purple', 'violet', 'plum'], ColorInfo(name: 'Purple', color: Color(0xFF633B7E), family: 'jewel', hue: 276, sat: 36, light: 36)),
  MapEntry(['blush', 'rose', 'baby pink'], ColorInfo(name: 'Blush Pink', color: Color(0xFFE3B4B8), family: 'pastel', hue: 355, sat: 46, light: 80)),
  MapEntry(['pink', 'magenta'], ColorInfo(name: 'Pink', color: Color(0xFFD1477B), family: 'warm', hue: 337, sat: 61, light: 55)),
];

const _kTopKeywords = ['shirt', 't-shirt', 'tshirt', 'tee', 'polo', 'kurta', 'kurti', 'blouse', 'top', 'hoodie', 'sweater', 'jacket', 'blazer', 'coat', 'sherwani', 'oxford'];
const _kBottomKeywords = ['pant', 'trouser', 'jean', 'denim', 'chino', 'cargo', 'jogger', 'pyjama', 'palazzo', 'skirt', 'short', 'legging', 'dhoti', 'salwar', 'slack', 'bottom'];
const _kFullKeywords = ['saree', 'sari', 'lehenga', 'gown', 'jumpsuit', 'co-ord', 'anarkali'];

bool _matchesWord(String haystack, List<String> keywords) {
  for (final kw in keywords) {
    final escaped = RegExp.escape(kw);
    if (RegExp('\\b$escaped\\b', caseSensitive: false).hasMatch(haystack)) {
      return true;
    }
  }
  return false;
}

GarmentSlot classifyGarmentSlot(Product p) {
  final hay = '${p.title} ${p.subCategory} ${p.description}'.toLowerCase();
  if (_matchesWord(hay, _kBottomKeywords)) return GarmentSlot.bottom;
  if (_matchesWord(hay, _kFullKeywords)) return GarmentSlot.full;
  return GarmentSlot.top;
}

bool isApparelProduct(Product p) {
  final cat = p.category.toLowerCase();
  if (cat.contains('apparel') || cat.contains('fashion') || cat.contains('ethnic') || cat.contains('western') || cat.contains('streetwear')) {
    return true;
  }
  final hay = '${p.title} ${p.subCategory}'.toLowerCase();
  return _matchesWord(hay, [..._kTopKeywords, ..._kBottomKeywords, ..._kFullKeywords]);
}

ColorInfo detectColorFromProduct(Product p, {GarmentSlot slot = GarmentSlot.top}) {
  final haystacks = [p.color.toLowerCase(), '${p.title} ${p.subCategory}'.toLowerCase(), p.description.toLowerCase()];
  for (final h in haystacks) {
    if (h.isEmpty) continue;
    for (final entry in _kColorDictionary) {
      if (entry.key.any((kw) => h.contains(kw))) {
        return entry.value;
      }
    }
  }
  return slot == GarmentSlot.bottom
      ? const ColorInfo(name: 'Indigo', color: Color(0xFF2F4670), family: 'denim', hue: 219, sat: 41, light: 31)
      : const ColorInfo(name: 'Ivory', color: Color(0xFFF3EDE0), family: 'neutral_light', hue: 40, sat: 42, light: 92);
}

int _formalityLevel(Product p) {
  final hay = '${p.title} ${p.subCategory} ${p.fabric} ${p.description}'.toLowerCase();
  if (RegExp(r'(blazer|suit|formal|oxford|trouser|sherwani|silk|brocade|dress shirt)').hasMatch(hay)) return 4;
  if (RegExp(r'(polo|chino|linen|button|collared|kurta|palazzo|smart)').hasMatch(hay)) return 3;
  if (RegExp(r'(jogger|track|gym|sport|hoodie|cargo|athletic)').hasMatch(hay)) return 1;
  return 2;
}

bool _isNeutral(ColorInfo c) =>
    c.family == 'neutral_light' || c.family == 'neutral_dark' || c.family == 'neutral_mid';

double _hueDistance(double a, double b) {
  final diff = (a - b).abs() % 360;
  return diff > 180 ? 360 - diff : diff;
}

double _r1(double v) => (v * 10).round() / 10;

OutfitEvaluation evaluateOutfitCombination(Product top, Product bottom) {
  final tc = detectColorFromProduct(top, slot: GarmentSlot.top);
  final bc = detectColorFromProduct(bottom, slot: GarmentSlot.bottom);
  final dist = _hueDistance(tc.hue, bc.hue);

  double cScore = 2.6;
  String cNote = 'Playful contrast between ${tc.name} and ${bc.name}; ground with neutral footwear.';
  if (tc.name == 'White' || tc.name == 'Ivory') {
    cScore = (bc.family == 'denim' || bc.name == 'Navy' || bc.name == 'Black' || bc.name == 'Olive' || bc.name == 'Beige' || bc.name == 'Charcoal') ? 3.9 : 3.6;
    cNote = '${tc.name} top over ${bc.name} bottom is a timeless, effortless palette.';
  } else if (bc.name == 'White' || bc.name == 'Ivory' || bc.name == 'Beige') {
    cScore = (tc.family == 'neutral_dark' || tc.family == 'jewel' || tc.family == 'denim' || tc.name == 'Olive') ? 3.9 : 3.5;
    cNote = 'Light ${bc.name} bottoms make the ${tc.name} top look tailored and sharp.';
  } else if (tc.family == 'neutral_dark' && bc.family == 'neutral_dark') {
    if (tc.name == bc.name) {
      cScore = 3.7;
      cNote = 'Sleek monochrome ${tc.name}-on-${bc.name} silhouette.';
    } else if ((tc.name == 'Black' && bc.name == 'Navy') || (tc.name == 'Navy' && bc.name == 'Black')) {
      cScore = 2.3;
      cNote = 'Black and Navy sit very close — add a lighter layer or swap to Beige/Charcoal.';
    } else {
      cScore = 3.5;
      cNote = 'Sharp dark tonal pairing between ${tc.name} and ${bc.name}.';
    }
  } else if (_isNeutral(tc) || _isNeutral(bc)) {
    cScore = 3.6;
    cNote = 'Grounded neutral keeps the ${_isNeutral(tc) ? bc.name : tc.name} piece looking cohesive.';
  } else if ((tc.family == 'earth' && bc.family == 'denim') || (bc.family == 'earth' && tc.family == 'denim')) {
    cScore = 3.8;
    cNote = '${tc.name} and ${bc.name} form a rugged, well-balanced everyday duo.';
  } else if (tc.family == 'earth' && bc.family == 'earth') {
    cScore = 3.6;
    cNote = 'Warm organic earth tones (${tc.name} + ${bc.name}) blend harmoniously.';
  } else if (dist <= 28) {
    cScore = (tc.light - bc.light).abs() >= 18 ? 3.7 : 2.5;
    cNote = 'Tonal look between ${tc.name} and ${bc.name}.';
  } else if (dist <= 65) {
    cScore = 3.2;
    cNote = 'Adjacent hues (${tc.name} & ${bc.name}) transition smoothly.';
  } else if (tc.sat >= 55 && bc.sat >= 55) {
    cScore = 1.6;
    cNote = 'Competing bold tones (${tc.name} + ${bc.name}) — swap one to a neutral.';
  }

  final tf = _formalityLevel(top);
  final bf = _formalityLevel(bottom);
  final gap = (tf - bf).abs();
  final double fScore = gap == 0 ? 2.4 : gap == 1 ? 1.9 : gap == 2 ? 1.25 : 0.7;
  final String fNote = gap == 0
      ? 'Cohesive style level from top to bottom.'
      : gap == 1
          ? 'Smart hi-low blend between top and bottom formality.'
          : 'Occasion mismatch between top and bottom.';

  final tFab = top.fabric.toLowerCase();
  final bFab = bottom.fabric.toLowerCase();
  double fabScore = 1.6;
  String fabNote = 'Complementary fabric weight between top and bottom.';
  if (tFab.contains('linen') && (bFab.contains('cotton') || bFab.contains('denim') || bFab.contains('linen'))) {
    fabScore = 2.0;
    fabNote = 'Breathable natural texture pairing — crisp and refined.';
  } else if (tFab.contains('cotton') && (bFab.contains('denim') || bFab.contains('cotton'))) {
    fabScore = 1.85;
    fabNote = 'Reliable structured weave pairing works all day.';
  }

  double pScore = 1.2;
  String pNote = 'Clean visual break at the waist.';
  if (bc.light < tc.light - 12) {
    pScore = 1.5;
    pNote = 'Darker bottom elongates your silhouette and grounds the top.';
  } else if ((bc.light - tc.light).abs() <= 10) {
    pScore = 1.3;
    pNote = 'Monotone balance creates a continuous sleek frame.';
  }

  final rc = _r1(cScore);
  final rf = _r1(fScore);
  final rfab = _r1(fabScore);
  final rp = _r1(pScore);
  final total = _r1((rc + rf + rfab + rp).clamp(2.5, 9.9));
  final stars = (total.round() / 2).clamp(1.0, 5.0);

  String verdict = 'Balanced Look';
  Color toneColor = const Color(0xFFA8824A);
  String headline = 'Good foundation — one small tweak elevates it further.';
  if (total >= 8.6) {
    verdict = 'Signature Pairing';
    toneColor = const Color(0xFF047857);
    headline = 'Standout combination — balanced color, texture & proportion.';
  } else if (total >= 7.5) {
    verdict = 'Great Match';
    toneColor = const Color(0xFF047857);
    headline = 'Strong pairing — ready to wear out right away.';
  } else if (total < 5.0) {
    verdict = 'Bold Clash';
    toneColor = const Color(0xFFA6153A);
    headline = 'Competing tones — try a neutral swap below.';
  } else if (total < 6.4) {
    verdict = 'Needs Tweaking';
    toneColor = const Color(0xFFD97706);
    headline = 'Slightly uneven pairing — consider swapping one piece.';
  }

  final occasionTag = gap >= 2
      ? 'Experimental Mix'
      : tf >= 4
          ? 'Formal / Evening'
          : tf == 3
              ? 'Smart Casual / Office'
              : tf == 1
                  ? 'Street / Weekend'
                  : 'Daily Casual';

  final stylingTip = (bc.name == 'Beige' || bc.name == 'Olive')
      ? 'Finish with tan suede loafers or crisp white sneakers.'
      : (tf == 4 && bf == 4)
          ? 'Tuck neatly and match belt & shoe leather tones.'
          : 'Pair with minimalist neutral sneakers or leather loafers.';

  return OutfitEvaluation(
    scoreOutOf10: total,
    stars: stars,
    verdict: verdict,
    isGood: total >= 7.0,
    toneColor: toneColor,
    colorScore: rc,
    formalityScore: rf,
    fabricScore: rfab,
    proportionScore: rp,
    topColor: tc,
    bottomColor: bc,
    headline: headline,
    advice: [cNote, fNote, fabNote, pNote],
    stylingTip: stylingTip,
    occasionTag: occasionTag,
  );
}

List<MapEntry<Product, OutfitEvaluation>> suggestBetterMatches({
  required Product? top,
  required Product? bottom,
  required List<Product> candidates,
  required bool swapBottom,
  int limit = 3,
}) {
  final results = <MapEntry<Product, OutfitEvaluation>>[];
  if (swapBottom && top == null) return results;
  if (!swapBottom && bottom == null) return results;

  for (final c in candidates) {
    if (swapBottom && (c.productId == bottom?.productId || c.productId == top?.productId)) continue;
    if (!swapBottom && (c.productId == top?.productId || c.productId == bottom?.productId)) continue;
    final ev = swapBottom ? evaluateOutfitCombination(top!, c) : evaluateOutfitCombination(c, bottom!);
    results.add(MapEntry(c, ev));
  }
  results.sort((a, b) => b.value.scoreOutOf10.compareTo(a.value.scoreOutOf10));
  return results.take(limit).toList();
}
