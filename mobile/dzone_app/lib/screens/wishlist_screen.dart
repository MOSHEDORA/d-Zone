import 'package:flutter/material.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';

class WishlistScreen extends StatefulWidget {
  final AppStore store;

  const WishlistScreen({super.key, required this.store});

  @override
  State<WishlistScreen> createState() => _WishlistScreenState();
}

class _WishlistScreenState extends State<WishlistScreen> {
  bool _showShoppingList = false;
  bool _busy = false;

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
    final wish = s.wishlistProducts;
    final list = s.shoppingList;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Wishlist & Shopping List', style: TextStyle(fontWeight: FontWeight.w800)),
        backgroundColor: DZoneTheme.topBarDark,
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
            child: SegmentedButton<bool>(
              segments: [
                ButtonSegment(value: false, label: Text('Wishlist (${wish.length})')),
                ButtonSegment(value: true, label: Text('Monthly List (${list.length})')),
              ],
              selected: {_showShoppingList},
              onSelectionChanged: (v) => setState(() => _showShoppingList = v.first),
            ),
          ),
          if (_showShoppingList && list.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: DZoneTheme.emerald,
                  minimumSize: const Size.fromHeight(44),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() => _busy = true);
                        try {
                          await s.addAllShoppingListToBag();
                          _toast('All monthly list staples added to your Bag!');
                        } catch (e) {
                          _toast(e.toString());
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                icon: const Icon(Icons.add_shopping_cart_rounded, size: 18),
                label: Text(_busy ? 'Adding...' : 'Add All to Bag'),
              ),
            ),
          Expanded(
            child: RefreshIndicator(
              color: DZoneTheme.crimson,
              onRefresh: () => s.refreshAll(),
              child: _showShoppingList ? _buildShoppingList(s, list) : _buildWishlist(s, wish),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildWishlist(AppStore s, List<Product> items) {
    if (items.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 110),
          Icon(Icons.favorite_border_rounded, size: 52, color: DZoneTheme.muted),
          SizedBox(height: 10),
          Center(child: Text('Your wishlist is empty', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
          SizedBox(height: 4),
          Center(child: Text('Tap the heart icon on any product to save it here.', style: TextStyle(color: DZoneTheme.muted, fontSize: 12.5))),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: items.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, idx) {
        final p = items[idx];
        final img = p.resolveImageUrl(s.api.baseUrl);
        return Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SizedBox(
                  width: 68,
                  height: 68,
                  child: img.isNotEmpty
                      ? Image.network(
                          img,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(
                            color: const Color(0xFFF4F0EA),
                            child: const Icon(Icons.inventory_2_outlined),
                          ),
                        )
                      : Container(
                          color: const Color(0xFFF4F0EA),
                          child: const Icon(Icons.inventory_2_outlined),
                        ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                    Text(p.storeName, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Text(formatINR(p.price), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
                        if (p.mrp > p.price) ...[
                          const SizedBox(width: 6),
                          Text(
                            formatINR(p.mrp),
                            style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted, decoration: TextDecoration.lineThrough),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.tonal(
                            style: FilledButton.styleFrom(
                              backgroundColor: const Color(0xFFFFE4EA),
                              foregroundColor: DZoneTheme.crimson,
                              minimumSize: const Size.fromHeight(34),
                              padding: const EdgeInsets.symmetric(horizontal: 10),
                            ),
                            onPressed: () async {
                              try {
                                await s.addToBag(p, p.sizes.first);
                                _toast('Added to Bag!');
                              } catch (e) {
                                _toast(e.toString());
                              }
                            },
                            child: const Text('Move to Bag', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                          ),
                        ),
                        const SizedBox(width: 6),
                        IconButton(
                          tooltip: 'Add to Monthly List',
                          icon: const Icon(Icons.playlist_add_rounded, color: DZoneTheme.emerald),
                          onPressed: () async {
                            try {
                              await s.toggleShoppingList(p);
                              _toast('Updated Monthly List');
                            } catch (e) {
                              _toast(e.toString());
                            }
                          },
                        ),
                        IconButton(
                          tooltip: 'Remove',
                          icon: const Icon(Icons.delete_outline, color: DZoneTheme.crimson),
                          onPressed: () async {
                            try {
                              await s.toggleWishlist(p.productId);
                              _toast('Removed from wishlist');
                            } catch (e) {
                              _toast(e.toString());
                            }
                          },
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildShoppingList(AppStore s, List<ShoppingListItem> list) {
    if (list.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 110),
          Icon(Icons.checklist_rounded, size: 52, color: DZoneTheme.muted),
          SizedBox(height: 10),
          Center(child: Text('No monthly staples saved yet', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
          SizedBox(height: 4),
          Center(child: Text('Save repeat groceries & essentials from your Wishlist.', style: TextStyle(color: DZoneTheme.muted, fontSize: 12.5))),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: list.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (_, idx) {
        final item = list[idx];
        return Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Row(
            children: [
              const Icon(Icons.check_circle_outline, color: DZoneTheme.emerald),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text('${item.brand} · ${item.category}', style: const TextStyle(fontSize: 11.5, color: DZoneTheme.muted)),
                  ],
                ),
              ),
              Text(formatINR(item.price), style: const TextStyle(fontWeight: FontWeight.w800)),
              IconButton(
                icon: const Icon(Icons.close, size: 18, color: DZoneTheme.muted),
                onPressed: () async {
                  final match = s.products.where((p) => p.productId == item.productId).toList();
                  if (match.isNotEmpty) {
                    await s.toggleShoppingList(match.first);
                    _toast('Removed from Monthly List');
                  }
                },
              ),
            ],
          ),
        );
      },
    );
  }
}
