import 'package:flutter/material.dart';

enum EyewearStyleId {
  wayfarer,
  aviator,
  round,
  cateye,
  hexagonal,
  clubmaster,
  rectangle,
  sport,
}

enum LensTintId {
  clear,
  bluecut,
  smoke,
  amber,
  rose,
  emerald,
}

class FrameColorOption {
  final String label;
  final Color frame;
  final Color accent;

  const FrameColorOption({
    required this.label,
    required this.frame,
    required this.accent,
  });
}

class EyewearFramePreset {
  final EyewearStyleId id;
  final String name;
  final String subtitle;
  final String material;
  final int priceInr;
  final List<String> bestShapes;
  final List<FrameColorOption> colors;
  final LensTintId defaultTint;
  final double bridgeRatio;
  final double lensWidthRatio;
  final double lensHeightRatio;
  final double rimThickness;
  final String searchQuery;

  const EyewearFramePreset({
    required this.id,
    required this.name,
    required this.subtitle,
    required this.material,
    required this.priceInr,
    required this.bestShapes,
    required this.colors,
    required this.defaultTint,
    required this.bridgeRatio,
    required this.lensWidthRatio,
    required this.lensHeightRatio,
    required this.rimThickness,
    required this.searchQuery,
  });
}

class LensTintPreset {
  final LensTintId id;
  final String label;
  final Color topColor;
  final Color bottomColor;
  final Color sheenColor;
  final Color swatch;

  const LensTintPreset({
    required this.id,
    required this.label,
    required this.topColor,
    required this.bottomColor,
    required this.sheenColor,
    required this.swatch,
  });
}

class FacePose {
  final double cx; // normalized 0..1
  final double cy; // normalized 0..1
  final double eyeDist; // normalized width fraction
  final double yaw; // degrees (-45..45)
  final double pitch; // degrees (-30..30)
  final double roll; // degrees (-35..35)

  const FacePose({
    this.cx = 0.5,
    this.cy = 0.44,
    this.eyeDist = 0.25,
    this.yaw = 0,
    this.pitch = 0,
    this.roll = 0,
  });

  FacePose copyWith({
    double? cx,
    double? cy,
    double? eyeDist,
    double? yaw,
    double? pitch,
    double? roll,
  }) =>
      FacePose(
        cx: cx ?? this.cx,
        cy: cy ?? this.cy,
        eyeDist: eyeDist ?? this.eyeDist,
        yaw: yaw ?? this.yaw,
        pitch: pitch ?? this.pitch,
        roll: roll ?? this.roll,
      );

  FacePose lerpTo(FacePose target, double t) => FacePose(
        cx: cx + (target.cx - cx) * t,
        cy: cy + (target.cy - cy) * t,
        eyeDist: eyeDist + (target.eyeDist - eyeDist) * t,
        yaw: yaw + (target.yaw - yaw) * t,
        pitch: pitch + (target.pitch - pitch) * t,
        roll: roll + (target.roll - roll) * t,
      );
}

class FaceFitAnalysis {
  final String faceShape;
  final int pdMm;
  final String recommendedSize; // S | M | L

  const FaceFitAnalysis({
    this.faceShape = 'Oval',
    this.pdMm = 62,
    this.recommendedSize = 'M',
  });

  static String classifyShape({
    required double widthToHeight,
    required double jawToCheek,
  }) {
    if (widthToHeight >= 0.88 && jawToCheek >= 0.84) return 'Square';
    if (widthToHeight >= 0.87 && jawToCheek < 0.84) return 'Round';
    if (jawToCheek < 0.72) return 'Heart';
    if (jawToCheek < 0.79 && widthToHeight < 0.85) return 'Diamond';
    return 'Oval';
  }

  double scoreFrame(EyewearFramePreset frame, String selectedSize) {
    final isIdeal = frame.bestShapes.contains(faceShape);
    final sizeMatch = selectedSize == recommendedSize ? 0.5 : 0.0;
    return ((isIdeal ? 9.1 : 7.8) + sizeMatch).clamp(0.0, 9.9);
  }
}

