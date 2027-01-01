import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class AdminUsersTab extends StatefulWidget {
  final AppStore store;
  final List<UserProfile> users;
  final List<SellerStore> sellers;
  final Future<void> Function() onRefresh;
  final void Function(String message) onToast;

  const AdminUsersTab({
    super.key,
    required this.store,
    required this.users,
    required this.sellers,
    required this.onRefresh,
    required this.onToast,
  });

  @override
  State<AdminUsersTab> createState() => _AdminUsersTabState();
}

class _AdminUsersTabState extends State<AdminUsersTab> {
  String _search = '';
  String _statusFilter = 'all'; // all | active | inactive
  String _roleFilter = 'all'; // all | buyer | seller | service_supplier
  String? _busyUid;

  @override
  Widget build(BuildContext context) {
    final sellersById = {for (final s in widget.sellers) s.sellerId: s};
    final activeCount = widget.users.where((u) => !u.isInactive).length;
    final inactiveCount = widget.users.where((u) => u.isInactive).length;
    final selfUid = widget.store.user?.uid ?? '';
    final q = _search.trim().toLowerCase();

    final filtered = widget.users.where((u) {
      if (_statusFilter == 'active' && u.isInactive) return false;
      if (_statusFilter == 'inactive' && !u.isInactive) return false;
      if (_roleFilter == 'seller' && u.accountMode != 'seller' && !sellersById.containsKey(u.uid)) {
        return false;
      }
      if (_roleFilter == 'service_supplier' && u.accountMode != 'service_supplier') {
        return false;
      }
      if (_roleFilter == 'buyer' && (u.accountMode == 'seller' || u.accountMode == 'service_supplier')) {
        return false;
      }
      if (q.isEmpty) return true;
      final storeName = sellersById[u.uid]?.storeName ?? '';
      return '${u.displayName} ${u.email} ${u.city} ${u.status} $storeName'.toLowerCase().contains(q);
    }).toList();

    return RefreshIndicator(
      onRefresh: widget.onRefresh,
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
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
                    hintText: 'Search name, email, city or store...',
                    prefixIcon: const Icon(Icons.search_rounded, size: 18),
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    _chip('All (${widget.users.length})', _statusFilter == 'all', () => setState(() => _statusFilter = 'all')),
                    _chip('Active ($activeCount)', _statusFilter == 'active', () => setState(() => _statusFilter = 'active'), color: DZoneTheme.emerald),
                    _chip('Inactive ($inactiveCount)', _statusFilter == 'inactive', () => setState(() => _statusFilter = 'inactive'), color: DZoneTheme.crimson),
                  ],
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    _chip('All Roles', _roleFilter == 'all', () => setState(() => _roleFilter = 'all')),
                    _chip('Buyer', _roleFilter == 'buyer', () => setState(() => _roleFilter = 'buyer')),
                    _chip('Seller', _roleFilter == 'seller', () => setState(() => _roleFilter = 'seller')),
                    _chip('Service Pro', _roleFilter == 'service_supplier', () => setState(() => _roleFilter = 'service_supplier')),
                  ],
                ),
                const SizedBox(height: 8),
                const Text(
                  'Deleted users remain preserved in the database as INACTIVE and cannot sign in.',
                  style: TextStyle(fontSize: 11, color: DZoneTheme.muted),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          if (filtered.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 40),
              child: Center(
                child: Text('No users match this filter.', style: TextStyle(color: DZoneTheme.muted)),
              ),
            )
          else
            ...filtered.map((u) {
              final store = sellersById[u.uid];
              final isSelf = u.uid == selfUid;
              final isBusy = _busyUid == u.uid;
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: u.isInactive ? const Color(0xFFF5EFE8) : Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: u.isInactive ? DZoneTheme.muted.withValues(alpha: 0.4) : DZoneTheme.border,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            u.displayName,
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: DZoneTheme.ink),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: u.isInactive ? const Color(0xFF171514).withValues(alpha: 0.1) : const Color(0xFFECFDF5),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            u.isInactive ? 'INACTIVE · IN DB' : u.accountMode.toUpperCase(),
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: u.isInactive ? DZoneTheme.muted : DZoneTheme.emerald,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${u.email}${u.city.isNotEmpty ? ' · ${u.city}' : ''}',
                      style: const TextStyle(fontSize: 12, color: DZoneTheme.muted),
                    ),
                    if (store != null)
                      Text(
                        'Store: ${store.storeName}',
                        style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: DZoneTheme.crimson),
                      ),
                    if (!isSelf) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          if (!u.isInactive)
                            OutlinedButton(
                              onPressed: isBusy ? null : () => _toggleMode(u),
                              child: Text(
                                u.accountMode == 'seller' ? 'Set as Buyer' : 'Set as Seller',
                                style: const TextStyle(fontSize: 11.5),
                              ),
                            ),
                          if (u.isInactive)
                            FilledButton.icon(
                              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                              onPressed: isBusy ? null : () => _reactivate(u),
                              icon: const Icon(Icons.restore_rounded, size: 15),
                              label: const Text('Reactivate', style: TextStyle(fontSize: 11.5)),
                            )
                          else
                            FilledButton.icon(
                              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                              onPressed: isBusy ? null : () => _confirmDeactivate(u),
                              icon: const Icon(Icons.person_off_rounded, size: 15),
                              label: const Text('Delete (Inactive)', style: TextStyle(fontSize: 11.5)),
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Widget _chip(String label, bool selected, VoidCallback onTap, {Color? color}) {
    final bg = selected ? (color ?? DZoneTheme.ink) : const Color(0xFFF6EFE7);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: selected ? bg : DZoneTheme.border),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            color: selected ? Colors.white : DZoneTheme.ink,
          ),
        ),
      ),
    );
  }

  Future<void> _toggleMode(UserProfile u) async {
    setState(() => _busyUid = u.uid);
    try {
      final next = u.accountMode == 'seller' ? 'buyer' : 'seller';
      await widget.store.api.adminUpdateUserMode(u.uid, next);
      widget.onToast('${u.displayName} switched to $next.');
      await widget.onRefresh();
    } catch (e) {
      widget.onToast(e.toString());
    } finally {
      if (mounted) setState(() => _busyUid = null);
    }
  }

  Future<void> _reactivate(UserProfile u) async {
    setState(() => _busyUid = u.uid);
    try {
      await widget.store.api.adminUpdateUserStatus(u.uid, 'active');
      widget.onToast('${u.displayName} reactivated.');
      await widget.onRefresh();
    } catch (e) {
      widget.onToast(e.toString());
    } finally {
      if (mounted) setState(() => _busyUid = null);
    }
  }

  Future<void> _confirmDeactivate(UserProfile u) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Deactivate User?'),
        content: Text(
          '"${u.displayName}" (${u.email}) will remain safely in the database marked INACTIVE and will no longer be able to sign in.',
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
    if (ok != true) return;
    setState(() => _busyUid = u.uid);
    try {
      await widget.store.api.adminSoftDeleteUser(u.uid);
      widget.onToast('${u.displayName} kept in DB as inactive.');
      await widget.onRefresh();
    } catch (e) {
      widget.onToast(e.toString());
    } finally {
      if (mounted) setState(() => _busyUid = null);
    }
  }
}
