import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/community_models.dart';
import '../services/app_store.dart';
import '../services/community_api.dart';
import '../services/media_helper.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';
import '../widgets/quick_tile_switcher.dart';

class ReuseMarketScreen extends StatefulWidget {
  final AppStore store;
  final CommunityApi api;
  final void Function(AppDestination dest) onSwitchDestination;
  final void Function(int badgeCount, int totalActiveAds)? onStatsChanged;

  const ReuseMarketScreen({
    super.key,
    required this.store,
    required this.api,
    required this.onSwitchDestination,
    this.onStatsChanged,
  });

  @override
  State<ReuseMarketScreen> createState() => _ReuseMarketScreenState();
}

class _ReuseMarketScreenState extends State<ReuseMarketScreen> {
  static const Color _teal = Color(0xFF0F766E);
  static const Color _tealDark = Color(0xFF115E59);

  int _subTab = 0; // 0=Browse, 1=Post, 2=Chats, 3=My Ads, 4=Saved
  bool _loading = true;
  ReuseStats _stats = const ReuseStats();
  List<ReuseListing> _listings = [];
  List<ReuseListing> _myAds = [];
  List<ReuseListing> _myPurchases = [];
  List<ReuseListing> _saved = [];
  List<ReuseThread> _threads = [];

  // Filters
  final _searchCtrl = TextEditingController();
  String _category = 'All';
  String _city = 'All';
  String _condition = 'All';
  bool _freeOnly = false;
  bool _negotiableOnly = false;
  String _sort = 'newest';

  // Post Ad form
  String _pCat = kReuseCategories[1];
  String _pCond = 'Gently Used';
  final _pTitle = TextEditingController();
  final _pBrand = TextEditingController();
  final _pAge = TextEditingController();
  final _pDesc = TextEditingController();
  final _pPrice = TextEditingController();
  final _pCity = TextEditingController();
  final _pArea = TextEditingController();
  final _pPhone = TextEditingController();
  bool _pBill = false;
  bool _pBox = false;
  bool _pWarranty = false;
  bool _pNeg = true;
  bool _pFree = false;
  bool _pHidePhone = false;
  List<String> _pImages = [];
  bool _uploadingImg = false;
  bool _publishing = false;

