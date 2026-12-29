import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';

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
  DeliveryPricingQuote? _pricingQuote;

  @override
  void initState() {
    super.initState();
    _loadDeliveryQuote();
  }

  @override
  void dispose() {
    _couponCtrl.dispose();
    super.dispose();
  }

  void _toast(String msg, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(msg),
          behavior: SnackBarBehavior.floating,
          backgroundColor: isError ? DZoneTheme.crimson : DZoneTheme.ink,
        ),
      );
  }

  Future<void> _loadDeliveryQuote() async {
    final s = widget.store;
    if (s.cart.isEmpty) return;
    try {
      final quote = await s.api.fetchDeliveryQuote(
        city: s.location.city.isNotEmpty ? s.location.city : (s.profile?.city ?? ''),
        postalCode: s.location.postalCode.isNotEmpty ? s.location.postalCode : (s.profile?.postalCode ?? ''),
        vertical: s.activeSection.name,
        subtotal: s.bagSubtotal,
      );
      if (mounted) setState(() => _pricingQuote = quote);
    } catch (_) {}
  }

  Future<void> _applyCoupon(String code, {bool silentIfEmpty = false}) async {
    final s = widget.store;
    final clean = code.trim().toUpperCase();
    _couponCtrl.text = clean;
    if (clean.isEmpty && !_redeemPoints) {
      setState(() => _validation = null);
      if (!silentIfEmpty) _toast('Enter a coupon code first.');
      return;
    }
    try {
      final res = await s.api.validateCoupon(
        couponCode: clean,
        subtotal: s.bagSubtotal,
        vertical: s.activeSection == StorefrontSection.groceries || s.activeSection == StorefrontSection.food
            ? 'hyperlocal'
            : 'all',
        redeemLoyaltyPoints: _redeemPoints,
      );
      setState(() => _validation = res);
      if (res.message.isNotEmpty) {
        _toast(res.message);
      } else if (clean.isNotEmpty) {
        _toast(res.valid ? 'Coupon applied!' : 'Invalid coupon', isError: !res.valid);
      }
    } catch (e) {
      _toast(e.toString(), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    final discount = _validation?.totalDiscount ?? 0;
    final mrpTotal = s.cart.fold<double>(0, (sum, c) => sum + (c.mrp > c.price ? c.mrp : c.price) * c.quantity);
    final mrpSavings = (mrpTotal - s.bagSubtotal).clamp(0, double.infinity).toDouble();
    final deliveryFee = _pricingQuote?.finalDeliveryFee ?? 0;
    final postDiscount = (_validation != null && _validation!.payableAmount > 0)
        ? _validation!.payableAmount
        : (s.bagSubtotal - discount).clamp(0, s.bagSubtotal).toDouble();
    final payable = postDiscount + deliveryFee;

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
                        onRefresh: () async {
                          await s.refreshAll();
                          await _loadDeliveryQuote();
                        },
                        child: ListView(
                          padding: const EdgeInsets.all(14),
                          children: [
                            if (_pricingQuote != null && !_pricingQuote!.complimentary && _pricingQuote!.freeDeliveryThreshold > s.bagSubtotal)
                              Container(
                                margin: const EdgeInsets.only(bottom: 10),
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFEFF6FF),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: DZoneTheme.sapphire.withValues(alpha: 0.25)),
                                ),
                                child: Text(
                                  'Add ${formatINR(_pricingQuote!.freeDeliveryThreshold - s.bagSubtotal)} more for FREE delivery!',
                                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire),
                                ),
                              ),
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
                                      DZoneImage(
                                        imageUrl: item.imageUrl,
                                        baseUrl: s.api.baseUrl,
                                        width: 68,
                                        height: 68,
                                        borderRadius: BorderRadius.circular(10),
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
                                                        onPressed: () async {
                                                          try {
                                                            await s.updateCartQty(item, item.quantity - 1);
                                                            await _loadDeliveryQuote();
                                                            if (_couponCtrl.text.trim().isNotEmpty || _redeemPoints) {
                                                              await _applyCoupon(_couponCtrl.text, silentIfEmpty: true);
                                                            }
                                                          } catch (e) {
                                                            _toast(e.toString(), isError: true);
                                                          }
                                                        },
                                                      ),
                                                      Text('${item.quantity}', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                                                      IconButton(
                                                        visualDensity: VisualDensity.compact,
                                                        constraints: const BoxConstraints(minWidth: 30, minHeight: 30),
                                                        padding: EdgeInsets.zero,
                                                        icon: const Icon(Icons.add, size: 15, color: Colors.white),
                                                        onPressed: () async {
                                                          if (item.quantity >= 20) {
                                                            _toast('Maximum 20 units per item.');
                                                            return;
                                                          }
                                                          try {
                                                            await s.updateCartQty(item, item.quantity + 1);
                                                            await _loadDeliveryQuote();
                                                            if (_couponCtrl.text.trim().isNotEmpty || _redeemPoints) {
                                                              await _applyCoupon(_couponCtrl.text, silentIfEmpty: true);
                                                            }
                                                          } catch (e) {
                                                            _toast(e.toString(), isError: true);
                                                          }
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
                                    decoration: InputDecoration(
                                      labelText: 'Coupon Code',
                                      prefixIcon: const Icon(Icons.local_offer_outlined, size: 18),
                                      suffixIcon: _couponCtrl.text.trim().isNotEmpty
                                          ? IconButton(
                                              icon: const Icon(Icons.clear, size: 18),
                                              onPressed: () {
                                                _couponCtrl.clear();
                                                _applyCoupon('', silentIfEmpty: true);
                                              },
                                            )
                                          : null,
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
                                      .map((c) => Padding(
                                            padding: const EdgeInsets.only(right: 6),
                                            child: ActionChip(
                                              backgroundColor: const Color(0xFFFFFBEB),
                                              side: const BorderSide(color: Color(0xFFFCD34D)),
                                              label: Text(
                                                '${c.code} · ${c.title}${c.minOrder > 0 ? " (₹${c.minOrder.round()}+)" : ""}',
                                                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                                              ),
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
                              subtitle: const Text('Up to 20% off post-coupon subtotal', style: TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                              value: _redeemPoints,
                              onChanged: (v) async {
                                setState(() => _redeemPoints = v);
                                await _applyCoupon(_couponCtrl.text, silentIfEmpty: true);
                              },
                            ),
                            // Bill Summary
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(color: DZoneTheme.border),
                              ),
                              child: Column(
                                children: [
                                  _BillRow(label: 'Items Subtotal', value: formatINR(s.bagSubtotal)),
                                  if (mrpSavings > 0)
                                    _BillRow(label: 'MRP Discount', value: '-${formatINR(mrpSavings)}', valueColor: DZoneTheme.emerald),
                                  if ((_validation?.couponDiscount ?? 0) > 0)
                                    _BillRow(label: 'Coupon (${_validation!.couponCode})', value: '-${formatINR(_validation!.couponDiscount)}', valueColor: DZoneTheme.emerald),
                                  if ((_validation?.loyaltyDiscount ?? 0) > 0)
                                    _BillRow(label: 'Wallet (${_validation!.loyaltyPointsUsed} pts)', value: '-${formatINR(_validation!.loyaltyDiscount)}', valueColor: DZoneTheme.emerald),
                                  _BillRow(
                                    label: 'Delivery Fee${_pricingQuote?.configuredByAdmin == true ? " (Area Rate)" : ""}',
                                    value: deliveryFee <= 0 ? 'FREE' : formatINR(deliveryFee),
                                    valueColor: deliveryFee <= 0 ? DZoneTheme.emerald : null,
                                  ),
                                  const Divider(height: 16),
                                  _BillRow(label: 'Total Payable', value: formatINR(payable), bold: true),
                                  if ((_validation?.estimatedPointsEarned ?? 0) > 0)
                                    Align(
                                      alignment: Alignment.centerLeft,
                                      child: Padding(
                                        padding: const EdgeInsets.only(top: 4),
                                        child: Text(
                                          'You will earn +${_validation!.estimatedPointsEarned} D-Zone Reward pts on this order!',
                                          style: const TextStyle(fontSize: 11, color: DZoneTheme.emerald, fontWeight: FontWeight.w700),
                                        ),
                                      ),
                                    ),
                                ],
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
    final isQuickSection = s.activeSection == StorefrontSection.groceries || s.activeSection == StorefrontSection.food;
    final allQuickEnabled = s.cart.isNotEmpty && s.cart.every((ci) {
      final matches = s.products.where((p) => p.productId == ci.productId);
      return matches.isNotEmpty && matches.first.isQuickDeliveryEnabled;
    });
    var payMethod = 'COD';
    var speedMode = (isQuickSection || allQuickEnabled) ? 'quick' : 'normal';
    var slot = 'Today · 6 PM – 9 PM';
    bool submitting = false;
    String? formError;

    const slots = [
      'Today · 6 PM – 9 PM',
      'Tomorrow · 7 AM – 10 AM',
      'Tomorrow · 10 AM – 1 PM',
      'Tomorrow · 5 PM – 8 PM',
    ];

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
                const Text('Delivery & Payment', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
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
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Full Name *')),
                const SizedBox(height: 8),
                TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone Number *')),
                const SizedBox(height: 8),
                TextField(controller: addrCtrl, decoration: const InputDecoration(labelText: 'Street Address *')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City *'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN Code'))),
                  ],
                ),
                const SizedBox(height: 10),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'normal', label: Text('Normal')),
                    ButtonSegment(value: 'quick', label: Text('Quick')),
                    ButtonSegment(value: 'scheduled', label: Text('Scheduled')),
                  ],
                  selected: {speedMode},
                  onSelectionChanged: (sel) => setSheet(() => speedMode = sel.first),
                ),
                if (speedMode == 'scheduled') ...[
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    key: ValueKey(slot),
                    initialValue: slot,
                    decoration: const InputDecoration(labelText: 'Delivery Slot'),
                    items: slots.map((t) => DropdownMenuItem(value: t, child: Text(t))).toList(),
                    onChanged: (v) => setSheet(() => slot = v ?? slot),
                  ),
                ],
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
                  payMethod == 'COD'
                      ? 'Pay with Cash or UPI at your doorstep on delivery.'
                      : (s.paymentConfig.configured
                          ? 'Note: Razorpay (${s.paymentConfig.mode.toUpperCase()}) online SDK checkout is currently web-only. Order will be placed with $payMethod payment pending — use COD or complete online payment on the web app.'
                          : 'Online gateway is not configured on this server yet. Choose Cash on Delivery (COD) for instant confirmation.'),
                  style: TextStyle(fontSize: 11, color: payMethod == 'COD' ? DZoneTheme.muted : DZoneTheme.orange),
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: DZoneTheme.crimson,
                    minimumSize: const Size.fromHeight(48),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: submitting
                      ? null
                      : () async {
                          if (phoneCtrl.text.trim().length < 6 || addrCtrl.text.trim().length < 4 || cityCtrl.text.trim().length < 2) {
                            setSheet(() => formError = 'Enter valid phone number, street address, and city.');
                            return;
                          }
                          setSheet(() {
                            submitting = true;
                            formError = null;
                          });
                          setState(() => _placing = true);
                          try {
                            final region = await s.api.checkServiceRegion(
                              city: cityCtrl.text.trim(),
                              postalCode: pinCtrl.text.trim(),
                            );
                            if (!region.serviceable) {
                              setSheet(() => formError = region.message.isNotEmpty
                                  ? region.message
                                  : 'Delivery is currently unavailable in ${cityCtrl.text.trim()}.');
                              return;
                            }
                            final placed = await s.placeOrder(
                              name: nameCtrl.text.trim(),
                              phone: phoneCtrl.text.trim(),
                              address: addrCtrl.text.trim(),
                              city: cityCtrl.text.trim(),
                              postalCode: pinCtrl.text.trim(),
                              paymentMethod: payMethod,
                              couponCode: _couponCtrl.text.trim(),
                              redeemLoyaltyPoints: _redeemPoints,
                              deliverySpeedMode: speedMode,
                              deliverySlot: speedMode == 'scheduled' ? slot : null,
                            );
                            if (ctx.mounted) Navigator.pop(ctx);
                            _couponCtrl.clear();
                            setState(() {
                              _validation = null;
                              _redeemPoints = false;
                            });
                            _toast('Placed ${placed.length} order(s)! Sellers notified.');
                            widget.onOrderPlaced();
                          } catch (e) {
                            setSheet(() => formError = e.toString());
                          } finally {
                            if (mounted) setState(() => _placing = false);
                            if (ctx.mounted) setSheet(() => submitting = false);
                          }
                        },
                  child: Text(
                    submitting ? 'Placing Order...' : 'Place Order · ${formatINR(payable)}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      nameCtrl.dispose();
      phoneCtrl.dispose();
      addrCtrl.dispose();
      cityCtrl.dispose();
      pinCtrl.dispose();
    });
  }
}

class _BillRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? valueColor;
  final bool bold;
  const _BillRow({required this.label, required this.value, this.valueColor, this.bold = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: TextStyle(fontSize: bold ? 13.5 : 12.5, fontWeight: bold ? FontWeight.w800 : FontWeight.w500, color: bold ? DZoneTheme.ink : DZoneTheme.muted)),
          Text(value, style: TextStyle(fontSize: bold ? 14 : 12.5, fontWeight: bold ? FontWeight.w800 : FontWeight.w700, color: valueColor ?? DZoneTheme.ink)),
        ],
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
