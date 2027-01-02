import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/dzone_models.dart';
import '../services/affiliate_catalog.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import 'in_app_store_webview.dart';

class PriceIntelligenceScreen extends StatefulWidget {
  final String baseUrl;
  final AffiliateProduct? initialProduct;
  final List<Product> internalProducts;
  final List<AffiliateProduct>? initialCatalog;

  const PriceIntelligenceScreen({
    super.key,
    required this.baseUrl,
    this.initialProduct,
    this.internalProducts = const [],
    this.initialCatalog,
  });

  @override
  State<PriceIntelligenceScreen> createState() => _PriceIntelligenceScreenState();
}

class _PriceIntelligenceScreenState extends State<PriceIntelligenceScreen> {
  final TextEditingController _pasteCtrl = TextEditingController();
  String _quickQuery = '';
  List<PriceDropAlert> _alerts = [];
  late List<AffiliateProduct> _catalog;

  double _spendGroc = 8000;
  double _spendFashion = 3500;
  double _spendTech = 4000;
  double _spendHome = 2500;

  @override
  void initState() {
    super.initState();
    _catalog = widget.initialCatalog ?? kAffiliateCatalog;
    _loadAlerts();
    _loadLiveCatalog();
    if (widget.initialProduct != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _openHistorySheet(widget.initialProduct!);
      });
    }
  }

  Future<void> _loadLiveCatalog() async {
    final live = await fetchLiveAffiliateCatalog(widget.baseUrl);
    if (mounted && live.isNotEmpty) {
      setState(() => _catalog = live);
    }
  }

  @override
  void dispose() {
    _pasteCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAlerts() async {
    final list = await PriceAlertStore.load();
    if (mounted) setState(() => _alerts = list);
  }

  void _openHistorySheet(AffiliateProduct aff) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: DZoneTheme.paper,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _PriceHistoryBottomSheet(
        aff: aff,
        onAlertSaved: (updated) => setState(() => _alerts = updated),
      ),
    );
  }

  Future<void> _launch(String url, {String storeLabel = 'Partner Store'}) async {
    await openInAppStoreWebView(context, url: url, storeLabel: storeLabel);
  }

  Product? _findInternalMatch(AffiliateProduct aff) {
    for (final p in widget.internalProducts) {
      if (p.sellerId == '__affiliate_partner__' || p.sellerId == '__online_brand_catalog__') continue;
      final hay = '${p.title} ${p.brand} ${p.subCategory} ${p.description}'.toLowerCase();
      if (aff.matchKeywords.any((kw) => hay.contains(kw.toLowerCase()))) return p;
    }
    return null;
  }

  Widget _buildDealCard(({AffiliateProduct aff, Product? internalMatch}) item) {
    final aff = item.aff;
    final internalMatch = item.internalMatch;
    final quotes = aff.buildAllQuotes(internalMatch: internalMatch, baseUrl: widget.baseUrl);
    final bundle = generatePriceHistory(aff);
    final alerted = _alerts.any((e) => e.productId == aff.id);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: DZoneTheme.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: SizedBox(
                    width: 72,
                    height: 72,
                    child: DZoneImage(imageUrl: aff.imageUrl, baseUrl: widget.baseUrl, fit: BoxFit.cover),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          if (internalMatch != null)
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(color: DZoneTheme.crimson, borderRadius: BorderRadius.circular(10)),
                              child: const Text('D-ZONE STOCK', style: TextStyle(color: Colors.white, fontSize: 8.5, fontWeight: FontWeight.w800)),
                            ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(color: bundle.analysis.tone, borderRadius: BorderRadius.circular(10)),
                            child: Text('${bundle.analysis.score}/100 · ${bundle.analysis.label}', style: const TextStyle(color: Colors.white, fontSize: 9, fontWeight: FontWeight.w700)),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(aff.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800)),
                      Text('MRP ${formatINR(aff.mrp)}', style: const TextStyle(fontSize: 10.5, color: DZoneTheme.muted, decoration: TextDecoration.lineThrough)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            ...quotes.take(4).map((q) {
              final isBest = q.available && q.price == quotes.where((e) => e.available).map((e) => e.price).fold<int?>(null, (a, b) => a == null || b < a ? b : a);
              return Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                margin: const EdgeInsets.only(bottom: 4),
                decoration: BoxDecoration(
                  color: !q.available
                      ? const Color(0xFFF1F5F9)
                      : (isBest ? const Color(0xFFECFDF5) : const Color(0xFFFCFAF6)),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                    color: !q.available
                        ? const Color(0xFFCBD5E1)
                        : (isBest ? const Color(0xFFA7F3D0) : const Color(0xFFEAE3D8)),
                  ),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: q.available ? q.accent : const Color(0xFF94A3B8),
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      q.label,
                      style: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: q.available ? DZoneTheme.ink : const Color(0xFF94A3B8),
                      ),
                    ),
                    const SizedBox(width: 6),
                    if (!q.available)
                      Flexible(
                        child: Text(
                          'Product not available on ${q.label}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w600, color: Color(0xFF94A3B8)),
                        ),
                      )
                    else if (isBest)
                      const Text('BEST', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: DZoneTheme.emerald)),
                    const Spacer(),
                    if (q.available) ...[
                      Text(formatINR(q.price), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                      if (q.url.isNotEmpty) ...[
                        const SizedBox(width: 8),
                        GestureDetector(
                          onTap: () => _launch(q.url),
                          child: const Text('Open ↗', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                        ),
                      ],
                    ] else
                      const Text('N/A', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: Color(0xFF94A3B8))),
                  ],
                ),
              );
            }),
            const SizedBox(height: 6),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: DZoneTheme.ink,
                  minimumSize: const Size.fromHeight(38),
                ),
                onPressed: () => _openHistorySheet(aff),
                icon: const Icon(Icons.show_chart_rounded, size: 16, color: DZoneTheme.gold),
                label: Text(alerted ? 'Price History · Alert On' : 'Price History & Set Alert', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
              ),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(
                  child: Tooltip(
                    message: aff.hasAmazonListing ? 'Open on Amazon' : 'Product not available on Amazon',
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        minimumSize: const Size(0, 34),
                        side: BorderSide(color: aff.hasAmazonListing ? const Color(0xFFFCD34D) : const Color(0xFFCBD5E1)),
                        backgroundColor: aff.hasAmazonListing ? const Color(0xFFFFFBEB) : const Color(0xFFF1F5F9),
                        disabledBackgroundColor: const Color(0xFFF1F5F9),
                      ),
                      onPressed: aff.hasAmazonListing
                          ? () => _launch(aff.amazonUrlFor(baseUrl: widget.baseUrl))
                          : null,
                      child: Text(
                        aff.hasAmazonListing ? 'Amazon ↗' : 'Amazon N/A',
                        style: TextStyle(
                          fontSize: 10,
                          color: aff.hasAmazonListing ? const Color(0xFF92400E) : const Color(0xFF94A3B8),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Tooltip(
                    message: aff.hasFlipkartListing ? 'Open on Flipkart' : 'Product not available on Flipkart',
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        minimumSize: const Size(0, 34),
                        side: BorderSide(color: aff.hasFlipkartListing ? const Color(0xFFBFDBFE) : const Color(0xFFCBD5E1)),
                        backgroundColor: aff.hasFlipkartListing ? const Color(0xFFEFF6FF) : const Color(0xFFF1F5F9),
                        disabledBackgroundColor: const Color(0xFFF1F5F9),
                      ),
                      onPressed: aff.hasFlipkartListing
                          ? () => _launch(aff.flipkartUrlFor(baseUrl: widget.baseUrl))
                          : null,
                      child: Text(
                        aff.hasFlipkartListing ? 'Flipkart ↗' : 'Flipkart N/A',
                        style: TextStyle(
                          fontSize: 10,
                          color: aff.hasFlipkartListing ? const Color(0xFF1E40AF) : const Color(0xFF94A3B8),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Tooltip(
                    message: aff.hasMeeshoListing ? 'Open on Meesho' : 'Product not available on Meesho',
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        minimumSize: const Size(0, 34),
                        side: BorderSide(color: aff.hasMeeshoListing ? const Color(0xFFFBCFE8) : const Color(0xFFCBD5E1)),
                        backgroundColor: aff.hasMeeshoListing ? const Color(0xFFFDF2F8) : const Color(0xFFF1F5F9),
                        disabledBackgroundColor: const Color(0xFFF1F5F9),
                      ),
                      onPressed: aff.hasMeeshoListing
                          ? () => _launch(aff.meeshoUrlFor(baseUrl: widget.baseUrl))
                          : null,
                      child: Text(
                        aff.hasMeeshoListing ? 'Meesho ↗' : 'Meesho N/A',
                        style: TextStyle(
                          fontSize: 10,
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
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _quickQuery.isEmpty
        ? _catalog
        : _catalog.where((a) => '${a.title} ${a.brand} ${a.category} ${a.subCategory}'.toLowerCase().contains(_quickQuery.toLowerCase())).toList();

    final paired = filtered.map((aff) => (aff: aff, internalMatch: _findInternalMatch(aff))).toList();
    final ownMatchedItems = paired.where((x) => x.internalMatch != null).toList();
    final affiliateOnlyItems = paired.where((x) => x.internalMatch == null).toList();

    final monthly = _spendGroc + _spendFashion + _spendTech + _spendHome;
    final estSwitch = (monthly * 0.085).round();
    final estCoupon = (_spendFashion * 0.08 + _spendTech * 0.05 + _spendHome * 0.06).round();
    final estRewards = (monthly * 0.02).round();
    final annual = (estSwitch + estCoupon + estRewards) * 12;

    return DefaultTabController(
      length: 4,
      child: Scaffold(
        backgroundColor: DZoneTheme.paper,
        appBar: AppBar(
          backgroundColor: DZoneTheme.ink,
          foregroundColor: DZoneTheme.paper,
          title: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('SHOPPING INTELLIGENCE', style: TextStyle(fontSize: 9.5, letterSpacing: 1.4, color: DZoneTheme.gold)),
              Text('Price History & Compare', style: TextStyle(fontFamily: 'serif', fontSize: 19, fontWeight: FontWeight.w600)),
            ],
          ),
          bottom: TabBar(
            labelColor: DZoneTheme.gold,
            unselectedLabelColor: const Color(0xFFC8BFB3),
            indicatorColor: DZoneTheme.gold,
            labelStyle: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
            tabs: [
              const Tab(text: 'Compare'),
              Tab(text: 'Alerts (${_alerts.length})'),
              const Tab(text: 'Spend Lens'),
              const Tab(text: 'Coupons'),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            // TAB 1: Multi-Store Compare + URL Paste Launcher
            ListView(
              padding: const EdgeInsets.all(14),
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: DZoneTheme.border),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.link_rounded, size: 18, color: DZoneTheme.crimson),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: _pasteCtrl,
                          decoration: const InputDecoration(
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            isDense: true,
                            filled: false,
                            hintText: 'Paste Amazon/Flipkart link or name...',
                            hintStyle: TextStyle(fontSize: 12.5),
                          ),
                          onSubmitted: (v) => setState(() => _quickQuery = parseQueryFromPastedUrl(v)),
                        ),
                      ),
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: DZoneTheme.ink,
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        ),
                        onPressed: () => setState(() => _quickQuery = parseQueryFromPastedUrl(_pasteCtrl.text)),
                        child: const Text('Go', style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                ),
                if (_quickQuery.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: DZoneTheme.ink,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.45)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('COMPARE "$_quickQuery" VIA AFFILIATE PROGRAMS', style: const TextStyle(color: DZoneTheme.gold, fontSize: 9.5, letterSpacing: 1.0, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: kAllAffiliateStores.map((st) {
                            return ActionChip(
                              label: Text('${st.label} ↗', style: const TextStyle(fontSize: 11, color: Colors.white)),
                              backgroundColor: Colors.white.withValues(alpha: 0.14),
                              side: BorderSide(color: Colors.white.withValues(alpha: 0.25)),
                              onPressed: () => _launch(buildPartnerSearchUrl(st.id, _quickQuery, baseUrl: widget.baseUrl)),
                            );
                          }).toList(),
                        ),
                      ],
                    ),
                  ),
                ] else ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(11),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF8F1),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.7)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          '10 AFFILIATE PROGRAMS CONNECTED · AUTO-UPDATED EVERY 15 MIN',
                          style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: DZoneTheme.crimson, letterSpacing: 0.7),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          kAllAffiliateStores.map((e) => e.label).join(' · '),
                          style: const TextStyle(fontSize: 11, color: DZoneTheme.ink, fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                if (ownMatchedItems.isNotEmpty) ...[
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text(
                      'OUR D-ZONE PRODUCTS (${ownMatchedItems.length})',
                      style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: DZoneTheme.crimson, letterSpacing: 1.1),
                    ),
                  ),
                  ...ownMatchedItems.map(_buildDealCard),
                  if (affiliateOnlyItems.isNotEmpty)
                    const Divider(height: 24, color: DZoneTheme.border),
                ],
                if (affiliateOnlyItems.isNotEmpty) ...[
                  if (ownMatchedItems.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(
                        'AFFILIATE PARTNER PRODUCTS (${affiliateOnlyItems.length})',
                        style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: DZoneTheme.muted, letterSpacing: 1.1),
                      ),
                    ),
                  ...affiliateOnlyItems.map(_buildDealCard),
                ],
              ],
            ),

            // TAB 2: Saved Price Drop Alerts
            _alerts.isEmpty
                ? const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Text('No price alerts yet.\nTap "Price History & Set Alert" on any item.', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
                    ),
                  )
                : ListView.separated(
                    padding: const EdgeInsets.all(14),
                    itemCount: _alerts.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, i) {
                      final al = _alerts[i];
                      final pct = (al.targetPrice / math.max(1, al.currentPrice)).clamp(0.0, 1.0);
                      return Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: DZoneTheme.border)),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(al.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                                  const SizedBox(height: 4),
                                  Text('Now ${formatINR(al.currentPrice)}  →  Target ${formatINR(al.targetPrice)}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.emerald)),
                                  const SizedBox(height: 6),
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(4),
                                    child: LinearProgressIndicator(value: pct, minHeight: 5, backgroundColor: DZoneTheme.sand, valueColor: const AlwaysStoppedAnimation(DZoneTheme.emerald)),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.delete_outline, color: DZoneTheme.crimson),
                              onPressed: () async {
                                final updated = await PriceAlertStore.remove(al.id);
                                if (mounted) setState(() => _alerts = updated);
                              },
                            ),
                          ],
                        ),
                      );
                    },
                  ),

            // TAB 3: Spend Lens Savings Calculator
            ListView(
              padding: const EdgeInsets.all(14),
              children: [
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(color: DZoneTheme.ink, borderRadius: BorderRadius.circular(18)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('PROJECTED YEARLY SAVINGS', style: TextStyle(color: DZoneTheme.gold, fontSize: 10, letterSpacing: 1.4, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 4),
                      Text(formatINR(annual), style: const TextStyle(fontFamily: 'serif', fontSize: 40, color: DZoneTheme.paper, fontWeight: FontWeight.w700)),
                      Text('Based on ${formatINR(monthly)}/mo total spend', style: const TextStyle(color: Color(0xFFC8BFB3), fontSize: 12)),
                      const Divider(color: Colors.white24, height: 24),
                      _SavingsRow(label: 'Best-Store Switching (~8.5%)', value: '${formatINR(estSwitch)}/mo'),
                      _SavingsRow(label: 'Auto-Coupons & Cashback', value: '${formatINR(estCoupon)}/mo'),
                      _SavingsRow(label: 'D-Zone +2% Rewards Pts', value: '${formatINR(estRewards)}/mo'),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                _SpendSlider(label: 'Groceries & Daily', value: _spendGroc, max: 25000, onChanged: (v) => setState(() => _spendGroc = v)),
                _SpendSlider(label: 'Fashion & Apparel', value: _spendFashion, max: 20000, onChanged: (v) => setState(() => _spendFashion = v)),
                _SpendSlider(label: 'Mobiles & Electronics', value: _spendTech, max: 30000, onChanged: (v) => setState(() => _spendTech = v)),
                _SpendSlider(label: 'Home & Kitchen', value: _spendHome, max: 20000, onChanged: (v) => setState(() => _spendHome = v)),
              ],
            ),

            // TAB 4: Auto-Coupon Finder
            ListView(
              padding: const EdgeInsets.all(14),
              children: getStoreCouponsForPrice(12000).map((cp) {
                return Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: DZoneTheme.border)),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(cp.storeLabel.toUpperCase(), style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: DZoneTheme.crimson)),
                            Text(cp.title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                            if (cp.estimatedSavings > 0)
                              Text('Est. Save ${formatINR(cp.estimatedSavings)}', style: const TextStyle(fontSize: 11, color: DZoneTheme.emerald, fontWeight: FontWeight.w700)),
                          ],
                        ),
                      ),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.ink),
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: cp.code));
                          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Copied ${cp.code}')));
                        },
                        child: Text(cp.code, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }
}

