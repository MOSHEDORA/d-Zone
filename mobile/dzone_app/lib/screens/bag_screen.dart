import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/atelier_widgets.dart';
import '../widgets/dzone_image.dart';
import 'live_tracking_screen.dart';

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
      backgroundColor: DZoneTheme.paper,
      appBar: buildAtelierAppBar(
        context,
        title: 'Shopping Bag',
        subtitle: '${s.bagCount} ITEM${s.bagCount == 1 ? "" : "S"} · ATELIER CHECKOUT',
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
                                    border: Border.all(color: const Color(0xFFE4C5A3)),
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

    final cartProducts = <Product>[];
    for (final ci in s.cart) {
      final matches = s.products.where((p) => p.productId == ci.productId);
      if (matches.isNotEmpty) cartProducts.add(matches.first);
    }

    QuickRangeResult evaluateLocalQuick() {
      if (s.cart.isEmpty) {
        return const QuickRangeResult(eligible: false, reason: 'Your bag is empty.');
      }
      if (cartProducts.length != s.cart.length) {
        return const QuickRangeResult(
          eligible: false,
          reason: 'One or more items cannot be verified for Quick Delivery. Choose Normal Delivery.',
        );
      }
      final bCity = cityCtrl.text.trim();
      final bPin = pinCtrl.text.trim();
      final useGpsDrop = s.location.fromGps &&
          (s.location.lat != 0 || s.location.lng != 0) &&
          (bPin.isEmpty || bPin == s.location.postalCode.trim());
      for (final p in cartProducts) {
        final res = s.checkQuickRangeForProduct(
          p,
          buyerCity: bCity,
          buyerPin: bPin,
          buyerLat: useGpsDrop ? s.location.lat : 0,
          buyerLng: useGpsDrop ? s.location.lng : 0,
        );
        if (!res.eligible) return res;
      }
      return QuickRangeResult(
        eligible: true,
        maxKm: AppStore.kQuickDeliveryMaxKm,
        buyerCity: bCity,
        buyerPin: bPin,
        reason: 'Quick Delivery available within 20 km of the seller.',
      );
    }

    var payMethod = 'COD';
    var quickCheck = evaluateLocalQuick();
    var speedMode = 'normal';
    var slot = 'Today · 6 PM – 9 PM';
    bool submitting = false;
    bool checkingRange = false;
    String? formError;
    String lastServerKey = '';

    Future<void> verifyQuickWithServer(StateSetter setSheet, BuildContext ctx) async {
      final bCity = cityCtrl.text.trim();
      final bPin = pinCtrl.text.trim();
      if (cartProducts.isEmpty || (bPin.replaceAll(RegExp(r'\D'), '').length < 6 && bCity.length < 2)) {
        return;
      }
      final key = '$bCity|$bPin';
      if (key == lastServerKey) return;
      lastServerKey = key;
      if (ctx.mounted) setSheet(() => checkingRange = true);
      try {
        final useGpsDrop = s.location.fromGps &&
            (s.location.lat != 0 || s.location.lng != 0) &&
            (bPin.isEmpty || bPin == s.location.postalCode.trim());
        QuickRangeResult? combined;
        for (final p in cartProducts) {
          if (!p.isQuickDeliveryEnabled && !p.isQuickOnly) {
            combined = QuickRangeResult(
              eligible: false,
              reason: '"${p.title}" is only offered with Normal Delivery.',
            );
            break;
          }
          final serverRes = await s.api.checkQuickRange(
            sellerCity: p.sellerCity,
            sellerPin: p.stockPincode,
            buyerCity: bCity,
            buyerPin: bPin,
            buyerLat: useGpsDrop ? s.location.lat : 0,
            buyerLng: useGpsDrop ? s.location.lng : 0,
          );
          if (!serverRes.eligible) {
            combined = serverRes;
            break;
          }
          combined = serverRes;
        }
        if (combined != null && ctx.mounted && '$bCity|$bPin' == '${cityCtrl.text.trim()}|${pinCtrl.text.trim()}') {
          setSheet(() {
            quickCheck = combined!;
            if (!quickCheck.eligible && speedMode == 'quick') {
              speedMode = 'normal';
            }
          });
        }
      } catch (_) {
        // Keep local check if server probe fails
      } finally {
        if (ctx.mounted) setSheet(() => checkingRange = false);
      }
    }

    var selectedCardId = s.savedCards.isNotEmpty
        ? (s.savedCards.firstWhere((c) => c.isDefault, orElse: () => s.savedCards.first)).cardId
        : '';
    final newCardNumCtrl = TextEditingController();
    final newCardHolderCtrl = TextEditingController(text: nameCtrl.text);
    final newCardMonthCtrl = TextEditingController(text: '12');
    final newCardYearCtrl = TextEditingController(text: '2029');

    const slots = [
      'Today · 6 PM – 9 PM',
      'Tomorrow · 7 AM – 10 AM',
      'Tomorrow · 10 AM – 1 PM',
      'Tomorrow · 5 PM – 8 PM',
    ];

    void Function()? onAddrChanged;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          if (onAddrChanged == null) {
            onAddrChanged = () {
              final next = evaluateLocalQuick();
              lastServerKey = '';
              if (ctx.mounted) {
                setSheet(() {
                  quickCheck = next;
                  if (!next.eligible && speedMode == 'quick') {
                    speedMode = 'normal';
                  }
                });
              }
            };
            cityCtrl.addListener(onAddrChanged!);
            pinCtrl.addListener(onAddrChanged!);
            addrCtrl.addListener(() {
              if (ctx.mounted) setSheet(() {});
            });
            WidgetsBinding.instance.addPostFrameCallback((_) {
              verifyQuickWithServer(setSheet, ctx);
            });
          }

          final qAddr = addrCtrl.text.trim().toLowerCase();
          final addrSuggestions = s.savedAddresses.where((a) {
            if (qAddr.isEmpty) return true;
            return '${a.label} ${a.addressLine} ${a.city} ${a.postalCode}'.toLowerCase().contains(qAddr);
          }).toList();

          return Padding(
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
                  if (s.savedAddresses.isNotEmpty) ...[
                    const Text(
                      'SAVED ADDRESSES (TAP TO FILL)',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: DZoneTheme.muted, letterSpacing: 0.5),
                    ),
                    const SizedBox(height: 5),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: addrSuggestions.take(5).map((a) {
                          final matched = addrCtrl.text.trim() == a.addressLine && pinCtrl.text.trim() == a.postalCode;
                          return Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: ActionChip(
                              backgroundColor: matched ? const Color(0xFFECFDF5) : const Color(0xFFFCF3E8),
                              side: BorderSide(color: matched ? DZoneTheme.emerald : DZoneTheme.border),
                              avatar: Icon(Icons.location_on_outlined, size: 14, color: matched ? DZoneTheme.emerald : DZoneTheme.crimson),
                              label: Text(
                                '${a.label} · ${a.city}${a.postalCode.isNotEmpty ? " ${a.postalCode}" : ""}',
                                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
                              ),
                              onPressed: () {
                                if (a.recipientName.isNotEmpty) nameCtrl.text = a.recipientName;
                                if (a.phone.isNotEmpty) phoneCtrl.text = a.phone;
                                addrCtrl.text = a.addressLine;
                                cityCtrl.text = a.city;
                                pinCtrl.text = a.postalCode;
                                verifyQuickWithServer(setSheet, ctx);
                              },
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                    const SizedBox(height: 6),
                  ],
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
                      Expanded(
                        child: TextField(
                          controller: pinCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'PIN Code'),
                          onEditingComplete: () => verifyQuickWithServer(setSheet, ctx),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  SegmentedButton<String>(
                    segments: [
                      const ButtonSegment(value: 'normal', label: Text('Normal')),
                      ButtonSegment(
                        value: 'quick',
                        enabled: quickCheck.eligible,
                        label: Text(checkingRange ? 'Quick...' : 'Quick'),
                      ),
                      const ButtonSegment(value: 'scheduled', label: Text('Scheduled')),
                    ],
                    selected: {speedMode},
                    onSelectionChanged: (sel) {
                      final next = sel.first;
                      if (next == 'quick' && !quickCheck.eligible) {
                        setSheet(() => formError = quickCheck.reason);
                        return;
                      }
                      setSheet(() {
                        speedMode = next;
                        formError = null;
                      });
                      if (next == 'quick') {
                        verifyQuickWithServer(setSheet, ctx);
                      }
                    },
                  ),
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    decoration: BoxDecoration(
                      color: quickCheck.eligible ? const Color(0xFFECFDF5) : const Color(0xFFFFFBEB),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: quickCheck.eligible
                            ? DZoneTheme.emerald.withValues(alpha: 0.35)
                            : const Color(0xFFF59E0B).withValues(alpha: 0.45),
                      ),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          quickCheck.eligible ? Icons.bolt_rounded : Icons.info_outline_rounded,
                          size: 16,
                          color: quickCheck.eligible ? DZoneTheme.emerald : const Color(0xFFB45309),
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            quickCheck.eligible
                                ? (quickCheck.reason.isNotEmpty
                                    ? '${quickCheck.reason} Live map tracking included!'
                                    : 'Quick Delivery available within 20 km. Live map tracking included!')
                                : (quickCheck.reason.isNotEmpty
                                    ? quickCheck.reason
                                    : 'Quick Delivery is only available within 20 km of the seller.'),
                            style: TextStyle(
                              fontSize: 11.2,
                              fontWeight: FontWeight.w600,
                              color: quickCheck.eligible ? const Color(0xFF065F46) : const Color(0xFF92400E),
                            ),
                          ),
                        ),
                      ],
                    ),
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
                  if (payMethod == 'CARD') ...[
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFCF3E8),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: DZoneTheme.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Saved Bank Cards (masked only · never saves CVV)',
                            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800),
                          ),
                          if (s.savedCards.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 6,
                              runSpacing: 4,
                              children: [
                                ...s.savedCards.map((c) {
                                  final sel = selectedCardId == c.cardId;
                                  return ChoiceChip(
                                    selected: sel,
                                    label: Text(
                                      '${c.brand} ••${c.last4} (${c.expiryFormatted})',
                                      style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700),
                                    ),
                                    onSelected: (_) => setSheet(() {
                                      selectedCardId = sel ? '' : c.cardId;
                                      newCardNumCtrl.clear();
                                    }),
                                  );
                                }),
                                ChoiceChip(
                                  selected: selectedCardId.isEmpty,
                                  label: const Text('+ New Card', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                                  onSelected: (_) => setSheet(() => selectedCardId = ''),
                                ),
                              ],
                            ),
                          ],
                          if (selectedCardId.isEmpty || s.savedCards.isEmpty) ...[
                            const SizedBox(height: 8),
                            TextField(
                              controller: newCardNumCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(
                                labelText: 'Card Number (only brand & last 4 saved)',
                                isDense: true,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Row(
                              children: [
                                Expanded(
                                  flex: 2,
                                  child: TextField(
                                    controller: newCardHolderCtrl,
                                    decoration: const InputDecoration(labelText: 'Holder Name', isDense: true),
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: TextField(
                                    controller: newCardMonthCtrl,
                                    keyboardType: TextInputType.number,
                                    decoration: const InputDecoration(labelText: 'MM', isDense: true),
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: TextField(
                                    controller: newCardYearCtrl,
                                    keyboardType: TextInputType.number,
                                    decoration: const InputDecoration(labelText: 'YYYY', isDense: true),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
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
                              s.allowIntercityOrders = region.allowIntercityOrders;
                              if (!region.allowIntercityOrders) {
                                for (final prod in cartProducts) {
                                  if (s.isIntercityBlockedForProduct(
                                    prod,
                                    buyerCity: cityCtrl.text.trim(),
                                    buyerPin: pinCtrl.text.trim(),
                                  )) {
                                    final fromCity = prod.sellerCity.isNotEmpty
                                        ? prod.sellerCity
                                        : 'PIN ${prod.stockPincode}';
                                    setSheet(() => formError =
                                        'Intercity orders are currently paused by Admin (in-city only). "${prod.title}" ships from $fromCity and cannot be delivered to ${cityCtrl.text.trim()} right now.');
                                    return;
                                  }
                                }
                              }
                              final useGpsDrop = s.location.fromGps &&
                                  (s.location.lat != 0 || s.location.lng != 0) &&
                                  (pinCtrl.text.trim().isEmpty || pinCtrl.text.trim() == s.location.postalCode.trim());
                              if (speedMode == 'quick') {
                                if (!ctx.mounted) return;
                                await verifyQuickWithServer(setSheet, ctx);
                                if (!quickCheck.eligible) {
                                  if (ctx.mounted) {
                                    setSheet(() {
                                      speedMode = 'normal';
                                      formError = quickCheck.reason;
                                    });
                                  }
                                  return;
                                }
                              }
                              final newLast4 = extractCardLast4(newCardNumCtrl.text);
                              final newBrand = detectCardBrand(newCardNumCtrl.text);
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
                                dropLat: useGpsDrop ? s.location.lat : null,
                                dropLng: useGpsDrop ? s.location.lng : null,
                                savedCardId: payMethod == 'CARD' && selectedCardId.isNotEmpty ? selectedCardId : null,
                                cardBrand: payMethod == 'CARD' && selectedCardId.isEmpty && newLast4.length == 4 ? newBrand : null,
                                cardLast4: payMethod == 'CARD' && selectedCardId.isEmpty && newLast4.length == 4 ? newLast4 : null,
                                cardHolder: payMethod == 'CARD' && selectedCardId.isEmpty && newLast4.length == 4 ? newCardHolderCtrl.text.trim() : null,
                                cardExpiryMonth: payMethod == 'CARD' && selectedCardId.isEmpty && newLast4.length == 4 ? (int.tryParse(newCardMonthCtrl.text.trim()) ?? 12) : null,
                                cardExpiryYear: payMethod == 'CARD' && selectedCardId.isEmpty && newLast4.length == 4 ? (int.tryParse(newCardYearCtrl.text.trim()) ?? 2029) : null,
                              );
                              final firstOrder = placed.isNotEmpty ? placed.first : null;
                              final placedQuick = speedMode == 'quick';
                              if (ctx.mounted) Navigator.pop(ctx);
                              _couponCtrl.clear();
                              setState(() {
                                _validation = null;
                                _redeemPoints = false;
                              });
                              if (mounted && firstOrder != null) {
                                final ref = firstOrder.orderNumber.isNotEmpty
                                    ? firstOrder.orderNumber
                                    : firstOrder.orderId;
                                ScaffoldMessenger.of(context)
                                  ..hideCurrentSnackBar()
                                  ..showSnackBar(
                                    SnackBar(
                                      content: Text('Placed ${placed.length} order(s)! Sellers notified.'),
                                      behavior: SnackBarBehavior.floating,
                                      backgroundColor: DZoneTheme.ink,
                                      duration: const Duration(seconds: 6),
                                      action: SnackBarAction(
                                        label: placedQuick ? 'Live Map' : 'Track',
                                        textColor: const Color(0xFF6EE7B7),
                                        onPressed: () {
                                          Navigator.of(context).push(
                                            MaterialPageRoute<void>(
                                              builder: (_) => LiveTrackingScreen(
                                                store: s,
                                                orderRef: ref,
                                                initialTitle: firstOrder.productTitle,
                                                isQuickOrder: placedQuick || firstOrder.sameDayDelivery,
                                              ),
                                            ),
                                          );
                                        },
                                      ),
                                    ),
                                  );
                              } else {
                                _toast('Placed ${placed.length} order(s)! Sellers notified.');
                              }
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
          );
        },
      ),
    ).then((_) {
      if (onAddrChanged != null) {
        cityCtrl.removeListener(onAddrChanged!);
        pinCtrl.removeListener(onAddrChanged!);
      }
      nameCtrl.dispose();
      phoneCtrl.dispose();
      addrCtrl.dispose();
      cityCtrl.dispose();
      pinCtrl.dispose();
      newCardNumCtrl.dispose();
      newCardHolderCtrl.dispose();
      newCardMonthCtrl.dispose();
      newCardYearCtrl.dispose();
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
