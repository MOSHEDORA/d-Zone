import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/app_store.dart';
import '../services/feature_availability.dart';
import '../theme/dzone_theme.dart';
import '../widgets/atelier_widgets.dart';
import '../widgets/quick_tile_switcher.dart';

/// All-Tiles Home Hub styled with the web app's Divine ruby-gold Atelier Bazaar
/// design system: warm cream paper canvas, triple-rotated diamond monogram,
/// curved glossy bubble nav pills, editorial serif headings, and gold trims.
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
        features.isDestinationComingSoon(dest) ? 'Soon' : activeLabel;

    final primaryTiles = [
      _HubTile(
        indexCode: '01',
        title: 'Marketplace',
        subtitle: 'Mobiles, fashion, home & electronics',
        badgeText: badgeFor(AppDestination.marketplace, 'Live · Retail'),
        icon: Icons.storefront_rounded,
        colors: const [DZoneTheme.crimson, DZoneTheme.wine],
        softBg: const Color(0xFFFBEAD9),
        borderColor: DZoneTheme.gold,
        dest: AppDestination.marketplace,
      ),
      _HubTile(
        indexCode: '02',
        title: 'Groceries',
        subtitle: 'Kirana staples, fresh dairy & list upload',
        badgeText: badgeFor(AppDestination.groceries, 'Live · Quick'),
        icon: Icons.shopping_basket_rounded,
        colors: const [DZoneTheme.emerald, Color(0xFF065F46)],
        softBg: const Color(0xFFEBF7F1),
        borderColor: const Color(0xFF9AD4BA),
        dest: AppDestination.groceries,
      ),
      _HubTile(
        indexCode: '03',
        title: 'Pharmacy',
        subtitle: 'Medicines, wellness & Rx upload',
        badgeText: badgeFor(AppDestination.pharmacy, 'Live'),
        isLocked: features.isDestinationComingSoon(AppDestination.pharmacy),
        highlightBadge: features.isDestinationComingSoon(AppDestination.pharmacy),
        icon: Icons.medical_services_rounded,
        colors: const [Color(0xFFB81D4E), DZoneTheme.wine],
        softBg: const Color(0xFFFCE8EE),
        borderColor: const Color(0xFFE5B2C1),
        dest: AppDestination.pharmacy,
      ),
      _HubTile(
        indexCode: '04',
        title: 'Food & Dining',
        subtitle: 'Fresh meals, biryani, tiffins & bowls',
        badgeText: badgeFor(AppDestination.food, 'Hot Delivery'),
        isLocked: features.isDestinationComingSoon(AppDestination.food),
        highlightBadge: features.isDestinationComingSoon(AppDestination.food),
        icon: Icons.restaurant_rounded,
        colors: const [DZoneTheme.orange, Color(0xFF8A2C0A)],
        softBg: const Color(0xFFFDEEE2),
        borderColor: const Color(0xFFE8BC96),
        dest: AppDestination.food,
      ),
      _HubTile(
        indexCode: '05',
        title: 'Services',
        subtitle: 'Electrician, AC, mechanic & nearby pros',
        badgeText: badgeFor(AppDestination.services, 'GPS Pros'),
        isLocked: features.isDestinationComingSoon(AppDestination.services),
        highlightBadge: features.isDestinationComingSoon(AppDestination.services),
        icon: Icons.handyman_rounded,
        colors: const [DZoneTheme.sapphire, Color(0xFF1E3A8A)],
        softBg: const Color(0xFFEEF4FF),
        borderColor: const Color(0xFFBDD3FA),
        dest: AppDestination.services,
      ),
      _HubTile(
        indexCode: '06',
        title: 'ReUse Market',
        subtitle: 'Buy & sell pre-owned nearby · Zero Fee',
        badgeText: badgeFor(
          AppDestination.reuse,
          reuseBadge > 0
              ? '$reuseBadge Chat${reuseBadge == 1 ? '' : 's'}'
              : (reuseAdsCount > 0 ? '$reuseAdsCount Ads' : 'Zero Fee'),
        ),
        highlightBadge: reuseBadge > 0,
        icon: Icons.sell_rounded,
        colors: const [Color(0xFF0F766E), Color(0xFF115E59)],
        softBg: const Color(0xFFEBF7F6),
        borderColor: const Color(0xFF99D6CE),
        dest: AppDestination.reuse,
      ),
      _HubTile(
        indexCode: '07',
        title: 'Care Hub',
        subtitle: 'Blood donors, food sharing & helpers',
        badgeText: badgeFor(
          AppDestination.volunteer,
          volunteerBadge > 0
              ? '$volunteerBadge Alert${volunteerBadge == 1 ? '' : 's'}'
              : (volunteerOpenCount > 0 ? '$volunteerOpenCount Open' : 'Live · Open'),
        ),
        isLocked: features.isDestinationComingSoon(AppDestination.volunteer),
        highlightBadge: features.isDestinationComingSoon(AppDestination.volunteer) || volunteerBadge > 0,
        icon: Icons.volunteer_activism_rounded,
        colors: const [DZoneTheme.crimson, DZoneTheme.wine],
        softBg: const Color(0xFFFCE8EE),
        borderColor: const Color(0xFFE5B2C1),
        dest: AppDestination.volunteer,
      ),
      _HubTile(
        indexCode: '08',
        title: 'My Orders',
        subtitle: 'Track live deliveries & past orders',
        badgeText: store.orders.isNotEmpty ? '${store.orders.length}' : 'Track',
        icon: Icons.receipt_long_rounded,
        colors: const [DZoneTheme.ink, DZoneTheme.wine],
        softBg: const Color(0xFFFFF8F1),
        borderColor: DZoneTheme.border,
        dest: AppDestination.orders,
      ),
      _HubTile(
        indexCode: '09',
        title: 'Price Compare',
        subtitle: '90-day history & 10 affiliate stores',
        badgeText: '10 Apps',
        highlightBadge: true,
        icon: Icons.show_chart_rounded,
        colors: const [Color(0xFF9F2089), DZoneTheme.wine],
        softBg: const Color(0xFFFDF2FA),
        borderColor: const Color(0xFFE7BEE0),
        dest: AppDestination.priceCompare,
      ),
    ];

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: DZoneTheme.paper),
      child: Scaffold(
        backgroundColor: DZoneTheme.paper,
        body: AtelierPaperBackdrop(
          child: RefreshIndicator(
            color: DZoneTheme.crimson,
            onRefresh: () => store.refreshAll(),
            child: CustomScrollView(
              physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
              slivers: [
                // Atelier Masthead matching web Navbar.tsx
                SliverToBoxAdapter(
                  child: Container(
                    padding: EdgeInsets.fromLTRB(
                      16,
                      MediaQuery.paddingOf(context).top + 10,
                      16,
                      12,
                    ),
                    decoration: const BoxDecoration(
                      border: Border(bottom: BorderSide(color: DZoneTheme.border, width: 1)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const DZoneMonogram(accent: DZoneTheme.crimson, size: 26),
                            const SizedBox(width: 10),
                            const Text(
                              'D-Zone',
                              style: TextStyle(
                                fontFamily: 'serif',
                                fontSize: 24,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 0.6,
                                color: DZoneTheme.ink,
                                height: 1.0,
                              ),
                            ),
                            const Spacer(),
                            // Wallet Pill
                            InkWell(
                              borderRadius: BorderRadius.circular(20),
                              onTap: () => onSelectDestination(AppDestination.account),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: DZoneTheme.sand,
                                  borderRadius: BorderRadius.circular(20),
                                  border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.7)),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(Icons.account_balance_wallet_outlined, size: 13, color: DZoneTheme.crimson),
                                    const SizedBox(width: 4),
                                    Text(
                                      formatINR(store.walletPoints),
                                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            // Quick Switch Icon Button matching web header menu pill
                            InkWell(
                              borderRadius: BorderRadius.circular(12),
                              onTap: () => QuickTileSwitcher.show(
                                context,
                                current: AppDestination.hub,
                                onSelect: onSelectDestination,
                                features: features,
                                bagCount: store.bagCount,
                                reuseBadge: reuseBadge,
                                volunteerBadge: volunteerBadge,
                              ),
                              child: Container(
                                width: 34,
                                height: 34,
                                decoration: BoxDecoration(
                                  color: const Color(0xFFFFF8F1),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: DZoneTheme.gold),
                                ),
                                child: const Icon(Icons.apps_rounded, size: 18, color: DZoneTheme.ink),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        // Curved-edge bubble pill rail matching web Navbar worlds strip
                        SizedBox(
                          height: 40,
                          child: ListView(
                            scrollDirection: Axis.horizontal,
                            physics: const BouncingScrollPhysics(),
                            children: [
                              AtelierBubblePill(
                                label: 'Shop',
                                icon: Icons.grid_view_rounded,
                                active: true,
                                accent: DZoneTheme.crimson,
                                darkAccent: DZoneTheme.wine,
                                softBg: const Color(0xFFFBEAD9),
                                softBorder: DZoneTheme.gold,
                                onTap: () => onSelectDestination(AppDestination.marketplace),
                              ),
                              const SizedBox(width: 8),
                              AtelierBubblePill(
                                label: 'Kirana',
                                icon: Icons.shopping_basket_rounded,
                                active: false,
                                accent: DZoneTheme.emerald,
                                darkAccent: const Color(0xFF065F46),
                                softBg: const Color(0xFFEBF7F1),
                                softBorder: const Color(0xFF9AD4BA),
                                onTap: () => onSelectDestination(AppDestination.groceries),
                              ),
                              const SizedBox(width: 8),
                              AtelierBubblePill(
                                label: 'Services',
                                icon: Icons.handyman_rounded,
                                active: false,
                                locked: features.isDestinationComingSoon(AppDestination.services),
                                accent: DZoneTheme.sapphire,
                                darkAccent: const Color(0xFF1E3A8A),
                                softBg: const Color(0xFFEEF4FF),
                                softBorder: const Color(0xFFBDD3FA),
                                onTap: () => onSelectDestination(AppDestination.services),
                              ),
                              const SizedBox(width: 8),
                              AtelierBubblePill(
                                label: 'ReUse',
                                icon: Icons.sell_rounded,
                                active: false,
                                accent: const Color(0xFF0F766E),
                                darkAccent: const Color(0xFF115E59),
                                softBg: const Color(0xFFEBF7F6),
                                softBorder: const Color(0xFF99D6CE),
                                onTap: () => onSelectDestination(AppDestination.reuse),
                              ),
                              const SizedBox(width: 8),
                              AtelierBubblePill(
                                label: 'Care',
                                icon: Icons.volunteer_activism_rounded,
                                active: false,
                                locked: features.isDestinationComingSoon(AppDestination.volunteer),
                                accent: DZoneTheme.crimson,
                                darkAccent: DZoneTheme.wine,
                                softBg: const Color(0xFFFCE8EE),
                                softBorder: const Color(0xFFE5B2C1),
                                onTap: () => onSelectDestination(AppDestination.volunteer),
                              ),
                              const SizedBox(width: 8),
                              AtelierBubblePill(
                                label: 'Compare',
                                icon: Icons.show_chart_rounded,
                                active: false,
                                accent: const Color(0xFF9F2089),
                                darkAccent: DZoneTheme.wine,
                                softBg: const Color(0xFFFDF2FA),
                                softBorder: const Color(0xFFE7BEE0),
                                badge: '10',
                                onTap: () => onSelectDestination(AppDestination.priceCompare),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // Divine Ruby-Gold Welcome Banner
                SliverToBoxAdapter(
                  child: Container(
                    margin: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [DZoneTheme.ink, Color(0xFF4A101D), DZoneTheme.wine],
                      ),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.45), width: 1.1),
                      boxShadow: [
                        BoxShadow(
                          color: DZoneTheme.wine.withValues(alpha: 0.24),
                          blurRadius: 18,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.location_on_rounded, size: 13, color: DZoneTheme.gold),
                            const SizedBox(width: 4),
                            Expanded(
                              child: Text(
                                cityText.toUpperCase(),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: DZoneTheme.gold,
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 1.1,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(99),
                                border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.4)),
                              ),
                              child: const Text(
                                'ATELIER BAZAAR',
                                style: TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.w700,
                                  color: Color(0xFFFCE7CA),
                                  letterSpacing: 0.8,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          'Namaste, $name',
                          style: const TextStyle(
                            color: DZoneTheme.paper,
                            fontSize: 28,
                            fontWeight: FontWeight.w600,
                            fontFamily: 'serif',
                            height: 1.08,
                          ),
                        ),
                        const SizedBox(height: 5),
                        const Text(
                          'Shop curated goods, fresh kirana, hot meals, verified home pros, pre-owned exchange & community care — all in one place.',
                          style: TextStyle(color: Color(0xFFF2DFC7), fontSize: 12, height: 1.38),
                        ),
                      ],
                    ),
                  ),
                ),

                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  sliver: SliverToBoxAdapter(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Explore D-Zone Worlds',
                          style: TextStyle(
                            fontFamily: 'serif',
                            fontSize: 20,
                            fontWeight: FontWeight.w700,
                            color: DZoneTheme.ink,
                          ),
                        ),
                        TextButton.icon(
                          style: TextButton.styleFrom(foregroundColor: DZoneTheme.crimson),
                          onPressed: () => QuickTileSwitcher.show(
                            context,
                            current: AppDestination.hub,
                            onSelect: onSelectDestination,
                            features: features,
                            bagCount: store.bagCount,
                            reuseBadge: reuseBadge,
                            volunteerBadge: volunteerBadge,
                          ),
                          icon: const Icon(Icons.apps_rounded, size: 16),
                          label: const Text('All Tiles', style: TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ),
                  ),
                ),

                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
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

                // Isolated Community Notice Card
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
                  sliver: SliverToBoxAdapter(
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFFBF6),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: DZoneTheme.border),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(
                              color: const Color(0xFFEBF7F6),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFF99D6CE)),
                            ),
                            child: const Icon(Icons.verified_user_rounded, color: Color(0xFF0F766E)),
                          ),
                          const SizedBox(width: 12),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Isolated Community Hubs',
                                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                                ),
                                SizedBox(height: 2),
                                Text(
                                  'ReUse Market and Care Hub run separately from your shopping bag, checkout & orders.',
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

                // Bottom Shortcuts
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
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
                            label: store.isSignedIn ? 'Account & Studio' : 'Sign In / Join',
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
      ),
    );
  }
}

