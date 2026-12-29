import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import 'live_tracking_screen.dart';

class OrderDetailScreen extends StatefulWidget {
  final AppStore store;
  final OrderRecord order;
  final OrderTrackingInfo? initialTracking;
  final VoidCallback? onCancel;
  final VoidCallback? onReturn;
  final VoidCallback? onReview;

  const OrderDetailScreen({
    super.key,
    required this.store,
    required this.order,
    this.initialTracking,
    this.onCancel,
    this.onReturn,
    this.onReview,
  });

  @override
  State<OrderDetailScreen> createState() => _OrderDetailScreenState();
}

class _OrderDetailScreenState extends State<OrderDetailScreen> {
  OrderTrackingInfo? _tracking;

  @override
  void initState() {
    super.initState();
    _tracking = widget.initialTracking;
    _fetchLiveTracking();
  }

  Future<void> _fetchLiveTracking() async {
    final o = widget.order;
    if (o.status == 'cancelled') return;
    final ref = o.orderNumber.isNotEmpty ? o.orderNumber : o.orderId;
    try {
      final fresh = await widget.store.api.trackOrder(ref);
      if (mounted) setState(() => _tracking = fresh);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final order = widget.order;
    final live = _tracking;
    final stageInfo = describeOrderStage(
      live != null && live.stage.isNotEmpty ? live.stage : order.status,
      storeName: order.storeName,
      pickupCity: live?.pickupCity ?? '',
      shippingCity: order.shippingCity,
      deliveryBoyName: live?.deliveryBoyName ?? '',
      hubName: live?.hubName ?? '',
      courierPartner: live?.courierPartner ?? '',
    );
    final colors = _tonePalette(stageInfo.tone);
    final isQuick = order.sameDayDelivery || order.deliverySpeedMode == 'quick';
    final ref = order.orderNumber.isNotEmpty ? order.orderNumber : order.orderId;
    final unitPrice = order.unitPrice > 0
        ? order.unitPrice
        : (order.quantity > 0 ? order.totalAmount / order.quantity : order.totalAmount);
    final itemsGross = unitPrice * order.quantity;
    final canCancel = order.status == 'placed' || order.status == 'confirmed';
    final canReturn = order.status == 'delivered';
    final canReview = order.status == 'delivered' || order.status == 'cancelled';

    return Scaffold(
      backgroundColor: const Color(0xFFF9F7F4),
      appBar: AppBar(
        title: Text(ref, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        backgroundColor: DZoneTheme.topBarDark,
      ),
      body: RefreshIndicator(
        color: DZoneTheme.crimson,
        onRefresh: _fetchLiveTracking,
        child: ListView(
          padding: const EdgeInsets.all(14),
          children: [
            // Prominent Order Status & Pending With Card + 5-step progress
            Container(
              padding: const EdgeInsets.all(14),
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                color: colors.bg,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: colors.border, width: 1.2),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        stageInfo.tone == 'emerald'
                            ? Icons.check_circle_outline_rounded
                            : stageInfo.tone == 'crimson'
                                ? Icons.cancel_outlined
                                : Icons.hourglass_top_rounded,
                        size: 18,
                        color: colors.fg,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          'CURRENT STATUS · ${stageInfo.badge}',
                          style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, color: colors.fg, letterSpacing: 0.4),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 5),
                  Text(
                    live?.statusHeadline.isNotEmpty == true ? live!.statusHeadline : stageInfo.headline,
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: DZoneTheme.ink),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    live?.currentLocationLabel.isNotEmpty == true ? live!.currentLocationLabel : stageInfo.detail,
                    style: const TextStyle(fontSize: 12.5, color: Color(0xFF374151), fontWeight: FontWeight.w500),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    'Pending with: ${live?.pendingWithName.isNotEmpty == true ? "${live!.pendingWithRole} · ${live.pendingWithName}" : stageInfo.pendingWith}',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: colors.fg),
                  ),
                  if (stageInfo.stepIndex >= 0) ...[
                    const SizedBox(height: 10),
                    _DetailStepper(activeStep: stageInfo.stepIndex, accent: colors.fg),
                  ],
                ],
              ),
            ),

