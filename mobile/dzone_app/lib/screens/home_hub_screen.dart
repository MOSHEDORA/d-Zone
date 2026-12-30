import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/app_store.dart';
import '../services/feature_availability.dart';
import '../theme/dzone_theme.dart';
import '../widgets/quick_tile_switcher.dart';

/// All-Tiles Home Hub shown first when a customer opens or logs into D-Zone.
/// Displays Groceries, Marketplace, Food, Pharmacy, Services, Old Products
/// (D-Zone ReUse), and Volunteer & Care in separate visual tiles.
class HomeHubScreen extends StatelessWidget {
  final AppStore store;
  final FeatureAvailability features;
  final int reuseBadge;
  final int volunteerBadge;
  final int reuseAdsCount;
  final int volunteerOpenCount;
  final void Function(AppDestination dest) onSelectDestination;

  const HomeHubScreen({
    super.key,
    required this.store,
    required this.onSelectDestination,
    this.features = FeatureAvailability.defaults,
    this.reuseBadge = 0,
    this.volunteerBadge = 0,
    this.reuseAdsCount = 0,
    this.volunteerOpenCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    final name = store.isSignedIn
        ? (store.profile?.displayName.isNotEmpty == true
            ? store.profile!.displayName
            : (store.user?.displayName.isNotEmpty == true ? store.user!.displayName : 'Member'))
        : 'Welcome';
    final cityText = store.location.city.isNotEmpty
        ? '${store.location.areaName.isNotEmpty ? '${store.location.areaName}, ' : ''}${store.location.city}'
        : features.launchCity;

    String badgeFor(AppDestination dest, String activeLabel) =>
        features.isDestinationComingSoon(dest) ? 'Coming Soon' : activeLabel;

    final primaryTiles = [
      _HubTile(
        title: 'Groceries',
        subtitle: 'Kirana staples, fresh dairy & list upload',
        badgeText: badgeFor(AppDestination.groceries, 'Live · Quick'),
        icon: Icons.shopping_basket_rounded,
        colors: const [Color(0xFF047857), Color(0xFF059669)],
        softBg: const Color(0xFFECFDF5),
        borderColor: const Color(0xFFA7F3D0),
        dest: AppDestination.groceries,
      ),
      _HubTile(
        title: 'Services',
        subtitle: 'Electrician, AC, mechanic & nearby pros',
        badgeText: badgeFor(AppDestination.services, 'GPS Pros'),
        highlightBadge: features.isDestinationComingSoon(AppDestination.services),
        icon: Icons.build_rounded,
        colors: const [Color(0xFF1D4ED8), Color(0xFF2563EB)],
        softBg: const Color(0xFFEFF6FF),
        borderColor: const Color(0xFFBFDBFE),
        dest: AppDestination.services,
      ),
      _HubTile(
        title: 'Volunteer',
        subtitle: 'Blood donors, food donation & helpers',
        badgeText: badgeFor(
          AppDestination.volunteer,
          volunteerBadge > 0
              ? '$volunteerBadge Alert${volunteerBadge == 1 ? '' : 's'}'
              : (volunteerOpenCount > 0 ? '$volunteerOpenCount Open' : 'Care Hub'),
        ),
        highlightBadge: features.isDestinationComingSoon(AppDestination.volunteer) || volunteerBadge > 0,
        icon: Icons.volunteer_activism_rounded,
        colors: const [Color(0xFF9F1239), Color(0xFFBE123C)],
        softBg: const Color(0xFFFFF1F2),
        borderColor: const Color(0xFFFECDD3),
        dest: AppDestination.volunteer,
      ),
      _HubTile(
        title: 'Old Products',
        subtitle: 'Buy & sell pre-owned nearby · D-Zone ReUse',
        badgeText: badgeFor(
          AppDestination.reuse,
          reuseBadge > 0
              ? '$reuseBadge Chat${reuseBadge == 1 ? '' : 's'}'
              : (reuseAdsCount > 0 ? '$reuseAdsCount Ads' : 'Zero Fee'),
        ),
        highlightBadge: reuseBadge > 0,
        icon: Icons.sell_rounded,
        colors: const [Color(0xFF0F766E), Color(0xFF0D9488)],
        softBg: const Color(0xFFF0FDFA),
        borderColor: const Color(0xFF99F6E4),
        dest: AppDestination.reuse,
      ),
      _HubTile(
        title: 'Marketplace',
        subtitle: 'Mobiles, fashion, home & electronics',
        badgeText: badgeFor(AppDestination.marketplace, 'Live · Retail'),
        icon: Icons.storefront_rounded,
        colors: const [Color(0xFF9E1B32), Color(0xFFC92A49)],
        softBg: const Color(0xFFFFF1F2),
        borderColor: const Color(0xFFF2C6CF),
        dest: AppDestination.marketplace,
      ),
      _HubTile(
        title: 'Food & Dining',
        subtitle: 'Fresh meals, biryani, tiffins & bowls',
        badgeText: badgeFor(AppDestination.food, 'Hot Delivery'),
        highlightBadge: features.isDestinationComingSoon(AppDestination.food),
        icon: Icons.restaurant_rounded,
        colors: const [Color(0xFFC2410C), Color(0xFFEA580C)],
        softBg: const Color(0xFFFFF7ED),
        borderColor: const Color(0xFFFED7AA),
        dest: AppDestination.food,
      ),
      _HubTile(
        title: 'Pharmacy',
        subtitle: 'Medicines, wellness & Rx upload',
        badgeText: badgeFor(AppDestination.pharmacy, 'Care'),
        highlightBadge: features.isDestinationComingSoon(AppDestination.pharmacy),
        icon: Icons.medical_services_rounded,
        colors: const [Color(0xFF881337), Color(0xFF9E1B32)],
        softBg: const Color(0xFFFFF1F2),
        borderColor: const Color(0xFFFECDD3),
        dest: AppDestination.pharmacy,
      ),
      _HubTile(
        title: 'My Orders',
        subtitle: 'Track live deliveries & past orders',
        badgeText: store.orders.isNotEmpty ? '${store.orders.length}' : 'Track',
        icon: Icons.receipt_long_rounded,
        colors: const [Color(0xFF334155), Color(0xFF475569)],
        softBg: const Color(0xFFF1F5F9),
        borderColor: const Color(0xFFCBD5E1),
        dest: AppDestination.orders,
      ),
    ];

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: DZoneTheme.topBarDark),
      child: Scaffold(
        backgroundColor: DZoneTheme.cream,
        body: RefreshIndicator(
          color: DZoneTheme.crimson,
          onRefresh: () => store.refreshAll(),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
            slivers: [
              SliverToBoxAdapter(
                child: Container(
                  padding: EdgeInsets.fromLTRB(
                    16,
                    MediaQuery.paddingOf(context).top + 14,
                    16,
                    22,
                  ),
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFF171514), Color(0xFF2B141A), Color(0xFF4A1824)],
                    ),
                    borderRadius: BorderRadius.vertical(bottom: Radius.circular(26)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(11),
                              border: Border.all(color: Colors.white24),
                            ),
                            alignment: Alignment.center,
                            child: const Text(
                              'D',
                              style: TextStyle(
                                color: Color(0xFFF7E7C6),
                                fontSize: 22,
                                fontWeight: FontWeight.w800,
                                fontFamily: 'serif',
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'D-ZONE HUB',
                                  style: TextStyle(
                                    color: Color(0xFFF7E7C6),
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 1.4,
                                  ),
                                ),
                                Row(
                                  children: [
                                    const Icon(Icons.location_on_rounded, size: 12, color: Colors.white70),
                                    const SizedBox(width: 3),
                                    Expanded(
                                      child: Text(
                                        cityText,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(color: Colors.white70, fontSize: 11.5),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          IconButton.filledTonal(
                            style: IconButton.styleFrom(
                              backgroundColor: Colors.white.withValues(alpha: 0.14),
                              foregroundColor: Colors.white,
                            ),
                            tooltip: 'Switch Screen',
                            onPressed: () => QuickTileSwitcher.show(
                              context,
                              current: AppDestination.hub,
                              onSelect: onSelectDestination,
                              bagCount: store.bagCount,
                              reuseBadge: reuseBadge,
                              volunteerBadge: volunteerBadge,
                            ),
                            icon: const Icon(Icons.swap_horiz_rounded),
                          ),
                        ],
                      ),
                      const SizedBox(height: 18),
                      Text(
                        'Hello, $name',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 26,
                          fontWeight: FontWeight.w800,
                          fontFamily: 'serif',
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Choose a tile below to shop, book services, buy & sell old items, or volunteer.',
                        style: TextStyle(color: Color(0xFFE7DDD2), fontSize: 12.5, height: 1.35),
                      ),
                    ],
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(14, 16, 14, 8),
                sliver: SliverToBoxAdapter(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'All D-Zone Tiles',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: DZoneTheme.ink,
                        ),
                      ),
                      TextButton.icon(
                        onPressed: () => QuickTileSwitcher.show(
                          context,
                          current: AppDestination.hub,
                          onSelect: onSelectDestination,
                          bagCount: store.bagCount,
                          reuseBadge: reuseBadge,
                          volunteerBadge: volunteerBadge,
                        ),
                        icon: const Icon(Icons.apps_rounded, size: 16),
                        label: const Text('Quick Switch'),
                      ),
                    ],
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                sliver: SliverGrid(
                  delegate: SliverChildBuilderDelegate(
                    (ctx, i) {
                      final t = primaryTiles[i];
                      return _HubTileCard(
                        tile: t,
                        onTap: () {
                          HapticFeedback.lightImpact();
                          onSelectDestination(t.dest);
                        },
                      );
                    },
                    childCount: primaryTiles.length,
                  ),
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: MediaQuery.sizeOf(context).width >= 720 ? 4 : 2,
                    crossAxisSpacing: 11,
                    mainAxisSpacing: 11,
                    childAspectRatio: 1.12,
                  ),
                ),
              ),
              // Separate Community Note Banner
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(14, 16, 14, 10),
                sliver: SliverToBoxAdapter(
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: DZoneTheme.border),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: const Color(0xFFF0FDFA),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(Icons.verified_user_rounded, color: Color(0xFF0F766E)),
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Isolated Community Tiles',
                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                              ),
                              SizedBox(height: 2),
                              Text(
                                'Old Products (D-Zone ReUse) and Volunteer & Care run completely separately from your shopping bag and orders.',
                                style: TextStyle(fontSize: 11.2, color: DZoneTheme.muted, height: 1.3),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              // Quick Account / Bag Actions
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(14, 4, 14, 28),
                sliver: SliverToBoxAdapter(
                  child: Row(
                    children: [
                      Expanded(
                        child: _MiniShortcut(
                          icon: Icons.shopping_bag_rounded,
                          label: store.bagCount > 0 ? 'Bag (${store.bagCount})' : 'Shopping Bag',
                          color: DZoneTheme.crimson,
                          onTap: () => onSelectDestination(AppDestination.bag),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _MiniShortcut(
                          icon: store.isSignedIn ? Icons.person_rounded : Icons.login_rounded,
                          label: store.isSignedIn ? 'Account & Partner' : 'Sign In / Join',
                          color: DZoneTheme.ink,
                          onTap: () => onSelectDestination(AppDestination.account),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HubTile {
  final String title;
  final String subtitle;
  final String badgeText;
  final bool highlightBadge;
  final IconData icon;
  final List<Color> colors;
  final Color softBg;
  final Color borderColor;
  final AppDestination dest;

  const _HubTile({
    required this.title,
    required this.subtitle,
    required this.badgeText,
    this.highlightBadge = false,
    required this.icon,
    required this.colors,
    required this.softBg,
    required this.borderColor,
    required this.dest,
  });
}

class _HubTileCard extends StatelessWidget {
  final _HubTile tile;
  final VoidCallback onTap;

  const _HubTileCard({required this.tile, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: tile.softBg,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(13),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: tile.borderColor),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: tile.colors,
                      ),
                      borderRadius: BorderRadius.circular(14),
                      boxShadow: [
                        BoxShadow(
                          color: tile.colors.first.withValues(alpha: 0.25),
                          blurRadius: 8,
                          offset: const Offset(0, 3),
                        ),
                      ],
                    ),
                    child: Icon(tile.icon, color: Colors.white, size: 22),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                    decoration: BoxDecoration(
                      color: tile.highlightBadge ? tile.colors.first : Colors.white,
                      borderRadius: BorderRadius.circular(99),
                      border: Border.all(color: tile.borderColor),
                    ),
                    child: Text(
                      tile.badgeText,
                      style: TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w800,
                        color: tile.highlightBadge ? Colors.white : tile.colors.first,
                      ),
                    ),
                  ),
                ],
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    tile.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: DZoneTheme.ink,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    tile.subtitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11, color: DZoneTheme.muted, height: 1.25),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MiniShortcut extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _MiniShortcut({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 13, horizontal: 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 18, color: color),
              const SizedBox(width: 7),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: color),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
