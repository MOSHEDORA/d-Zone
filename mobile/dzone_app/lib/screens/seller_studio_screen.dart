import 'dart:async';
import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../services/media_helper.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import '../widgets/partner_approval_gate.dart';

class SellerStudioScreen extends StatefulWidget {
  final AppStore store;

  const SellerStudioScreen({super.key, required this.store});

  @override
  State<SellerStudioScreen> createState() => _SellerStudioScreenState();
}

class _SellerStudioScreenState extends State<SellerStudioScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  Timer? _approvalPollTimer;
  bool _loading = true;

  bool get _isApproved =>
      widget.store.sellerStore != null && widget.store.sellerKyc?.isVerified == true;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 4, vsync: this);
    _load();
  }

  @override
  void dispose() {
    _approvalPollTimer?.cancel();
    _tabs.dispose();
    super.dispose();
  }

  void _syncApprovalPoll() {
    if (_isApproved) {
      _approvalPollTimer?.cancel();
      _approvalPollTimer = null;
      return;
    }
    _approvalPollTimer ??= Timer.periodic(const Duration(seconds: 15), (_) async {
      if (!mounted) return;
      final wasApproved = _isApproved;
      await widget.store.refreshSellerWorkspace();
      if (!mounted) return;
      setState(() {});
      if (!wasApproved && _isApproved) {
        _approvalPollTimer?.cancel();
        _approvalPollTimer = null;
        _toast('Approved by Admin! Your Seller Studio is now unlocked.');
      }
    });
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      await widget.store.refreshSellerWorkspace();
    } finally {
      if (mounted) {
        setState(() => _loading = false);
        _syncApprovalPoll();
      }
    }
  }

  void _toast(String msg, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(msg),
          behavior: SnackBarBehavior.floating,
          backgroundColor: isError ? DZoneTheme.crimson : DZoneTheme.ink,
        ),
      );
  }

  Widget _inlineError(String? msg) {
    if (msg == null || msg.trim().isEmpty) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF1F2),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: DZoneTheme.crimson.withValues(alpha: 0.4)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline, size: 17, color: DZoneTheme.crimson),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              msg,
              style: const TextStyle(fontSize: 12, color: DZoneTheme.crimson, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  Widget _inlineInfo(String msg) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: DZoneTheme.sapphire.withValues(alpha: 0.3)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.info_outline, size: 17, color: DZoneTheme.sapphire),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              msg,
              style: const TextStyle(fontSize: 12, color: DZoneTheme.sapphire, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  void _handleAddProductTap() {
    if (widget.store.sellerStore == null) {
      _toast('Set up your Store Profile first.');
      _openStoreSetupSheet(redirectToAddProduct: false);
      return;
    }
    if (widget.store.sellerKyc?.isVerified != true) {
      _toast('Admin KYC approval is required before selling products.', isError: true);
      _openKycUploadSheet('seller', widget.store.sellerStore?.storeName ?? '');
      return;
    }
    _openProductEditor(null);
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    final approved = _isApproved;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          s.sellerStore?.storeName.isNotEmpty == true ? s.sellerStore!.storeName : 'Seller Studio',
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
        backgroundColor: DZoneTheme.topBarDark,
        actions: [
          IconButton(
            tooltip: 'Refresh Seller Studio',
            onPressed: _load,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
        bottom: approved
            ? TabBar(
                controller: _tabs,
                indicatorColor: DZoneTheme.gold,
                labelColor: Colors.white,
                unselectedLabelColor: Colors.white70,
                labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                tabs: const [
                  Tab(text: 'Overview'),
                  Tab(text: 'Products'),
                  Tab(text: 'Orders'),
                  Tab(text: 'Ops'),
                ],
              )
            : null,
      ),
      floatingActionButton: approved
          ? FloatingActionButton.extended(
              backgroundColor: DZoneTheme.crimson,
              foregroundColor: Colors.white,
              onPressed: _handleAddProductTap,
              icon: const Icon(Icons.add_box_outlined),
              label: const Text('Add Product', style: TextStyle(fontWeight: FontWeight.w700)),
            )
          : null,
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: DZoneTheme.crimson))
          : !approved
              ? PartnerApprovalGate(
                  vendorRole: 'seller',
                  hasProfile: s.sellerStore != null,
                  businessName: s.sellerStore?.storeName ?? '',
                  subtitle: s.sellerStore != null
                      ? '${s.sellerStore!.city}${s.sellerStore!.postalCode.isNotEmpty ? " ${s.sellerStore!.postalCode}" : ""}'
                      : '',
                  kycRecord: s.sellerKyc,
                  onRefresh: () async {
                    final wasApproved = _isApproved;
                    await s.refreshSellerWorkspace();
                    if (!mounted) return;
                    setState(() {});
                    _syncApprovalPoll();
                    if (!wasApproved && _isApproved) {
                      _toast('Approved by Admin! Your Seller Studio is now unlocked.');
                    } else if (s.sellerKyc?.isPending == true) {
                      _toast('Still pending Admin review.');
                    }
                  },
                  onEditProfile: () => _openStoreSetupSheet(redirectToAddProduct: false),
                  onUploadKyc: () => _openKycUploadSheet('seller', s.sellerStore?.storeName ?? ''),
                )
              : TabBarView(
                  controller: _tabs,
                  children: [
                    _buildOverviewTab(s),
                    _buildProductsTab(s),
                    _buildOrdersTab(s),
                    _buildOpsTab(s),
                  ],
                ),
    );
  }

  // ==================== TAB 1: OVERVIEW, STORE, KYC, PAYOUTS ====================

  Widget _buildOverviewTab(AppStore s) {
    final score = s.sellerScores[s.user?.uid ?? ''];
    final revenue = s.sellerOrders
        .where((o) => o.status != 'cancelled')
        .fold<double>(0, (sum, o) => sum + o.totalAmount);
    final settled = s.sellerPayouts
        .where((p) => p.status == 'settled')
        .fold<double>(0, (sum, p) => sum + p.amount);
    final kyc = s.sellerKyc;

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        children: [
          if (s.sellerStore == null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: DZoneTheme.orange.withValues(alpha: 0.45)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Row(
                    children: [
                      Icon(Icons.storefront_rounded, color: DZoneTheme.orange, size: 20),
                      SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Complete Store Setup First',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Register your store name, city, PIN code, and selling categories before publishing product listings.',
                    style: TextStyle(fontSize: 12, color: DZoneTheme.ink),
                  ),
                  const SizedBox(height: 10),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                    onPressed: () => _openStoreSetupSheet(redirectToAddProduct: true),
                    icon: const Icon(Icons.rocket_launch_outlined, size: 17),
                    label: const Text('Set Up Store & Add Product'),
                  ),
                ],
              ),
            ),

          // KPI Grid
          Row(
            children: [
              Expanded(child: _KpiCard(label: 'Active Listings', value: '${s.sellerProducts.where((p) => p.status == 'active').length}/${s.sellerProducts.length}', color: DZoneTheme.sapphire)),
              const SizedBox(width: 8),
              Expanded(child: _KpiCard(label: 'Orders', value: '${s.sellerOrders.length}', color: DZoneTheme.crimson)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _KpiCard(label: 'Gross Revenue', value: formatINR(revenue), color: DZoneTheme.emerald)),
              const SizedBox(width: 8),
              Expanded(
                child: _KpiCard(
                  label: 'Reputation Score',
                  value: score != null ? '${score.trustScore.round()}/100' : 'New',
                  color: DZoneTheme.orange,
                ),
              ),
            ],
          ),
          if (score != null) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: DZoneTheme.border),
              ),
              child: Row(
                children: [
                  const Icon(Icons.workspace_premium_outlined, color: DZoneTheme.orange),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${score.tier} · ${score.averageRating.toStringAsFixed(1)}★ (${score.totalReviews} reviews) · ${score.positiveRate.round()}% positive · ${score.sellerCancelledCount} seller cancels',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 14),

          // KYC Status Card
          _SectionCard(
            title: 'Government Proof (KYC)',
            icon: Icons.verified_user_outlined,
            accent: kyc?.isVerified == true
                ? DZoneTheme.emerald
                : kyc?.isRejected == true
                    ? DZoneTheme.crimson
                    : DZoneTheme.orange,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  kyc == null
                      ? 'Not submitted yet. Upload PAN, Aadhaar, GST/Udyam, or Passport for Admin approval.'
                      : 'Status: ${kyc.status.replaceAll('_', ' ').toUpperCase()} · ${kyc.proofType} (${kyc.proofNumberMasked})',
                  style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                ),
                if (kyc != null && kyc.secondaryProofType.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text('Secondary ID: ${kyc.secondaryProofType} (${kyc.secondaryProofNumberMasked})', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                ],
                if (kyc != null && kyc.reviewNote.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text('Admin Note: ${kyc.reviewNote}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                ],
                const SizedBox(height: 10),
                FilledButton.tonalIcon(
                  onPressed: () => _openKycUploadSheet('seller', s.sellerStore?.storeName ?? ''),
                  icon: const Icon(Icons.upload_file_rounded, size: 18),
                  label: Text(kyc == null ? 'Upload Gov Proof' : 'Update / Re-upload KYC'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // Store Profile Card
          _SectionCard(
            title: 'Store Registration & Categories',
            icon: Icons.storefront_outlined,
            accent: DZoneTheme.sapphire,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (s.sellerStore == null)
                  const Text('Register your store name, shop city, PIN code, and selling categories to publish listings.', style: TextStyle(fontSize: 12.5))
                else ...[
                  Text(s.sellerStore!.storeName, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                  Text('${s.sellerStore!.addressLine.isNotEmpty ? "${s.sellerStore!.addressLine}, " : ""}${s.sellerStore!.city} ${s.sellerStore!.postalCode} · ${s.sellerStore!.categoryFocus}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: s.sellerStore!.registeredCategories
                        .map((c) => Chip(
                              label: Text(c, style: const TextStyle(fontSize: 10.5)),
                              visualDensity: VisualDensity.compact,
                            ))
                        .toList(),
                  ),
                ],
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () => _openStoreSetupSheet(),
                  icon: const Icon(Icons.edit_outlined, size: 16),
                  label: Text(s.sellerStore == null ? 'Set Up Store Now' : 'Edit Store & Categories'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // Payouts Card
          _SectionCard(
            title: 'Bank, UPI & Payouts',
            icon: Icons.account_balance_outlined,
            accent: DZoneTheme.emerald,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.payoutProfile == null
                      ? 'Add your bank account or UPI ID to receive settlements.'
                      : '${s.payoutProfile!.bankName} · ••••${s.payoutProfile!.accountLast4} · UPI: ${s.payoutProfile!.upiId.isEmpty ? "—" : s.payoutProfile!.upiId}',
                  style: const TextStyle(fontSize: 12.5),
                ),
                const SizedBox(height: 4),
                Text('Settled payouts: ${formatINR(settled)}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: [
                    OutlinedButton(onPressed: _openPayoutProfileSheet, child: const Text('Edit Bank / UPI')),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                      onPressed: _openRequestPayoutSheet,
                      child: const Text('Request Payout'),
                    ),
                  ],
                ),
                if (s.sellerPayouts.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  const Text('Recent Payouts', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 4),
                  ...s.sellerPayouts.take(6).map((p) => ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text(formatINR(p.amount), style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text('${p.method} · ${p.referenceNote}'),
                        trailing: _Pill(text: p.status.toUpperCase()),
                      )),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ==================== TAB 2: PRODUCTS INVENTORY ====================

  Widget _buildProductsTab(AppStore s) {
    final oosAlerts = s.sellerProducts.where((p) => p.stock <= 0 || p.outOfStockAlertOver30Days).length;
    if (s.sellerProducts.isEmpty) {
      return RefreshIndicator(
        color: DZoneTheme.crimson,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const SizedBox(height: 90),
            const Icon(Icons.inventory_2_outlined, size: 52, color: DZoneTheme.muted),
            const SizedBox(height: 8),
            const Center(child: Text('No products listed yet', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
            const SizedBox(height: 4),
            Center(
              child: Text(
                s.sellerStore == null
                    ? 'Set up your store first, then publish listings or import via AI URL.'
                    : 'Tap "Add Product" to create your first listing or import via AI URL.',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, color: DZoneTheme.muted),
              ),
            ),
            const SizedBox(height: 16),
            Center(
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                onPressed: _handleAddProductTap,
                icon: Icon(s.sellerStore == null ? Icons.storefront_outlined : Icons.add_box_outlined),
                label: Text(s.sellerStore == null ? 'Set Up Store Now' : 'Add Product Listing'),
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        itemCount: s.sellerProducts.length + (oosAlerts > 0 ? 1 : 0),
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, rawIdx) {
          if (oosAlerts > 0 && rawIdx == 0) {
            return Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFFFF1F2),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: DZoneTheme.crimson.withValues(alpha: 0.35)),
              ),
              child: Text(
                '$oosAlerts product(s) are out of stock. Tap a listing menu → Restock +5 or Edit Listing.',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: DZoneTheme.crimson),
              ),
            );
          }
          final idx = oosAlerts > 0 ? rawIdx - 1 : rawIdx;
          final p = s.sellerProducts[idx];
          return Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: p.outOfStockAlertOver30Days ? DZoneTheme.crimson : DZoneTheme.border),
            ),
            child: Row(
              children: [
                DZoneImage(
                  imageUrl: p.galleryImages.isNotEmpty ? p.galleryImages.first : '',
                  baseUrl: s.api.baseUrl,
                  width: 66,
                  height: 66,
                  borderRadius: BorderRadius.circular(10),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text(
                        '${p.category} · Stock: ${p.stock} · PIN: ${p.stockPincode.isEmpty ? "—" : p.stockPincode}',
                        style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted),
                      ),
                      if (p.sizes.isNotEmpty)
                        Text(
                          'Variants: ${p.sizes.take(4).join(", ")}${p.sizes.length > 4 ? " +${p.sizes.length - 4}" : ""}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 10.5, color: DZoneTheme.muted),
                        ),
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(formatINR(p.price), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                          if (p.discountPercent > 0)
                            Text('${p.discountPercent}% OFF', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: DZoneTheme.emerald)),
                          _Pill(text: p.status.toUpperCase()),
                          if (p.stock <= 0)
                            const _Pill(text: 'OUT OF STOCK'),
                        ],
                      ),
                    ],
                  ),
                ),
                PopupMenuButton<String>(
                  onSelected: (act) async {
                    try {
                      if (act == 'edit') {
                        _openProductEditor(p);
                      } else if (act == 'toggle') {
                        final next = p.status == 'active' ? 'paused' : 'active';
                        await s.api.updateProduct(p.productId, {'status': next});
                        _toast('Product set to $next');
                        await _load();
                      } else if (act == 'restock') {
                        final updatedSizeStock = <String, int>{};
                        if (p.sizeStock.isNotEmpty) {
                          final firstKey = p.sizeStock.keys.first;
                          updatedSizeStock.addAll(p.sizeStock);
                          updatedSizeStock[firstKey] = (updatedSizeStock[firstKey] ?? 0) + 5;
                          await s.api.updateProduct(p.productId, {
                            'sizeStock': updatedSizeStock,
                            'stock': p.stock + 5,
                            'status': 'active',
                          });
                        } else {
                          await s.api.updateProduct(p.productId, {'stock': p.stock + 5, 'status': 'active'});
                        }
                        _toast('Added +5 stock');
                        await _load();
                      } else if (act == 'delete') {
                        final ok = await showDialog<bool>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: const Text('Deactivate Listing?'),
                            content: Text('Hide "${p.title}" from the storefront? Order history will be kept.'),
                            actions: [
                              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
                              FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                                onPressed: () => Navigator.pop(ctx, true),
                                child: const Text('Deactivate'),
                              ),
                            ],
                          ),
                        );
                        if (ok != true) return;
                        await s.api.deleteProduct(p.productId);
                        _toast('Product deactivated');
                        await _load();
                      }
                    } catch (e) {
                      _toast(e.toString(), isError: true);
                    }
                  },
                  itemBuilder: (_) => [
                    const PopupMenuItem(value: 'edit', child: Text('Edit Listing')),
                    const PopupMenuItem(value: 'restock', child: Text('Restock +5')),
                    PopupMenuItem(value: 'toggle', child: Text(p.status == 'active' ? 'Pause Listing' : 'Activate Listing')),
                    const PopupMenuItem(value: 'delete', child: Text('Deactivate', style: TextStyle(color: DZoneTheme.crimson))),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  // ==================== TAB 3: SELLER ORDERS ====================

  Widget _buildOrdersTab(AppStore s) {
    if (s.sellerOrders.isEmpty) {
      return RefreshIndicator(
        color: DZoneTheme.crimson,
        onRefresh: _load,
        child: ListView(
          children: const [
            SizedBox(height: 110),
            Center(child: Text('No incoming seller orders yet.', style: TextStyle(color: DZoneTheme.muted))),
          ],
        ),
      );
    }

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        itemCount: s.sellerOrders.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final o = s.sellerOrders[idx];
          // Backend rule: sellers can only transition to 'confirmed', 'packed', or 'cancelled'.
          // 'shipped' and 'delivered' are handled by the Delivery Partner dispatch flow.
          String? nextStatus;
          if (o.status == 'placed') nextStatus = 'confirmed';
          if (o.status == 'confirmed') nextStatus = 'packed';
          final hasDispatch = s.sellerDispatches.any((d) => d.orderId == o.orderId);

          return Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(o.orderNumber, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
                    _Pill(text: o.status.replaceAll('_', ' ').toUpperCase()),
                  ],
                ),
                const SizedBox(height: 4),
                Text(o.productTitle, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                Text('${o.size} × ${o.quantity} · ${o.buyerName} (${o.shippingCity} ${o.shippingPostalCode})', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                if (o.trackingCode.isNotEmpty)
                  Text('Tracking: ${o.trackingCode}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.sapphire, fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Text(formatINR(o.totalAmount), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                    Flexible(
                      child: Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        alignment: WrapAlignment.end,
                        children: [
                          if (o.status == 'packed' && !hasDispatch)
                            OutlinedButton(
                              onPressed: () async {
                                try {
                                  await s.api.createDispatch({
                                    'orderId': o.orderId,
                                    'orderNumber': o.orderNumber,
                                    'sellerId': o.sellerId,
                                    'storeName': o.storeName,
                                    'pickupCity': s.sellerStore?.city ?? '',
                                    'buyerId': o.buyerId,
                                    'buyerName': o.buyerName,
                                    'buyerPhone': o.buyerPhone,
                                    'shippingAddress': o.shippingAddress,
                                    'shippingCity': o.shippingCity,
                                    'shippingPostalCode': o.shippingPostalCode,
                                    'productId': o.productId,
                                    'productTitle': o.productTitle,
                                    'productImage': o.productImage,
                                    'paymentMethod': o.paymentMethod,
                                    'totalAmount': o.totalAmount,
                                  });
                                  _toast('Dispatched to Delivery Team!');
                                  await _load();
                                } catch (e) {
                                  _toast(e.toString(), isError: true);
                                }
                              },
                              child: const Text('Dispatch Rider', style: TextStyle(fontSize: 11.5)),
                            ),
                          if (o.status == 'packed' && hasDispatch)
                            const Chip(
                              label: Text('Awaiting Rider Pickup', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                              visualDensity: VisualDensity.compact,
                            ),
                          if (nextStatus != null)
                            FilledButton(
                              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                              onPressed: () async {
                                try {
                                  await s.api.updateOrderStatus(orderId: o.orderId, status: nextStatus!);
                                  if (nextStatus == 'packed') {
                                    _toast('Order packed & sent to delivery queue!');
                                  } else {
                                    _toast('Order marked $nextStatus');
                                  }
                                  await _load();
                                } catch (e) {
                                  _toast(e.toString(), isError: true);
                                }
                              },
                              child: Text('Mark ${nextStatus[0].toUpperCase()}${nextStatus.substring(1)}', style: const TextStyle(fontSize: 11.5)),
                            ),
                          if (o.status == 'returned_to_seller')
                            FilledButton(
                              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                              onPressed: () async {
                                try {
                                  await s.api.closeOrderReturn(o.orderId);
                                  _toast('Return closed & stock restored!');
                                  await _load();
                                } catch (e) {
                                  _toast(e.toString(), isError: true);
                                }
                              },
                              child: const Text('Close Return & Restock', style: TextStyle(fontSize: 11.5)),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
                if (o.status == 'placed' || o.status == 'confirmed')
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: () async {
                        final ok = await showDialog<bool>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: const Text('Cancel Order?'),
                            content: Text('Cancel ${o.orderNumber}? The buyer will see this cancellation.'),
                            actions: [
                              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep')),
                              FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                                onPressed: () => Navigator.pop(ctx, true),
                                child: const Text('Cancel Order'),
                              ),
                            ],
                          ),
                        );
                        if (ok != true) return;
                        try {
                          await s.api.updateOrderStatus(orderId: o.orderId, status: 'cancelled');
                          _toast('Order cancelled');
                          await _load();
                        } catch (e) {
                          _toast(e.toString(), isError: true);
                        }
                      },
                      child: const Text('Cancel Order', style: TextStyle(fontSize: 11.5, color: DZoneTheme.crimson)),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }

  // ==================== TAB 4: GEO ALERTS, RETURNS & REVIEWS ====================

  Widget _buildOpsTab(AppStore s) {
    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        children: [
          _SectionCard(
            title: 'Nearby Customer Alerts (${s.vendorBroadcasts.length})',
            icon: Icons.radar_rounded,
            accent: DZoneTheme.sapphire,
            child: s.vendorBroadcasts.isEmpty
                ? const Text('No active nearby alerts right now.', style: TextStyle(fontSize: 12.5, color: DZoneTheme.muted))
                : Column(
                    children: s.vendorBroadcasts.map((b) => ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(b.title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                          subtitle: Text('${b.buyerCity} ${b.buyerPostalCode} · ${formatINR(b.amount)} · ${b.status}'),
                          trailing: b.status == 'searching'
                              ? Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    TextButton(
                                      onPressed: () async {
                                        try {
                                          await s.api.respondGeoBroadcast(b.broadcastId, 'decline');
                                          _toast('Alert skipped');
                                          await _load();
                                        } catch (e) {
                                          _toast(e.toString(), isError: true);
                                        }
                                      },
                                      child: const Text('Skip'),
                                    ),
                                    FilledButton(
                                      onPressed: () async {
                                        try {
                                          await s.api.respondGeoBroadcast(b.broadcastId, 'accept');
                                          _toast('Alert accepted!');
                                          await _load();
                                        } catch (e) {
                                          _toast(e.toString(), isError: true);
                                        }
                                      },
                                      child: const Text('Accept'),
                                    ),
                                  ],
                                )
                              : _Pill(text: b.status.toUpperCase()),
                        )).toList(),
                  ),
          ),
          const SizedBox(height: 12),
          _SectionCard(
            title: 'Returns & Replacements (${s.sellerReturns.length})',
            icon: Icons.assignment_return_outlined,
            accent: DZoneTheme.orange,
            child: s.sellerReturns.isEmpty
                ? const Text('No return requests.', style: TextStyle(fontSize: 12.5, color: DZoneTheme.muted))
                : Column(
                    children: s.sellerReturns.map((r) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: DZoneTheme.cream,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text('${r.type.toUpperCase()} · ${r.orderNumber}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                                  _Pill(text: r.status.replaceAll('_', ' ').toUpperCase()),
                                ],
                              ),
                              Text(r.productTitle, style: const TextStyle(fontWeight: FontWeight.w700)),
                              Text('${r.reasonCategory}: ${r.reasonDetail} · ${formatINR(r.refundAmount)}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                              if (r.status == 'requested' || r.status == 'approved' || r.status == 'returned_to_seller')
                                Wrap(
                                  spacing: 8,
                                  alignment: WrapAlignment.end,
                                  children: [
                                    if (r.status == 'requested') ...[
                                      TextButton(
                                        onPressed: () => _openReturnActionDialog(r, 'rejected', 'Reject Return'),
                                        child: const Text('Reject', style: TextStyle(color: DZoneTheme.crimson)),
                                      ),
                                      FilledButton(
                                        onPressed: () => _openReturnActionDialog(
                                          r,
                                          r.type == 'replacement' ? 'replacement_packed' : 'pickup_scheduled',
                                          r.type == 'replacement' ? 'Pack Replacement' : 'Approve & Schedule Pickup',
                                        ),
                                        child: Text(r.type == 'replacement' ? 'Pack Replacement' : 'Schedule Pickup'),
                                      ),
                                    ],
                                    if (r.status == 'approved')
                                      FilledButton(
                                        onPressed: () => _openReturnActionDialog(
                                          r,
                                          r.type == 'replacement' ? 'replacement_packed' : 'pickup_scheduled',
                                          r.type == 'replacement' ? 'Pack Replacement' : 'Schedule Pickup',
                                        ),
                                        child: Text(r.type == 'replacement' ? 'Pack Replacement' : 'Schedule Pickup'),
                                      ),
                                    if (r.status == 'returned_to_seller')
                                      FilledButton(
                                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                                        onPressed: () => _openReturnActionDialog(r, 'completed', 'Complete Refund / Restock'),
                                        child: const Text('Complete & Restock'),
                                      ),
                                  ],
                                ),
                            ],
                          ),
                        )).toList(),
                  ),
          ),
          const SizedBox(height: 12),
          _SectionCard(
            title: 'Customer Reviews (${s.sellerReviews.length})',
            icon: Icons.star_outline_rounded,
            accent: DZoneTheme.crimson,
            child: s.sellerReviews.isEmpty
                ? const Text('No customer reviews yet.', style: TextStyle(fontSize: 12.5, color: DZoneTheme.muted))
                : Column(
                    children: s.sellerReviews.map((rev) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: DZoneTheme.cream,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${"★" * rev.rating}  ${rev.title}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                              Text('${rev.buyerName} on ${rev.productTitle}', style: const TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                              const SizedBox(height: 2),
                              Text(rev.comment, style: const TextStyle(fontSize: 12.5)),
                              if (rev.sellerReply.isNotEmpty)
                                Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text('Your Reply: ${rev.sellerReply}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.emerald, fontWeight: FontWeight.w600)),
                                )
                              else
                                Align(
                                  alignment: Alignment.centerRight,
                                  child: TextButton(
                                    onPressed: () => _openReplyDialog(rev),
                                    child: const Text('Reply'),
                                  ),
                                ),
                            ],
                          ),
                        )).toList(),
                  ),
          ),
        ],
      ),
    );
  }

  void _openReturnActionDialog(ReturnRequest r, String nextStatus, String title) {
    final noteCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: TextField(
          controller: noteCtrl,
          maxLines: 2,
          decoration: const InputDecoration(labelText: 'Resolution Note (optional)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: nextStatus == 'rejected' ? DZoneTheme.crimson : DZoneTheme.emerald,
            ),
            onPressed: () async {
              try {
                await widget.store.api.updateReturnStatus(
                  requestId: r.requestId,
                  status: nextStatus,
                  resolutionNote: noteCtrl.text.trim(),
                );
                if (ctx.mounted) Navigator.pop(ctx);
                _toast('Return updated to ${nextStatus.replaceAll('_', ' ')}');
                await _load();
              } catch (e) {
                _toast(e.toString(), isError: true);
              }
            },
            child: const Text('Confirm'),
          ),
        ],
      ),
    ).then((_) => noteCtrl.dispose());
  }

  // ==================== SHEETS & DIALOGS ====================

  void _openStoreSetupSheet({bool redirectToAddProduct = false}) {
    final s = widget.store;
    final nameCtrl = TextEditingController(text: s.sellerStore?.storeName ?? '');
    final tagCtrl = TextEditingController(text: s.sellerStore?.tagline ?? '');
    final addrCtrl = TextEditingController(text: s.sellerStore?.addressLine ?? s.profile?.addressLine ?? '');
    final cityCtrl = TextEditingController(text: s.sellerStore?.city ?? s.location.city);
    final pinCtrl = TextEditingController(text: s.sellerStore?.postalCode ?? s.location.postalCode);
    final selectedCats = <String>{
      ...(s.sellerStore?.registeredCategories ?? ['Apparel & Fashion']),
    };
    bool saving = false;
    String? formError;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Store Registration & Categories', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (redirectToAddProduct)
                  _inlineInfo('Step 1 of 2: Save your store profile once to unlock Add Product Listing.'),
                _inlineError(formError),
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Store Name *')),
                const SizedBox(height: 8),
                TextField(controller: tagCtrl, decoration: const InputDecoration(labelText: 'Tagline (optional)')),
                const SizedBox(height: 8),
                TextField(controller: addrCtrl, decoration: const InputDecoration(labelText: 'Shop Address (optional)')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'Shop City *'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Shop PIN'))),
                  ],
                ),
                const SizedBox(height: 10),
                const Text('Selling Categories (up to 12)', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: kProductCategories.map((cat) {
                    final on = selectedCats.contains(cat);
                    return FilterChip(
                      label: Text(cat, style: const TextStyle(fontSize: 11)),
                      selected: on,
                      onSelected: (v) => setSheet(() {
                        if (v && selectedCats.length < 12) {
                          selectedCats.add(cat);
                        } else if (!v && selectedCats.length > 1) {
                          selectedCats.remove(cat);
                        }
                      }),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          if (nameCtrl.text.trim().length < 2 || cityCtrl.text.trim().length < 2) {
                            setSheet(() => formError = 'Enter store name and shop city (at least 2 characters each).');
                            return;
                          }
                          setSheet(() {
                            saving = true;
                            formError = null;
                          });
                          try {
                            final cats = selectedCats.toList();
                            final saved = await s.api.saveSellerStore({
                              'storeName': nameCtrl.text.trim(),
                              'tagline': tagCtrl.text.trim(),
                              'addressLine': addrCtrl.text.trim(),
                              'categoryFocus': cats.length == 1 ? cats.first : 'Multi-Category Superstore',
                              'registeredCategories': cats,
                              'city': cityCtrl.text.trim(),
                              'postalCode': pinCtrl.text.trim(),
                              'gstVerified': (s.payoutProfile?.gstNumber.length ?? 0) >= 10,
                            });
                            s.sellerStore = saved;
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Store saved!');
                            await _load();
                            if (redirectToAddProduct && mounted) {
                              _openProductEditor(null);
                            }
                          } catch (e) {
                            setSheet(() => formError = e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : (redirectToAddProduct ? 'Save Store & Continue' : 'Save Store')),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      nameCtrl.dispose();
      tagCtrl.dispose();
      addrCtrl.dispose();
      cityCtrl.dispose();
      pinCtrl.dispose();
    });
  }

  void _openKycUploadSheet(String vendorRole, String defaultBusiness) {
    final bizCtrl = TextEditingController(text: defaultBusiness);
    final legalCtrl = TextEditingController(text: widget.store.profile?.displayName ?? widget.store.user?.displayName ?? '');
    final numCtrl = TextEditingController();
    final secNumCtrl = TextEditingController();
    String proofType = kKycProofTypes.first;
    String secProofType = 'None';
    PickedImagePayload? doc;
    bool saving = false;
    String? formError;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Submit Government Proof (KYC)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                _inlineError(formError),
                TextField(controller: bizCtrl, decoration: const InputDecoration(labelText: 'Store / Business Name *')),
                const SizedBox(height: 8),
                TextField(controller: legalCtrl, decoration: const InputDecoration(labelText: 'Legal Owner Name *')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  key: ValueKey('primary_$proofType'),
                  initialValue: proofType,
                  decoration: const InputDecoration(labelText: 'Primary Government ID Type'),
                  items: kKycProofTypes.map((t) => DropdownMenuItem(value: t, child: Text(t))).toList(),
                  onChanged: (v) => setSheet(() => proofType = v ?? proofType),
                ),
                const SizedBox(height: 8),
                TextField(controller: numCtrl, decoration: const InputDecoration(labelText: 'Primary ID / Registration Number *')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  key: ValueKey('sec_$secProofType'),
                  initialValue: secProofType,
                  decoration: const InputDecoration(labelText: 'Secondary ID Type (optional)'),
                  items: ['None', ...kKycProofTypes].map((t) => DropdownMenuItem(value: t, child: Text(t))).toList(),
                  onChanged: (v) => setSheet(() => secProofType = v ?? 'None'),
                ),
                if (secProofType != 'None') ...[
                  const SizedBox(height: 8),
                  TextField(controller: secNumCtrl, decoration: const InputDecoration(labelText: 'Secondary ID Number')),
                ],
                const SizedBox(height: 10),
                if (doc != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: DZoneImage(
                      imageUrl: doc!.dataUrl,
                      height: 120,
                      borderRadius: BorderRadius.circular(10),
                      fit: BoxFit.contain,
                    ),
                  ),
                OutlinedButton.icon(
                  onPressed: () async {
                    try {
                      final picked = await MediaHelper.pickImageDataUrl(ctx, maxWidth: 1200, maxHeight: 1200, imageQuality: 70);
                      if (picked != null) setSheet(() { doc = picked; formError = null; });
                    } catch (e) {
                      setSheet(() => formError = 'Failed to pick image: $e');
                    }
                  },
                  icon: const Icon(Icons.camera_alt_outlined),
                  label: Text(doc == null ? 'Upload Photo of Gov ID *' : 'Selected: ${doc!.fileName} (Tap to replace)'),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          if (numCtrl.text.trim().length < 5 || doc == null) {
                            setSheet(() => formError = 'Enter a valid ID number and upload your document photo.');
                            return;
                          }
                          setSheet(() {
                            saving = true;
                            formError = null;
                          });
                          try {
                            await widget.store.api.submitKyc(
                              vendorRole: vendorRole,
                              businessName: bizCtrl.text.trim(),
                              legalName: legalCtrl.text.trim(),
                              proofType: proofType,
                              proofNumber: numCtrl.text.trim(),
                              secondaryProofType: secProofType == 'None' ? '' : secProofType,
                              secondaryProofNumber: secProofType == 'None' ? '' : secNumCtrl.text.trim(),
                              documentFileName: doc!.fileName,
                              documentMimeType: doc!.mimeType,
                              documentDataUrl: doc!.dataUrl,
                            );
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('KYC submitted for Admin review!');
                            await _load();
                          } catch (e) {
                            setSheet(() => formError = e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Submitting...' : 'Submit KYC Proof'),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      bizCtrl.dispose();
      legalCtrl.dispose();
      numCtrl.dispose();
      secNumCtrl.dispose();
    });
  }

  void _openPayoutProfileSheet() {
    final p = widget.store.payoutProfile;
    final benCtrl = TextEditingController(text: p?.beneficiaryName ?? widget.store.profile?.displayName ?? '');
    final bankCtrl = TextEditingController(text: p?.bankName ?? '');
    final last4Ctrl = TextEditingController(text: p?.accountLast4 ?? '');
    final ifscCtrl = TextEditingController(text: p?.ifscCode ?? '');
    final upiCtrl = TextEditingController(text: p?.upiId ?? '');
    final gstCtrl = TextEditingController(text: p?.gstNumber ?? '');
    String cycle = p?.settlementCycle ?? 'T+2 Days';
    bool saving = false;
    String? formError;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Bank & UPI Payout Profile', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                _inlineError(formError),
                TextField(controller: benCtrl, decoration: const InputDecoration(labelText: 'Beneficiary Name *')),
                const SizedBox(height: 8),
                TextField(controller: bankCtrl, decoration: const InputDecoration(labelText: 'Bank Name *')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: last4Ctrl, keyboardType: TextInputType.number, maxLength: 4, decoration: const InputDecoration(labelText: 'Last 4 Digits *', counterText: ''))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: ifscCtrl, textCapitalization: TextCapitalization.characters, decoration: const InputDecoration(labelText: 'IFSC Code'))),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(controller: upiCtrl, decoration: const InputDecoration(labelText: 'UPI ID (optional)')),
                const SizedBox(height: 8),
                TextField(controller: gstCtrl, textCapitalization: TextCapitalization.characters, decoration: const InputDecoration(labelText: 'GSTIN (optional)')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  key: ValueKey(cycle),
                  initialValue: const ['Instant', 'T+2 Days', 'Weekly'].contains(cycle) ? cycle : 'T+2 Days',
                  decoration: const InputDecoration(labelText: 'Settlement Cycle'),
                  items: const ['Instant', 'T+2 Days', 'Weekly']
                      .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                      .toList(),
                  onChanged: (v) => setSheet(() => cycle = v ?? cycle),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          final digits = last4Ctrl.text.replaceAll(RegExp(r'\D'), '');
                          if (benCtrl.text.trim().length < 2 || bankCtrl.text.trim().length < 2 || digits.length != 4) {
                            setSheet(() => formError = 'Enter beneficiary name, bank name, and exactly 4 account digits.');
                            return;
                          }
                          setSheet(() {
                            saving = true;
                            formError = null;
                          });
                          try {
                            await widget.store.api.saveMyPayoutProfile({
                              'sellerId': widget.store.user!.uid,
                              'beneficiaryName': benCtrl.text.trim(),
                              'bankName': bankCtrl.text.trim(),
                              'accountLast4': digits,
                              'ifscCode': ifscCtrl.text.trim().toUpperCase(),
                              'upiId': upiCtrl.text.trim(),
                              'gstNumber': gstCtrl.text.trim().toUpperCase(),
                              'settlementCycle': cycle,
                            });
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Payout profile saved!');
                            await _load();
                          } catch (e) {
                            setSheet(() => formError = e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Payout Profile'),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      benCtrl.dispose();
      bankCtrl.dispose();
      last4Ctrl.dispose();
      ifscCtrl.dispose();
      upiCtrl.dispose();
      gstCtrl.dispose();
    });
  }

  void _openRequestPayoutSheet() {
    final amtCtrl = TextEditingController();
    String method = 'Bank Transfer';
    final noteCtrl = TextEditingController();
    String? formError;
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: const Text('Request Payout'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _inlineError(formError),
              TextField(controller: amtCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (INR)')),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                key: ValueKey(method),
                initialValue: method,
                items: const [
                  DropdownMenuItem(value: 'Bank Transfer', child: Text('Bank Transfer')),
                  DropdownMenuItem(value: 'UPI Instant', child: Text('UPI Instant')),
                ],
                onChanged: (v) => setDlg(() => method = v ?? method),
              ),
              const SizedBox(height: 8),
              TextField(controller: noteCtrl, decoration: const InputDecoration(labelText: 'Reference Note')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                final amt = double.tryParse(amtCtrl.text.trim()) ?? 0;
                if (amt <= 0) {
                  setDlg(() => formError = 'Enter an amount greater than ₹0.');
                  return;
                }
                try {
                  await widget.store.api.requestPayout(amount: amt, method: method, referenceNote: noteCtrl.text.trim());
                  if (ctx.mounted) Navigator.pop(ctx);
                  _toast('Payout requested!');
                  await _load();
                } catch (e) {
                  setDlg(() => formError = e.toString());
                }
              },
              child: const Text('Submit'),
            ),
          ],
        ),
      ),
    ).then((_) {
      amtCtrl.dispose();
      noteCtrl.dispose();
    });
  }

  // ==================== FULL PRODUCT EDITOR (WEB PARITY) ====================

  void _openProductEditor(Product? existing) {
    final s = widget.store;
    if (existing == null && s.sellerStore == null) {
      _openStoreSetupSheet(redirectToAddProduct: true);
      return;
    }

    final urlCtrl = TextEditingController();
    final imgUrlInputCtrl = TextEditingController();
    final titleCtrl = TextEditingController(text: existing?.title ?? '');
    final brandCtrl = TextEditingController(text: existing?.brand ?? '');
    final subCtrl = TextEditingController(text: existing?.subCategory ?? '');
    final descCtrl = TextEditingController(text: existing?.description ?? '');
    final priceCtrl = TextEditingController(text: existing != null ? existing.price.toStringAsFixed(0) : '');
    final mrpCtrl = TextEditingController(text: existing != null ? existing.mrp.toStringAsFixed(0) : '');
    final stockCtrl = TextEditingController(text: existing != null ? '${existing.stock}' : '10');
    final pinCtrl = TextEditingController(
      text: existing?.stockPincode.isNotEmpty == true
          ? existing!.stockPincode
          : (s.sellerStore?.postalCode.isNotEmpty == true ? s.sellerStore!.postalCode : s.location.postalCode),
    );
    final colorCtrl = TextEditingController(text: existing?.color ?? '');
    final fabricCtrl = TextEditingController(text: existing?.fabric ?? '');

    String category = existing?.category ??
        (s.sellerStore?.registeredCategories.isNotEmpty == true
            ? s.sellerStore!.registeredCategories.first
            : kProductCategories.first);
    if (!kProductCategories.contains(category)) category = kProductCategories.first;

    String status = existing?.status == 'paused' ? 'paused' : 'active';
    final List<String> imageUrls = existing != null ? List<String>.from(existing.galleryImages) : <String>[];
    String? lastPickedDataUrl;
    String? lastPickedFileName;

    // Dynamic category attributes
    final Map<String, String> attrs = existing != null ? Map<String, String>.from(existing.attributes) : <String, String>{};
    final Map<String, TextEditingController> attrCtrls = {};
    TextEditingController getAttrCtrl(String key) {
      return attrCtrls.putIfAbsent(key, () => TextEditingController(text: attrs[key] ?? ''));
    }

    // Variant / size stock matrix
    bool useMultiVariants = existing != null && (existing.sizes.length > 1 || (existing.sizeStock.length > 1));
    final Map<String, int> variantStock = {};
    final Map<String, TextEditingController> variantCtrls = {};
    void initVariantsForExisting() {
      if (existing != null) {
        if (existing.sizeStock.isNotEmpty) {
          existing.sizeStock.forEach((k, v) {
            variantStock[k] = v;
            variantCtrls[k] = TextEditingController(text: '$v');
          });
        } else {
          for (final sz in existing.sizes) {
            final q = sz == existing.sizes.first ? existing.stock : 0;
            variantStock[sz] = q;
            variantCtrls[sz] = TextEditingController(text: '$q');
          }
        }
      }
    }
    initVariantsForExisting();

    TextEditingController getVariantCtrl(String sz) {
      return variantCtrls.putIfAbsent(sz, () => TextEditingController(text: '${variantStock[sz] ?? 0}'));
    }

    bool extracting = false;
    bool uploadingPhoto = false;
    bool analyzingPhoto = false;
    bool saving = false;
    String? formError;
    String? formInfo;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          final schema = kCategoryAttributeSchemas[category] ?? const <CategoryAttrField>[];
          final presetVariants = variantsForCategory(category);
          final totalVariantStock = variantStock.entries
              .where((e) => presetVariants.contains(e.key) || (existing?.sizes.contains(e.key) ?? false))
              .fold<int>(0, (sum, e) => sum + e.value);

          return Padding(
            padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          existing == null ? 'Add Product Listing' : 'Edit Product Listing',
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                  _inlineError(formError),
                  if (formInfo != null) _inlineInfo(formInfo!),

                  if (existing == null) ...[
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: urlCtrl,
                            decoration: const InputDecoration(
                              labelText: 'AI Auto-fill from Product URL',
                              hintText: 'https://...',
                              isDense: true,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        FilledButton.tonal(
                          onPressed: extracting
                              ? null
                              : () async {
                                  final rawUrl = urlCtrl.text.trim();
                                  if (rawUrl.isEmpty) {
                                    setSheet(() => formError = 'Paste a product URL first.');
                                    return;
                                  }
                                  setSheet(() {
                                    extracting = true;
                                    formError = null;
                                    formInfo = null;
                                  });
                                  try {
                                    final draft = await s.api.extractProductUrl(rawUrl);
                                    // Upload fetched base64 images automatically when available
                                    final newImgs = <String>[];
                                    for (final dataUrl in draft.fetchedImageDataUrls.take(6)) {
                                      try {
                                        final mime = dataUrl.contains('image/png')
                                            ? 'image/png'
                                            : dataUrl.contains('image/webp')
                                                ? 'image/webp'
                                                : 'image/jpeg';
                                        final uploaded = await s.api.uploadProductImage(
                                          fileName: 'imported_${DateTime.now().millisecondsSinceEpoch}.jpg',
                                          mimeType: mime,
                                          dataUrl: dataUrl,
                                        );
                                        if (uploaded.isNotEmpty) newImgs.add(uploaded);
                                        lastPickedDataUrl ??= dataUrl;
                                      } catch (_) {}
                                    }
                                    if (newImgs.isEmpty) {
                                      for (final u in [draft.imageUrl, ...draft.imageUrls]) {
                                        if (u.isNotEmpty && !newImgs.contains(u) && newImgs.length < 6) {
                                          newImgs.add(u);
                                        }
                                      }
                                    }

                                    setSheet(() {
                                      if (draft.title.isNotEmpty) titleCtrl.text = draft.title;
                                      if (draft.brand.isNotEmpty) brandCtrl.text = draft.brand;
                                      if (kProductCategories.contains(draft.category)) category = draft.category;
                                      if (draft.subCategory.isNotEmpty) subCtrl.text = draft.subCategory;
                                      if (draft.description.isNotEmpty) descCtrl.text = draft.description;
                                      if (draft.price > 0) priceCtrl.text = draft.price.toStringAsFixed(0);
                                      if (draft.mrp > 0) mrpCtrl.text = draft.mrp.toStringAsFixed(0);
                                      if (draft.color.isNotEmpty) colorCtrl.text = draft.color;
                                      if (draft.fabric.isNotEmpty) fabricCtrl.text = draft.fabric;
                                      draft.attributes.forEach((k, v) {
                                        attrs[k] = v;
                                        getAttrCtrl(k).text = v;
                                      });
                                      for (final img in newImgs) {
                                        if (!imageUrls.contains(img) && imageUrls.length < 6) {
                                          imageUrls.add(img);
                                        }
                                      }
                                      formInfo = draft.loginWall
                                          ? 'Partial details imported (site requires login). Please verify fields & photos.'
                                          : 'AI auto-filled product details${newImgs.isNotEmpty ? " & ${newImgs.length} photo(s)" : ""}!';
                                    });
                                  } catch (e) {
                                    setSheet(() => formError = 'AI URL extract failed: $e');
                                  } finally {
                                    if (ctx.mounted) setSheet(() => extracting = false);
                                  }
                                },
                          child: Text(extracting ? '...' : 'Extract'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                  ],

                  // Photos Section (Up to 6 images, cover selector, paste URL, DORA Vision)
                  const Text('Product Photos (up to 6)', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  if (imageUrls.isNotEmpty) ...[
                    SizedBox(
                      height: 86,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: imageUrls.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 8),
                        itemBuilder: (_, i) {
                          final u = imageUrls[i];
                          return Stack(
                            children: [
                              GestureDetector(
                                onTap: () {
                                  if (i == 0) return;
                                  setSheet(() {
                                    final item = imageUrls.removeAt(i);
                                    imageUrls.insert(0, item);
                                  });
                                },
                                child: DZoneImage(
                                  imageUrl: u,
                                  baseUrl: s.api.baseUrl,
                                  width: 82,
                                  height: 82,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              if (i == 0)
                                Positioned(
                                  bottom: 4,
                                  left: 4,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                    decoration: BoxDecoration(color: DZoneTheme.crimson, borderRadius: BorderRadius.circular(6)),
                                    child: const Text('COVER', style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w800, color: Colors.white)),
                                  ),
                                ),
                              Positioned(
                                top: 2,
                                right: 2,
                                child: InkWell(
                                  onTap: () => setSheet(() => imageUrls.removeAt(i)),
                                  child: Container(
                                    padding: const EdgeInsets.all(2),
                                    decoration: const BoxDecoration(color: Colors.black54, shape: BoxShape.circle),
                                    child: const Icon(Icons.close, size: 13, color: Colors.white),
                                  ),
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text('Tip: Tap any photo to set it as the Cover image.', style: TextStyle(fontSize: 10.5, color: DZoneTheme.muted)),
                    const SizedBox(height: 6),
                  ],
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      OutlinedButton.icon(
                        onPressed: (uploadingPhoto || imageUrls.length >= 6)
                            ? null
                            : () async {
                                try {
                                  final picked = await MediaHelper.pickImageDataUrl(ctx, maxWidth: 1000, maxHeight: 1000, imageQuality: 72);
                                  if (picked == null) return;
                                  setSheet(() {
                                    uploadingPhoto = true;
                                    formError = null;
                                  });
                                  final uploaded = await s.api.uploadProductImage(
                                    fileName: picked.fileName,
                                    mimeType: picked.mimeType,
                                    dataUrl: picked.dataUrl,
                                  );
                                  setSheet(() {
                                    if (uploaded.isNotEmpty && !imageUrls.contains(uploaded)) {
                                      imageUrls.add(uploaded);
                                    }
                                    lastPickedDataUrl = picked.dataUrl;
                                    lastPickedFileName = picked.fileName;
                                    formInfo = 'Photo uploaded (${imageUrls.length}/6).';
                                  });
                                } catch (e) {
                                  setSheet(() => formError = 'Photo upload failed: $e');
                                } finally {
                                  if (ctx.mounted) setSheet(() => uploadingPhoto = false);
                                }
                              },
                        icon: const Icon(Icons.add_a_photo_outlined, size: 17),
                        label: Text(uploadingPhoto ? 'Uploading...' : 'Add Photo (${imageUrls.length}/6)'),
                      ),
                      if (lastPickedDataUrl != null)
                        FilledButton.tonalIcon(
                          onPressed: analyzingPhoto
                              ? null
                              : () async {
                                  setSheet(() {
                                    analyzingPhoto = true;
                                    formError = null;
                                  });
                                  try {
                                    final vision = await s.api.analyzeProductImage(
                                      dataUrl: lastPickedDataUrl!,
                                      fileName: lastPickedFileName ?? 'product.jpg',
                                      hintText: titleCtrl.text.trim(),
                                    );
                                    setSheet(() {
                                      if (vision.color.isNotEmpty && colorCtrl.text.trim().isEmpty) colorCtrl.text = vision.color;
                                      if (vision.fabric.isNotEmpty && fabricCtrl.text.trim().isEmpty) fabricCtrl.text = vision.fabric;
                                      if (vision.subCategory.isNotEmpty && subCtrl.text.trim().isEmpty) subCtrl.text = vision.subCategory;
                                      if (vision.category.isNotEmpty && !vision.needsProductDetails && kProductCategories.contains(vision.category)) {
                                        category = vision.category;
                                      }
                                      if (vision.suggestedTitle.isNotEmpty && titleCtrl.text.trim().isEmpty) titleCtrl.text = vision.suggestedTitle;
                                      if (vision.suggestedDescription.isNotEmpty && descCtrl.text.trim().isEmpty) descCtrl.text = vision.suggestedDescription;
                                      if (vision.needsProductDetails) {
                                        formInfo = vision.message.isNotEmpty
                                            ? vision.message
                                            : 'Detected color ${vision.color}. Enter product title & category manually.';
                                      } else {
                                        formInfo = vision.message.isNotEmpty
                                            ? vision.message
                                            : 'DORA Vision applied photo attributes!';
                                      }
                                    });
                                  } catch (e) {
                                    setSheet(() => formError = 'Vision analyze failed: $e');
                                  } finally {
                                    if (ctx.mounted) setSheet(() => analyzingPhoto = false);
                                  }
                                },
                          icon: const Icon(Icons.auto_awesome, size: 16),
                          label: Text(analyzingPhoto ? 'Analyzing...' : 'DORA Vision Fill'),
                        ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: imgUrlInputCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Or paste direct Image URL',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      TextButton(
                        onPressed: () {
                          final u = imgUrlInputCtrl.text.trim();
                          if (u.startsWith('http://') || u.startsWith('https://')) {
                            if (imageUrls.length >= 6) {
                              setSheet(() => formError = 'Maximum 6 photos allowed.');
                              return;
                            }
                            setSheet(() {
                              if (!imageUrls.contains(u)) imageUrls.add(u);
                              imgUrlInputCtrl.clear();
                              formError = null;
                            });
                          } else {
                            setSheet(() => formError = 'Enter a valid http:// or https:// image URL.');
                          }
                        },
                        child: const Text('Add URL'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),

                  // Core Fields
                  TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Product Title *')),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    key: ValueKey('cat_$category'),
                    initialValue: category,
                    decoration: const InputDecoration(labelText: 'Category *'),
                    items: kProductCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                    onChanged: (v) {
                      if (v == null) return;
                      setSheet(() {
                        category = v;
                        if (v == 'Groceries & Essentials' || v == 'Food & Restaurants') {
                          attrs['deliveryType'] = 'quick';
                        } else if ((attrs['deliveryType'] ?? '').isEmpty) {
                          attrs['deliveryType'] = 'normal';
                        }
                      });
                    },
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: brandCtrl, decoration: const InputDecoration(labelText: 'Brand'))),
                      const SizedBox(width: 8),
                      Expanded(child: TextField(controller: subCtrl, decoration: const InputDecoration(labelText: 'Sub-category'))),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: colorCtrl, decoration: InputDecoration(labelText: colorLabelForCategory(category)))),
                      const SizedBox(width: 8),
                      Expanded(child: TextField(controller: fabricCtrl, decoration: InputDecoration(labelText: fabricLabelForCategory(category)))),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: priceCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Selling Price ₹ *'))),
                      const SizedBox(width: 8),
                      Expanded(child: TextField(controller: mrpCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'MRP ₹'))),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Builder(
                    builder: (_) {
                      final isQuickOnlyCat = category == 'Groceries & Essentials' || category == 'Food & Restaurants';
                      final currentDeliveryType = isQuickOnlyCat
                          ? 'quick'
                          : ((attrs['deliveryType'] ?? 'normal').toLowerCase() == 'quick' ? 'quick' : 'normal');
                      return DropdownButtonFormField<String>(
                        key: ValueKey('deltype_${category}_$currentDeliveryType'),
                        initialValue: currentDeliveryType,
                        decoration: InputDecoration(
                          labelText: 'Delivery Category',
                          helperText: isQuickOnlyCat
                              ? 'Groceries & Food are always Quick Delivery.'
                              : 'Defaults to Normal only. Quick items show in both Quick & Normal tabs.',
                        ),
                        items: isQuickOnlyCat
                            ? const [
                                DropdownMenuItem(value: 'quick', child: Text('Quick Delivery (Same-Day)')),
                              ]
                            : const [
                                DropdownMenuItem(value: 'normal', child: Text('Normal Delivery (Default · 2–7 Days)')),
                                DropdownMenuItem(value: 'quick', child: Text('Quick Delivery (Quick & Normal Tabs)')),
                              ],
                        onChanged: isQuickOnlyCat
                            ? null
                            : (v) => setSheet(() => attrs['deliveryType'] = v ?? 'normal'),
                      );
                    },
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Stock PIN Code'))),
                      const SizedBox(width: 8),
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          key: ValueKey('status_$status'),
                          initialValue: status,
                          decoration: const InputDecoration(labelText: 'Listing Status'),
                          items: const [
                            DropdownMenuItem(value: 'active', child: Text('Active')),
                            DropdownMenuItem(value: 'paused', child: Text('Paused')),
                          ],
                          onChanged: (v) => setSheet(() => status = v ?? status),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),

                  // Stock / Variants Matrix
                  SwitchListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Multiple Sizes / Variants Stock', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                    subtitle: Text(
                      useMultiVariants ? 'Total stock: $totalVariantStock units' : 'Single variant (${presetVariants.first})',
                      style: const TextStyle(fontSize: 11, color: DZoneTheme.muted),
                    ),
                    value: useMultiVariants,
                    onChanged: (v) => setSheet(() {
                      useMultiVariants = v;
                      if (v && variantStock.isEmpty) {
                        final baseStock = int.tryParse(stockCtrl.text.trim()) ?? 10;
                        variantStock[presetVariants.first] = baseStock;
                        getVariantCtrl(presetVariants.first).text = '$baseStock';
                      }
                    }),
                  ),
                  if (!useMultiVariants)
                    TextField(
                      controller: stockCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Stock Quantity *'),
                    )
                  else
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: presetVariants.map((sz) {
                        final ctrl = getVariantCtrl(sz);
                        return SizedBox(
                          width: 96,
                          child: TextField(
                            controller: ctrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(labelText: sz, isDense: true),
                            onChanged: (v) => setSheet(() {
                              variantStock[sz] = int.tryParse(v.trim()) ?? 0;
                            }),
                          ),
                        );
                      }).toList(),
                    ),
                  const SizedBox(height: 8),

                  // Category-specific dynamic attributes
                  if (schema.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text('$category Details', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 6),
                    ...schema.map((field) {
                      if (field.options.isNotEmpty) {
                        final current = attrs[field.key];
                        final validVal = current != null && field.options.contains(current) ? current : null;
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: DropdownButtonFormField<String>(
                            key: ValueKey('attr_${category}_${field.key}_${validVal ?? ""}'),
                            initialValue: validVal,
                            decoration: InputDecoration(labelText: '${field.label}${field.required ? " *" : ""}'),
                            items: field.options.map((opt) => DropdownMenuItem(value: opt, child: Text(opt))).toList(),
                            onChanged: (v) => setSheet(() => attrs[field.key] = v ?? ''),
                          ),
                        );
                      }
                      final c = getAttrCtrl(field.key);
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: TextField(
                          controller: c,
                          decoration: InputDecoration(
                            labelText: '${field.label}${field.required ? " *" : ""}',
                            hintText: field.placeholder,
                          ),
                          onChanged: (v) => attrs[field.key] = v.trim(),
                        ),
                      );
                    }),
                  ],

                  const SizedBox(height: 4),
                  TextField(controller: descCtrl, maxLines: 3, decoration: const InputDecoration(labelText: 'Description')),
                  const SizedBox(height: 14),

                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson, minimumSize: const Size.fromHeight(48)),
                    onPressed: saving
                        ? null
                        : () async {
                            final title = titleCtrl.text.trim();
                            final price = double.tryParse(priceCtrl.text.trim()) ?? 0;
                            final mrp = double.tryParse(mrpCtrl.text.trim()) ?? price;
                            if (title.length < 2) {
                              setSheet(() => formError = 'Enter a product title (at least 2 characters).');
                              return;
                            }
                            if (price <= 0) {
                              setSheet(() => formError = 'Enter a valid selling price greater than ₹0.');
                              return;
                            }

                            final Map<String, int> sizeStockPayload = {};
                            int totalStock = 0;
                            if (useMultiVariants) {
                              for (final sz in presetVariants) {
                                final q = int.tryParse(getVariantCtrl(sz).text.trim()) ?? 0;
                                if (q > 0) {
                                  sizeStockPayload[sz] = q;
                                  totalStock += q;
                                }
                              }
                              if (sizeStockPayload.isEmpty) {
                                setSheet(() => formError = 'Enter stock quantity (> 0) for at least one variant, or switch off Multiple Sizes.');
                                return;
                              }
                            } else {
                              totalStock = int.tryParse(stockCtrl.text.trim()) ?? 0;
                              if (totalStock < 0) totalStock = 0;
                              final defaultSize = (existing != null && existing.sizes.isNotEmpty)
                                  ? existing.sizes.first
                                  : presetVariants.first;
                              sizeStockPayload[defaultSize] = totalStock;
                            }

                            setSheet(() {
                              saving = true;
                              formError = null;
                            });
                            try {
                              // Auto-register category if seller hasn't registered it yet
                              final storeCats = s.sellerStore?.registeredCategories ?? const [];
                              if (s.sellerStore != null && !storeCats.contains(category)) {
                                try {
                                  final updatedCats = {...storeCats, category}.take(12).toList();
                                  s.sellerStore = await s.api.registerSellerCategories(updatedCats);
                                } catch (_) {}
                              }

                              final cleanAttrs = <String, String>{};
                              for (final field in schema) {
                                final val = field.options.isNotEmpty
                                    ? (attrs[field.key] ?? '').trim()
                                    : getAttrCtrl(field.key).text.trim();
                                if (val.isNotEmpty) cleanAttrs[field.key] = val;
                              }
                              final isQuickOnlyCat = category == 'Groceries & Essentials' || category == 'Food & Restaurants';
                              final resolvedDeliveryType = isQuickOnlyCat
                                  ? 'quick'
                                  : ((attrs['deliveryType'] ?? 'normal').toLowerCase() == 'quick' ? 'quick' : 'normal');
                              cleanAttrs['deliveryType'] = resolvedDeliveryType;

                              final payload = <String, dynamic>{
                                'title': title,
                                'brand': brandCtrl.text.trim().isEmpty
                                    ? (s.sellerStore?.storeName ?? 'D-Zone')
                                    : brandCtrl.text.trim(),
                                'category': category,
                                'subCategory': subCtrl.text.trim().isEmpty ? 'General' : subCtrl.text.trim(),
                                'description': descCtrl.text.trim(),
                                'price': price,
                                'mrp': mrp < price ? price : mrp,
                                'stock': totalStock,
                                'stockPincode': pinCtrl.text.trim(),
                                'deliveryType': resolvedDeliveryType,
                                'sizes': sizeStockPayload.keys.toList(),
                                'sizeStock': sizeStockPayload,
                                'color': colorCtrl.text.trim().isEmpty ? 'Standard' : colorCtrl.text.trim(),
                                'fabric': fabricCtrl.text.trim().isEmpty ? 'Standard' : fabricCtrl.text.trim(),
                                'status': status,
                                'attributes': cleanAttrs,
                                if (imageUrls.isNotEmpty) 'imageUrl': imageUrls.first,
                                if (imageUrls.isNotEmpty) 'imageUrls': imageUrls,
                              };

                              if (existing == null) {
                                await s.api.createProduct(payload);
                                _toast('Product published live!');
                              } else {
                                await s.api.updateProduct(existing.productId, payload);
                                _toast('Product updated!');
                              }

                              // Fire-and-forget vision training when a new photo was picked
                              if (lastPickedDataUrl != null) {
                                s.api.trainProductImage(
                                  dataUrl: lastPickedDataUrl!,
                                  color: colorCtrl.text.trim(),
                                  fabric: fabricCtrl.text.trim(),
                                  subCategory: subCtrl.text.trim(),
                                  title: title,
                                ).catchError((_) {});
                              }

                              if (ctx.mounted) Navigator.pop(ctx);
                              await _load();
                            } catch (e) {
                              setSheet(() => formError = e.toString());
                            } finally {
                              if (ctx.mounted) setSheet(() => saving = false);
                            }
                          },
                    child: Text(saving ? 'Saving...' : (existing == null ? 'Publish Listing' : 'Save Changes')),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    ).then((_) {
      urlCtrl.dispose();
      imgUrlInputCtrl.dispose();
      titleCtrl.dispose();
      brandCtrl.dispose();
      subCtrl.dispose();
      descCtrl.dispose();
      priceCtrl.dispose();
      mrpCtrl.dispose();
      stockCtrl.dispose();
      pinCtrl.dispose();
      colorCtrl.dispose();
      fabricCtrl.dispose();
      for (final c in attrCtrls.values) {
        c.dispose();
      }
      for (final c in variantCtrls.values) {
        c.dispose();
      }
    });
  }

  void _openReplyDialog(CustomerReview rev) {
    final ctrl = TextEditingController();
    String? formError;
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: const Text('Reply to Review'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _inlineError(formError),
              TextField(controller: ctrl, maxLines: 3, decoration: const InputDecoration(hintText: 'Thank you for your feedback...')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                if (ctrl.text.trim().isEmpty) {
                  setDlg(() => formError = 'Enter a reply message.');
                  return;
                }
                try {
                  await widget.store.api.replyToReview(rev.reviewId, ctrl.text);
                  if (ctx.mounted) Navigator.pop(ctx);
                  _toast('Reply posted!');
                  await _load();
                } catch (e) {
                  setDlg(() => formError = e.toString());
                }
              },
              child: const Text('Post Reply'),
            ),
          ],
        ),
      ),
    ).then((_) => ctrl.dispose());
  }
}

class _KpiCard extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _KpiCard({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: DZoneTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted, fontWeight: FontWeight.w600)),
          const SizedBox(height: 4),
          Text(value, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: color)),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  final String title;
  final IconData icon;
  final Color accent;
  final Widget child;
  const _SectionCard({required this.title, required this.icon, required this.accent, required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: DZoneTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: accent),
              const SizedBox(width: 8),
              Expanded(child: Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800))),
            ],
          ),
          const Divider(height: 18),
          child,
        ],
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  final String text;
  const _Pill({required this.text});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(color: const Color(0xFFFFF1F2), borderRadius: BorderRadius.circular(10)),
      child: Text(text, style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: DZoneTheme.crimson)),
    );
  }
}
