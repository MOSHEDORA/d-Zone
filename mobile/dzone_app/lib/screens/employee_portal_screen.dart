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
                          try {
                            await widget.store.api.updateSupportTicket(t.ticketId, {'status': 'in_progress'});
                            _toast('Marked In Progress');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        child: const Text('In Progress', style: TextStyle(fontSize: 11.5)),
                      ),
                    if (t.status != 'resolved')
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () async {
                          try {
                            await widget.store.api.updateSupportTicket(t.ticketId, {
                              'status': 'resolved',
                              'resolutionSummary': 'Resolved by staff via mobile app.',
                            });
                            _toast('Ticket resolved!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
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
                  runSpacing: 6,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () async {
                        try {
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
                        } catch (e) {
                          _toast(e.toString());
                        }
                      },
                      icon: const Icon(Icons.gps_fixed_rounded, size: 15),
                      label: const Text('Push GPS', style: TextStyle(fontSize: 11.5)),
                    ),
                    if (d.deliveryMode == 'intercity_hub' && d.stage != 'delivered')
                      OutlinedButton(
                        onPressed: () => _openHubHandoverDialog(d),
                        child: const Text('Hub Handover', style: TextStyle(fontSize: 11.5)),
                      ),
                    if (d.stage == 'ready_for_pickup')
                      FilledButton(
                        onPressed: () async {
                          try {
                            await widget.store.api.updateDispatchStage(dispatchId: d.dispatchId, stage: 'picked');
                            _toast('Marked Picked Up');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        child: const Text('Picked Up', style: TextStyle(fontSize: 11.5)),
                      ),
                    if (d.stage == 'picked' || d.stage == 'at_dest_hub')
                      FilledButton(
                        onPressed: () async {
                          try {
                            await widget.store.api.updateDispatchStage(
                              dispatchId: d.dispatchId,
                              stage: d.stage == 'at_dest_hub' ? 'hub_out_for_delivery' : 'taken',
                            );
                            _toast('Out for delivery');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        child: const Text('Out for Delivery', style: TextStyle(fontSize: 11.5)),
                      ),
                    if (d.stage == 'taken' || d.stage == 'hub_out_for_delivery')
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () async {
                          try {
                            await widget.store.api.updateDispatchStage(dispatchId: d.dispatchId, stage: 'delivered');
                            _toast('Marked Delivered!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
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

  void _openHubHandoverDialog(DeliveryDispatch d) {
    String partner = kCourierPartners.first.code;
    final awbCtrl = TextEditingController();
    final hubCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: Text('Hub Handover · ${d.orderNumber}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                key: ValueKey(partner),
                initialValue: partner,
                decoration: const InputDecoration(labelText: 'Courier Partner'),
                items: kCourierPartners.map((c) => DropdownMenuItem(value: c.code, child: Text(c.name))).toList(),
                onChanged: (v) => setDlg(() => partner = v ?? partner),
              ),
              const SizedBox(height: 8),
              TextField(controller: awbCtrl, decoration: const InputDecoration(labelText: 'AWB / Tracking ID *')),
              const SizedBox(height: 8),
              TextField(controller: hubCtrl, decoration: const InputDecoration(labelText: 'Origin Hub Name')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                if (awbCtrl.text.trim().isEmpty) {
                  _toast('Enter AWB / Tracking ID.');
                  return;
                }
                try {
                  await widget.store.api.handoverToHub(
                    dispatchId: d.dispatchId,
                    courierPartner: partner,
                    courierTrackingId: awbCtrl.text.trim(),
                    hubName: hubCtrl.text.trim(),
                  );
                  if (ctx.mounted) Navigator.pop(ctx);
                  _toast('Handed over to courier hub!');
                  await _load();
                } catch (e) {
                  _toast(e.toString());
                }
              },
              child: const Text('Confirm Handover'),
            ),
          ],
        ),
      ),
    ).then((_) {
      awbCtrl.dispose();
      hubCtrl.dispose();
    });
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
                        try {
                          await widget.store.api.updateAppTeamBroadcast(b.broadcastId, 'claimed', note: 'Claimed on mobile');
                          await _load();
                        } catch (e) {
                          _toast(e.toString());
                        }
                      },
                      child: const Text('Claim', style: TextStyle(fontSize: 11.5)),
                    ),
                    FilledButton(
                      onPressed: () async {
                        try {
                          await widget.store.api.updateAppTeamBroadcast(b.broadcastId, 'out_for_delivery', note: 'On the way');
                          await _load();
                        } catch (e) {
                          _toast(e.toString());
                        }
                      },
                      child: const Text('Out for Delivery', style: TextStyle(fontSize: 11.5)),
                    ),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                      onPressed: () async {
                        try {
                          await widget.store.api.updateAppTeamBroadcast(b.broadcastId, 'delivered', note: 'Fulfilled');
                          await _load();
                        } catch (e) {
                          _toast(e.toString());
                        }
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
    bool isInternal = false;
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: Text('Reply · ${t.ticketNumber}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: ctrl, maxLines: 3, decoration: const InputDecoration(hintText: 'Write staff reply...')),
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                title: const Text('Internal note (hidden from customer)', style: TextStyle(fontSize: 12)),
                value: isInternal,
                onChanged: (v) => setDlg(() => isInternal = v ?? false),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                if (ctrl.text.trim().isEmpty) return;
                try {
                  await widget.store.api.postSupportMessage(t.ticketId, ctrl.text, isInternal: isInternal);
                  if (ctx.mounted) Navigator.pop(ctx);
                  _toast(isInternal ? 'Internal note saved!' : 'Reply sent!');
                  await _load();
                } catch (e) {
                  _toast(e.toString());
                }
              },
              child: const Text('Send'),
            ),
          ],
        ),
      ),
    ).then((_) => ctrl.dispose());
  }
}
