import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class AccountScreen extends StatefulWidget {
  final AppStore store;

  const AccountScreen({super.key, required this.store});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  bool _registerMode = false;
  bool _busy = false;
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  String _accountMode = 'buyer';

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _passCtrl.dispose();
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
    return Scaffold(
      appBar: AppBar(
        title: Text(s.isSignedIn ? 'My D-Zone Account' : 'Sign In to D-Zone', style: const TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
      ),
      body: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          if (!s.isSignedIn) _buildAuthCard(s) else _buildSignedInContent(s),
          const SizedBox(height: 16),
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
        border: Border.all(color: const Color(0xFFEFE6DA)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, label: Text('Sign In')),
              ButtonSegment(value: true, label: Text('Create Account')),
            ],
            selected: {_registerMode},
            onSelectionChanged: (v) => setState(() => _registerMode = v.first),
          ),
          const SizedBox(height: 14),
          if (_registerMode) ...[
            TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
            const SizedBox(height: 10),
          ],
          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'Email Address'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _passCtrl,
            obscureText: true,
            decoration: const InputDecoration(labelText: 'Password'),
          ),
          if (_registerMode) ...[
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _accountMode,
              decoration: const InputDecoration(labelText: 'Account Role'),
              items: const [
                DropdownMenuItem(value: 'buyer', child: Text('Buyer / Customer')),
                DropdownMenuItem(value: 'seller', child: Text('Seller / Store Owner')),
              ],
              onChanged: (v) {
                if (v != null) setState(() => _accountMode = v);
              },
            ),
          ],
          const SizedBox(height: 16),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: DZoneTheme.crimson,
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
            onPressed: _busy
                ? null
                : () async {
                    setState(() => _busy = true);
                    try {
                      if (_registerMode) {
                        await s.register(_emailCtrl.text, _passCtrl.text, _nameCtrl.text, _accountMode);
                        _toast('Account created & synced!');
                      } else {
                        await s.login(_emailCtrl.text, _passCtrl.text);
                        _toast('Signed in & synced!');
                      }
                    } catch (e) {
                      _toast(e.toString());
                    } finally {
                      if (mounted) setState(() => _busy = false);
                    }
                  },
            child: Text(_busy ? 'Please wait...' : (_registerMode ? 'Create Account' : 'Sign In')),
          ),
        ],
      ),
    );
  }

  Widget _buildSignedInContent(AppStore s) {
    final name = s.profile?.displayName.isNotEmpty == true ? s.profile!.displayName : (s.user?.displayName ?? 'Member');
    return Column(
      children: [
        // Branded Profile + Wallet Card
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF241016), Color(0xFF9E1B32)],
            ),
            borderRadius: BorderRadius.circular(18),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 26,
                backgroundColor: const Color(0xFFF6D8E0),
                child: Text(
                  name.substring(0, 1).toUpperCase(),
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: DZoneTheme.crimson),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
                    Text(s.user?.email ?? '', style: const TextStyle(color: Color(0xFFF6D8E0), fontSize: 12)),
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
                leading: const Icon(Icons.storefront_outlined, color: DZoneTheme.sapphire),
                title: const Text('Seller & Service Supplier Studio', style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Manage inventory, KYC proofs & live dispatch'),
                trailing: const Icon(Icons.open_in_new, size: 18),
                onTap: () async {
                  await launchUrl(Uri.parse(s.api.baseUrl), mode: LaunchMode.externalApplication);
                },
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.logout, color: DZoneTheme.crimson),
                title: const Text('Sign Out', style: TextStyle(fontWeight: FontWeight.w700, color: DZoneTheme.crimson)),
                onTap: () async {
                  await s.signOut();
                  _toast('Signed out');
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
                  initialValue: mode == 'seller' ? 'seller' : 'buyer',
                  decoration: const InputDecoration(labelText: 'Account Mode'),
                  items: const [
                    DropdownMenuItem(value: 'buyer', child: Text('Buyer / Customer')),
                    DropdownMenuItem(value: 'seller', child: Text('Seller / Store Owner')),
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
