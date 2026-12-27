import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class BagScreen extends StatefulWidget {
  final AppStore store;
  final VoidCallback onOpenAccount;
  final VoidCallback onOrderPlaced;

  const BagScreen({
    super.key,
    required this.store,
    required this.onOpenAccount,
    required this.onOrderPlaced,
  });

  @override
  State<BagScreen> createState() => _BagScreenState();
}

class _BagScreenState extends State<BagScreen> {
  final TextEditingController _couponCtrl = TextEditingController();
  bool _placing = false;
  bool _redeemPoints = false;
  CouponValidationResult? _validation;

  @override
  void dispose() {
    _couponCtrl.dispose();
    super.dispose();
  }

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(content: Text(msg), behavior: SnackBarBehavior.floating, backgroundColor: DZoneTheme.ink),
      );
  }

  Future<void> _applyCoupon(String code) async {
    final s = widget.store;
    _couponCtrl.text = code.trim().toUpperCase();
    try {
      final res = await s.api.validateCoupon(
        couponCode: _couponCtrl.text,
        subtotal: s.bagSubtotal,
        redeemLoyaltyPoints: _redeemPoints,
      );
      setState(() => _validation = res);
      _toast(res.message.isNotEmpty ? res.message : (res.valid ? 'Coupon applied!' : 'Invalid coupon'));
    } catch (e) {
      _toast(e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    final discount = _validation?.totalDiscount ?? 0;
    final payable = (_validation != null && _validation!.payableAmount > 0)
        ? _validation!.payableAmount
        : (s.bagSubtotal - discount).clamp(0, s.bagSubtotal).toDouble();

    return Scaffold(
      appBar: AppBar(
        title: Text('My Bag (${s.bagCount})', style: const TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
      ),
      body: !s.isSignedIn
          ? _EmptyBag(
              icon: Icons.lock_outline,
              title: 'Sign in to sync your Bag',
              subtitle: 'Your bag stays synced automatically across your Android phone, iPhone, and web browser.',
              ctaLabel: 'Sign In / Create Account',
              onTap: widget.onOpenAccount,
            )
          : s.cart.isEmpty
              ? _EmptyBag(
                  icon: Icons.shopping_bag_outlined,
                  title: 'Your D-Zone bag is empty',
                  subtitle: 'Add products from Marketplace, Groceries, Pharmacy, or Food to check out.',
                  ctaLabel: 'Refresh Sync',
                  onTap: () => s.refreshAll(),
                )
              : Column(
                  children: [
                    Expanded(
                      child: RefreshIndicator(
                        color: DZoneTheme.crimson,
                        onRefresh: () => s.refreshAll(),
                        child: ListView(
                          padding: const EdgeInsets.all(14),
                          children: [
                            ...s.cart.map((item) => Container(
                                  margin: const EdgeInsets.only(bottom: 10),
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(color: const Color(0xFFEFE6DA)),
                                  ),
                                  child: Row(
                                    children: [
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(10),
                                        child: SizedBox(
                                          width: 68,
                                          height: 68,
                                          child: item.imageUrl.isNotEmpty
                                              ? Image.network(
                                                  item.imageUrl.startsWith('http')
                                                      ? item.imageUrl
                                                      : '${s.api.baseUrl}${item.imageUrl}',
                                                  fit: BoxFit.cover,
                                                  errorBuilder: (_, __, ___) => Container(
                                                    color: const Color(0xFFF4F0EA),
                                                    child: const Icon(Icons.inventory_2_outlined),
                                                  ),
                                                )
                                              : Container(
                                                  color: const Color(0xFFF4F0EA),
                                                  child: const Icon(Icons.inventory_2_outlined),
                                                ),
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                                            Text('${item.size} · ${item.storeName}', style: const TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                                            const SizedBox(height: 6),
                                            Row(
                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                              children: [
                                                Text(formatINR(item.price * item.quantity), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                                                Container(
                                                  decoration: BoxDecoration(
                                                    color: DZoneTheme.ink,
                                                    borderRadius: BorderRadius.circular(8),
                                                  ),
                                                  child: Row(
                                                    mainAxisSize: MainAxisSize.min,
                                                    children: [
                                                      IconButton(
                                                        visualDensity: VisualDensity.compact,
                                                        constraints: const BoxConstraints(minWidth: 30, minHeight: 30),
                                                        padding: EdgeInsets.zero,
                                                        icon: const Icon(Icons.remove, size: 15, color: Colors.white),
                                                        onPressed: () {
                                                          setState(() => _validation = null);
                                                          s.updateCartQty(item, item.quantity - 1);
                                                        },
                                                      ),
                                                      Text('${item.quantity}', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                                                      IconButton(
                                                        visualDensity: VisualDensity.compact,
                                                        constraints: const BoxConstraints(minWidth: 30, minHeight: 30),
                                                        padding: EdgeInsets.zero,
                                                        icon: const Icon(Icons.add, size: 15, color: Colors.white),
                                                        onPressed: () {
                                                          setState(() => _validation = null);
                                                          s.updateCartQty(item, item.quantity + 1);
                                                        },
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                )),
                            const SizedBox(height: 6),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _couponCtrl,
                                    textCapitalization: TextCapitalization.characters,
                                    decoration: const InputDecoration(
                                      labelText: 'Coupon Code',
                                      prefixIcon: Icon(Icons.local_offer_outlined, size: 18),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                FilledButton.tonal(
                                  onPressed: () => _applyCoupon(_couponCtrl.text),
                                  child: const Text('Apply'),
                                ),
                              ],
                            ),
                            if (s.coupons.isNotEmpty) ...[
                              const SizedBox(height: 8),
                              SingleChildScrollView(
                                scrollDirection: Axis.horizontal,
                                child: Row(
                                  children: s.coupons
                                      .take(6)
                                      .map((c) => Padding(
                                            padding: const EdgeInsets.only(right: 6),
                                            child: ActionChip(
                                              backgroundColor: const Color(0xFFFFFBEB),
                                              side: const BorderSide(color: Color(0xFFFCD34D)),
                                              label: Text('${c.code} · ${c.title}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                                              onPressed: () => _applyCoupon(c.code),
                                            ),
                                          ))
                                      .toList(),
                                ),
                              ),
                            ],
                            SwitchListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text('Redeem Wallet Points (${s.walletPoints} pts)', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                              value: _redeemPoints,
                              onChanged: (v) async {
                                setState(() => _redeemPoints = v);
                                await _applyCoupon(_couponCtrl.text);
                              },
                            ),
                            if (discount > 0)
                              Container(
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFECFDF5),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Text(
                                  'Savings applied: -${formatINR(discount)} (Payable: ${formatINR(payable)})',
                                  style: const TextStyle(color: DZoneTheme.emerald, fontWeight: FontWeight.w700, fontSize: 12.5),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        border: Border(top: BorderSide(color: DZoneTheme.border)),
                      ),
                      child: SafeArea(
                        top: false,
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Text('Total Payable', style: TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                                  Text(formatINR(payable), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                                ],
                              ),
                            ),
                            FilledButton(
                              style: FilledButton.styleFrom(
                                backgroundColor: DZoneTheme.crimson,
                                minimumSize: const Size(168, 46),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              ),
                              onPressed: _placing ? null : () => _openCheckoutSheet(payable),
                              child: Text(_placing ? 'Placing...' : 'Proceed to Checkout', style: const TextStyle(fontWeight: FontWeight.w700)),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }

  void _openCheckoutSheet(double payable) {
    final s = widget.store;
    final nameCtrl = TextEditingController(text: s.profile?.displayName ?? s.user?.displayName ?? '');
    final phoneCtrl = TextEditingController(text: s.profile?.phone ?? '');
    final addrCtrl = TextEditingController(text: s.profile?.addressLine ?? s.location.areaName);
    final cityCtrl = TextEditingController(text: s.location.city.isNotEmpty ? s.location.city : (s.profile?.city ?? ''));
    final pinCtrl = TextEditingController(
      text: s.location.postalCode.isNotEmpty ? s.location.postalCode : (s.profile?.postalCode ?? ''),
    );
    var payMethod = 'COD';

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
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Delivery & Payment', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
                const SizedBox(height: 8),
                TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone Number')),
                const SizedBox(height: 8),
                TextField(controller: addrCtrl, decoration: const InputDecoration(labelText: 'Street Address')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN Code'))),
                  ],
                ),
                const SizedBox(height: 10),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'COD', label: Text('Cash')),
                    ButtonSegment(value: 'UPI', label: Text('UPI')),
                    ButtonSegment(value: 'CARD', label: Text('Card')),
                  ],
                  selected: {payMethod},
                  onSelectionChanged: (sel) => setSheet(() => payMethod = sel.first),
                ),
                const SizedBox(height: 6),
                Text(
                  s.paymentConfig.configured
                      ? 'Online payments powered by Razorpay (${s.paymentConfig.mode.toUpperCase()}).'
                      : 'Tip: Cash on Delivery is active; Razorpay online gateway can be enabled on server.',
                  style: const TextStyle(fontSize: 11, color: DZoneTheme.muted),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: DZoneTheme.crimson,
                    minimumSize: const Size.fromHeight(48),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: () async {
                    Navigator.pop(ctx);
                    setState(() => _placing = true);
                    try {
                      final placed = await s.placeOrder(
                        name: nameCtrl.text,
                        phone: phoneCtrl.text,
                        address: addrCtrl.text,
                        city: cityCtrl.text,
                        postalCode: pinCtrl.text,
                        paymentMethod: payMethod,
                        couponCode: _couponCtrl.text,
                        redeemLoyaltyPoints: _redeemPoints,
                      );
                      _couponCtrl.clear();
                      setState(() {
                        _validation = null;
                        _redeemPoints = false;
                      });
                      _toast('Placed ${placed.length} order(s)! Synced to web & all devices.');
                      widget.onOrderPlaced();
                    } catch (e) {
                      _toast(e.toString());
                    } finally {
                      if (mounted) setState(() => _placing = false);
                    }
                  },
                  child: Text('Place Order · ${formatINR(payable)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyBag extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String ctaLabel;
  final VoidCallback onTap;

  const _EmptyBag({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.ctaLabel,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 52, color: DZoneTheme.crimson),
            const SizedBox(height: 12),
            Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            Text(subtitle, textAlign: TextAlign.center, style: const TextStyle(color: DZoneTheme.muted)),
            const SizedBox(height: 18),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
              onPressed: onTap,
              child: Text(ctaLabel),
            ),
          ],
        ),
      ),
    );
  }
}
