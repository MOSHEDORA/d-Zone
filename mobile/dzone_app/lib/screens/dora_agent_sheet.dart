import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/dzone_image.dart';

class DoraAgentSheet extends StatefulWidget {
  final AppStore store;

  const DoraAgentSheet({super.key, required this.store});

  static Future<void> show(BuildContext context, AppStore store) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => DoraAgentSheet(store: store),
    );
  }

  @override
  State<DoraAgentSheet> createState() => _DoraAgentSheetState();
}

class _DoraMessage {
  final bool fromUser;
  final String text;
  final List<Product> products;
  final String targetSection;

  const _DoraMessage({
    required this.fromUser,
    required this.text,
    this.products = const [],
    this.targetSection = '',
  });
}

class _DoraAgentSheetState extends State<DoraAgentSheet> {
  final TextEditingController _ctrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();
  bool _sending = false;
  final List<_DoraMessage> _messages = const [
    _DoraMessage(
      fromUser: false,
      text: 'Hi! I am Dora, your D-Zone AI Shopping & Service Assistant. Ask me for product bundles, best deals, home repair pros, or seller tips!',
    ),
  ].toList();

  @override
  void dispose() {
    _ctrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _send(String text) async {
    final prompt = text.trim();
    if (prompt.isEmpty || _sending) return;
    _ctrl.clear();
    setState(() {
      _messages.add(_DoraMessage(fromUser: true, text: prompt));
      _sending = true;
    });
    _scrollToBottom();
    try {
      final res = await widget.store.api.askDora(
        prompt,
        context: {
          'city': widget.store.location.city,
          'postalCode': widget.store.location.postalCode,
          'section': widget.store.activeSection.name,
        },
      );
      if (mounted) {
        setState(() {
          _messages.add(_DoraMessage(
            fromUser: false,
            text: res.reply,
            products: res.recommendedProducts,
            targetSection: res.targetSection,
          ));
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _messages.add(_DoraMessage(
            fromUser: false,
            text: 'Could not reach Dora AI right now: $e',
          ));
        });
      }
    } finally {
      if (mounted) {
        setState(() => _sending = false);
        _scrollToBottom();
      }
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent + 120,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final h = MediaQuery.sizeOf(context).height * 0.82;
    return Container(
      height: h,
      decoration: const BoxDecoration(
        color: DZoneTheme.cream,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(16, 14, 10, 12),
            decoration: const BoxDecoration(
              gradient: LinearGradient(colors: [DZoneTheme.ink, Color(0xFF4A101D), DZoneTheme.crimson]),
              borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
              border: Border(bottom: BorderSide(color: DZoneTheme.gold, width: 1)),
            ),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.14),
                    shape: BoxShape.circle,
                    border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.6)),
                  ),
                  child: const Icon(Icons.auto_awesome_rounded, color: Color(0xFFFCE7CA), size: 20),
                ),
                const SizedBox(width: 10),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Dora AI Assistant', style: TextStyle(fontFamily: 'serif', color: DZoneTheme.paper, fontSize: 18, fontWeight: FontWeight.w700)),
                      Text('Powered by D-Zone Python ML Engine', style: TextStyle(color: DZoneTheme.gold, fontSize: 10.5, letterSpacing: 0.2)),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close, color: DZoneTheme.paper),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
          ),
          // Quick prompts
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
            child: Row(
              children: [
                'Best grocery essentials',
                'Suggest outfit under ₹1500',
                'Book AC repair pro',
                'How to become a Seller?',
              ].map((q) => Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ActionChip(
                      backgroundColor: Colors.white,
                      side: const BorderSide(color: DZoneTheme.border),
                      label: Text(q, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                      onPressed: () => _send(q),
                    ),
                  )).toList(),
            ),
          ),
          Expanded(
            child: ListView.builder(
              controller: _scrollCtrl,
              padding: const EdgeInsets.all(14),
              itemCount: _messages.length + (_sending ? 1 : 0),
              itemBuilder: (_, idx) {
                if (idx == _messages.length) {
                  return const Align(
                    alignment: Alignment.centerLeft,
                    child: Padding(
                      padding: EdgeInsets.all(10),
                      child: Text('Dora is thinking...', style: TextStyle(color: DZoneTheme.muted, fontSize: 12.5, fontStyle: FontStyle.italic)),
                    ),
                  );
                }
                final m = _messages[idx];
                return Align(
                  alignment: m.fromUser ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.82),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: m.fromUser ? DZoneTheme.crimson : Colors.white,
                      borderRadius: BorderRadius.circular(14),
                      border: m.fromUser ? null : Border.all(color: DZoneTheme.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          m.text,
                          style: TextStyle(
                            color: m.fromUser ? Colors.white : DZoneTheme.ink,
                            fontSize: 13,
                            height: 1.38,
                          ),
                        ),
                        if (m.targetSection.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          ActionChip(
                            avatar: const Icon(Icons.open_in_new_rounded, size: 14, color: DZoneTheme.sapphire),
                            label: Text(
                              'Go to ${m.targetSection[0].toUpperCase()}${m.targetSection.substring(1)}',
                              style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.sapphire),
                            ),
                            onPressed: () {
                              final t = m.targetSection.toLowerCase();
                              if (t.contains('grocer') || t.contains('kirana')) {
                                widget.store.setSection(StorefrontSection.groceries);
                              } else if (t.contains('food')) {
                                widget.store.setSection(StorefrontSection.food);
                              } else if (t.contains('pharm') || t.contains('med')) {
                                widget.store.setSection(StorefrontSection.pharmacy);
                              } else {
                                widget.store.setSection(StorefrontSection.marketplace);
                              }
                              Navigator.pop(context);
                            },
                          ),
                        ],
                        if (m.products.isNotEmpty) ...[
                          const SizedBox(height: 10),
                          ...m.products.take(4).map((p) => Container(
                                margin: const EdgeInsets.only(bottom: 6),
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: DZoneTheme.cream,
                                  borderRadius: BorderRadius.circular(10),
                                  border: Border.all(color: DZoneTheme.border),
                                ),
                                child: Row(
                                  children: [
                                    DZoneImage(
                                      imageUrl: p.galleryImages.isNotEmpty ? p.galleryImages.first : '',
                                      baseUrl: widget.store.api.baseUrl,
                                      width: 42,
                                      height: 42,
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(p.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                                          Text('${formatINR(p.price)} · ${p.storeName}', style: const TextStyle(fontSize: 11, color: DZoneTheme.muted)),
                                        ],
                                      ),
                                    ),
                                    TextButton(
                                      onPressed: p.isOutOfStock
                                          ? null
                                          : () async {
                                              if (!widget.store.isSignedIn) {
                                                ScaffoldMessenger.of(context).showSnackBar(
                                                  const SnackBar(content: Text('Please sign in to add items to your Bag.')),
                                                );
                                                return;
                                              }
                                              try {
                                                await widget.store.addToBag(p, p.sizes.first);
                                                if (context.mounted) {
                                                  ScaffoldMessenger.of(context).showSnackBar(
                                                    SnackBar(content: Text('${p.title} added to Bag!')),
                                                  );
                                                }
                                              } catch (e) {
                                                if (context.mounted) {
                                                  ScaffoldMessenger.of(context).showSnackBar(
                                                    SnackBar(content: Text(e.toString()), backgroundColor: DZoneTheme.crimson),
                                                  );
                                                }
                                              }
                                            },
                                      child: Text(p.isOutOfStock ? 'OOS' : '+ Bag', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
                                    ),
                                  ],
                                ),
                              )),
                        ],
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
              padding: EdgeInsets.fromLTRB(12, 8, 8, MediaQuery.viewInsetsOf(context).bottom + 10),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: DZoneTheme.border)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _ctrl,
                      textInputAction: TextInputAction.send,
                      onSubmitted: _send,
                      decoration: InputDecoration(
                        hintText: 'Ask Dora anything...',
                        isDense: true,
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(24)),
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: DZoneTheme.crimson),
                    onPressed: _sending ? null : () => _send(_ctrl.text),
                    icon: const Icon(Icons.send_rounded, color: Colors.white, size: 18),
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
