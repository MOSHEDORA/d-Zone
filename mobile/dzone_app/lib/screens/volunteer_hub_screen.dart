import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/community_models.dart';
import '../services/app_store.dart';
import '../services/community_api.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import '../widgets/quick_tile_switcher.dart';

class VolunteerHubScreen extends StatefulWidget {
  final AppStore store;
  final CommunityApi api;
  final void Function(AppDestination dest) onSwitchDestination;
  final void Function(int unreadAlerts, int openRequests)? onStatsChanged;

  const VolunteerHubScreen({
    super.key,
    required this.store,
    required this.api,
    required this.onSwitchDestination,
    this.onStatsChanged,
  });

  @override
  State<VolunteerHubScreen> createState() => _VolunteerHubScreenState();
}

class _VolunteerHubScreenState extends State<VolunteerHubScreen> {
  static const Color _rose = Color(0xFF9F1239);
  static const Color _roseDark = Color(0xFF881337);

  int _subTab = 0; // 0=Drives, 1=Alerts, 2=Register, 3=Post Need, 4=Donors
  bool _loading = true;
  VolunteerStats _stats = const VolunteerStats();
  List<VolunteerRequest> _requests = [];
  List<VolunteerProfile> _directory = [];
  VolunteerProfile? _myProfile;
  List<VolunteerNotificationItem> _notifications = [];

  // Filters
  String _typeFilter = 'all';
  String _bloodFilter = 'ALL';
  String _dirRole = 'all';
  String _dirBlood = 'ALL';

  // Registration form
  final _rName = TextEditingController();
  final _rPhone = TextEditingController();
  final _rCity = TextEditingController(text: 'Hyderabad');
  final _rArea = TextEditingController();
  final _rLastDate = TextEditingController();
  final _rAge = TextEditingController();
  final _rWeight = TextEditingController();
  final _rBio = TextEditingController();
  String _rBlood = 'O+';
  bool _rWillingBlood = true;
  bool _rFoodDonate = true;
  bool _rFoodDistribute = true;
  bool _rClothes = false;
  bool _rMed = false;
  bool _rTransport = false;
  bool _rShelter = false;
  bool _rHasVehicle = false;
  String _rVehicleType = 'Two-Wheeler';
  String _rAvail = 'available';
  bool _rNotifyBlood = true;
  bool _rNotifyFood = true;
  bool _rNotifyDrives = true;
  bool _savingProfile = false;

  // Post Need / Food form
  String _nType = 'food_donation';
  String _nUrgency = 'urgent';
  String _nBlood = 'O-';
  String _nFoodType = 'Cooked Meals';
  String _nDiet = 'Pure Veg';
  final _nTitle = TextEditingController();
  final _nCity = TextEditingController(text: 'Hyderabad');
  final _nArea = TextEditingController();
  final _nHospital = TextEditingController();
  final _nUnits = TextEditingController(text: '2');
  final _nMeals = TextEditingController(text: '30');
  final _nHelpers = TextEditingController(text: '3');
  final _nPhone = TextEditingController();
  final _nDesc = TextEditingController();
  bool _posting = false;

  @override
  void initState() {
    super.initState();
    if (widget.store.location.city.isNotEmpty) {
      _rCity.text = widget.store.location.city;
      _nCity.text = widget.store.location.city;
    }
    _rName.text = widget.store.profile?.displayName ?? widget.store.user?.displayName ?? '';
    _rPhone.text = widget.store.profile?.phone ?? '';
    _loadAll();
  }

