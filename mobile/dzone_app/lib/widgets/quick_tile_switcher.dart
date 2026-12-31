import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/feature_availability.dart';
import '../theme/dzone_theme.dart';
import 'atelier_widgets.dart';

enum AppDestination {
  hub,
  marketplace,
  groceries,
  pharmacy,
  food,
  services,
  reuse,
  volunteer,
  priceCompare,
  orders,
  bag,
  account,
}

class QuickTileSwitcher {
  static Future<void> show(
    BuildContext context, {
    required AppDestination current,
    required void Function(AppDestination dest) onSelect,
    FeatureAvailability features = FeatureAvailability.defaults,
    int bagCount = 0,
    int reuseBadge = 0,
    int volunteerBadge = 0,
  }) {
    HapticFeedback.selectionClick();
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: DZoneTheme.paper,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        final items = <_TileMeta>[
          _TileMeta(
            dest: AppDestination.groceries,
            title: 'Groceries',
            subtitle: 'Kirana & daily staples',
            icon: Icons.shopping_basket_rounded,
            color: DZoneTheme.emerald,
            soft: const Color(0xFFEBF7F1),
          ),
          _TileMeta(
            dest: AppDestination.marketplace,
            title: 'Marketplace',
            subtitle: 'Mobiles, fashion & more',
            icon: Icons.storefront_rounded,
            color: DZoneTheme.crimson,
            soft: const Color(0xFFFBEAD9),
          ),
          _TileMeta(
            dest: AppDestination.food,
            title: 'Food & Dining',
            subtitle: 'Meals, biryani & snacks',
            icon: Icons.restaurant_rounded,
            color: DZoneTheme.orange,
            soft: const Color(0xFFFDEEE2),
          ),
          _TileMeta(
            dest: AppDestination.pharmacy,
            title: 'Pharmacy',
            subtitle: 'Medicines & Rx upload',
            icon: Icons.medical_services_rounded,
            color: const Color(0xFFB81D4E),
            soft: const Color(0xFFFCE8EE),
          ),
          _TileMeta(
            dest: AppDestination.services,
            title: 'Services',
            subtitle: 'Home pros & repairs',
            icon: Icons.build_rounded,
            color: DZoneTheme.sapphire,
            soft: const Color(0xFFEEF4FF),
          ),
          _TileMeta(
            dest: AppDestination.reuse,
            title: 'Old Products',
            subtitle: 'D-Zone ReUse Market',
            icon: Icons.sell_rounded,
            color: const Color(0xFF0F766E),
            soft: const Color(0xFFEBF7F6),
            badge: reuseBadge,
          ),
          _TileMeta(
            dest: AppDestination.volunteer,
            title: 'Care Hub',
            subtitle: 'Blood, food & helpers',
            icon: Icons.volunteer_activism_rounded,
            color: DZoneTheme.crimson,
            soft: const Color(0xFFFCE8EE),
            badge: volunteerBadge,
          ),
          _TileMeta(
            dest: AppDestination.priceCompare,
            title: 'Price Compare',
            subtitle: 'History & 10 affiliate apps',
            icon: Icons.show_chart_rounded,
            color: const Color(0xFF9F2089),
            soft: const Color(0xFFFDF2FA),
          ),
          _TileMeta(
            dest: AppDestination.orders,
            title: 'My Orders',
            subtitle: 'Track & manage orders',
            icon: Icons.receipt_long_rounded,
            color: DZoneTheme.ink,
            soft: const Color(0xFFFFF8F1),
          ),
          _TileMeta(
            dest: AppDestination.bag,
            title: 'Shopping Bag',
            subtitle: bagCount > 0 ? '$bagCount item(s) in bag' : 'View checkout bag',
            icon: Icons.shopping_bag_rounded,
            color: DZoneTheme.wine,
            soft: const Color(0xFFFBEAD9),
            badge: bagCount,
          ),
          _TileMeta(
            dest: AppDestination.account,
            title: 'Account & Roles',
            subtitle: 'Profile, Seller & Partner',
            icon: Icons.person_rounded,
            color: DZoneTheme.ink,
            soft: DZoneTheme.sand,
          ),
        ];

        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: DZoneTheme.gold,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Switch D-Zone World',
                            style: TextStyle(fontFamily: 'serif', fontSize: 20, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
                          ),
                          SizedBox(height: 2),
                          Text(
                            'Jump to any vertical in one tap',
                            style: TextStyle(fontSize: 12, color: DZoneTheme.muted),
                          ),
                        ],
                      ),
                    ),
                    TextButton.icon(
                      style: TextButton.styleFrom(foregroundColor: DZoneTheme.crimson),
                      onPressed: () {
                        Navigator.pop(ctx);
                        onSelect(AppDestination.hub);
                      },
                      icon: const Icon(Icons.grid_view_rounded, size: 16),
                      label: const Text('All Tiles'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Flexible(
                  child: GridView.builder(
                    shrinkWrap: true,
                    itemCount: items.length,
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      crossAxisSpacing: 10,
                      mainAxisSpacing: 10,
                      childAspectRatio: 2.35,
                    ),
                    itemBuilder: (_, i) {
                      final t = items[i];
                      final isActive = current == t.dest;
                      final isLocked = features.isDestinationComingSoon(t.dest);
                      return Material(
                        color: isActive ? t.color : (isLocked ? const Color(0xFFFFF8EC) : t.soft),
                        borderRadius: BorderRadius.circular(14),
                        clipBehavior: Clip.antiAlias,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () {
                            HapticFeedback.selectionClick();
                            Navigator.pop(ctx);
                            onSelect(t.dest);
                          },
                          child: Stack(
                            children: [
                              if (isLocked && !isActive)
                                const Positioned.fill(
                                  child: CustomPaint(
                                    painter: ChainLinksPainter(
                                      color: Color(0x3DB45309),
                                      strokeWidth: 1.5,
                                    ),
                                  ),
                                ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(14),
                                  border: Border.all(
                                    color: isLocked
                                        ? const Color(0xFFD97706)
                                        : (isActive ? t.color : t.color.withValues(alpha: 0.22)),
                                    width: (isActive || isLocked) ? 1.4 : 1,
                                  ),
                                ),
                                child: Row(
                                  children: [
                                    Stack(
                                      clipBehavior: Clip.none,
                                      children: [
                                        Container(
                                          width: 34,
                                          height: 34,
                                          decoration: BoxDecoration(
                                            color: isActive
                                                ? Colors.white.withValues(alpha: 0.2)
                                                : (isLocked ? const Color(0xFFB45309) : t.color),
                                            borderRadius: BorderRadius.circular(10),
                                          ),
                                          child: Icon(t.icon, color: Colors.white, size: 18),
                                        ),
                                        if (isLocked)
                                          Positioned(
                                            top: -4,
                                            right: -4,
                                            child: Container(
                                              padding: const EdgeInsets.all(2.5),
                                              decoration: BoxDecoration(
                                                color: const Color(0xFF92400E),
                                                shape: BoxShape.circle,
                                                border: Border.all(color: const Color(0xFFFCD34D), width: 1.2),
                                              ),
                                              child: const Icon(Icons.lock_rounded, size: 8.5, color: Color(0xFFFFFBEB)),
                                            ),
                                          )
                                        else if (t.badge > 0)
                                          Positioned(
                                            top: -4,
                                            right: -4,
                                            child: Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                                              decoration: BoxDecoration(
                                                color: isActive ? Colors.amber : t.color,
                                                borderRadius: BorderRadius.circular(99),
                                                border: Border.all(color: Colors.white, width: 1.5),
                                              ),
                                              child: Text(
                                                '${t.badge > 99 ? '99+' : t.badge}',
                                                style: TextStyle(
                                                  color: isActive ? DZoneTheme.ink : Colors.white,
                                                  fontSize: 9,
                                                  fontWeight: FontWeight.w800,
                                                ),
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(width: 9),
                                    Expanded(
                                      child: Column(
                                        mainAxisAlignment: MainAxisAlignment.center,
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Expanded(
                                                child: Text(
                                                  t.title,
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: TextStyle(
                                                    fontSize: 12,
                                                    fontWeight: FontWeight.w800,
                                                    color: isActive ? Colors.white : DZoneTheme.ink,
                                                  ),
                                                ),
                                              ),
                                              if (isLocked)
                                                Container(
                                                  margin: const EdgeInsets.only(left: 3),
                                                  padding: const EdgeInsets.symmetric(horizontal: 4.5, vertical: 1),
                                                  decoration: BoxDecoration(
                                                    gradient: const LinearGradient(
                                                      colors: [Color(0xFFB45309), Color(0xFFD97706)],
                                                    ),
                                                    borderRadius: BorderRadius.circular(99),
                                                    border: Border.all(color: const Color(0xFFFCD34D), width: 0.7),
                                                  ),
                                                  child: const Text(
                                                    'SOON',
                                                    style: TextStyle(
                                                      fontSize: 7.2,
                                                      fontWeight: FontWeight.w900,
                                                      color: Color(0xFFFFFBEB),
                                                    ),
                                                  ),
                                                ),
                                            ],
                                          ),
                                          Text(
                                            isLocked ? 'Locked · Coming soon' : t.subtitle,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 10,
                                              color: isActive
                                                  ? Colors.white70
                                                  : (isLocked ? const Color(0xFF92400E) : DZoneTheme.muted),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _TileMeta {
  final AppDestination dest;
  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final Color soft;
  final int badge;

  const _TileMeta({
    required this.dest,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.soft,
    this.badge = 0,
  });
}