            // Product + Actions Card
            _SectionCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: isQuick ? const Color(0xFFECFDF5) : const Color(0xFFEFF6FF),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          isQuick ? 'QUICK DELIVERY' : order.deliverySpeedMode.toUpperCase(),
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w900,
                            color: isQuick ? DZoneTheme.emerald : DZoneTheme.sapphire,
                          ),
                        ),
                      ),
                      Text(
                        stageInfo.badge,
                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, color: colors.fg),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      DZoneImage(
                        imageUrl: order.productImage,
                        baseUrl: widget.store.api.baseUrl,
                        width: 76,
                        height: 76,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(order.productTitle, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                            const SizedBox(height: 3),
                            Text('Variant: ${order.size} · Qty: ${order.quantity}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                            Text('Seller: ${order.storeName}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                            const SizedBox(height: 4),
                            Text(formatINR(order.totalAmount), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
                          ],
                        ),
                      ),
                    ],
                  ),
                  if (order.status != 'cancelled') ...[
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(
                        backgroundColor: isQuick ? DZoneTheme.emerald : DZoneTheme.crimson,
                        minimumSize: const Size.fromHeight(44),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                      onPressed: () {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => LiveTrackingScreen(
                              store: widget.store,
                              orderRef: ref,
                              initialTitle: order.productTitle,
                              isQuickOrder: isQuick,
                            ),
                          ),
                        );
                      },
                      icon: const Icon(Icons.map_rounded, size: 18),
                      label: const Text('Live Map Track & Pending With', style: TextStyle(fontWeight: FontWeight.w700)),
                    ),
                  ],
                ],
              ),
            ),

            const SizedBox(height: 10),

            // Full Delivery Address Card
            _SectionCard(
              title: 'Delivery Address',
              icon: Icons.location_on_outlined,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (order.buyerName.isNotEmpty)
                    Text(order.buyerName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
                  if (order.buyerPhone.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text('Phone: ${order.buyerPhone}', style: const TextStyle(fontSize: 12.5, color: Color(0xFF374151), fontWeight: FontWeight.w600)),
                    ),
                  const SizedBox(height: 4),
                  Text(
                    [order.shippingAddress, order.shippingCity, order.shippingPostalCode]
                        .where((e) => e.trim().isNotEmpty)
                        .join(', '),
                    style: const TextStyle(fontSize: 13, color: Color(0xFF374151), height: 1.35),
                  ),
                  if (order.deliverySla.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    _DetailRow('Delivery SLA', order.deliverySla, valueColor: DZoneTheme.emerald),
                  ],
                  if (order.deliverySlot.isNotEmpty) _DetailRow('Slot / Speed', order.deliverySlot),
                  if (order.trackingCode.isNotEmpty) _DetailRow('Tracking ID', order.trackingCode),
                ],
              ),
            ),

            const SizedBox(height: 10),

            // Full Payment & Billing Details Card
            _SectionCard(
              title: 'Payment & Billing Details',
              icon: Icons.receipt_long_outlined,
              child: Column(
                children: [
                  _DetailRow('Order Number', ref),
                  _DetailRow('Payment Method', order.paymentMethod),
                  if (order.createdAt.isNotEmpty) _DetailRow('Placed On', _formatDate(order.createdAt)),
                  _DetailRow('Item Price (${order.quantity} × ${formatINR(unitPrice)})', formatINR(itemsGross)),
                  if (order.couponDiscount > 0)
                    _DetailRow(
                      'Coupon${order.couponCode.isNotEmpty ? " (${order.couponCode})" : ""}',
                      '-${formatINR(order.couponDiscount)}',
                      valueColor: DZoneTheme.emerald,
                    ),
                  if (order.loyaltyPointsRedeemed > 0)
                    _DetailRow(
                      'Wallet Points Redeemed',
                      '-${formatINR(order.loyaltyPointsRedeemed)} (${order.loyaltyPointsRedeemed} pts)',
                      valueColor: DZoneTheme.emerald,
                    ),
                  const Divider(height: 16),
                  _DetailRow('Total Paid / Payable', formatINR(order.totalAmount), bold: true),
                  if (order.loyaltyPointsEarned > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: Text(
                          '+${order.loyaltyPointsEarned} D-Zone Reward pts earned on this order',
                          style: const TextStyle(fontSize: 11.5, color: DZoneTheme.emerald, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ),
                ],
              ),
            ),

            const SizedBox(height: 12),

            // Order Actions
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (canReturn && widget.onReturn != null)
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.pop(context);
                      widget.onReturn!();
                    },
                    icon: const Icon(Icons.assignment_return_outlined, size: 16),
                    label: const Text('Return / Replace'),
                  ),
                if (canReview && widget.onReview != null)
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.pop(context);
                      widget.onReview!();
                    },
                    icon: const Icon(Icons.star_outline_rounded, size: 16),
                    label: const Text('Write Review'),
                  ),
                if (canCancel && widget.onCancel != null)
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(foregroundColor: DZoneTheme.crimson),
                    onPressed: () {
                      Navigator.pop(context);
                      widget.onCancel!();
                    },
                    icon: const Icon(Icons.cancel_outlined, size: 16),
                    label: const Text('Cancel Order'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  String _formatDate(String iso) {
    final dt = DateTime.tryParse(iso);
    if (dt == null) return iso;
    final l = dt.toLocal();
    return '${l.day}/${l.month}/${l.year} · ${l.hour.toString().padLeft(2, '0')}:${l.minute.toString().padLeft(2, '0')}';
  }
}

