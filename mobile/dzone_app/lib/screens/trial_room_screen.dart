import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../services/outfit_advisor.dart';
import '../theme/dzone_theme.dart';
import '../widgets/clothing_3d_mannequin.dart';
import '../widgets/dzone_image.dart';
import 'eyewear_ar_tab.dart';

class _StudioSwatchItem {
  final Product product;
  final Color hex;
  final bool isBottom;
  const _StudioSwatchItem({required this.product, required this.hex, required this.isBottom});
}

Product _mkSwatch({
  required String id,
  required String title,
  required String subCategory,
  required double price,
  required double mrp,
  required String color,
  required String fabric,
}) {
  return Product(
    productId: id,
    sellerId: 'atelier',
    storeName: 'Studio Swatch',
    title: title,
    brand: 'D-Zone Atelier',
    category: 'Apparel & Fashion',
    subCategory: subCategory,
    description: 'Studio preview piece for outfit pairing.',
    price: price,
    mrp: mrp,
    stock: 20,
    sizes: const ['S', 'M', 'L', 'XL'],
    sizeStock: const {'S': 5, 'M': 5, 'L': 5, 'XL': 5},
    color: color,
    imageUrl: '',
    imageUrls: const [],
    sellerCity: '',
    stockPincode: '',
    fabric: fabric,
    status: 'active',
  );
}

final List<_StudioSwatchItem> _kStudioSwatches = [
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-top-ivory', title: 'Ivory Linen Relaxed Shirt', subCategory: 'Shirt', price: 1699, mrp: 2499, color: 'Ivory', fabric: 'Linen'),
    hex: const Color(0xFFF3EDE0),
    isBottom: false,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-top-navy', title: 'Navy Oxford Button-Down', subCategory: 'Formal Shirt', price: 1899, mrp: 2799, color: 'Navy', fabric: 'Cotton'),
    hex: const Color(0xFF1E2A4A),
    isBottom: false,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-top-maroon', title: 'Crimson Heritage Kurta Shirt', subCategory: 'Kurta', price: 1599, mrp: 2299, color: 'Maroon', fabric: 'Cotton Silk'),
    hex: const Color(0xFF7A1C2C),
    isBottom: false,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-top-olive', title: 'Olive Knit Smart Polo', subCategory: 'Polo T-Shirt', price: 1199, mrp: 1799, color: 'Olive', fabric: 'Cotton'),
    hex: const Color(0xFF5D6644),
    isBottom: false,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-bot-indigo', title: 'Indigo Straight Denim Jeans', subCategory: 'Jeans', price: 2199, mrp: 3199, color: 'Indigo', fabric: 'Denim'),
    hex: const Color(0xFF2F4670),
    isBottom: true,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-bot-sand', title: 'Sand Tailored Cotton Chinos', subCategory: 'Chinos', price: 1899, mrp: 2699, color: 'Beige', fabric: 'Cotton'),
    hex: const Color(0xFFCBB89D),
    isBottom: true,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-bot-charcoal', title: 'Charcoal Formal Trousers', subCategory: 'Trousers', price: 2399, mrp: 3499, color: 'Charcoal', fabric: 'Wool Blend'),
    hex: const Color(0xFF353638),
    isBottom: true,
  ),
  _StudioSwatchItem(
    product: _mkSwatch(id: 'sw-bot-black', title: 'Obsidian Relaxed Cargo Pant', subCategory: 'Cargo Pant', price: 1699, mrp: 2499, color: 'Black', fabric: 'Cotton'),
    hex: const Color(0xFF1D1B1A),
    isBottom: true,
  ),
];

class TrialRoomScreen extends StatefulWidget {
  final AppStore store;
  final Product? initialProduct;

  const TrialRoomScreen({super.key, required this.store, this.initialProduct});

  @override
  State<TrialRoomScreen> createState() => _TrialRoomScreenState();
}

class _TrialRoomScreenState extends State<TrialRoomScreen> {
  final ImagePicker _picker = ImagePicker();
  File? _userPhoto;
  File? _sharedFaceFile;
  bool _use3DMannequin = true;
  String _modelPreset = 'male';
  Color _skinTone = const Color(0xFFC69069);

