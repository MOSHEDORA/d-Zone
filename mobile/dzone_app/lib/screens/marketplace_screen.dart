import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/dzone_models.dart';
import '../services/affiliate_catalog.dart';
import '../services/app_store.dart';
import '../services/outfit_advisor.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import 'in_app_store_webview.dart';
import 'price_intelligence_screen.dart';
import 'trial_room_screen.dart';

class MarketplaceScreen extends StatefulWidget {
  final AppStore store;
  final VoidCallback onOpenAccount;
  final VoidCallback onOpenBag;
  final VoidCallback onOpenServices;

  const MarketplaceScreen({
    super.key,
    required this.store,
    required this.onOpenAccount,
    required this.onOpenBag,
    required this.onOpenServices,
  });

  @override
  State<MarketplaceScreen> createState() => _MarketplaceScreenState();
}

class _MarketplaceScreenState extends State<MarketplaceScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  bool _editingLocation = false;
  final TextEditingController _locCtrl = TextEditingController();
  Timer? _heroTimer;
  int _heroSlideIndex = 0;

  @override
  void initState() {
    super.initState();
    _heroTimer = Timer.periodic(const Duration(milliseconds: 4500), (_) {
      if (!mounted) return;
      setState(() => _heroSlideIndex++);
    });
  }

  @override
  void dispose() {
    _heroTimer?.cancel();
    _searchCtrl.dispose();
    _locCtrl.dispose();
    super.dispose();
  }

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(msg, style: const TextStyle(fontSize: 12.5)),
          behavior: SnackBarBehavior.floating,
          backgroundColor: DZoneTheme.ink,
          duration: const Duration(seconds: 2),
        ),
      );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    final palette = DZoneTheme.paletteForSection(s.activeSection);
    final isQuickOnly = s.activeSection == StorefrontSection.food || s.activeSection == StorefrontSection.groceries;
    final products = s.filteredProducts;
    final primaryCoupon = s.coupons.isNotEmpty ? s.coupons.first : null;
    final secondaryCoupon = s.coupons.length > 1 ? s.coupons[1] : null;
    final screenW = MediaQuery.sizeOf(context).width;
    final gridCols = screenW >= 900 ? 5 : screenW >= 600 ? 3 : 2;

    final categoryNames = <String>[
      'All',
      ...s.sectionProducts.map((p) => p.category).toSet(),
    ];

    final heroAsset = switch (s.activeSection) {
      StorefrontSection.groceries => 'assets/images/hero_groceries.jpg',
      StorefrontSection.pharmacy => 'assets/images/hero_pharmacy.jpg',
      StorefrontSection.food => 'assets/images/hero_food.jpg',
      StorefrontSection.marketplace => 'assets/images/hero_marketplace.jpg',
    };
    final indexCode = switch (s.activeSection) {
      StorefrontSection.groceries => '02 · GROCERIES & KIRANA',
      StorefrontSection.pharmacy => '03 · HEALTH & PHARMACY',
      StorefrontSection.food => '04 · FOOD & DINING',
      StorefrontSection.marketplace => '01 · MARKETPLACE',
    };
    final headline = switch (s.activeSection) {
      StorefrontSection.groceries => 'Daily pantry staples,\npacked fresh nearby.',
      StorefrontSection.pharmacy => 'Trusted care & wellness,\ndelivered today.',
      StorefrontSection.food => 'Hot local kitchens,\nstraight to your table.',
      StorefrontSection.marketplace => 'Curated goods,\ndispatched from your city.',
    };
    final heroCaption = switch (s.activeSection) {
      StorefrontSection.groceries => 'Neighborhood Kirana · 15–45 mins',
      StorefrontSection.pharmacy => 'Licensed Pharmacies · 1–2 hrs',
      StorefrontSection.food => 'Live Local Kitchens · 20–45 mins',
      StorefrontSection.marketplace => 'Verified Local & National Sellers',
    };

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: DZoneTheme.paper),
      child: Scaffold(
        backgroundColor: DZoneTheme.paper,
        body: RefreshIndicator(
          color: palette.accent,
          onRefresh: () => s.refreshAll(),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
            slivers: [
              // Atelier Bazaar Masthead + Editorial Hero + Unified Command Surface + Ticket Pass
              SliverToBoxAdapter(
                child: Container(
                  color: DZoneTheme.paper,
                  padding: EdgeInsets.fromLTRB(
                    16,
                    MediaQuery.paddingOf(context).top + 10,
                    16,
                    12,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Row 1: Calm Editorial Masthead (Monogram + Brand + Wallet/Profile Chips)
                      Row(
                        children: [
                          Transform.rotate(
                            angle: 0.785398,
                            child: Container(
                              width: 16,
                              height: 16,
                              decoration: BoxDecoration(
                                border: Border.all(color: DZoneTheme.ink, width: 1.4),
                              ),
                              alignment: Alignment.center,
                              child: Container(
                                width: 6,
                                height: 6,
                                color: palette.accent,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          const Text(
                            'D-Zone',
                            style: TextStyle(
                              fontFamily: 'serif',
                              fontSize: 22,
                              fontWeight: FontWeight.w600,
                              letterSpacing: 0.6,
                              color: DZoneTheme.ink,
                            ),
                          ),
                          const Spacer(),
                          // Compact Wallet Pill
                          InkWell(
                            borderRadius: BorderRadius.circular(20),
                            onTap: widget.onOpenAccount,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: DZoneTheme.sand,
                                borderRadius: BorderRadius.circular(20),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.account_balance_wallet_outlined, size: 13, color: palette.accent),
                                  const SizedBox(width: 4),
                                  Text(
                                    formatINR(s.walletPoints),
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: DZoneTheme.ink,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          // Crisp Avatar Circle
                          InkWell(
                            borderRadius: BorderRadius.circular(20),
                            onTap: widget.onOpenAccount,
                            child: Container(
                              width: 32,
                              height: 32,
                              decoration: const BoxDecoration(
                                color: DZoneTheme.ink,
                                shape: BoxShape.circle,
                              ),
                              alignment: Alignment.center,
                              child: s.isSignedIn && (s.user?.displayName.isNotEmpty ?? false)
                                  ? Text(
                                      s.user!.displayName.substring(0, 1).toUpperCase(),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 12.5,
                                        color: DZoneTheme.paper,
                                      ),
                                    )
                                  : const Icon(Icons.person_outline, size: 16, color: DZoneTheme.paper),
                            ),
                          ),
                        ],
                      ),

                      const SizedBox(height: 12),

                      // Row 2: Highlighted Curved-Edge Rectangle Headings with Live Bubble Animations
                      SizedBox(
                        height: 44,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          physics: const BouncingScrollPhysics(),
                          children: [
                            _WorldRailTab(
                              label: 'Shop',
                              icon: Icons.grid_view_rounded,
                              active: s.activeSection == StorefrontSection.marketplace,
                              accent: DZoneTheme.crimson,
                              darkAccent: DZoneTheme.wine,
                              softBg: const Color(0xFFFBEAD9),
                              softBorder: DZoneTheme.gold,
                              onTap: () => s.setSection(StorefrontSection.marketplace),
                            ),
                            _WorldRailTab(
                              label: 'Kirana',
                              icon: Icons.shopping_basket_rounded,
                              active: s.activeSection == StorefrontSection.groceries,
                              accent: DZoneTheme.emerald,
                              darkAccent: const Color(0xFF065F46),
                              softBg: const Color(0xFFEBF7F1),
                              softBorder: const Color(0xFF9AD4BA),
                              onTap: () => s.setSection(StorefrontSection.groceries),
                            ),
                            _WorldRailTab(
                              label: 'Pharmacy',
                              icon: Icons.medication_rounded,
                              active: s.activeSection == StorefrontSection.pharmacy,
                              accent: const Color(0xFFB81D4E),
                              darkAccent: DZoneTheme.wine,
                              softBg: const Color(0xFFFCE8EE),
                              softBorder: const Color(0xFFE5B2C1),
                              onTap: () => s.setSection(StorefrontSection.pharmacy),
                            ),
                            _WorldRailTab(
                              label: 'Food',
                              icon: Icons.restaurant_rounded,
                              active: s.activeSection == StorefrontSection.food,
                              accent: DZoneTheme.orange,
                              darkAccent: const Color(0xFF8A2C0A),
                              softBg: const Color(0xFFFDEEE2),
                              softBorder: const Color(0xFFE8BC96),
                              onTap: () => s.setSection(StorefrontSection.food),
                            ),
                            _WorldRailTab(
                              label: 'Services',
                              icon: Icons.handyman_rounded,
                              active: false,
                              accent: DZoneTheme.sapphire,
                              darkAccent: const Color(0xFF1E3A8A),
                              softBg: const Color(0xFFEEF4FF),
                              softBorder: const Color(0xFFBDD3FA),
                              onTap: widget.onOpenServices,
                            ),
                          ],
                        ),
                      ),

                      const SizedBox(height: 14),

                      // Row 3: Editorial Hero Headline + Bubble-Highlighted Curved-Rectangle Index Badge
                      _BubbleHeroBadge(
                        label: indexCode,
                        accent: palette.accent,
                        darkAccent: palette.accentDark,
                      ),
                      const SizedBox(height: 8),
                      Text(
                        headline,
                        style: const TextStyle(
                          fontFamily: 'serif',
                          fontSize: 29,
                          height: 1.06,
                          fontWeight: FontWeight.w600,
                          letterSpacing: -0.4,
                          color: DZoneTheme.ink,
                        ),
                      ),

                      const SizedBox(height: 12),

                      // Row 4: Latest & Best-Offer Product Spotlight Banner Carousel
                      Builder(
                        builder: (context) {
                          bool isExt(Product p) =>
                              p.sellerId == '__affiliate_partner__' || p.sellerId == '__online_brand_catalog__';
                          final own = s.sectionProducts
                              .where((p) => !isExt(p) && (p.imageUrl.isNotEmpty || p.imageUrls.isNotEmpty))
                              .toList();
                          final slides = <({
                            String badge,
                            Color badgeColor,
                            String eyebrow,
                            String title,
                            String imageUrl,
                            double price,
                            double mrp,
                            int disc,
                            Product? product,
                            String? affiliateUrl,
                          })>[];
                          final usedIds = <String>{};

                          final bestOffers = [...own]
                            ..sort((a, b) => b.discountPercent.compareTo(a.discountPercent));
                          for (final p in bestOffers.where((p) => p.discountPercent >= 10).take(3)) {
                            if (usedIds.add(p.productId)) {
                              slides.add((
                                badge: 'HOT OFFER · -${p.discountPercent}%',
                                badgeColor: DZoneTheme.crimson,
                                eyebrow: '${p.brand.isNotEmpty ? p.brand : 'D-Zone'} · Best Offer',
                                title: p.title,
                                imageUrl: p.imageUrls.isNotEmpty ? p.imageUrls.first : p.imageUrl,
                                price: p.price,
                                mrp: p.mrp,
                                disc: p.discountPercent,
                                product: p,
                                affiliateUrl: null,
                              ));
                            }
                          }
                          for (final p in own) {
                            if (slides.length >= 6) break;
                            if (usedIds.add(p.productId)) {
                              slides.add((
                                badge: p.discountPercent >= 15 ? 'NEW · -${p.discountPercent}% OFF' : 'NEW ARRIVAL',
                                badgeColor: const Color(0xFFB45309),
                                eyebrow: '${p.brand.isNotEmpty ? p.brand : 'D-Zone'} · Latest Arrival',
                                title: p.title,
                                imageUrl: p.imageUrls.isNotEmpty ? p.imageUrls.first : p.imageUrl,
                                price: p.price,
                                mrp: p.mrp,
                                disc: p.discountPercent,
                                product: p,
                                affiliateUrl: null,
                              ));
                            }
                          }
                          if (slides.length < 6) {
                            final partnerOffers = [...s.affiliateCatalog]
                              ..removeWhere((a) => a.imageUrl.isEmpty || a.lowestPartnerPrice <= 0)
                              ..sort((a, b) => b.discountPercent.compareTo(a.discountPercent));
                            for (final aff in partnerOffers) {
                              if (slides.length >= 6) break;
                              final bestName = aff.lowestPartnerName;
                              final bestStore = bestName.toLowerCase();
                              final targetUrl = bestStore.contains('meesho')
                                  ? aff.meeshoUrlFor(baseUrl: s.api.baseUrl)
                                  : bestStore.contains('flipkart')
                                      ? aff.flipkartUrlFor(baseUrl: s.api.baseUrl)
                                      : aff.amazonUrlFor(baseUrl: s.api.baseUrl);
                              slides.add((
                                badge: aff.discountPercent >= 10
                                    ? 'DEAL · -${aff.discountPercent}% OFF'
                                    : 'PARTNER DEAL',
                                badgeColor: bestStore.contains('meesho')
                                    ? const Color(0xFF9F2089)
                                    : bestStore.contains('flipkart')
                                        ? const Color(0xFF1D4ED8)
                                        : const Color(0xFFB45309),
                                eyebrow: '${aff.brand} · Best on $bestName',
                                title: aff.title,
                                imageUrl: aff.imageUrl,
                                price: aff.lowestPartnerPrice.toDouble(),
                                mrp: aff.mrp.toDouble(),
                                disc: aff.discountPercent,
                                product: null,
                                affiliateUrl: targetUrl,
                              ));
                            }
                          }

                          if (slides.isEmpty) {
                            return ClipRRect(
                              borderRadius: BorderRadius.circular(18),
                              child: AspectRatio(
                                aspectRatio: 16 / 9,
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    Image.asset(heroAsset, fit: BoxFit.cover),
                                    DecoratedBox(
                                      decoration: BoxDecoration(
                                        gradient: LinearGradient(
                                          begin: Alignment.topCenter,
                                          end: Alignment.bottomCenter,
                                          colors: [Colors.transparent, DZoneTheme.ink.withValues(alpha: 0.72)],
                                        ),
                                      ),
                                    ),
                                    Positioned(
                                      left: 14,
                                      right: 14,
                                      bottom: 12,
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            heroCaption.toUpperCase(),
                                            style: const TextStyle(fontSize: 9.5, letterSpacing: 1.2, fontWeight: FontWeight.w600, color: Color(0xFFE8D5B0)),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            s.quickCount > 0
                                                ? '${s.quickCount} instant items ready nearby'
                                                : '${products.length} curated items in live stock',
                                            style: const TextStyle(fontFamily: 'serif', fontSize: 18, fontWeight: FontWeight.w600, color: DZoneTheme.paper),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          }

                          final activeIdx = _heroSlideIndex % slides.length;
                          final slide = slides[activeIdx];
                          return GestureDetector(
                            onTap: () {
                              if (slide.product != null) {
                                _openProductSheet(slide.product!, palette);
                              } else if (slide.affiliateUrl != null) {
                                openInAppStoreWebView(context, url: slide.affiliateUrl!, storeLabel: slide.badge);
                              }
                            },
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(18),
                              child: AspectRatio(
                                aspectRatio: 16 / 9,
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    AnimatedSwitcher(
                                      duration: const Duration(milliseconds: 450),
                                      child: DZoneImage(
                                        key: ValueKey(slide.imageUrl + slide.title),
                                        imageUrl: slide.imageUrl,
                                        baseUrl: s.api.baseUrl,
                                        fit: BoxFit.cover,
                                      ),
                                    ),
                                    DecoratedBox(
                                      decoration: BoxDecoration(
                                        gradient: LinearGradient(
                                          begin: Alignment.topCenter,
                                          end: Alignment.bottomCenter,
                                          colors: [
                                            Colors.black.withValues(alpha: 0.12),
                                            DZoneTheme.ink.withValues(alpha: 0.84),
                                          ],
                                        ),
                                      ),
                                    ),
                                    Positioned(
                                      top: 10,
                                      left: 12,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                        decoration: BoxDecoration(
                                          color: slide.badgeColor,
                                          borderRadius: BorderRadius.circular(99),
                                        ),
                                        child: Text(
                                          slide.badge,
                                          style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w800, letterSpacing: 0.6),
                                        ),
                                      ),
                                    ),
                                    if (slides.length > 1)
                                      Positioned(
                                        top: 8,
                                        right: 8,
                                        child: Row(
                                          children: [
                                            InkWell(
                                              onTap: () => setState(() => _heroSlideIndex = (_heroSlideIndex - 1 + slides.length) % slides.length),
                                              child: Container(
                                                width: 26,
                                                height: 26,
                                                decoration: BoxDecoration(color: Colors.black45, shape: BoxShape.circle),
                                                child: const Icon(Icons.chevron_left, color: Colors.white, size: 17),
                                              ),
                                            ),
                                            const SizedBox(width: 4),
                                            InkWell(
                                              onTap: () => setState(() => _heroSlideIndex = (_heroSlideIndex + 1) % slides.length),
                                              child: Container(
                                                width: 26,
                                                height: 26,
                                                decoration: BoxDecoration(color: Colors.black45, shape: BoxShape.circle),
                                                child: const Icon(Icons.chevron_right, color: Colors.white, size: 17),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    Positioned(
                                      left: 14,
                                      right: 14,
                                      bottom: 12,
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            slide.eyebrow.toUpperCase(),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(fontSize: 9.5, letterSpacing: 1.1, fontWeight: FontWeight.w700, color: Color(0xFFE8D5B0)),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            slide.title,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(fontFamily: 'serif', fontSize: 17.5, fontWeight: FontWeight.w600, color: DZoneTheme.paper),
                                          ),
                                          const SizedBox(height: 4),
                                          Row(
                                            children: [
                                              Text(
                                                formatINR(slide.price),
                                                style: const TextStyle(color: Colors.white, fontSize: 14, fontWeight: FontWeight.w800),
                                              ),
                                              if (slide.mrp > slide.price) ...[
                                                const SizedBox(width: 6),
                                                Text(
                                                  formatINR(slide.mrp),
                                                  style: const TextStyle(
                                                    color: Color(0xFFD6CEC2),
                                                    fontSize: 11,
                                                    decoration: TextDecoration.lineThrough,
                                                  ),
                                                ),
                                              ],
                                              const Spacer(),
                                              Row(
                                                children: List.generate(
                                                  slides.length,
                                                  (i) => Container(
                                                    width: i == activeIdx ? 14 : 5,
                                                    height: 5,
                                                    margin: const EdgeInsets.only(left: 3),
                                                    decoration: BoxDecoration(
                                                      color: i == activeIdx ? DZoneTheme.gold : Colors.white38,
                                                      borderRadius: BorderRadius.circular(99),
                                                    ),
                                                  ),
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
                            ),
                          );
                        },
                      ),

                      const SizedBox(height: 12),

                      // Row 5: Unified Command Deck (Segmented Speed Toggle + Location + Search)
                      Container(
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: DZoneTheme.border),
                          boxShadow: [
                            BoxShadow(
                              color: DZoneTheme.ink.withValues(alpha: 0.05),
                              blurRadius: 16,
                              offset: const Offset(0, 6),
                            ),
                          ],
                        ),
                        clipBehavior: Clip.antiAlias,
                        child: Column(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                              decoration: const BoxDecoration(
                                color: Color(0xFFFCFAF6),
                                border: Border(bottom: BorderSide(color: Color(0xFFEAE3D8))),
                              ),
                              child: Row(
                                children: [
                                  // Mechanical Segmented Speed Switch
                                  Container(
                                    padding: const EdgeInsets.all(2),
                                    decoration: BoxDecoration(
                                      color: DZoneTheme.sand,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        _SpeedSegment(
                                          label: 'Quick',
                                          count: s.quickCount,
                                          icon: Icons.bolt_rounded,
                                          active: isQuickOnly || s.isQuickDeliveryTab,
                                          activeBg: palette.accent,
                                          onTap: () {
                                            HapticFeedback.selectionClick();
                                            s.setQuickTab(true);
                                          },
                                        ),
                                        if (!isQuickOnly)
                                          _SpeedSegment(
                                            label: 'Standard',
                                            count: s.normalCount,
                                            icon: Icons.local_shipping_outlined,
                                            active: !s.isQuickDeliveryTab,
                                            activeBg: DZoneTheme.ink,
                                            onTap: () {
                                              HapticFeedback.selectionClick();
                                              s.setQuickTab(false);
                                            },
                                          ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  // Inline Delivery Location Trigger
                                  Expanded(
                                    child: InkWell(
                                      borderRadius: BorderRadius.circular(8),
                                      onTap: () {
                                        setState(() {
                                          _editingLocation = !_editingLocation;
                                          _locCtrl.text = s.location.postalCode.isNotEmpty
                                              ? s.location.postalCode
                                              : s.location.city;
                                        });
                                      },
                                      child: Padding(
                                        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
                                        child: Row(
                                          mainAxisAlignment: MainAxisAlignment.end,
                                          children: [
                                            Icon(Icons.location_on_outlined, size: 14, color: palette.accent),
                                            const SizedBox(width: 2),
                                            Flexible(
                                              child: Text(
                                                s.location.displayLabel,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontSize: 11.5,
                                                  fontWeight: FontWeight.w700,
                                                  color: DZoneTheme.ink,
                                                ),
                                              ),
                                            ),
                                            Icon(
                                              _editingLocation ? Icons.keyboard_arrow_up : Icons.keyboard_arrow_down,
                                              size: 14,
                                              color: DZoneTheme.muted,
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),

                            if (_editingLocation)
                              Container(
                                padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                                color: DZoneTheme.paper,
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: TextField(
                                        controller: _locCtrl,
                                        keyboardType: TextInputType.text,
                                        decoration: const InputDecoration(
                                          hintText: 'Enter City or 6-digit PIN',
                                          isDense: true,
                                          prefixIcon: Icon(Icons.location_on_outlined, size: 17),
                                        ),
                                        onSubmitted: (val) async {
                                          await s.setManualLocation(val);
                                          if (mounted) setState(() => _editingLocation = false);
                                        },
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    FilledButton.icon(
                                      style: FilledButton.styleFrom(
                                        backgroundColor: palette.accent,
                                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                      ),
                                      onPressed: s.locatingGps
                                          ? null
                                          : () async {
                                              await s.autoDetectLocation();
                                              if (mounted) setState(() => _editingLocation = false);
                                            },
                                      icon: s.locatingGps
                                          ? const SizedBox(
                                              width: 13,
                                              height: 13,
                                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                                            )
                                          : const Icon(Icons.my_location, size: 14),
                                      label: const Text('GPS', style: TextStyle(fontSize: 11.5)),
                                    ),
                                  ],
                                ),
                              ),

                            // Search Input Row
                            TextField(
                              controller: _searchCtrl,
                              onChanged: s.setSearchQuery,
                              textInputAction: TextInputAction.search,
                              decoration: InputDecoration(
                                border: InputBorder.none,
                                enabledBorder: InputBorder.none,
                                focusedBorder: InputBorder.none,
                                filled: false,
                                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                                hintText: s.activeSection == StorefrontSection.food
                                    ? 'Search biryani, pizza, meals...'
                                    : s.activeSection == StorefrontSection.groceries
                                        ? 'Search atta, oil, dairy, snacks...'
                                        : s.activeSection == StorefrontSection.pharmacy
                                            ? 'Search medicines, wellness...'
                                            : 'Search apparel, audio, mobiles, PIN...',
                                hintStyle: const TextStyle(fontSize: 13, color: Color(0xFF7A7167)),
                                prefixIcon: const Icon(Icons.search_rounded, size: 20, color: DZoneTheme.muted),
                                suffixIcon: s.searchQuery.isNotEmpty
                                    ? IconButton(
                                        icon: const Icon(Icons.close, size: 17),
                                        onPressed: () {
                                          _searchCtrl.clear();
                                          s.setSearchQuery('');
                                        },
                                      )
                                    : null,
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Row 6: Horizontal Perforated Coupon Pass Scroller (Replaces JioMart '+' Bento)
                      if (primaryCoupon != null) ...[
                        const SizedBox(height: 12),
                        SizedBox(
                          height: 62,
                          child: ListView(
                            scrollDirection: Axis.horizontal,
                            physics: const BouncingScrollPhysics(),
                            children: [
                              _TicketStubCard(
                                eyebrow: 'PRIVILEGE PASS',
                                code: primaryCoupon.code,
                                title: primaryCoupon.title,
                                accent: palette.accent,
                                onTap: () {
                                  Clipboard.setData(ClipboardData(text: primaryCoupon.code));
                                  _toast('Copied coupon ${primaryCoupon.code}');
                                },
                              ),
                              const SizedBox(width: 10),
                              _TicketStubCard(
                                eyebrow: secondaryCoupon != null ? 'BONUS OFFER' : 'REWARDS TIER',
                                code: secondaryCoupon?.code ?? formatINR(s.walletPoints),
                                title: secondaryCoupon?.title ?? '+2% Points Ready',
                                accent: DZoneTheme.ink,
                                onTap: () {
                                  if (secondaryCoupon != null) {
                                    Clipboard.setData(ClipboardData(text: secondaryCoupon.code));
                                    _toast('Copied coupon ${secondaryCoupon.code}');
                                  } else {
                                    widget.onOpenAccount();
                                  }
                                },
                              ),
                            ],
                          ),
                        ),
                      ],

                      // Atelier Quick Tools: Virtual Trial Room & Buyhatke Price Intelligence
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: FilledButton.icon(
                              style: FilledButton.styleFrom(
                                backgroundColor: DZoneTheme.ink,
                                foregroundColor: DZoneTheme.paper,
                                minimumSize: const Size.fromHeight(40),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              ),
                              onPressed: () => Navigator.of(context).push(
                                MaterialPageRoute<void>(builder: (_) => TrialRoomScreen(store: s)),
                              ),
                              icon: const Icon(Icons.checkroom_outlined, size: 16, color: DZoneTheme.gold),
                              label: const Text('Trial Room', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                backgroundColor: Colors.white,
                                foregroundColor: DZoneTheme.ink,
                                side: const BorderSide(color: DZoneTheme.border),
                                minimumSize: const Size.fromHeight(40),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              ),
                              onPressed: () => Navigator.of(context).push(
                                MaterialPageRoute<void>(
                                  builder: (_) => PriceIntelligenceScreen(
                                    baseUrl: s.api.baseUrl,
                                    internalProducts: s.products,
                                    initialCatalog: s.affiliateCatalog,
                                  ),
                                ),
                              ),
                              icon: const Icon(Icons.show_chart_rounded, size: 16, color: DZoneTheme.emerald),
                              label: const Text('Price Tracker', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                            ),
                          ),
                        ],
                      ),

                      // Row 7: Clean Numbered Department Index Strip
                      if (categoryNames.length > 1) ...[
                        const SizedBox(height: 12),
                        SizedBox(
                          height: 30,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: categoryNames.length,
                            separatorBuilder: (_, __) => const SizedBox(width: 14),
                            itemBuilder: (_, idx) {
                              final cat = categoryNames[idx];
                              final selected = s.activeCategory == cat;
                              return GestureDetector(
                                onTap: () => s.setCategory(cat),
                                child: Container(
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    border: Border(
                                      bottom: BorderSide(
                                        color: selected ? palette.accent : Colors.transparent,
                                        width: 2,
                                      ),
                                    ),
                                  ),
                                  child: Text(
                                    '${idx.toString().padLeft(2, '0')}  $cat',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: selected ? FontWeight.w800 : FontWeight.w500,
                                      color: selected ? DZoneTheme.ink : DZoneTheme.muted,
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),

              // Section Header
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 14, 14, 8),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          isQuickOnly || s.isQuickDeliveryTab
                              ? 'Quick Delivery Near You (${products.length})'
                              : 'Normal Delivery (${products.length})',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: DZoneTheme.ink,
                          ),
                        ),
                      ),
                      if (s.loadingCatalog)
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2, color: palette.accent),
                          ),
                        ),
                      PopupMenuButton<String>(
                        tooltip: 'Sort',
                        onSelected: s.setSortKey,
                        itemBuilder: (_) => const [
                          PopupMenuItem(value: 'featured', child: Text('Featured')),
                          PopupMenuItem(value: 'price-asc', child: Text('Price: Low to High')),
                          PopupMenuItem(value: 'price-desc', child: Text('Price: High to Low')),
                          PopupMenuItem(value: 'discount-desc', child: Text('Biggest Discount')),
                        ],
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: DZoneTheme.border),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.sort_rounded, size: 15, color: DZoneTheme.ink),
                              SizedBox(width: 4),
                              Text('Sort', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Product Grid / Empty State
              if (s.loadingCatalog && products.isEmpty)
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  sliver: SliverGrid(
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: gridCols,
                      crossAxisSpacing: 10,
                      mainAxisSpacing: 10,
                      childAspectRatio: 0.68,
                    ),
                    delegate: SliverChildBuilderDelegate(
                      (_, __) => Container(
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: const Color(0xFFE4C5A3)),
                        ),
                      ),
                      childCount: 6,
                    ),
                  ),
                )
              else if (products.isEmpty)
                SliverToBoxAdapter(
                  child: Container(
                    margin: const EdgeInsets.fromLTRB(14, 6, 14, 24),
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: DZoneTheme.border),
                    ),
                    child: Column(
                      children: [
                        Icon(Icons.storefront_outlined, size: 42, color: palette.accent),
                        const SizedBox(height: 10),
                        const Text(
                          'No matching items right now',
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          s.errorMessage ??
                              'Pull down to sync live stock from D-Zone cloud. Products listed on the web app appear here automatically.',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 12.5, color: DZoneTheme.muted),
                        ),
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 8,
                          children: [
                            if (!isQuickOnly && s.isQuickDeliveryTab && s.normalCount > 0)
                              FilledButton.icon(
                                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.ink),
                                onPressed: () => s.setQuickTab(false),
                                icon: const Icon(Icons.local_shipping_outlined, size: 16),
                                label: Text('Normal (${s.normalCount})'),
                              ),
                            OutlinedButton.icon(
                              onPressed: () => s.refreshAll(),
                              icon: const Icon(Icons.refresh, size: 16),
                              label: const Text('Sync Now'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 24),
                  sliver: SliverGrid(
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: gridCols,
                      crossAxisSpacing: 10,
                      mainAxisSpacing: 10,
                      childAspectRatio: 0.65,
                    ),
                    delegate: SliverChildBuilderDelegate(
                      (_, idx) {
                        final p = products[idx];
                        return _ProductTile(
                          product: p,
                          baseUrl: s.api.baseUrl,
                          isQuick: s.isProductNearBuyer(p),
                          wishlisted: s.wishlistIds.contains(p.productId),
                          accent: palette.accent,
                          onTap: () => _openProductSheet(p, palette),
                          onToggleWish: () async {
                            if (!s.isSignedIn) {
                              widget.onOpenAccount();
                              return;
                            }
                            try {
                              await s.toggleWishlist(p.productId);
                            } catch (e) {
                              _toast(e.toString());
                            }
                          },
                          onQuickAdd: () async {
                            if (p.sellerId == '__affiliate_partner__' || p.sellerId == '__online_brand_catalog__') {
                              final url = p.attributes['affiliateUrl'] ?? p.attributes['amazonUrl'] ?? '';
                              final storeLabel = p.attributes['affiliateStore'] ?? p.storeName;
                              if (url.isNotEmpty) {
                                openInAppStoreWebView(context, url: url, storeLabel: storeLabel);
                              } else {
                                _openProductSheet(p, palette);
                              }
                              return;
                            }
                            if (p.isOutOfStock) {
                              _toast('This item is currently out of stock.');
                              return;
                            }
                            if (!s.isSignedIn) {
                              _toast('Sign in to add items to your synced bag');
                              widget.onOpenAccount();
                              return;
                            }
                            try {
                              await s.addToBag(p, p.sizes.first);
                              HapticFeedback.lightImpact();
                              _toast('Added "${p.title}" to Bag');
                            } catch (e) {
                              _toast(e.toString());
                            }
                          },
                        );
                      },
                      childCount: products.length,
                    ),
                  ),
                ),
              // Partner Price Comparison — Amazon & Flipkart Affiliate Showcase
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 10, 14, 18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'AMAZON · FLIPKART · MEESHO AFFILIATE',
                        style: TextStyle(
                          fontSize: 9.5,
                          letterSpacing: 1.4,
                          fontWeight: FontWeight.w700,
                          color: DZoneTheme.crimson,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Compare Prices Across Apps',
                            style: TextStyle(
                              fontFamily: 'serif',
                              fontSize: 19,
                              fontWeight: FontWeight.w600,
                              color: DZoneTheme.ink,
                            ),
                          ),
                          TextButton(
                            onPressed: () => Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => PriceIntelligenceScreen(
                                  baseUrl: s.api.baseUrl,
                                  internalProducts: s.products,
                                  initialCatalog: s.affiliateCatalog,
                                ),
                              ),
                            ),
                            child: const Text('All 10 Apps ↗', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.crimson)),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      SizedBox(
                        height: 244,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          physics: const BouncingScrollPhysics(),
                          itemCount: s.affiliateCatalog.length,
                          separatorBuilder: (_, __) => const SizedBox(width: 10),
                          itemBuilder: (_, idx) {
                            final aff = s.affiliateCatalog[idx];
                            final bestName = aff.lowestPartnerName;
                            final bestStore = bestName.toLowerCase();
                            final bestAmz = aff.amazonPrice <= aff.flipkartPrice;
                            return Container(
                              width: 224,
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: DZoneTheme.border),
                              ),
                              clipBehavior: Clip.antiAlias,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  SizedBox(
                                    height: 92,
                                    width: double.infinity,
                                    child: Stack(
                                      fit: StackFit.expand,
                                      children: [
                                        DZoneImage(
                                          imageUrl: aff.imageUrl,
                                          baseUrl: s.api.baseUrl,
                                          width: 224,
                                          height: 92,
                                        ),
                                        Positioned(
                                          top: 6,
                                          left: 6,
                                          child: Container(
                                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                            decoration: BoxDecoration(
                                              color: bestStore.contains('meesho')
                                                  ? const Color(0xFF9F2089)
                                                  : bestStore.contains('flipkart')
                                                      ? const Color(0xFF1D4ED8)
                                                      : const Color(0xFFB45309),
                                              borderRadius: BorderRadius.circular(10),
                                            ),
                                            child: Text(
                                              'Best: $bestName',
                                              style: const TextStyle(color: Colors.white, fontSize: 9, fontWeight: FontWeight.w700),
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.all(8),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          aff.brand.toUpperCase(),
                                          style: const TextStyle(fontSize: 9, color: DZoneTheme.muted, fontWeight: FontWeight.w700),
                                        ),
                                        Text(
                                          aff.title,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
                                        ),
                                        const SizedBox(height: 6),
                                        Row(
                                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                          children: [
                                            Text(
                                              'Amz ${formatINR(aff.amazonPrice)}',
                                              style: TextStyle(
                                                fontSize: 10,
                                                fontWeight: FontWeight.w700,
                                                color: bestAmz ? DZoneTheme.emerald : DZoneTheme.ink,
                                              ),
                                            ),
                                            Text(
                                              'Fk ${formatINR(aff.flipkartPrice)}',
                                              style: TextStyle(
                                                fontSize: 10,
                                                fontWeight: FontWeight.w700,
                                                color: !bestAmz ? DZoneTheme.emerald : DZoneTheme.ink,
                                              ),
                                            ),
                                            if (aff.meeshoPrice > 0)
                                              Text(
                                                'Me ${formatINR(aff.meeshoPrice)}',
                                                style: TextStyle(
                                                  fontSize: 10,
                                                  fontWeight: FontWeight.w700,
                                                  color: bestStore.contains('meesho') ? DZoneTheme.emerald : const Color(0xFF9F2089),
                                                ),
                                              ),
                                          ],
                                        ),
                                        const SizedBox(height: 8),
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Tooltip(
                                                message: aff.hasAmazonListing ? 'Open on Amazon' : 'Product not available on Amazon',
                                                child: OutlinedButton(
                                                  style: OutlinedButton.styleFrom(
                                                    padding: const EdgeInsets.symmetric(vertical: 4),
                                                    minimumSize: const Size(0, 30),
                                                    side: BorderSide(color: aff.hasAmazonListing ? const Color(0xFFFCD34D) : const Color(0xFFCBD5E1)),
                                                    backgroundColor: aff.hasAmazonListing ? const Color(0xFFFFFBEB) : const Color(0xFFF1F5F9),
                                                    disabledBackgroundColor: const Color(0xFFF1F5F9),
                                                  ),
                                                  onPressed: aff.hasAmazonListing
                                                      ? () => openInAppStoreWebView(
                                                            context,
                                                            url: aff.amazonUrlFor(baseUrl: s.api.baseUrl),
                                                            storeLabel: 'Amazon',
                                                          )
                                                      : null,
                                                  child: Text(
                                                    aff.hasAmazonListing ? 'Amz' : 'Amz N/A',
                                                    style: TextStyle(
                                                      fontSize: aff.hasAmazonListing ? 10 : 9,
                                                      color: aff.hasAmazonListing ? const Color(0xFF92400E) : const Color(0xFF94A3B8),
                                                      fontWeight: FontWeight.w700,
                                                    ),
                                                  ),
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 4),
                                            Expanded(
                                              child: Tooltip(
                                                message: aff.hasFlipkartListing ? 'Open on Flipkart' : 'Product not available on Flipkart',
                                                child: OutlinedButton(
                                                  style: OutlinedButton.styleFrom(
                                                    padding: const EdgeInsets.symmetric(vertical: 4),
                                                    minimumSize: const Size(0, 30),
                                                    side: BorderSide(color: aff.hasFlipkartListing ? const Color(0xFFBFDBFE) : const Color(0xFFCBD5E1)),
                                                    backgroundColor: aff.hasFlipkartListing ? const Color(0xFFEFF6FF) : const Color(0xFFF1F5F9),
                                                    disabledBackgroundColor: const Color(0xFFF1F5F9),
                                                  ),
                                                  onPressed: aff.hasFlipkartListing
                                                      ? () => openInAppStoreWebView(
                                                            context,
                                                            url: aff.flipkartUrlFor(baseUrl: s.api.baseUrl),
                                                            storeLabel: 'Flipkart',
                                                          )
                                                      : null,
                                                  child: Text(
                                                    aff.hasFlipkartListing ? 'Fk' : 'Fk N/A',
                                                    style: TextStyle(
                                                      fontSize: aff.hasFlipkartListing ? 10 : 9,
                                                      color: aff.hasFlipkartListing ? const Color(0xFF1E40AF) : const Color(0xFF94A3B8),
                                                      fontWeight: FontWeight.w700,
                                                    ),
                                                  ),
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 4),
                                            Expanded(
                                              child: Tooltip(
                                                message: aff.hasMeeshoListing ? 'Open on Meesho' : 'Product not available on Meesho',
                                                child: OutlinedButton(
                                                  style: OutlinedButton.styleFrom(
                                                    padding: const EdgeInsets.symmetric(vertical: 4),
                                                    minimumSize: const Size(0, 30),
                                                    side: BorderSide(color: aff.hasMeeshoListing ? const Color(0xFFFBCFE8) : const Color(0xFFCBD5E1)),
                                                    backgroundColor: aff.hasMeeshoListing ? const Color(0xFFFDF2F8) : const Color(0xFFF1F5F9),
                                                    disabledBackgroundColor: const Color(0xFFF1F5F9),
                                                  ),
                                                  onPressed: aff.hasMeeshoListing
                                                      ? () => openInAppStoreWebView(
                                                            context,
                                                            url: aff.meeshoUrlFor(baseUrl: s.api.baseUrl),
                                                            storeLabel: 'Meesho',
                                                          )
                                                      : null,
                                                  child: Text(
                                                    aff.hasMeeshoListing ? 'Meesho' : 'Me N/A',
                                                    style: TextStyle(
                                                      fontSize: aff.hasMeeshoListing ? 9.5 : 9,
                                                      color: aff.hasMeeshoListing ? const Color(0xFF9F2089) : const Color(0xFF94A3B8),
                                                      fontWeight: FontWeight.w700,
                                                    ),
                                                  ),
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (s.recommendedProducts.isNotEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(14, 16, 14, 24),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.auto_awesome_rounded, size: 17, color: palette.accent),
                            const SizedBox(width: 6),
                            const Expanded(
                              child: Text(
                                'Recommended for You',
                                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: DZoneTheme.ink),
                              ),
                            ),
                          ],
                        ),
                        if (s.recommendationReason.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 2, bottom: 10),
                            child: Text(
                              s.recommendationReason,
                              style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted, fontWeight: FontWeight.w600),
                            ),
                          )
                        else
                          const SizedBox(height: 10),
                        SizedBox(
                          height: 186,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: s.recommendedProducts.length,
                            separatorBuilder: (_, __) => const SizedBox(width: 10),
                            itemBuilder: (_, idx) {
                              final rec = s.recommendedProducts[idx];
                              return InkWell(
                                borderRadius: BorderRadius.circular(14),
                                onTap: () => _openProductSheet(rec, palette),
                                child: Container(
                                  width: 136,
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(color: DZoneTheme.border),
                                  ),
                                  clipBehavior: Clip.antiAlias,
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      SizedBox(
                                        height: 104,
                                        width: double.infinity,
                                        child: DZoneImage(
                                          imageUrl: rec.imageUrl,
                                          baseUrl: s.api.baseUrl,
                                          width: 136,
                                          height: 104,
                                        ),
                                      ),
                                      Padding(
                                        padding: const EdgeInsets.all(8),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(rec.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
                                            Text(rec.brand.isNotEmpty ? rec.brand : rec.category, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10, color: DZoneTheme.muted)),
                                            const SizedBox(height: 3),
                                            Text(formatINR(rec.price), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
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
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _openProductSheet(Product p, SectionPalette palette) {
    var selectedSize = p.sizes.first;
    var qty = 1;
    var galleryIdx = 0;
    final gallery = p.galleryImages;
    final sellerScore = widget.store.sellerScores[p.sellerId];
    List<CustomerReview>? reviews;
    List<Product> similarProducts = widget.store.computeSimilarProducts(seed: p, limit: 6).products;
    bool loadedReviews = false;

    widget.store.recordProductView(p);

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          if (!loadedReviews) {
            loadedReviews = true;
            widget.store.api.fetchReviews(productId: p.productId).then((r) {
              if (ctx.mounted) setSheetState(() => reviews = r);
            }).catchError((_) {});
            if (widget.store.isSignedIn) {
              widget.store.api.fetchRecommendations(productId: p.productId, limit: 6).then((rec) {
                if (ctx.mounted && rec.products.isNotEmpty) {
                  setSheetState(() => similarProducts = rec.products);
                }
              }).catchError((_) {});
            }
          }
          final isNear = widget.store.isProductNearBuyer(p);
          final sizeAvail = p.availableStockForSize(selectedSize);
          final canBuy = p.status == 'active' && sizeAvail > 0;
          final maxQty = sizeAvail > 0 ? (sizeAvail > 20 ? 20 : sizeAvail) : 1;

          return SafeArea(
            child: SingleChildScrollView(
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
                        color: const Color(0xFFD6CFC5),
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  // Multi-image swipeable gallery
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: AspectRatio(
                      aspectRatio: 16 / 10,
                      child: gallery.isEmpty
                          ? _imgPlaceholder(p.title)
                          : Stack(
                              children: [
                                PageView.builder(
                                  itemCount: gallery.length,
                                  onPageChanged: (i) => setSheetState(() => galleryIdx = i),
                                  itemBuilder: (_, i) => DZoneImage(
                                    imageUrl: gallery[i],
                                    baseUrl: widget.store.api.baseUrl,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                                if (gallery.length > 1)
                                  Positioned(
                                    bottom: 8,
                                    right: 8,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                      decoration: BoxDecoration(
                                        color: Colors.black.withValues(alpha: 0.65),
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                      child: Text(
                                        '${galleryIdx + 1}/${gallery.length}',
                                        style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      _BadgeChip(
                        text: isNear ? 'Quick delivery available' : 'Normal delivery only',
                        bg: isNear ? const Color(0xFFECFDF5) : const Color(0xFFF5F2EC),
                        fg: isNear ? DZoneTheme.emerald : DZoneTheme.ink,
                      ),
                      if (p.stockPincode.isNotEmpty)
                        _BadgeChip(
                          text: 'PIN ${p.stockPincode}',
                          bg: const Color(0xFFFFFBEB),
                          fg: const Color(0xFF92400E),
                        ),
                      if (p.discountPercent > 0)
                        _BadgeChip(
                          text: '${p.discountPercent}% OFF',
                          bg: palette.accentSoft,
                          fg: palette.accent,
                        ),
                      if (!canBuy)
                        const _BadgeChip(
                          text: 'OUT OF STOCK',
                          bg: Color(0xFFFFF1F2),
                          fg: DZoneTheme.crimson,
                        ),
                      if (sellerScore != null)
                        _BadgeChip(
                          text: 'Seller ${sellerScore.trustScore.round()}/100 · ${sellerScore.tier}',
                          bg: const Color(0xFFEFF6FF),
                          fg: DZoneTheme.sapphire,
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    '${p.brand.toUpperCase()} · ${p.storeName}',
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.muted),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    p.title,
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.baseline,
                    textBaseline: TextBaseline.alphabetic,
                    children: [
                      Text(
                        formatINR(p.price),
                        style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                      ),
                      if (p.mrp > p.price) ...[
                        const SizedBox(width: 8),
                        Text(
                          formatINR(p.mrp),
                          style: const TextStyle(
                            fontSize: 13,
                            color: DZoneTheme.muted,
                            decoration: TextDecoration.lineThrough,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          'Save ${formatINR(p.mrp - p.price)}',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: DZoneTheme.emerald),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      if (isApparelProduct(p))
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: DZoneTheme.ink,
                            foregroundColor: DZoneTheme.paper,
                            visualDensity: VisualDensity.compact,
                          ),
                          onPressed: () {
                            Navigator.pop(ctx);
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(builder: (_) => TrialRoomScreen(store: widget.store, initialProduct: p)),
                            );
                          },
                          icon: const Icon(Icons.checkroom_outlined, size: 15, color: DZoneTheme.gold),
                          label: const Text('Try On', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                        ),
                      Builder(builder: (_) {
                        final matched = findMatchingAffiliateForProduct(p, catalog: widget.store.affiliateCatalog);
                        final amzRaw = p.attributes['amazonUrl'] ?? '';
                        final amzUrl = isDirectProductUrl('amazon', amzRaw)
                            ? amzRaw
                            : (matched != null && matched.hasAmazonListing ? matched.amazonUrlFor(baseUrl: widget.store.api.baseUrl) : '');
                        final amzAvail = amzUrl.isNotEmpty;
                        return Tooltip(
                          message: amzAvail ? 'Open on Amazon' : 'Product not available on Amazon',
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              visualDensity: VisualDensity.compact,
                              side: BorderSide(color: amzAvail ? const Color(0xFFFCD34D) : const Color(0xFFCBD5E1)),
                              backgroundColor: amzAvail ? const Color(0xFFFFFBEB) : const Color(0xFFF1F5F9),
                              disabledBackgroundColor: const Color(0xFFF1F5F9),
                            ),
                            onPressed: amzAvail
                                ? () => openInAppStoreWebView(context, url: amzUrl, storeLabel: 'Amazon')
                                : null,
                            icon: Icon(
                              amzAvail ? Icons.lock_open_rounded : Icons.block_rounded,
                              size: 13,
                              color: amzAvail ? const Color(0xFF92400E) : const Color(0xFF94A3B8),
                            ),
                            label: Text(
                              amzAvail ? 'Amazon' : 'Not available on Amazon',
                              style: TextStyle(
                                fontSize: 11,
                                color: amzAvail ? const Color(0xFF92400E) : const Color(0xFF94A3B8),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        );
                      }),
                      Builder(builder: (_) {
                        final matched = findMatchingAffiliateForProduct(p, catalog: widget.store.affiliateCatalog);
                        final fkRaw = p.attributes['flipkartUrl'] ?? '';
                        final fkUrl = isDirectProductUrl('flipkart', fkRaw)
                            ? fkRaw
                            : (matched != null && matched.hasFlipkartListing ? matched.flipkartUrlFor(baseUrl: widget.store.api.baseUrl) : '');
                        final fkAvail = fkUrl.isNotEmpty;
                        return Tooltip(
                          message: fkAvail ? 'Open on Flipkart' : 'Product not available on Flipkart',
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              visualDensity: VisualDensity.compact,
                              side: BorderSide(color: fkAvail ? const Color(0xFFBFDBFE) : const Color(0xFFCBD5E1)),
                              backgroundColor: fkAvail ? const Color(0xFFEFF6FF) : const Color(0xFFF1F5F9),
                              disabledBackgroundColor: const Color(0xFFF1F5F9),
                            ),
                            onPressed: fkAvail
                                ? () => openInAppStoreWebView(context, url: fkUrl, storeLabel: 'Flipkart')
                                : null,
                            icon: Icon(
                              fkAvail ? Icons.lock_open_rounded : Icons.block_rounded,
                              size: 13,
                              color: fkAvail ? const Color(0xFF1E40AF) : const Color(0xFF94A3B8),
                            ),
                            label: Text(
                              fkAvail ? 'Flipkart' : 'Not available on Flipkart',
                              style: TextStyle(
                                fontSize: 11,
                                color: fkAvail ? const Color(0xFF1E40AF) : const Color(0xFF94A3B8),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        );
                      }),
                      Builder(builder: (_) {
                        final matched = findMatchingAffiliateForProduct(p, catalog: widget.store.affiliateCatalog);
                        final meRaw = p.attributes['meeshoUrl'] ?? '';
                        final meUrl = isDirectProductUrl('meesho', meRaw)
                            ? meRaw
                            : (matched != null && matched.hasMeeshoListing ? matched.meeshoUrlFor(baseUrl: widget.store.api.baseUrl) : '');
                        final meAvail = meUrl.isNotEmpty;
                        return Tooltip(
                          message: meAvail ? 'Open on Meesho' : 'Product not available on Meesho',
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              visualDensity: VisualDensity.compact,
                              side: BorderSide(color: meAvail ? const Color(0xFFFBCFE8) : const Color(0xFFCBD5E1)),
                              backgroundColor: meAvail ? const Color(0xFFFDF2F8) : const Color(0xFFF1F5F9),
                              disabledBackgroundColor: const Color(0xFFF1F5F9),
                            ),
                            onPressed: meAvail
                                ? () => openInAppStoreWebView(context, url: meUrl, storeLabel: 'Meesho')
                                : null,
                            icon: Icon(
                              meAvail ? Icons.lock_open_rounded : Icons.block_rounded,
                              size: 13,
                              color: meAvail ? const Color(0xFF9F2089) : const Color(0xFF94A3B8),
                            ),
                            label: Text(
                              meAvail ? 'Meesho' : 'Not available on Meesho',
                              style: TextStyle(
                                fontSize: 11,
                                color: meAvail ? const Color(0xFF9F2089) : const Color(0xFF94A3B8),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        );
                      }),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact),
                        onPressed: () {
                          final matched = findMatchingAffiliateForProduct(p, catalog: widget.store.affiliateCatalog);
                          Navigator.pop(ctx);
                          Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => PriceIntelligenceScreen(
                                baseUrl: widget.store.api.baseUrl,
                                initialProduct: matched,
                                internalProducts: widget.store.products,
                                initialCatalog: widget.store.affiliateCatalog,
                              ),
                            ),
                          );
                        },
                        icon: const Icon(Icons.show_chart_rounded, size: 14, color: DZoneTheme.emerald),
                        label: const Text('Price History', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  if (p.color.isNotEmpty || p.fabric.isNotEmpty || p.attributes.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        if (p.color.isNotEmpty && p.color != 'Standard')
                          _BadgeChip(text: '${colorLabelForCategory(p.category)}: ${p.color}', bg: DZoneTheme.cream, fg: DZoneTheme.ink),
                        if (p.fabric.isNotEmpty && p.fabric != 'Standard')
                          _BadgeChip(text: '${fabricLabelForCategory(p.category)}: ${p.fabric}', bg: DZoneTheme.cream, fg: DZoneTheme.ink),
                        ...p.attributes.entries.map(
                          (e) => _BadgeChip(text: '${e.key}: ${e.value}', bg: const Color(0xFFF3F4F6), fg: DZoneTheme.ink),
                        ),
                      ],
                    ),
                  ],
                  if (p.description.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text(p.description, style: const TextStyle(fontSize: 13, color: Color(0xFF4A453F), height: 1.4)),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Select Option / Size', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                      Text(
                        sizeAvail > 0 ? '$sizeAvail in stock' : 'Out of stock',
                        style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: sizeAvail > 0 ? DZoneTheme.emerald : DZoneTheme.crimson),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: p.sizes.map((sz) {
                      final picked = selectedSize == sz;
                      final avail = p.availableStockForSize(sz);
                      return ChoiceChip(
                        label: Text(avail > 0 ? sz : '$sz (Out)'),
                        selected: picked,
                        selectedColor: DZoneTheme.ink,
                        labelStyle: TextStyle(
                          color: avail <= 0
                              ? DZoneTheme.muted
                              : (picked ? Colors.white : DZoneTheme.ink),
                          fontWeight: FontWeight.w600,
                        ),
                        onSelected: (_) => setSheetState(() {
                          selectedSize = sz;
                          qty = 1;
                        }),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      const Text('Quantity:', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                      const SizedBox(width: 10),
                      IconButton.outlined(
                        visualDensity: VisualDensity.compact,
                        onPressed: qty > 1 ? () => setSheetState(() => qty--) : null,
                        icon: const Icon(Icons.remove, size: 16),
                      ),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        child: Text('$qty', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
                      ),
                      IconButton.outlined(
                        visualDensity: VisualDensity.compact,
                        onPressed: qty < maxQty ? () => setSheetState(() => qty++) : null,
                        icon: const Icon(Icons.add, size: 16),
                      ),
                      const Spacer(),
                      TextButton.icon(
                        onPressed: () async {
                          if (!widget.store.isSignedIn) {
                            Navigator.pop(ctx);
                            widget.onOpenAccount();
                            return;
                          }
                          try {
                            await widget.store.toggleShoppingList(p, size: selectedSize, quantity: qty);
                            _toast('Updated Monthly Shopping List!');
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        icon: const Icon(Icons.playlist_add_rounded, size: 18),
                        label: const Text('Monthly List', style: TextStyle(fontSize: 11.5)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (p.sellerId == '__affiliate_partner__' || p.sellerId == '__online_brand_catalog__')
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: DZoneTheme.ink,
                          foregroundColor: DZoneTheme.paper,
                          minimumSize: const Size.fromHeight(48),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        onPressed: () {
                          final url = p.attributes['affiliateUrl'] ?? p.attributes['amazonUrl'] ?? '';
                          final storeLabel = p.attributes['affiliateStore'] ?? p.storeName;
                          Navigator.pop(ctx);
                          if (url.isNotEmpty) {
                            openInAppStoreWebView(context, url: url, storeLabel: storeLabel);
                          }
                        },
                        icon: const Icon(Icons.lock_open_rounded, size: 18, color: DZoneTheme.gold),
                        label: Text(
                          'Buy on ${p.attributes['affiliateStore'] ?? p.storeName} · Login Inside App',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                    )
                  else
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: palette.accent,
                            minimumSize: const Size.fromHeight(48),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          onPressed: !canBuy
                              ? null
                              : () async {
                                  Navigator.pop(ctx);
                                  if (!widget.store.isSignedIn) {
                                    _toast('Sign in to add items to your synced bag');
                                    widget.onOpenAccount();
                                    return;
                                  }
                                  try {
                                    await widget.store.addToBag(p, selectedSize, quantity: qty);
                                    _toast('Added $qty × ${p.title} to Bag');
                                  } catch (e) {
                                    _toast(e.toString());
                                  }
                                },
                          icon: const Icon(Icons.shopping_bag_outlined, size: 18),
                          label: Text(canBuy ? 'Add to Bag' : 'Out of Stock', style: const TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ),
                      const SizedBox(width: 10),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(110, 48),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          side: const BorderSide(color: DZoneTheme.ink),
                        ),
                        onPressed: !canBuy
                            ? null
                            : () async {
                                Navigator.pop(ctx);
                                if (!widget.store.isSignedIn) {
                                  widget.onOpenAccount();
                                  return;
                                }
                                try {
                                  await widget.store.addToBag(p, selectedSize, quantity: qty);
                                  widget.onOpenBag();
                                } catch (e) {
                                  _toast(e.toString());
                                }
                              },
                        child: const Text('Buy Now', style: TextStyle(color: DZoneTheme.ink, fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  if (similarProducts.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Divider(),
                    const Text('Similar Products You May Like', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 8),
                    SizedBox(
                      height: 170,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: similarProducts.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 8),
                        itemBuilder: (_, idx) {
                          final sim = similarProducts[idx];
                          return InkWell(
                            borderRadius: BorderRadius.circular(12),
                            onTap: () {
                              Navigator.pop(ctx);
                              _openProductSheet(sim, palette);
                            },
                            child: Container(
                              width: 124,
                              decoration: BoxDecoration(
                                color: DZoneTheme.cream,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(color: DZoneTheme.border),
                              ),
                              clipBehavior: Clip.antiAlias,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  SizedBox(
                                    height: 92,
                                    width: double.infinity,
                                    child: DZoneImage(
                                      imageUrl: sim.imageUrl,
                                      baseUrl: widget.store.api.baseUrl,
                                      width: 124,
                                      height: 92,
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.all(7),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(sim.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                                        Text(sim.brand.isNotEmpty ? sim.brand : sim.category, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 9.5, color: DZoneTheme.muted)),
                                        const SizedBox(height: 2),
                                        Text(formatINR(sim.price), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900)),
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
                  if (reviews != null && reviews!.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    const Divider(),
                    Text('Customer Reviews (${reviews!.length})', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 6),
                    ...reviews!.take(5).map((r) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: DZoneTheme.cream,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${"★" * r.rating}  ${r.title}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                              Text(r.buyerName, style: const TextStyle(fontSize: 10.5, color: DZoneTheme.muted)),
                              const SizedBox(height: 2),
                              Text(r.comment, style: const TextStyle(fontSize: 12)),
                              if (r.sellerReply.isNotEmpty)
                                Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text('Reply: ${r.sellerReply}', style: const TextStyle(fontSize: 11, color: DZoneTheme.emerald, fontWeight: FontWeight.w600)),
                                ),
                            ],
                          ),
                        )),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

Widget _imgPlaceholder(String title) => Container(
      color: const Color(0xFFF4F0EA),
      alignment: Alignment.center,
      padding: const EdgeInsets.all(8),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.inventory_2_outlined, color: Color(0xFFB5ABA0), size: 28),
          const SizedBox(height: 4),
          Text(
            title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 10, color: Color(0xFF7B7268)),
          ),
        ],
      ),
    );

class _WorldRailTab extends StatefulWidget {
  final String label;
  final IconData icon;
  final bool active;
  final Color accent;
  final Color darkAccent;
  final Color softBg;
  final Color softBorder;
  final VoidCallback onTap;

  const _WorldRailTab({
    required this.label,
    required this.icon,
    required this.active,
    required this.accent,
    required this.darkAccent,
    required this.softBg,
    required this.softBorder,
    required this.onTap,
  });

  @override
  State<_WorldRailTab> createState() => _WorldRailTabState();
}

class _WorldRailTabState extends State<_WorldRailTab> with SingleTickerProviderStateMixin {
  late final AnimationController _bubbleCtrl;

  @override
  void initState() {
    super.initState();
    _bubbleCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 4200),
    )..repeat();
  }

  @override
  void dispose() {
    _bubbleCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final active = widget.active;
    final bubbleColor = active
        ? const Color(0xFFFCE7CA).withValues(alpha: 0.30)
        : widget.accent.withValues(alpha: 0.16);

    return GestureDetector(
      onTap: widget.onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOutCubic,
        margin: const EdgeInsets.only(right: 8, top: 2, bottom: 2),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          gradient: active
              ? LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [widget.accent, widget.darkAccent],
                )
              : null,
          color: active ? null : widget.softBg,
          border: Border.all(
            color: active ? DZoneTheme.gold : widget.softBorder,
            width: active ? 1.4 : 1.0,
          ),
          boxShadow: [
            if (active)
              BoxShadow(
                color: widget.accent.withValues(alpha: 0.36),
                blurRadius: 12,
                offset: const Offset(0, 5),
              )
            else
              BoxShadow(
                color: DZoneTheme.wine.withValues(alpha: 0.08),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(13),
          child: AnimatedBuilder(
            animation: _bubbleCtrl,
            builder: (context, child) {
              final t = _bubbleCtrl.value * 2 * math.pi;
              return Stack(
                alignment: Alignment.center,
                children: [
                  // Floating Bubble 1
                  Positioned(
                    left: -4 + math.sin(t) * 8,
                    bottom: -6 + math.cos(t) * 6,
                    child: Container(
                      width: 24,
                      height: 24,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: bubbleColor,
                      ),
                    ),
                  ),
                  // Floating Bubble 2
                  Positioned(
                    right: 2 + math.cos(t + 1.4) * 7,
                    top: -5 + math.sin(t + 1.4) * 6,
                    child: Container(
                      width: 18,
                      height: 18,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: bubbleColor,
                      ),
                    ),
                  ),
                  // Floating Bubble 3
                  Positioned(
                    left: 28 + math.sin(t * 1.2 + 2.2) * 10,
                    bottom: 2 + math.cos(t * 1.2 + 2.2) * 5,
                    child: Container(
                      width: 9,
                      height: 9,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: bubbleColor,
                      ),
                    ),
                  ),
                  // Top Glossy Highlight Rim
                  Positioned(
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 16,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Colors.white.withValues(alpha: active ? 0.28 : 0.42),
                            Colors.white.withValues(alpha: 0.0),
                          ],
                        ),
                      ),
                    ),
                  ),
                  child!,
                ],
              );
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    widget.icon,
                    size: 14,
                    color: active ? const Color(0xFFFCE7CA) : widget.accent,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    widget.label,
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: active ? FontWeight.w800 : FontWeight.w700,
                      color: active ? Colors.white : DZoneTheme.ink,
                      letterSpacing: 0.1,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _BubbleHeroBadge extends StatefulWidget {
  final String label;
  final Color accent;
  final Color darkAccent;

  const _BubbleHeroBadge({
    required this.label,
    required this.accent,
    required this.darkAccent,
  });

  @override
  State<_BubbleHeroBadge> createState() => _BubbleHeroBadgeState();
}

class _BubbleHeroBadgeState extends State<_BubbleHeroBadge> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 4600),
    )..repeat();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [widget.accent, widget.darkAccent],
        ),
        border: Border.all(color: DZoneTheme.gold, width: 1.2),
        boxShadow: [
          BoxShadow(
            color: widget.darkAccent.withValues(alpha: 0.28),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(11),
        child: AnimatedBuilder(
          animation: _ctrl,
          builder: (context, child) {
            final t = _ctrl.value * 2 * math.pi;
            return Stack(
              children: [
                Positioned(
                  left: -2 + math.sin(t) * 10,
                  bottom: -6 + math.cos(t) * 4,
                  child: Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: const Color(0xFFFCE7CA).withValues(alpha: 0.28),
                    ),
                  ),
                ),
                Positioned(
                  right: 6 + math.cos(t + 1.5) * 9,
                  top: -5 + math.sin(t + 1.5) * 4,
                  child: Container(
                    width: 16,
                    height: 16,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: const Color(0xFFFCE7CA).withValues(alpha: 0.24),
                    ),
                  ),
                ),
                child!,
              ],
            );
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
            child: Text(
              widget.label,
              style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                letterSpacing: 1.5,
                color: Colors.white,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SpeedSegment extends StatelessWidget {
  final String label;
  final int count;
  final IconData icon;
  final bool active;
  final Color activeBg;
  final VoidCallback onTap;

  const _SpeedSegment({
    required this.label,
    required this.count,
    required this.icon,
    required this.active,
    required this.activeBg,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: active ? activeBg : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 13, color: active ? Colors.white : DZoneTheme.muted),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: active ? Colors.white : DZoneTheme.ink,
              ),
            ),
            const SizedBox(width: 4),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 0.5),
              decoration: BoxDecoration(
                color: active ? Colors.white.withValues(alpha: 0.22) : Colors.white,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                '$count',
                style: TextStyle(
                  fontSize: 9.5,
                  fontWeight: FontWeight.w800,
                  color: active ? Colors.white : DZoneTheme.ink,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TicketStubCard extends StatelessWidget {
  final String eyebrow;
  final String code;
  final String title;
  final Color accent;
  final VoidCallback onTap;

  const _TicketStubCard({
    required this.eyebrow,
    required this.code,
    required this.title,
    required this.accent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    eyebrow,
                    style: TextStyle(
                      fontSize: 8.5,
                      letterSpacing: 1.1,
                      fontWeight: FontWeight.w700,
                      color: accent,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: DZoneTheme.ink,
                    ),
                  ),
                ],
              ),
              Container(
                margin: const EdgeInsets.symmetric(horizontal: 12),
                width: 1,
                height: 30,
                color: DZoneTheme.border,
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: accent,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      code,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.6,
                      ),
                    ),
                    const SizedBox(width: 4),
                    const Icon(Icons.copy_rounded, size: 11, color: Colors.white),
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

class _ProductTile extends StatelessWidget {
  final Product product;
  final String baseUrl;
  final bool isQuick;
  final bool wishlisted;
  final Color accent;
  final VoidCallback onTap;
  final VoidCallback onToggleWish;
  final VoidCallback onQuickAdd;

  const _ProductTile({
    required this.product,
    required this.baseUrl,
    required this.isQuick,
    required this.wishlisted,
    required this.accent,
    required this.onTap,
    required this.onToggleWish,
    required this.onQuickAdd,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: const Color(0xFFE4C5A3)),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: 1.05,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    DZoneImage(
                      imageUrl: product.galleryImages.isNotEmpty ? product.galleryImages.first : '',
                      baseUrl: baseUrl,
                      fit: BoxFit.cover,
                    ),
                    if (product.isOutOfStock)
                      Positioned(
                        top: 6,
                        left: 6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(
                            color: DZoneTheme.crimson,
                            borderRadius: BorderRadius.circular(5),
                          ),
                          child: const Text(
                            'OUT OF STOCK',
                            style: TextStyle(color: Colors.white, fontSize: 8.5, fontWeight: FontWeight.w800),
                          ),
                        ),
                      ),
                    Positioned(
                      top: 6,
                      right: 6,
                      child: GestureDetector(
                        onTap: onToggleWish,
                        child: Container(
                          width: 28,
                          height: 28,
                          decoration: BoxDecoration(
                            color: wishlisted ? DZoneTheme.crimson : Colors.white.withValues(alpha: 0.9),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            wishlisted ? Icons.favorite : Icons.favorite_border,
                            size: 15,
                            color: wishlisted ? Colors.white : DZoneTheme.ink,
                          ),
                        ),
                      ),
                    ),
                    if (product.discountPercent > 0)
                      Positioned(
                        bottom: 6,
                        left: 6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                          decoration: BoxDecoration(
                            color: DZoneTheme.ink.withValues(alpha: 0.85),
                            borderRadius: BorderRadius.circular(5),
                          ),
                          child: Text(
                            '${product.discountPercent}% OFF',
                            style: const TextStyle(color: Colors.white, fontSize: 9, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                            decoration: BoxDecoration(
                              color: isQuick ? const Color(0xFFECFDF5) : const Color(0xFFF5F2EC),
                              borderRadius: BorderRadius.circular(4),
                            ),
                            child: Text(
                              product.isQuickOnly ? 'Quick' : (isQuick ? 'Quick & Normal' : 'Normal'),
                              style: TextStyle(
                                fontSize: 9,
                                fontWeight: FontWeight.w700,
                                color: isQuick ? DZoneTheme.emerald : DZoneTheme.ink,
                              ),
                            ),
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              product.brand,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 9.5, color: DZoneTheme.muted),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        product.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: DZoneTheme.ink,
                        ),
                      ),
                      const Spacer(),
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  formatINR(product.price),
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                    color: DZoneTheme.ink,
                                  ),
                                ),
                                if (product.mrp > product.price)
                                  Text(
                                    formatINR(product.mrp),
                                    style: const TextStyle(
                                      fontSize: 10,
                                      color: DZoneTheme.muted,
                                      decoration: TextDecoration.lineThrough,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          SizedBox(
                            height: 30,
                            child: FilledButton(
                              style: FilledButton.styleFrom(
                                backgroundColor: product.isOutOfStock ? DZoneTheme.muted : accent,
                                padding: const EdgeInsets.symmetric(horizontal: 10),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                              ),
                              onPressed: product.isOutOfStock ? null : onQuickAdd,
                              child: Text(product.isOutOfStock ? 'OOS' : 'Add', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                            ),
                          ),
                        ],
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

class _BadgeChip extends StatelessWidget {
  final String text;
  final Color bg;
  final Color fg;

  const _BadgeChip({required this.text, required this.bg, required this.fg});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(6)),
        child: Text(text, style: TextStyle(color: fg, fontSize: 10.5, fontWeight: FontWeight.w700)),
      );
}
