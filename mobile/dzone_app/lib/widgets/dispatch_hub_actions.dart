import 'dart:math';
import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

String _generateAwb(String partnerCode, String orderNumber) {
  final prefix = switch (partnerCode) {
    'delhivery' => 'DLV',
    'bluedart' => 'BDT',
    'dtdc' => 'DTDC',
    'xpressbees' => 'XPB',
    'ecom' => 'ECM',
    'indiapost' => 'IND',
    _ => 'HUB',
  };
  final cleaned = orderNumber.replaceAll(RegExp(r'[^A-Za-z0-9]'), '').toUpperCase();
  final suffix = cleaned.length > 6 ? cleaned.substring(cleaned.length - 6) : cleaned;
  final rand = 100 + Random().nextInt(900);
  return '$prefix$suffix$rand';
}

Future<void> showHubHandoverDialog({
  required BuildContext context,
  required AppStore store,
  required DeliveryDispatch dispatch,
  required VoidCallback onSuccess,
  required void Function(String msg) onToast,
}) async {
  String partnerCode = kCourierPartners.first.code;
  String partnerName = kCourierPartners.first.name;
  final cityLabel = dispatch.pickupCity.trim().isNotEmpty ? dispatch.pickupCity.trim() : 'City';
  final awbCtrl = TextEditingController();
  final hubCtrl = TextEditingController(text: '$partnerName $cityLabel Origin Hub');
  final noteCtrl = TextEditingController();
  bool submitting = false;

  await showDialog<void>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setDlg) => AlertDialog(
        title: Text('Hand Over to Hub · ${dispatch.orderNumber}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Intercity route: ${dispatch.pickupCity.isNotEmpty ? dispatch.pickupCity : "Origin"} → ${dispatch.shippingCity.isNotEmpty ? dispatch.shippingCity : "Destination"}. Drop the parcel at the nearest courier hub and enter its AWB / Tracking ID.',
                style: const TextStyle(fontSize: 12, color: DZoneTheme.muted),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                key: ValueKey(partnerCode),
                initialValue: partnerCode,
                decoration: const InputDecoration(
                  labelText: 'Courier Partner',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
                items: kCourierPartners
                    .map((c) => DropdownMenuItem(value: c.code, child: Text(c.name)))
                    .toList(),
                onChanged: (v) {
                  final next = kCourierPartners.firstWhere(
                    (c) => c.code == v,
                    orElse: () => kCourierPartners.first,
                  );
                  setDlg(() {
                    partnerCode = next.code;
                    partnerName = next.name;
                    if (hubCtrl.text.trim().isEmpty || hubCtrl.text.endsWith('Origin Hub')) {
                      hubCtrl.text = '${next.name} $cityLabel Origin Hub';
                    }
                  });
                },
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: awbCtrl,
                      decoration: const InputDecoration(
                        labelText: 'AWB / Tracking ID *',
                        hintText: 'e.g. DLV123456',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    onPressed: () {
                      setDlg(() {
                        awbCtrl.text = _generateAwb(partnerCode, dispatch.orderNumber);
                      });
                    },
                    child: const Text('Gen AWB', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: hubCtrl,
                decoration: const InputDecoration(
                  labelText: 'Origin Hub Name',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: noteCtrl,
                decoration: const InputDecoration(
                  labelText: 'Handover Note (optional)',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: submitting ? null : () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF1D4ED8)),
            onPressed: submitting
                ? null
                : () async {
                    final trackingId = awbCtrl.text.trim();
                    if (trackingId.isEmpty) {
                      onToast('Enter the AWB / Tracking ID (or tap Gen AWB).');
                      return;
                    }
                    setDlg(() => submitting = true);
                    try {
                      await store.api.handoverToHub(
                        dispatchId: dispatch.dispatchId,
                        courierPartner: partnerName,
                        courierTrackingId: trackingId,
                        hubName: hubCtrl.text.trim(),
                        deliveryNote: noteCtrl.text.trim(),
                      );
                      if (ctx.mounted) Navigator.pop(ctx);
                      onToast('Handed over to $partnerName Hub (AWB: $trackingId)!');
                      onSuccess();
                    } catch (e) {
                      onToast(e.toString());
                    } finally {
                      if (ctx.mounted) setDlg(() => submitting = false);
                    }
                  },
            icon: const Icon(Icons.hub_outlined, size: 16),
            label: Text(submitting ? 'Connecting...' : 'Confirm Handover'),
          ),
        ],
      ),
    ),
  );
  awbCtrl.dispose();
  hubCtrl.dispose();
  noteCtrl.dispose();
}

class DispatchHubPanel extends StatelessWidget {
  final AppStore store;
  final DeliveryDispatch dispatch;
  final Future<void> Function() onRefresh;
  final void Function(String msg) onToast;