  late List<Product> _tops;
  late List<Product> _bottoms;
  Product? _selectedTop;
  Product? _selectedBottom;
  bool _tuckedIn = false;
  bool _showOriginal = false;
  bool _showBottomTab = false;
  bool _adding = false;

  Offset _topOffset = Offset.zero;
  Offset _bottomOffset = Offset.zero;
  double _topScale = 1.0;
  double _bottomScale = 1.0;

  @override
  void initState() {
    super.initState();
    final liveApparel = widget.store.products.where(isApparelProduct).toList();
    final liveTops = liveApparel.where((p) => classifyGarmentSlot(p) != GarmentSlot.bottom).toList();
    final liveBottoms = liveApparel.where((p) => classifyGarmentSlot(p) == GarmentSlot.bottom).toList();
    final swTops = _kStudioSwatches.where((e) => !e.isBottom).map((e) => e.product).toList();
    final swBots = _kStudioSwatches.where((e) => e.isBottom).map((e) => e.product).toList();
    _tops = [...liveTops, ...swTops];
    _bottoms = [...liveBottoms, ...swBots];
    _selectedTop = _tops.first;
    _selectedBottom = _bottoms.first;

    if (widget.initialProduct != null) {
      if (classifyGarmentSlot(widget.initialProduct!) == GarmentSlot.bottom) {
        _selectedBottom = widget.initialProduct;
        _showBottomTab = true;
      } else {
        _selectedTop = widget.initialProduct;
      }
    }
  }

  Color? _swatchHexFor(Product p) {
    for (final sw in _kStudioSwatches) {
      if (sw.product.productId == p.productId) return sw.hex;
    }
    return null;
  }