  @override
  void initState() {
    super.initState();
    _pCity.text = widget.store.location.city.isNotEmpty ? widget.store.location.city : 'Hyderabad';
    _pPhone.text = widget.store.profile?.phone ?? '';
    _loadAll();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _pTitle.dispose();
    _pBrand.dispose();
    _pAge.dispose();
    _pDesc.dispose();
    _pPrice.dispose();
    _pCity.dispose();
    _pArea.dispose();
    _pPhone.dispose();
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

  int get _unreadBadge => _threads.fold(0, (s, t) => s + t.unreadCount + t.pendingOffers);

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        widget.api.fetchReuseStats(),
        widget.api.fetchReuseListings(
          q: _searchCtrl.text,
          category: _category,
          city: _city,
          condition: _condition,
          freeOnly: _freeOnly,
          negotiable: _negotiableOnly,
          sort: _sort,
        ),
      ]);
      _stats = results[0] as ReuseStats;
      _listings = results[1] as List<ReuseListing>;

      if (widget.store.isSignedIn) {
        final priv = await Future.wait([
          widget.api.fetchMyReuseAds().catchError((_) => _myAds),
          widget.api.fetchMyReusePurchases().catchError((_) => _myPurchases),
          widget.api.fetchReuseFavorites().catchError((_) => _saved),
          widget.api.fetchReuseThreads().catchError((_) => _threads),
        ]);
        _myAds = priv[0] as List<ReuseListing>;
        _myPurchases = priv[1] as List<ReuseListing>;
        _saved = priv[2] as List<ReuseListing>;
        _threads = priv[3] as List<ReuseThread>;
      } else {
        _myAds = [];
        _myPurchases = [];
        _saved = [];
        _threads = [];
      }
      widget.onStatsChanged?.call(_unreadBadge, _stats.activeAds);
    } catch (e) {
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _requireSignIn() {
    if (widget.store.isSignedIn) return true;
    _toast('Please sign in to post ads, chat, or save items.');
    widget.onSwitchDestination(AppDestination.account);
    return false;
  }

  Future<void> _toggleFav(ReuseListing ad) async {
    if (!_requireSignIn()) return;
    try {
      final res = await widget.api.toggleReuseFavorite(ad.listingId);
      final fav = res['favorited'] == true;
      final cnt = (res['favoritesCount'] is num) ? (res['favoritesCount'] as num).toInt() : ad.favoritesCount;
      setState(() {
        _listings = _listings
            .map((e) => e.listingId == ad.listingId ? e.copyWith(isFavorited: fav, favoritesCount: cnt) : e)
            .toList();
      });
      _toast(fav ? 'Saved to favourites' : 'Removed from favourites');
      final fList = await widget.api.fetchReuseFavorites().catchError((_) => _saved);
      if (mounted) setState(() => _saved = fList);
    } catch (e) {
      _toast(e.toString());
    }
  }

  Future<void> _pickAndUploadPhoto() async {
    if (!_requireSignIn()) return;
    if (_pImages.length >= 6) {
      _toast('Maximum 6 photos allowed per ad.');
      return;
    }
    final picked = await MediaHelper.pickImageDataUrl(context, maxWidth: 800, maxHeight: 800, imageQuality: 62);
    if (picked == null) return;
    setState(() => _uploadingImg = true);
    try {
      final ref = await widget.api.uploadReuseImage(
        dataUrl: picked.dataUrl,
        fileName: picked.fileName,
        mimeType: picked.mimeType,
      );
      if (ref.isNotEmpty) {
        setState(() => _pImages = [..._pImages, ref]);
        _toast('Photo attached!');
      }
    } catch (e) {
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _uploadingImg = false);
    }
  }

  Future<void> _publishAd() async {
    if (!_requireSignIn()) return;
    if (_pTitle.text.trim().isEmpty || _pCity.text.trim().isEmpty) {
      _toast('Please enter a title and city.');
      return;
    }
    setState(() => _publishing = true);
    try {
      final price = _pFree ? 0.0 : (double.tryParse(_pPrice.text.trim()) ?? 0.0);
      await widget.api.createReuseListing({
        'title': _pTitle.text.trim(),
        'category': _pCat,
        'brand': _pBrand.text.trim(),
        'conditionGrade': _pCond,
        'itemAge': _pAge.text.trim(),
        'hasBill': _pBill,
        'hasBox': _pBox,
        'hasWarranty': _pWarranty,
        'description': _pDesc.text.trim().isNotEmpty
            ? _pDesc.text.trim()
            : '$_pCond ${_pTitle.text.trim()} available for local pickup.',
        'price': price,
        'negotiable': !_pFree && _pNeg,
        'freeGiveaway': _pFree,
        'city': _pCity.text.trim(),
        'area': _pArea.text.trim(),
        'sellerName': widget.store.profile?.displayName ?? widget.store.user?.displayName ?? 'Member',
        'sellerPhone': _pPhone.text.trim(),
        'hidePhone': _pHidePhone,
        'imageUrls': _pImages,
        'imageUrl': _pImages.isNotEmpty ? _pImages.first : '',
      });
      _pTitle.clear();
      _pBrand.clear();
      _pAge.clear();
      _pDesc.clear();
      _pPrice.clear();
      _pArea.clear();
      setState(() {
        _pImages = [];
        _pFree = false;
        _pBill = false;
        _pBox = false;
        _pWarranty = false;
        _subTab = 3;
      });
      _toast('Your ad is now live on D-Zone ReUse!');
      await _loadAll();
    } catch (e) {
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _publishing = false);
    }
  }

  void _openDetail(ReuseListing ad) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _ReuseDetailSheet(
        listing: ad,
        store: widget.store,
        api: widget.api,
        onToggleFav: _toggleFav,
        onRequireSignIn: _requireSignIn,
        onToast: _toast,
        onOpenChat: (listing) async {
          Navigator.pop(context);
          if (!_requireSignIn()) return;
          final myUid = widget.store.user!.uid;
          try {
            await widget.api.sendReuseMessage(
              listing.listingId,
              senderName: widget.store.profile?.displayName ?? widget.store.user?.displayName ?? 'Buyer',
              messageType: 'text',
              text: 'Hi ${listing.sellerName}, is "${listing.title}" still available?',
            );
            await _loadAll();
            if (!mounted) return;
            _openThreadById('${listing.listingId}__$myUid', listing.sellerName, listing.title, listing.listingId, myUid, 'buyer', listing.status);
          } catch (e) {
            _toast(e.toString());
          }
        },
        onChanged: _loadAll,
      ),
    );
  }

  void _openThreadById(
    String threadId,
    String counterparty,
    String title,
    String listingId,
    String buyerId,
    String myRole,
    String listingStatus,
  ) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => _ReuseChatPage(
          threadId: threadId,
          counterparty: counterparty,
          listingTitle: title,
          listingId: listingId,
          buyerId: buyerId,
          myRole: myRole,
          listingStatus: listingStatus,
          store: widget.store,
          api: widget.api,
          onChanged: _loadAll,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final badge = _unreadBadge;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: _tealDark),
      child: Scaffold(
        backgroundColor: DZoneTheme.cream,
        appBar: AppBar(
          backgroundColor: _tealDark,
          foregroundColor: Colors.white,
          elevation: 0,
          titleSpacing: 14,
          title: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('D-Zone ReUse', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              Text(
                'Pre-Owned Buy & Sell · Separate from Cart',
                style: TextStyle(fontSize: 10.5, color: Color(0xFF99F6E4)),
              ),
            ],
          ),
          actions: [
            IconButton(
              tooltip: 'Switch Screen',
              onPressed: () => QuickTileSwitcher.show(
                context,
                current: AppDestination.reuse,
                onSelect: widget.onSwitchDestination,
                bagCount: widget.store.bagCount,
                reuseBadge: badge,
              ),
              icon: const Icon(Icons.apps_rounded),
            ),
            IconButton(
              tooltip: 'Refresh',
              onPressed: _loadAll,
              icon: const Icon(Icons.refresh_rounded),
            ),
          ],
        ),
        body: Column(
          children: [
            // Sub-navigation strip
            Container(
              color: Colors.white,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _SubPill(label: 'Browse', icon: Icons.search_rounded, active: _subTab == 0, color: _teal, onTap: () => setState(() => _subTab = 0)),
                    _SubPill(
                      label: 'Post Ad',
                      icon: Icons.add_circle_outline_rounded,
                      active: _subTab == 1,
                      color: _teal,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 1);
                      },
                    ),
                    _SubPill(
                      label: 'Chats',
                      icon: Icons.chat_bubble_outline_rounded,
                      badge: badge,
                      active: _subTab == 2,
                      color: _teal,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 2);
                      },
                    ),
                    _SubPill(
                      label: 'My Ads',
                      icon: Icons.inventory_2_outlined,
                      badge: _myAds.length,
                      active: _subTab == 3,
                      color: _teal,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 3);
                      },
                    ),
                    _SubPill(
                      label: 'Saved',
                      icon: Icons.favorite_border_rounded,
                      badge: _saved.length,
                      active: _subTab == 4,
                      color: _teal,
                      onTap: () {
                        if (_requireSignIn()) setState(() => _subTab = 4);
                      },
                    ),
                  ],
                ),
              ),
            ),
            const Divider(height: 1, color: DZoneTheme.border),
            Expanded(
              child: _subTab == 0
                  ? _buildBrowse()
                  : _subTab == 1
                      ? _buildPostForm()
                      : _subTab == 2
                          ? _buildChats()
                          : _subTab == 3
                              ? _buildMyAds()
                              : _buildSaved(),
            ),
          ],
        ),
        floatingActionButton: _subTab == 0
            ? FloatingActionButton.extended(
                heroTag: 'reuse_post_fab',
                backgroundColor: _teal,
                foregroundColor: Colors.white,
                onPressed: () {
                  if (_requireSignIn()) setState(() => _subTab = 1);
                },
                icon: const Icon(Icons.add_rounded),
                label: const Text('Sell Free', style: TextStyle(fontWeight: FontWeight.w800)),
              )
            : null,
      ),
    );
  }

  Widget _buildBrowse() {
    return RefreshIndicator(
      color: _teal,
      onRefresh: _loadAll,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Stats card
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(colors: [_teal, _tealDark]),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceAround,
                      children: [
                        _MiniStat(value: '${_stats.activeAds}', label: 'Active Ads'),
                        _MiniStat(value: '${_stats.reservedAds}', label: 'Reserved'),
                        _MiniStat(value: '${_stats.soldDeals}', label: 'Sold'),
                        _MiniStat(value: '${_stats.citiesCount}', label: 'Cities'),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  // Search + Filters
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _searchCtrl,
                          onSubmitted: (_) => _loadAll(),
                          decoration: InputDecoration(
                            hintText: 'Search phones, bikes, sofas, books...',
                            prefixIcon: const Icon(Icons.search_rounded, size: 20),
                            isDense: true,
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                              borderSide: const BorderSide(color: DZoneTheme.border),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                              borderSide: const BorderSide(color: DZoneTheme.border),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton.filledTonal(
                        style: IconButton.styleFrom(backgroundColor: Colors.white),
                        onPressed: _loadAll,
                        icon: const Icon(Icons.tune_rounded, color: _teal),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  // Category pills
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: ['All', ...kReuseCategories].map((c) {
                        final active = _category == c;
                        return Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: Text(c == 'All' ? 'All Items' : c.split(' ').first, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: active ? Colors.white : DZoneTheme.ink)),
                            selected: active,
                            selectedColor: _teal,
                            backgroundColor: Colors.white,
                            onSelected: (_) {
                              setState(() => _category = c);
                              _loadAll();
                            },
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  // Extra quick filter row
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        FilterChip(
                          label: const Text('Free Giveaways', style: TextStyle(fontSize: 11)),
                          selected: _freeOnly,
                          selectedColor: const Color(0xFFCCFBF1),
                          onSelected: (v) {
                            setState(() => _freeOnly = v);
                            _loadAll();
                          },
                        ),
                        const SizedBox(width: 6),
                        FilterChip(
                          label: const Text('Negotiable', style: TextStyle(fontSize: 11)),
                          selected: _negotiableOnly,
                          selectedColor: const Color(0xFFCCFBF1),
                          onSelected: (v) {
                            setState(() => _negotiableOnly = v);
                            _loadAll();
                          },
                        ),
                        const SizedBox(width: 6),
                        if (_stats.cities.isNotEmpty)
                          PopupMenuButton<String>(
                            onSelected: (v) {
                              setState(() => _city = v);
                              _loadAll();
                            },
                            itemBuilder: (_) => [
                              const PopupMenuItem(value: 'All', child: Text('All Cities')),
                              ..._stats.cities.map((c) => PopupMenuItem(value: c, child: Text(c))),
                            ],
                            child: Chip(
                              avatar: const Icon(Icons.location_on_outlined, size: 15, color: _teal),
                              label: Text(_city == 'All' ? 'City' : _city, style: const TextStyle(fontSize: 11)),
                              backgroundColor: Colors.white,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (_loading)
            const SliverFillRemaining(child: Center(child: CircularProgressIndicator(color: _teal)))
          else if (_listings.isEmpty)
            const SliverFillRemaining(
              child: Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('No pre-owned listings match your filter. Tap "Sell Free" to post the first one!', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(12, 4, 12, 92),
              sliver: SliverGrid(
                delegate: SliverChildBuilderDelegate(
                  (_, i) => _ReuseCard(
                    ad: _listings[i],
                    baseUrl: widget.store.api.baseUrl,
                    onTap: () => _openDetail(_listings[i]),
                    onFav: () => _toggleFav(_listings[i]),
                  ),
                  childCount: _listings.length,
                ),
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: MediaQuery.sizeOf(context).width >= 720 ? 3 : 2,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: 0.72,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildPostForm() {
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 36),
      children: [
        const Text('Post a Free Ad', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const Text('Zero commission · Direct chat & offers with nearby buyers', style: TextStyle(fontSize: 12, color: DZoneTheme.muted)),
        const SizedBox(height: 14),
        DropdownButtonFormField<String>(
          value: _pCat,
          decoration: const InputDecoration(labelText: 'Category', border: OutlineInputBorder(), isDense: true),
          items: kReuseCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
          onChanged: (v) => setState(() => _pCat = v ?? _pCat),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _pTitle,
          decoration: const InputDecoration(labelText: 'Ad Title *', hintText: 'e.g. iPhone 13 128GB Blue Mint Condition', border: OutlineInputBorder(), isDense: true),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _pBrand,
                decoration: const InputDecoration(labelText: 'Brand', border: OutlineInputBorder(), isDense: true),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DropdownButtonFormField<String>(
                value: _pCond,
                decoration: const InputDecoration(labelText: 'Condition', border: OutlineInputBorder(), isDense: true),
                items: kReuseConditions.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                onChanged: (v) => setState(() => _pCond = v ?? _pCond),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _pAge,
          decoration: const InputDecoration(labelText: 'Usage Age', hintText: 'e.g. 8 months old', border: OutlineInputBorder(), isDense: true),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            FilterChip(label: const Text('Bill'), selected: _pBill, onSelected: (v) => setState(() => _pBill = v)),
            FilterChip(label: const Text('Box'), selected: _pBox, onSelected: (v) => setState(() => _pBox = v)),
            FilterChip(label: const Text('Warranty'), selected: _pWarranty, onSelected: (v) => setState(() => _pWarranty = v)),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _pDesc,
          maxLines: 3,
          decoration: const InputDecoration(labelText: 'Description', hintText: 'Condition, accessories, defects if any...', border: OutlineInputBorder(), isDense: true),
        ),
        const SizedBox(height: 12),
        // Photos
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Photos (${_pImages.length}/6)', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
            TextButton.icon(
              onPressed: _uploadingImg ? null : _pickAndUploadPhoto,
              icon: _uploadingImg
                  ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.add_a_photo_rounded, size: 18),
              label: Text(_uploadingImg ? 'Uploading...' : 'Add Photo'),
            ),
          ],
        ),
        if (_pImages.isNotEmpty)
          SizedBox(
            height: 84,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _pImages.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, i) => Stack(
                children: [
                  DZoneImage(
                    imageUrl: _pImages[i],
                    baseUrl: widget.store.api.baseUrl,
                    width: 84,
                    height: 84,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  Positioned(
                    top: 2,
                    right: 2,
                    child: InkWell(
                      onTap: () => setState(() => _pImages = [..._pImages]..removeAt(i)),
                      child: Container(
                        padding: const EdgeInsets.all(3),
                        decoration: const BoxDecoration(color: Colors.black87, shape: BoxShape.circle),
                        child: const Icon(Icons.close, color: Colors.white, size: 14),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 10),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Free Giveaway (₹0)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
          subtitle: const Text('Give away books or essentials to someone in need', style: TextStyle(fontSize: 11.5)),
          value: _pFree,
          activeColor: _teal,
          onChanged: (v) => setState(() => _pFree = v),
        ),
        if (!_pFree)
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _pPrice,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Price (₹) *', border: OutlineInputBorder(), isDense: true),
                ),
              ),
              const SizedBox(width: 8),
              FilterChip(
                label: const Text('Negotiable'),
                selected: _pNeg,
                onSelected: (v) => setState(() => _pNeg = v),
              ),
            ],
          ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _pCity,
                decoration: const InputDecoration(labelText: 'City *', border: OutlineInputBorder(), isDense: true),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _pArea,
                decoration: const InputDecoration(labelText: 'Area / Locality', border: OutlineInputBorder(), isDense: true),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _pPhone,
          keyboardType: TextInputType.phone,
          decoration: const InputDecoration(labelText: 'Contact Phone (Optional)', border: OutlineInputBorder(), isDense: true),
        ),
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Hide phone number (chat only)', style: TextStyle(fontSize: 12.5)),
          value: _pHidePhone,
          activeColor: _teal,
          onChanged: (v) => setState(() => _pHidePhone = v ?? false),
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: _teal, padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: _publishing ? null : _publishAd,
          icon: _publishing
              ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
              : const Icon(Icons.check_circle_outline_rounded),
          label: Text(_publishing ? 'Publishing...' : 'Publish Free Ad', style: const TextStyle(fontWeight: FontWeight.w800)),
        ),
      ],
    );
  }

  Widget _buildChats() {
    if (_threads.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('No chats yet. Open any pre-owned item to message the seller or make an offer.', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
        ),
      );
    }
    return RefreshIndicator(
      color: _teal,
      onRefresh: _loadAll,
      child: ListView.separated(
        padding: const EdgeInsets.all(12),
        itemCount: _threads.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (_, i) {
          final t = _threads[i];
          final name = t.myRole == 'seller' ? t.buyerName : t.sellerName;
          final badge = t.unreadCount + t.pendingOffers;
          return Material(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            child: ListTile(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: DZoneTheme.border)),
              leading: DZoneImage(
                imageUrl: t.listingImage,
                baseUrl: widget.store.api.baseUrl,
                width: 48,
                height: 48,
                borderRadius: BorderRadius.circular(10),
              ),
              title: Text(name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
              subtitle: Text('${t.listingTitle}\n${t.lastMessage}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
              isThreeLine: true,
              trailing: badge > 0
                  ? CircleAvatar(radius: 11, backgroundColor: _teal, child: Text('$badge', style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w800)))
                  : Text(formatRelativeAgo(t.lastMessageAt), style: const TextStyle(fontSize: 10, color: DZoneTheme.muted)),
              onTap: () => _openThreadById(t.threadId, name, t.listingTitle, t.listingId, t.buyerId, t.myRole, t.listingStatus),
            ),
          );
        },
      ),
    );
  }

  Widget _buildMyAds() {
    return RefreshIndicator(
      color: _teal,
      onRefresh: _loadAll,
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          Text('My Posted Ads (${_myAds.length})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const SizedBox(height: 8),
          if (_myAds.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('You have not posted any pre-owned ads yet.', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
            )
          else
            ..._myAds.map((ad) => Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  color: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: DZoneTheme.border)),
                  child: Padding(
                    padding: const EdgeInsets.all(10),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            DZoneImage(imageUrl: ad.imageUrl, baseUrl: widget.store.api.baseUrl, width: 68, height: 68, borderRadius: BorderRadius.circular(10)),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(ad.status.toUpperCase(), style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: ad.status == 'sold' ? Colors.green.shade700 : _teal)),
                                  Text(ad.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                                  Text(ad.freeGiveaway ? 'FREE' : formatCommunityInr(ad.soldPrice ?? ad.price), style: const TextStyle(fontWeight: FontWeight.w800, color: _teal)),
                                  Text('${ad.viewsCount} views · ${ad.favoritesCount} saves', style: const TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          children: [
                            if (ad.status == 'active')
                              OutlinedButton.icon(
                                onPressed: () async {
                                  await widget.api.bumpReuseListing(ad.listingId);
                                  _toast('Ad bumped to top!');
                                  _loadAll();
                                },
                                icon: const Icon(Icons.arrow_upward_rounded, size: 15),
                                label: const Text('Bump', style: TextStyle(fontSize: 11.5)),
                              ),
                            if (ad.status != 'sold')
                              FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: _teal),
                                onPressed: () async {
                                  await widget.api.updateReuseStatus(ad.listingId, status: 'sold', soldPrice: ad.price);
                                  _toast('Marked as sold!');
                                  _loadAll();
                                },
                                child: const Text('Mark Sold', style: TextStyle(fontSize: 11.5)),
                              ),
                            TextButton(
                              onPressed: () async {
                                await widget.api.deleteReuseListing(ad.listingId);
                                _toast('Ad removed.');
                                _loadAll();
                              },
                              child: const Text('Delete', style: TextStyle(color: Colors.red, fontSize: 11.5)),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                )),
          if (_myPurchases.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text('Completed Purchases (${_myPurchases.length})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const SizedBox(height: 8),
            ..._myPurchases.map((ad) => Card(
                  color: const Color(0xFFECFDF5),
                  child: ListTile(
                    leading: DZoneImage(imageUrl: ad.imageUrl, baseUrl: widget.store.api.baseUrl, width: 48, height: 48, borderRadius: BorderRadius.circular(8)),
                    title: Text(ad.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                    subtitle: Text('Seller: ${ad.sellerName} · ${ad.freeGiveaway ? 'FREE' : formatCommunityInr(ad.soldPrice ?? ad.price)}'),
                  ),
                )),
          ],
        ],
      ),
    );
  }

  Widget _buildSaved() {
    if (_saved.isEmpty) {
      return const Center(child: Text('No saved ads yet.', style: TextStyle(color: DZoneTheme.muted)));
    }
    return GridView.builder(
      padding: const EdgeInsets.all(12),
      itemCount: _saved.length,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 10, mainAxisSpacing: 10, childAspectRatio: 0.72),
      itemBuilder: (_, i) => _ReuseCard(
        ad: _saved[i],
        baseUrl: widget.store.api.baseUrl,
        onTap: () => _openDetail(_saved[i]),
        onFav: () => _toggleFav(_saved[i]),
      ),
    );
  }
}

class _ReuseCard extends StatelessWidget {
  final ReuseListing ad;
  final String baseUrl;
  final VoidCallback onTap;
  final VoidCallback onFav;

  const _ReuseCard({required this.ad, required this.baseUrl, required this.onTap, required this.onFav});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: DZoneTheme.border),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                flex: 6,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    DZoneImage(imageUrl: ad.imageUrl, baseUrl: baseUrl, fit: BoxFit.cover),
                    if (ad.isFeatured || ad.freeGiveaway)
                      Positioned(
                        top: 8,
                        left: 8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                          decoration: BoxDecoration(
                            color: ad.freeGiveaway ? const Color(0xFF0F766E) : Colors.amber,
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            ad.freeGiveaway ? 'FREE' : 'FEATURED',
                            style: TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: ad.freeGiveaway ? Colors.white : DZoneTheme.ink),
                          ),
                        ),
                      ),
                    Positioned(
                      top: 6,
                      right: 6,
                      child: InkWell(
                        onTap: onFav,
                        child: CircleAvatar(
                          radius: 15,
                          backgroundColor: Colors.white.withValues(alpha: 0.92),
                          child: Icon(
                            ad.isFavorited ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                            size: 16,
                            color: ad.isFavorited ? Colors.red : DZoneTheme.muted,
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      bottom: 6,
                      left: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(color: const Color(0xAA000000), borderRadius: BorderRadius.circular(5)),
                        child: Text(ad.conditionGrade, style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700)),
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                flex: 4,
                child: Padding(
                  padding: const EdgeInsets.all(9),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            ad.freeGiveaway ? 'FREE' : formatCommunityInr(ad.price),
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                          ),
                          const SizedBox(height: 2),
                          Text(ad.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, height: 1.2)),
                        ],
                      ),
                      Row(
                        children: [
                          const Icon(Icons.location_on_outlined, size: 12, color: Color(0xFF0F766E)),
                          const SizedBox(width: 2),
                          Expanded(
                            child: Text(
                              ad.area.isNotEmpty ? '${ad.area}, ${ad.city}' : ad.city,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 10, color: DZoneTheme.muted),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReuseDetailSheet extends StatefulWidget {
  final ReuseListing listing;
  final AppStore store;
  final CommunityApi api;
  final Future<void> Function(ReuseListing) onToggleFav;
  final bool Function() onRequireSignIn;
  final void Function(String) onToast;
  final Future<void> Function(ReuseListing) onOpenChat;
  final Future<void> Function() onChanged;

  const _ReuseDetailSheet({
    required this.listing,
    required this.store,
    required this.api,
    required this.onToggleFav,
    required this.onRequireSignIn,
    required this.onToast,
    required this.onOpenChat,
    required this.onChanged,
  });

  @override
  State<_ReuseDetailSheet> createState() => _ReuseDetailSheetState();
}

class _ReuseDetailSheetState extends State<_ReuseDetailSheet> {
  final _offerCtrl = TextEditingController();
  bool _sendingOffer = false;

  @override
  void initState() {
    super.initState();
    if (widget.listing.price > 0) {
      _offerCtrl.text = (widget.listing.price * 0.9).round().toString();
    }
  }

  @override
  void dispose() {
    _offerCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ad = widget.listing;
    final isOwner = widget.store.isSignedIn && widget.store.user!.uid == ad.sellerId;
    final photos = ad.imageUrls.isNotEmpty ? ad.imageUrls : (ad.imageUrl.isNotEmpty ? [ad.imageUrl] : <String>[]);

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.88,
      maxChildSize: 0.95,
      builder: (_, ctrl) => ListView(
        controller: ctrl,
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 28),
        children: [
          Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: Colors.grey.shade300, borderRadius: BorderRadius.circular(99)))),
          const SizedBox(height: 12),
          SizedBox(
            height: 220,
            child: photos.isEmpty
                ? Container(decoration: BoxDecoration(color: const Color(0xFFF1ECE3), borderRadius: BorderRadius.circular(16)), child: const Icon(Icons.image_not_supported_outlined, size: 42))
                : PageView.builder(
                    itemCount: photos.length,
                    itemBuilder: (_, i) => DZoneImage(imageUrl: photos[i], baseUrl: widget.store.api.baseUrl, fit: BoxFit.cover, borderRadius: BorderRadius.circular(16)),
                  ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Text(ad.freeGiveaway ? 'FREE GIVEAWAY' : formatCommunityInr(ad.price), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
              const SizedBox(width: 8),
              if (ad.negotiable && !ad.freeGiveaway)
                const Chip(label: Text('Negotiable', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800)), backgroundColor: Color(0xFFCCFBF1)),
              const Spacer(),
              IconButton(
                onPressed: () => widget.onToggleFav(ad),
                icon: Icon(ad.isFavorited ? Icons.favorite_rounded : Icons.favorite_border_rounded, color: ad.isFavorited ? Colors.red : DZoneTheme.muted),
              ),
            ],
          ),
          Text(ad.title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          Text('${ad.conditionGrade} · ${ad.area.isNotEmpty ? '${ad.area}, ' : ''}${ad.city} · ${ad.viewsCount} views', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              if (ad.brand.isNotEmpty) Chip(label: Text(ad.brand, style: const TextStyle(fontSize: 11))),
              if (ad.itemAge.isNotEmpty) Chip(label: Text(ad.itemAge, style: const TextStyle(fontSize: 11))),
              if (ad.hasBill) const Chip(label: Text('Original Bill', style: TextStyle(fontSize: 11)), backgroundColor: Color(0xFFECFDF5)),
              if (ad.hasBox) const Chip(label: Text('Original Box', style: TextStyle(fontSize: 11)), backgroundColor: Color(0xFFEFF6FF)),
              if (ad.hasWarranty) const Chip(label: Text('Warranty', style: TextStyle(fontSize: 11)), backgroundColor: Color(0xFFFFFBEB)),
            ],
          ),
          const SizedBox(height: 10),
          Text(ad.description, style: const TextStyle(fontSize: 13.5, height: 1.45, color: Color(0xFF3F3A34))),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFFFFBEB), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFFDE68A))),
            child: const Text('Safety Tip: Meet in a public place, inspect the item & bill carefully, and never send advance payment before seeing it.', style: TextStyle(fontSize: 11.5, color: Color(0xFF92400E))),
          ),
          const SizedBox(height: 14),
          if (!isOwner) ...[
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: const Color(0xFF0F766E), padding: const EdgeInsets.symmetric(vertical: 13)),
                    onPressed: () => widget.onOpenChat(ad),
                    icon: const Icon(Icons.chat_bubble_outline_rounded, size: 18),
                    label: const Text('Chat with Seller', style: TextStyle(fontWeight: FontWeight.w800)),
                  ),
                ),
              ],
            ),
            if (!ad.freeGiveaway && ad.status != 'sold') ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _offerCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Make an Offer (₹)', border: OutlineInputBorder(), isDense: true),
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton.tonal(
                    onPressed: _sendingOffer
                        ? null
                        : () async {
                            if (!widget.onRequireSignIn()) return;
                            final amt = double.tryParse(_offerCtrl.text.trim());
                            if (amt == null || amt < 0) {
                              widget.onToast('Enter a valid offer amount.');
                              return;
                            }
                            setState(() => _sendingOffer = true);
                            try {
                              await widget.api.sendReuseMessage(
                                ad.listingId,
                                senderName: widget.store.profile?.displayName ?? 'Buyer',
                                messageType: 'offer',
                                offerAmount: amt,
                                text: 'Offer of ${formatCommunityInr(amt)} for "${ad.title}".',
                              );
                              widget.onToast('Offer sent to ${ad.sellerName}!');
                              await widget.onChanged();
                              if (context.mounted) Navigator.pop(context);
                            } catch (e) {
                              widget.onToast(e.toString());
                            } finally {
                              if (mounted) setState(() => _sendingOffer = false);
                            }
                          },
                    child: const Text('Send Offer'),
                  ),
                ],
              ),
            ],
          ] else
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFF0F766E)),
              onPressed: () async {
                await widget.api.updateReuseStatus(ad.listingId, status: ad.status == 'sold' ? 'active' : 'sold', soldPrice: ad.price);
                await widget.onChanged();
                if (context.mounted) Navigator.pop(context);
              },
              child: Text(ad.status == 'sold' ? 'Relist Active' : 'Mark as Sold'),
            ),
        ],
      ),
    );
  }
}