({Color bg, Color fg, Color border}) _tonePalette(String tone) {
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

class _DetailStepper extends StatelessWidget {
  final int activeStep;
  final Color accent;
  const _DetailStepper({required this.activeStep, required this.accent});

  static const _labels = ['With Seller', 'Packing', 'Needs Pickup', 'Delivery Boy', 'Delivered'];

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: List.generate(_labels.length, (i) {
        final done = i < activeStep;
        final active = i == activeStep;
        final c = done || active ? accent : const Color(0xFFD1D5DB);
        return Expanded(
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(child: Container(height: 2.5, color: i == 0 ? Colors.transparent : (done || active ? accent : const Color(0xFFE5E7EB)))),
                  Container(
                    width: active ? 14 : 10,
                    height: active ? 14 : 10,
                    decoration: BoxDecoration(shape: BoxShape.circle, color: c),
                    child: done ? const Icon(Icons.check, size: 7, color: Colors.white) : null,
                  ),
                  Expanded(child: Container(height: 2.5, color: i == _labels.length - 1 ? Colors.transparent : (done ? accent : const Color(0xFFE5E7EB)))),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                _labels[i],
                textAlign: TextAlign.center,
                maxLines: 2,
                style: TextStyle(fontSize: 8.8, height: 1.1, fontWeight: active ? FontWeight.w900 : FontWeight.w600, color: active || done ? DZoneTheme.ink : DZoneTheme.muted),
              ),
            ],
          ),
        );
      }),
    );
  }
}

class _SectionCard extends StatelessWidget {
  final String? title;
  final IconData? icon;
  final Widget child;

  const _SectionCard({this.title, this.icon, required this.child});

  @override
  Widget build(BuildContext context) {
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
          if (title != null) ...[
            Row(
              children: [
                if (icon != null) ...[
                  Icon(icon, size: 17, color: DZoneTheme.crimson),
                  const SizedBox(width: 6),
                ],
                Text(title!, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: DZoneTheme.ink)),
              ],
            ),
            const Divider(height: 16),
          ],
          child,
        ],
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? valueColor;
  final bool bold;

  const _DetailRow(this.label, this.value, {this.valueColor, this.bold = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: bold ? 13.5 : 12.2,
                fontWeight: bold ? FontWeight.w800 : FontWeight.w500,
                color: bold ? DZoneTheme.ink : DZoneTheme.muted,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: TextStyle(
                fontSize: bold ? 14 : 12.2,
                fontWeight: bold ? FontWeight.w900 : FontWeight.w700,
                color: valueColor ?? DZoneTheme.ink,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
