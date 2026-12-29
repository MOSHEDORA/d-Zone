import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class LiveTrackingScreen extends StatefulWidget {
  final AppStore store;
  final String orderRef;
  final String initialTitle;
  final bool isQuickOrder;

  const LiveTrackingScreen({
    super.key,
    required this.store,
    required this.orderRef,
    this.initialTitle = '',
    this.isQuickOrder = false,
  });

  @override
  State<LiveTrackingScreen> createState() => _LiveTrackingScreenState();
}

class _LiveTrackingScreenState extends State<LiveTrackingScreen>
    with SingleTickerProviderStateMixin {
  final MapController _mapController = MapController();
  late final AnimationController _pulseCtrl;

  OrderTrackingInfo? _info;
  String? _error;
  bool _loading = true;
  bool _updatingPin = false;
  bool _hasFittedOnce = false;
  bool _mapReady = false;
  String _tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    _pulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..repeat(reverse: true);

    _loadMapConfig();
    _fetchTracking();
    _pollTimer = Timer.periodic(
      const Duration(seconds: 4),
      (_) => _fetchTracking(silent: true),
    );
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _pulseCtrl.dispose();
    _mapController.dispose();
    super.dispose();
  }

  Future<void> _loadMapConfig() async {
    try {
      final cfg = await widget.store.api.fetchGeoMapConfig();
      final tpl = cfg['geoapifyTileTemplate']?.toString().trim() ?? '';
      if (mounted && tpl.isNotEmpty) {
        setState(() => _tileUrl = tpl);
      }
    } catch (_) {
      // Keep OpenStreetMap tile fallback
    }
  }

  Future<void> _fetchTracking({bool silent = false}) async {
    if (!silent && mounted) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final data = await widget.store.api.trackOrder(widget.orderRef);
      if (!mounted) return;
      setState(() {
        _info = data;
        _error = null;
        _loading = false;
      });
      if (_mapReady && !_hasFittedOnce) {
        WidgetsBinding.instance.addPostFrameCallback((_) => _fitRoute());
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  bool _isValid(double lat, double lng) => lat.abs() > 0.001 && lng.abs() > 0.001;

  List<LatLng> _buildRoutePoints(OrderTrackingInfo info) {
    if (info.waypoints.length >= 2) {
      return info.waypoints.map((p) => LatLng(p.lat, p.lng)).toList();
    }
    final pts = <LatLng>[];
    if (_isValid(info.pickupLat, info.pickupLng)) {
      pts.add(LatLng(info.pickupLat, info.pickupLng));
    }
    if (_isValid(info.riderLat, info.riderLng)) {
      pts.add(LatLng(info.riderLat, info.riderLng));
    }
    if (_isValid(info.dropLat, info.dropLng)) {
      pts.add(LatLng(info.dropLat, info.dropLng));
    }
    return pts;
  }

  LatLng? _resolveCenter(OrderTrackingInfo? info) {
    if (info == null) return null;
    if (_isValid(info.riderLat, info.riderLng)) {
      return LatLng(info.riderLat, info.riderLng);
    }
    if (_isValid(info.dropLat, info.dropLng)) {
      return LatLng(info.dropLat, info.dropLng);
    }
    if (_isValid(info.pickupLat, info.pickupLng)) {
      return LatLng(info.pickupLat, info.pickupLng);
    }
    return null;
  }

  void _fitRoute() {
    final info = _info;
    if (!_mapReady || info == null) return;
    final boundsPts = <LatLng>[];
    if (_isValid(info.pickupLat, info.pickupLng)) {
      boundsPts.add(LatLng(info.pickupLat, info.pickupLng));
    }
    if (_isValid(info.riderLat, info.riderLng)) {
      boundsPts.add(LatLng(info.riderLat, info.riderLng));
    }
    if (_isValid(info.dropLat, info.dropLng)) {
      boundsPts.add(LatLng(info.dropLat, info.dropLng));
    }
    if (boundsPts.isEmpty) return;

    final distinct = boundsPts
        .map((p) => '${p.latitude.toStringAsFixed(4)},${p.longitude.toStringAsFixed(4)}')
        .toSet();
    _hasFittedOnce = true;
    try {
      if (distinct.length < 2) {
        _mapController.move(boundsPts.first, 14.5);
      } else {
        final bounds = LatLngBounds.fromPoints(boundsPts);
        _mapController.fitCamera(
          CameraFit.bounds(
            bounds: bounds,
            padding: const EdgeInsets.fromLTRB(58, 120, 58, 300),
            maxZoom: 15.5,
          ),
        );
      }
    } catch (_) {}
  }

  String _headlineFor(OrderTrackingInfo info) {
    if (info.statusHeadline.trim().isNotEmpty) return info.statusHeadline.trim();
    switch (info.stage.toLowerCase()) {
      case 'placed':
        return 'Order Placed · With Seller';
      case 'confirmed':
        return 'Seller Packing Your Order';
      case 'packed':
      case 'ready_for_pickup':
        return 'Waiting for Delivery Agent Pickup';
      case 'picked':
        return 'With Delivery Agent · Picked Up';
      case 'taken':
      case 'out_for_delivery':
      case 'shipped':
        return 'Ready to Deliver · On the Way';
      case 'handed_to_hub':
        return 'At Origin Hub';
      case 'in_transit_hub':
        return 'In Transit Between Hubs';
      case 'at_dest_hub':
        return 'At Destination Hub · Ready to Deliver';
      case 'hub_out_for_delivery':
        return 'With Delivery Agent · Ready to Deliver';
      case 'delivered':
        return 'Delivered';
      default:
        return info.stage.replaceAll('_', ' ').toUpperCase();
    }
  }

  String _locationLabelFor(OrderTrackingInfo info) {
    if (info.currentLocationLabel.trim().isNotEmpty) {
      return info.currentLocationLabel.trim();
    }
    final sellerLoc = info.pickupCity.isNotEmpty
        ? info.pickupCity
        : (info.storeName.isNotEmpty ? info.storeName : 'seller store');
    final dropLoc = info.shippingCity.isNotEmpty ? info.shippingCity : 'your address';
    final rider = info.deliveryBoyName.isNotEmpty ? info.deliveryBoyName : 'delivery agent';
    final hub = info.hubName.isNotEmpty ? info.hubName : '$sellerLoc Hub';
    switch (info.stage.toLowerCase()) {
      case 'placed':
        return 'With seller in $sellerLoc — waiting to confirm';
      case 'confirmed':
        return 'With seller in $sellerLoc · Packing package';
      case 'packed':
      case 'ready_for_pickup':
        return 'Packed with seller in $sellerLoc · Waiting for delivery agent to pick up';
      case 'picked':
        return 'With $rider · Picked up from seller in $sellerLoc';
      case 'taken':
      case 'out_for_delivery':
      case 'shipped':
        return 'With $rider · Heading to $dropLoc';
      case 'handed_to_hub':
        return 'With hub team at $hub ($sellerLoc)';
      case 'in_transit_hub':
        return 'Moving from $hub towards $dropLoc hub';
      case 'at_dest_hub':
        return 'Arrived at $dropLoc hub · Waiting for delivery agent';
      case 'hub_out_for_delivery':
        return 'With $rider · Out for final delivery in $dropLoc';
      case 'delivered':
        return 'Delivered to $dropLoc';
      default:
        return 'With seller in $sellerLoc';
    }
  }

  List<({String label, bool done, bool active})> _buildSteps(OrderTrackingInfo info) {
    final s = info.stage.toLowerCase();
    final isHub = info.deliveryMode == 'intercity_hub' ||
        s == 'handed_to_hub' ||
        s == 'in_transit_hub' ||
        s == 'at_dest_hub' ||
        s == 'hub_out_for_delivery';

    if (isHub) {
      const stages = [
        ('Placed', ['placed']),
        ('Packing', ['confirmed', 'packed', 'ready_for_pickup']),
        ('Origin Hub', ['picked', 'handed_to_hub']),
        ('In Transit', ['in_transit_hub']),
        ('Out for Del.', ['at_dest_hub', 'hub_out_for_delivery', 'taken', 'out_for_delivery']),
        ('Delivered', ['delivered']),
      ];
      int activeIdx = 0;
      for (var i = 0; i < stages.length; i++) {
        if (stages[i].$2.contains(s)) {
          activeIdx = i;
          break;
        }
      }
      return List.generate(
        stages.length,
        (i) => (label: stages[i].$1, done: i < activeIdx, active: i == activeIdx),
      );
    }

    const stages = [
      ('Placed', ['placed']),
      ('Packing', ['confirmed']),
      ('Waiting Pickup', ['packed', 'ready_for_pickup']),
      ('With Agent', ['picked', 'taken', 'shipped', 'out_for_delivery']),
      ('Delivered', ['delivered']),
    ];
    int activeIdx = 0;
    for (var i = 0; i < stages.length; i++) {
      if (stages[i].$2.contains(s)) {
        activeIdx = i;
        break;
      }
    }
    return List.generate(
      stages.length,
      (i) => (label: stages[i].$1, done: i < activeIdx, active: i == activeIdx),
    );
  }

  Future<void> _updateDropPin() async {
    setState(() => _updatingPin = true);
    try {
      await widget.store.autoDetectLocation();
      final loc = widget.store.location;
      if (loc.lat == 0 && loc.lng == 0) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Could not lock GPS coordinates. Enable location services.'),
              behavior: SnackBarBehavior.floating,
            ),
          );
        }
        return;
      }
      await widget.store.api.updateDropLocation(widget.orderRef, loc.lat, loc.lng);
      await _fetchTracking(silent: true);
      _hasFittedOnce = false;
      WidgetsBinding.instance.addPostFrameCallback((_) => _fitRoute());
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Drop pin updated from your live GPS!'),
            behavior: SnackBarBehavior.floating,
            backgroundColor: DZoneTheme.emerald,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString()),
            behavior: SnackBarBehavior.floating,
            backgroundColor: DZoneTheme.crimson,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _updatingPin = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final info = _info;
    final center = _resolveCenter(info) ?? const LatLng(16.9891, 82.2475);
    final routePoints = info != null ? _buildRoutePoints(info) : const <LatLng>[];
    final remainingPts = info != null
        ? info.remainingWaypoints.map((p) => LatLng(p.lat, p.lng)).toList()
        : const <LatLng>[];
    final trailPts = info != null
        ? info.gpsTrail.map((p) => LatLng(p.lat, p.lng)).toList()
        : const <LatLng>[];
    final hasAnyCoord = info != null &&
        (_isValid(info.pickupLat, info.pickupLng) ||
            _isValid(info.riderLat, info.riderLng) ||
            _isValid(info.dropLat, info.dropLng));
    final isQuick = widget.isQuickOrder ||
        (info?.sameDayDelivery == true) ||
        (info?.deliverySpeedMode == 'quick');

    return Scaffold(
      backgroundColor: const Color(0xFFF3F4F6),
      body: Stack(
        children: [
          // Interactive live map layer
          Positioned.fill(
            child: hasAnyCoord
                ? FlutterMap(
                    mapController: _mapController,
                    options: MapOptions(
                      initialCenter: center,
                      initialZoom: 13.0,
                      minZoom: 4,
                      maxZoom: 18,
                      onMapReady: () {
                        _mapReady = true;
                        _fitRoute();
                      },
                    ),
                    children: [
                      TileLayer(
                        urlTemplate: _tileUrl,
                        userAgentPackageName: 'com.dzone.marketplace',
                      ),
                      if (routePoints.length >= 2)
                        PolylineLayer(
                          polylines: [
                            Polyline(
                              points: routePoints,
                              strokeWidth: 4.5,
                              color: const Color(0xFF94A3B8),
                              borderStrokeWidth: 1.5,
                              borderColor: Colors.white,
                            ),
                            if (remainingPts.length >= 2)
                              Polyline(
                                points: remainingPts,
                                strokeWidth: 5.0,
                                color: isQuick ? DZoneTheme.emerald : DZoneTheme.sapphire,
                                borderStrokeWidth: 1.5,
                                borderColor: Colors.white,
                              ),
                            if (trailPts.length >= 2)
                              Polyline(
                                points: trailPts,
                                strokeWidth: 3.5,
                                color: DZoneTheme.orange,
                              ),
                          ],
                        ),
                      MarkerLayer(
                          markers: [
                            if (_isValid(info.pickupLat, info.pickupLng))
                              Marker(
                                point: LatLng(info.pickupLat, info.pickupLng),
                                width: 46,
                                height: 46,
                                alignment: Alignment.center,
                                child: _PinMarker(
                                  color: DZoneTheme.crimson,
                                  icon: Icons.storefront_rounded,
                                  tooltip: info.storeName,
                                ),
                              ),
                            if (_isValid(info.dropLat, info.dropLng))
                              Marker(
                                point: LatLng(info.dropLat, info.dropLng),
                                width: 46,
                                height: 46,
                                alignment: Alignment.center,
                                child: _PinMarker(
                                  color: DZoneTheme.ink,
                                  icon: Icons.home_rounded,
                                  tooltip: 'Drop',
                                ),
                              ),
                            if (_isValid(info.riderLat, info.riderLng))
                              Marker(
                                point: LatLng(info.riderLat, info.riderLng),
                                width: 64,
                                height: 64,
                                alignment: Alignment.center,
                                child: AnimatedBuilder(
                                  animation: _pulseCtrl,
                                  builder: (_, __) {
                                    final scale = 0.85 + (_pulseCtrl.value * 0.35);
                                    return Stack(
                                      alignment: Alignment.center,
                                      children: [
                                        Transform.scale(
                                          scale: scale,
                                          child: Container(
                                            width: 48,
                                            height: 48,
                                            decoration: BoxDecoration(
                                              shape: BoxShape.circle,
                                              color: (info.gpsLiveActive
                                                      ? DZoneTheme.emerald
                                                      : DZoneTheme.orange)
                                                  .withValues(alpha: 0.25),
                                            ),
                                          ),
                                        ),
                                        Container(
                                          width: 36,
                                          height: 36,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            color: info.gpsLiveActive
                                                ? DZoneTheme.emerald
                                                : DZoneTheme.orange,
                                            border: Border.all(color: Colors.white, width: 2.5),
                                            boxShadow: const [
                                              BoxShadow(
                                                color: Color(0x44000000),
                                                blurRadius: 8,
                                                offset: Offset(0, 3),
                                              ),
                                            ],
                                          ),
                                          child: const Icon(
                                            Icons.delivery_dining_rounded,
                                            color: Colors.white,
                                            size: 20,
                                          ),
                                        ),
                                      ],
                                    );
                                  },
                                ),
                              ),
                          ],
                        ),
                    ],
                  )
                : Center(
                    child: _loading
                        ? const Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              CircularProgressIndicator(color: DZoneTheme.crimson),
                              SizedBox(height: 12),
                              Text('Loading live tracking map...', style: TextStyle(color: DZoneTheme.muted)),
                            ],
                          )
                        : Padding(
                            padding: const EdgeInsets.all(24),
                            child: Text(
                              _error ?? 'Map coordinates will appear once seller confirms pickup address.',
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: DZoneTheme.muted),
                            ),
                          ),
                  ),
          ),

          // Top floating bar
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.96),
                    borderRadius: BorderRadius.circular(16),
                    boxShadow: const [
                      BoxShadow(color: Color(0x1F000000), blurRadius: 12, offset: Offset(0, 4)),
                    ],
                  ),
                  child: Row(
                    children: [
                      IconButton(
                        icon: const Icon(Icons.arrow_back_rounded),
                        onPressed: () => Navigator.pop(context),
                      ),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              widget.orderRef,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                            ),
                            if (info != null)
                              Row(
                                children: [
                                  Container(
                                    width: 7,
                                    height: 7,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: info.gpsLiveActive ? DZoneTheme.emerald : DZoneTheme.orange,
                                    ),
                                  ),
                                  const SizedBox(width: 5),
                                  Text(
                                    info.gpsLiveActive ? 'LIVE GPS · 4s sync' : 'ROUTE ESTIMATE · live sync',
                                    style: TextStyle(
                                      fontSize: 10,
                                      fontWeight: FontWeight.w800,
                                      color: info.gpsLiveActive ? DZoneTheme.emerald : DZoneTheme.orange,
                                    ),
                                  ),
                                ],
                              ),
                          ],
                        ),
                      ),
                      if (hasAnyCoord)
                        IconButton(
                          tooltip: 'Fit route',
                          icon: const Icon(Icons.center_focus_strong_rounded, size: 20),
                          onPressed: _fitRoute,
                        ),
                      IconButton(
                        tooltip: 'Refresh now',
                        icon: const Icon(Icons.refresh_rounded, size: 20),
                        onPressed: () => _fetchTracking(),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),

          // Bottom Swiggy/Instamart-style status sheet
          Align(
            alignment: Alignment.bottomCenter,
            child: Container(
              constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.52),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
                boxShadow: [
                  BoxShadow(color: Color(0x28000000), blurRadius: 18, offset: Offset(0, -4)),
                ],
              ),
              child: SafeArea(
                top: false,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Center(
                        child: Container(
                          width: 40,
                          height: 4,
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFE5E7EB),
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                      ),
                      if (_error != null && info == null)
                        Text(_error!, style: const TextStyle(color: DZoneTheme.crimson, fontWeight: FontWeight.w600))
                      else if (info != null) ...[
                        // Hero status headline + ETA pill
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 4,
                                    crossAxisAlignment: WrapCrossAlignment.center,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                        decoration: BoxDecoration(
                                          color: isQuick ? const Color(0xFFECFDF5) : const Color(0xFFEFF6FF),
                                          borderRadius: BorderRadius.circular(20),
                                        ),
                                        child: Text(
                                          isQuick ? 'QUICK DELIVERY' : info.deliveryMode.replaceAll('_', ' ').toUpperCase(),
                                          style: TextStyle(
                                            fontSize: 9.5,
                                            fontWeight: FontWeight.w800,
                                            color: isQuick ? DZoneTheme.emerald : DZoneTheme.sapphire,
                                          ),
                                        ),
                                      ),
                                      if (info.remainingDistanceKm > 0)
                                        Text(
                                          '${info.remainingDistanceKm.toStringAsFixed(1)} km left',
                                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.muted),
                                        ),
                                    ],
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    _headlineFor(info),
                                    style: const TextStyle(fontSize: 17.5, fontWeight: FontWeight.w900, color: DZoneTheme.ink),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    _locationLabelFor(info),
                                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Color(0xFF374151)),
                                  ),
                                ],
                              ),
                            ),
                            if (info.stage != 'delivered')
                              Container(
                                margin: const EdgeInsets.only(left: 10),
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                decoration: BoxDecoration(
                                  color: DZoneTheme.ink,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(
                                      info.etaMinutes > 0 ? '${info.etaMinutes}' : '--',
                                      style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900, height: 1.0),
                                    ),
                                    const Text(
                                      'mins',
                                      style: TextStyle(color: Color(0xFFD1D5DB), fontSize: 10, fontWeight: FontWeight.w700),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                        if (info.deliverySla.isNotEmpty) ...[
                          const SizedBox(height: 6),
                          Text(
                            'SLA: ${info.deliverySla}',
                            style: const TextStyle(fontSize: 11, color: DZoneTheme.muted, fontWeight: FontWeight.w600),
                          ),
                        ],
                        const SizedBox(height: 10),

                        // Prominent "Currently Pending With" card (not just the map!)
                        Builder(builder: (_) {
                          final role = info.pendingWithRole.isNotEmpty
                              ? info.pendingWithRole
                              : (info.stage == 'delivered'
                                  ? 'Completed'
                                  : (info.stage == 'placed' || info.stage == 'confirmed'
                                      ? 'Seller'
                                      : (info.stage.contains('hub')
                                          ? 'Logistics Hub'
                                          : 'Delivery Agent')));
                          final who = info.pendingWithName.isNotEmpty
                              ? info.pendingWithName
                              : (role == 'Seller'
                                  ? '${info.storeName}${info.pickupCity.isNotEmpty ? " (${info.pickupCity})" : ""}'
                                  : (info.deliveryBoyName.isNotEmpty
                                      ? info.deliveryBoyName
                                      : (role == 'Logistics Hub'
                                          ? (info.hubName.isNotEmpty ? info.hubName : 'Courier Hub')
                                          : 'Unassigned · Nearby Rider Pool')));
                          final action = info.pendingWithAction.isNotEmpty
                              ? info.pendingWithAction
                              : _locationLabelFor(info);
                          return Container(
                            padding: const EdgeInsets.all(11),
                            decoration: BoxDecoration(
                              color: role == 'Completed'
                                  ? const Color(0xFFECFDF5)
                                  : const Color(0xFFFFFBEB),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: role == 'Completed'
                                    ? DZoneTheme.emerald.withValues(alpha: 0.4)
                                    : const Color(0xFFF59E0B).withValues(alpha: 0.5),
                              ),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  role == 'Completed'
                                      ? Icons.verified_rounded
                                      : Icons.hourglass_top_rounded,
                                  size: 18,
                                  color: role == 'Completed'
                                      ? DZoneTheme.emerald
                                      : const Color(0xFFB45309),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        role == 'Completed'
                                            ? 'DELIVERY COMPLETED'
                                            : 'CURRENTLY PENDING WITH · ${role.toUpperCase()}',
                                        style: TextStyle(
                                          fontSize: 9.5,
                                          fontWeight: FontWeight.w900,
                                          letterSpacing: 0.4,
                                          color: role == 'Completed'
                                              ? DZoneTheme.emerald
                                              : const Color(0xFF92400E),
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        who,
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w800,
                                          color: DZoneTheme.ink,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        action,
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          color: Color(0xFF374151),
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                      if (info.pendingWithContact.isNotEmpty) ...[
                                        const SizedBox(height: 2),
                                        Text(
                                          info.pendingWithContact,
                                          style: const TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: DZoneTheme.sapphire,
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          );
                        }),
                        const SizedBox(height: 12),

                        // Visual stepper
                        _TrackingStepper(steps: _buildSteps(info)),
                        const SizedBox(height: 12),

                        // Rider / Store / Hub card
                        Container(
                          padding: const EdgeInsets.all(11),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF9FAFB),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFFE5E7EB)),
                          ),
                          child: Column(
                            children: [
                              _MetaLine(
                                icon: Icons.storefront_outlined,
                                label: 'Seller',
                                value: info.pickupCity.isNotEmpty
                                    ? '${info.storeName} · ${info.pickupCity}'
                                    : (info.storeName.isNotEmpty ? info.storeName : 'D-Zone Seller'),
                              ),
                              if (info.deliveryBoyName.isNotEmpty)
                                _MetaLine(
                                  icon: Icons.delivery_dining_outlined,
                                  label: 'Partner',
                                  value: info.deliveryBoyName +
                                      (info.riderSpeedKmh > 1 ? ' (${info.riderSpeedKmh.round()} km/h)' : ''),
                                ),
                              if (info.hubName.isNotEmpty || info.courierPartner.isNotEmpty)
                                _MetaLine(
                                  icon: Icons.hub_outlined,
                                  label: 'Hub / Courier',
                                  value: [
                                    if (info.courierPartner.isNotEmpty) info.courierPartner,
                                    if (info.hubName.isNotEmpty) info.hubName,
                                    if (info.courierTrackingId.isNotEmpty) info.courierTrackingId,
                                  ].join(' · '),
                                ),
                              if (info.trackingCode.isNotEmpty)
                                _MetaLine(
                                  icon: Icons.qr_code_2_rounded,
                                  label: 'Tracking ID',
                                  value: info.trackingCode,
                                ),
                              if (widget.initialTitle.isNotEmpty || info.productTitle.isNotEmpty)
                                _MetaLine(
                                  icon: Icons.inventory_2_outlined,
                                  label: 'Item',
                                  value: info.productTitle.isNotEmpty ? info.productTitle : widget.initialTitle,
                                ),
                              if (info.deliveryNote.isNotEmpty)
                                _MetaLine(
                                  icon: Icons.info_outline_rounded,
                                  label: 'Note',
                                  value: info.deliveryNote,
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 10),
                        // Map pin legend + Update drop pin GPS button
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: _updatingPin ? null : _updateDropPin,
                                icon: _updatingPin
                                    ? const SizedBox(
                                        width: 14,
                                        height: 14,
                                        child: CircularProgressIndicator(strokeWidth: 2),
                                      )
                                    : const Icon(Icons.my_location_rounded, size: 16),
                                label: Text(
                                  _updatingPin ? 'Locking GPS...' : 'Update My Drop Pin via GPS',
                                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            _LegendDot(color: DZoneTheme.crimson, label: 'Seller'),
                            SizedBox(width: 12),
                            _LegendDot(color: DZoneTheme.emerald, label: 'Rider (Live)'),
                            SizedBox(width: 12),
                            _LegendDot(color: DZoneTheme.ink, label: 'Your Drop'),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PinMarker extends StatelessWidget {
  final Color color;
  final IconData icon;
  final String tooltip;

  const _PinMarker({
    required this.color,
    required this.icon,
    required this.tooltip,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 2.5),
          boxShadow: const [
            BoxShadow(color: Color(0x38000000), blurRadius: 8, offset: Offset(0, 3)),
          ],
        ),
        child: Icon(icon, color: Colors.white, size: 19),
      ),
    );
  }
}

class _TrackingStepper extends StatelessWidget {
  final List<({String label, bool done, bool active})> steps;
  const _TrackingStepper({required this.steps});

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: List.generate(steps.length, (i) {
        final st = steps[i];
        final color = st.done || st.active ? DZoneTheme.emerald : const Color(0xFFD1D5DB);
        return Expanded(
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 3,
                      color: i == 0 ? Colors.transparent : (st.done || st.active ? DZoneTheme.emerald : const Color(0xFFE5E7EB)),
                    ),
                  ),
                  Container(
                    width: st.active ? 16 : 12,
                    height: st.active ? 16 : 12,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: color,
                      border: st.active ? Border.all(color: const Color(0xFFD1FAE5), width: 3) : null,
                    ),
                    child: st.done
                        ? const Icon(Icons.check, size: 8, color: Colors.white)
                        : null,
                  ),
                  Expanded(
                    child: Container(
                      height: 3,
                      color: i == steps.length - 1 ? Colors.transparent : (st.done ? DZoneTheme.emerald : const Color(0xFFE5E7EB)),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 5),
              Text(
                st.label,
                textAlign: TextAlign.center,
                maxLines: 2,
                style: TextStyle(
                  fontSize: 9.2,
                  height: 1.1,
                  fontWeight: st.active ? FontWeight.w900 : FontWeight.w600,
                  color: st.active || st.done ? DZoneTheme.ink : DZoneTheme.muted,
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}

class _MetaLine extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _MetaLine({required this.icon, required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 15, color: DZoneTheme.muted),
          const SizedBox(width: 6),
          SizedBox(
            width: 82,
            child: Text(label, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted, fontWeight: FontWeight.w600)),
          ),
          Expanded(
            child: Text(value, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.ink)),
          ),
        ],
      ),
    );
  }
}

class _LegendDot extends StatelessWidget {
  final Color color;
  final String label;
  const _LegendDot({required this.color, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 8, height: 8, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
        const SizedBox(width: 4),
        Text(label, style: const TextStyle(fontSize: 10.5, color: DZoneTheme.muted, fontWeight: FontWeight.w600)),
      ],
    );
  }
}