class _PriceHistoryBottomSheet extends StatefulWidget {
  final AffiliateProduct aff;
  final ValueChanged<List<PriceDropAlert>> onAlertSaved;

  const _PriceHistoryBottomSheet({required this.aff, required this.onAlertSaved});

  @override
  State<_PriceHistoryBottomSheet> createState() => _PriceHistoryBottomSheetState();
}

class _PriceHistoryBottomSheetState extends State<_PriceHistoryBottomSheet> {
  int _days = 90;
  late double _target;
  String _channel = 'app';
  String _notice = '';

  @override
  void initState() {
    super.initState();
    _target = (widget.aff.lowestPartnerPrice * 0.92).roundToDouble();
  }

  @override
  Widget build(BuildContext context) {
    final bundle = generatePriceHistory(widget.aff, days: _days);
    final a = bundle.analysis;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: const Color(0xFFD6CFC5), borderRadius: BorderRadius.circular(4)))),
            const SizedBox(height: 12),
            Text('PRICE HISTORY · ${a.label.toUpperCase()}', style: TextStyle(fontSize: 9.5, letterSpacing: 1.2, fontWeight: FontWeight.w800, color: a.tone)),
            Text(widget.aff.title, style: const TextStyle(fontFamily: 'serif', fontSize: 20, fontWeight: FontWeight.w600)),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _MiniKpi(label: 'LOW', value: formatINR(a.lowestEver), color: DZoneTheme.emerald),
                _MiniKpi(label: 'AVG', value: formatINR(a.averagePrice), color: DZoneTheme.ink),
                _MiniKpi(label: 'HIGH', value: formatINR(a.highestEver), color: DZoneTheme.crimson),
                _MiniKpi(label: 'SCORE', value: '${a.score}/100', color: a.tone),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [7, 30, 90, 180].map((d) {
                final active = _days == d;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(d == 180 ? '6M' : '${d}D', style: const TextStyle(fontSize: 11)),
                    selected: active,
                    selectedColor: DZoneTheme.ink,
                    labelStyle: TextStyle(color: active ? Colors.white : DZoneTheme.ink),
                    onSelected: (_) => setState(() => _days = d),
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 8),
            Container(
              height: 170,
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: DZoneTheme.border)),
              child: CustomPaint(
                size: const Size(double.infinity, 150),
                painter: _HistoryChartPainter(points: bundle.points),
              ),
            ),
            const SizedBox(height: 6),
            Text(a.advice, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: DZoneTheme.ink, borderRadius: BorderRadius.circular(16)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Target Price Alert', style: TextStyle(color: DZoneTheme.gold, fontSize: 12, fontWeight: FontWeight.w700)),
                      Text(formatINR(_target), style: const TextStyle(color: Colors.white, fontSize: 14, fontWeight: FontWeight.w800)),
                    ],
                  ),
                  Slider(
                    value: _target.clamp(widget.aff.lowestPartnerPrice * 0.6, widget.aff.lowestPartnerPrice.toDouble()),
                    min: widget.aff.lowestPartnerPrice * 0.6,
                    max: widget.aff.lowestPartnerPrice.toDouble(),
                    activeColor: DZoneTheme.gold,
                    onChanged: (v) => setState(() => _target = (v / 50).round() * 50.0),
                  ),
                  Row(
                    children: ['app', 'email', 'whatsapp'].map((ch) {
                      final active = _channel == ch;
                      return Expanded(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 3),
                          child: OutlinedButton(
                            style: OutlinedButton.styleFrom(
                              backgroundColor: active ? DZoneTheme.paper : Colors.transparent,
                              foregroundColor: active ? DZoneTheme.ink : Colors.white,
                              side: const BorderSide(color: Colors.white24),
                              padding: const EdgeInsets.symmetric(vertical: 6),
                            ),
                            onPressed: () => setState(() => _channel = ch),
                            child: Text(ch.toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700)),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                      onPressed: () async {
                        final updated = await PriceAlertStore.save(PriceDropAlert(
                          id: 'alert_${DateTime.now().millisecondsSinceEpoch}',
                          productId: widget.aff.id,
                          title: widget.aff.title,
                          imageUrl: widget.aff.imageUrl,
                          currentPrice: widget.aff.lowestPartnerPrice,
                          targetPrice: _target.round(),
                          amazonUrl: widget.aff.amazonUrl,
                          flipkartUrl: widget.aff.flipkartUrl,
                          channel: _channel,
                        ));
                        widget.onAlertSaved(updated);
                        if (mounted) setState(() => _notice = 'Alert saved below ${formatINR(_target)}!');
                      },
                      icon: const Icon(Icons.notifications_active_outlined, size: 16),
                      label: const Text('Save Price Drop Alert', style: TextStyle(fontWeight: FontWeight.w700)),
                    ),
                  ),
                  if (_notice.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(_notice, style: const TextStyle(color: Color(0xFF6EE7B7), fontSize: 11.5, fontWeight: FontWeight.w600)),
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

class _HistoryChartPainter extends CustomPainter {
  final List<PriceHistoryPoint> points;
  const _HistoryChartPainter({required this.points});

  @override
  void paint(Canvas canvas, Size size) {
    if (points.length < 2) return;
    var minP = points.first.best.toDouble();
    var maxP = points.first.best.toDouble();
    for (final p in points) {
      minP = math.min(minP, math.min(p.amazon, p.flipkart).toDouble());
      maxP = math.max(maxP, math.max(p.amazon, p.flipkart).toDouble());
    }
    final span = math.max(1.0, maxP - minP);

    void drawSeries(List<int> values, Color color) {
      final path = Path();
      final fill = Path();
      for (var i = 0; i < values.length; i++) {
        final x = (i / (values.length - 1)) * size.width;
        final y = size.height - ((values[i] - minP) / span) * (size.height - 16) - 8;
        if (i == 0) {
          path.moveTo(x, y);
          fill.moveTo(x, size.height);
          fill.lineTo(x, y);
        } else {
          path.lineTo(x, y);
          fill.lineTo(x, y);
        }
      }
      fill.lineTo(size.width, size.height);
      fill.close();
      canvas.drawPath(
        fill,
        Paint()..color = color.withValues(alpha: 0.14),
      );
      canvas.drawPath(
        path,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    }

    drawSeries(points.map((p) => p.amazon).toList(), const Color(0xFFD97706));
    drawSeries(points.map((p) => p.flipkart).toList(), const Color(0xFF2563EB));
  }

  @override
  bool shouldRepaint(covariant _HistoryChartPainter old) => old.points != points;
}

class _MiniKpi extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _MiniKpi({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 9, color: DZoneTheme.muted, fontWeight: FontWeight.w700)),
        Text(value, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: color)),
      ],
    );
  }
}

class _SavingsRow extends StatelessWidget {
  final String label;
  final String value;
  const _SavingsRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: Color(0xFFC8BFB3), fontSize: 12)),
          Text(value, style: const TextStyle(color: Color(0xFF6EE7B7), fontSize: 12.5, fontWeight: FontWeight.w800)),
        ],
      ),
    );
  }
}

class _SpendSlider extends StatelessWidget {
  final String label;
  final double value;
  final double max;
  final ValueChanged<double> onChanged;
  const _SpendSlider({required this.label, required this.value, required this.max, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: DZoneTheme.border)),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
              Text('${formatINR(value)}/mo', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: DZoneTheme.crimson)),
            ],
          ),
          Slider(value: value, min: 0, max: max, divisions: (max ~/ 500), activeColor: DZoneTheme.crimson, onChanged: onChanged),
        ],
      ),
    );
  }
}
