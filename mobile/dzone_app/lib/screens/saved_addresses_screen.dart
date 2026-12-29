import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class SavedAddressesScreen extends StatefulWidget {
  final AppStore store;

  const SavedAddressesScreen({super.key, required this.store});

  @override
  State<SavedAddressesScreen> createState() => _SavedAddressesScreenState();
}

class _SavedAddressesScreenState extends State<SavedAddressesScreen> {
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

  void _openAddressSheet({SavedAddress? existing}) {
    final s = widget.store;
    String label = existing?.label.isNotEmpty == true ? existing!.label : 'Home';
    final nameCtrl = TextEditingController(
      text: existing?.recipientName.isNotEmpty == true
          ? existing!.recipientName
          : (s.profile?.displayName ?? s.user?.displayName ?? ''),
    );
    final phoneCtrl = TextEditingController(
      text: existing?.phone.isNotEmpty == true ? existing!.phone : (s.profile?.phone ?? ''),
    );
    final lineCtrl = TextEditingController(text: existing?.addressLine ?? '');
    final cityCtrl = TextEditingController(text: existing?.city ?? s.location.city);
    final pinCtrl = TextEditingController(text: existing?.postalCode ?? s.location.postalCode);
    bool isDefault = existing?.isDefault ?? s.savedAddresses.isEmpty;
    bool saving = false;
    bool locating = false;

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
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        existing == null ? 'Add Address' : 'Edit Saved Address',
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                      ),
                    ),
                    TextButton.icon(
                      onPressed: locating
                          ? null
                          : () async {
                              setSheet(() => locating = true);
                              await s.autoDetectLocation();
                              if (s.location.areaName.isNotEmpty && lineCtrl.text.trim().isEmpty) {
                                lineCtrl.text = s.location.areaName;
                              }
                              if (s.location.city.isNotEmpty) cityCtrl.text = s.location.city;
                              if (s.location.postalCode.isNotEmpty) pinCtrl.text = s.location.postalCode;
                              if (ctx.mounted) setSheet(() => locating = false);
                            },
                      icon: const Icon(Icons.my_location_rounded, size: 15),
                      label: Text(locating ? 'Locating...' : 'Use GPS', style: const TextStyle(fontSize: 12)),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: ['Home', 'Work', 'Other'].map((tag) {
                    final selected = label == tag;
                    return ChoiceChip(
                      label: Text(tag),
                      selected: selected,
                      onSelected: (_) => setSheet(() => label = tag),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 8),
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Recipient Name')),
                const SizedBox(height: 8),
                TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone Number')),
                const SizedBox(height: 8),
                TextField(controller: lineCtrl, decoration: const InputDecoration(labelText: 'Flat / Street / Area *')),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: cityCtrl, decoration: const InputDecoration(labelText: 'City *'))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: pinCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PIN Code'))),
                  ],
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Set as default address', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
                  value: isDefault,
                  onChanged: (v) => setSheet(() => isDefault = v),
                ),
                const SizedBox(height: 10),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: DZoneTheme.crimson,
                    minimumSize: const Size.fromHeight(46),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: saving
                      ? null
                      : () async {
                          if (lineCtrl.text.trim().length < 3 || cityCtrl.text.trim().length < 2) {
                            _toast('Enter a valid street address and city.', isError: true);
                            return;
                          }
                          setSheet(() => saving = true);
                          try {
                            await s.saveAddress(
                              addressId: existing?.addressId,
                              label: label,
                              recipientName: nameCtrl.text,
                              phone: phoneCtrl.text,
                              addressLine: lineCtrl.text,
                              city: cityCtrl.text,
                              postalCode: pinCtrl.text,
                              isDefault: isDefault,
                            );
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast(existing == null ? 'Address saved!' : 'Address updated!');
                          } catch (e) {
                            _toast(e.toString(), isError: true);
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Address', style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      nameCtrl.dispose();
      phoneCtrl.dispose();
      lineCtrl.dispose();
      cityCtrl.dispose();
      pinCtrl.dispose();
    });
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.store,
      builder: (_, __) {
        final list = widget.store.savedAddresses;
        return Scaffold(
          appBar: AppBar(
            title: const Text('My Addresses', style: TextStyle(fontWeight: FontWeight.w800)),
            backgroundColor: DZoneTheme.topBarDark,
            actions: [
              IconButton(
                tooltip: 'Add Address',
                icon: const Icon(Icons.add_location_alt_outlined),
                onPressed: () => _openAddressSheet(),
              ),
            ],
          ),
          floatingActionButton: FloatingActionButton.extended(
            backgroundColor: DZoneTheme.crimson,
            foregroundColor: Colors.white,
            onPressed: () => _openAddressSheet(),
            icon: const Icon(Icons.add),
            label: const Text('Add Address'),
          ),
          body: RefreshIndicator(
            color: DZoneTheme.crimson,
            onRefresh: () => widget.store.refreshSavedAddresses(),
            child: list.isEmpty
                ? ListView(
                    padding: const EdgeInsets.all(32),
                    children: const [
                      SizedBox(height: 100),
                      Icon(Icons.location_on_outlined, size: 54, color: DZoneTheme.muted),
                      SizedBox(height: 12),
                      Text('No saved addresses yet', textAlign: TextAlign.center, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                      SizedBox(height: 6),
                      Text(
                        'Any address used during checkout is saved automatically here, and suggested when typing your next order.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: DZoneTheme.muted, fontSize: 12.5),
                      ),
                    ],
                  )
                : ListView.separated(
                    padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
                    itemCount: list.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, idx) {
                      final a = list[idx];
                      return Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: a.isDefault ? DZoneTheme.emerald : DZoneTheme.border,
                            width: a.isDefault ? 1.4 : 1,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Icon(Icons.location_on_outlined, size: 18, color: DZoneTheme.crimson),
                                const SizedBox(width: 6),
                                Text(a.label.toUpperCase(), style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w900)),
                                if (a.isDefault) ...[
                                  const SizedBox(width: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                    decoration: BoxDecoration(color: const Color(0xFFECFDF5), borderRadius: BorderRadius.circular(8)),
                                    child: const Text('DEFAULT', style: TextStyle(color: DZoneTheme.emerald, fontSize: 9, fontWeight: FontWeight.w900)),
                                  ),
                                ],
                              ],
                            ),
                            const SizedBox(height: 6),
                            if (a.recipientName.isNotEmpty || a.phone.isNotEmpty)
                              Text(
                                [a.recipientName, a.phone].where((e) => e.isNotEmpty).join(' · '),
                                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
                              ),
                            const SizedBox(height: 2),
                            Text(a.formattedSummary, style: const TextStyle(fontSize: 12.5, color: Color(0xFF374151))),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                OutlinedButton.icon(
                                  onPressed: () => _openAddressSheet(existing: a),
                                  icon: const Icon(Icons.edit_outlined, size: 15),
                                  label: const Text('Edit', style: TextStyle(fontSize: 12)),
                                ),
                                const SizedBox(width: 8),
                                if (!a.isDefault)
                                  TextButton(
                                    onPressed: () async {
                                      await widget.store.saveAddress(
                                        addressId: a.addressId,
                                        label: a.label,
                                        recipientName: a.recipientName,
                                        phone: a.phone,
                                        addressLine: a.addressLine,
                                        city: a.city,
                                        postalCode: a.postalCode,
                                        isDefault: true,
                                      );
                                      _toast('Default address updated.');
                                    },
                                    child: const Text('Set Default', style: TextStyle(fontSize: 12)),
                                  ),
                                const Spacer(),
                                IconButton(
                                  tooltip: 'Delete address',
                                  icon: const Icon(Icons.delete_outline, color: DZoneTheme.crimson, size: 20),
                                  onPressed: () async {
                                    await widget.store.deleteSavedAddress(a.addressId);
                                    _toast('Address deleted.');
                                  },
                                ),
                              ],
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),
        );
      },
    );
  }
}