  Future<void> _pickPhoto(ImageSource source) async {
    try {
      final picked = await _picker.pickImage(source: source, maxWidth: 1200, imageQuality: 85);
      if (picked != null && mounted) {
        setState(() => _userPhoto = File(picked.path));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not pick photo: $e'), backgroundColor: DZoneTheme.ink),
        );
      }
    }
  }

  Future<void> _addOutfitToBag() async {
    final liveItems = [_selectedTop, _selectedBottom]
        .whereType<Product>()
        .where((p) => p.sellerId != 'atelier')
        .toList();
    if (liveItems.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Select a live store shirt/pant to add to Bag (swatches are previews).'),
          backgroundColor: DZoneTheme.ink,
        ),
      );
      return;
    }
    if (!widget.store.isSignedIn) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please sign in first to add items to your Bag.')),
      );
      return;
    }
    setState(() => _adding = true);
    try {
      for (final item in liveItems) {
        await widget.store.addToBag(item, item.sizes.first);
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Added ${liveItems.length == 2 ? "outfit" : liveItems.first.title} to Bag!'),
            backgroundColor: DZoneTheme.emerald,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _adding = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final eval = (_selectedTop != null && _selectedBottom != null)
        ? evaluateOutfitCombination(_selectedTop!, _selectedBottom!)
        : null;
    final betterBottoms = suggestBetterMatches(top: _selectedTop, bottom: _selectedBottom, candidates: _bottoms, swapBottom: true, limit: 2);
    final betterTops = suggestBetterMatches(top: _selectedTop, bottom: _selectedBottom, candidates: _tops, swapBottom: false, limit: 2);
    final items = _showBottomTab ? _bottoms : _tops;

    return DefaultTabController(
      length: 2,
      initialIndex: widget.initialProduct != null ? 1 : 0,
      child: Scaffold(
        backgroundColor: DZoneTheme.paper,
        appBar: AppBar(
          backgroundColor: DZoneTheme.ink,
          foregroundColor: DZoneTheme.paper,
          title: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('ATELIER TRIAL ROOM', style: TextStyle(fontSize: 9.5, letterSpacing: 1.5, color: DZoneTheme.gold)),
              Text('3D Specs AR & Outfits', style: TextStyle(fontFamily: 'serif', fontSize: 19, fontWeight: FontWeight.w600)),
            ],
          ),
          actions: [
            if (eval != null)
              Container(
                margin: const EdgeInsets.only(right: 12),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: eval.toneColor,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Text(
                  '★ ${eval.scoreOutOf10.toStringAsFixed(1)}/10',
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Colors.white),
                ),
              ),
          ],
          bottom: const TabBar(
            indicatorColor: DZoneTheme.gold,
            indicatorWeight: 3,
            labelColor: DZoneTheme.gold,
            unselectedLabelColor: Colors.white70,
            labelStyle: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
            tabs: [
              Tab(icon: Icon(Icons.visibility_rounded, size: 17), text: 'Specs AR (3D)'),
              Tab(icon: Icon(Icons.checkroom_rounded, size: 17), text: 'Shirts & Pants'),
            ],
          ),
        ),
        body: TabBarView(
          physics: const NeverScrollableScrollPhysics(),
          children: [
            EyewearArTab(
              store: widget.store,
              onFaceCaptured: (file) => setState(() => _sharedFaceFile = file),
            ),
            ListView(
              padding: const EdgeInsets.all(14),
              children: [
          // 3D Mannequin vs Full Photo Switcher + Quick Compare / Tuck
          Row(
            children: [
              Expanded(
                child: SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(
                      value: true,
                      icon: Icon(Icons.view_in_ar_rounded, size: 15),
                      label: Text('3D Mannequin', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                    ),
                    ButtonSegment(
                      value: false,
                      icon: Icon(Icons.person_outline_rounded, size: 15),
                      label: Text('Full Photo', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                    ),
                  ],
                  selected: {_use3DMannequin},
                  onSelectionChanged: (sel) => setState(() => _use3DMannequin = sel.first),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (!_use3DMannequin) ...[
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: DZoneTheme.ink, foregroundColor: DZoneTheme.paper),
                  onPressed: () => _pickPhoto(ImageSource.gallery),
                  icon: const Icon(Icons.photo_library_outlined, size: 16),
                  label: Text(_userPhoto == null ? 'Upload Photo' : 'Change Photo', style: const TextStyle(fontSize: 12)),
                ),
                OutlinedButton.icon(
                  onPressed: () => _pickPhoto(ImageSource.camera),
                  icon: const Icon(Icons.camera_alt_outlined, size: 16),
                  label: const Text('Camera', style: TextStyle(fontSize: 12)),
                ),
              ],
              FilterChip(
                selected: _showOriginal,
                label: Text(_showOriginal ? 'Original' : 'Compare', style: const TextStyle(fontSize: 11.5)),
                onSelected: (v) => setState(() => _showOriginal = v),
              ),
              FilterChip(
                selected: _tuckedIn,
                label: Text(_tuckedIn ? 'Tucked' : 'Untucked', style: const TextStyle(fontSize: 11.5)),
                onSelected: (v) => setState(() => _tuckedIn = v),
              ),
            ],
          ),
          const SizedBox(height: 10),

          if (_use3DMannequin)
            Clothing3DMannequin(
              store: widget.store,
              selectedTop: _selectedTop,
              selectedBottom: _selectedBottom,
              topSwatchColor: _selectedTop != null ? _swatchHexFor(_selectedTop!) : null,
              bottomSwatchColor: _selectedBottom != null ? _swatchHexFor(_selectedBottom!) : null,
              tuckedIn: _tuckedIn,
              showOriginal: _showOriginal,
              topScale: _topScale,
              bottomScale: _bottomScale,
              preset: _modelPreset,
              onPresetChanged: (p) => setState(() => _modelPreset = p),
              skinTone: _skinTone,
              onSkinToneChanged: (c) => setState(() => _skinTone = c),
              initialFaceFile: _sharedFaceFile,
              onFaceCaptured: (file) => setState(() => _sharedFaceFile = file),
            )
          else ...[
          // Live Interactive Fitting Mirror (Full Photo Overlay Mode)
          Container(
            height: 360,
            decoration: BoxDecoration(
              color: const Color(0xFFEAE3D8),
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: DZoneTheme.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Stack(
              alignment: Alignment.center,
              children: [
                if (_userPhoto != null)
                  Positioned.fill(child: Image.file(_userPhoto!, fit: BoxFit.cover))
                else
                  Positioned.fill(
                    child: CustomPaint(
                      painter: _CroquisPainter(preset: _modelPreset, skinTone: _skinTone),
                    ),
                  ),
                if (!_showOriginal) ...[
                  if (_tuckedIn) ...[
                    if (_selectedTop != null) _buildGarmentOverlay(_selectedTop!, false),
                    if (_selectedBottom != null) _buildGarmentOverlay(_selectedBottom!, true),
                  ] else ...[
                    if (_selectedBottom != null) _buildGarmentOverlay(_selectedBottom!, true),
                    if (_selectedTop != null) _buildGarmentOverlay(_selectedTop!, false),
                  ],
                ],
                Positioned(
                  top: 10,
                  left: 10,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: DZoneTheme.ink.withValues(alpha: 0.72),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Text('Drag shirt or pant to fit', style: TextStyle(color: Colors.white, fontSize: 10)),
                  ),
                ),
                Positioned(
                  top: 10,
                  right: 10,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.88),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(_userPhoto != null ? 'Private on device' : 'Studio model', style: const TextStyle(color: DZoneTheme.ink, fontSize: 10, fontWeight: FontWeight.w600)),
                  ),
                ),
              ],
            ),
          ),

          if (_userPhoto == null) ...[
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Wrap(
                  spacing: 6,
                  children: ['male', 'female', 'neutral'].map((preset) {
                    final active = _modelPreset == preset;
                    return ChoiceChip(
                      label: Text(preset[0].toUpperCase() + preset.substring(1), style: const TextStyle(fontSize: 11)),
                      selected: active,
                      selectedColor: DZoneTheme.ink,
                      labelStyle: TextStyle(color: active ? Colors.white : DZoneTheme.ink),
                      onSelected: (_) => setState(() => _modelPreset = preset),
                    );
                  }).toList(),
                ),
                Row(
                  children: const [Color(0xFFE0B896), Color(0xFFC69069), Color(0xFF8E5A3C)].map((c) {
                    return GestureDetector(
                      onTap: () => setState(() => _skinTone = c),
                      child: Container(
                        width: 22,
                        height: 22,
                        margin: const EdgeInsets.only(left: 6),
                        decoration: BoxDecoration(
                          color: c,
                          shape: BoxShape.circle,
                          border: Border.all(color: _skinTone == c ? DZoneTheme.ink : Colors.white, width: 2),
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ],
            ),
          ],
          ],

          // Size Sliders
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Top ${(100 * _topScale).round()}%', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                      Slider(
                        value: _topScale,
                        min: 0.65,
                        max: 1.45,
                        activeColor: DZoneTheme.crimson,
                        onChanged: (v) => setState(() => _topScale = v),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Pant ${(100 * _bottomScale).round()}%', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                      Slider(
                        value: _bottomScale,
                        min: 0.65,
                        max: 1.45,
                        activeColor: DZoneTheme.ink,
                        onChanged: (v) => setState(() => _bottomScale = v),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 14),

          // Shirt / Pant Wardrobe Picker
          Row(
            children: [
              Expanded(
                child: SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(value: false, label: Text('Shirts / Tops', style: TextStyle(fontSize: 12))),
                    ButtonSegment(value: true, label: Text('Pants / Jeans', style: TextStyle(fontSize: 12))),
                  ],
                  selected: {_showBottomTab},
                  onSelectionChanged: (sel) => setState(() => _showBottomTab = sel.first),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 112,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, idx) {
                final item = items[idx];
                final swHex = _swatchHexFor(item);
                final picked = _showBottomTab
                    ? _selectedBottom?.productId == item.productId
                    : _selectedTop?.productId == item.productId;
                return InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: () => setState(() {
                    if (_showBottomTab) {
                      _selectedBottom = item;
                    } else {
                      _selectedTop = item;
                    }
                  }),
                  child: Container(
                    width: 116,
                    padding: const EdgeInsets.all(7),
                    decoration: BoxDecoration(
                      color: picked ? const Color(0xFFFCFAF6) : Colors.white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: picked ? (_showBottomTab ? DZoneTheme.ink : DZoneTheme.crimson) : DZoneTheme.border,
                        width: picked ? 2 : 1,
                      ),
                    ),
                    child: Column(
                      children: [
                        Expanded(
                          child: swHex != null
                              ? CustomPaint(
                                  size: const Size(64, 54),
                                  painter: _GarmentSwatchPainter(color: swHex, isBottom: _showBottomTab),
                                )
                              : DZoneImage(imageUrl: item.imageUrl, baseUrl: widget.store.api.baseUrl, fit: BoxFit.contain),
                        ),
                        const SizedBox(height: 4),
                        Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),

          // Live Combination Rating & Stylist Verdict Card
          if (eval != null) ...[
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: DZoneTheme.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('VERDICT · ${eval.occasionTag.toUpperCase()}', style: const TextStyle(fontSize: 9.5, letterSpacing: 1.2, color: DZoneTheme.muted, fontWeight: FontWeight.w700)),
                          Text('${eval.scoreOutOf10.toStringAsFixed(1)} / 10', style: const TextStyle(fontFamily: 'serif', fontSize: 32, fontWeight: FontWeight.w700, color: DZoneTheme.ink)),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: eval.toneColor.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: eval.toneColor.withValues(alpha: 0.45)),
                        ),
                        child: Text(eval.verdict, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: eval.toneColor)),
                      ),
                    ],
                  ),
                  Row(
                    children: [
                      ...List.generate(5, (i) => Icon(
                            i < eval.stars.round() ? Icons.star_rounded : Icons.star_outline_rounded,
                            size: 18,
                            color: const Color(0xFFC7922B),
                          )),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          eval.isGood ? 'Good combination!' : 'Try swapping one piece',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text('${eval.topColor.name} + ${eval.bottomColor.name}: ${eval.headline}', style: const TextStyle(fontSize: 12, color: DZoneTheme.muted)),
                  const SizedBox(height: 10),
                  _ScoreBar(label: 'Color Harmony', val: eval.colorScore, max: 4.0, color: eval.toneColor),
                  _ScoreBar(label: 'Occasion Fit', val: eval.formalityScore, max: 2.5, color: eval.toneColor),
                  _ScoreBar(label: 'Fabric Texture', val: eval.fabricScore, max: 2.0, color: eval.toneColor),
                  _ScoreBar(label: 'Silhouette Balance', val: eval.proportionScore, max: 1.5, color: eval.toneColor),
                  const Divider(height: 20),
                  Text('Finishing touch: ${eval.stylingTip}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: DZoneTheme.emerald)),
                  if (betterBottoms.isNotEmpty || betterTops.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    const Text('BETTER MATCH SUGGESTIONS', style: TextStyle(fontSize: 9.5, letterSpacing: 1.2, color: DZoneTheme.muted, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 6),
                    ...betterBottoms.map((e) => _SwapRow(
                          title: 'Swap pant → ${e.key.title}',
                          score: e.value.scoreOutOf10,
                          onTap: () => setState(() => _selectedBottom = e.key),
                        )),
                    ...betterTops.map((e) => _SwapRow(
                          title: 'Swap top → ${e.key.title}',
                          score: e.value.scoreOutOf10,
                          onTap: () => setState(() => _selectedTop = e.key),
                        )),
                  ],
                ],
              ),
            ),
          ],

          const SizedBox(height: 14),
          FilledButton.icon(
            style: FilledButton.styleFrom(
              backgroundColor: DZoneTheme.crimson,
              minimumSize: const Size.fromHeight(48),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
            ),
            onPressed: _adding ? null : _addOutfitToBag,
            icon: const Icon(Icons.shopping_bag_outlined, size: 18),
            label: Text(_adding ? 'Adding...' : 'Add Live Outfit Items to Bag', style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
          const SizedBox(height: 20),
        ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildGarmentOverlay(Product p, bool isBottom) {
    final swHex = _swatchHexFor(p);
    final baseOffset = isBottom ? _bottomOffset : _topOffset;
    final scale = isBottom ? _bottomScale : _topScale;
    final baseTop = isBottom ? 162.0 : 78.0;
    final w = (isBottom ? 96.0 : 126.0) * scale;
    final h = (isBottom ? 148.0 : 112.0) * scale;

    return Positioned(
      top: baseTop + baseOffset.dy,
      left: 0,
      right: 0,
      child: Center(
        child: Transform.translate(
          offset: Offset(baseOffset.dx, 0),
          child: GestureDetector(
            onPanUpdate: (d) => setState(() {
              if (isBottom) {
                _bottomOffset += d.delta;
              } else {
                _topOffset += d.delta;
              }
            }),
            child: SizedBox(
              width: w,
              height: h,
              child: swHex != null
                  ? CustomPaint(painter: _GarmentSwatchPainter(color: swHex, isBottom: isBottom))
                  : DZoneImage(imageUrl: p.imageUrl, baseUrl: widget.store.api.baseUrl, fit: BoxFit.contain),
            ),
          ),
        ),
      ),
    );
  }
}

class _ScoreBar extends StatelessWidget {
  final String label;
  final double val;
  final double max;
  final Color color;
  const _ScoreBar({required this.label, required this.val, required this.max, required this.color});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(label, style: const TextStyle(fontSize: 11, color: DZoneTheme.muted)),
              Text('${val.toStringAsFixed(1)}/${max.toStringAsFixed(max == max.roundToDouble() ? 0 : 1)}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
            ],
          ),
          const SizedBox(height: 3),
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(
              value: (val / max).clamp(0.0, 1.0),
              minHeight: 5,
              backgroundColor: DZoneTheme.sand,
              valueColor: AlwaysStoppedAnimation<Color>(color),
            ),
          ),
        ],
      ),
    );
  }
}

