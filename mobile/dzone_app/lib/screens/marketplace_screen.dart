import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';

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

  @override
  void dispose() {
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

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: palette.topBarBg),
      child: Scaffold(
        backgroundColor: DZoneTheme.cream,
        body: RefreshIndicator(
          color: palette.accent,
          onRefresh: () => s.refreshAll(),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
            slivers: [
              // Row 1: Dark Top Folder-Tab Bar (Quick Delivery vs Normal Delivery)
              SliverToBoxAdapter(
                child: Container(
                  color: palette.topBarBg,
                  padding: EdgeInsets.only(
                    top: MediaQuery.paddingOf(context).top + 8,
                    left: 12,
                    right: 12,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Expanded(
                            child: _FolderTab(
                              label: 'Quick',
                              count: s.quickCount,
                              icon: Icons.bolt_rounded,
                              active: isQuickOnly || s.isQuickDeliveryTab,
                              palette: palette,
                              onTap: () {
                                HapticFeedback.selectionClick();
                                s.setQuickTab(true);
                              },
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: isQuickOnly
                                ? Container(
                                    height: 38,
                                    margin: const EdgeInsets.only(bottom: 6),
                                    padding: const EdgeInsets.symmetric(horizontal: 10),
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(alpha: 0.14),
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(color: Colors.white.withValues(alpha: 0.25)),
                                    ),
                                    alignment: Alignment.center,
                                    child: Text(
                                      s.activeSection == StorefrontSection.food
                                          ? 'Food · Quick only'
                                          : 'Groceries · Quick only',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  )
                                : _FolderTab(
                                    label: 'Normal',
                                    count: s.normalCount,
                                    icon: Icons.local_shipping_outlined,
                                    active: !s.isQuickDeliveryTab,
                                    palette: palette,
                                    onTap: () {
                                      HapticFeedback.selectionClick();
                                      s.setQuickTab(false);
                                    },
                                  ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),

              // Row 2-5: Seamless Colorful Gradient Canvas
              SliverToBoxAdapter(
                child: Container(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: palette.canvasColors,
                    ),
                  ),
                  padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Location + Floating Wallet & Profile Icons
                      Row(
                        children: [
                          Expanded(
                            child: InkWell(
                              onTap: () {
                                setState(() {
                                  _editingLocation = !_editingLocation;
                                  _locCtrl.text = s.location.postalCode.isNotEmpty
                                      ? s.location.postalCode
                                      : s.location.city;
                                });
                              },
                              borderRadius: BorderRadius.circular(10),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    s.location.fromGps ? 'Delivering via GPS to' : 'Delivery to',
                                    style: const TextStyle(fontSize: 11, color: Color(0xFF4A453F)),
                                  ),
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          s.location.displayLabel,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontSize: 17,
                                            fontWeight: FontWeight.w800,
                                            color: DZoneTheme.ink,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 2),
                                      Icon(
                                        _editingLocation ? Icons.keyboard_arrow_up : Icons.keyboard_arrow_down,
                                        size: 18,
                                        color: DZoneTheme.ink,
                                      ),
                                    ],
                                  ),
                                  Text(
                                    s.location.subline,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 11, color: Color(0xFF5C554E)),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          // Wallet Bubble
                          GestureDetector(
                            onTap: widget.onOpenAccount,
                            child: Stack(
                              clipBehavior: Clip.none,
                              alignment: Alignment.center,
                              children: [
                                Container(
                                  width: 42,
                                  height: 42,
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    shape: BoxShape.circle,
                                    boxShadow: [
                                      BoxShadow(
                                        color: Colors.black.withValues(alpha: 0.08),
                                        blurRadius: 8,
                                        offset: const Offset(0, 2),
                                      ),
                                    ],
                                  ),
                                  child: Icon(Icons.account_balance_wallet_outlined, size: 20, color: palette.accent),
                                ),
                                Positioned(
                                  bottom: -6,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFFFFBEB),
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(color: const Color(0xFFFCD34D)),
                                    ),
                                    child: Text(
                                      formatINR(s.walletPoints),
                                      style: const TextStyle(
                                        fontSize: 9,
                                        fontWeight: FontWeight.w800,
                                        color: Color(0xFF92400E),
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 10),
                          // Profile Bubble
                          GestureDetector(
                            onTap: widget.onOpenAccount,
                            child: Container(
                              width: 42,
                              height: 42,
                              decoration: BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.08),
                                    blurRadius: 8,
                                    offset: const Offset(0, 2),
                                  ),
                                ],
                              ),
                              alignment: Alignment.center,
                              child: s.isSignedIn && (s.user?.displayName.isNotEmpty ?? false)
                                  ? Text(
                                      s.user!.displayName.substring(0, 1).toUpperCase(),
                                      style: TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 15,
                                        color: palette.accent,
                                      ),
                                    )
                                  : Icon(Icons.person_outline, size: 21, color: palette.accent),
                            ),
                          ),
                        ],
                      ),

                      if (_editingLocation) ...[
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.07),
                                blurRadius: 10,
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _locCtrl,
                                  keyboardType: TextInputType.text,
                                  decoration: const InputDecoration(
                                    hintText: 'Enter City or 6-digit PIN',
                                    isDense: true,
                                    prefixIcon: Icon(Icons.location_on_outlined, size: 18),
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
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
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
                                        width: 14,
                                        height: 14,
                                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                                      )
                                    : const Icon(Icons.my_location, size: 15),
                                label: const Text('GPS', style: TextStyle(fontSize: 12)),
                              ),
                            ],
                          ),
                        ),
                      ],

                      const SizedBox(height: 12),

                      // Storefront Section Switcher Pills (Shop / Kirana / Pharmacy / Food / Services)
                      SizedBox(
                        height: 36,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          physics: const BouncingScrollPhysics(),
                          children: [
                            _SectionChip(
                              label: 'Marketplace',
                              icon: Icons.grid_view_rounded,
                              active: s.activeSection == StorefrontSection.marketplace,
                              activeColor: DZoneTheme.ink,
                              onTap: () => s.setSection(StorefrontSection.marketplace),
                            ),
                            _SectionChip(
                              label: 'Groceries',
                              icon: Icons.shopping_basket_outlined,
                              active: s.activeSection == StorefrontSection.groceries,
                              activeColor: DZoneTheme.emerald,
                              onTap: () => s.setSection(StorefrontSection.groceries),
                            ),
                            _SectionChip(
                              label: 'Pharmacy',
                              icon: Icons.local_pharmacy_outlined,
                              active: s.activeSection == StorefrontSection.pharmacy,
                              activeColor: DZoneTheme.crimson,
                              onTap: () => s.setSection(StorefrontSection.pharmacy),
                            ),
                            _SectionChip(
                              label: 'Food',
                              icon: Icons.restaurant_outlined,
                              active: s.activeSection == StorefrontSection.food,
                              activeColor: DZoneTheme.orange,
                              onTap: () => s.setSection(StorefrontSection.food),
                            ),
                            _SectionChip(
                              label: 'Services',
                              icon: Icons.build_outlined,
                              active: false,
                              activeColor: DZoneTheme.sapphire,
                              onTap: widget.onOpenServices,
                            ),
                          ],
                        ),
                      ),

                      const SizedBox(height: 12),

                      // Full-Pill White Search Bar
                      Container(
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(28),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.06),
                              blurRadius: 10,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: TextField(
                          controller: _searchCtrl,
                          onChanged: s.setSearchQuery,
                          textInputAction: TextInputAction.search,
                          decoration: InputDecoration(
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            filled: false,
                            hintText: s.activeSection == StorefrontSection.food
                                ? 'Search biryani, pizza, meals...'
                                : s.activeSection == StorefrontSection.groceries
                                    ? 'Search atta, oil, dairy, snacks...'
                                    : s.activeSection == StorefrontSection.pharmacy
                                        ? 'Search medicines, wellness...'
                                        : 'Search dresses, mobiles, PIN...',
                            prefixIcon: const Icon(Icons.search_rounded, color: DZoneTheme.ink),
                            suffixIcon: s.searchQuery.isNotEmpty
                                ? IconButton(
                                    icon: const Icon(Icons.close, size: 18),
                                    onPressed: () {
                                      _searchCtrl.clear();
                                      s.setSearchQuery('');
                                    },
                                  )
                                : null,
                          ),
                        ),
                      ),

                      // Horizontal Categories Strip
                      if (categoryNames.length > 1) ...[
                        const SizedBox(height: 10),
                        SizedBox(
                          height: 36,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: categoryNames.length,
                            separatorBuilder: (_, __) => const SizedBox(width: 6),
                            itemBuilder: (_, idx) {
                              final cat = categoryNames[idx];
                              final selected = s.activeCategory == cat;
                              return ChoiceChip(
                                label: Text(cat, style: const TextStyle(fontSize: 11.5)),
                                selected: selected,
                                selectedColor: palette.accent,
                                backgroundColor: Colors.white.withValues(alpha: 0.92),
                                labelStyle: TextStyle(
                                  color: selected ? Colors.white : DZoneTheme.ink,
                                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                                ),
                                side: BorderSide.none,
                                onSelected: (_) => s.setCategory(cat),
                              );
                            },
                          ),
                        ),
                      ],

                      // Two-Card Coupon Bento Strip
                      if (primaryCoupon != null) ...[
                        const SizedBox(height: 12),
                        Stack(
                          alignment: Alignment.center,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: _CouponCard(
                                    code: primaryCoupon.code,
                                    title: primaryCoupon.title,
                                    accent: palette.accent,
                                    onTap: () {
                                      Clipboard.setData(ClipboardData(text: primaryCoupon.code));
                                      _toast('Copied coupon ${primaryCoupon.code}');
                                    },
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: _CouponCard(
                                    code: secondaryCoupon?.code ?? 'WALLET',
                                    title: secondaryCoupon?.title ?? '${formatINR(s.walletPoints)} Ready',
                                    accent: DZoneTheme.emerald,
                                    onTap: () {
                                      if (secondaryCoupon != null) {
                                        Clipboard.setData(ClipboardData(text: secondaryCoupon.code));
                                        _toast('Copied coupon ${secondaryCoupon.code}');
                                      } else {
                                        widget.onOpenAccount();
                                      }
                                    },
                                  ),
                                ),
                              ],
                            ),
                            Container(
                              width: 24,
                              height: 24,
                              decoration: BoxDecoration(
                                color: palette.accent,
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 2),
                              ),
                              child: const Icon(Icons.add, size: 14, color: Colors.white),
                            ),
                          ],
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
                          border: Border.all(color: const Color(0xFFEFE6DA)),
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