class _ReuseChatPage extends StatefulWidget {
  final String threadId;
  final String counterparty;
  final String listingTitle;
  final String listingId;
  final String buyerId;
  final String myRole;
  final String listingStatus;
  final AppStore store;
  final CommunityApi api;
  final Future<void> Function() onChanged;

  const _ReuseChatPage({
    required this.threadId,
    required this.counterparty,
    required this.listingTitle,
    required this.listingId,
    required this.buyerId,
    required this.myRole,
    required this.listingStatus,
    required this.store,
    required this.api,
    required this.onChanged,
  });

  @override
  State<_ReuseChatPage> createState() => _ReuseChatPageState();
}

class _ReuseChatPageState extends State<_ReuseChatPage> {
  final _ctrl = TextEditingController();
  List<ReuseMessage> _msgs = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final list = await widget.api.fetchThreadMessages(widget.threadId);
      if (mounted) setState(() => _msgs = list);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send([String? override]) async {
    final text = (override ?? _ctrl.text).trim();
    if (text.isEmpty) return;
    _ctrl.clear();
    await widget.api.sendReuseMessage(
      widget.listingId,
      buyerId: widget.buyerId,
      buyerName: widget.myRole == 'seller' ? widget.counterparty : (widget.store.profile?.displayName ?? 'Buyer'),
      senderName: widget.store.profile?.displayName ?? widget.store.user?.displayName ?? 'Member',
      messageType: 'text',
      text: text,
    );
    await _load();
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final myUid = widget.store.user?.uid ?? '';
    return Scaffold(
      backgroundColor: DZoneTheme.cream,
      appBar: AppBar(
        backgroundColor: const Color(0xFF115E59),
        foregroundColor: Colors.white,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.counterparty, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            Text(widget.listingTitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: Color(0xFF99F6E4))),
          ],
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: _msgs.length,
                    itemBuilder: (_, i) {
                      final m = _msgs[i];
                      final mine = m.senderId == myUid;
                      final isOffer = m.messageType == 'offer';
                      return Align(
                        alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(11),
                          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
                          decoration: BoxDecoration(
                            color: isOffer
                                ? const Color(0xFFFFFBEB)
                                : mine
                                    ? const Color(0xFF0F766E)
                                    : Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: isOffer ? const Color(0xFFFCD34D) : DZoneTheme.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (isOffer)
                                Text(
                                  'Offer: ${formatCommunityInr(m.offerAmount ?? 0)} (${(m.offerStatus ?? 'pending').toUpperCase()})',
                                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: Color(0xFF92400E)),
                                ),
                              Text(m.text, style: TextStyle(fontSize: 13, color: mine && !isOffer ? Colors.white : DZoneTheme.ink)),
                              if (isOffer && m.offerStatus == 'pending' && !mine)
                                Padding(
                                  padding: const EdgeInsets.only(top: 6),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      FilledButton(
                                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFF0F766E), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4)),
                                        onPressed: () async {
                                          await widget.api.respondReuseOffer(m.messageId, action: 'accept', reserveListing: true);
                                          await _load();
                                          widget.onChanged();
                                        },
                                        child: const Text('Accept & Reserve', style: TextStyle(fontSize: 11)),
                                      ),
                                      const SizedBox(width: 6),
                                      OutlinedButton(
                                        onPressed: () async {
                                          await widget.api.respondReuseOffer(m.messageId, action: 'decline');
                                          await _load();
                                          widget.onChanged();
                                        },
                                        child: const Text('Decline', style: TextStyle(fontSize: 11)),
                                      ),
                                    ],
                                  ),
                                ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
          SafeArea(
            top: false,
            child: Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _ctrl,
                      onSubmitted: (_) => _send(),
                      decoration: InputDecoration(
                        hintText: 'Write a message...',
                        isDense: true,
                        filled: true,
                        fillColor: DZoneTheme.cream,
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: DZoneTheme.border)),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: const Color(0xFF0F766E)),
                    onPressed: () => _send(),
                    icon: const Icon(Icons.send_rounded),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SubPill extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final Color color;
  final int badge;
  final VoidCallback onTap;

  const _SubPill({required this.label, required this.icon, required this.active, required this.color, this.badge = 0, required this.onTap});

  @override
  Widget build(BuildContext context) {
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
                    decoration: BoxDecoration(color: active ? Colors.white : color, borderRadius: BorderRadius.circular(99)),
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

class _MiniStat extends StatelessWidget {
  final String value;
  final String label;

  const _MiniStat({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(value, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
        Text(label, style: const TextStyle(color: Color(0xFFCCFBF1), fontSize: 10.5)),
      ],
    );
  }
}
