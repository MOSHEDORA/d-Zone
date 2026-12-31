import 'package:flutter/material.dart';

enum StorefrontSection { marketplace, groceries, pharmacy, food }

class SectionPalette {
  final Color topBarBg;
  final Color activeTabBg;
  final Color activeTabText;
  final List<Color> canvasColors;
  final Color accent;
  final Color accentDark;
  final Color accentSoft;
  final Color accentBorder;
  final Color cardFooterBg;
  final String label;
  final String shortLabel;

  const SectionPalette({
    required this.topBarBg,
    required this.activeTabBg,
    required this.activeTabText,
    required this.canvasColors,
    required this.accent,
    required this.accentDark,
    required this.accentSoft,
    required this.accentBorder,
    required this.cardFooterBg,
    required this.label,
    required this.shortLabel,
  });
}

class DZoneTheme {
  static const Color cream = Color(0xFFF8F5EF);
  static const Color paper = Color(0xFFF8F5EF);
  static const Color sand = Color(0xFFEFEAE0);
  static const Color ink = Color(0xFF161311);
  static const Color muted = Color(0xFF665E55);
  static const Color border = Color(0xFFE0D8CC);
  static const Color crimson = Color(0xFF9E1B32);
  static const Color gold = Color(0xFFD4AF6A);
  static const Color brass = Color(0xFFA8824A);
  static const Color emerald = Color(0xFF047857);
  static const Color sapphire = Color(0xFF1D4ED8);
  static const Color orange = Color(0xFFC2410C);
  static const Color topBarDark = Color(0xFF161311);

  static const SectionPalette marketplacePalette = SectionPalette(
    topBarBg: Color(0xFF241016),
    activeTabBg: Color(0xFFF6D8E0),
    activeTabText: Color(0xFF9E1B32),
    canvasColors: [Color(0xFFF6D8E0), Color(0xFFF9E7EC), Color(0xFFFBF1E8), cream],
    accent: Color(0xFF9E1B32),
    accentDark: Color(0xFF7A1226),
    accentSoft: Color(0xFFFFF1F2),
    accentBorder: Color(0xFFF2C6CF),
    cardFooterBg: Color(0xFFFFF6E5),
    label: 'Marketplace',
    shortLabel: 'Shop',
  );

  static const SectionPalette groceriesPalette = SectionPalette(
    topBarBg: Color(0xFF052B20),
    activeTabBg: Color(0xFFD1FAE5),
    activeTabText: Color(0xFF047857),
    canvasColors: [Color(0xFFD1FAE5), Color(0xFFE7FBF1), Color(0xFFF4FAF7), cream],
    accent: Color(0xFF047857),
    accentDark: Color(0xFF065F46),
    accentSoft: Color(0xFFECFDF5),
    accentBorder: Color(0xFFA7F3D0),
    cardFooterBg: Color(0xFFFFF8E1),
    label: 'Groceries & Kirana',
    shortLabel: 'Kirana',
  );

  static const SectionPalette pharmacyPalette = SectionPalette(
    topBarBg: Color(0xFF3A0A17),
    activeTabBg: Color(0xFFFFE0E6),
    activeTabText: Color(0xFF9E1B32),
    canvasColors: [Color(0xFFFFE0E6), Color(0xFFFFEDF1), Color(0xFFFAF4F5), cream],
    accent: Color(0xFF9E1B32),
    accentDark: Color(0xFF7D1427),
    accentSoft: Color(0xFFFFF1F2),
    accentBorder: Color(0xFFFECDD3),
    cardFooterBg: Color(0xFFFFF5E8),
    label: 'Health & Pharmacy',
    shortLabel: 'Pharmacy',
  );

  static const SectionPalette foodPalette = SectionPalette(
    topBarBg: Color(0xFF431407),
    activeTabBg: Color(0xFFFDE1C8),
    activeTabText: Color(0xFFC2410C),
    canvasColors: [Color(0xFFFDE1C8), Color(0xFFFFEFE0), Color(0xFFFDF6EE), cream],
    accent: Color(0xFFC2410C),
    accentDark: Color(0xFF9A3412),
    accentSoft: Color(0xFFFFF7ED),
    accentBorder: Color(0xFFFED7AA),
    cardFooterBg: Color(0xFFFFFBEB),
    label: 'Food & Dining',
    shortLabel: 'Food',
  );

  static const SectionPalette servicesPalette = SectionPalette(
    topBarBg: Color(0xFF111B36),
    activeTabBg: Color(0xFFDBEAFE),
    activeTabText: Color(0xFF1D4ED8),
    canvasColors: [Color(0xFFDBEAFE), Color(0xFFEAF2FF), Color(0xFFF4F6FC), cream],
    accent: Color(0xFF1D4ED8),
    accentDark: Color(0xFF1E40AF),
    accentSoft: Color(0xFFEFF6FF),
    accentBorder: Color(0xFFBFDBFE),
    cardFooterBg: Color(0xFFEFF6FF),
    label: 'Services',
    shortLabel: 'Services',
  );

  static SectionPalette paletteForSection(StorefrontSection section) {
    switch (section) {
      case StorefrontSection.groceries:
        return groceriesPalette;
      case StorefrontSection.pharmacy:
        return pharmacyPalette;
      case StorefrontSection.food:
        return foodPalette;
      case StorefrontSection.marketplace:
        return marketplacePalette;
    }
  }

  static ThemeData buildMaterialTheme() {
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: cream,
      colorScheme: ColorScheme.fromSeed(
        seedColor: crimson,
        surface: cream,
        primary: crimson,
        secondary: gold,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: topBarDark,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: Color(0xFFEFE6DA)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ink, width: 1.4),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.white,
        indicatorColor: const Color(0xFFFFE4EA),
        height: 64,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 11,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            color: selected ? crimson : const Color(0xFF57524C),
          );
        }),
      ),
    );
  }
}

String formatINR(num value) {
  final rounded = value.round();
  final neg = rounded < 0;
  final s = rounded.abs().toString();
  if (s.length <= 3) return '${neg ? '-' : ''}₹$s';
  final last3 = s.substring(s.length - 3);
  var rest = s.substring(0, s.length - 3);
  final buf = StringBuffer();
  while (rest.length > 2) {
    buf.write('${rest.substring(0, rest.length - 2)},');
    rest = rest.substring(rest.length - 2);
  }
  // Format Indian grouping accurately (e.g. 12,34,567)
  final digits = s.substring(0, s.length - 3);
  final parts = <String>[];
  var end = digits.length;
  while (end > 0) {
    final start = (end - 2) < 0 ? 0 : (end - 2);
    parts.insert(0, digits.substring(start, end));
    end = start;
  }
  return '${neg ? '-' : ''}₹${parts.join(',')},$last3';
}