class _HubTile {
  final String indexCode;
  final String title;
  final String subtitle;
  final String badgeText;
  final bool highlightBadge;
  final bool isLocked;
  final IconData icon;
  final List<Color> colors;
  final Color softBg;
  final Color borderColor;
  final AppDestination dest;

  const _HubTile({
    required this.indexCode,
    required this.title,
    required this.subtitle,
    required this.badgeText,
    this.highlightBadge = false,
    this.isLocked = false,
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
    final locked = tile.isLocked;
    final effectiveBorder = locked ? const Color(0xFFD97706) : tile.borderColor;
    final effectiveBg = locked ? const Color(0xFFFFF8EC) : tile.softBg;

    return Material(
      color: effectiveBg,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Stack(
          children: [
            if (locked)
              const Positioned.fill(
                child: CustomPaint(
                  painter: ChainLinksPainter(
                    color: Color(0x40B45309),
                    strokeWidth: 2.0,
                  ),
                ),
              ),
            Container(
              padding: const EdgeInsets.all(13),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: effectiveBorder,
                  width: locked ? 1.5 : 1.1,
                ),
                boxShadow: [
                  BoxShadow(
                    color: locked
                        ? const Color(0xFFD97706).withValues(alpha: 0.16)
                        : tile.colors.first.withValues(alpha: 0.08),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: locked
                                    ? const [Color(0xFF92400E), Color(0xFF78350F)]
                                    : tile.colors,
                              ),
                              borderRadius: BorderRadius.circular(13),
                              border: Border.all(
                                color: locked
                                    ? const Color(0xFFFCD34D)
                                    : DZoneTheme.gold.withValues(alpha: 0.5),
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color: (locked ? const Color(0xFFB45309) : tile.colors.first)
                                      .withValues(alpha: 0.25),
                                  blurRadius: 8,
                                  offset: const Offset(0, 3),
                                ),
                              ],
                            ),
                            child: Icon(
                              tile.icon,
                              color: locked
                                  ? const Color(0xFFFEF3C7)
                                  : const Color(0xFFFCE7CA),
                              size: 21,
                            ),
                          ),
                          if (locked)
                            Positioned(
                              right: -5,
                              bottom: -5,
                              child: Container(
                                padding: const EdgeInsets.all(3),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF271215),
                                  shape: BoxShape.circle,
                                  border: Border.all(color: const Color(0xFFFCD34D), width: 1.4),
                                ),
                                child: const Icon(
                                  Icons.lock_rounded,
                                  size: 10,
                                  color: Color(0xFFFCD34D),
                                ),
                              ),
                            ),
                        ],
                      ),
                      if (locked)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7.5, vertical: 3.5),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [Color(0xFFB45309), Color(0xFFD97706)],
                            ),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(color: const Color(0xFFFCD34D), width: 1.0),
                            boxShadow: [
                              BoxShadow(
                                color: const Color(0xFFD97706).withValues(alpha: 0.4),
                                blurRadius: 8,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.lock_rounded, size: 9.5, color: Color(0xFFFFFBEB)),
                              SizedBox(width: 3),
                              Text(
                                'SOON',
                                style: TextStyle(
                                  fontSize: 8.8,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: 0.5,
                                  color: Color(0xFFFFFBEB),
                                ),
                              ),
                            ],
                          ),
                        )
                      else
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                          decoration: BoxDecoration(
                            color: tile.highlightBadge
                                ? tile.colors.first
                                : const Color(0xFFFFFBF6),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(color: tile.borderColor),
                          ),
                          child: Text(
                            tile.badgeText,
                            style: TextStyle(
                              fontSize: 9.2,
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
                        '${tile.indexCode} · ${tile.title}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'serif',
                          fontSize: 15.5,
                          fontWeight: FontWeight.w700,
                          color: locked ? const Color(0xFF78350F) : DZoneTheme.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        locked ? 'Locked · Launching soon' : tile.subtitle,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 10.8,
                          color: locked ? const Color(0xFF92400E) : DZoneTheme.muted,
                          fontWeight: locked ? FontWeight.w600 : FontWeight.w400,
                          height: 1.25,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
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
      color: const Color(0xFFFFFBF6),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 13, horizontal: 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: DZoneTheme.gold),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 17, color: color),
              const SizedBox(width: 7),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: color),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
