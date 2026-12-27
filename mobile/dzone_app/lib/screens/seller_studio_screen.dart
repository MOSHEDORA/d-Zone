import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../services/media_helper.dart';
import '../theme/dzone_theme.dart';

class SellerStudioScreen extends StatefulWidget {
  final AppStore store;

  const SellerStudioScreen({super.key, required this.store});

  @override
  State<SellerStudioScreen> createState() => _SellerStudioScreenState();
}

class _SellerStudioScreenState extends State<SellerStudioScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 4, vsync: this);
    _load();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      await widget.store.refreshSellerWorkspace();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(content: Text(msg), behavior: SnackBarBehavior.floating, backgroundColor: DZoneTheme.ink),
      );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          s.sellerStore?.storeName.isNotEmpty == true ? s.sellerStore!.storeName : 'Seller Studio',
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
        backgroundColor: DZoneTheme.topBarDark,
        bottom: TabBar(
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
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: DZoneTheme.crimson,
        foregroundColor: Colors.white,
        onPressed: () => _openProductEditor(null),
        icon: const Icon(Icons.add_box_outlined),
        label: const Text('Add Product', style: TextStyle(fontWeight: FontWeight.w700)),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: DZoneTheme.crimson))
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
    final kyc = s.sellerKyc;

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        children: [
          // KPI Grid
          Row(
            children: [
              Expanded(child: _KpiCard(label: 'Active Listings', value: '${s.sellerProducts.length}', color: DZoneTheme.sapphire)),
              const SizedBox(width: 8),
              Expanded(child: _KpiCard(label: 'Orders', value: '${s.sellerOrders.length}', color: DZoneTheme.crimson)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _KpiCard(label: 'Revenue', value: formatINR(revenue), color: DZoneTheme.emerald)),
              const SizedBox(width: 8),
              Expanded(
                child: _KpiCard(
                  label: 'Seller Score',
                  value: score != null ? '${score.averageRating.toStringAsFixed(1)}★' : 'New',
                  color: DZoneTheme.orange,
                ),
              ),
            ],
          ),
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
                if (kyc != null && kyc.reviewNote.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text('Note: ${kyc.reviewNote}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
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
                  Text('${s.sellerStore!.city} ${s.sellerStore!.postalCode} · ${s.sellerStore!.categoryFocus}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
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
                  onPressed: _openStoreSetupSheet,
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
                  ...s.sellerPayouts.take(5).map((p) => ListTile(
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
    if (s.sellerProducts.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 110),
          Icon(Icons.inventory_2_outlined, size: 52, color: DZoneTheme.muted),
          SizedBox(height: 8),
          Center(child: Text('No products listed yet', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
          SizedBox(height: 4),
          Center(child: Text('Tap "Add Product" to create your first listing or import via URL AI.', style: TextStyle(fontSize: 12, color: DZoneTheme.muted))),
        ],
      );
    }

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        itemCount: s.sellerProducts.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final p = s.sellerProducts[idx];
          final img = p.resolveImageUrl(s.api.baseUrl);
          return Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: SizedBox(
                    width: 64,
                    height: 64,
                    child: img.isNotEmpty
                        ? Image.network(img, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const Icon(Icons.image_outlined))
                        : Container(color: const Color(0xFFF4F0EA), child: const Icon(Icons.inventory_2_outlined)),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text('${p.category} · Stock: ${p.stock} · PIN: ${p.stockPincode.isEmpty ? "—" : p.stockPincode}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Text(formatINR(p.price), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                          const SizedBox(width: 8),
                          _Pill(text: p.status.toUpperCase()),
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
                        await s.api.updateProduct(p.productId, {'stock': p.stock + 5, 'status': 'active'});
                        _toast('Added +5 stock');
                        await _load();
                      } else if (act == 'delete') {
                        await s.api.deleteProduct(p.productId);
                        _toast('Product deactivated');
                        await _load();
                      }
                    } catch (e) {
                      _toast(e.toString());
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
      return ListView(
        children: const [
          SizedBox(height: 110),
          Center(child: Text('No incoming seller orders yet.', style: TextStyle(color: DZoneTheme.muted))),
        ],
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
          String? nextStatus;
          if (o.status == 'placed') nextStatus = 'confirmed';
          if (o.status == 'confirmed') nextStatus = 'packed';
          if (o.status == 'packed') nextStatus = 'shipped';
          if (o.status == 'shipped') nextStatus = 'delivered';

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
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(formatINR(o.totalAmount), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                    Wrap(
                      spacing: 6,
                      children: [
                        if (o.status == 'packed')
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
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('Dispatch Rider', style: TextStyle(fontSize: 11.5)),
                          ),
                        if (nextStatus != null)
                          FilledButton(
                            style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                            onPressed: () async {
                              try {
                                await s.api.updateOrderStatus(orderId: o.orderId, status: nextStatus!);
                                _toast('Order marked $nextStatus');
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: Text('Mark ${nextStatus[0].toUpperCase()}${nextStatus.substring(1)}', style: const TextStyle(fontSize: 11.5)),
                          ),
                      ],
                    ),
                  ],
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
                                        await s.api.respondGeoBroadcast(b.broadcastId, 'decline');
                                        await _load();
                                      },
                                      child: const Text('Skip'),
                                    ),
                                    FilledButton(
                                      onPressed: () async {
                                        await s.api.respondGeoBroadcast(b.broadcastId, 'accept');
                                        _toast('Alert accepted!');
                                        await _load();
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
                                  _Pill(text: r.status.toUpperCase()),
                                ],
                              ),
                              Text(r.productTitle, style: const TextStyle(fontWeight: FontWeight.w700)),
                              Text('${r.reasonCategory} · ${formatINR(r.refundAmount)}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                              if (r.status == 'requested')
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.end,
                                  children: [
                                    TextButton(
                                      onPressed: () async {
                                        await s.api.updateReturnStatus(requestId: r.requestId, status: 'rejected', resolutionNote: 'Declined by seller');
                                        await _load();
                                      },
                                      child: const Text('Reject', style: TextStyle(color: DZoneTheme.crimson)),
                                    ),
                                    FilledButton(
                                      onPressed: () async {
                                        await s.api.updateReturnStatus(requestId: r.requestId, status: 'approved', resolutionNote: 'Approved by seller');
                                        await _load();
                                      },
                                      child: const Text('Approve'),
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

  // ==================== SHEETS & DIALOGS ====================

  void _openStoreSetupSheet() {
    final s = widget.store;
    final nameCtrl = TextEditingController(text: s.sellerStore?.storeName ?? '');
    final tagCtrl = TextEditingController(text: s.sellerStore?.tagline ?? '');
    final cityCtrl = TextEditingController(text: s.sellerStore?.city ?? s.location.city);
    final pinCtrl = TextEditingController(text: s.sellerStore?.postalCode ?? s.location.postalCode);
    final selectedCats = <String>{
      ...(s.sellerStore?.registeredCategories ?? ['Apparel & Fashion']),
    };
    bool saving = false;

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
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Store Name')),
                const SizedBox(height: 8),
                TextField(controller: tagCtrl, decoration: const InputDecoration(labelText: 'Tagline (optional)')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'Shop City'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Shop PIN'))),
                  ],
                ),
                const SizedBox(height: 10),
                const Text('Selling Categories', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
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
                        if (v) {
                          selectedCats.add(cat);
                        } else if (selectedCats.length > 1) {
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
                            _toast('Enter store name and shop city.');
                            return;
                          }
                          setSheet(() => saving = true);
                          try {
                            final cats = selectedCats.toList();
                            await s.api.saveSellerStore({
                              'storeName': nameCtrl.text.trim(),
                              'tagline': tagCtrl.text.trim(),
                              'categoryFocus': cats.length == 1 ? cats.first : 'Multi-Category Superstore',
                              'registeredCategories': cats,
                              'city': cityCtrl.text.trim(),
                              'postalCode': pinCtrl.text.trim(),
                              'gstVerified': (s.payoutProfile?.gstNumber.length ?? 0) >= 10,
                            });
                            await s.api.upsertVendorLocation({
                              'vendorType': 'seller',
                              'businessName': nameCtrl.text.trim(),
                              'ownerName': s.profile?.displayName ?? s.user?.displayName ?? '',
                              'categories': cats,
                              'city': cityCtrl.text.trim(),
                              'postalCode': pinCtrl.text.trim(),
                              'hasCoords': false,
                              'isOnline': s.sellerKyc?.isVerified ?? false,
                            }).catchError((_) {});
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Store saved!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Store'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openKycUploadSheet(String vendorRole, String defaultBusiness) {
    final bizCtrl = TextEditingController(text: defaultBusiness);
    final legalCtrl = TextEditingController(text: widget.store.profile?.displayName ?? widget.store.user?.displayName ?? '');
    final numCtrl = TextEditingController();
    String proofType = kKycProofTypes.first;
    PickedImagePayload? doc;
    bool saving = false;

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
                TextField(controller: bizCtrl, decoration: const InputDecoration(labelText: 'Store / Business Name')),
                const SizedBox(height: 8),
                TextField(controller: legalCtrl, decoration: const InputDecoration(labelText: 'Legal Owner Name')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: proofType,
                  decoration: const InputDecoration(labelText: 'Government ID Type'),
                  items: kKycProofTypes.map((t) => DropdownMenuItem(value: t, child: Text(t))).toList(),
                  onChanged: (v) => setSheet(() => proofType = v ?? proofType),
                ),
                const SizedBox(height: 8),
                TextField(controller: numCtrl, decoration: const InputDecoration(labelText: 'ID / Registration Number')),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: () async {
                    final picked = await MediaHelper.pickImageDataUrl(ctx, maxWidth: 1200, maxHeight: 1200, imageQuality: 70);
                    if (picked != null) setSheet(() => doc = picked);
                  },
                  icon: const Icon(Icons.camera_alt_outlined),
                  label: Text(doc == null ? 'Upload Photo of Gov ID' : 'Selected: ${doc!.fileName}'),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          if (numCtrl.text.trim().length < 6 || doc == null) {
                            _toast('Enter valid ID number and upload document photo.');
                            return;
                          }
                          setSheet(() => saving = true);
                          try {
                            await widget.store.api.submitKyc(
                              vendorRole: vendorRole,
                              businessName: bizCtrl.text,
                              legalName: legalCtrl.text,
                              proofType: proofType,
                              proofNumber: numCtrl.text,
                              documentFileName: doc!.fileName,
                              documentMimeType: doc!.mimeType,
                              documentDataUrl: doc!.dataUrl,
                            );
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('KYC submitted for Admin review!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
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
    );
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
                TextField(controller: benCtrl, decoration: const InputDecoration(labelText: 'Beneficiary Name')),
                const SizedBox(height: 8),
                TextField(controller: bankCtrl, decoration: const InputDecoration(labelText: 'Bank Name')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: last4Ctrl, keyboardType: TextInputType.number, maxLength: 4, decoration: const InputDecoration(labelText: 'Last 4 Digits', counterText: ''))),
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
                          setSheet(() => saving = true);
                          try {
                            await widget.store.api.saveMyPayoutProfile({
                              'sellerId': widget.store.user!.uid,
                              'beneficiaryName': benCtrl.text.trim(),
                              'bankName': bankCtrl.text.trim(),
                              'accountLast4': last4Ctrl.text.trim(),
                              'ifscCode': ifscCtrl.text.trim().toUpperCase(),
                              'upiId': upiCtrl.text.trim(),
                              'gstNumber': gstCtrl.text.trim().toUpperCase(),
                              'settlementCycle': cycle,
                            });
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Payout profile saved!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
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
    );
  }

  void _openRequestPayoutSheet() {
    final amtCtrl = TextEditingController();
    String method = 'Bank Transfer';
    final noteCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Request Payout'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: amtCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (INR)')),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: method,
              items: const [
                DropdownMenuItem(value: 'Bank Transfer', child: Text('Bank Transfer')),
                DropdownMenuItem(value: 'UPI Instant', child: Text('UPI Instant')),
              ],
              onChanged: (v) => method = v ?? method,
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
              if (amt <= 0) return;
              try {
                await widget.store.api.requestPayout(amount: amt, method: method, referenceNote: noteCtrl.text.trim());
                if (ctx.mounted) Navigator.pop(ctx);
                _toast('Payout requested!');
                await _load();
              } catch (e) {
                _toast(e.toString());
              }
            },
            child: const Text('Submit'),
          ),
        ],
      ),
    );
  }

  void _openProductEditor(Product? existing) {
    final s = widget.store;
    final urlCtrl = TextEditingController();
    final titleCtrl = TextEditingController(text: existing?.title ?? '');
    final brandCtrl = TextEditingController(text: existing?.brand ?? '');
    final subCtrl = TextEditingController(text: existing?.subCategory ?? '');
    final descCtrl = TextEditingController(text: existing?.description ?? '');
    final priceCtrl = TextEditingController(text: existing != null ? existing.price.toStringAsFixed(0) : '');
    final mrpCtrl = TextEditingController(text: existing != null ? existing.mrp.toStringAsFixed(0) : '');
    final stockCtrl = TextEditingController(text: existing != null ? '${existing.stock}' : '10');
    final pinCtrl = TextEditingController(text: existing?.stockPincode ?? s.sellerStore?.postalCode ?? s.location.postalCode);
    final colorCtrl = TextEditingController(text: existing?.color ?? '');
    final fabricCtrl = TextEditingController(text: existing?.fabric ?? '');
    String category = existing?.category ?? kProductCategories.first;
    if (!kProductCategories.contains(category)) category = kProductCategories.first;
    String? imageUrl = existing?.imageUrl.isNotEmpty == true ? existing!.imageUrl : null;
    bool extracting = false;
    bool saving = false;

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
                Text(existing == null ? 'Add Product Listing' : 'Edit Product', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (existing == null) ...[
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: urlCtrl,
                          decoration: const InputDecoration(
                            labelText: 'AI Auto-fill from Product URL',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      FilledButton.tonal(
                        onPressed: extracting
                            ? null
                            : () async {
                                if (urlCtrl.text.trim().isEmpty) return;
                                setSheet(() => extracting = true);
                                try {
                                  final draft = await s.api.extractProductUrl(urlCtrl.text);
                                  setSheet(() {
                                    titleCtrl.text = draft.title;
                                    brandCtrl.text = draft.brand;
                                    if (kProductCategories.contains(draft.category)) category = draft.category;
                                    subCtrl.text = draft.subCategory;
                                    descCtrl.text = draft.description;
                                    if (draft.price > 0) priceCtrl.text = draft.price.toStringAsFixed(0);
                                    if (draft.mrp > 0) mrpCtrl.text = draft.mrp.toStringAsFixed(0);
                                    colorCtrl.text = draft.color;
                                    fabricCtrl.text = draft.fabric;
                                    if (draft.imageUrl.isNotEmpty) imageUrl = draft.imageUrl;
                                  });
                                  _toast('AI filled product details!');
                                } catch (e) {
                                  _toast(e.toString());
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
                TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Product Title')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: category,
                  decoration: const InputDecoration(labelText: 'Category'),
                  items: kProductCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                  onChanged: (v) => setSheet(() => category = v ?? category),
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
                    Expanded(child: TextField(controller: priceCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Selling Price ₹'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: mrpCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'MRP ₹'))),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: stockCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Stock Qty'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Stock PIN Code'))),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(controller: descCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Description')),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () async {
                    final picked = await MediaHelper.pickImageDataUrl(ctx, maxWidth: 1000, maxHeight: 1000, imageQuality: 72);
                    if (picked == null) return;
                    try {
                      final uploaded = await s.api.uploadProductImage(
                        fileName: picked.fileName,
                        mimeType: picked.mimeType,
                        dataUrl: picked.dataUrl,
                      );
                      setSheet(() => imageUrl = uploaded);
                      _toast('Product photo uploaded!');
                    } catch (e) {
                      _toast(e.toString());
                    }
                  },
                  icon: const Icon(Icons.add_a_photo_outlined),
                  label: Text(imageUrl == null ? 'Upload Product Photo' : 'Photo Ready (Tap to replace)'),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          final price = double.tryParse(priceCtrl.text.trim()) ?? 0;
                          final mrp = double.tryParse(mrpCtrl.text.trim()) ?? price;
                          final stock = int.tryParse(stockCtrl.text.trim()) ?? 10;
                          if (titleCtrl.text.trim().isEmpty || price <= 0) {
                            _toast('Enter product title and valid price.');
                            return;
                          }
                          setSheet(() => saving = true);
                          try {
                            final defaultSize = variantsForCategory(category).first;
                            final payload = {
                              'title': titleCtrl.text.trim(),
                              'brand': brandCtrl.text.trim().isEmpty ? 'D-Zone' : brandCtrl.text.trim(),
                              'category': category,
                              'subCategory': subCtrl.text.trim(),
                              'description': descCtrl.text.trim(),
                              'price': price,
                              'mrp': mrp < price ? price : mrp,
                              'stock': stock,
                              'stockPincode': pinCtrl.text.trim(),
                              'sizes': existing?.sizes.isNotEmpty == true ? existing!.sizes : [defaultSize],
                              'sizeStock': existing?.sizeStock.isNotEmpty == true
                                  ? existing!.sizeStock
                                  : {defaultSize: stock},
                              'color': colorCtrl.text.trim(),
                              'fabric': fabricCtrl.text.trim(),
                              'imageUrl': imageUrl ?? '',
                              'imageUrls': imageUrl != null && imageUrl!.isNotEmpty ? [imageUrl!] : [],
                              'status': 'active',
                            };
                            if (existing == null) {
                              await s.api.createProduct(payload);
                              _toast('Product published!');
                            } else {
                              await s.api.updateProduct(existing.productId, payload);
                              _toast('Product updated!');
                            }
                            if (ctx.mounted) Navigator.pop(ctx);
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : (existing == null ? 'Publish Listing' : 'Save Changes')),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openReplyDialog(CustomerReview rev) {
    final ctrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Reply to Review'),
        content: TextField(controller: ctrl, maxLines: 3, decoration: const InputDecoration(hintText: 'Thank you for your feedback...')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              if (ctrl.text.trim().isEmpty) return;
              try {
                await widget.store.api.replyToReview(rev.reviewId, ctrl.text);
                if (ctx.mounted) Navigator.pop(ctx);
                _toast('Reply posted!');
                await _load();
              } catch (e) {
                _toast(e.toString());
              }
            },
            child: const Text('Post Reply'),
          ),
        ],
      ),
    );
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
