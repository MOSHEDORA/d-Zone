import 'package:flutter/material.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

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
  bool _showServices = false;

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
      appBar: AppBar(
        title: const Text('My Orders & Bookings', style: TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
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
                      'All product orders and service bookings sync live between web, Android, and iPhone.',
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
                  child: SegmentedButton<bool>(
                    segments: [
                      ButtonSegment(value: false, label: Text('Products (${s.orders.length})')),
                      ButtonSegment(value: true, label: Text('Services (${s.serviceBookings.length})')),
                    ],
                    selected: {_showServices},
                    onSelectionChanged: (v) => setState(() => _showServices = v.first),
                  ),
                ),
                Expanded(
                  child: RefreshIndicator(
                    color: DZoneTheme.crimson,
                    onRefresh: () => s.refreshAll(),
                    child: _showServices ? _buildServiceList(s) : _buildProductOrdersList(s),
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
        final canCancel = o.status == 'placed' || o.status == 'confirmed';
        return Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xFFEFE6DA)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    o.orderNumber,
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.muted),
                  ),
                  _StatusPill(status: o.status),
                ],
              ),
              const SizedBox(height: 6),
              Text(o.productTitle, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800)),
              const SizedBox(height: 3),
              Text(
                '${o.size} × ${o.quantity} · ${o.storeName} · ${o.paymentMethod}',
                style: const TextStyle(fontSize: 12, color: DZoneTheme.muted),
              ),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(formatINR(o.totalAmount), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                  if (canCancel)
                    TextButton(
                      onPressed: () async {
                        try {
                          await s.cancelOrder(o.orderId);
                          _toast('Order cancelled');
                        } catch (e) {
                          _toast(e.toString());
                        }
                      },
                      child: const Text('Cancel', style: TextStyle(color: DZoneTheme.crimson)),
                    ),
                ],
              ),
            ],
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
              const SizedBox(height: 6),
              Text(formatINR(b.price), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
            ],
          ),
        );
      },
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
    if (s == 'delivered' || s == 'completed') {
      bg = const Color(0xFFECFDF5);
      fg = DZoneTheme.emerald;
    } else if (s == 'cancelled') {
      bg = const Color(0xFFFFF1F2);
      fg = DZoneTheme.crimson;
    } else {
      bg = const Color(0xFFEFF6FF);
      fg = DZoneTheme.sapphire;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Text(
        status.replaceAll('_', ' ').toUpperCase(),
        style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: fg),
      ),
    );
  }
}