class _SwapRow extends StatelessWidget {
  final String title;
  final double score;
  final VoidCallback onTap;
  const _SwapRow({required this.title, required this.score, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: const Color(0xFFFCFAF6),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Row(
            children: [
              Expanded(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700))),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(color: const Color(0xFFECFDF5), borderRadius: BorderRadius.circular(10)),
                child: Text(score.toStringAsFixed(1), style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: DZoneTheme.emerald)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CroquisPainter extends CustomPainter {
  final String preset;
  final Color skinTone;
  const _CroquisPainter({required this.preset, required this.skinTone});

  @override
  void paint(Canvas canvas, Size size) {
    final bgPaint = Paint()
      ..shader = const RadialGradient(
        center: Alignment(0, -0.35),
        radius: 0.9,
        colors: [Colors.white, Color(0xFFEFEAE0), Color(0xFFDDD4C5)],
      ).createShader(Offset.zero & size);
    canvas.drawRect(Offset.zero & size, bgPaint);

    final cx = size.width / 2;
    final sy = size.height / 360.0;
    final sW = (preset == 'female' ? 36.0 : preset == 'male' ? 44.0 : 40.0);
    final wW = (preset == 'female' ? 23.0 : preset == 'male' ? 30.0 : 26.0);
    final hW = (preset == 'female' ? 35.0 : preset == 'male' ? 32.0 : 33.0);

    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, 336 * sy), width: 92, height: 14),
      Paint()..color = DZoneTheme.ink.withValues(alpha: 0.1),
    );

    final body = Path()
      ..moveTo(cx - 9, 72 * sy)
      ..lineTo(cx - 9, 86 * sy)
      ..cubicTo(cx - 20, 88 * sy, cx - sW, 92 * sy, cx - sW - 5, 104 * sy)
      ..cubicTo(cx - sW - 12, 126 * sy, cx - sW - 14, 158 * sy, cx - sW - 10, 184 * sy)
      ..cubicTo(cx - sW - 8, 192 * sy, cx - sW, 192 * sy, cx - sW + 2, 182 * sy)
      ..lineTo(cx - sW + 10, 120 * sy)
      ..cubicTo(cx - sW + 10, 144 * sy, cx - wW, 162 * sy, cx - wW, 184 * sy)
      ..cubicTo(cx - hW, 198 * sy, cx - hW, 214 * sy, cx - hW, 232 * sy)
      ..lineTo(cx - 22, 328 * sy)
      ..cubicTo(cx - 22, 334 * sy, cx - 8, 334 * sy, cx - 8, 326 * sy)
      ..lineTo(cx, 234 * sy)
      ..lineTo(cx + 8, 326 * sy)
      ..cubicTo(cx + 8, 334 * sy, cx + 22, 334 * sy, cx + 22, 328 * sy)
      ..lineTo(cx + hW, 232 * sy)
      ..cubicTo(cx + hW, 214 * sy, cx + hW, 198 * sy, cx + wW, 184 * sy)
      ..cubicTo(cx + wW, 162 * sy, cx + sW - 10, 144 * sy, cx + sW - 10, 120 * sy)
      ..lineTo(cx + sW - 2, 182 * sy)
      ..cubicTo(cx + sW, 192 * sy, cx + sW + 8, 192 * sy, cx + sW + 10, 184 * sy)
      ..cubicTo(cx + sW + 14, 158 * sy, cx + sW + 12, 126 * sy, cx + sW + 5, 104 * sy)
      ..cubicTo(cx + sW, 92 * sy, cx + 20, 88 * sy, cx + 9, 86 * sy)
      ..lineTo(cx + 9, 72 * sy)
      ..close();

    canvas.drawPath(body, Paint()..color = skinTone);
    canvas.drawOval(Rect.fromCenter(center: Offset(cx, 48 * sy), width: 38, height: 46 * sy), Paint()..color = skinTone);
    final hair = Path()
      ..moveTo(cx - 20, 44 * sy)
      ..cubicTo(cx - 20, 18 * sy, cx + 20, 18 * sy, cx + 20, 44 * sy)
      ..cubicTo(cx + 12, 30 * sy, cx - 12, 30 * sy, cx - 20, 44 * sy)
      ..close();
    canvas.drawPath(hair, Paint()..color = const Color(0xFF2B2420));
  }

