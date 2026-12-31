import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/atelier_widgets.dart';
import 'admin_dashboard_screen.dart';
import 'dora_agent_sheet.dart';
import 'employee_portal_screen.dart';
import 'price_intelligence_screen.dart';
import 'saved_addresses_screen.dart';
import 'saved_cards_screen.dart';
import 'seller_studio_screen.dart';
import 'service_supplier_screen.dart';
import 'support_screen.dart';
import 'wishlist_screen.dart';

class AccountScreen extends StatefulWidget {
  final AppStore store;

  const AccountScreen({super.key, required this.store});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

enum _AuthTab { signIn, register, forgot }

class _AccountScreenState extends State<AccountScreen> {
  _AuthTab _authTab = _AuthTab.signIn;
  bool _busy = false;
  bool _googleBusy = false;
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _resetCodeCtrl = TextEditingController();
  final _newPassCtrl = TextEditingController();
  String _accountMode = 'buyer';
  bool _forgotStepVerify = false;
  bool _addingAccount = false;
  String _onScreenResetCode = '';
  String _authNotice = '';

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _passCtrl.dispose();
    _resetCodeCtrl.dispose();
    _newPassCtrl.dispose();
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

  Future<void> _push(Widget screen, {bool refreshOnPop = false}) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
    if (refreshOnPop && mounted) {
      await widget.store.refreshAll(silent: true);
    }
  }

