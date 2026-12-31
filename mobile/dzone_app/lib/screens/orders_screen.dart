import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/atelier_widgets.dart';
import 'live_tracking_screen.dart';
import 'order_detail_screen.dart';

class OrdersScreen extends StatefulWidget {
  final AppStore store;
  final VoidCallback onOpenAccount;

  const OrdersScreen({
    super.key,
    required this.store,
    required this.onOpenAccount,
  });

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  int _mode = 0; // 0 = Products, 1 = Services, 2 = Returns
  final Map<String, OrderTrackingInfo> _trackCache = {};
  final Set<String> _fetchingTrack = {};

  void _ensureLiveStatus(OrderRecord o) {
    final s = o.status.toLowerCase();
    if (s == 'delivered' || s == 'cancelled') return;
    final ref = o.orderNumber.isNotEmpty ? o.orderNumber : o.orderId;
    if (_trackCache.containsKey(ref) || _fetchingTrack.contains(ref)) return;
    _fetchingTrack.add(ref);
    widget.store.api.trackOrder(ref).then((info) {
      if (!mounted) return;
      setState(() => _trackCache[ref] = info);
    }).catchError((_) {}).whenComplete(() {
      _fetchingTrack.remove(ref);
    });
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
      backgroundColor: DZoneTheme.paper,
      appBar: buildAtelierAppBar(
        context,
        title: 'Orders & Bookings',
        subtitle: 'LIVE TRACKING · RETURNS · SERVICES',
      ),
      body: !s.isSignedIn
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.receipt_long_outlined, size: 52, color: DZoneTheme.crimson),
                    const SizedBox(height: 12),
                    const Text('Sign in to track orders', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 6),
                    const Text(
                      'Product orders, live GPS tracking, returns, reviews, and service bookings sync across web, Android, and iPhone.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: DZoneTheme.muted),
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                      onPressed: widget.onOpenAccount,
                      child: const Text('Sign In'),
                    ),
                  ],
                ),
              ),
            )
          : Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
                  child: SegmentedButton<int>(
                    segments: [
                      ButtonSegment(value: 0, label: Text('Items (${s.orders.length})', style: const TextStyle(fontSize: 12))),
                      ButtonSegment(value: 1, label: Text('Services (${s.serviceBookings.length})', style: const TextStyle(fontSize: 12))),
                      ButtonSegment(value: 2, label: Text('Returns (${s.buyerReturns.length})', style: const TextStyle(fontSize: 12))),
                    ],
                    selected: {_mode},
                    onSelectionChanged: (v) => setState(() => _mode = v.first),
                  ),
                ),
                Expanded(
                  child: RefreshIndicator(
                    color: DZoneTheme.crimson,
                    onRefresh: () async {
                      _trackCache.clear();
                      await s.refreshAll();
                    },
                    child: _mode == 0
                        ? _buildProductOrdersList(s)
                        : _mode == 1
                            ? _buildServiceList(s)
                            : _buildReturnsList(s),
                  ),
                ),
              ],
            ),
    );
  }

  Widget _buildProductOrdersList(AppStore s) {
    if (s.orders.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 120),
          Center(child: Text('No product orders yet.', style: TextStyle(color: DZoneTheme.muted))),
        ],
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: s.orders.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, idx) {
        final o = s.orders[idx];
        final ref = o.orderNumber.isNotEmpty ? o.orderNumber : o.orderId;
        _ensureLiveStatus(o);
        final live = _trackCache[ref];
        final stageInfo = describeOrderStage(
          live != null && live.stage.isNotEmpty ? live.stage : o.status,
          storeName: o.storeName,
          pickupCity: live?.pickupCity ?? '',
          shippingCity: o.shippingCity,
          deliveryBoyName: live?.deliveryBoyName ?? '',
          hubName: live?.hubName ?? '',
          courierPartner: live?.courierPartner ?? '',
        );
        final isQuickOrder = o.sameDayDelivery || o.deliverySpeedMode == 'quick';
        final canCancel = o.status == 'placed' || o.status == 'confirmed';
        final canReturn = o.status == 'delivered';
        final canReview = o.status == 'delivered' || o.status == 'cancelled';
        final bannerColors = _toneColors(stageInfo.tone);
        void openDetails() {
          Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => OrderDetailScreen(
                store: s,
                order: o,
                initialTracking: live,
                onCancel: canCancel ? () => _openCancelDialog(o) : null,
                onReturn: canReturn ? () => _openReturnSheet(o) : null,
                onReview: canReview ? () => _openReviewDialog(o) : null,
              ),
            ),
          );
        }
        return Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: openDetails,
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: isQuickOrder ? DZoneTheme.emerald.withValues(alpha: 0.45) : const Color(0xFFE4C5A3)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Text(o.orderNumber, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: isQuickOrder ? const Color(0xFFECFDF5) : const Color(0xFFF3F4F6),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              isQuickOrder ? 'QUICK' : 'NORMAL',
                              style: TextStyle(
                                fontSize: 8.5,
                                fontWeight: FontWeight.w900,
                                color: isQuickOrder ? DZoneTheme.emerald : DZoneTheme.muted,
                              ),
                            ),
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: bannerColors.bg,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: bannerColors.border),
                        ),
                        child: Text(
                          stageInfo.badge,
                          style: TextStyle(fontSize: 9.2, fontWeight: FontWeight.w900, color: bannerColors.fg),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(o.productTitle, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 3),
                  Text('${o.size} × ${o.quantity} · ${o.storeName} · ${o.paymentMethod}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                  const SizedBox(height: 8),
                  // Explicit Order Status & Pending-With bar
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    decoration: BoxDecoration(
                      color: bannerColors.bg,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: bannerColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          live?.statusHeadline.isNotEmpty == true ? live!.statusHeadline : stageInfo.headline,
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: bannerColors.fg),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          live?.currentLocationLabel.isNotEmpty == true
                              ? live!.currentLocationLabel
                              : stageInfo.detail,
                          style: const TextStyle(fontSize: 11, color: Color(0xFF374151), fontWeight: FontWeight.w500),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Pending with: ${live?.pendingWithName.isNotEmpty == true ? "${live!.pendingWithRole} · ${live.pendingWithName}" : stageInfo.pendingWith}',
                          style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: bannerColors.fg),
                        ),
                        if (stageInfo.stepIndex >= 0) ...[
                          const SizedBox(height: 6),
                          _MiniOrderStepper(activeStep: stageInfo.stepIndex, accent: bannerColors.fg),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(formatINR(o.totalAmount), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                      const Text('Tap for full details ›', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: [
                      if (isQuickOrder)
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: DZoneTheme.emerald,
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                            minimumSize: const Size(0, 34),
                          ),
                          onPressed: () => _openLiveTrackSheet(o),
                          icon: const Icon(Icons.map_rounded, size: 15),
                          label: const Text('Live Map Track', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                        )
                      else
                        OutlinedButton.icon(
                          onPressed: () => _openLiveTrackSheet(o),
                          icon: const Icon(Icons.map_outlined, size: 15),
                          label: const Text('Track Live', style: TextStyle(fontSize: 11.5)),
                        ),
                      OutlinedButton.icon(
                        onPressed: openDetails,
                        icon: const Icon(Icons.receipt_long_outlined, size: 15),
                        label: const Text('Details', style: TextStyle(fontSize: 11.5)),
                      ),
                      if (canReturn)
                        OutlinedButton.icon(
                          onPressed: () => _openReturnSheet(o),
                          icon: const Icon(Icons.assignment_return_outlined, size: 15),
                          label: const Text('Return', style: TextStyle(fontSize: 11.5)),
                        ),
                      if (canReview)
                        OutlinedButton.icon(
                          onPressed: () => _openReviewDialog(o),
                          icon: const Icon(Icons.star_outline_rounded, size: 15),
                          label: const Text('Review', style: TextStyle(fontSize: 11.5)),
                        ),
                      if (canCancel)
                        TextButton(
                          onPressed: () => _openCancelDialog(o),
                          child: const Text('Cancel', style: TextStyle(color: DZoneTheme.crimson, fontSize: 12)),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildServiceList(AppStore s) {
    if (s.serviceBookings.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 120),
          Center(child: Text('No service bookings yet.', style: TextStyle(color: DZoneTheme.muted))),
        ],
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: s.serviceBookings.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, idx) {
        final b = s.serviceBookings[idx];
        final canCancel = b.status == 'searching' || b.status == 'pending' || b.status == 'accepted';
        final hasEstimate = b.quotedEstimateAmount > 0 && !b.estimateApproved;
        return Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xFFDBEAFE)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(b.bookingNumber, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire)),
                  _StatusPill(status: b.status),
                ],
              ),
              const SizedBox(height: 5),
              Text(b.serviceTitle, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
              const SizedBox(height: 2),
              Text('${b.category} · ${b.scheduledDate} · ${b.scheduledSlot}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
              if (b.completionOtp.isNotEmpty && b.status != 'completed' && b.status != 'cancelled')
                Text('Completion OTP: ${b.completionOtp}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: DZoneTheme.emerald)),
              const SizedBox(height: 6),
              Text(formatINR(b.price), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
              if (hasEstimate) ...[
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(color: const Color(0xFFFFFBEB), borderRadius: BorderRadius.circular(10)),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text('Quote: ${formatINR(b.quotedEstimateAmount)} · ${b.quotedBreakdownNote}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                      ),
                      FilledButton(
                        onPressed: () async {
                          try {
                            await s.approveServiceEstimate(b.bookingId);
                            _toast('Estimate approved!');
                          } catch (e) {
                            _toast(e.toString());
                          }
                        },
                        child: const Text('Approve', style: TextStyle(fontSize: 11.5)),
                      ),
                    ],
                  ),
                ),
              ],
              if (canCancel)
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () async {
                      try {
                        await s.cancelServiceBooking(b.bookingId);
                        _toast('Booking cancelled');
                      } catch (e) {
                        _toast(e.toString());
                      }
                    },
                    child: const Text('Cancel Booking', style: TextStyle(color: DZoneTheme.crimson, fontSize: 12)),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildReturnsList(AppStore s) {
    if (s.buyerReturns.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 120),
          Center(child: Text('No return or replacement requests.', style: TextStyle(color: DZoneTheme.muted))),
        ],
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: s.buyerReturns.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, idx) {
        final r = s.buyerReturns[idx];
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
                  Text('${r.type.toUpperCase()} · ${r.orderNumber}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: DZoneTheme.orange)),
                  _StatusPill(status: r.status),
                ],
              ),
              const SizedBox(height: 4),
              Text(r.productTitle, style: const TextStyle(fontWeight: FontWeight.w800)),
              Text('${r.reasonCategory} · Refund: ${formatINR(r.refundAmount)}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
              if (r.resolutionNote.isNotEmpty)
                Text('Update: ${r.resolutionNote}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.emerald, fontWeight: FontWeight.w600)),
            ],
          ),
        );
      },
    );
  }

  void _openLiveTrackSheet(OrderRecord o) {
    final ref = o.orderNumber.isNotEmpty ? o.orderNumber : o.orderId;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => LiveTrackingScreen(
          store: widget.store,
          orderRef: ref,
          initialTitle: o.productTitle,
          isQuickOrder: o.sameDayDelivery || o.deliverySpeedMode == 'quick',
        ),
      ),
    );
  }

  void _openCancelDialog(OrderRecord o) {
    String reason = kCancellationReasons.first;
    final detailCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel Order'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            DropdownButtonFormField<String>(
              initialValue: reason,
              items: kCancellationReasons.map((r) => DropdownMenuItem(value: r, child: Text(r))).toList(),
              onChanged: (v) => reason = v ?? reason,
            ),
            const SizedBox(height: 8),
            TextField(controller: detailCtrl, decoration: const InputDecoration(labelText: 'Notes (optional)')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Keep Order')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
            onPressed: () async {
              Navigator.pop(ctx);
              try {
                await widget.store.cancelOrder(o, reason: reason, detail: detailCtrl.text);
                _toast('Order cancelled');
              } catch (e) {
                _toast(e.toString());
              }
            },
            child: const Text('Confirm Cancel'),
          ),
        ],
      ),
    );
  }

  void _openReturnSheet(OrderRecord o) {
    String type = 'refund';
    String reason = kReturnReasons.first;
    final detailCtrl = TextEditingController();
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Return / Replace · ${o.orderNumber}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              const SizedBox(height: 10),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'refund', label: Text('Refund')),
                  ButtonSegment(value: 'replacement', label: Text('Replace')),
                ],
                selected: {type},
                onSelectionChanged: (v) => setSheet(() => type = v.first),
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                initialValue: reason,
                items: kReturnReasons.map((r) => DropdownMenuItem(value: r, child: Text(r))).toList(),
                onChanged: (v) => setSheet(() => reason = v ?? reason),
              ),
              const SizedBox(height: 8),
              TextField(controller: detailCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Explain issue')),
              const SizedBox(height: 12),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                onPressed: () async {
                  try {
                    await widget.store.api.createReturnRequest({
                      'type': type,
                      'orderSource': 'marketplace',
                      'orderId': o.orderId,
                      'orderNumber': o.orderNumber,
                      'productId': o.productId,
                      'productTitle': o.productTitle,
                      'productImage': o.productImage,
                      'size': o.size,
                      'quantity': o.quantity,
                      'refundAmount': o.totalAmount,
                      'sellerId': o.sellerId,
                      'storeName': o.storeName,
                      'buyerName': o.buyerName,
                      'buyerPhone': o.buyerPhone,
                      'shippingAddress': o.shippingAddress,
                      'shippingCity': o.shippingCity,
                      'shippingPostalCode': o.shippingPostalCode,
                      'reasonCategory': reason,
                      'reasonDetail': detailCtrl.text.trim(),
                    });
                    if (ctx.mounted) Navigator.pop(ctx);
                    _toast('Return request submitted!');
                    await widget.store.refreshAll();
                  } catch (e) {
                    _toast(e.toString());
                  }
                },
                child: const Text('Submit Request'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _openReviewDialog(OrderRecord o) {
    int stars = 5;
    final titleCtrl = TextEditingController();
    final commentCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: const Text('Write a Review'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  5,
                  (i) => IconButton(
                    onPressed: () => setDlg(() => stars = i + 1),
                    icon: Icon(i < stars ? Icons.star_rounded : Icons.star_border_rounded, color: DZoneTheme.orange),
                  ),
                ),
              ),
              TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Headline')),
              const SizedBox(height: 8),
              TextField(controller: commentCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Share your experience')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                try {
                  await widget.store.api.submitReview({
                    'orderId': o.orderId,
                    'orderNumber': o.orderNumber,
                    'productId': o.productId,
                    'productTitle': o.productTitle,
                    'sellerId': o.sellerId,
                    'storeName': o.storeName,
                    'rating': stars,
                    'title': titleCtrl.text.trim().isEmpty ? '$stars-star rating' : titleCtrl.text.trim(),
                    'comment': commentCtrl.text.trim(),
                    'orderOutcome': o.status == 'cancelled' ? 'cancelled' : 'delivered',
                  });
                  if (ctx.mounted) Navigator.pop(ctx);
                  await widget.store.refreshSellerScores();
                  _toast('Review submitted! Thank you.');
                } catch (e) {
                  _toast(e.toString());
                }
              },
              child: const Text('Submit'),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  final String status;
  const _StatusPill({required this.status});

  @override
  Widget build(BuildContext context) {
    final s = status.toLowerCase();
    final Color bg;
    final Color fg;
    if (s == 'delivered' || s == 'completed' || s == 'approved' || s == 'resolved') {
      bg = const Color(0xFFECFDF5);
      fg = DZoneTheme.emerald;
    } else if (s == 'cancelled' || s == 'rejected') {
      bg = const Color(0xFFFFF1F2);
      fg = DZoneTheme.crimson;
    } else {
      bg = const Color(0xFFEFF6FF);
      fg = DZoneTheme.sapphire;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Text(status.replaceAll('_', ' ').toUpperCase(), style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: fg)),
    );
  }
}