  const DispatchHubPanel({
    super.key,
    required this.store,
    required this.dispatch,
    required this.onRefresh,
    required this.onToast,
  });

  @override
  Widget build(BuildContext context) {
    final partner = dispatch.courierPartner.isNotEmpty ? dispatch.courierPartner : 'Courier Hub';
    final awb = dispatch.courierTrackingId.isNotEmpty ? dispatch.courierTrackingId : dispatch.trackingCode;
    final hub = dispatch.hubName.isNotEmpty ? dispatch.hubName : '$partner Hub';

    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFBFDBFE)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.hub_outlined, size: 15, color: Color(0xFF1E3A8A)),
              const SizedBox(width: 5),
              Expanded(
                child: Text(
                  '$partner Connected',
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFF1E3A8A)),
                ),
              ),
              if (awb.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(5),
                    border: Border.all(color: const Color(0xFF93C5FD)),
                  ),
                  child: Text(
                    'AWB: $awb',
                    style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Color(0xFF1D4ED8)),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Hub: $hub · Mode: ${dispatch.hubConnectionMode.isNotEmpty ? dispatch.hubConnectionMode : "webhook_push"}',
            style: const TextStyle(fontSize: 11, color: Color(0xFF1E40AF)),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  foregroundColor: const Color(0xFF1E3A8A),
                  side: const BorderSide(color: Color(0xFF93C5FD)),
                ),
                onPressed: () async {
                  try {
                    await store.api.syncHub(dispatch.dispatchId);
                    onToast('Synced with $partner Hub!');
                    await onRefresh();
                  } catch (e) {
                    onToast(e.toString());
                  }
                },
                icon: const Icon(Icons.sync_rounded, size: 14),
                label: const Text('Sync Hub API', style: TextStyle(fontSize: 11)),
              ),
              if (dispatch.stage == 'handed_to_hub')
                FilledButton(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    backgroundColor: const Color(0xFF1D4ED8),
                  ),
                  onPressed: () async {
                    try {
                      await store.api.recordHubEvent(
                        dispatchId: dispatch.dispatchId,
                        status: 'IN_TRANSIT_TO_DEST_HUB',
                        city: dispatch.pickupCity,
                        note: 'Line-haul transit toward ${dispatch.shippingCity}',
                      );
                      onToast('Marked In Transit to ${dispatch.shippingCity}!');
                      await onRefresh();
                    } catch (e) {
                      onToast(e.toString());
                    }
                  },
                  child: const Text('Hub: In Transit →', style: TextStyle(fontSize: 11)),
                ),
              if (dispatch.stage == 'in_transit_hub')
                FilledButton(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    backgroundColor: const Color(0xFF1D4ED8),
                  ),
                  onPressed: () async {
                    try {
                      await store.api.recordHubEvent(
                        dispatchId: dispatch.dispatchId,
                        status: 'AT_DEST_HUB',
                        city: dispatch.shippingCity,
                        note: 'Reached ${dispatch.shippingCity} Destination Hub',
                      );
                      onToast('Marked at ${dispatch.shippingCity} Destination Hub!');
                      await onRefresh();
                    } catch (e) {
                      onToast(e.toString());
                    }
                  },
                  child: Text('Hub: Reached ${dispatch.shippingCity.isNotEmpty ? dispatch.shippingCity : "Dest"}', style: const TextStyle(fontSize: 11)),
                ),
              if (dispatch.stage == 'at_dest_hub')
                FilledButton(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    backgroundColor: const Color(0xFF1D4ED8),
                  ),
                  onPressed: () async {
                    try {
                      await store.api.recordHubEvent(
                        dispatchId: dispatch.dispatchId,
                        status: 'OUT_FOR_DELIVERY',
                        city: dispatch.shippingCity,
                        note: '$partner agent out for delivery in ${dispatch.shippingCity}',
                      );
                      onToast('Hub marked Out for Delivery!');
                      await onRefresh();
                    } catch (e) {
                      onToast(e.toString());
                    }
                  },
                  child: const Text('Hub: Out for Delivery', style: TextStyle(fontSize: 11)),
                ),
              if (dispatch.stage == 'hub_out_for_delivery')
                FilledButton(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    backgroundColor: DZoneTheme.emerald,
                  ),
                  onPressed: () async {
                    try {
                      await store.api.recordHubEvent(
                        dispatchId: dispatch.dispatchId,
                        status: 'DELIVERED',
                        city: dispatch.shippingCity,
                        note: 'Delivered in ${dispatch.shippingCity} by $partner Hub',
                      );
                      onToast('Hub marked order Delivered!');
                      await onRefresh();
                    } catch (e) {
                      onToast(e.toString());
                    }
                  },
                  child: const Text('Hub: Mark Delivered', style: TextStyle(fontSize: 11)),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class DispatchActionControls extends StatelessWidget {
  final AppStore store;
  final DeliveryDispatch dispatch;
  final Future<void> Function() onRefresh;
  final void Function(String msg) onToast;
  final bool showPushGps;

  const DispatchActionControls({
    super.key,
    required this.store,
    required this.dispatch,
    required this.onRefresh,
    required this.onToast,
    this.showPushGps = false,
  });

  @override
  Widget build(BuildContext context) {
    final isIntercity = dispatch.isIntercityHub;
    final st = dispatch.stage;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (isIntercity && (st == 'ready_for_pickup' || st == 'picked'))
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(top: 6, bottom: 6),
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: const Color(0xFFEFF6FF),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: const Color(0xFFBFDBFE)),
            ),
            child: Text(
              'Intercity order (${dispatch.pickupCity.isNotEmpty ? dispatch.pickupCity : "Origin"} → ${dispatch.shippingCity.isNotEmpty ? dispatch.shippingCity : "Dest"}). Step 1: Pick up from seller. Step 2: Hand over to nearest Courier Hub & enter Tracking / AWB ID.',
              style: const TextStyle(fontSize: 11, color: Color(0xFF1E40AF), fontWeight: FontWeight.w600),
            ),
          ),
        if (dispatch.isHubStage)
          DispatchHubPanel(
            store: store,
            dispatch: dispatch,
            onRefresh: onRefresh,
            onToast: onToast,
          ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: [
            if (showPushGps)
              OutlinedButton.icon(
                onPressed: () async {
                  try {
                    await store.autoDetectLocation();
                    final loc = store.location;
                    if (loc.lat == 0 && loc.lng == 0) {
                      onToast('Enable GPS to push live rider location.');
                      return;
                    }
                    await store.api.pushRiderLocation(
                      dispatchId: dispatch.dispatchId,
                      lat: loc.lat,
                      lng: loc.lng,
                      accuracyMeters: loc.accuracyMeters,
                    );
                    onToast('Live GPS pushed for ${dispatch.orderNumber}!');
                  } catch (e) {
                    onToast(e.toString());
                  }
                },
                icon: const Icon(Icons.gps_fixed_rounded, size: 15),
                label: const Text('Push GPS', style: TextStyle(fontSize: 11.5)),
              ),
            if (st == 'ready_for_pickup')
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFFD97706)),
                onPressed: () async {
                  try {
                    await store.api.updateDispatchStage(dispatchId: dispatch.dispatchId, stage: 'picked');
                    onToast(isIntercity
                        ? 'Parcel picked up! Now hand over to the nearest Courier Hub.'
                        : 'Parcel picked up from ${dispatch.storeName}!');
                    await onRefresh();
                  } catch (e) {
                    onToast(e.toString());
                  }
                },
                icon: const Icon(Icons.inventory_2_outlined, size: 16),
                label: Text(isIntercity ? '1. Pick Up Parcel' : 'Pick Up Parcel', style: const TextStyle(fontSize: 12)),
              ),
            if (isIntercity && (st == 'ready_for_pickup' || st == 'picked'))
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF1D4ED8)),
                onPressed: () => showHubHandoverDialog(
                  context: context,
                  store: store,
                  dispatch: dispatch,
                  onSuccess: () => onRefresh(),
                  onToast: onToast,
                ),
                icon: const Icon(Icons.hub_outlined, size: 16),
                label: const Text('2. Hand Over to Hub', style: TextStyle(fontSize: 12)),
              ),
            if (!isIntercity && (st == 'ready_for_pickup' || st == 'picked'))
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.sapphire),
                onPressed: () async {
                  try {
                    await store.api.updateDispatchStage(dispatchId: dispatch.dispatchId, stage: 'taken');
                    onToast('Marked Out for Delivery!');
                    await onRefresh();
                  } catch (e) {
                    onToast(e.toString());
                  }
                },
                icon: const Icon(Icons.delivery_dining_rounded, size: 16),
                label: const Text('Out for Delivery', style: TextStyle(fontSize: 12)),
              ),
            if (!isIntercity && st == 'taken')
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.emerald),
                onPressed: () async {
                  try {
                    await store.api.updateDispatchStage(dispatchId: dispatch.dispatchId, stage: 'delivered');
                    onToast('Order marked Delivered!');
                    await onRefresh();
                  } catch (e) {
                    onToast(e.toString());
                  }
                },
                icon: const Icon(Icons.check_circle_outline, size: 16),
                label: const Text('Mark Delivered', style: TextStyle(fontSize: 12)),
              ),
          ],
        ),
      ],
    );
  }
}
