import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class SavedCardsScreen extends StatefulWidget {
  final AppStore store;

  const SavedCardsScreen({super.key, required this.store});

  @override
  State<SavedCardsScreen> createState() => _SavedCardsScreenState();
}

class _SavedCardsScreenState extends State<SavedCardsScreen> {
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

  void _openCardSheet({SavedCard? existing}) {
    final s = widget.store;
    final labelCtrl = TextEditingController(text: existing?.label ?? '');
    final holderCtrl = TextEditingController(
      text: existing?.cardholderName.isNotEmpty == true
          ? existing!.cardholderName
          : (s.profile?.displayName ?? s.user?.displayName ?? ''),
    );
    final numberCtrl = TextEditingController();
    final monthCtrl = TextEditingController(text: '${existing?.expiryMonth ?? 12}');
    final yearCtrl = TextEditingController(text: '${existing?.expiryYear ?? 2029}');
    bool isDefault = existing?.isDefault ?? s.savedCards.isEmpty;
    bool saving = false;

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
                Text(
                  existing == null ? 'Add Bank Card' : 'Edit ${existing.brand} •••• ${existing.last4}',
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFECFDF5),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.shield_outlined, size: 16, color: DZoneTheme.emerald),
                      SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          'For your security, only card brand, last 4 digits, holder name & expiry are saved — never your full card number or CVV.',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF065F46)),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                TextField(controller: labelCtrl, decoration: const InputDecoration(labelText: 'Card Nickname (e.g. HDFC Debit)')),
                const SizedBox(height: 8),
                TextField(controller: holderCtrl, decoration: const InputDecoration(labelText: 'Cardholder Name *')),
                if (existing == null) ...[
                  const SizedBox(height: 8),
                  TextField(
                    controller: numberCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Card Number (only brand & last 4 saved) *'),
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: monthCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(labelText: 'Expiry Month (1–12)'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: yearCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(labelText: 'Expiry Year (YYYY)'),
                      ),
                    ),
                  ],
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Set as default card', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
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
                          final brand = existing?.brand ?? detectCardBrand(numberCtrl.text);
                          final last4 = existing?.last4 ?? extractCardLast4(numberCtrl.text);
                          if (last4.length != 4) {
                            _toast('Enter a valid card number or last 4 digits.', isError: true);
                            return;
                          }
                          final expM = int.tryParse(monthCtrl.text.trim()) ?? 12;
                          final expY = int.tryParse(yearCtrl.text.trim()) ?? 2029;
                          setSheet(() => saving = true);
                          try {
                            await s.saveCard(
                              cardId: existing?.cardId,
                              label: labelCtrl.text,
                              cardholderName: holderCtrl.text,
                              brand: brand,
                              last4: last4,
                              expiryMonth: expM,
                              expiryYear: expY,
                              isDefault: isDefault,
                            );
                            numberCtrl.clear();
                            if (ctx.mounted) Navigator.pop(ctx);
                            _toast(existing == null ? 'Card saved securely (masked)!' : 'Card updated!');
                          } catch (e) {
                            _toast(e.toString(), isError: true);
                          } finally {
                            if (ctx.mounted) setSheet(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Saving...' : 'Save Card Securely', style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ),
        ),
      ),
    ).then((_) {
      labelCtrl.dispose();
      holderCtrl.dispose();
      numberCtrl.dispose();
      monthCtrl.dispose();
      yearCtrl.dispose();
    });
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.store,
      builder: (_, __) {
        final list = widget.store.savedCards;
        return Scaffold(
          appBar: AppBar(
            title: const Text('My Bank Cards', style: TextStyle(fontWeight: FontWeight.w800)),
            backgroundColor: DZoneTheme.topBarDark,
            actions: [
              IconButton(
                tooltip: 'Add Card',
                icon: const Icon(Icons.add_card_outlined),
                onPressed: () => _openCardSheet(),
              ),
            ],
          ),
          floatingActionButton: FloatingActionButton.extended(
            backgroundColor: DZoneTheme.crimson,
            foregroundColor: Colors.white,
            onPressed: () => _openCardSheet(),
            icon: const Icon(Icons.add_card),
            label: const Text('Add Card'),
          ),
          body: RefreshIndicator(
            color: DZoneTheme.crimson,
            onRefresh: () => widget.store.refreshSavedCards(),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 96),
              children: [
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: const Color(0xFFECFDF5),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: DZoneTheme.emerald.withValues(alpha: 0.35)),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.verified_user_outlined, size: 18, color: DZoneTheme.emerald),
                      SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Masked storage only: we store brand, last 4 digits & expiry for fast checkout suggestions — never full card numbers or CVV.',
                          style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: Color(0xFF065F46)),
                        ),
                      ),
                    ],
                  ),
                ),
                if (list.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 64, horizontal: 16),
                    child: Column(
                      children: [
                        Icon(Icons.credit_card_outlined, size: 54, color: DZoneTheme.muted),
                        SizedBox(height: 12),
                        Text('No saved cards yet', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                        SizedBox(height: 6),
                        Text(
                          'Add a bank card here or select Card at checkout to auto-save it masked for one-tap suggestions.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: DZoneTheme.muted, fontSize: 12.5),
                        ),
                      ],
                    ),
                  )
                else
                  ...list.map(
                    (c) => Container(
                      margin: const EdgeInsets.only(bottom: 12),
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFF271215), Color(0xFF3A1C24)],
                        ),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                '${c.brand.toUpperCase()} · ${c.label.isNotEmpty ? c.label : 'BANK CARD'}',
                                style: const TextStyle(color: Color(0xFFFBEAD9), fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 0.8),
                              ),
                              if (c.isDefault)
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(color: DZoneTheme.emerald, borderRadius: BorderRadius.circular(8)),
                                  child: const Text('DEFAULT', style: TextStyle(color: Colors.white, fontSize: 8.5, fontWeight: FontWeight.w900)),
                                ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          Text(
                            c.maskedNumber,
                            style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w700, letterSpacing: 2),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                c.cardholderName.isNotEmpty ? c.cardholderName : 'Card Holder',
                                style: const TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.w600),
                              ),
                              Text(
                                'EXP ${c.expiryFormatted}',
                                style: const TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.w700),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              TextButton.icon(
                                style: TextButton.styleFrom(foregroundColor: Colors.white),
                                onPressed: () => _openCardSheet(existing: c),
                                icon: const Icon(Icons.edit_outlined, size: 15),
                                label: const Text('Edit', style: TextStyle(fontSize: 12)),
                              ),
                              if (!c.isDefault)
                                TextButton(
                                  style: TextButton.styleFrom(foregroundColor: const Color(0xFF6EE7B7)),
                                  onPressed: () async {
                                    await widget.store.saveCard(
                                      cardId: c.cardId,
                                      label: c.label,
                                      cardholderName: c.cardholderName,
                                      brand: c.brand,
                                      last4: c.last4,
                                      expiryMonth: c.expiryMonth,
                                      expiryYear: c.expiryYear,
                                      isDefault: true,
                                    );
                                    _toast('Default card updated.');
                                  },
                                  child: const Text('Set Default', style: TextStyle(fontSize: 12)),
                                ),
                              const Spacer(),
                              IconButton(
                                tooltip: 'Delete card',
                                icon: const Icon(Icons.delete_outline, color: Color(0xFFFDA4AF), size: 20),
                                onPressed: () async {
                                  await widget.store.deleteSavedCard(c.cardId);
                                  _toast('Saved card deleted.');
                                },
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
        );
      },
    );
  }
}
