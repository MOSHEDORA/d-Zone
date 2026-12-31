import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'screens/account_screen.dart';
import 'screens/bag_screen.dart';
import 'screens/dora_agent_sheet.dart';
import 'screens/home_hub_screen.dart';
import 'screens/marketplace_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/price_intelligence_screen.dart';
import 'screens/reuse_market_screen.dart';
import 'screens/services_screen.dart';
import 'screens/volunteer_hub_screen.dart';
import 'services/app_store.dart';
import 'services/community_api.dart';
import 'services/feature_availability.dart';
import 'theme/dzone_theme.dart';
import 'widgets/atelier_widgets.dart';
import 'widgets/quick_tile_switcher.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
    DeviceOrientation.portraitDown,
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  runApp(const DZoneApp());
}

class DZoneApp extends StatefulWidget {
  const DZoneApp({super.key});

  @override
  State<DZoneApp> createState() => _DZoneAppState();
}

class _DZoneAppState extends State<DZoneApp> {
  final AppStore _store = AppStore();
  final GlobalKey<NavigatorState> _navKey = GlobalKey<NavigatorState>();
  late final CommunityApi _communityApi = CommunityApi(_store.api);
  FeatureAvailability _features = FeatureAvailability.defaults;
  // 0=Hub(All Tiles), 1=Shop, 2=ReUse(Old Products), 3=Volunteer, 4=Account, 5=Services, 6=Orders, 7=Bag
  int _screenIndex = 0;
  int _reuseBadge = 0;
  int _reuseAdsCount = 0;
  int _volunteerBadge = 0;
  int _volunteerOpenCount = 0;

  @override
  void initState() {
    super.initState();
    _store.addListener(_onStoreChange);
    _store.init().then((_) async {
      await _refreshFeatureConfig();
      await _refreshCommunityCounts();
    });
  }

  Future<void> _refreshFeatureConfig() async {
    final loaded = await FeatureAvailability.fetch(_store.api.baseUrl);
    if (mounted) {
      setState(() => _features = loaded);
    }
  }

  @override
  void dispose() {
    _store.removeListener(_onStoreChange);
    _store.dispose();
    super.dispose();
  }

  void _onStoreChange() {
    if (mounted) setState(() {});
  }

  Future<void> _refreshCommunityCounts() async {
    try {
      final results = await Future.wait([
        _communityApi.fetchReuseStats(),
        _communityApi.fetchVolunteerStats(),
      ]);
      if (!mounted) return;
      final rStats = results[0] as dynamic;
      final vStats = results[1] as dynamic;
      setState(() {
        _reuseAdsCount = (rStats.activeAds as int);
        _volunteerOpenCount = (vStats.openRequests as int);
      });
    } catch (_) {}
    if (_store.isSignedIn) {
      try {
        final thr = await _communityApi.fetchReuseThreads();
        final notifs = await _communityApi.fetchVolunteerNotifications();
        if (!mounted) return;
        setState(() {
          _reuseBadge = thr.fold(0, (s, t) => s + t.unreadCount + t.pendingOffers);
          _volunteerBadge = notifs.where((n) => n.status == 'unread').length;
        });
      } catch (_) {}
    }
  }

  AppDestination get _currentDestination {
    switch (_screenIndex) {
      case 0:
        return AppDestination.hub;
      case 1:
        switch (_store.activeSection) {
          case StorefrontSection.groceries:
            return AppDestination.groceries;
          case StorefrontSection.pharmacy:
            return AppDestination.pharmacy;
          case StorefrontSection.food:
            return AppDestination.food;
          case StorefrontSection.marketplace:
            return AppDestination.marketplace;
        }
      case 2:
        return AppDestination.reuse;
      case 3:
        return AppDestination.volunteer;
      case 4:
        return AppDestination.account;
      case 5:
        return AppDestination.services;
      case 6:
        return AppDestination.orders;
      case 7:
        return AppDestination.bag;
      default:
        return AppDestination.hub;
    }
  }

