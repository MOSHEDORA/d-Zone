import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'screens/account_screen.dart';
import 'screens/bag_screen.dart';
import 'screens/dora_agent_sheet.dart';
import 'screens/home_hub_screen.dart';
import 'screens/marketplace_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/reuse_market_screen.dart';
import 'screens/services_screen.dart';
import 'screens/volunteer_hub_screen.dart';
import 'services/app_store.dart';
import 'services/community_api.dart';
import 'services/feature_availability.dart';
import 'theme/dzone_theme.dart';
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
                            backgroundColor: const Color(0xFF0F766E),
                            foregroundColor: Colors.white,
                            tooltip: 'Switch Screen',
                            onPressed: () => QuickTileSwitcher.show(
                              ctx,
                              current: _currentDestination,
                              onSelect: _navigate,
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
                              backgroundColor: DZoneTheme.topBarDark,
                              foregroundColor: const Color(0xFFFDE68A),
                              tooltip: 'Ask Dora AI',
                              onPressed: () => DoraAgentSheet.show(ctx, _store),
                              child: const Icon(Icons.auto_awesome_rounded),
                            ),
                          ],
                        ],
                      )
                    : null,
                bottomNavigationBar: NavigationBar(
                  selectedIndex: _bottomNavIndex,
                  onDestinationSelected: (idx) {
                    if (idx == 0) _navigate(AppDestination.hub);
                    if (idx == 1) _navigate(AppDestination.marketplace);
                    if (idx == 2) _navigate(AppDestination.reuse);
                    if (idx == 3) _navigate(AppDestination.volunteer);
                    if (idx == 4) _navigate(AppDestination.account);
                  },
                  destinations: [
                    const NavigationDestination(
                      icon: Icon(Icons.grid_view_outlined),
                      selectedIcon: Icon(Icons.grid_view_rounded, color: DZoneTheme.crimson),
                      label: 'Tiles',
                    ),
                    NavigationDestination(
                      icon: Badge(
                        isLabelVisible: _store.bagCount > 0,
                        label: Text('${_store.bagCount}'),
                        backgroundColor: DZoneTheme.crimson,
                        child: const Icon(Icons.storefront_outlined),
                      ),
                      selectedIcon: Badge(
                        isLabelVisible: _store.bagCount > 0,
                        label: Text('${_store.bagCount}'),
                        backgroundColor: DZoneTheme.crimson,
                        child: const Icon(Icons.storefront_rounded, color: DZoneTheme.crimson),
                      ),
                      label: 'Shop',
                    ),
                    NavigationDestination(
                      icon: Badge(
                        isLabelVisible: _reuseBadge > 0,
                        label: Text('$_reuseBadge'),
                        backgroundColor: const Color(0xFF0F766E),
                        child: const Icon(Icons.sell_outlined),
                      ),
                      selectedIcon: Badge(
                        isLabelVisible: _reuseBadge > 0,
                        label: Text('$_reuseBadge'),
                        backgroundColor: const Color(0xFF0F766E),
                        child: const Icon(Icons.sell_rounded, color: Color(0xFF0F766E)),
                      ),
                      label: 'ReUse',
                    ),
                    NavigationDestination(
                      icon: Badge(
                        isLabelVisible: _volunteerBadge > 0,
                        label: Text('$_volunteerBadge'),
                        backgroundColor: const Color(0xFFBE123C),
                        child: const Icon(Icons.volunteer_activism_outlined),
                      ),
                      selectedIcon: Badge(
                        isLabelVisible: _volunteerBadge > 0,
                        label: Text('$_volunteerBadge'),
                        backgroundColor: const Color(0xFFBE123C),
                        child: const Icon(Icons.volunteer_activism_rounded, color: Color(0xFF9F1239)),
                      ),
                      label: 'Volunteer',
                    ),
                    NavigationDestination(
                      icon: const Icon(Icons.person_outline),
                      selectedIcon: const Icon(Icons.person_rounded, color: DZoneTheme.ink),
                      label: _store.isSignedIn ? 'Account' : 'Sign In',
                    ),
                  ],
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
      backgroundColor: DZoneTheme.topBarDark,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 88,
              height: 88,
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF171514), Color(0xFF2D1619), Color(0xFF9E1B32)],
                ),
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: Colors.white24),
              ),
              alignment: Alignment.center,
              child: const Text(
                'D',
                style: TextStyle(
                  fontSize: 48,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFFF7E7C6),
                  fontFamily: 'serif',
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'D-Zone',
              style: TextStyle(
                fontSize: 28,
                fontWeight: FontWeight.w800,
                color: Color(0xFFF7E7C6),
                letterSpacing: 1.4,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'Shop · Services · ReUse · Volunteer',
              style: TextStyle(fontSize: 12.5, color: Color(0xFFC9B8A3)),
            ),
            const SizedBox(height: 24),
            const SizedBox(
              width: 24,
              height: 24,
              child: CircularProgressIndicator(strokeWidth: 2.5, color: DZoneTheme.gold),
            ),
          ],
        ),
      ),
    );
  }
}