  void _openSwitchAccountSheet(AppStore s) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('Switch Account', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                ],
              ),
              const Text(
                'Switch instantly between accounts already signed in on this device — no password or permission prompt required.',
                style: TextStyle(fontSize: 12, color: DZoneTheme.muted),
              ),
              const SizedBox(height: 12),
              if (s.savedAccounts.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 16),
                  child: Text('No saved accounts on this device yet.', textAlign: TextAlign.center, style: TextStyle(color: DZoneTheme.muted)),
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 320),
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: s.savedAccounts.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (_, idx) {
                      final acc = s.savedAccounts[idx];
                      final isActive = s.user?.uid == acc.uid && s.isSignedIn;
                      final initial = acc.displayName.isNotEmpty
                          ? acc.displayName.substring(0, 1).toUpperCase()
                          : (acc.email.isNotEmpty ? acc.email.substring(0, 1).toUpperCase() : 'D');
                      return Container(
                        decoration: BoxDecoration(
                          color: isActive ? const Color(0xFFECFDF5) : const Color(0xFFFCF3E8),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: isActive ? DZoneTheme.emerald : DZoneTheme.border,
                            width: isActive ? 1.4 : 1,
                          ),
                        ),
                        child: ListTile(
                          leading: CircleAvatar(
                            backgroundColor: isActive ? DZoneTheme.emerald : const Color(0xFFFBEAD9),
                            foregroundColor: isActive ? Colors.white : DZoneTheme.crimson,
                            child: Text(initial, style: const TextStyle(fontWeight: FontWeight.w800)),
                          ),
                          title: Row(
                            children: [
                              Flexible(
                                child: Text(
                                  acc.displayName.isNotEmpty ? acc.displayName : acc.email,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
                                ),
                              ),
                              if (isActive) ...[
                                const SizedBox(width: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: DZoneTheme.emerald,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: const Text('ACTIVE', style: TextStyle(color: Colors.white, fontSize: 8.5, fontWeight: FontWeight.w800)),
                                ),
                              ],
                            ],
                          ),
                          subtitle: Text(
                            '${acc.email} · ${acc.accountMode.toUpperCase()}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 11.5),
                          ),
                          trailing: IconButton(
                            tooltip: 'Remove from device',
                            icon: const Icon(Icons.delete_outline, size: 19, color: DZoneTheme.muted),
                            onPressed: () async {
                              await s.removeSavedAccount(acc.uid);
                              if (!ctx.mounted) return;
                              if (s.savedAccounts.isEmpty) {
                                Navigator.pop(ctx);
                              } else {
                                Navigator.pop(ctx);
                                _openSwitchAccountSheet(s);
                              }
                              _toast('Removed ${acc.email} from this device.');
                            },
                          ),
                          onTap: isActive
                              ? () => Navigator.pop(ctx)
                              : () async {
                                  Navigator.pop(ctx);
                                  try {
                                    await s.switchToAccount(acc.uid);
                                    if (mounted) setState(() => _addingAccount = false);
                                    _toast('Switched to ${acc.displayName.isNotEmpty ? acc.displayName : acc.email}');
                                  } catch (e) {
                                    _toast(e.toString());
                                  }
                                },
                        ),
                      );
                    },
                  ),
                ),
              const SizedBox(height: 12),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: DZoneTheme.crimson,
                  minimumSize: const Size.fromHeight(46),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                onPressed: () {
                  Navigator.pop(ctx);
                  setState(() {
                    _addingAccount = true;
                    _authTab = _AuthTab.signIn;
                    _authNotice = '';
                    _emailCtrl.clear();
                    _passCtrl.clear();
                  });
                },
                icon: const Icon(Icons.person_add_alt_1_outlined, size: 18),
                label: const Text('Add Another Account'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSavedAccountsQuickCard(AppStore s) {
    if (s.savedAccounts.isEmpty) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: DZoneTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Row(
            children: [
              Icon(Icons.switch_account_outlined, size: 18, color: DZoneTheme.emerald),
              SizedBox(width: 8),
              Text('Saved Accounts on This Device', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800)),
            ],
          ),
          const SizedBox(height: 2),
          const Text(
            'Tap any account to switch instantly without password or permission prompts.',
            style: TextStyle(fontSize: 11.5, color: DZoneTheme.muted),
          ),
          const SizedBox(height: 10),
          ...s.savedAccounts.map((acc) => Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Material(
                  color: const Color(0xFFFCF3E8),
                  borderRadius: BorderRadius.circular(12),
                  child: ListTile(
                    dense: true,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                      side: const BorderSide(color: DZoneTheme.border),
                    ),
                    leading: CircleAvatar(
                      radius: 16,
                      backgroundColor: const Color(0xFFFBEAD9),
                      child: Text(
                        (acc.displayName.isNotEmpty ? acc.displayName : acc.email).substring(0, 1).toUpperCase(),
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: DZoneTheme.crimson),
                      ),
                    ),
                    title: Text(acc.displayName.isNotEmpty ? acc.displayName : acc.email, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                    subtitle: Text(acc.email, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)),
                    trailing: const Text('Switch', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: DZoneTheme.emerald)),
                    onTap: () async {
                      try {
                        await s.switchToAccount(acc.uid);
                        if (mounted) setState(() => _addingAccount = false);
                        _toast('Switched to ${acc.displayName.isNotEmpty ? acc.displayName : acc.email}');
                      } catch (e) {
                        _toast(e.toString());
                      }
                    },
                  ),
                ),
              )),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.store;
    final showAuth = !s.isSignedIn || _addingAccount;
    return Scaffold(
      backgroundColor: DZoneTheme.paper,
      appBar: buildAtelierAppBar(
        context,
        title: _addingAccount && s.isSignedIn
            ? 'Add Account'
            : (s.isSignedIn ? 'My Account' : 'Sign In'),
        subtitle: 'D-ZONE · ${s.isSignedIn ? (s.isAdmin ? "ADMIN CONSOLE" : s.isEmployee ? "STAFF PORTAL" : s.isSellerMode ? "SELLER STUDIO" : "MEMBER") : "ACCOUNT & PARTNER"}',
        actions: [
          if (_addingAccount && s.isSignedIn)
            TextButton(
              onPressed: () => setState(() => _addingAccount = false),
              child: const Text('Cancel', style: TextStyle(color: DZoneTheme.crimson, fontWeight: FontWeight.w700)),
            )
          else if (s.isSignedIn)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: ActionChip(
                avatar: const Icon(Icons.switch_account_outlined, color: DZoneTheme.crimson, size: 15),
                label: const Text('Switch', style: TextStyle(color: DZoneTheme.ink, fontSize: 11.5, fontWeight: FontWeight.w700)),
                backgroundColor: const Color(0xFFFFF8F1),
                side: const BorderSide(color: DZoneTheme.gold),
                visualDensity: VisualDensity.compact,
                onPressed: () => _openSwitchAccountSheet(s),
              ),
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          if (showAuth) ...[
            if (!s.isSignedIn) _buildSavedAccountsQuickCard(s),
            _buildAuthCard(s),
          ] else
            _buildSignedInContent(s),
          const SizedBox(height: 14),
          // Dora AI available even before login
          Card(
            child: ListTile(
              leading: const CircleAvatar(
                backgroundColor: Color(0xFFFFF1F2),
                child: Icon(Icons.auto_awesome_rounded, color: DZoneTheme.crimson, size: 20),
              ),
              title: const Text('Ask Dora AI Assistant', style: TextStyle(fontWeight: FontWeight.w800)),
              subtitle: const Text('Smart shopping bundles, deals & service guidance'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => DoraAgentSheet.show(context, s),
            ),
          ),
          const SizedBox(height: 10),
          Card(
            child: ListTile(
              leading: const CircleAvatar(
                backgroundColor: Color(0xFFFDF2FA),
                child: Icon(Icons.show_chart_rounded, color: Color(0xFF9F2089), size: 20),
              ),
              title: const Text('Price History & Compare', style: TextStyle(fontWeight: FontWeight.w800)),
              subtitle: const Text('90-day charts & 10 affiliate stores incl. Meesho'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _push(PriceIntelligenceScreen(baseUrl: s.api.baseUrl)),
            ),
          ),
          const SizedBox(height: 14),
          // Server Sync Settings Card
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.cloud_done_outlined, size: 18, color: DZoneTheme.emerald),
                    SizedBox(width: 8),
                    Text('Cloud Sync Server', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(s.api.baseUrl, style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => _showServerDialog(s),
                      icon: const Icon(Icons.edit_outlined, size: 16),
                      label: const Text('Change Server'),
                    ),
                    OutlinedButton.icon(
                      onPressed: () async {
                        final uri = Uri.parse(s.api.baseUrl);
                        await launchUrl(uri, mode: LaunchMode.externalApplication);
                      },
                      icon: const Icon(Icons.open_in_new, size: 16),
                      label: const Text('Open Web App'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAuthCard(AppStore s) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE4C5A3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Native Google Login Button
          OutlinedButton(
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(48),
              side: const BorderSide(color: Color(0xFFDCD4C8), width: 1.2),
              backgroundColor: Colors.white,
              foregroundColor: DZoneTheme.ink,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
            onPressed: _googleBusy || _busy
                ? null
                : () async {
                    setState(() {
                      _googleBusy = true;
                      _authNotice = '';
                    });
                    try {
                      await s.signInWithGoogle();
                      if (mounted) setState(() => _addingAccount = false);
                      _toast('Signed in with Google & synced!');
                    } catch (e) {
                      setState(() => _authNotice = e.toString());
                      _toast(e.toString());
                    } finally {
                      if (mounted) setState(() => _googleBusy = false);
                    }
                  },
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (_googleBusy)
                  const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                else
                  Container(
                    width: 22,
                    height: 22,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: const Color(0xFFEFF6FF),
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: const Text(
                      'G',
                      style: TextStyle(
                        color: Color(0xFF4285F4),
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                const SizedBox(width: 10),
                Text(
                  _googleBusy ? 'Connecting Google...' : 'Continue with Google',
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                ),
              ],
            ),
          ),
          if (_authNotice.isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFFFCD34D)),
              ),
              child: Text(
                _authNotice,
                style: const TextStyle(fontSize: 11.5, color: Color(0xFF92400E)),
              ),
            ),
          ],
          const SizedBox(height: 12),
          const Row(
            children: [
              Expanded(child: Divider()),
              Padding(
                padding: EdgeInsets.symmetric(horizontal: 10),
                child: Text('OR USE EMAIL', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
              ),
              Expanded(child: Divider()),
            ],
          ),
          const SizedBox(height: 12),
          SegmentedButton<_AuthTab>(
            segments: const [
              ButtonSegment(value: _AuthTab.signIn, label: Text('Sign In', style: TextStyle(fontSize: 12))),
              ButtonSegment(value: _AuthTab.register, label: Text('Sign Up', style: TextStyle(fontSize: 12))),
              ButtonSegment(value: _AuthTab.forgot, label: Text('Reset', style: TextStyle(fontSize: 12))),
            ],
            selected: {_authTab},
            onSelectionChanged: (v) => setState(() {
              _authTab = v.first;
              _authNotice = '';
              if (_authTab != _AuthTab.forgot) {
                _forgotStepVerify = false;
                _onScreenResetCode = '';
              }
            }),
          ),
          const SizedBox(height: 14),

          if (_authTab == _AuthTab.register) ...[
            TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
            const SizedBox(height: 10),
          ],

          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'Email / Gmail Address'),
          ),

          if (_authTab != _AuthTab.forgot) ...[
            const SizedBox(height: 10),
            TextField(
              controller: _passCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Password'),
            ),
          ],

          if (_authTab != _AuthTab.forgot) ...[
            const SizedBox(height: 12),
            Text(
              _authTab == _AuthTab.register ? 'Account Role' : 'Continue As',
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
            ),
            const SizedBox(height: 6),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'buyer', label: Text('Buyer', style: TextStyle(fontSize: 11.5))),
                ButtonSegment(value: 'seller', label: Text('Seller', style: TextStyle(fontSize: 11.5))),
                ButtonSegment(value: 'service_supplier', label: Text('Service Seller', style: TextStyle(fontSize: 10.5))),
              ],
              selected: {_accountMode},
              onSelectionChanged: (sel) => setState(() => _accountMode = sel.first),
            ),
            if (_accountMode == 'service_supplier')
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: Text(
                  'Offer repair, cleaning, salon, delivery & home services (KYC approval required).',
                  style: TextStyle(fontSize: 11, color: DZoneTheme.emerald, fontWeight: FontWeight.w600),
                ),
              ),
          ],

          if (_authTab == _AuthTab.forgot && _forgotStepVerify) ...[
            if (_onScreenResetCode.isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFECFDF5),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: DZoneTheme.emerald),
                ),
                child: Text(
                  'Your 6-digit verification code: $_onScreenResetCode',
                  style: const TextStyle(fontWeight: FontWeight.w800, color: DZoneTheme.emerald),
                ),
              ),
            ],
            const SizedBox(height: 10),
            TextField(
              controller: _resetCodeCtrl,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: '6-digit Reset Code'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _newPassCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'New Password (min 6 chars)'),
            ),
          ],

          const SizedBox(height: 16),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: DZoneTheme.crimson,
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
            onPressed: _busy ? null : () => _submitAuth(s),
            child: Text(
              _busy
                  ? 'Please wait...'
                  : _authTab == _AuthTab.register
                      ? (_accountMode == 'service_supplier'
                          ? 'Create Service Seller Account'
                          : _accountMode == 'seller'
                              ? 'Create Seller Account'
                              : 'Create Account')
                      : _authTab == _AuthTab.forgot
                          ? (_forgotStepVerify ? 'Update Password' : 'Send Reset Code')
                          : 'Sign In',
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _submitAuth(AppStore s) async {
    setState(() {
      _busy = true;
      _authNotice = '';
    });
    try {
      if (_authTab == _AuthTab.register) {
        await s.register(_emailCtrl.text, _passCtrl.text, _nameCtrl.text, _accountMode);
        if (mounted) setState(() => _addingAccount = false);
        _toast('Account created & synced!');
        if (_accountMode == 'seller' && mounted) {
          _push(SellerStudioScreen(store: s), refreshOnPop: true);
        } else if (_accountMode == 'service_supplier' && mounted) {
          _push(ServiceSupplierScreen(store: s), refreshOnPop: true);
        }
      } else if (_authTab == _AuthTab.signIn) {
        await s.login(_emailCtrl.text, _passCtrl.text);
        if (mounted) setState(() => _addingAccount = false);
        _toast('Signed in & synced!');
        if (_accountMode == 'seller' && mounted) {
          _push(SellerStudioScreen(store: s), refreshOnPop: true);
        } else if (_accountMode == 'service_supplier' && mounted) {
          _push(ServiceSupplierScreen(store: s), refreshOnPop: true);
        }
      } else {
        if (!_forgotStepVerify) {
          final res = await s.api.requestPasswordReset(_emailCtrl.text);
          setState(() {
            _forgotStepVerify = true;
            _onScreenResetCode = res.verificationCode;
            _authNotice = res.message;
          });
          _toast('Reset code generated!');
        } else {
          final msg = await s.api.confirmPasswordReset(
            email: _emailCtrl.text,
            code: _resetCodeCtrl.text,
            newPassword: _newPassCtrl.text,
          );
          setState(() {
            _authTab = _AuthTab.signIn;
            _forgotStepVerify = false;
            _onScreenResetCode = '';
            _resetCodeCtrl.clear();
            _newPassCtrl.clear();
            _authNotice = msg;
          });
          _toast(msg);
        }
      }
    } catch (e) {
      setState(() => _authNotice = e.toString());
      _toast(e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _buildSignedInContent(AppStore s) {
    final name = s.profile?.displayName.isNotEmpty == true ? s.profile!.displayName : (s.user?.displayName ?? 'Member');
    final roleLabel = s.isAdmin
        ? 'ADMIN'
        : s.isEmployee
            ? 'EMPLOYEE'
            : (s.profile?.accountMode ?? s.user?.accountMode) == 'service_supplier'
                ? 'SERVICE SELLER'
                : s.isSellerMode
                    ? 'SELLER'
                    : 'BUYER';
    return Column(
      children: [
        // Branded Profile + Wallet Card
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF271215), Color(0xFFA6153A)],
            ),
            borderRadius: BorderRadius.circular(18),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 26,
                backgroundColor: const Color(0xFFFBEAD9),
                child: Text(
                  name.isNotEmpty ? name.substring(0, 1).toUpperCase() : 'D',
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: DZoneTheme.crimson),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
                        ),
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(8)),
                          child: Text(roleLabel, style: const TextStyle(color: Colors.white, fontSize: 9, fontWeight: FontWeight.w800)),
                        ),
                      ],
                    ),
                    Text(s.user?.email ?? '', style: const TextStyle(color: Color(0xFFFBEAD9), fontSize: 12)),
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFFBEB),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        'Wallet: ${formatINR(s.walletPoints)} (${s.walletPoints} pts)',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF92400E)),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        // Native Feature Workspaces Hub
        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.favorite_outline_rounded, color: DZoneTheme.crimson),
                title: Text('Wishlist & Monthly List (${s.wishlistIds.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Saved items & repeat grocery staples'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _push(WishlistScreen(store: s)),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.location_on_outlined, color: DZoneTheme.crimson),
                title: Text('My Addresses (${s.savedAddresses.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Auto-saved checkout addresses · Edit or set default'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _push(SavedAddressesScreen(store: s)),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.credit_card_outlined, color: DZoneTheme.ink),
                title: Text('My Bank Cards (${s.savedCards.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Masked cards only · One-tap checkout suggestions'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _push(SavedCardsScreen(store: s)),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.storefront_outlined, color: DZoneTheme.sapphire),
                title: const Text('Seller Studio', style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(
                  s.sellerKyc == null
                      ? 'KYC required before selling · Tap to submit proof'
                      : s.sellerKyc!.isVerified
                          ? 'KYC VERIFIED · Manage inventory, orders & payouts'
                          : s.sellerKyc!.isPending
                              ? 'WAITING FOR ADMIN APPROVAL · KYC under review'
                              : 'ACTION REQUIRED · KYC rejected, resubmit proof',
                  style: TextStyle(
                    fontSize: 12,
                    color: s.sellerKyc?.isVerified == true
                        ? DZoneTheme.emerald
                        : s.sellerKyc?.isPending == true
                            ? const Color(0xFFB45309)
                            : DZoneTheme.crimson,
                  ),
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _push(SellerStudioScreen(store: s), refreshOnPop: true),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.handyman_outlined, color: DZoneTheme.emerald),
                title: const Text('Service Pro Studio', style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(
                  s.serviceSupplierKyc == null
                      ? 'KYC required before going online · Tap to submit proof'
                      : s.serviceSupplierKyc!.isVerified
                          ? '${s.myServiceProvider?.isOnline == true ? "ONLINE" : "OFFLINE"} · KYC VERIFIED'
                          : s.serviceSupplierKyc!.isPending
                              ? 'WAITING FOR ADMIN APPROVAL · KYC under review'
                              : 'ACTION REQUIRED · KYC rejected, resubmit proof',
                  style: TextStyle(
                    fontSize: 12,
                    color: s.serviceSupplierKyc?.isVerified == true
                        ? DZoneTheme.emerald
                        : s.serviceSupplierKyc?.isPending == true
                            ? const Color(0xFFB45309)
                            : DZoneTheme.crimson,
                  ),
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _push(ServiceSupplierScreen(store: s), refreshOnPop: true),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.support_agent_outlined, color: DZoneTheme.orange),
                title: Text('Customer Support (${s.supportTickets.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Tickets, photo slips, chat & assisted orders'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _push(SupportScreen(store: s)),
              ),
              if (s.isStaff) ...[
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.local_shipping_outlined, color: DZoneTheme.sapphire),
                  title: const Text('Employee Operations Portal', style: TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: const Text('Support queue, rider GPS dispatch & radar'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _push(EmployeePortalScreen(store: s)),
                ),
              ],
              if (s.isAdmin) ...[
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.admin_panel_settings_outlined, color: DZoneTheme.crimson),
                  title: const Text('Admin Dashboard', style: TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: const Text('GMV, KYC approvals, catalog & payouts'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _push(AdminDashboardScreen(store: s), refreshOnPop: true),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 12),

        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.edit_location_alt_outlined, color: DZoneTheme.crimson),
                title: const Text('Edit Profile & Address', style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(
                  [s.profile?.addressLine ?? '', s.profile?.city ?? '', s.profile?.postalCode ?? '']
                      .where((e) => e.isNotEmpty)
                      .join(', '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _openEditProfileSheet(s),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.my_location, color: DZoneTheme.emerald),
                title: const Text('Detect Current GPS Location', style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(s.location.displayLabel),
                onTap: () async {
                  await s.autoDetectLocation();
                  _toast('Location updated: ${s.location.displayLabel}');
                },
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.switch_account_outlined, color: DZoneTheme.sapphire),
                title: Text('Switch Account (${s.savedAccounts.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Switch instantly without password or permission prompts'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _openSwitchAccountSheet(s),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.logout, color: DZoneTheme.crimson),
                title: const Text('Sign Out', style: TextStyle(fontWeight: FontWeight.w700, color: DZoneTheme.crimson)),
                subtitle: const Text('Keeps account saved for 1-tap switch back', style: TextStyle(fontSize: 11)),
                onTap: () async {
                  await s.signOut();
                  if (mounted) setState(() => _addingAccount = false);
                  _toast('Signed out. You can switch back anytime.');
                },
              ),
            ],
          ),
        ),
      ],
    );
  }

  void _openEditProfileSheet(AppStore s) {
    final nameCtrl = TextEditingController(text: s.profile?.displayName ?? s.user?.displayName ?? '');
    final phoneCtrl = TextEditingController(text: s.profile?.phone ?? '');
    final addrCtrl = TextEditingController(text: s.profile?.addressLine ?? '');
    final cityCtrl = TextEditingController(text: s.profile?.city ?? s.location.city);
    final pinCtrl = TextEditingController(text: s.profile?.postalCode ?? s.location.postalCode);
    var mode = s.profile?.accountMode ?? s.user?.accountMode ?? 'buyer';
    var saving = false;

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
                const Text('Edit Profile (Buyer & Seller)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
                const SizedBox(height: 8),
                TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone')),
                const SizedBox(height: 8),
                TextField(controller: addrCtrl, decoration: const InputDecoration(labelText: 'Address Line')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN Code'))),
                  ],
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: (mode == 'seller' || mode == 'service_supplier') ? mode : 'buyer',
                  decoration: const InputDecoration(labelText: 'Account Mode'),
                  items: const [
                    DropdownMenuItem(value: 'buyer', child: Text('Buyer / Customer')),
                    DropdownMenuItem(value: 'seller', child: Text('Seller / Store Owner')),
                    DropdownMenuItem(value: 'service_supplier', child: Text('Service Seller / Pro')),
                  ],
                  onChanged: (v) {
                    if (v != null) setSheet(() => mode = v);
                  },
                ),
                const SizedBox(height: 14),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: DZoneTheme.crimson,
                    minimumSize: const Size.fromHeight(46),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: saving
                      ? null
                      : () async {
                          setSheet(() => saving = true);
                          try {
                            await s.updateProfile(
                              displayName: nameCtrl.text,
                              phone: phoneCtrl.text,
                              addressLine: addrCtrl.text,
                              city: cityCtrl.text,
                              postalCode: pinCtrl.text,
                              accountMode: mode,
                            );
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast('Profile saved & synced across all devices!');
                          } catch (e) {
                            _toast(e.toString());
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Profile'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showServerDialog(AppStore s) {
    final ctrl = TextEditingController(text: s.api.baseUrl);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cloud Server URL'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(hintText: 'https://dzone-marketplace.onrender.com'),
        ),
        actions: [
          TextButton(
            onPressed: () {
              s.setServerUrl('https://dzone-marketplace.onrender.com');
              Navigator.pop(ctx);
            },
            child: const Text('Reset'),
          ),
          FilledButton(
            onPressed: () {
              s.setServerUrl(ctrl.text);
              Navigator.pop(ctx);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }
}
