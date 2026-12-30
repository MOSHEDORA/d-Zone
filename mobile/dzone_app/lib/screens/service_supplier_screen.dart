import 'dart:async';
import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../services/media_helper.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import '../widgets/partner_approval_gate.dart';

class ServiceSupplierScreen extends StatefulWidget {
  final AppStore store;

  const ServiceSupplierScreen({super.key, required this.store});

  @override
  State<ServiceSupplierScreen> createState() => _ServiceSupplierScreenState();
}

class _ServiceSupplierScreenState extends State<ServiceSupplierScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  Timer? _approvalPollTimer;
  Timer? _liveAlertPollTimer;
  bool _loading = true;

  bool get _isApproved =>
      widget.store.myServiceProvider != null && widget.store.serviceSupplierKyc?.isVerified == true;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 4, vsync: this);
    _load();
  }

  @override
  void dispose() {
    _approvalPollTimer?.cancel();
    _liveAlertPollTimer?.cancel();
    _tabs.dispose();
    super.dispose();
  }

  void _syncApprovalPoll() {
    if (_isApproved) {
      _approvalPollTimer?.cancel();
      _approvalPollTimer = null;
      _liveAlertPollTimer ??= Timer.periodic(const Duration(seconds: 20), (_) async {
        if (!mounted || !_isApproved) return;
        await widget.store.refreshServiceSupplierWorkspace();
        if (mounted) setState(() {});
      });
      return;
    }
    _liveAlertPollTimer?.cancel();
    _liveAlertPollTimer = null;
    _approvalPollTimer ??= Timer.periodic(const Duration(seconds: 15), (_) async {
      if (!mounted) return;
      final wasApproved = _isApproved;
      await widget.store.refreshServiceSupplierWorkspace();
      if (!mounted) return;
      setState(() {});
      if (!wasApproved && _isApproved) {
        _approvalPollTimer?.cancel();
        _approvalPollTimer = null;
        _syncApprovalPoll();
        _toast('Approved by Admin! Pending orders & nearby alerts are now synced.');
      }
    });
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      await widget.store.refreshServiceSupplierWorkspace();
    } finally {
      if (mounted) {
        setState(() => _loading = false);
        _syncApprovalPoll();
      }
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
    final pr = s.myServiceProvider;
    final approved = _isApproved;
    final myOfferings = s.serviceOfferings
        .where((o) => o.providerId == (pr?.providerId ?? s.user?.uid))
        .toList();
    final openServiceAlerts = s.serviceAlerts
        .where((a) => a.status == 'new' || a.status == 'seen' || a.status == 'pending')
        .length;
    final openGeoAlerts = s.vendorBroadcasts
        .where((b) => b.status == 'searching' || b.status == 'escalated_to_app_team')
        .length;
    final openAlertTotal = openServiceAlerts + openGeoAlerts;
    final readyPickupCount = s.deliveryDispatches
        .where((d) => d.stage == 'ready_for_pickup')
        .length;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Service Pro Studio', style: TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.servicesPalette.topBarBg,
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _load,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
        bottom: approved
            ? TabBar(
                controller: _tabs,
                isScrollable: true,
                indicatorColor: const Color(0xFF93C5FD),
                labelColor: Colors.white,
                unselectedLabelColor: Colors.white70,
                tabs: [
                  const Tab(text: 'Profile & KYC'),
                  const Tab(text: 'Packages'),
                  Tab(text: openAlertTotal > 0 ? 'Alerts ($openAlertTotal)' : 'Jobs & Alerts'),
                  Tab(text: readyPickupCount > 0 ? 'Delivery ($readyPickupCount)' : 'Delivery'),
                ],
              )
            : null,
      ),
      floatingActionButton: approved
          ? FloatingActionButton.extended(
              backgroundColor: DZoneTheme.sapphire,
              foregroundColor: Colors.white,
              onPressed: () => _openAddOfferingSheet(),
              icon: const Icon(Icons.add_task_rounded),
              label: const Text('Add Package', style: TextStyle(fontWeight: FontWeight.w700)),
            )
          : null,
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: DZoneTheme.sapphire))
          : !approved
              ? PartnerApprovalGate(
                  vendorRole: 'service_supplier',
                  hasProfile: pr != null,
                  businessName: pr?.businessName ?? '',
                  subtitle: pr != null ? '${pr.city}${pr.postalCode.isNotEmpty ? " ${pr.postalCode}" : ""}' : '',
                  kycRecord: s.serviceSupplierKyc,
                  onRefresh: () async {
                    final wasApproved = _isApproved;
                    await s.refreshServiceSupplierWorkspace();
                    if (!mounted) return;
                    setState(() {});
                    _syncApprovalPoll();
                    if (!wasApproved && _isApproved) {
                      _toast('Approved by Admin! Pending orders & nearby alerts are now synced.');
                    } else if (s.serviceSupplierKyc?.isPending == true) {
                      _toast('Still pending Admin review.');
                    }
                  },
                  onEditProfile: () => _openProviderSheet(pr),
                  onUploadKyc: () => _openSupplierKycSheet(pr?.businessName ?? ''),
                )
              : TabBarView(
                  controller: _tabs,
                  children: [
                    _buildProfileTab(s, pr),
                    _buildPackagesTab(s, myOfferings),
                    _buildJobsTab(s),
                    _buildDeliveryTab(s, pr),
                  ],
                ),
    );
  }

  Widget _buildProfileTab(AppStore s, ServiceProvider? pr) {
    final kyc = s.serviceSupplierKyc;
    return RefreshIndicator(
      color: DZoneTheme.sapphire,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        children: [
          if (pr != null)
            Container(
              padding: const EdgeInsets.all(14),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: pr.isOnline ? const Color(0xFFECFDF5) : Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: pr.isOnline ? DZoneTheme.emerald : DZoneTheme.border),
              ),
              child: SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(
                  pr.isOnline ? 'You are ONLINE (Receiving Jobs)' : 'You are OFFLINE',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    color: pr.isOnline ? DZoneTheme.emerald : DZoneTheme.ink,
                  ),
                ),
                subtitle: Text('${pr.city} · ${pr.radiusKm} km radius · ${pr.completedJobs} completed'),
                value: pr.isOnline,
                onChanged: (v) async {
                  try {
                    await s.api.toggleSupplierOnline(v);
                    _toast(v ? 'You are now online!' : 'Switched offline');
                    await _load();
                  } catch (e) {
                    _toast(e.toString());
                  }
                },
              ),
            ),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Specialist Profile', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                if (pr == null)
                  const Text('Register as an electrician, AC technician, plumber, salon pro, driver, or helper to receive instant jobs.', style: TextStyle(fontSize: 12.5, color: DZoneTheme.muted))
                else ...[
                  Text(pr.businessName, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                  Text('${pr.ownerName} · ${pr.experienceYears} yrs exp · ${pr.areaName}, ${pr.city}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: pr.categories.map((c) => Chip(label: Text(c, style: const TextStyle(fontSize: 10.5)), visualDensity: VisualDensity.compact)).toList(),
                  ),
                ],
                const SizedBox(height: 10),
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire),
                  onPressed: () => _openProviderSheet(pr),
                  icon: const Icon(Icons.edit_outlined, size: 16),
                  label: Text(pr == null ? 'Register as Service Pro' : 'Edit Pro Profile'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Supplier KYC Proof', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text(
                  kyc == null
                      ? 'Not submitted yet. Upload Government ID proof to get verified.'
                      : 'Status: ${kyc.status.replaceAll('_', ' ').toUpperCase()} · ${kyc.proofType} (${kyc.proofNumberMasked})',
                  style: const TextStyle(fontSize: 12.5),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: () => _openSupplierKycSheet(pr?.businessName ?? ''),
                  icon: const Icon(Icons.upload_file_rounded, size: 18),
                  label: Text(kyc == null ? 'Upload KYC Proof' : 'Update KYC Proof'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPackagesTab(AppStore s, List<ServiceOffering> offerings) {
    if (offerings.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 110),
          Center(child: Text('No service packages added yet.', style: TextStyle(color: DZoneTheme.muted))),
        ],
      );
    }
    return RefreshIndicator(
      color: DZoneTheme.sapphire,
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        itemCount: offerings.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final o = offerings[idx];
          return Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(o.title, style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text('${o.category} · ${o.durationMins} mins · ${o.warrantyDays}d warranty', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                      const SizedBox(height: 4),
                      Text('${formatINR(o.price)}  (${o.status.toUpperCase()})', style: const TextStyle(fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Edit Package',
                  icon: const Icon(Icons.edit_outlined, size: 19, color: DZoneTheme.sapphire),
                  onPressed: () => _openAddOfferingSheet(existing: o),
                ),
                Switch(
                  value: o.status == 'active',
                  onChanged: (v) async {
                    try {
                      await s.api.updateServiceOffering(o.offeringId, {'status': v ? 'active' : 'paused'});
                      _toast('Package set to ${v ? "active" : "paused"}');
                      await _load();
                    } catch (e) {
                      _toast(e.toString());
                    }
                  },
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildJobsTab(AppStore s) {
    final jobs = s.providerBookings;
    final activeGeoAlerts = s.vendorBroadcasts
        .where((b) => b.status == 'searching' || b.status == 'escalated_to_app_team')
        .toList();
    return RefreshIndicator(
      color: DZoneTheme.sapphire,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        children: [
          if (activeGeoAlerts.isNotEmpty) ...[
            Text('Nearby Pickup & Live Radar Alerts (${activeGeoAlerts.length})', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            ...activeGeoAlerts.map((b) => Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: b.broadcastType == 'delivery' ? const Color(0xFFFFFBEB) : const Color(0xFFECFDF5),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: b.broadcastType == 'delivery' ? const Color(0xFFFCD34D) : const Color(0xFFA7F3D0),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(
                              color: b.broadcastType == 'delivery' ? const Color(0xFFD97706) : DZoneTheme.emerald,
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              b.broadcastType == 'delivery' ? 'DELIVERY PICKUP' : b.broadcastType.toUpperCase(),
                              style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: Colors.white),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '${b.buyerCity}${b.buyerPostalCode.isNotEmpty ? " · PIN ${b.buyerPostalCode}" : ""}',
                              style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(b.title.isNotEmpty ? b.title : b.referenceNumber, style: const TextStyle(fontWeight: FontWeight.w800)),
                      if (b.itemSummary.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 2),
                          child: Text(b.itemSummary, style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                        ),
                      const SizedBox(height: 4),
                      Text('${b.buyerName} · ${formatINR(b.amount)}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          TextButton(
                            onPressed: () async {
                              try {
                                await s.api.respondGeoBroadcast(b.broadcastId, 'decline');
                                _toast('Alert dismissed');
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('Skip'),
                          ),
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: b.broadcastType == 'delivery' ? const Color(0xFFD97706) : DZoneTheme.emerald,
                            ),
                            onPressed: () async {
                              try {
                                await s.api.respondGeoBroadcast(b.broadcastId, 'accept');
                                if (b.broadcastType == 'delivery' && b.deliveryDispatchId.isNotEmpty) {
                                  await s.api.updateDispatchStage(
                                    dispatchId: b.deliveryDispatchId,
                                    stage: 'picked',
                                    deliveryNote: 'Accepted from nearby pickup alert',
                                  );
                                  _toast('Pickup claimed! Check the Delivery tab to complete handover.');
                                  _tabs.animateTo(3);
                                } else {
                                  _toast('Request accepted!');
                                }
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: Text(b.broadcastType == 'delivery' ? 'Claim Pickup' : 'Accept'),
                          ),
                        ],
                      ),
                    ],
                  ),
                )),
            const SizedBox(height: 12),
          ],
          Text('Incoming Job Alerts (${s.serviceAlerts.length})', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          if (s.serviceAlerts.isEmpty)
            const Padding(
              padding: EdgeInsets.only(bottom: 16),
              child: Text('No pending alerts right now.', style: TextStyle(fontSize: 12.5, color: DZoneTheme.muted)),
            )
          else
            ...s.serviceAlerts.map((a) => Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: const Color(0xFFEFF6FF),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFBFDBFE)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(a.serviceTitle, style: const TextStyle(fontWeight: FontWeight.w800))),
                          if (a.matchReason.isNotEmpty)
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: DZoneTheme.sapphire.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(a.matchReason, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                            ),
                        ],
                      ),
                      Text('${a.category} · ${a.areaLabel} · Earn ${formatINR(a.providerNetAmount)}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          TextButton(
                            onPressed: () async {
                              try {
                                await s.api.declineServiceAlert(a.alertId);
                                _toast('Alert declined');
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('Decline'),
                          ),
                          FilledButton(
                            style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire),
                            onPressed: () async {
                              try {
                                await s.api.acceptServiceAlert(a.alertId);
                                _toast('Job accepted!');
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('Accept Job'),
                          ),
                        ],
                      ),
                    ],
                  ),
                )),
          const SizedBox(height: 12),
          Text('Assigned Bookings (${jobs.length})', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          if (jobs.isEmpty)
            const Text('No assigned customer jobs yet.', style: TextStyle(fontSize: 12.5, color: DZoneTheme.muted)),
          ...jobs.map((b) => Container(
                margin: const EdgeInsets.only(bottom: 10),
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
                        Text(b.bookingNumber, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                        Text(b.status.toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800)),
                      ],
                    ),
                    Text(b.serviceTitle, style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${b.buyerName} · ${b.serviceAddress}, ${b.city}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      children: [
                        OutlinedButton(
                          onPressed: () => _openEstimateSheet(b),
                          child: const Text('Send Estimate', style: TextStyle(fontSize: 11.5)),
                        ),
                        if (b.status == 'accepted')
                          FilledButton(
                            onPressed: () async {
                              try {
                                await s.api.updateServiceBookingStatus(b.bookingId, 'en_route');
                                _toast('Marked En Route');
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('En Route', style: TextStyle(fontSize: 11.5)),
                          ),
                        if (b.status == 'en_route')
                          FilledButton(
                            onPressed: () async {
                              try {
                                await s.api.updateServiceBookingStatus(b.bookingId, 'in_progress');
                                _toast('Job started');
                                await _load();
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('Start Job', style: TextStyle(fontSize: 11.5)),
                          ),
                        if (b.status == 'in_progress')
                          FilledButton(
                            style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                            onPressed: () => _openCompleteOtpDialog(b),
                            child: const Text('Complete', style: TextStyle(fontSize: 11.5)),
                          ),
                      ],
                    ),
                  ],
                ),
              )),
        ],
      ),
    );
  }

  Widget _buildDeliveryTab(AppStore s, ServiceProvider? pr) {
    final myCity = (pr?.city ?? '').trim().toLowerCase();
    final myPin = (pr?.postalCode ?? '').replaceAll(RegExp(r'\D'), '');
    final myPinPrefix = myPin.length >= 3 ? myPin.substring(0, 3) : '';

    bool isNearMe(DeliveryDispatch d) {
      final dPin = d.shippingPostalCode.replaceAll(RegExp(r'\D'), '');
      if (myPin.isNotEmpty && dPin == myPin) return true;
      if (myPinPrefix.isNotEmpty && dPin.startsWith(myPinPrefix)) return true;
      final pCity = d.pickupCity.trim().toLowerCase();
      final sCity = d.shippingCity.trim().toLowerCase();
      if (myCity.isNotEmpty &&
          ((pCity.isNotEmpty && (pCity.contains(myCity) || myCity.contains(pCity))) ||
              (sCity.isNotEmpty && (sCity.contains(myCity) || myCity.contains(sCity))))) {
        return true;
      }
      return false;
    }

    final list = [...s.deliveryDispatches];
    list.sort((a, b) {
      final aReady = a.stage == 'ready_for_pickup' ? 0 : 1;
      final bReady = b.stage == 'ready_for_pickup' ? 0 : 1;
      if (aReady != bReady) return aReady.compareTo(bReady);
      final aNear = isNearMe(a) ? 0 : 1;
      final bNear = isNearMe(b) ? 0 : 1;
      return aNear.compareTo(bNear);
    });

    if (list.isEmpty) {
      return RefreshIndicator(
        color: DZoneTheme.sapphire,
        onRefresh: _load,
        child: ListView(
          children: const [
            SizedBox(height: 110),
            Center(
              child: Text(
                'No packed orders waiting for pickup yet.\nPending orders near your PIN will appear here automatically.',
                textAlign: TextAlign.center,
                style: TextStyle(color: DZoneTheme.muted, fontSize: 13),
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      color: DZoneTheme.sapphire,
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
        itemCount: list.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, idx) {
          final d = list[idx];
          final near = isNearMe(d);
          final isReady = d.stage == 'ready_for_pickup';
          return Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: isReady && near ? const Color(0xFFFFFBEB) : Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: isReady && near ? const Color(0xFFF59E0B) : DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(d.orderNumber, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: DZoneTheme.sapphire)),
                    const SizedBox(width: 6),
                    if (near)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(color: DZoneTheme.emerald, borderRadius: BorderRadius.circular(6)),
                        child: const Text('NEAR YOU', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: Colors.white)),
                      ),
                    const Spacer(),
                    Text(d.stage.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: DZoneTheme.muted)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(d.productTitle, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                const SizedBox(height: 3),
                Text('Pickup: ${d.storeName}${d.pickupCity.isNotEmpty ? " (${d.pickupCity})" : ""}', style: const TextStyle(fontSize: 12, color: DZoneTheme.ink)),
                Text('Drop: ${d.shippingAddress}, ${d.shippingCity} ${d.shippingPostalCode}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                const SizedBox(height: 4),
                Text('${d.buyerName} · ${d.paymentMethod.toUpperCase()} · ${formatINR(d.totalAmount)}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    if (d.stage == 'ready_for_pickup')
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFD97706)),
                        onPressed: () async {
                          try {
                            await s.api.updateDispatchStage(dispatchId: d.dispatchId, stage: 'picked');
                            _toast('Parcel picked up from ${d.storeName}!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        icon: const Icon(Icons.inventory_2_outlined, size: 16),
                        label: const Text('Pick Up Parcel', style: TextStyle(fontSize: 12)),
                      ),
                    if (d.stage == 'ready_for_pickup' || d.stage == 'picked')
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire),
                        onPressed: () async {
                          try {
                            await s.api.updateDispatchStage(dispatchId: d.dispatchId, stage: 'taken');
                            _toast('Marked Out for Delivery!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        icon: const Icon(Icons.delivery_dining_rounded, size: 16),
                        label: const Text('Out for Delivery', style: TextStyle(fontSize: 12)),
                      ),
                    if (d.stage == 'taken' || d.stage == 'hub_out_for_delivery')
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                        onPressed: () async {
                          try {
                            await s.api.updateDispatchStage(dispatchId: d.dispatchId, stage: 'delivered');
                            _toast('Order marked Delivered!');
                            await _load();
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        icon: const Icon(Icons.check_circle_outline, size: 16),
                        label: const Text('Mark Delivered', style: TextStyle(fontSize: 12)),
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

  void _openProviderSheet(ServiceProvider? existing) {
    final s = widget.store;
    final bizCtrl = TextEditingController(text: existing?.businessName ?? '');
    final ownerCtrl = TextEditingController(text: existing?.ownerName ?? s.profile?.displayName ?? s.user?.displayName ?? '');
    final cityCtrl = TextEditingController(text: existing?.city ?? s.location.city);
    final areaCtrl = TextEditingController(text: existing?.areaName ?? s.location.areaName);
    final pinCtrl = TextEditingController(text: existing?.postalCode ?? s.location.postalCode);
    final expCtrl = TextEditingController(text: '${existing?.experienceYears ?? 2}');
    final radCtrl = TextEditingController(text: '${existing?.radiusKm ?? 15}');
    final cats = <String>{...(existing?.categories ?? [kServiceCategories.first])};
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
                const Text('Service Provider Profile', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (formError != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF1F2),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: DZoneTheme.crimson.withValues(alpha: 0.4)),
                    ),
                    child: Text(formError!, style: const TextStyle(color: DZoneTheme.crimson, fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                TextField(controller: bizCtrl, decoration: const InputDecoration(labelText: 'Business / Trade Name *')),
                const SizedBox(height: 8),
                TextField(controller: ownerCtrl, decoration: const InputDecoration(labelText: 'Owner / Specialist Name *')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City *'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN Code'))),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(controller: areaCtrl, decoration: const InputDecoration(labelText: 'Area / Locality')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: expCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Experience (yrs)'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: radCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Radius (km)'))),
                  ],
                ),
                const SizedBox(height: 10),
                const Text('Service Categories', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: kServiceCategories.map((c) {
                    final on = cats.contains(c);
                    return FilterChip(
                      label: Text(c, style: const TextStyle(fontSize: 10.5)),
                      selected: on,
                      onSelected: (v) => setSheet(() {
                        if (v) {
                          cats.add(c);
                        } else if (cats.length > 1) {
                          cats.remove(c);
                        }
                      }),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          if (bizCtrl.text.trim().isEmpty || cityCtrl.text.trim().isEmpty) {
                            setSheet(() => formError = 'Enter your business name and city.');
                            return;
                          }
                          setSheet(() {
                            saving = true;
                            formError = null;
                          });
                          try {
                            await s.api.saveMyServiceProvider({
                              'businessName': bizCtrl.text.trim(),
                              'ownerName': ownerCtrl.text.trim(),
                              'categories': cats.toList(),
                              'city': cityCtrl.text.trim(),
                              'areaName': areaCtrl.text.trim(),
                              'postalCode': pinCtrl.text.trim(),
                              'lat': s.location.lat,
                              'lng': s.location.lng,
                              'hasCoords': s.location.lat != 0 || s.location.lng != 0,
                              'radiusKm': int.tryParse(radCtrl.text.trim()) ?? 15,
                              'experienceYears': int.tryParse(expCtrl.text.trim()) ?? 2,
                              'isOnline': _isApproved ? (existing?.isOnline ?? false) : false,
                            });
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Service Pro profile saved!');
                            await _load();
                          } catch (e) {
                            setSheet(() => formError = e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Profile'),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      bizCtrl.dispose();
      ownerCtrl.dispose();
      cityCtrl.dispose();
      areaCtrl.dispose();
      pinCtrl.dispose();
      expCtrl.dispose();
      radCtrl.dispose();
    });
  }

  void _openSupplierKycSheet(String defaultBusiness) {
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
                const Text('Service Supplier KYC', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (formError != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF1F2),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: DZoneTheme.crimson.withValues(alpha: 0.4)),
                    ),
                    child: Text(formError!, style: const TextStyle(color: DZoneTheme.crimson, fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                TextField(controller: bizCtrl, decoration: const InputDecoration(labelText: 'Business / Trade Name *')),
                const SizedBox(height: 8),
                TextField(controller: legalCtrl, decoration: const InputDecoration(labelText: 'Full Legal Name *')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  key: ValueKey('sup_primary_$proofType'),
                  initialValue: proofType,
                  decoration: const InputDecoration(labelText: 'Primary Government ID Type'),
                  items: kKycProofTypes.map((t) => DropdownMenuItem(value: t, child: Text(t))).toList(),
                  onChanged: (v) => setSheet(() => proofType = v ?? proofType),
                ),
                const SizedBox(height: 8),
                TextField(controller: numCtrl, decoration: const InputDecoration(labelText: 'Primary ID Number *')),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  key: ValueKey('sup_sec_$secProofType'),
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
                  label: Text(doc == null ? 'Upload Gov ID Photo *' : 'Selected: ${doc!.fileName} (Tap to replace)'),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire, minimumSize: const Size.fromHeight(46)),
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
                              vendorRole: 'service_supplier',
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

  void _openAddOfferingSheet({ServiceOffering? existing}) {
    if (widget.store.serviceSupplierKyc?.isVerified != true) {
      _toast('Admin KYC approval is required before adding service packages.');
      return;
    }
    final pr = widget.store.myServiceProvider;
    String category = existing?.category ??
        (pr?.categories.isNotEmpty == true ? pr!.categories.first : kServiceCategories.first);
    if (!kServiceCategories.contains(category)) category = kServiceCategories.first;
    final titleCtrl = TextEditingController(text: existing?.title ?? '');
    final descCtrl = TextEditingController(text: existing?.description ?? '');
    final priceCtrl = TextEditingController(text: existing != null ? existing.price.toStringAsFixed(0) : '');
    final mrpCtrl = TextEditingController(text: existing != null ? existing.mrp.toStringAsFixed(0) : '');
    final visitCtrl = TextEditingController(text: existing != null && existing.visitingCharge > 0 ? existing.visitingCharge.toStringAsFixed(0) : '');
    final srvCtrl = TextEditingController(text: existing != null && existing.serviceCharge > 0 ? existing.serviceCharge.toStringAsFixed(0) : '');
    final durCtrl = TextEditingController(text: existing != null ? '${existing.durationMins}' : '60');
    final warCtrl = TextEditingController(text: existing != null ? '${existing.warrantyDays}' : '30');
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
                Text(existing == null ? 'Add Service Package' : 'Edit Service Package', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                if (formError != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF1F2),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: DZoneTheme.crimson.withValues(alpha: 0.4)),
                    ),
                    child: Text(formError!, style: const TextStyle(color: DZoneTheme.crimson, fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                DropdownButtonFormField<String>(
                  key: ValueKey('srv_cat_$category'),
                  initialValue: category,
                  items: kServiceCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                  onChanged: (v) => setSheet(() => category = v ?? category),
                ),
                const SizedBox(height: 8),
                TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Service Title *')),
                const SizedBox(height: 8),
                TextField(controller: descCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'What is included')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: priceCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Price ₹ *'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: mrpCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'MRP ₹'))),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: visitCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Visiting Fee ₹'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: srvCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Service Charge ₹'))),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: durCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Duration (mins)'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: warCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Warranty (days)'))),
                  ],
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire, minimumSize: const Size.fromHeight(46)),
                  onPressed: saving
                      ? null
                      : () async {
                          final price = double.tryParse(priceCtrl.text.trim()) ?? 0;
                          if (titleCtrl.text.trim().isEmpty || price <= 0) {
                            setSheet(() => formError = 'Enter a service title and a valid price > ₹0.');
                            return;
                          }
                          setSheet(() {
                            saving = true;
                            formError = null;
                          });
                          try {
                            final payload = {
                              'category': category,
                              'title': titleCtrl.text.trim(),
                              'description': descCtrl.text.trim(),
                              'price': price,
                              'mrp': double.tryParse(mrpCtrl.text.trim()) ?? price,
                              if ((double.tryParse(visitCtrl.text.trim()) ?? 0) > 0) 'visitingCharge': double.tryParse(visitCtrl.text.trim()),
                              if ((double.tryParse(srvCtrl.text.trim()) ?? 0) > 0) 'serviceCharge': double.tryParse(srvCtrl.text.trim()),
                              'durationMins': int.tryParse(durCtrl.text.trim()) ?? 60,
                              'warrantyDays': int.tryParse(warCtrl.text.trim()) ?? 30,
                              'city': pr?.city ?? widget.store.location.city,
                              'stock': existing?.stock ?? 10,
                            };
                            if (existing == null) {
                              await widget.store.api.createServiceOffering(payload);
                              _toast('Service package published!');
                            } else {
                              await widget.store.api.updateServiceOffering(existing.offeringId, payload);
                              _toast('Service package updated!');
                            }
                            if (ctx.mounted) Navigator.pop(ctx);
                            await _load();
                          } catch (e) {
                            setSheet(() => formError = e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : (existing == null ? 'Publish Package' : 'Save Changes')),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      titleCtrl.dispose();
      descCtrl.dispose();
      priceCtrl.dispose();
      mrpCtrl.dispose();
      visitCtrl.dispose();
      srvCtrl.dispose();
      durCtrl.dispose();
      warCtrl.dispose();
    });
  }

  void _openEstimateSheet(ServiceBooking b) {
    final visitCtrl = TextEditingController(text: '99');
    final svcCtrl = TextEditingController(text: b.price.toStringAsFixed(0));
    final noteCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Send Job Estimate'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: visitCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Visiting Charge ₹')),
            const SizedBox(height: 8),
            TextField(controller: svcCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Service / Parts Charge ₹')),
            const SizedBox(height: 8),
            TextField(controller: noteCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Breakdown Note')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              final v = double.tryParse(visitCtrl.text.trim()) ?? 0;
              final sc = double.tryParse(svcCtrl.text.trim()) ?? 0;
              await widget.store.api.submitServiceEstimate(
                bookingId: b.bookingId,
                visitingCharge: v,
                serviceCharge: sc,
                quotedEstimateAmount: v + sc,
                quotedBreakdownNote: noteCtrl.text,
              );
              if (ctx.mounted) Navigator.pop(ctx);
              _toast('Estimate sent to customer!');
              await _load();
            },
            child: const Text('Send Quote'),
          ),
        ],
      ),
    );
  }

  void _openCompleteOtpDialog(ServiceBooking b) {
    final otpCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Complete Service Job'),
        content: TextField(controller: otpCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Customer Completion OTP')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              try {
                await widget.store.api.updateServiceBookingStatus(b.bookingId, 'completed', otp: otpCtrl.text);
                if (ctx.mounted) Navigator.pop(ctx);
                _toast('Job completed!');
                await _load();
              } catch (e) {
                _toast(e.toString());
              }
            },
            child: const Text('Confirm'),
          ),
        ],
      ),
    );
  }
}