const List<EyewearFramePreset> kEyewearFrames = [
  EyewearFramePreset(
    id: EyewearStyleId.wayfarer,
    name: 'Atelier Wayfarer',
    subtitle: 'Full Rim Acetate',
    material: 'Hand-polished Acetate',
    priceInr: 1699,
    bestShapes: ['Oval', 'Round', 'Heart'],
    defaultTint: LensTintId.clear,
    bridgeRatio: 0.24,
    lensWidthRatio: 0.78,
    lensHeightRatio: 0.62,
    rimThickness: 5.8,
    searchQuery: 'wayfarer eyeglasses frame',
    colors: [
      FrameColorOption(label: 'Obsidian', frame: Color(0xFF1E1A18), accent: Color(0xFFDFB892)),
      FrameColorOption(label: 'Tortoise', frame: Color(0xFF5A341C), accent: Color(0xFFD8A45D)),
      FrameColorOption(label: 'Wine', frame: Color(0xFF5E1324), accent: Color(0xFFDFB892)),
      FrameColorOption(label: 'Slate', frame: Color(0xFF3B424D), accent: Color(0xFFB8C4D4)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.aviator,
    name: 'Airborne Aviator',
    subtitle: 'Double Bridge Wire',
    material: 'Titanium Wire Alloy',
    priceInr: 2199,
    bestShapes: ['Square', 'Oval', 'Heart'],
    defaultTint: LensTintId.emerald,
    bridgeRatio: 0.22,
    lensWidthRatio: 0.84,
    lensHeightRatio: 0.74,
    rimThickness: 2.5,
    searchQuery: 'aviator gold sunglasses',
    colors: [
      FrameColorOption(label: '18K Gold', frame: Color(0xFFC59A4B), accent: Color(0xFFF3D89A)),
      FrameColorOption(label: 'Gunmetal', frame: Color(0xFF4A4E55), accent: Color(0xFFC4CAD2)),
      FrameColorOption(label: 'Rose Gold', frame: Color(0xFFC48175), accent: Color(0xFFF2CBC2)),
      FrameColorOption(label: 'Jet Metal', frame: Color(0xFF1C1D1F), accent: Color(0xFF6A6E75)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.round,
    name: 'Retro Round',
    subtitle: 'Keyhole Heritage',
    material: 'Bio-Acetate & Brass',
    priceInr: 1899,
    bestShapes: ['Square', 'Diamond', 'Heart'],
    defaultTint: LensTintId.bluecut,
    bridgeRatio: 0.26,
    lensWidthRatio: 0.74,
    lensHeightRatio: 0.72,
    rimThickness: 4.4,
    searchQuery: 'round retro eyeglasses tortoise',
    colors: [
      FrameColorOption(label: 'Havana', frame: Color(0xFF693B1F), accent: Color(0xFFD6A45B)),
      FrameColorOption(label: 'Gold', frame: Color(0xFFB4883E), accent: Color(0xFFEFE0AC)),
      FrameColorOption(label: 'Espresso', frame: Color(0xFF2B1B15), accent: Color(0xFFC08964)),
      FrameColorOption(label: 'Amber', frame: Color(0xFF9A6B37), accent: Color(0xFFF4CE93)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.cateye,
    name: 'Noir Cat-Eye',
    subtitle: 'Upswept Editorial',
    material: 'Italian Acetate',
    priceInr: 2099,
    bestShapes: ['Round', 'Square', 'Diamond', 'Oval'],
    defaultTint: LensTintId.rose,
    bridgeRatio: 0.22,
    lensWidthRatio: 0.80,
    lensHeightRatio: 0.60,
    rimThickness: 5.2,
    searchQuery: 'cat eye sunglasses women',
    colors: [
      FrameColorOption(label: 'Jet Noir', frame: Color(0xFF241418), accent: Color(0xFFE4C5A3)),
      FrameColorOption(label: 'Ruby Wine', frame: Color(0xFF7A1631), accent: Color(0xFFF3C79D)),
      FrameColorOption(label: 'Champagne', frame: Color(0xFFA98A68), accent: Color(0xFFFFF1DC)),
      FrameColorOption(label: 'Emerald', frame: Color(0xFF18473D), accent: Color(0xFFDFB892)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.hexagonal,
    name: 'Hexa Prism',
    subtitle: 'Geometric Slim',
    material: 'Stainless Steel',
    priceInr: 1999,
    bestShapes: ['Round', 'Oval', 'Heart'],
    defaultTint: LensTintId.clear,
    bridgeRatio: 0.24,
    lensWidthRatio: 0.78,
    lensHeightRatio: 0.66,
    rimThickness: 2.5,
    searchQuery: 'hexagonal gold glasses frame',
    colors: [
      FrameColorOption(label: 'Rose Brass', frame: Color(0xFFB87E5F), accent: Color(0xFFF3CBB2)),
      FrameColorOption(label: 'Gold', frame: Color(0xFFC69D4E), accent: Color(0xFFF7E3AF)),
      FrameColorOption(label: 'Black', frame: Color(0xFF222120), accent: Color(0xFF9B958F)),
      FrameColorOption(label: 'Silver', frame: Color(0xFF98A0AA), accent: Color(0xFFE3E7EC)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.clubmaster,
    name: 'Club Browline',
    subtitle: 'Semi-Rimless Pro',
    material: 'Acetate & Gold Wire',
    priceInr: 2299,
    bestShapes: ['Oval', 'Diamond', 'Round'],
    defaultTint: LensTintId.smoke,
    bridgeRatio: 0.25,
    lensWidthRatio: 0.79,
    lensHeightRatio: 0.63,
    rimThickness: 5.5,
    searchQuery: 'clubmaster browline glasses',
    colors: [
      FrameColorOption(label: 'Walnut Gold', frame: Color(0xFF2E1E17), accent: Color(0xFFCFA356)),
      FrameColorOption(label: 'Onyx Silver', frame: Color(0xFF1B1B1D), accent: Color(0xFFC6CCD4)),
      FrameColorOption(label: 'Tortoise Gold', frame: Color(0xFF63371E), accent: Color(0xFFE2BA6F)),
      FrameColorOption(label: 'Ruby Brass', frame: Color(0xFF620F15), accent: Color(0xFFDFB892)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.rectangle,
    name: 'Aero Titanium',
    subtitle: 'Featherlight Office',
    material: 'Beta-Titanium',
    priceInr: 2499,
    bestShapes: ['Round', 'Oval', 'Heart'],
    defaultTint: LensTintId.bluecut,
    bridgeRatio: 0.24,
    lensWidthRatio: 0.80,
    lensHeightRatio: 0.50,
    rimThickness: 3.0,
    searchQuery: 'titanium rectangle blue cut eyeglasses',
    colors: [
      FrameColorOption(label: 'Gunmetal', frame: Color(0xFF454952), accent: Color(0xFFB8BFC9)),
      FrameColorOption(label: 'Matte Ink', frame: Color(0xFF1E1D1C), accent: Color(0xFF8E8882)),
      FrameColorOption(label: 'Gold', frame: Color(0xFFBA9858), accent: Color(0xFFF2DDA8)),
      FrameColorOption(label: 'Navy', frame: Color(0xFF1E2D4C), accent: Color(0xFFB4C7E7)),
    ],
  ),
  EyewearFramePreset(
    id: EyewearStyleId.sport,
    name: 'Velocity Wrap',
    subtitle: 'Polarized Shield',
    material: 'TR-90 Flex Polymer',
    priceInr: 1599,
    bestShapes: ['Oval', 'Square', 'Diamond'],
    defaultTint: LensTintId.amber,
    bridgeRatio: 0.16,
    lensWidthRatio: 0.88,
    lensHeightRatio: 0.58,
    rimThickness: 4.6,
    searchQuery: 'polarized sports wrap sunglasses',
    colors: [
      FrameColorOption(label: 'Carbon Ruby', frame: Color(0xFF232020), accent: Color(0xFFA6153A)),
      FrameColorOption(label: 'Graphite Teal', frame: Color(0xFF263238), accent: Color(0xFF14B8A6)),
      FrameColorOption(label: 'Sand Amber', frame: Color(0xFF524034), accent: Color(0xFFE59A3E)),
    ],
  ),
];

const List<LensTintPreset> kLensTints = [
  LensTintPreset(
    id: LensTintId.clear,
    label: 'Clear AR',
    topColor: Color(0x22DCF5EE),
    bottomColor: Color(0x16CDE1FF),
    sheenColor: Color(0x4682FFD2),
    swatch: Color(0xFFE7F6F2),
  ),
  LensTintPreset(
    id: LensTintId.bluecut,
    label: 'Blue-Cut',
    topColor: Color(0x3078AAFF),
    bottomColor: Color(0x1CB4D2FF),
    sheenColor: Color(0x5C6EAFFF),
    swatch: Color(0xFFBFD8FF),
  ),
  LensTintPreset(
    id: LensTintId.smoke,
    label: 'Smoke Sun',
    topColor: Color(0xCC121216),
    bottomColor: Color(0x8A2A2A32),
    sheenColor: Color(0x54FFFFFF),
    swatch: Color(0xFF2C2D33),
  ),
  LensTintPreset(
    id: LensTintId.amber,
    label: 'Amber Drive',
    topColor: Color(0xB89B5212),
    bottomColor: Color(0x70DC983A),
    sheenColor: Color(0x58FFE8AF),
    swatch: Color(0xFFC97B2E),
  ),
  LensTintPreset(
    id: LensTintId.rose,
    label: 'Rose Mirror',
    topColor: Color(0x99A6153A),
    bottomColor: Color(0x5CEC96A8),
    sheenColor: Color(0x6BFFDCE6),
    swatch: Color(0xFFD45A7A),
  ),
  LensTintPreset(
    id: LensTintId.emerald,
    label: 'Emerald Sun',
    topColor: Color(0xC708483A),
    bottomColor: Color(0x7A148466),
    sheenColor: Color(0x5CA8FFE0),
    swatch: Color(0xFF0F766E),
  ),
];

double sizeMultiplier(String size) {
  switch (size) {
    case 'S':
      return 0.91;
    case 'L':
      return 1.10;
    default:
      return 1.00;
  }
}