  @override
  void dispose() {
    for (final c in [_rName, _rPhone, _rCity, _rArea, _rLastDate, _rAge, _rWeight, _rBio, _nTitle, _nCity, _nArea, _nHospital, _nUnits, _nMeals, _nHelpers, _nPhone, _nDesc]) {
      c.dispose();
    }
    super.dispose();
  }

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text(msg, style: const TextStyle(fontSize: 12.5)),
        behavior: SnackBarBehavior.floating,
        backgroundColor: DZoneTheme.ink,
      ));
  }

  int get _unreadCount => _notifications.where((n) => n.status == 'unread').length;

  void _hydrateProfile(VolunteerProfile? p) {
    if (p == null) return;
    _rName.text = p.fullName;
    _rPhone.text = p.phone;
    _rCity.text = p.city.isNotEmpty ? p.city : _rCity.text;
    _rArea.text = p.area;
    _rLastDate.text = p.lastBloodDonationDate;
    _rAge.text = p.age?.toString() ?? '';
    _rWeight.text = p.weightKg?.toString() ?? '';
    _rBio.text = p.bio;
    _rBlood = (p.bloodGroup.isNotEmpty && p.bloodGroup != 'Unknown') ? p.bloodGroup : 'O+';
    _rWillingBlood = p.willingBloodDonate;
    _rFoodDonate = p.willingFoodDonate;
    _rFoodDistribute = p.willingFoodDistribute;
    _rClothes = p.willingClothesDonate;
    _rMed = p.willingMedicineHelp;
    _rTransport = p.willingTransportHelp;
    _rShelter = p.willingShelterHelp;
    _rHasVehicle = p.hasVehicle;
    _rVehicleType = p.vehicleType == 'None' ? 'Two-Wheeler' : p.vehicleType;
    _rAvail = p.availabilityStatus;
    _rNotifyBlood = p.notifyBlood;
    _rNotifyFood = p.notifyFood;
    _rNotifyDrives = p.notifyDrives;
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    try {
      final pub = await Future.wait([
        widget.api.fetchVolunteerStats(),
        widget.api.fetchVolunteerRequests(type: _typeFilter, bloodGroup: _bloodFilter),
        widget.api.fetchVolunteerDirectory(bloodGroup: _dirBlood, role: _dirRole, availableOnly: false),
      ]);
      _stats = pub[0] as VolunteerStats;
      _requests = pub[1] as List<VolunteerRequest>;
      _directory = pub[2] as List<VolunteerProfile>;

      if (widget.store.isSignedIn) {
        final priv = await Future.wait([
          widget.api.fetchMyVolunteerProfile().catchError((_) => _myProfile),
          widget.api.fetchVolunteerNotifications().catchError((_) => _notifications),
        ]);
        _myProfile = priv[0] as VolunteerProfile?;
        _hydrateProfile(_myProfile);
        _notifications = priv[1] as List<VolunteerNotificationItem>;
      } else {
        _myProfile = null;
        _notifications = [];
      }
      widget.onStatsChanged?.call(_unreadCount, _stats.openRequests);
    } catch (e) {
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _requireSignIn() {
    if (widget.store.isSignedIn) return true;
    _toast('Sign in to register your blood group, get alerts & join drives.');
    widget.onSwitchDestination(AppDestination.account);
    return false;
  }

  Future<void> _saveProfile() async {
    if (!_requireSignIn()) return;
    if (_rName.text.trim().isEmpty || _rCity.text.trim().isEmpty) {
      _toast('Please enter your name and city.');
      return;
    }
    setState(() => _savingProfile = true);
    try {
      final saved = await widget.api.saveMyVolunteerProfile({
        'fullName': _rName.text.trim(),
        'phone': _rPhone.text.trim(),
        'city': _rCity.text.trim(),
        'area': _rArea.text.trim(),
        'bloodGroup': _rBlood,
        'willingBloodDonate': _rWillingBlood,
        'lastBloodDonationDate': _rLastDate.text.trim(),
        'age': int.tryParse(_rAge.text.trim()),
        'weightKg': int.tryParse(_rWeight.text.trim()),
        'willingFoodDonate': _rFoodDonate,
        'willingFoodDistribute': _rFoodDistribute,
        'willingClothesDonate': _rClothes,
        'willingMedicineHelp': _rMed,
        'willingTransportHelp': _rTransport,
        'willingShelterHelp': _rShelter,
        'hasVehicle': _rHasVehicle,
        'vehicleType': _rHasVehicle ? _rVehicleType : 'None',
        'availabilityStatus': _rAvail,
        'notifyBlood': _rNotifyBlood,
        'notifyFood': _rNotifyFood,
        'notifyDrives': _rNotifyDrives,
        'bio': _rBio.text.trim(),
      });
      _myProfile = saved;
      _toast('Donor & helper profile saved! Matching alerts are active.');
      setState(() => _subTab = 1);
      await _loadAll();
    } catch (e) {
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _savingProfile = false);
    }
  }

  Future<void> _postNeed() async {
    if (!_requireSignIn()) return;
    if (_nTitle.text.trim().isEmpty || _nCity.text.trim().isEmpty) {
      _toast('Please enter a title and city.');
      return;
    }
    setState(() => _posting = true);
    try {
      final img = _nType == 'blood'
          ? '/assets/volunteer/blood-drive.jpg'
          : _nType.startsWith('food')
              ? '/assets/volunteer/food-share.jpg'
              : '/assets/volunteer/community-help.jpg';
      final created = await widget.api.createVolunteerRequest({
        'requestType': _nType,
        'title': _nTitle.text.trim(),
        'description': _nDesc.text.trim().isNotEmpty ? _nDesc.text.trim() : _nTitle.text.trim(),
        'creatorName': _myProfile?.fullName ?? widget.store.profile?.displayName ?? 'Community Member',
        'contactPhone': _nPhone.text.trim().isNotEmpty ? _nPhone.text.trim() : (_myProfile?.phone ?? ''),
        'urgency': _nUrgency,
        'city': _nCity.text.trim(),
        'area': _nArea.text.trim(),
        'bloodGroupNeeded': _nType == 'blood' ? _nBlood : '',
        'unitsNeeded': _nType == 'blood' ? (int.tryParse(_nUnits.text.trim()) ?? 1) : 0,
        'hospitalName': _nType == 'blood' ? _nHospital.text.trim() : '',
        'foodType': _nType.startsWith('food') ? _nFoodType : '',
        'dietaryType': _nType.startsWith('food') ? _nDiet : '',
        'mealsCount': _nType.startsWith('food') ? (int.tryParse(_nMeals.text.trim()) ?? 0) : 0,
        'quantityLabel': _nType.startsWith('food') ? '${_nMeals.text.trim()} Meals' : '',
        'needsDistributionHelpers': true,
        'helpersNeeded': int.tryParse(_nHelpers.text.trim()) ?? 2,
        'eventDate': DateTime.now().toIso8601String().substring(0, 10),
        'imageUrl': img,
      });
      _nTitle.clear();
      _nDesc.clear();
      _nHospital.clear();
      _toast(created.notifiedCount > 0
          ? 'Posted! Alerted ${created.notifiedCount} available matching helper(s).'
          : 'Posted live on Volunteer & Care Hub!');
      setState(() => _subTab = 0);
      await _loadAll();
    } catch (e) {
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _posting = false);
    }
  }

  Future<void> _joinDialog(VolunteerRequest req) async {
    if (!_requireSignIn()) return;
    final noteCtrl = TextEditingController(
      text: req.requestType == 'blood'
          ? 'I am ready to donate blood.'
          : 'Available to help pack and distribute!',
    );
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(req.requestType == 'blood' ? 'Confirm Blood Donation' : 'Join as Helper'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(req.title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
            const SizedBox(height: 10),
            TextField(
              controller: noteCtrl,
              maxLines: 2,
              decoration: const InputDecoration(labelText: 'How can you help?', border: OutlineInputBorder(), isDense: true),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: _rose),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Join Now'),
          ),
        ],
      ),
    );
    if (ok == true) {
      try {
        await widget.api.joinVolunteerRequest(
          req.requestId,
          volunteerName: _myProfile?.fullName ?? widget.store.profile?.displayName ?? 'Volunteer',
          volunteerPhone: _myProfile?.phone ?? '',
          volunteerBloodGroup: _myProfile?.bloodGroup ?? '',
          roleNote: noteCtrl.text.trim(),
        );
        _toast('Thank you for joining!');
        await _loadAll();
      } catch (e) {
        _toast(e.toString());
      }
    }
    noteCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: _roseDark),
      child: Scaffold(
        backgroundColor: DZoneTheme.cream,
        appBar: AppBar(
          backgroundColor: _roseDark,
          foregroundColor: Colors.white,
          elevation: 0,
          titleSpacing: 14,
          title: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Volunteer & Care', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              Text(
                'Blood Donors, Food & Helpers · Separate Hub',
                style: TextStyle(fontSize: 10.5, color: Color(0xFFFECDD3)),
              ),
            ],
          ),
          actions: [
            IconButton(
              tooltip: 'Switch Screen',
              onPressed: () => QuickTileSwitcher.show(
                context,
                current: AppDestination.volunteer,
                onSelect: widget.onSwitchDestination,
                bagCount: widget.store.bagCount,
                volunteerBadge: _unreadCount,
              ),
              icon: const Icon(Icons.apps_rounded),
            ),
            IconButton(onPressed: _loadAll, icon: const Icon(Icons.refresh_rounded)),
          ],
        ),
        body: Column(
          children: [
            Container(
              color: Colors.white,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _VolPill(label: 'Drives', icon: Icons.volunteer_activism_rounded, active: _subTab == 0, badge: _requests.length, onTap: () => setState(() => _subTab = 0)),
                    _VolPill(
                      label: 'Alerts',
                      icon: Icons.notifications_active_outlined,
                      active: _subTab == 1,
                      badge: _unreadCount,
                      alertStyle: true,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 1);
                      },
                    ),
                    _VolPill(
                      label: 'Register',
                      icon: Icons.bloodtype_outlined,
                      active: _subTab == 2,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 2);
                      },
                    ),
                    _VolPill(
                      label: 'Post Need',
                      icon: Icons.add_circle_outline_rounded,
                      active: _subTab == 3,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 3);
                      },
                    ),
                    _VolPill(label: 'Donors', icon: Icons.groups_outlined, active: _subTab == 4, badge: _directory.length, onTap: () => setState(() => _subTab = 4)),
                  ],
                ),
              ),
            ),
            const Divider(height: 1, color: DZoneTheme.border),
            Expanded(
              child: _subTab == 0
                  ? _buildDrives()
                  : _subTab == 1
                      ? _buildAlerts()
                      : _subTab == 2
                          ? _buildRegister()
                          : _subTab == 3
                              ? _buildPostNeed()
                              : _buildDirectory(),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDrives() {
    return RefreshIndicator(
      color: _rose,
      onRefresh: _loadAll,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 32),
        children: [
          // Stats + quick availability
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [_roseDark, _rose, Color(0xFFBE123C)]),
              borderRadius: BorderRadius.circular(18),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    _VolStat('${_stats.bloodDonors}', 'Blood Donors'),
                    _VolStat('${_stats.foodHelpers}', 'Food Helpers'),
                    _VolStat('${_stats.mealsShared}', 'Meals Shared'),
                    _VolStat('${_stats.openRequests}', 'Open Drives'),
                  ],
                ),
                if (widget.store.isSignedIn && _myProfile != null) ...[
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (final st in [('available', 'Available'), ('weekends', 'Weekends'), ('busy', 'Busy')])
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          child: ChoiceChip(
                            label: Text(st.$2, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: _myProfile!.availabilityStatus == st.$1 ? DZoneTheme.ink : Colors.white)),
                            selected: _myProfile!.availabilityStatus == st.$1,
                            selectedColor: const Color(0xFF34D399),
                            backgroundColor: Colors.white24,
                            onSelected: (_) async {
                              await widget.api.updateVolunteerAvailability(st.$1);
                              _toast('Availability set to ${st.$2}');
                              await _loadAll();
                            },
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          // 4 Distinct Cause Tiles
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 2,
            crossAxisSpacing: 8,
            mainAxisSpacing: 8,
            childAspectRatio: 2.3,
            children: [
              _causeTile('Blood Donation', '${_stats.criticalBloodRequests} Urgent', Icons.bloodtype_rounded, const Color(0xFFBE123C), const Color(0xFFFFF1F2), 'blood'),
              _causeTile('Donate Food', 'Zero Waste', Icons.restaurant_rounded, const Color(0xFFC2410C), const Color(0xFFFFF7ED), 'food_donation'),
              _causeTile('Food Helpers', '${_stats.foodHelpers} Ready', Icons.volunteer_activism_rounded, const Color(0xFF047857), const Color(0xFFECFDF5), 'food_distribution'),
              _causeTile('Clothes & Relief', 'Open Drives', Icons.checkroom_rounded, const Color(0xFF0369A1), const Color(0xFFF0F9FF), 'clothes'),
            ],
          ),
          const SizedBox(height: 10),
          // Blood group filter strip
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: ['ALL', ...kBloodGroups].map((bg) {
                final active = _bloodFilter == bg;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(bg == 'ALL' ? 'All Groups' : bg, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: active ? Colors.white : _rose)),
                    selected: active,
                    selectedColor: _rose,
                    backgroundColor: Colors.white,
                    onSelected: (_) {
                      setState(() => _bloodFilter = bg);
                      _loadAll();
                    },
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 8),
          if (_loading)
            const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator(color: _rose)))
          else if (_requests.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('No active drives match this filter.', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
            )
          else
            ..._requests.map(_buildRequestCard),
        ],
      ),
    );
  }

  Widget _causeTile(String title, String badge, IconData icon, Color color, Color bg, String typeKey) {
    final active = _typeFilter == typeKey;
    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () {
          setState(() => _typeFilter = active ? 'all' : typeKey);
          _loadAll();
        },
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: active ? color : color.withValues(alpha: 0.25), width: active ? 2 : 1),
          ),
          child: Row(
            children: [
              CircleAvatar(radius: 17, backgroundColor: color, child: Icon(icon, color: Colors.white, size: 18)),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                    Text(badge, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: color)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildRequestCard(VolunteerRequest req) {
    final isCreator = widget.store.isSignedIn && widget.store.user!.uid == req.creatorId;
    final compatible = req.requestType == 'blood' &&
        (_myProfile?.willingBloodDonate ?? false) &&
        canDonateBloodTo(_myProfile?.bloodGroup, req.bloodGroupNeeded);
    final pct = (req.helpersJoined / (req.helpersNeeded <= 0 ? 1 : req.helpersNeeded)).clamp(0.0, 1.0);

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: Colors.white,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: Color(0xFFFECDD3))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 126,
            width: double.infinity,
            child: Stack(
              fit: StackFit.expand,
              children: [
                DZoneImage(imageUrl: req.imageUrl, baseUrl: widget.store.api.baseUrl, fit: BoxFit.cover),
                Container(decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.transparent, Color(0x99000000)]))),
                Positioned(
                  top: 8,
                  left: 8,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: req.urgency == 'critical' ? Colors.red : Colors.white, borderRadius: BorderRadius.circular(99)),
                    child: Text(
                      req.urgency == 'critical' ? 'CRITICAL SOS' : req.requestType.replaceAll('_', ' ').toUpperCase(),
                      style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: req.urgency == 'critical' ? Colors.white : _rose),
                    ),
                  ),
                ),
                if (req.bloodGroupNeeded.isNotEmpty)
                  Positioned(
                    bottom: 8,
                    right: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(color: const Color(0xFFBE123C), borderRadius: BorderRadius.circular(10)),
                      child: Text(req.bloodGroupNeeded, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 15)),
                    ),
                  )
                else if (req.quantityLabel.isNotEmpty)
                  Positioned(
                    bottom: 8,
                    right: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(8)),
                      child: Text(req.quantityLabel, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11)),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (compatible)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Chip(
                      visualDensity: VisualDensity.compact,
                      backgroundColor: const Color(0xFFECFDF5),
                      avatar: const Icon(Icons.check_circle_rounded, color: Color(0xFF047857), size: 15),
                      label: Text('Your ${_myProfile!.bloodGroup} blood matches!', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: Color(0xFF047857))),
                    ),
                  ),
                Text(req.title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                const SizedBox(height: 4),
                Text(req.description, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                const SizedBox(height: 8),
                Row(
                  children: [
                    const Icon(Icons.location_on_outlined, size: 14, color: _rose),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        [req.hospitalName, req.area, req.city].where((s) => s.isNotEmpty).join(', '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted),
                      ),
                    ),
                  ],
                ),
                if (req.notifiedCount > 0)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text('${req.notifiedCount} available helper(s) alerted', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF047857))),
                  ),
                const SizedBox(height: 8),
                LinearProgressIndicator(value: pct, minHeight: 7, borderRadius: BorderRadius.circular(99), backgroundColor: const Color(0xFFF3ECE2), color: _rose),
                const SizedBox(height: 4),
                Text('${req.helpersJoined} of ${req.helpersNeeded} joined', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
                const SizedBox(height: 10),
                SizedBox(
                  width: double.infinity,
                  child: isCreator
                      ? FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: const Color(0xFF047857)),
                          onPressed: () async {
                            await widget.api.updateVolunteerRequestStatus(req.requestId, 'fulfilled');
                            _toast('Marked fulfilled! Credits awarded to helpers.');
                            await _loadAll();
                          },
                          child: const Text('Mark Fulfilled'),
                        )
                      : req.hasJoined
                          ? OutlinedButton.icon(
                              onPressed: () async {
                                await widget.api.withdrawVolunteerRequest(req.requestId);
                                _toast('Withdrew from request.');
                                await _loadAll();
                              },
                              icon: const Icon(Icons.check_circle_rounded, color: Color(0xFF047857), size: 18),
                              label: const Text('Joined (Tap to Leave)'),
                            )
                          : FilledButton.icon(
                              style: FilledButton.styleFrom(backgroundColor: _rose),
                              onPressed: () => _joinDialog(req),
                              icon: const Icon(Icons.volunteer_activism_rounded, size: 18),
                              label: Text(req.requestType == 'blood' ? 'I Can Donate' : 'I Can Help / Join', style: const TextStyle(fontWeight: FontWeight.w800)),
                            ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAlerts() {
    return RefreshIndicator(
      color: _rose,
      onRefresh: _loadAll,
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Alerts Inbox ($_unreadCount unread)', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              if (_unreadCount > 0)
                TextButton(
                  onPressed: () async {
                    await widget.api.markAllVolunteerNotificationsRead();
                    _loadAll();
                  },
                  child: const Text('Mark All Read'),
                ),
            ],
          ),
          if (_myProfile == null)
            Card(
              color: const Color(0xFFFFFBEB),
              child: ListTile(
                title: const Text('Register your blood group & roles', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                subtitle: const Text('So urgent blood & food distribution alerts reach you when available.', style: TextStyle(fontSize: 11.5)),
                trailing: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: Colors.amber.shade800),
                  onPressed: () => setState(() => _subTab = 2),
                  child: const Text('Register'),
                ),
              ),
            ),
          if (_notifications.isEmpty)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Text('No alerts yet. Keep availability set to Available Now!', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
            )
          else
            ..._notifications.map((n) => Card(
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                    side: BorderSide(color: n.status == 'unread' ? _rose : DZoneTheme.border, width: n.status == 'unread' ? 1.5 : 1),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          children: [
                            if (n.bloodGroupNeeded.isNotEmpty)
                              Chip(visualDensity: VisualDensity.compact, backgroundColor: const Color(0xFFFFF1F2), label: Text(n.bloodGroupNeeded, style: const TextStyle(fontWeight: FontWeight.w800, color: _rose, fontSize: 10.5))),
                            Chip(visualDensity: VisualDensity.compact, backgroundColor: const Color(0xFFECFDF5), label: Text(n.matchReason, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Color(0xFF047857)))),
                          ],
                        ),
                        Text(n.title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                        const SizedBox(height: 3),
                        Text(n.message, style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                        if (n.status != 'joined' && n.status != 'declined') ...[
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: _rose),
                                onPressed: () async {
                                  await widget.api.joinVolunteerRequest(
                                    n.requestId,
                                    volunteerName: _myProfile?.fullName ?? 'Volunteer',
                                    volunteerPhone: _myProfile?.phone ?? '',
                                    volunteerBloodGroup: _myProfile?.bloodGroup ?? '',
                                    roleNote: 'Joining from alert!',
                                  );
                                  _toast('Joined! Thank you for helping.');
                                  await _loadAll();
                                },
                                child: const Text('Join / Help', style: TextStyle(fontSize: 12)),
                              ),
                              const SizedBox(width: 8),
                              OutlinedButton(
                                onPressed: () async {
                                  await widget.api.updateNotificationStatus(n.notificationId, 'declined');
                                  await _loadAll();
                                },
                                child: const Text('Not Available', style: TextStyle(fontSize: 12)),
                              ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                )),
        ],
      ),
    );
  }

  Widget _buildRegister() {
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 36),
      children: [
        const Text('Donor & Helper Registration', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const Text('Register your blood group & food distribution availability to get matched alerts.', style: TextStyle(fontSize: 12, color: DZoneTheme.muted)),
        const SizedBox(height: 12),
        TextField(controller: _rName, decoration: const InputDecoration(labelText: 'Full Name *', border: OutlineInputBorder(), isDense: true)),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(child: TextField(controller: _rPhone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone *', border: OutlineInputBorder(), isDense: true))),
            const SizedBox(width: 10),
            Expanded(child: TextField(controller: _rCity, decoration: const InputDecoration(labelText: 'City *', border: OutlineInputBorder(), isDense: true))),
          ],
        ),
        const SizedBox(height: 10),
        TextField(controller: _rArea, decoration: const InputDecoration(labelText: 'Area / Locality', border: OutlineInputBorder(), isDense: true)),
        const SizedBox(height: 12),
        const Text('Blood Group', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: _rose)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: kBloodGroups.map((bg) {
            final sel = _rBlood == bg;
            return ChoiceChip(
              label: Text(bg, style: TextStyle(fontWeight: FontWeight.w800, color: sel ? Colors.white : _rose)),
              selected: sel,
              selectedColor: _rose,
              backgroundColor: const Color(0xFFFFF1F2),
              onSelected: (_) => setState(() => _rBlood = bg),
            );
          }).toList(),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Willing to Donate Blood', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
          value: _rWillingBlood,
          activeColor: _rose,
          onChanged: (v) => setState(() => _rWillingBlood = v),
        ),
        Row(
          children: [
            Expanded(child: TextField(controller: _rAge, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Age (18-65)', border: OutlineInputBorder(), isDense: true))),
            const SizedBox(width: 10),
            Expanded(child: TextField(controller: _rWeight, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Weight (kg)', border: OutlineInputBorder(), isDense: true))),
          ],
        ),
        const SizedBox(height: 12),
        const Text('Helping Roles', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
        CheckboxListTile(contentPadding: EdgeInsets.zero, dense: true, title: const Text('Giving / Donating Food'), value: _rFoodDonate, activeColor: const Color(0xFF047857), onChanged: (v) => setState(() => _rFoodDonate = v ?? false)),
        CheckboxListTile(contentPadding: EdgeInsets.zero, dense: true, title: const Text('Food Distribution Helper'), value: _rFoodDistribute, activeColor: const Color(0xFF047857), onChanged: (v) => setState(() => _rFoodDistribute = v ?? false)),
        CheckboxListTile(contentPadding: EdgeInsets.zero, dense: true, title: const Text('Clothes & Blankets'), value: _rClothes, activeColor: const Color(0xFF047857), onChanged: (v) => setState(() => _rClothes = v ?? false)),
        CheckboxListTile(contentPadding: EdgeInsets.zero, dense: true, title: const Text('Medical / First-Aid Help'), value: _rMed, activeColor: const Color(0xFF047857), onChanged: (v) => setState(() => _rMed = v ?? false)),
        CheckboxListTile(contentPadding: EdgeInsets.zero, dense: true, title: const Text('Transport / Pickup Helper'), value: _rTransport, activeColor: const Color(0xFF047857), onChanged: (v) => setState(() => _rTransport = v ?? false)),
        CheckboxListTile(contentPadding: EdgeInsets.zero, dense: true, title: const Text('Shelter & Community Care'), value: _rShelter, activeColor: const Color(0xFF047857), onChanged: (v) => setState(() => _rShelter = v ?? false)),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('I have a vehicle for pickups'),
          value: _rHasVehicle,
          onChanged: (v) => setState(() => _rHasVehicle = v),
        ),
        if (_rHasVehicle)
          DropdownButtonFormField<String>(
            value: _rVehicleType,
            decoration: const InputDecoration(labelText: 'Vehicle Type', border: OutlineInputBorder(), isDense: true),
            items: const ['Two-Wheeler', 'Car', 'Van/Auto'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
            onChanged: (v) => setState(() => _rVehicleType = v ?? _rVehicleType),
          ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          value: _rAvail,
          decoration: const InputDecoration(labelText: 'Availability Status', border: OutlineInputBorder(), isDense: true),
          items: const [
            DropdownMenuItem(value: 'available', child: Text('Available Now (Instant Alerts)')),
            DropdownMenuItem(value: 'weekends', child: Text('Weekends Only')),
            DropdownMenuItem(value: 'busy', child: Text('Busy / Pause Alerts')),
          ],
          onChanged: (v) => setState(() => _rAvail = v ?? _rAvail),
        ),
        const SizedBox(height: 10),
        TextField(controller: _rBio, maxLines: 2, decoration: const InputDecoration(labelText: 'Short Note (Optional)', border: OutlineInputBorder(), isDense: true)),
        const SizedBox(height: 14),
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: _rose, padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: _savingProfile ? null : _saveProfile,
          icon: const Icon(Icons.verified_user_rounded),
          label: Text(_savingProfile ? 'Saving...' : 'Save Profile & Enable Alerts', style: const TextStyle(fontWeight: FontWeight.w800)),
        ),
      ],
    );
  }

  Widget _buildPostNeed() {
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 36),
      children: [
        const Text('Post Need or Share Food', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const Text('Matching available volunteers in the same city get notified instantly.', style: TextStyle(fontSize: 12, color: DZoneTheme.muted)),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: _nType,
          decoration: const InputDecoration(labelText: 'Request / Drive Type', border: OutlineInputBorder(), isDense: true),
          items: const [
            DropdownMenuItem(value: 'blood', child: Text('Blood Donation SOS')),
            DropdownMenuItem(value: 'food_donation', child: Text('Donate Surplus Food')),
            DropdownMenuItem(value: 'food_distribution', child: Text('Food Distribution Drive')),
            DropdownMenuItem(value: 'clothes', child: Text('Clothes & Blankets Drive')),
            DropdownMenuItem(value: 'medical_aid', child: Text('Medical & First-Aid')),
            DropdownMenuItem(value: 'shelter_drive', child: Text('Shelter & Relief Help')),
          ],
          onChanged: (v) => setState(() => _nType = v ?? _nType),
        ),
        const SizedBox(height: 10),
        TextField(controller: _nTitle, decoration: const InputDecoration(labelText: 'Title *', border: OutlineInputBorder(), isDense: true)),
        const SizedBox(height: 10),
        if (_nType == 'blood') ...[
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  value: _nBlood,
                  decoration: const InputDecoration(labelText: 'Blood Group', border: OutlineInputBorder(), isDense: true),
                  items: kBloodGroups.map((bg) => DropdownMenuItem(value: bg, child: Text(bg))).toList(),
                  onChanged: (v) => setState(() => _nBlood = v ?? _nBlood),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(child: TextField(controller: _nUnits, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Units', border: OutlineInputBorder(), isDense: true))),
            ],
          ),
          const SizedBox(height: 10),
          TextField(controller: _nHospital, decoration: const InputDecoration(labelText: 'Hospital Name', border: OutlineInputBorder(), isDense: true)),
          const SizedBox(height: 10),
        ] else if (_nType.startsWith('food')) ...[
          Row(
            children: [
              Expanded(child: TextField(controller: _nMeals, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Meals Count', border: OutlineInputBorder(), isDense: true))),
              const SizedBox(width: 10),
              Expanded(
                child: DropdownButtonFormField<String>(
                  value: _nDiet,
                  decoration: const InputDecoration(labelText: 'Diet', border: OutlineInputBorder(), isDense: true),
                  items: const ['Pure Veg', 'Non-Veg', 'Both'].map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
                  onChanged: (v) => setState(() => _nDiet = v ?? _nDiet),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
        ],
        Row(
          children: [
            Expanded(child: TextField(controller: _nCity, decoration: const InputDecoration(labelText: 'City *', border: OutlineInputBorder(), isDense: true))),
            const SizedBox(width: 10),
            Expanded(child: TextField(controller: _nArea, decoration: const InputDecoration(labelText: 'Area', border: OutlineInputBorder(), isDense: true))),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                value: _nUrgency,
                decoration: const InputDecoration(labelText: 'Urgency', border: OutlineInputBorder(), isDense: true),
                items: const [
                  DropdownMenuItem(value: 'critical', child: Text('Critical SOS')),
                  DropdownMenuItem(value: 'urgent', child: Text('Urgent (Today)')),
                  DropdownMenuItem(value: 'normal', child: Text('Scheduled Drive')),
                ],
                onChanged: (v) => setState(() => _nUrgency = v ?? _nUrgency),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(child: TextField(controller: _nHelpers, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Helpers Needed', border: OutlineInputBorder(), isDense: true))),
          ],
        ),
        const SizedBox(height: 10),
        TextField(controller: _nPhone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Contact Phone', border: OutlineInputBorder(), isDense: true)),
        const SizedBox(height: 10),
        TextField(controller: _nDesc, maxLines: 3, decoration: const InputDecoration(labelText: 'Details / Pickup Instructions', border: OutlineInputBorder(), isDense: true)),
        const SizedBox(height: 14),
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: _rose, padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: _posting ? null : _postNeed,
          icon: const Icon(Icons.notifications_active_rounded),
          label: Text(_posting ? 'Broadcasting...' : 'Post & Notify Available Helpers', style: const TextStyle(fontWeight: FontWeight.w800)),
        ),
      ],
    );
  }

  Widget _buildDirectory() {
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: ['ALL', ...kBloodGroups].map((bg) {
              final active = _dirBlood == bg;
              return Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ChoiceChip(
                  label: Text(bg == 'ALL' ? 'All Donors' : 'For $bg', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: active ? Colors.white : _rose)),
                  selected: active,
                  selectedColor: _rose,
                  backgroundColor: Colors.white,
                  onSelected: (_) {
                    setState(() => _dirBlood = bg);
                    _loadAll();
                  },
                ),
              );
            }).toList(),
          ),
        ),
        const SizedBox(height: 8),
        ..._directory.map((v) => Card(
              color: Colors.white,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: DZoneTheme.border)),
              child: ListTile(
                leading: CircleAvatar(
                  backgroundColor: v.willingBloodDonate ? const Color(0xFFFFF1F2) : const Color(0xFFECFDF5),
                  child: Text(
                    v.willingBloodDonate && v.bloodGroup != 'Unknown' ? v.bloodGroup : 'V',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: v.willingBloodDonate ? _rose : const Color(0xFF047857)),
                  ),
                ),
                title: Text(v.fullName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                subtitle: Text(
                  '${v.area.isNotEmpty ? '${v.area}, ' : ''}${v.city} · ${v.availabilityStatus.toUpperCase()}${v.hasVehicle ? ' · ${v.vehicleType}' : ''}',
                  style: const TextStyle(fontSize: 11.5),
                ),
                trailing: Text('${v.completedHelpsCount}\nhelps', textAlign: TextAlign.center, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
              ),
            )),
      ],
    );
  }
}

class _VolPill extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final int badge;
  final bool alertStyle;
  final VoidCallback onTap;

  const _VolPill({required this.label, required this.icon, required this.active, this.badge = 0, this.alertStyle = false, required this.onTap});

  @override
  Widget build(BuildContext context) {
    const color = Color(0xFF9F1239);
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: Material(
        color: active ? color : DZoneTheme.cream,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 15, color: active ? Colors.white : DZoneTheme.ink),
                const SizedBox(width: 5),
                Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: active ? Colors.white : DZoneTheme.ink)),
                if (badge > 0) ...[
                  const SizedBox(width: 5),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                    decoration: BoxDecoration(color: active ? Colors.white : (alertStyle ? Colors.red : color), borderRadius: BorderRadius.circular(99)),
                    child: Text('$badge', style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: active ? color : Colors.white)),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _VolStat extends StatelessWidget {
  final String value;
  final String label;

  const _VolStat(this.value, this.label);

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(value, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
        Text(label, style: const TextStyle(color: Color(0xFFFECDD3), fontSize: 10)),
      ],
    );
  }
}