({Color bg, Color fg, Color border}) _toneColors(String tone) {
  switch (tone) {
    case 'emerald':
      return (bg: const Color(0xFFECFDF5), fg: DZoneTheme.emerald, border: const Color(0xFFA7F3D0));
    case 'crimson':
      return (bg: const Color(0xFFFFF1F2), fg: DZoneTheme.crimson, border: const Color(0xFFFECDD3));
    case 'blue':
      return (bg: const Color(0xFFEFF6FF), fg: DZoneTheme.sapphire, border: const Color(0xFFBFDBFE));
    default:
      return (bg: const Color(0xFFFFFBEB), fg: const Color(0xFFB45309), border: const Color(0xFFFDE68A));
  }
}

class _MiniOrderStepper extends StatelessWidget {
  final int activeStep;
  final Color accent;
  const _MiniOrderStepper({required this.activeStep, required this.accent});

  static const _labels = ['Seller', 'Packing', 'Pickup', 'On Way', 'Delivered'];

  @override
  Widget build(BuildContext context) {
    return Row(
      children: List.generate(_labels.length, (i) {
        final reached = i <= activeStep;
        return Expanded(
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 2,
                      color: i == 0 ? Colors.transparent : (reached ? accent : const Color(0xFFD1D5DB)),
                    ),
                  ),
                  Container(
                    width: i == activeStep ? 10 : 7,
                    height: i == activeStep ? 10 : 7,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: reached ? accent : const Color(0xFFD1D5DB),
                    ),
                  ),
                  Expanded(
                    child: Container(
                      height: 2,
                      color: i == _labels.length - 1 ? Colors.transparent : (i < activeStep ? accent : const Color(0xFFD1D5DB)),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                _labels[i],
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 8.5,
                  fontWeight: i == activeStep ? FontWeight.w900 : FontWeight.w600,
                  color: reached ? DZoneTheme.ink : DZoneTheme.muted,
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}
