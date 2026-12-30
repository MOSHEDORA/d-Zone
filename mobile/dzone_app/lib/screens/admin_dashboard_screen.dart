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
      final kycRaw = res[1] as List<VendorKycRecord>;
      kycRaw.sort((a, b) {
        if (a.isPending && !b.isPending) return -1;
        if (!a.isPending && b.isPending) return 1;
        return b.updatedAt.compareTo(a.updatedAt);
      });
      _kycList = kycRaw;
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
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _load,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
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
          if (pendingKyc > 0)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFF59E0B).withValues(alpha: 0.45)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.verified_user_outlined, color: Color(0xFFB45309)),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      '$pendingKyc partner KYC request(s) waiting for your approval.',
                      style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                    ),
                  ),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: const Color(0xFFB45309)),
                    onPressed: () => _tabs.animateTo(1),
                    child: const Text('Review', style: TextStyle(fontSize: 12)),
                  ),
                ],
              ),
            ),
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
          ...o.employees.map((e) => Card(
                margin: const EdgeInsets.only(bottom: 6),
                child: ListTile(
                  dense: true,
                  title: Text(e.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${e.roleTitle} · ${e.department} · ${e.email}'),
                  trailing: Text(e.status.toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: DZoneTheme.emerald)),
                ),
              )),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('Finance Ledger', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
              TextButton.icon(
                onPressed: _openAddFinanceDialog,
                icon: const Icon(Icons.add, size: 16),
                label: const Text('Add Entry'),
              ),
            ],
          ),
          ...o.financeLedger.take(10).map((f) => Card(
                margin: const EdgeInsets.only(bottom: 6),
                child: ListTile(
                  dense: true,
                  title: Text('${f.type.toUpperCase()} · ${formatINR(f.amount)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${f.category} · ${f.description}'),
                  trailing: IconButton(
                    icon: const Icon(Icons.delete_outline, size: 18, color: DZoneTheme.crimson),
                    onPressed: () async {
                      try {
                        await widget.store.api.adminDeleteFinanceEntry(f.entryId);
                        _toast('Ledger entry deleted');
                        await _load();
                      } catch (e) {
                        _toast(e.toString());
                      }
                    },
                  ),
                ),
              )),
          const SizedBox(height: 10),
          Text('Users (${o.users.length})', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          ...o.users.map((u) => Card(
                margin: const EdgeInsets.only(bottom: 6),
                child: ListTile(
                  dense: true,
                  title: Text(u.displayName.isEmpty ? u.email : u.displayName, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text(u.email),
                  trailing: TextButton(
                    onPressed: () async {
                      final next = u.accountMode == 'buyer'
                          ? 'seller'
                          : u.accountMode == 'seller'
                              ? 'service_supplier'
                              : 'buyer';
                      try {
                        await widget.store.api.adminUpdateUserMode(u.uid, next);
                        _toast('Updated mode to ${next == 'service_supplier' ? 'Service Seller' : next}');
                        await _load();
                      } catch (e) {
                        _toast(e.toString());
                      }
                    },
                    child: Text(
                      u.accountMode == 'service_supplier' ? 'SERVICE SELLER' : u.accountMode.toUpperCase(),
                      style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
              )),
        ],
      ),
    );
  }

  void _openAddFinanceDialog() {
    String type = 'expense';
    final catCtrl = TextEditingController(text: 'Operations');
    final amtCtrl = TextEditingController();
    final noteCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: const Text('Add Finance Entry'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                key: ValueKey(type),
                initialValue: type,
                items: const [
                  DropdownMenuItem(value: 'income', child: Text('Income')),
                  DropdownMenuItem(value: 'expense', child: Text('Expense')),
                  DropdownMenuItem(value: 'loss', child: Text('Loss')),
                  DropdownMenuItem(value: 'refund', child: Text('Refund')),
                  DropdownMenuItem(value: 'salary', child: Text('Salary')),
                ],
                onChanged: (v) => setDlg(() => type = v ?? type),
              ),
              const SizedBox(height: 8),
              TextField(controller: catCtrl, decoration: const InputDecoration(labelText: 'Category')),
              const SizedBox(height: 8),
              TextField(controller: amtCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (INR)')),
              const SizedBox(height: 8),
              TextField(controller: noteCtrl, decoration: const InputDecoration(labelText: 'Notes')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                final amt = double.tryParse(amtCtrl.text.trim()) ?? 0;
                if (amt <= 0) return;
                try {
                  await widget.store.api.adminCreateFinanceEntry({
                    'type': type,
                    'category': catCtrl.text.trim(),
                    'amount': amt,
                    'notes': noteCtrl.text.trim(),
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  _toast('Ledger entry added');
                  await _load();
                } catch (e) {
                  _toast(e.toString());
                }
              },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    ).then((_) {
      catCtrl.dispose();
      amtCtrl.dispose();
      noteCtrl.dispose();
    });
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
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: k.isVerified
                            ? const Color(0xFFECFDF5)
                            : k.isPending
                                ? const Color(0xFFFFFBEB)
                                : const Color(0xFFFFF1F2),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        k.status.replaceAll('_', ' ').toUpperCase(),
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: k.isVerified
                              ? DZoneTheme.emerald
                              : k.isPending
                                  ? const Color(0xFFB45309)
                                  : DZoneTheme.crimson,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(k.businessName.isEmpty ? k.legalName : k.businessName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
                Text('${k.legalName} · ${k.userEmail}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                Text('${k.proofType}: ${k.proofNumberMasked}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                if (k.secondaryProofType.isNotEmpty)
                  Text('Secondary: ${k.secondaryProofType} (${k.secondaryProofNumberMasked})', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                if (k.reviewNote.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      'Note: ${k.reviewNote}',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: k.isRejected ? DZoneTheme.crimson : DZoneTheme.muted,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  alignment: WrapAlignment.end,
                  children: [
                    if (k.documentId.isNotEmpty)
                      OutlinedButton.icon(
                        onPressed: () async {
                          try {
                            final bytes = await widget.store.api.fetchBinaryBytes('/api/kyc/document/${Uri.encodeComponent(k.documentId)}');
                            if (!mounted) return;
                            showDialog<void>(
                              context: context,
                              builder: (dCtx) => Dialog(
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    AppBar(
                                      title: Text(k.documentFileName.isNotEmpty ? k.documentFileName : 'KYC Document', style: const TextStyle(fontSize: 14)),
                                      automaticallyImplyLeading: false,
                                      actions: [IconButton(onPressed: () => Navigator.pop(dCtx), icon: const Icon(Icons.close))],
                                    ),
                                    Padding(
                                      padding: const EdgeInsets.all(10),
                                      child: Image.memory(bytes, fit: BoxFit.contain, errorBuilder: (_, __, ___) => const Text('Cannot preview this file format.')),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        icon: const Icon(Icons.visibility_outlined, size: 16),
                        label: const Text('View ID'),
                      ),
                    if (k.isPending) ...[
                      OutlinedButton(
                        onPressed: () => _openKycReviewDialog(k, 'rejected'),
                        child: const Text('Reject', style: TextStyle(color: DZoneTheme.crimson)),
                      ),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () => _openKycReviewDialog(k, 'verified'),
                        child: const Text('Approve'),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  void _openKycReviewDialog(VendorKycRecord k, String decision) {
    final noteCtrl = TextEditingController(
      text: decision == 'verified' ? 'Verified by admin' : 'Please upload a clearer valid ID.',
    );
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(decision == 'verified' ? 'Approve KYC' : 'Reject KYC'),
        content: TextField(controller: noteCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Review Note')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: decision == 'verified' ? DZoneTheme.emerald : DZoneTheme.crimson),
            onPressed: () async {
              try {
                await widget.store.api.reviewKyc(
                  kycId: k.kycId,
                  decision: decision,
                  reviewNote: noteCtrl.text.trim(),
                );
                if (ctx.mounted) Navigator.pop(ctx);
                _toast('KYC $decision!');
                await _load();
              } catch (e) {
                _toast(e.toString());
              }
            },
            child: Text(decision == 'verified' ? 'Approve' : 'Reject'),
          ),
        ],
      ),
    ).then((_) => noteCtrl.dispose());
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
                  try {
                    if (act == 'activate') {
                      await widget.store.api.adminUpdateProduct(p.productId, {'status': 'active'});
                    } else if (act == 'pause') {
                      await widget.store.api.adminUpdateProduct(p.productId, {'status': 'paused'});
                    } else if (act == 'delete') {
                      await widget.store.api.adminDeleteProduct(p.productId);
                    }
                    _toast('Product updated');
                    await _load();
                  } catch (e) {
                    _toast(e.toString());
                  }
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
                        try {
                          await widget.store.api.updatePayoutStatus(p.payoutId, 'settled');
                          _toast('Payout marked settled!');
                          await _load();
                        } catch (e) {
                          _toast(e.toString());
                        }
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
