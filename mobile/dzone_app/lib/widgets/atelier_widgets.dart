import 'package:flutter/material.dart';
import '../theme/dzone_theme.dart';

/// Triple-rotated diamond monogram matching the web app's Navbar SVG emblem.
class DZoneMonogram extends StatelessWidget {
  final Color accent;
  final Color outerStroke;
  final Color innerStroke;
  final double size;

  const DZoneMonogram({
    super.key,
    this.accent = DZoneTheme.crimson,
    this.outerStroke = DZoneTheme.brass,
    this.innerStroke = DZoneTheme.ink,
    this.size = 24,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: Center(
        child: Transform.rotate(
          angle: 0.78539816339, // 45 deg
          child: Container(
            width: size * 0.72,
            height: size * 0.72,
            decoration: BoxDecoration(
              border: Border.all(color: outerStroke, width: size * 0.065),
            ),
            alignment: Alignment.center,
            child: Container(
              width: size * 0.48,
              height: size * 0.48,
              decoration: BoxDecoration(
                border: Border.all(color: innerStroke, width: size * 0.045),
              ),
              alignment: Alignment.center,
              child: Container(
                width: size * 0.28,
                height: size * 0.28,
                color: accent,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Warm Atelier Bazaar paper backdrop with soft peach & ruby radial glows,
/// matching the web app's `html` background in `frontend/src/index.css`.
class AtelierPaperBackdrop extends StatelessWidget {
  final Widget child;
  const AtelierPaperBackdrop({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: DZoneTheme.paper,
        gradient: RadialGradient(
          center: Alignment(-0.85, -1.0),
          radius: 1.35,
          colors: [
            Color(0x6BFBD3B7),
            Color(0x14A6153A),
            DZoneTheme.paper,
          ],
          stops: [0.0, 0.42, 0.85],
        ),
      ),
      child: child,
    );
  }
}

/// Curved-edge rectangle pill with top specular gloss rim and floating bubble
/// orbs, matching `.nav-bubble-pill` in the web app's Navbar & index.css.
class AtelierBubblePill extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final Color accent;
  final Color darkAccent;
  final Color softBg;
  final Color softBorder;
  final VoidCallback onTap;
  final String? badge;

  const AtelierBubblePill({
    super.key,
    required this.label,
    required this.icon,
    required this.active,
    required this.accent,
    required this.darkAccent,
    required this.softBg,
    required this.softBorder,
    required this.onTap,
    this.badge,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          height: 38,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            gradient: active
                ? LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [accent, darkAccent],
                  )
                : null,
            color: active ? null : softBg,
            border: Border.all(
              color: active ? DZoneTheme.gold : softBorder,
              width: 1.1,
            ),
            boxShadow: [
              BoxShadow(
                color: active
                    ? accent.withValues(alpha: 0.35)
                    : DZoneTheme.wine.withValues(alpha: 0.10),
                blurRadius: active ? 14 : 6,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: Stack(
            alignment: Alignment.center,
            children: [
              // Top specular gloss sheen
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: 18,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Colors.white.withValues(alpha: active ? 0.28 : 0.65),
                        Colors.white.withValues(alpha: 0.02),
                      ],
                    ),
                  ),
                ),
              ),
              // Subtle decorative bubble orbs matching web `.nav-bubble-orb`
              Positioned(
                left: -5,
                bottom: -7,
                child: Container(
                  width: 20,
                  height: 20,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: active
                        ? const Color(0x52FCE7CA)
                        : accent.withValues(alpha: 0.14),
                  ),
                ),
              ),
              Positioned(
                right: 4,
                top: -6,
                child: Container(
                  width: 14,
                  height: 14,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: active
                        ? const Color(0x45FCE7CA)
                        : accent.withValues(alpha: 0.12),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      icon,
                      size: 14.5,
                      color: active ? const Color(0xFFFCE7CA) : accent,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: active ? FontWeight.w700 : FontWeight.w600,
                        color: active ? Colors.white : DZoneTheme.ink,
                        letterSpacing: 0.1,
                      ),
                    ),
                    if (badge != null && badge!.isNotEmpty) ...[
                      const SizedBox(width: 5),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                        decoration: BoxDecoration(
                          color: active ? const Color(0x3DFCE7CA) : DZoneTheme.sand,
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          badge!,
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                            color: active ? const Color(0xFFFCE7CA) : DZoneTheme.wine,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Consistent Atelier Bazaar editorial AppBar used across sub-screens so the
/// mobile app matches the web app's masthead visually everywhere.
PreferredSizeWidget buildAtelierAppBar(
  BuildContext context, {
  required String title,
  String? subtitle,
  Color accent = DZoneTheme.crimson,
  List<Widget>? actions,
  PreferredSizeWidget? bottom,
}) {
  return AppBar(
    backgroundColor: DZoneTheme.paper,
    foregroundColor: DZoneTheme.ink,
    surfaceTintColor: Colors.transparent,
    elevation: 0,
    titleSpacing: 16,
    bottom: PreferredSize(
      preferredSize: Size.fromHeight(1 + (bottom?.preferredSize.height ?? 0)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (bottom != null) bottom,
          Container(height: 1, color: DZoneTheme.border),
        ],
      ),
    ),
    title: Row(
      children: [
        DZoneMonogram(accent: accent, size: 22),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: 'serif',
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.2,
                  color: DZoneTheme.ink,
                ),
              ),
              if (subtitle != null && subtitle.isNotEmpty)
                Text(
                  subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                    color: DZoneTheme.muted,
                    letterSpacing: 0.5,
                  ),
                ),
            ],
          ),
        ),
      ],
    ),
    actions: actions,
  );
}