  void _navigate(AppDestination dest) {
    HapticFeedback.selectionClick();
    final key = FeatureAvailability.featureKeyForDestination(dest);
    if (key != null && !_features.isDestinationActive(dest)) {
      final ctx = _navKey.currentContext ?? context;
      FeatureAvailability.showComingSoonDialog(
        ctx,
        _features.metaFor(key),
        onExploreActive: _navigate,
      );
      return;
    }
    setState(() {
      switch (dest) {
        case AppDestination.hub:
          _screenIndex = 0;
          break;
        case AppDestination.marketplace:
          _store.setSection(StorefrontSection.marketplace);
          _screenIndex = 1;
          break;
        case AppDestination.groceries:
          _store.setSection(StorefrontSection.groceries);
          _screenIndex = 1;
          break;
        case AppDestination.pharmacy:
          _store.setSection(StorefrontSection.pharmacy);
          _screenIndex = 1;
          break;
        case AppDestination.food:
          _store.setSection(StorefrontSection.food);
          _screenIndex = 1;
          break;
        case AppDestination.reuse:
          _screenIndex = 2;
          break;
        case AppDestination.volunteer:
          _screenIndex = 3;
          break;
        case AppDestination.priceCompare:
          _navKey.currentState?.push(
            MaterialPageRoute<void>(
              builder: (_) => PriceIntelligenceScreen(
                baseUrl: _store.api.baseUrl,
                internalProducts: _store.products,
                initialCatalog: _store.affiliateCatalog,
              ),
            ),
          );
          break;
        case AppDestination.account:
          _screenIndex = 4;
          break;
        case AppDestination.services:
          _screenIndex = 5;
          break;
        case AppDestination.orders:
          _screenIndex = 6;
          break;
        case AppDestination.bag:
          _screenIndex = 7;
          break;
      }
    });
  }