  @override
  bool shouldRepaint(covariant _CroquisPainter old) => old.preset != preset || old.skinTone != skinTone;
}

class _GarmentSwatchPainter extends CustomPainter {
  final Color color;
  final bool isBottom;
  const _GarmentSwatchPainter({required this.color, required this.isBottom});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final paint = Paint()..color = color;
    final stroke = Paint()
      ..color = Colors.black.withValues(alpha: 0.22)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2;

    if (!isBottom) {
      final path = Path()
        ..moveTo(w * 0.34, h * 0.12)
        ..quadraticBezierTo(w * 0.5, h * 0.2, w * 0.66, h * 0.12)
        ..lineTo(w * 0.82, h * 0.21)
        ..lineTo(w * 0.96, h * 0.48)
        ..lineTo(w * 0.80, h * 0.54)
        ..lineTo(w * 0.72, h * 0.37)
        ..lineTo(w * 0.72, h * 0.94)
        ..lineTo(w * 0.28, h * 0.94)
        ..lineTo(w * 0.28, h * 0.37)
        ..lineTo(w * 0.20, h * 0.54)
        ..lineTo(w * 0.04, h * 0.48)
        ..lineTo(w * 0.18, h * 0.21)
        ..close();
      canvas.drawPath(path, paint);
      canvas.drawPath(path, stroke);
      canvas.drawLine(Offset(w * 0.5, h * 0.20), Offset(w * 0.5, h * 0.93), stroke);
    } else {
      final path = Path()
        ..moveTo(w * 0.18, h * 0.05)
        ..lineTo(w * 0.82, h * 0.05)
        ..lineTo(w * 0.86, h * 0.96)
        ..lineTo(w * 0.58, h * 0.96)
        ..lineTo(w * 0.50, h * 0.36)
        ..lineTo(w * 0.42, h * 0.96)
        ..lineTo(w * 0.14, h * 0.96)
        ..close();
      canvas.drawPath(path, paint);
      canvas.drawPath(path, stroke);
      canvas.drawLine(Offset(w * 0.18, h * 0.12), Offset(w * 0.82, h * 0.12), stroke);
    }
  }

  @override
  bool shouldRepaint(covariant _GarmentSwatchPainter old) => old.color != color || old.isBottom != isBottom;
}
