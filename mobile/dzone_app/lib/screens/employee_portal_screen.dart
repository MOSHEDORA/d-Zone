import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class EmployeePortalScreen extends StatefulWidget {
  final AppStore store;

  const EmployeePortalScreen({super.key, required this.store});

  @override
  State<EmployeePortalScreen> createState() => _EmployeePortalScreenState();
}

class _EmployeePortalScreenState extends State<EmployeePortalScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  bool _loading = true;
  List<SupportTicket> _tickets = [];
  List<DeliveryDispatch> _dispatches = [];
  List<GeoBroadcast> _broadcasts = [];

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 3, vsync: this);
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
        api.fetchSupportTickets(scope: 'all').catchError((_) => <SupportTicket>[]),
        api.fetchDispatches(scope: 'all').catchError((_) => <DeliveryDispatch>[]),
        api.fetchGeoBroadcasts(scope: 'all').catchError((_) => <GeoBroadcast>[]),
      ]);
      _tickets = res[0] as List<SupportTicket>;
      _dispatches = res[1] as List<DeliveryDispatch>;
      _broadcasts = res[2] as List<GeoBroadcast>;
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
    return Scaffold(
      appBar: AppBar(
        title: const Text('Employee Operations Portal', style: TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
        bottom: TabBar(
          controller: _tabs,
          indicatorColor: DZoneTheme.gold,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          tabs: [
            Tab(text: 'Tickets (${_tickets.length})'),
            Tab(text: 'Delivery (${_dispatches.length})'),
            Tab(text: 'Radar (${_broadcasts.length})'),
          ],
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: DZoneTheme.crimson))
          : TabBarView(
              controller: _tabs,
              children: [
                _buildTicketsTab(),
                _buildDeliveryTab(),
                _buildBroadcastTab(),
              ],
            ),
    );
  }

  Widget _buildTicketsTab() {
    if (_tickets.isEmpty) {
      return const Center(child: Text('No support tickets in queue.', style: TextStyle(color: DZoneTheme.muted)));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _tickets.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final t = _tickets[idx];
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
                    Text('${t.ticketNumber} · ${t.priority.toUpperCase()}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                    Text(t.status.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(t.subject, style: const TextStyle(fontWeight: FontWeight.w800)),
                Text('${t.customerName} (${t.category})', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                const SizedBox(height: 4),
                Text(t.description, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  children: [
                    OutlinedButton(
                      onPressed: () => _openStaffReplyDialog(t),
                      child: const Text('Reply', style: TextStyle(fontSize: 11.5)),
                    ),
                    if (t.status != 'in_progress')
                      TextButton(
                        onPressed: () async {
                          await widget.store.api.updateSupportTicket(t.ticketId, {'status': 'in_progress'});
                          await _load();
                        },
                        child: const Text('In Progress', style: TextStyle(fontSize: 11.5)),
                      ),
                    if (t.status != 'resolved')
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () async {
                          await widget.store.api.updateSupportTicket(t.ticketId, {
                            'status': 'resolved',
                            'resolutionSummary': 'Resolved by staff via mobile app.',
                          });
                          _toast('Ticket resolved!');
                          await _load();
                        },
                        child: const Text('Resolve', style: TextStyle(fontSize: 11.5)),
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

  Widget _buildDeliveryTab() {
    if (_dispatches.isEmpty) {
      return const Center(child: Text('No active delivery dispatches.', style: TextStyle(color: DZoneTheme.muted)));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _dispatches.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final d = _dispatches[idx];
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
                    Text(d.orderNumber, style: const TextStyle(fontWeight: FontWeight.w800, color: DZoneTheme.crimson)),
                    Text(d.stage.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800)),
                  ],
                ),
                Text(d.productTitle, style: const TextStyle(fontWeight: FontWeight.w700)),
                Text('${d.buyerName} · ${d.shippingAddress}, ${d.shippingCity} ${d.shippingPostalCode}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () async {
                        await widget.store.autoDetectLocation();
                        final loc = widget.store.location;
                        if (loc.lat == 0 && loc.lng == 0) {
                          _toast('Enable GPS to push live rider location.');
                          return;
                        }
                        await widget.store.api.pushRiderLocation(
                          dispatchId: d.dispatchId,
                          lat: loc.lat,
                          lng: loc.lng,
                          accuracyMeters: loc.accuracyMeters,
                        );
                        _toast('Live GPS pushed for ${d.orderNumber}!');
                      },
                      icon: const Icon(Icons.gps_fixed_rounded, size: 15),
                      label: const Text('Push GPS', style: TextStyle(fontSize: 11.5)),
                    ),
                    if (d.stage != 'out_for_delivery' && d.stage != 'delivered')
                      FilledButton(
                        onPressed: () async {
                          await widget.store.api.updateDispatchStage(
                            dispatchId: d.dispatchId,
                            stage: 'out_for_delivery',
                          );
                          await _load();
                        },
                        child: const Text('Out for Delivery', style: TextStyle(fontSize: 11.5)),
                      ),
                    if (d.stage == 'out_for_delivery')
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () async {
                          await widget.store.api.updateDispatchStage(
                            dispatchId: d.dispatchId,
                            stage: 'delivered',
                          );
                          _toast('Marked Delivered!');
                          await _load();
                        },
                        child: const Text('Delivered', style: TextStyle(fontSize: 11.5)),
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

  Widget _buildBroadcastTab() {
    if (_broadcasts.isEmpty) {
      return const Center(child: Text('No escalated broadcasts right now.', style: TextStyle(color: DZoneTheme.muted)));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: _broadcasts.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final b = _broadcasts[idx];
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
                Text('${b.referenceNumber} · ${b.status.toUpperCase()}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.orange)),
                Text(b.title, style: const TextStyle(fontWeight: FontWeight.w800)),
                Text('${b.buyerCity} ${b.buyerPostalCode} · ${formatINR(b.amount)} · Ring: ${b.currentRadiusKm.round()}km', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  children: [
                    OutlinedButton(
                      onPressed: () async {
                        await widget.store.api.updateAppTeamBroadcast(b.broadcastId, 'claimed', note: 'Claimed on mobile');
                        await _load();
                      },
                      child: const Text('Claim', style: TextStyle(fontSize: 11.5)),
                    ),
                    FilledButton(
                      onPressed: () async {
                        await widget.store.api.updateAppTeamBroadcast(b.broadcastId, 'out_for_delivery', note: 'On the way');
                        await _load();
                      },
                      child: const Text('Out for Delivery', style: TextStyle(fontSize: 11.5)),
                    ),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                      onPressed: () async {
                        await widget.store.api.updateAppTeamBroadcast(b.broadcastId, 'delivered', note: 'Fulfilled');
                        await _load();
                      },
                      child: const Text('Delivered', style: TextStyle(fontSize: 11.5)),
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

  void _openStaffReplyDialog(SupportTicket t) {
    final ctrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Reply · ${t.ticketNumber}'),
        content: TextField(controller: ctrl, maxLines: 3, decoration: const InputDecoration(hintText: 'Write staff reply...')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              if (ctrl.text.trim().isEmpty) return;
              await widget.store.api.postSupportMessage(t.ticketId, ctrl.text);
              if (ctx.mounted) Navigator.pop(ctx);
              _toast('Reply sent!');
              await _load();
            },
            child: const Text('Send'),
          ),
        ],
      ),
    );
  }
}