class _FolderTab extends StatelessWidget {
  final String label;
  final int count;
  final IconData icon;
  final bool active;
  final SectionPalette palette;
  final VoidCallback onTap;

  const _FolderTab({
    required this.label,
    required this.count,
    required this.icon,
    required this.active,
    required this.palette,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        height: active ? 44 : 38,
        margin: EdgeInsets.only(bottom: active ? 0 : 6),
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          color: active ? palette.activeTabBg : Colors.white.withValues(alpha: 0.92),
          borderRadius: active
              ? const BorderRadius.vertical(top: Radius.circular(16))
              : BorderRadius.circular(12),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 16, color: active ? palette.activeTabText : DZoneTheme.ink),
            const SizedBox(width: 5),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: active ? 13.5 : 12,
                  fontWeight: FontWeight.w800,
                  color: active ? palette.activeTabText : DZoneTheme.ink,
                ),
              ),
            ),
            const SizedBox(width: 5),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
              decoration: BoxDecoration(
                color: active ? Colors.white.withValues(alpha: 0.85) : DZoneTheme.ink.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '$count',
                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionChip extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final Color activeColor;
  final VoidCallback onTap;

  const _SectionChip({
    required this.label,
    required this.icon,
    required this.active,
    required this.activeColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: Material(
        color: active ? activeColor : Colors.white.withValues(alpha: 0.92),
        borderRadius: BorderRadius.circular(20),
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                Icon(icon, size: 15, color: active ? Colors.white : DZoneTheme.ink),
                const SizedBox(width: 5),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: active ? Colors.white : DZoneTheme.ink,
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

class _CouponCard extends StatelessWidget {
  final String code;
  final String title;
  final Color accent;
  final VoidCallback onTap;

  const _CouponCard({
    required this.code,
    required this.title,
    required this.accent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      elevation: 0,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: accent,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  code,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800),
                ),
              ),
              const SizedBox(height: 5),
              Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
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
            border: Border.all(color: const Color(0xFFEFE6DA)),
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