  int get _bottomNavIndex => _screenIndex <= 4 ? _screenIndex : 0;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: _navKey,
      title: 'D-Zone',
      debugShowCheckedModeBanner: false,
      theme: DZoneTheme.buildMaterialTheme(),
      home: !_store.initialized
          ? const _SplashScreen()
          : Builder(
              builder: (ctx) => Scaffold(
                body: IndexedStack(
                  index: _screenIndex,
                  children: [
                    HomeHubScreen(
                      store: _store,
                      features: _features,
                      reuseBadge: _reuseBadge,
                      volunteerBadge: _volunteerBadge,
                      reuseAdsCount: _reuseAdsCount,
                      volunteerOpenCount: _volunteerOpenCount,
                      onSelectDestination: _navigate,
                    ),
                    MarketplaceScreen(
                      store: _store,
                      onOpenAccount: () => _navigate(AppDestination.account),
                      onOpenBag: () => _navigate(AppDestination.bag),
                      onOpenServices: () => _navigate(AppDestination.services),
                    ),
                    ReuseMarketScreen(
                      store: _store,
                      api: _communityApi,
                      onSwitchDestination: _navigate,
                      onStatsChanged: (badge, ads) {
                        if (!mounted) return;
                        setState(() {
                          _reuseBadge = badge;
                          _reuseAdsCount = ads;
                        });
                      },
                    ),
                    VolunteerHubScreen(
                      store: _store,
                      api: _communityApi,
                      onSwitchDestination: _navigate,
                      onStatsChanged: (badge, openReqs) {
                        if (!mounted) return;
                        setState(() {
                          _volunteerBadge = badge;
                          _volunteerOpenCount = openReqs;
                        });
                      },
                    ),
                    AccountScreen(store: _store),
                    ServicesScreen(
                      store: _store,
                      onOpenAccount: () => _navigate(AppDestination.account),
                    ),
                    OrdersScreen(
                      store: _store,
                      onOpenAccount: () => _navigate(AppDestination.account),
                    ),
                    BagScreen(
                      store: _store,
                      onOpenAccount: () => _navigate(AppDestination.account),
                      onOrderPlaced: () => _navigate(AppDestination.orders),
                    ),
                  ],
                ),
                floatingActionButton: (_screenIndex == 1 || _screenIndex == 5 || _screenIndex == 6 || _screenIndex == 7)
                    ? Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          FloatingActionButton.small(
                            heroTag: 'quick_tile_switch_fab',
                            backgroundColor: DZoneTheme.ink,
                            foregroundColor: DZoneTheme.gold,
                            elevation: 3,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                              side: const BorderSide(color: DZoneTheme.gold, width: 1),
                            ),
                            tooltip: 'Switch Screen',
                            onPressed: () => QuickTileSwitcher.show(
                              ctx,
                              current: _currentDestination,
                              onSelect: _navigate,
                              features: _features,
                              bagCount: _store.bagCount,
                              reuseBadge: _reuseBadge,
                              volunteerBadge: _volunteerBadge,
                            ),
                            child: const Icon(Icons.grid_view_rounded),
                          ),
                          if (_screenIndex == 1 || _screenIndex == 5) ...[
                            const SizedBox(height: 8),
                            FloatingActionButton.small(
                              heroTag: 'dora_ai_fab',
                              backgroundColor: DZoneTheme.crimson,
                              foregroundColor: DZoneTheme.paper,
                              elevation: 4,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(14),
                                side: const BorderSide(color: DZoneTheme.gold, width: 1),
                              ),
                              tooltip: 'Ask Dora AI',
                              onPressed: () => DoraAgentSheet.show(ctx, _store),
                              child: const Icon(Icons.auto_awesome_rounded),
                            ),
                          ],
                        ],
                      )
                    : null,
                bottomNavigationBar: _DivineBottomDock(
                  selectedIndex: _bottomNavIndex,
                  screenIndex: _screenIndex,
                  bagCount: _store.bagCount,
                  reuseBadge: _reuseBadge,
                  volunteerBadge: _volunteerBadge,
                  isSignedIn: _store.isSignedIn,
                  onSelect: (idx) {
                    if (idx == 0) _navigate(AppDestination.hub);
                    if (idx == 1) _navigate(AppDestination.marketplace);
                    if (idx == 2) _navigate(AppDestination.reuse);
                    if (idx == 3) _navigate(AppDestination.volunteer);
                    if (idx == 4) _navigate(AppDestination.account);
                  },
                ),
              ),
            ),
    );
  }
}

/// Floating rounded dark wine-espresso dock matching web `MobileBottomNav.tsx`.
class _DivineBottomDock extends StatelessWidget {
  final int selectedIndex;
  final int screenIndex;
  final int bagCount;
  final int reuseBadge;
  final int volunteerBadge;
  final bool isSignedIn;
  final ValueChanged<int> onSelect;

  const _DivineBottomDock({
    required this.selectedIndex,
    required this.screenIndex,
    required this.bagCount,
    required this.reuseBadge,
    required this.volunteerBadge,
    required this.isSignedIn,
    required this.onSelect,
  });

  Color _accentFor(int idx) {
    if (screenIndex == 5) return DZoneTheme.sapphire;
    if (idx == 2) return const Color(0xFF0F766E);
    return DZoneTheme.crimson;
  }

