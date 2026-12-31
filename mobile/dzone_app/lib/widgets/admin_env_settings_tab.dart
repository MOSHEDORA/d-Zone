import 'package:flutter/material.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

/// Encrypted API Keys & Environment Variables management tab inside the mobile
/// Admin Dashboard. Mirrors web `AdminEnvSettingsPanel.tsx`.
class AdminEnvSettingsTab extends StatefulWidget {
  final AppStore store;

  const AdminEnvSettingsTab({super.key, required this.store});

  @override
  State<AdminEnvSettingsTab> createState() => _AdminEnvSettingsTabState();
}

class _AdminEnvSettingsTabState extends State<AdminEnvSettingsTab> {
  bool _loading = true;
  String _error = '';
  String _category = 'all';
  String _query = '';
  String? _busyKey;
  List<Map<String, dynamic>> _settings = [];
  List<Map<String, dynamic>> _categories = [];
  List<Map<String, dynamic>> _protectedKeys = [];
  int _configuredCount = 0;
  int _adminOverrideCount = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final data = await widget.store.api.fetchAdminEnvSettings();
      _applyPayload(data);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _applyPayload(Map<String, dynamic> data) {
    final sRaw = data['settings'];
    final cRaw = data['categories'];
    final pRaw = data['protectedKeys'];
    setState(() {
      _settings = sRaw is List
          ? sRaw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
          : [];
      _categories = cRaw is List
          ? cRaw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
          : [];
      _protectedKeys = pRaw is List
          ? pRaw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
          : [];
      _configuredCount = (data['configuredCount'] as num?)?.toInt() ?? 0;
      _adminOverrideCount = (data['adminOverrideCount'] as num?)?.toInt() ?? 0;
    });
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

  Future<void> _openEditDialog(Map<String, dynamic> item) async {
    final key = (item['key'] ?? '').toString();
    final label = (item['label'] ?? key).toString();
    final desc = (item['description'] ?? '').toString();
    final isSecret = item['isSecret'] == true;
    final valueType = (item['valueType'] ?? 'string').toString();
    final currentMasked = (item['maskedValue'] ?? '').toString();
    final category = (item['category'] ?? 'custom').toString();
    final ctrl = TextEditingController(text: isSecret ? '' : currentMasked);
    String boolVal = currentMasked.toLowerCase() == 'true' ? 'true' : 'false';
    bool obscure = isSecret;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          backgroundColor: Colors.white,
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(label, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: DZoneTheme.ink)),
              const SizedBox(height: 2),
              Text(key, style: const TextStyle(fontSize: 11, fontFamily: 'monospace', color: DZoneTheme.muted)),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (desc.isNotEmpty) ...[
                Text(desc, style: const TextStyle(fontSize: 12, color: DZoneTheme.muted, height: 1.35)),
                const SizedBox(height: 12),
              ],
              if (valueType == 'boolean')
                DropdownButtonFormField<String>(
                  initialValue: boolVal,
                  decoration: const InputDecoration(labelText: 'Value', border: OutlineInputBorder()),
                  items: const [
                    DropdownMenuItem(value: 'true', child: Text('true')),
                    DropdownMenuItem(value: 'false', child: Text('false')),
                  ],
                  onChanged: (v) => setLocal(() => boolVal = v ?? 'false'),
                )
              else
                TextField(
                  controller: ctrl,
                  obscureText: obscure,
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                  decoration: InputDecoration(
                    labelText: isSecret ? 'New secret value' : 'Value',
                    hintText: isSecret && currentMasked.isNotEmpty
                        ? 'Current: $currentMasked'
                        : 'Enter value...',
                    border: const OutlineInputBorder(),
                    suffixIcon: isSecret
                        ? IconButton(
                            icon: Icon(obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                            onPressed: () => setLocal(() => obscure = !obscure),
                          )
                        : null,
                  ),
                ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save Encrypted'),
            ),
          ],
        ),
      ),
    );
    if (saved != true) return;
    final nextVal = valueType == 'boolean' ? boolVal : ctrl.text.trim();
    if (nextVal.startsWith('••••')) return;
    setState(() => _busyKey = key);
    try {
      final res = await widget.store.api.saveAdminEnvSettings([
        {'key': key, 'value': nextVal, 'isSecret': isSecret, 'category': category},
      ]);
      final payload = res['payload'];
      if (payload is Map) _applyPayload(Map<String, dynamic>.from(payload));
      _toast('Saved $key (encrypted & live).');
    } catch (e) {
      _toast(e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _openAddCustomDialog() async {
    final keyCtrl = TextEditingController();
    final valCtrl = TextEditingController();
    bool isSecret = true;
    String category = 'custom';

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          backgroundColor: Colors.white,
          title: const Text('Add Custom Env / API Key', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: keyCtrl,
                  textCapitalization: TextCapitalization.characters,
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                  decoration: const InputDecoration(
                    labelText: 'ENV_KEY_NAME',
                    hintText: 'e.g. OPENAI_API_KEY',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: valCtrl,
                  obscureText: isSecret,
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                  decoration: const InputDecoration(
                    labelText: 'Value / API Key',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: category,
                  decoration: const InputDecoration(labelText: 'Category', border: OutlineInputBorder()),
                  items: (_categories.isNotEmpty
                          ? _categories
                          : [
                              {'id': 'custom', 'label': 'Custom Keys'}
                            ])
                      .map((c) => DropdownMenuItem(
                            value: (c['id'] ?? 'custom').toString(),
                            child: Text((c['label'] ?? 'Custom').toString()),
                          ))
                      .toList(),
                  onChanged: (v) => setLocal(() => category = v ?? 'custom'),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Mark as secret (mask on read)', style: TextStyle(fontSize: 12.5)),
                  value: isSecret,
                  onChanged: (v) => setLocal(() => isSecret = v),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: DZoneTheme.crimson),
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save Key'),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final normKey = keyCtrl.text.trim().toUpperCase().replaceAll(RegExp(r'[^A-Z0-9_]'), '_');
    if (!RegExp(r'^[A-Z][A-Z0-9_]{1,79}$').hasMatch(normKey)) {
      _toast('Use UPPER_SNAKE_CASE for the key name.', isError: true);
      return;
    }
    setState(() => _busyKey = normKey);
    try {
      final res = await widget.store.api.saveAdminEnvSettings([
        {'key': normKey, 'value': valCtrl.text.trim(), 'isSecret': isSecret, 'category': category},
      ]);
      final payload = res['payload'];
      if (payload is Map) _applyPayload(Map<String, dynamic>.from(payload));
      _toast('Added $normKey securely.');
    } catch (e) {
      _toast(e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _resetKey(String key) async {
    setState(() => _busyKey = key);
    try {
      final res = await widget.store.api.resetAdminEnvSetting(key);
      final payload = res['payload'];
      if (payload is Map) _applyPayload(Map<String, dynamic>.from(payload));
      _toast('Reset $key to server env / default.');
    } catch (e) {
      _toast(e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _query.trim().toLowerCase();
    final filtered = _settings.where((s) {
      final cat = (s['category'] ?? '').toString();
      if (_category != 'all' && cat != _category) return false;
      if (q.isEmpty) return true;
      return (s['key'] ?? '').toString().toLowerCase().contains(q) ||
          (s['label'] ?? '').toString().toLowerCase().contains(q) ||
          (s['description'] ?? '').toString().toLowerCase().contains(q);
    }).toList();

    return RefreshIndicator(
      color: DZoneTheme.crimson,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [DZoneTheme.ink, DZoneTheme.wine]),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.5)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.lock_rounded, color: DZoneTheme.gold, size: 16),
                    SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        'AES-256-GCM Encrypted API Keys & Env',
                        style: TextStyle(color: DZoneTheme.paper, fontSize: 14, fontWeight: FontWeight.w800),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 5),
                Text(
                  'Configured: $_configuredCount/${_settings.length} · Admin overrides: $_adminOverrideCount',
                  style: const TextStyle(color: Color(0xFFF2DFC7), fontSize: 11.5),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  children: [
                    FilledButton.icon(
                      style: FilledButton.styleFrom(
                        backgroundColor: DZoneTheme.gold,
                        foregroundColor: DZoneTheme.ink,
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      ),
                      onPressed: _openAddCustomDialog,
                      icon: const Icon(Icons.add_rounded, size: 16),
                      label: const Text('Add Custom Key', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            onChanged: (v) => setState(() => _query = v),
            decoration: InputDecoration(
              hintText: 'Search RAZORPAY, AMAZON, CUELINKS...',
              prefixIcon: const Icon(Icons.search_rounded, size: 18),
              isDense: true,
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 36,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text('All (${_settings.length})', style: const TextStyle(fontSize: 11)),
                    selected: _category == 'all',
                    onSelected: (_) => setState(() => _category = 'all'),
                  ),
                ),
                ..._categories.map((c) {
                  final id = (c['id'] ?? '').toString();
                  final lbl = (c['label'] ?? id).toString();
                  return Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(lbl, style: const TextStyle(fontSize: 11)),
                      selected: _category == id,
                      onSelected: (_) => setState(() => _category = id),
                    ),
                  );
                }),
              ],
            ),
          ),
          const SizedBox(height: 10),
          if (_error.isNotEmpty)
            Container(
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                color: const Color(0xFFFFF1F2),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFFDA4AF)),
              ),
              child: Text(_error, style: const TextStyle(fontSize: 12, color: DZoneTheme.crimson)),
            ),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 32),
              child: Center(child: CircularProgressIndicator(color: DZoneTheme.crimson)),
            )
          else
            ...filtered.map((s) {
              final key = (s['key'] ?? '').toString();
              final label = (s['label'] ?? key).toString();
              final source = (s['source'] ?? 'UNSET').toString();
              final configured = s['configured'] == true;
              final overridden = s['overridden'] == true;
              final isSecret = s['isSecret'] == true;
              final masked = (s['maskedValue'] ?? '').toString();
              final isBusy = _busyKey == key;

              final badgeColor = source == 'ADMIN_PANEL'
                  ? DZoneTheme.emerald
                  : (source == 'SERVER_ENV'
                      ? DZoneTheme.sapphire
                      : (source == 'DEFAULT' ? DZoneTheme.muted : const Color(0xFFB45309)));

              return Container(
                margin: const EdgeInsets.only(bottom: 9),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: configured ? DZoneTheme.border : const Color(0xFFFCD34D)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: DZoneTheme.ink)),
                              Text(key, style: const TextStyle(fontSize: 10.5, fontFamily: 'monospace', color: DZoneTheme.muted)),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                          decoration: BoxDecoration(
                            color: badgeColor.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(99),
                          ),
                          child: Text(
                            source.replaceAll('_', ' '),
                            style: TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: badgeColor),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    Text(
                      masked.isNotEmpty
                          ? (isSecret ? 'Stored: $masked (encrypted)' : 'Value: $masked')
                          : 'Not configured yet',
                      style: TextStyle(
                        fontSize: 11.5,
                        fontFamily: masked.isNotEmpty ? 'monospace' : null,
                        color: masked.isNotEmpty ? DZoneTheme.ink : DZoneTheme.muted,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        FilledButton.tonalIcon(
                          onPressed: isBusy ? null : () => _openEditDialog(s),
                          icon: Icon(isBusy ? Icons.hourglass_top_rounded : Icons.edit_rounded, size: 14),
                          label: Text(configured ? 'Update' : 'Set Key', style: const TextStyle(fontSize: 11.5)),
                        ),
                        if (overridden) ...[
                          const SizedBox(width: 8),
                          OutlinedButton.icon(
                            onPressed: isBusy ? null : () => _resetKey(key),
                            icon: const Icon(Icons.restart_alt_rounded, size: 14),
                            label: const Text('Reset', style: TextStyle(fontSize: 11.5)),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              );
            }),
          if (_protectedKeys.isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBF6),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: DZoneTheme.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Protected Bootstrap Keys (Server Env Only)',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: _protectedKeys
                        .map((p) => Chip(
                              avatar: const Icon(Icons.lock_rounded, size: 12),
                              label: Text((p['key'] ?? '').toString(), style: const TextStyle(fontSize: 10, fontFamily: 'monospace')),
                              visualDensity: VisualDensity.compact,
                            ))
                        .toList(),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
