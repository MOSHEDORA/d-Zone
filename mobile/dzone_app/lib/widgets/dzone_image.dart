import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../theme/dzone_theme.dart';

/// Shared image widget for D-Zone mobile app.
///
/// Correctly renders:
/// - Standard `http://` and `https://` URLs
/// - Inline `data:image/...;base64,...` data URLs via [Image.memory]
/// - Backend JSON-wrapped images at `/api/store/product-images/{imageId}`
///   (which return `{ dataUrl: "data:image/..." }`, NOT raw image bytes)
class DZoneImage extends StatefulWidget {
  static String defaultBaseUrl = 'https://dzone-marketplace.onrender.com';
  static final Map<String, Uint8List> _memCache = {};
  static final Map<String, Future<Uint8List?>> _inFlight = {};

  final String imageUrl;
  final String? baseUrl;
  final BoxFit fit;
  final double? width;
  final double? height;
  final BorderRadius? borderRadius;
  final IconData fallbackIcon;
  final double fallbackIconSize;
  final Color? fallbackBg;

  const DZoneImage({
    super.key,
    required this.imageUrl,
    this.baseUrl,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.borderRadius,
    this.fallbackIcon = Icons.inventory_2_outlined,
    this.fallbackIconSize = 28,
    this.fallbackBg,
  });

  static Uint8List? decodeDataUrl(String dataUrl) {
    final idx = dataUrl.indexOf(',');
    if (idx < 0 || idx >= dataUrl.length - 1) return null;
    try {
      final raw = dataUrl.substring(idx + 1).replaceAll(RegExp(r'\s+'), '');
      return base64Decode(raw);
    } catch (_) {
      return null;
    }
  }

  static void seedCache(String key, String dataUrl) {
    final bytes = decodeDataUrl(dataUrl);
    if (bytes != null && bytes.isNotEmpty) {
      _memCache[key] = bytes;
    }
  }

  static bool isProductImageEndpoint(String url) {
    return url.contains('/api/store/product-images/') ||
        url.contains('/api/classifieds/images/');
  }

  static String resolveFullUrl(String raw, String base) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return '';
    if (trimmed.startsWith('data:image/')) return trimmed;
    final cleanBase = base.endsWith('/') ? base.substring(0, base.length - 1) : base;
    if (trimmed.startsWith('classified-img://')) {
      final id = trimmed.substring('classified-img://'.length);
      return '$cleanBase/api/classifieds/images/${Uri.encodeComponent(id)}';
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
    if (trimmed.startsWith('/')) return '$cleanBase$trimmed';
    return '$cleanBase/$trimmed';
  }

  static Future<Uint8List?> fetchProductImageBytes(String fullUrl) {
    final cached = _memCache[fullUrl];
    if (cached != null) return Future.value(cached);
    final existing = _inFlight[fullUrl];
    if (existing != null) return existing;

    final future = () async {
      try {
        final res = await http
            .get(Uri.parse(fullUrl), headers: {'Accept': 'application/json,image/*'})
            .timeout(const Duration(seconds: 20));
        if (res.statusCode < 200 || res.statusCode >= 300) return null;
        final ct = (res.headers['content-type'] ?? '').toLowerCase();
        if (ct.startsWith('image/')) {
          final bytes = res.bodyBytes;
          if (bytes.isNotEmpty) {
            _memCache[fullUrl] = bytes;
            return bytes;
          }
          return null;
        }
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        if (decoded is Map && decoded['dataUrl'] != null) {
          final dataUrl = decoded['dataUrl'].toString();
          final bytes = decodeDataUrl(dataUrl);
          if (bytes != null && bytes.isNotEmpty) {
            _memCache[fullUrl] = bytes;
            return bytes;
          }
        }
      } catch (_) {
        // Fallback icon displayed cleanly
      } finally {
        _inFlight.remove(fullUrl);
      }
      return null;
    }();
    _inFlight[fullUrl] = future;
    return future;
  }

  @override
  State<DZoneImage> createState() => _DZoneImageState();
}

class _DZoneImageState extends State<DZoneImage> {
  Uint8List? _bytes;
  bool _loading = false;
  bool _failed = false;
  String _loadedKey = '';

  @override
  void initState() {
    super.initState();
    _resolve();
  }

  @override
  void didUpdateWidget(covariant DZoneImage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.imageUrl != widget.imageUrl || oldWidget.baseUrl != widget.baseUrl) {
      _resolve();
    }
  }

  void _resolve() {
    final base = widget.baseUrl ?? DZoneImage.defaultBaseUrl;
    final full = DZoneImage.resolveFullUrl(widget.imageUrl, base);
    if (full == _loadedKey) return;
    _loadedKey = full;
    _bytes = null;
    _failed = false;
    _loading = false;

    if (full.isEmpty) {
      _failed = true;
      return;
    }

    if (full.startsWith('data:image/')) {
      final decoded = DZoneImage.decodeDataUrl(full);
      if (decoded != null && decoded.isNotEmpty) {
        _bytes = decoded;
      } else {
        _failed = true;
      }
      return;
    }

    if (DZoneImage.isProductImageEndpoint(full)) {
      final cached = DZoneImage._memCache[full];
      if (cached != null) {
        _bytes = cached;
        return;
      }
      _loading = true;
      DZoneImage.fetchProductImageBytes(full).then((bytes) {
        if (!mounted || _loadedKey != full) return;
        setState(() {
          _loading = false;
          _bytes = bytes;
          _failed = bytes == null;
        });
      });
    }
  }

  Widget _placeholder() {
    return Container(
      width: widget.width,
      height: widget.height,
      color: widget.fallbackBg ?? const Color(0xFFF3F4F6),
      alignment: Alignment.center,
      child: _loading
          ? const SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2, color: DZoneTheme.muted),
            )
          : Icon(widget.fallbackIcon, size: widget.fallbackIconSize, color: DZoneTheme.muted),
    );
  }

  @override
  Widget build(BuildContext context) {
    Widget child;
    if (_bytes != null) {
      child = Image.memory(
        _bytes!,
        width: widget.width,
        height: widget.height,
        fit: widget.fit,
        gaplessPlayback: true,
        errorBuilder: (_, __, ___) => _placeholder(),
      );
    } else if (_failed || _loading || _loadedKey.isEmpty) {
      child = _placeholder();
    } else {
      child = Image.network(
        _loadedKey,
        width: widget.width,
        height: widget.height,
        fit: widget.fit,
        errorBuilder: (_, __, ___) => _placeholder(),
      );
    }

    if (widget.borderRadius != null) {
      return ClipRRect(borderRadius: widget.borderRadius!, child: child);
    }
    return child;
  }
}