  @override
  Widget build(BuildContext context) {
    final items = [
      (icon: Icons.grid_view_outlined, activeIcon: Icons.grid_view_rounded, label: 'Tiles', badge: 0),
      (icon: Icons.storefront_outlined, activeIcon: Icons.storefront_rounded, label: 'Shop', badge: bagCount),
      (icon: Icons.sell_outlined, activeIcon: Icons.sell_rounded, label: 'ReUse', badge: reuseBadge),
      (icon: Icons.volunteer_activism_outlined, activeIcon: Icons.volunteer_activism_rounded, label: 'Care', badge: volunteerBadge),
      (icon: Icons.person_outline_rounded, activeIcon: Icons.person_rounded, label: isSignedIn ? 'Account' : 'Sign In', badge: 0),
    ];

    return Container(
      color: DZoneTheme.paper,
      child: SafeArea(
        top: false,
        minimum: const EdgeInsets.fromLTRB(12, 6, 12, 10),
        child: Container(
          height: 62,
          padding: const EdgeInsets.all(5),
          decoration: BoxDecoration(
            color: DZoneTheme.ink.withValues(alpha: 0.96),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: DZoneTheme.gold.withValues(alpha: 0.38),
              width: 1.1,
            ),
            boxShadow: [
              BoxShadow(
                color: DZoneTheme.ink.withValues(alpha: 0.36),
                blurRadius: 22,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: Row(
            children: List.generate(items.length, (i) {
              final item = items[i];
              final active = selectedIndex == i;
              final accent = _accentFor(i);
              return Expanded(
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () {
                    HapticFeedback.selectionClick();
                    onSelect(i);
                  },
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 220),
                    curve: Curves.easeOutCubic,
                    margin: const EdgeInsets.symmetric(horizontal: 1.5),
                    decoration: BoxDecoration(
                      color: active ? accent : Colors.transparent,
                      borderRadius: BorderRadius.circular(13),
                      border: active
                          ? Border.all(color: DZoneTheme.gold.withValues(alpha: 0.5), width: 1)
                          : null,
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Stack(
                          clipBehavior: Clip.none,
                          children: [
                            Icon(
                              active ? item.activeIcon : item.icon,
                              size: 19,
                              color: active
                                  ? DZoneTheme.paper
                                  : DZoneTheme.gold.withValues(alpha: 0.82),
                            ),
                            if (item.badge > 0)
                              Positioned(
                                top: -5,
                                right: -9,
                                child: Container(
                                  constraints: const BoxConstraints(minWidth: 16, minHeight: 16),
                                  padding: const EdgeInsets.symmetric(horizontal: 3.5),
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: active ? DZoneTheme.paper : accent,
                                    shape: BoxShape.rectangle,
                                    borderRadius: BorderRadius.circular(99),
                                    border: Border.all(color: DZoneTheme.ink, width: 1.6),
                                  ),
                                  child: Text(
                                    item.badge > 99 ? '99+' : '${item.badge}',
                                    style: TextStyle(
                                      fontSize: 8.5,
                                      fontWeight: FontWeight.w800,
                                      color: active ? DZoneTheme.ink : Colors.white,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 2.5),
                        Text(
                          item.label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                            color: active
                                ? DZoneTheme.paper
                                : DZoneTheme.gold.withValues(alpha: 0.82),
                            letterSpacing: 0.1,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
}

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [DZoneTheme.ink, Color(0xFF3E1019), DZoneTheme.wine],
          ),
        ),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 92,
                height: 92,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.06),
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.45), width: 1.2),
                ),
                alignment: Alignment.center,
                child: const DZoneMonogram(
                  size: 56,
                  accent: DZoneTheme.crimson,
                  outerStroke: DZoneTheme.gold,
                  innerStroke: DZoneTheme.paper,
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'D-Zone',
                style: TextStyle(
                  fontSize: 32,
                  fontWeight: FontWeight.w700,
                  color: DZoneTheme.paper,
                  letterSpacing: 1.6,
                  fontFamily: 'serif',
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Shop · Kirana · Food · Services · ReUse · Care',
                style: TextStyle(
                  fontSize: 11.5,
                  color: DZoneTheme.gold,
                  letterSpacing: 0.4,
                ),
              ),
              const SizedBox(height: 26),
              const SizedBox(
                width: 24,
                height: 24,
                child: CircularProgressIndicator(strokeWidth: 2.4, color: DZoneTheme.gold),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
