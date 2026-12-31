import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/atelier_widgets.dart';

class ServicesScreen extends StatefulWidget {
  final AppStore store;
  final VoidCallback onOpenAccount;

  const ServicesScreen({
    super.key,
    required this.store,
    required this.onOpenAccount,
  });

  @override
  State<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends State<ServicesScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  String _selectedCategory = 'All';

  @override
  void dispose() {
    _searchCtrl.dispose();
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

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    const p = DZoneTheme.servicesPalette;
    final cats = <String>{
      'All',
      ...s.serviceOfferings.map((o) => o.category),
      ...s.serviceProviders.expand((pr) => pr.categories),
    }.toList();

    final q = s.serviceSearchQuery.trim().toLowerCase();
    final offerings = s.serviceOfferings.where((o) {
      if (_selectedCategory != 'All' && o.category != _selectedCategory) return false;
      if (q.isNotEmpty) {
        final hay = '${o.title} ${o.category} ${o.businessName} ${o.city} ${o.description}'.toLowerCase();
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(statusBarColor: DZoneTheme.paper),
      child: Scaffold(
        backgroundColor: DZoneTheme.paper,
        body: RefreshIndicator(
          color: p.accent,
          onRefresh: () => s.refreshAll(),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
            slivers: [
              // Atelier Bazaar Services Masthead + Curved Bubble Mode Pills
              SliverToBoxAdapter(
                child: Container(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [DZoneTheme.paper, p.canvasColors.first.withValues(alpha: 0.45), DZoneTheme.paper],
                    ),
                    border: const Border(bottom: BorderSide(color: DZoneTheme.border)),
                  ),
                  padding: EdgeInsets.fromLTRB(
                    16,
                    MediaQuery.paddingOf(context).top + 10,
                    16,
                    14,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const DZoneMonogram(accent: DZoneTheme.sapphire, size: 24),
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'D-Zone Services',
                                  style: TextStyle(
                                    fontFamily: 'serif',
                                    fontSize: 22,
                                    fontWeight: FontWeight.w700,
                                    color: DZoneTheme.ink,
                                    height: 1.05,
                                  ),
                                ),
                                Text(
                                  '05 · VERIFIED SPECIALISTS NEARBY',
                                  style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire, letterSpacing: 0.9),
                                ),
                              ],
                            ),
                          ),
                          InkWell(
                            borderRadius: BorderRadius.circular(20),
                            onTap: widget.onOpenAccount,
                            child: Container(
                              width: 36,
                              height: 36,
                              decoration: BoxDecoration(
                                color: const Color(0xFFEEF4FF),
                                shape: BoxShape.circle,
                                border: Border.all(color: const Color(0xFFBDD3FA)),
                              ),
                              child: const Icon(Icons.person_outline, size: 18, color: DZoneTheme.sapphire),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: AtelierBubblePill(
                              label: 'Instant · 15-30m',
                              icon: Icons.bolt_rounded,
                              active: s.isInstantServiceMode,
                              accent: DZoneTheme.sapphire,
                              darkAccent: const Color(0xFF1E3A8A),
                              softBg: const Color(0xFFEEF4FF),
                              softBorder: const Color(0xFFBDD3FA),
                              onTap: () => s.setInstantServiceMode(true),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: AtelierBubblePill(
                              label: 'Scheduled Slot',
                              icon: Icons.schedule_rounded,
                              active: !s.isInstantServiceMode,
                              accent: DZoneTheme.sapphire,
                              darkAccent: const Color(0xFF1E3A8A),
                              softBg: const Color(0xFFEEF4FF),
                              softBorder: const Color(0xFFBDD3FA),
                              onTap: () => s.setInstantServiceMode(false),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(
                        s.location.displayLabel,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                      ),
                      Text(
                        '${s.serviceProviders.length} pros online · ${s.serviceOfferings.length} packages',
                        style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted),
                      ),
                    ],
                  ),
                ),
              ),

              // Sapphire Search & Category Filter Band
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const SizedBox.shrink(),
                      const SizedBox(height: 12),
                      Container(
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(28),
                          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 10)],
                        ),
                        child: TextField(
                          controller: _searchCtrl,
                          onChanged: s.setServiceSearchQuery,
                          decoration: InputDecoration(
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            filled: false,
                            hintText: 'AC repair, electrician, plumber, salon...',
                            prefixIcon: const Icon(Icons.search_rounded, color: DZoneTheme.sapphire),
                            suffixIcon: s.serviceSearchQuery.isNotEmpty
                                ? IconButton(
                                    icon: const Icon(Icons.close, size: 18),
                                    onPressed: () {
                                      _searchCtrl.clear();
                                      s.setServiceSearchQuery('');
                                    },
                                  )
                                : null,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      SizedBox(
                        height: 36,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: cats.length,
                          separatorBuilder: (_, __) => const SizedBox(width: 6),
                          itemBuilder: (_, idx) {
                            final cat = cats[idx];
                            final active = _selectedCategory == cat;
                            return ChoiceChip(
                              label: Text(cat, style: const TextStyle(fontSize: 11.5)),
                              selected: active,
                              selectedColor: DZoneTheme.sapphire,
                              backgroundColor: Colors.white.withValues(alpha: 0.92),
                              side: BorderSide.none,
                              labelStyle: TextStyle(
                                color: active ? Colors.white : DZoneTheme.ink,
                                fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                              ),
                              onSelected: (_) => setState(() => _selectedCategory = cat),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Online Specialists Horizontal Row
              if (s.serviceProviders.isNotEmpty) ...[
                const SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(14, 14, 14, 8),
                    child: Text(
                      'Verified Pros Online Now',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                    ),
                  ),
                ),
                SliverToBoxAdapter(
                  child: SizedBox(
                    height: 108,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      itemCount: s.serviceProviders.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 10),
                      itemBuilder: (_, idx) {
                        final pr = s.serviceProviders[idx];
                        return Container(
                          width: 225,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFFDBEAFE)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Row(
                                children: [
                                  const Icon(Icons.verified_rounded, size: 16, color: DZoneTheme.sapphire),
                                  const SizedBox(width: 5),
                                  Expanded(
                                    child: Text(
                                      pr.businessName,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
                                    ),
                                  ),
                                ],
                              ),
                              Text(
                                '${pr.areaName.isNotEmpty ? '${pr.areaName}, ' : ''}${pr.city} · ${pr.experienceYears}y exp',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 11, color: DZoneTheme.muted),
                              ),
                              Text(
                                '${pr.completedJobs} jobs done · ${pr.isOnline ? 'Online' : 'Offline'}',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: pr.isOnline ? DZoneTheme.emerald : DZoneTheme.muted,
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ),
              ],

              // Packages Header
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 16, 14, 8),
                  child: Text(
                    'Service Packages (${offerings.length})',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                  ),
                ),
              ),

              if (offerings.isEmpty)
                const SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(
                      child: Text(
                        'No service packages match this filter. Pull down to refresh.',
                        style: TextStyle(color: DZoneTheme.muted),
                      ),
                    ),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(14, 0, 14, 24),
                  sliver: SliverList.separated(
                    itemCount: offerings.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, idx) {
                      final svc = offerings[idx];
                      return Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Text(
                                    svc.category,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: DZoneTheme.sapphire,
                                    ),
                                  ),
                                ),
                                Text(
                                  '${svc.durationMins} mins',
                                  style: const TextStyle(fontSize: 11, color: DZoneTheme.muted),
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(
                              svc.title,
                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                            ),
                            if (svc.description.isNotEmpty) ...[
                              const SizedBox(height: 4),
                              Text(
                                svc.description,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 12, color: DZoneTheme.muted),
                              ),
                            ],
                            const SizedBox(height: 8),
                            Text(
                              '${svc.businessName} · ${svc.city}${svc.warrantyDays > 0 ? ' · ${svc.warrantyDays}-day warranty' : ''}',
                              style: const TextStyle(fontSize: 11, color: Color(0xFF475569)),
                            ),
                            const Divider(height: 18),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.baseline,
                                  textBaseline: TextBaseline.alphabetic,
                                  children: [
                                    Text(
                                      formatINR(svc.price),
                                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                                    ),
                                    if (svc.mrp > svc.price) ...[
                                      const SizedBox(width: 6),
                                      Text(
                                        formatINR(svc.mrp),
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: DZoneTheme.muted,
                                          decoration: TextDecoration.lineThrough,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                                FilledButton(
                                  style: FilledButton.styleFrom(
                                    backgroundColor: DZoneTheme.sapphire,
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                  ),
                                  onPressed: () => _openBookingSheet(svc),
                                  child: const Text('Book Now', style: TextStyle(fontWeight: FontWeight.w700)),
                                ),
                              ],
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _openBookingSheet(ServiceOffering svc) {
    final s = widget.store;
    if (!s.isSignedIn) {
      _toast('Sign in to book a service specialist');
      widget.onOpenAccount();
      return;
    }
    final nameCtrl = TextEditingController(text: s.profile?.displayName ?? s.user?.displayName ?? '');
    final phoneCtrl = TextEditingController(text: s.profile?.phone ?? '');
    final addrCtrl = TextEditingController(text: s.profile?.addressLine ?? s.location.areaName);
    final cityCtrl = TextEditingController(text: s.location.city.isNotEmpty ? s.location.city : (s.profile?.city ?? ''));
    final pinCtrl = TextEditingController(
      text: s.location.postalCode.isNotEmpty ? s.location.postalCode : (s.profile?.postalCode ?? ''),
    );
    var slot = s.isInstantServiceMode ? 'Instant (15-30 Mins)' : '10:00 AM - 12:00 PM';
    var selectedDate = DateTime.now();
    var submitting = false;
    String? formError;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          final dateStr = '${selectedDate.year}-${selectedDate.month.toString().padLeft(2, '0')}-${selectedDate.day.toString().padLeft(2, '0')}';
          return Padding(
            padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.viewInsetsOf(ctx).bottom + 20),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Book ${svc.title}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 4),
                  Text('${svc.businessName} · ${formatINR(svc.price)}', style: const TextStyle(color: DZoneTheme.sapphire, fontWeight: FontWeight.w700)),
                  if (svc.visitingCharge > 0 || svc.serviceCharge > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        'Visiting: ${formatINR(svc.visitingCharge)} · Service: ${formatINR(svc.serviceCharge)}',
                        style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted),
                      ),
                    ),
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
                  TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Your Name *')),
                  const SizedBox(height: 8),
                  TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone Number *')),
                  const SizedBox(height: 8),
                  TextField(controller: addrCtrl, decoration: const InputDecoration(labelText: 'Service Address *')),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City *'))),
                      const SizedBox(width: 8),
                      Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN Code'))),
                    ],
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final picked = await showDatePicker(
                        context: ctx,
                        initialDate: selectedDate,
                        firstDate: DateTime.now(),
                        lastDate: DateTime.now().add(const Duration(days: 30)),
                      );
                      if (picked != null) setSheet(() => selectedDate = picked);
                    },
                    icon: const Icon(Icons.calendar_today_outlined, size: 16),
                    label: Text('Service Date: $dateStr'),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    key: ValueKey(slot),
                    initialValue: slot,
                    decoration: const InputDecoration(labelText: 'Time Slot'),
                    items: const [
                      DropdownMenuItem(value: 'Instant (15-30 Mins)', child: Text('Instant (15-30 Mins)')),
                      DropdownMenuItem(value: '7:00 AM - 10:00 AM', child: Text('7:00 AM - 10:00 AM')),
                      DropdownMenuItem(value: '10:00 AM - 12:00 PM', child: Text('10:00 AM - 12:00 PM')),
                      DropdownMenuItem(value: '1:00 PM - 4:00 PM', child: Text('1:00 PM - 4:00 PM')),
                      DropdownMenuItem(value: '4:00 PM - 6:00 PM', child: Text('4:00 PM - 6:00 PM')),
                      DropdownMenuItem(value: '6:00 PM - 9:00 PM', child: Text('6:00 PM - 9:00 PM')),
                    ],
                    onChanged: (v) {
                      if (v != null) setSheet(() => slot = v);
                    },
                  ),
                  const SizedBox(height: 14),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: DZoneTheme.sapphire,
                      minimumSize: const Size.fromHeight(48),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: submitting
                        ? null
                        : () async {
                            if (phoneCtrl.text.trim().length < 6 || addrCtrl.text.trim().length < 4 || cityCtrl.text.trim().length < 2) {
                              setSheet(() => formError = 'Enter valid phone number, address, and city.');
                              return;
                            }
                            setSheet(() {
                              submitting = true;
                              formError = null;
                            });
                            try {
                              final region = await s.api.checkServiceRegion(
                                city: cityCtrl.text.trim(),
                                postalCode: pinCtrl.text.trim(),
                              );
                              if (!region.serviceable) {
                                setSheet(() => formError = region.message.isNotEmpty
                                    ? region.message
                                    : 'Services are not available in ${cityCtrl.text.trim()} yet.');
                                return;
                              }
                              await s.bookService({
                                'buyerName': nameCtrl.text.trim(),
                                'buyerPhone': phoneCtrl.text.trim(),
                                'serviceAddress': addrCtrl.text.trim(),
                                'city': cityCtrl.text.trim(),
                                'postalCode': pinCtrl.text.trim(),
                                'category': svc.category,
                                'serviceTitle': svc.title,
                                'packageId': svc.offeringId,
                                'durationMins': svc.durationMins,
                                'price': svc.price,
                                'visitingCharge': svc.visitingCharge,
                                'serviceCharge': svc.serviceCharge,
                                'paymentMethod': 'COD',
                                'scheduledDate': dateStr,
                                'scheduledSlot': slot,
                              });
                              if (ctx.mounted) Navigator.pop(ctx);
                              _toast('Service booked! Track it under Orders.');
                            } catch (e) {
                              setSheet(() => formError = e.toString());
                            } finally {
                              if (ctx.mounted) setSheet(() => submitting = false);
                            }
                          },
                    child: Text(submitting ? 'Booking...' : 'Confirm Booking · ${formatINR(svc.price)}'),
                  ),
                ],
              ),
            ),
          );
        },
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
