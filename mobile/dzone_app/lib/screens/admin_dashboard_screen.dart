import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class AdminDashboardScreen extends StatefulWidget {
  final AppStore store;

  const AdminDashboardScreen({super.key, required this.store});

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  bool _loading = true;
  AdminOverview _overview = const AdminOverview();
  List<VendorKycRecord> _kycList = [];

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
      final api = widget.store.api;
      final res = await Future.wait([
        api.fetchAdminOverview().catchError((_) => const AdminOverview()),
        api.fetchAllKycSubmissions().catchError((_) => <VendorKycRecord>[]),
      ]);
      _overview = res[0] as AdminOverview;
      _kycList = res[1] as List<VendorKycRecord>;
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
    final pendingKyc = _kycList.where((k) => k.isPending).length;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Admin Dashboard', style: TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
        bottom: TabBar(
          controller: _tabs,
          indicatorColor: DZoneTheme.gold,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          labelStyle: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
          tabs: [
            const Tab(text: 'Overview'),
            Tab(text: 'KYC ($pendingKyc)'),
            const Tab(text: 'Catalog'),
            const Tab(text: 'Payouts'),
          ],
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: DZoneTheme.crimson))
          : TabBarView(
              controller: _tabs,
              children: [
                _buildOverviewTab(),
                _buildKycTab(),
                _buildCatalogTab(),
                _buildPayoutsTab(),
              ],
            ),
    );
  }

  Widget _buildOverviewTab() {
    final o = _overview;
    final pendingKyc = _kycList.where((k) => k.isPending).length;
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 2,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 1.7,
            children: [
              _StatTile('GMV', formatINR(o.gmv), DZoneTheme.emerald),
              _StatTile('Users', '${o.users.length}', DZoneTheme.sapphire),
              _StatTile('Sellers', '${o.sellers.length}', DZoneTheme.crimson),
              _StatTile('Orders', '${o.orders.length}', DZoneTheme.orange),
              _StatTile('Products', '${o.products.length}', DZoneTheme.ink),
              _StatTile('Pending KYC', '$pendingKyc', DZoneTheme.crimson),
            ],
          ),
          const SizedBox(height: 14),
          const Text('Employees', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          ...o.employees.take(8).map((e) => Card(
                margin: const EdgeInsets.only(bottom: 6),
                child: ListTile(
                  dense: true,
                  title: Text(e.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${e.roleTitle} · ${e.department} · ${e.email}'),
                  trailing: Text(e.status.toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: DZoneTheme.emerald)),
                ),
              )),
          const SizedBox(height: 10),
          const Text('Users', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          ...o.users.take(12).map((u) => Card(
                margin: const EdgeInsets.only(bottom: 6),
                child: ListTile(
                  dense: true,
                  title: Text(u.displayName.isEmpty ? u.email : u.displayName, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(u.email),
                  trailing: TextButton(
                    onPressed: () async {
                      final next = u.accountMode == 'seller' ? 'buyer' : 'seller';
                      await widget.store.api.adminUpdateUserMode(u.uid, next);
                      _toast('Updated mode to $next');
                      await _load();
                    },
                    child: Text(u.accountMode.toUpperCase(), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                  ),
                ),
              )),
        ],
      ),
    );
  }

  Widget _buildKycTab() {
    if (_kycList.isEmpty) {
      return const Center(child: Text('No KYC submissions.', style: TextStyle(color: DZoneTheme.muted)));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _kycList.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final k = _kycList[idx];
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
                    Text(k.vendorRole.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                    Text(k.status.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800)),
                  ],
                ),
                Text(k.businessName.isEmpty ? k.legalName : k.businessName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
                Text('${k.legalName} · ${k.userEmail}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                Text('${k.proofType}: ${k.proofNumberMasked}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                if (k.isPending)
                  Row(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      OutlinedButton(
                        onPressed: () async {
                          await widget.store.api.reviewKyc(kycId: k.kycId, decision: 'rejected', reviewNote: 'Please upload a clearer valid ID.');
                          _toast('KYC rejected');
                          await _load();
                        },
                        child: const Text('Reject', style: TextStyle(color: DZoneTheme.crimson)),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () async {
                          await widget.store.api.reviewKyc(kycId: k.kycId, decision: 'verified', reviewNote: 'Verified by admin');
                          _toast('KYC verified!');
                          await _load();
                        },
                        child: const Text('Approve'),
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

  Widget _buildCatalogTab() {
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _overview.products.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (_, idx) {
          final p = _overview.products[idx];
          return Card(
            child: ListTile(
              title: Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text('${p.storeName} · ${formatINR(p.price)} · Stock: ${p.stock} · ${p.status}'),
              trailing: PopupMenuButton<String>(
                onSelected: (act) async {
                  if (act == 'activate') {
                    await widget.store.api.adminUpdateProduct(p.productId, {'status': 'active'});
                  } else if (act == 'pause') {
                    await widget.store.api.adminUpdateProduct(p.productId, {'status': 'paused'});
                  } else if (act == 'delete') {
                    await widget.store.api.adminDeleteProduct(p.productId);
                  }
                  await _load();
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'activate', child: Text('Activate')),
                  PopupMenuItem(value: 'pause', child: Text('Pause')),
                  PopupMenuItem(value: 'delete', child: Text('Deactivate', style: TextStyle(color: DZoneTheme.crimson))),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildPayoutsTab() {
    if (_overview.payouts.isEmpty) {
      return const Center(child: Text('No seller payouts yet.', style: TextStyle(color: DZoneTheme.muted)));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _overview.payouts.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (_, idx) {
          final p = _overview.payouts[idx];
          return Card(
            child: ListTile(
              title: Text('${p.storeName} · ${formatINR(p.amount)}', style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Text('${p.method} · ${p.status.toUpperCase()}'),
              trailing: p.status != 'settled'
                  ? FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                      onPressed: () async {
                        await widget.store.api.updatePayoutStatus(p.payoutId, 'settled');
                        _toast('Payout marked settled!');
                        await _load();
                      },
                      child: const Text('Settle', style: TextStyle(fontSize: 11.5)),
                    )
                  : const Icon(Icons.check_circle, color: DZoneTheme.emerald),
            ),
          );
        },
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _StatTile(this.label, this.value, this.color);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: DZoneTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(label, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
          const SizedBox(height: 4),
          Text(value, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: color)),
        ],
      ),
    );
  }
}
