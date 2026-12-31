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
  static const Color cream = Color(0xFFFCF3E8);
  static const Color paper = Color(0xFFFCF3E8);
  static const Color sand = Color(0xFFF7E1CA);
  static const Color ink = Color(0xFF271215);
  static const Color muted = Color(0xFF6E5552);
  static const Color border = Color(0xFFE4C5A3);
  static const Color crimson = Color(0xFFA6153A);
  static const Color wine = Color(0xFF620F15);
  static const Color gold = Color(0xFFDFB892);
  static const Color brass = Color(0xFFC08964);
  static const Color emerald = Color(0xFF047857);
  static const Color sapphire = Color(0xFF1D4ED8);
  static const Color orange = Color(0xFFC2410C);
  static const Color topBarDark = Color(0xFF271215);

  static const SectionPalette marketplacePalette = SectionPalette(
    topBarBg: Color(0xFF271215),
    activeTabBg: Color(0xFFFBEAD9),
    activeTabText: Color(0xFFA6153A),
    canvasColors: [Color(0xFFFBD3B7), Color(0xFFFCE7CA), Color(0xFFFCF3E8), cream],
    accent: Color(0xFFA6153A),
    accentDark: Color(0xFF620F15),
    accentSoft: Color(0xFFFBEAD9),
    accentBorder: Color(0xFFDFB892),
    cardFooterBg: Color(0xFFFCE7CA),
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
    accentSoft: Color(0xFFEBF7F1),
    accentBorder: Color(0xFF9AD4BA),
    cardFooterBg: Color(0xFFFCE7CA),
    label: 'Groceries & Kirana',
    shortLabel: 'Kirana',
  );

  static const SectionPalette pharmacyPalette = SectionPalette(
    topBarBg: Color(0xFF620F15),
    activeTabBg: Color(0xFFFCE8EE),
    activeTabText: Color(0xFFA6153A),
    canvasColors: [Color(0xFFFBD3D9), Color(0xFFFCE8EE), Color(0xFFFCF3E8), cream],
    accent: Color(0xFFA6153A),
    accentDark: Color(0xFF620F15),
    accentSoft: Color(0xFFFCE8EE),
    accentBorder: Color(0xFFE5B2C1),
    cardFooterBg: Color(0xFFFBEAD9),
    label: 'Health & Pharmacy',
    shortLabel: 'Pharmacy',
  );

  static const SectionPalette foodPalette = SectionPalette(
    topBarBg: Color(0xFF431407),
    activeTabBg: Color(0xFFFDEEE2),
    activeTabText: Color(0xFFC2410C),
    canvasColors: [Color(0xFFFDE1C8), Color(0xFFFDEEE2), Color(0xFFFCF3E8), cream],
    accent: Color(0xFFC2410C),
    accentDark: Color(0xFF8A2C0A),
    accentSoft: Color(0xFFFDEEE2),
    accentBorder: Color(0xFFE8BC96),
    cardFooterBg: Color(0xFFFCE7CA),
    label: 'Food & Dining',
    shortLabel: 'Food',
  );

  static const SectionPalette servicesPalette = SectionPalette(
    topBarBg: Color(0xFF111B36),
    activeTabBg: Color(0xFFEEF4FF),
    activeTabText: Color(0xFF1D4ED8),
    canvasColors: [Color(0xFFDBEAFE), Color(0xFFEEF4FF), Color(0xFFFCF3E8), cream],
    accent: Color(0xFF1D4ED8),
    accentDark: Color(0xFF1E3A8A),
    accentSoft: Color(0xFFEEF4FF),
    accentBorder: Color(0xFFBDD3FA),
    cardFooterBg: Color(0xFFEEF4FF),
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
        foregroundColor: paper,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          fontFamily: 'serif',
          fontSize: 20,
          fontWeight: FontWeight.w700,
          color: paper,
          letterSpacing: 0.2,
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: border,
        thickness: 1,
        space: 1,
      ),
      cardTheme: CardThemeData(
        color: const Color(0xFFFFFBF6),
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: border),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: paper,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: crimson,
          foregroundColor: paper,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ink,
          side: const BorderSide(color: gold),
          backgroundColor: const Color(0xFFFFF8F1),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: const Color(0xFFFFF8F1),
        selectedColor: crimson,
        side: const BorderSide(color: border),
        labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: ink),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      tabBarTheme: const TabBarThemeData(
        labelColor: paper,
        unselectedLabelColor: gold,
        indicatorColor: gold,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0xFFFFFBF6),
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
          borderSide: const BorderSide(color: crimson, width: 1.4),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: ink,
        surfaceTintColor: Colors.transparent,
        indicatorColor: crimson,
        height: 64,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(color: selected ? paper : gold.withValues(alpha: 0.8));
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 10.5,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            color: selected ? paper : gold.withValues(alpha: 0.8),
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
