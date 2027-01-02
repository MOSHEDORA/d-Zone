import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

enum AdminCategoryPage {
  all,
  groceries,
  food,
  pharmacy,
  marketplace,
  used,
  services,
  affiliate,
}

class AdminCategoriesTab extends StatefulWidget {
  final AppStore store;
  final List<Product> products;
  final Future<void> Function() onRefresh;
  final void Function(String message) onToast;

  const AdminCategoriesTab({
    super.key,
    required this.store,
    required this.products,
    required this.onRefresh,
    required this.onToast,
  });

  @override
  State<AdminCategoriesTab> createState() => _AdminCategoriesTabState();
}

class _AdminCategoriesTabState extends State<AdminCategoriesTab> {
  AdminCategoryPage _page = AdminCategoryPage.all;
  String _statusFilter = 'all'; // all | active | inactive
  String _search = '';
  String? _busyId;
  bool _loadingExtra = false;

  List<Map<String, dynamic>> _usedListings = [];
  List<Map<String, dynamic>> _serviceOfferings = [];
  List<Map<String, dynamic>> _affiliateProducts = [];

  @override
  void initState() {
    super.initState();
    _loadExtra();
  }

  Future<void> _loadExtra() async {
    setState(() => _loadingExtra = true);
    try {
      final api = widget.store.api;
      final res = await Future.wait([
        api.fetchAdminClassifiedListings().catchError((_) => <Map<String, dynamic>>[]),
        api.fetchAdminServiceOfferings().catchError((_) => <Map<String, dynamic>>[]),
        api.fetchAdminAffiliateProducts().catchError((_) => <Map<String, dynamic>>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _usedListings = res[0];
        _serviceOfferings = res[1];
        _affiliateProducts = res[2];
      });
    } finally {
      if (mounted) setState(() => _loadingExtra = false);
    }
  }

  Future<void> _refreshAll() async {
    await Future.wait([widget.onRefresh(), _loadExtra()]);
  }

  String _pageLabel(AdminCategoryPage p) => switch (p) {
        AdminCategoryPage.all => 'All',
        AdminCategoryPage.groceries => 'Groceries',
        AdminCategoryPage.food => 'Food',
        AdminCategoryPage.pharmacy => 'Pharmacy',
        AdminCategoryPage.marketplace => 'Retail',
        AdminCategoryPage.used => 'Used Ads',
        AdminCategoryPage.services => 'Services',
        AdminCategoryPage.affiliate => 'Affiliate',
      };

  Color _pageColor(AdminCategoryPage p) => switch (p) {
        AdminCategoryPage.all => DZoneTheme.crimson,
        AdminCategoryPage.groceries => DZoneTheme.emerald,
        AdminCategoryPage.food => DZoneTheme.orange,
        AdminCategoryPage.pharmacy => DZoneTheme.crimson,
        AdminCategoryPage.marketplace => DZoneTheme.sapphire,
        AdminCategoryPage.used => const Color(0xFF7C3AED),
        AdminCategoryPage.services => DZoneTheme.sapphire,
        AdminCategoryPage.affiliate => const Color(0xFFB45309),
      };

  List<Product> _scopedProducts() {
    return widget.products.where((p) {
      final cat = p.category.toLowerCase();
      return switch (_page) {
        AdminCategoryPage.groceries => cat == 'groceries & essentials',
        AdminCategoryPage.food => cat == 'food & restaurants',
        AdminCategoryPage.pharmacy => cat == 'health & wellness',
        AdminCategoryPage.marketplace =>
          cat != 'groceries & essentials' && cat != 'food & restaurants' && cat != 'health & wellness',
        _ => true,
      };
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final accent = _pageColor(_page);
    return RefreshIndicator(
      onRefresh: _refreshAll,
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          // Separate Category Page Pills
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: AdminCategoryPage.values.map((p) {
                final selected = _page == p;
                final c = _pageColor(p);
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: InkWell(
                    onTap: () => setState(() {
                      _page = p;
                      _statusFilter = 'all';
                    }),
                    borderRadius: BorderRadius.circular(18),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                      decoration: BoxDecoration(
                        color: selected ? c : Colors.white,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: selected ? c : DZoneTheme.border),
                      ),
                      child: Text(
                        _pageLabel(p),
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: selected ? Colors.white : DZoneTheme.ink,
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 10),
          // Search & Status Filter
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  onChanged: (v) => setState(() => _search = v),
                  decoration: InputDecoration(
                    hintText: 'Search ${_pageLabel(_page).toLowerCase()} items...',
                    prefixIcon: const Icon(Icons.search_rounded, size: 18),
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  children: [
                    _statusChip('All', 'all', accent),
                    _statusChip('Active', 'active', DZoneTheme.emerald),
                    _statusChip('Inactive in DB', 'inactive', DZoneTheme.crimson),
                  ],
                ),
                const SizedBox(height: 6),
                const Text(
                  'Deleting any item marks it INACTIVE while keeping it safely in the database.',
                  style: TextStyle(fontSize: 11, color: DZoneTheme.muted),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          if (_page == AdminCategoryPage.affiliate) ...[
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFFB45309)),
                  onPressed: _busyId != null ? null : () => _openAffiliateEditor(null),
                  icon: const Icon(Icons.add_link_rounded, size: 17),
                  label: const Text('Add Affiliate Product', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                ),
                OutlinedButton.icon(
                  onPressed: _busyId != null
                      ? null
                      : () => _act('__sync__', () async {
                            final res = await widget.store.api.adminRunAffiliateDiscovery();
                            await widget.store.refreshAll();
                            widget.onToast(
                              'Auto-sync (${res['batch'] ?? 'batch'}): +${res['added'] ?? 0} added, ${res['updated'] ?? 0} updated.',
                            );
                          }, 'Affiliate auto-sync complete.'),
                  icon: const Icon(Icons.auto_awesome_rounded, size: 16),
                  label: const Text('Auto-Sync Now', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                ),
              ],
            ),
            const SizedBox(height: 10),
          ],
          if (_page == AdminCategoryPage.used)
            ..._buildUsedCards()
          else if (_page == AdminCategoryPage.services)
            ..._buildServiceCards()
          else if (_page == AdminCategoryPage.affiliate)
            ..._buildAffiliateCards()
          else
            ..._buildProductCards(),
        ],
      ),
    );
  }

  Widget _statusChip(String label, String key, Color color) {
    final active = _statusFilter == key;
    return InkWell(
      onTap: () => setState(() => _statusFilter = key),
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: active ? color : const Color(0xFFF6EFE7),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: active ? color : DZoneTheme.border),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            color: active ? Colors.white : DZoneTheme.ink,
          ),
        ),
      ),
    );
  }

  List<Widget> _buildProductCards() {
    final q = _search.trim().toLowerCase();
    final items = _scopedProducts().where((p) {
      final isInact = p.status.toLowerCase() == 'inactive';
      if (_statusFilter == 'active' && isInact) return false;
      if (_statusFilter == 'inactive' && !isInact) return false;
      if (q.isEmpty) return true;
      return '${p.title} ${p.brand} ${p.storeName} ${p.category} ${p.subCategory} ${p.productId}'.toLowerCase().contains(q);
    }).toList();

    if (items.isEmpty) {
      return [_emptyBox('No ${_pageLabel(_page)} products match this filter.')];
    }
    return items.map((p) {
      final isInact = p.status.toLowerCase() == 'inactive';
      return _itemCard(
        title: p.title,
        subtitle: '${p.storeName} · ${p.category} · ${formatINR(p.price)} · Stock: ${p.stock}',
        badge: isInact ? 'INACTIVE · DB' : p.status.toUpperCase(),
        isInactive: isInact,
        busy: _busyId == p.productId,
        onReactivate: () => _act(p.productId, () => widget.store.api.adminUpdateProduct(p.productId, {'status': 'active'}), '"${p.title}" reactivated.'),
        onDeactivate: () => _confirmAndRun(p.title, p.productId, () => widget.store.api.adminDeleteProduct(p.productId)),
      );
    }).toList();
  }

  List<Widget> _buildUsedCards() {
    if (_loadingExtra && _usedListings.isEmpty) {
      return const [Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))];
    }
    final q = _search.trim().toLowerCase();
    final items = _usedListings.where((l) {
      final st = '${l['status'] ?? 'active'}'.toLowerCase();
      final isInact = st == 'inactive' || st == 'removed';
      if (_statusFilter == 'active' && isInact) return false;
      if (_statusFilter == 'inactive' && !isInact) return false;
      if (q.isEmpty) return true;
      return '${l['title']} ${l['category']} ${l['sellerName']} ${l['city']}'.toLowerCase().contains(q);
    }).toList();

    if (items.isEmpty) return [_emptyBox('No Used Product ads match this filter.')];
    return items.map((l) {
      final id = '${l['listingId'] ?? ''}';
      final title = '${l['title'] ?? 'Untitled'}';
      final st = '${l['status'] ?? 'active'}'.toLowerCase();
      final isInact = st == 'inactive' || st == 'removed';
      final price = (l['price'] is num) ? (l['price'] as num).toDouble() : 0.0;
      return _itemCard(
        title: title,
        subtitle: '${l['category']} · ${l['sellerName']} · ${l['city']} · ${formatINR(price)}',
        badge: isInact ? 'INACTIVE · DB' : st.toUpperCase(),
        isInactive: isInact,
        busy: _busyId == id,
        onReactivate: () => _act(id, () => widget.store.api.adminUpdateClassifiedStatus(id, 'active'), '"$title" reactivated.'),
        onDeactivate: () => _confirmAndRun(title, id, () => widget.store.api.adminSoftDeleteClassified(id)),
      );
    }).toList();
  }

  List<Widget> _buildServiceCards() {
    if (_loadingExtra && _serviceOfferings.isEmpty) {
      return const [Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))];
    }
    final q = _search.trim().toLowerCase();
    final items = _serviceOfferings.where((s) {
      final st = '${s['status'] ?? 'active'}'.toLowerCase();
      final isInact = st == 'inactive';
      if (_statusFilter == 'active' && isInact) return false;
      if (_statusFilter == 'inactive' && !isInact) return false;
      if (q.isEmpty) return true;
      return '${s['title']} ${s['category']} ${s['businessName']} ${s['city']}'.toLowerCase().contains(q);
    }).toList();

    if (items.isEmpty) return [_emptyBox('No Service offerings match this filter.')];
    return items.map((s) {
      final id = '${s['offeringId'] ?? ''}';
      final title = '${s['title'] ?? 'Service'}';
      final st = '${s['status'] ?? 'active'}'.toLowerCase();
      final isInact = st == 'inactive';
      final price = (s['price'] is num) ? (s['price'] as num).toDouble() : 0.0;
      return _itemCard(
        title: title,
        subtitle: '${s['category']} · ${s['businessName']} · ${s['city']} · ${formatINR(price)}',
        badge: isInact ? 'INACTIVE · DB' : st.toUpperCase(),
        isInactive: isInact,
        busy: _busyId == id,
        onReactivate: () => _act(id, () => widget.store.api.adminUpdateServiceStatus(id, 'active'), '"$title" reactivated.'),
        onDeactivate: () => _confirmAndRun(title, id, () => widget.store.api.adminSoftDeleteService(id)),
      );
    }).toList();
  }

  List<Widget> _buildAffiliateCards() {
    if (_loadingExtra && _affiliateProducts.isEmpty) {
      return const [Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))];
    }
    final q = _search.trim().toLowerCase();
    final items = _affiliateProducts.where((a) {
      final isInact = a['active'] == false || '${a['status'] ?? 'active'}'.toLowerCase() == 'inactive';
      if (_statusFilter == 'active' && isInact) return false;
      if (_statusFilter == 'inactive' && !isInact) return false;
      if (q.isEmpty) return true;
      return '${a['title']} ${a['brand']} ${a['category']} ${a['id']}'.toLowerCase().contains(q);
    }).toList();

    if (items.isEmpty) return [_emptyBox('No Affiliate products match this filter.')];
    return items.map((a) {
      final id = '${a['id'] ?? ''}';
      final title = '${a['title'] ?? 'Deal'}';
      final isInact = a['active'] == false || '${a['status'] ?? 'active'}'.toLowerCase() == 'inactive';
      final amz = (a['amazonPrice'] is num) ? (a['amazonPrice'] as num).toDouble() : 0.0;
      final fkt = (a['flipkartPrice'] is num) ? (a['flipkartPrice'] as num).toDouble() : 0.0;
      final hasAmzUrl = '${a['amazonDirectUrl'] ?? ''}'.trim().isNotEmpty;
      final hasFktUrl = '${a['flipkartDirectUrl'] ?? ''}'.trim().isNotEmpty;
      final linkHint = [
        if (hasAmzUrl) 'Amz ✓',
        if (hasFktUrl) 'Fkt ✓',
      ].join(' · ');
      return _itemCard(
        title: title,
        subtitle: '${a['category']} · Amz ${formatINR(amz)} · Fkt ${formatINR(fkt)}${linkHint.isNotEmpty ? ' · $linkHint' : ''}',
        badge: isInact ? 'INACTIVE · DB' : 'ACTIVE',
        isInactive: isInact,
        busy: _busyId == id,
        onEdit: () => _openAffiliateEditor(a),
        onReactivate: () => _act(id, () => widget.store.api.adminUpdateAffiliateStatus(id, true), '"$title" reactivated.'),
        onDeactivate: () => _confirmAndRun(title, id, () => widget.store.api.adminSoftDeleteAffiliateProduct(id)),
      );
    }).toList();
  }

  Widget _itemCard({
    required String title,
    required String subtitle,
    required String badge,
    required bool isInactive,
    required bool busy,
    VoidCallback? onEdit,
    required VoidCallback onReactivate,
    required VoidCallback onDeactivate,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: isInactive ? const Color(0xFFF5EFE8) : Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isInactive ? DZoneTheme.muted.withValues(alpha: 0.35) : DZoneTheme.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: DZoneTheme.ink),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                decoration: BoxDecoration(
                  color: isInactive ? const Color(0xFF171514).withValues(alpha: 0.1) : const Color(0xFFECFDF5),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  badge,
                  style: TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w800,
                    color: isInactive ? DZoneTheme.muted : DZoneTheme.emerald,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(subtitle, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
          const SizedBox(height: 8),
          Wrap(
            alignment: WrapAlignment.end,
            spacing: 8,
            runSpacing: 6,
            children: [
              if (onEdit != null)
                OutlinedButton.icon(
                  onPressed: busy ? null : onEdit,
                  icon: const Icon(Icons.edit_outlined, size: 15),
                  label: const Text('Edit Link', style: TextStyle(fontSize: 11.5)),
                ),
              if (isInactive)
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                  onPressed: busy ? null : onReactivate,
                  icon: const Icon(Icons.restore_rounded, size: 15),
                  label: const Text('Reactivate', style: TextStyle(fontSize: 11.5)),
                )
              else
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                  onPressed: busy ? null : onDeactivate,
                  icon: const Icon(Icons.delete_outline_rounded, size: 15),
                  label: const Text('Delete (Inactive)', style: TextStyle(fontSize: 11.5)),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Future<void> _openAffiliateEditor(Map<String, dynamic>? existing) async {
    final isCreate = existing == null;
    final extras = (existing?['extraStores'] is List)
        ? (existing!['extraStores'] as List).whereType<Map>().toList()
        : <Map>[];
    Map? findExtra(String store) {
      for (final e in extras) {
        if ('${e['store'] ?? ''}'.toLowerCase() == store) return e;
      }
      return null;
    }

    final meesho = findExtra('meesho');
    final myntra = findExtra('myntra');

    final titleCtrl = TextEditingController(text: '${existing?['title'] ?? ''}');
    final brandCtrl = TextEditingController(text: '${existing?['brand'] ?? ''}');
    final imgCtrl = TextEditingController(text: '${existing?['imageUrl'] ?? ''}');
    final mrpCtrl = TextEditingController(text: existing?['mrp'] != null ? '${existing!['mrp']}' : '');
    final amzPriceCtrl = TextEditingController(text: existing?['amazonPrice'] != null ? '${existing!['amazonPrice']}' : '');
    final amzUrlCtrl = TextEditingController(text: '${existing?['amazonDirectUrl'] ?? ''}');
    final fktPriceCtrl = TextEditingController(text: existing?['flipkartPrice'] != null ? '${existing!['flipkartPrice']}' : '');
    final fktUrlCtrl = TextEditingController(text: '${existing?['flipkartDirectUrl'] ?? ''}');
    final meePriceCtrl = TextEditingController(text: meesho?['price'] != null ? '${meesho!['price']}' : '');
    final meeUrlCtrl = TextEditingController(text: '${meesho?['url'] ?? ''}');
    final mynPriceCtrl = TextEditingController(text: myntra?['price'] != null ? '${myntra!['price']}' : '');
    final mynUrlCtrl = TextEditingController(text: '${myntra?['url'] ?? ''}');
    final kwCtrl = TextEditingController(
      text: existing?['matchKeywords'] is List ? (existing!['matchKeywords'] as List).join(', ') : '',
    );

    const categories = [
      'Mobiles & Tablets',
      'Electronics & Audio',
      'Apparel & Fashion',
      'Home & Kitchen',
      'Groceries & Essentials',
      'Beauty & Personal Care',
      'TVs & Appliances',
      'Furniture & Decor',
      'Sports & Mobility',
      'Health & Wellness',
      'Books, Stationery & Auto',
      'Toys & Baby Care',
    ];
    String selectedCat = categories.contains('${existing?['category'] ?? ''}')
        ? '${existing!['category']}'
        : 'Electronics & Audio';

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: DZoneTheme.paper,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          return Padding(
            padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    isCreate ? 'Add Affiliate Product' : 'Edit Affiliate Links & Prices',
                    style: const TextStyle(fontFamily: 'serif', fontSize: 19, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: titleCtrl,
                    decoration: const InputDecoration(labelText: 'Product Title *', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: brandCtrl,
                          decoration: const InputDecoration(labelText: 'Brand', border: OutlineInputBorder(), isDense: true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: mrpCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'MRP (₹)', border: OutlineInputBorder(), isDense: true),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: selectedCat,
                    decoration: const InputDecoration(labelText: 'Category', border: OutlineInputBorder(), isDense: true),
                    items: categories.map((c) => DropdownMenuItem(value: c, child: Text(c, style: const TextStyle(fontSize: 12.5)))).toList(),
                    onChanged: (v) {
                      if (v != null) setSheetState(() => selectedCat = v);
                    },
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: imgCtrl,
                    decoration: const InputDecoration(labelText: 'Image URL (https://...)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 12),
                  const Text('STORE PRICES & EDITABLE AFFILIATE LINKS', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Color(0xFFB45309))),
                  const SizedBox(height: 6),
                  TextField(
                    controller: amzPriceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Amazon Price (₹)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: amzUrlCtrl,
                    decoration: const InputDecoration(labelText: 'Amazon Affiliate Link (https://...)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: fktPriceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Flipkart Price (₹)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: fktUrlCtrl,
                    decoration: const InputDecoration(labelText: 'Flipkart Affiliate Link (https://...)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: meePriceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Meesho Price (₹)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: meeUrlCtrl,
                    decoration: const InputDecoration(labelText: 'Meesho Affiliate Link (https://...)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: mynPriceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Myntra Price (₹)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: mynUrlCtrl,
                    decoration: const InputDecoration(labelText: 'Myntra Affiliate Link (https://...)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: kwCtrl,
                    decoration: const InputDecoration(labelText: 'Search Keywords (comma-separated)', border: OutlineInputBorder(), isDense: true),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => Navigator.pop(ctx),
                          child: const Text('Cancel'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(backgroundColor: DZoneTheme.ink),
                          onPressed: () async {
                            final title = titleCtrl.text.trim();
                            if (title.isEmpty) {
                              widget.onToast('Please enter a product title.');
                              return;
                            }
                            final extraStores = <Map<String, dynamic>>[];
                            for (final old in extras) {
                              final k = '${old['store'] ?? ''}'.toLowerCase();
                              if (k != 'meesho' && k != 'myntra') {
                                extraStores.add(Map<String, dynamic>.from(old));
                              }
                            }
                            final mp = double.tryParse(meePriceCtrl.text.trim()) ?? 0;
                            final mu = meeUrlCtrl.text.trim();
                            if (mp > 0 || mu.isNotEmpty) {
                              extraStores.add({'store': 'meesho', 'label': 'Meesho', 'price': mp, 'rating': 4.1, if (mu.isNotEmpty) 'url': mu});
                            }
                            final myp = double.tryParse(mynPriceCtrl.text.trim()) ?? 0;
                            final myu = mynUrlCtrl.text.trim();
                            if (myp > 0 || myu.isNotEmpty) {
                              extraStores.add({'store': 'myntra', 'label': 'Myntra', 'price': myp, 'rating': 4.2, if (myu.isNotEmpty) 'url': myu});
                            }
                            final payload = <String, dynamic>{
                              'title': title,
                              'brand': brandCtrl.text.trim().isEmpty ? 'Partner Store' : brandCtrl.text.trim(),
                              'category': selectedCat,
                              'imageUrl': imgCtrl.text.trim(),
                              if ((double.tryParse(mrpCtrl.text.trim()) ?? 0) > 0) 'mrp': double.parse(mrpCtrl.text.trim()),
                              if ((double.tryParse(amzPriceCtrl.text.trim()) ?? 0) > 0) 'amazonPrice': double.parse(amzPriceCtrl.text.trim()),
                              'amazonDirectUrl': amzUrlCtrl.text.trim(),
                              if ((double.tryParse(fktPriceCtrl.text.trim()) ?? 0) > 0) 'flipkartPrice': double.parse(fktPriceCtrl.text.trim()),
                              'flipkartDirectUrl': fktUrlCtrl.text.trim(),
                              'extraStores': extraStores,
                              'matchKeywords': kwCtrl.text.trim(),
                            };
                            Navigator.pop(ctx);
                            final id = isCreate ? '__create__' : '${existing['id']}';
                            await _act(id, () async {
                              if (isCreate) {
                                await widget.store.api.adminCreateAffiliateProduct(payload);
                              } else {
                                await widget.store.api.adminUpdateAffiliateProduct(id, payload);
                              }
                              await widget.store.refreshAll();
                            }, isCreate ? 'Added "$title".' : 'Updated links & prices for "$title".');
                          },
                          icon: const Icon(Icons.save_rounded, size: 16),
                          label: Text(isCreate ? 'Add Product' : 'Save Changes'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _emptyBox(String text) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 40),
        child: Center(child: Text(text, style: const TextStyle(color: DZoneTheme.muted))),
      );

  Future<void> _act(String id, Future<void> Function() call, String okMsg) async {
    setState(() => _busyId = id);
    try {
      await call();
      widget.onToast(okMsg);
      await _refreshAll();
    } catch (e) {
      widget.onToast(e.toString());
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  Future<void> _confirmAndRun(String title, String id, Future<void> Function() call) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Deactivate Item?'),
        content: Text(
          '"$title" will be hidden from customers and kept safely in the database marked INACTIVE.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Make Inactive'),
          ),
        ],
      ),
    );
    if (ok == true) {
      await _act(id, call, '"$title" kept in DB as inactive.');
    }
  }
}
