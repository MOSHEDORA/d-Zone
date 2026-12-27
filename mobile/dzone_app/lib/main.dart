import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'screens/dora_agent_sheet.dart';
import 'screens/account_screen.dart';
import 'screens/bag_screen.dart';
import 'screens/marketplace_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/services_screen.dart';
import 'services/app_store.dart';
import 'theme/dzone_theme.dart';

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
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    _store.addListener(_onStoreChange);
    _store.init();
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

  void _goTo(int index) {
    HapticFeedback.selectionClick();
    setState(() => _tabIndex = index);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'D-Zone',
      debugShowCheckedModeBanner: false,
      theme: DZoneTheme.buildMaterialTheme(),
      home: !_store.initialized
          ? const _SplashScreen()
          : Builder(
              builder: (ctx) => Scaffold(
                body: IndexedStack(
                  index: _tabIndex,
                  children: [
                    MarketplaceScreen(
                      store: _store,
                      onOpenAccount: () => _goTo(4),
                      onOpenBag: () => _goTo(3),
                      onOpenServices: () => _goTo(1),
                    ),
                    ServicesScreen(
                      store: _store,
                      onOpenAccount: () => _goTo(4),
                    ),
                    OrdersScreen(
                      store: _store,
                      onOpenAccount: () => _goTo(4),
                    ),
                    BagScreen(
                      store: _store,
                      onOpenAccount: () => _goTo(4),
                      onOrderPlaced: () => _goTo(2),
                    ),
                    AccountScreen(store: _store),
                  ],
                ),
                floatingActionButton: (_tabIndex == 0 || _tabIndex == 1)
                    ? FloatingActionButton.small(
                        heroTag: 'dora_ai_fab',
                        backgroundColor: DZoneTheme.topBarDark,
                        foregroundColor: const Color(0xFFFDE68A),
                        tooltip: 'Ask Dora AI',
                        onPressed: () => DoraAgentSheet.show(ctx, _store),
                        child: const Icon(Icons.auto_awesome_rounded),
                      )
                    : null,
                bottomNavigationBar: NavigationBar(
                selectedIndex: _tabIndex,
                onDestinationSelected: _goTo,
                destinations: [
                  const NavigationDestination(
                    icon: Icon(Icons.home_outlined),
                    selectedIcon: Icon(Icons.home_rounded, color: DZoneTheme.crimson),
                    label: 'Shop',
                  ),
                  const NavigationDestination(
                    icon: Icon(Icons.build_outlined),
                    selectedIcon: Icon(Icons.build_rounded, color: DZoneTheme.sapphire),
                    label: 'Services',
                  ),
                  const NavigationDestination(
                    icon: Icon(Icons.receipt_long_outlined),
                    selectedIcon: Icon(Icons.receipt_long_rounded, color: DZoneTheme.crimson),
                    label: 'Orders',
                  ),
                  NavigationDestination(
                    icon: Badge(
                      isLabelVisible: _store.bagCount > 0,
                      label: Text('${_store.bagCount}'),
                      backgroundColor: DZoneTheme.crimson,
                      child: const Icon(Icons.shopping_bag_outlined),
                    ),
                    selectedIcon: Badge(
                      isLabelVisible: _store.bagCount > 0,
                      label: Text('${_store.bagCount}'),
                      backgroundColor: DZoneTheme.crimson,
                      child: const Icon(Icons.shopping_bag_rounded, color: DZoneTheme.crimson),
                    ),
                    label: 'Bag',
                  ),
                  NavigationDestination(
                    icon: const Icon(Icons.person_outline),
                    selectedIcon: const Icon(Icons.person_rounded, color: DZoneTheme.crimson),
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
              'Native Android & iPhone Marketplace',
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
