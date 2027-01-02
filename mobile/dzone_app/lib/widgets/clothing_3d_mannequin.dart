import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';
import 'package:image_picker/image_picker.dart';

import '../models/dzone_models.dart';
import '../services/app_store.dart';
import '../services/outfit_advisor.dart';
import '../theme/dzone_theme.dart';

/// Interactive 360° 3D-shaded clothing mannequin that maps the user's face
/// from the front camera (or gallery) onto the head with auto skin-tone
/// matching, and dresses it with the selected shirt/top & pant/bottom.
class Clothing3DMannequin extends StatefulWidget {
  final AppStore store;
  final Product? selectedTop;
  final Product? selectedBottom;
  final Color? topSwatchColor;
  final Color? bottomSwatchColor;
  final bool tuckedIn;
  final bool showOriginal;
  final double topScale;
  final double bottomScale;
  final String preset;
  final ValueChanged<String> onPresetChanged;
  final Color skinTone;
  final ValueChanged<Color> onSkinToneChanged;
  final File? initialFaceFile;
  final ValueChanged<File>? onFaceCaptured;

  const Clothing3DMannequin({
    super.key,
    required this.store,
    required this.selectedTop,
    required this.selectedBottom,
    required this.topSwatchColor,
    required this.bottomSwatchColor,
    required this.tuckedIn,
    required this.showOriginal,
    required this.topScale,
    required this.bottomScale,
    required this.preset,
    required this.onPresetChanged,
    required this.skinTone,
    required this.onSkinToneChanged,
    this.initialFaceFile,
    this.onFaceCaptured,
  });

  @override
  State<Clothing3DMannequin> createState() => _Clothing3DMannequinState();
}

class _Clothing3DMannequinState extends State<Clothing3DMannequin>
    with SingleTickerProviderStateMixin {
  final ImagePicker _picker = ImagePicker();
  late final FaceDetector _faceDetector;
  late final AnimationController _spinCtrl;

  CameraController? _camera;
  CameraDescription? _activeCam;
  bool _cameraOpen = false;
  bool _capturing = false;
  String _statusMsg = '';

  double _yawDeg = 0.0;
  double _zoom = 1.0;
  bool _autoSpin = false;
  bool _showFaceControls = false;
  double _faceZoom = 1.0;
  double _faceOffsetY = 0.0;

  File? _faceFile;
  ui.Image? _faceImage;
  Rect? _faceBoxNorm; // normalized [0..1] bounding box inside _faceImage

  // Cache decoded network garment images by productId
  final Map<String, ui.Image> _garmentImages = {};
  final Set<String> _loadingGarments = {};

  double _lastTickVal = 0.0;
  double _dragStartX = 0.0;
  double _dragStartYaw = 0.0;

  @override
  void initState() {
    super.initState();
    _faceDetector = FaceDetector(
      options: FaceDetectorOptions(
        performanceMode: FaceDetectorMode.accurate,
        enableLandmarks: true,
      ),
    );
    _spinCtrl = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 10),
    )..addListener(() {
        if (!_autoSpin || !mounted) return;
        final delta = _spinCtrl.value - _lastTickVal;
        _lastTickVal = _spinCtrl.value;
        final step = delta >= 0 ? delta : (delta + 1.0);
        setState(() {
          var next = _yawDeg + step * 360.0;
          if (next > 180.0) next -= 360.0;
          _yawDeg = next;
        });
      });

    if (widget.initialFaceFile != null) {
      _loadFaceFile(widget.initialFaceFile!, notifyParent: false);
    }
    _ensureGarmentImage(widget.selectedTop, isSwatch: widget.topSwatchColor != null);
    _ensureGarmentImage(widget.selectedBottom, isSwatch: widget.bottomSwatchColor != null);
  }

  @override
  void didUpdateWidget(covariant Clothing3DMannequin oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialFaceFile != null &&
        widget.initialFaceFile?.path != oldWidget.initialFaceFile?.path &&
        widget.initialFaceFile?.path != _faceFile?.path) {
      _loadFaceFile(widget.initialFaceFile!, notifyParent: false);
    }
    if (widget.selectedTop?.productId != oldWidget.selectedTop?.productId) {
      _ensureGarmentImage(widget.selectedTop, isSwatch: widget.topSwatchColor != null);
    }
    if (widget.selectedBottom?.productId != oldWidget.selectedBottom?.productId) {
      _ensureGarmentImage(widget.selectedBottom, isSwatch: widget.bottomSwatchColor != null);
    }
  }

  @override
  void dispose() {
    _spinCtrl.dispose();
    _stopCamera(updateState: false);
    _faceDetector.close();
    _faceImage?.dispose();
    for (final img in _garmentImages.values) {
      img.dispose();
    }
    super.dispose();
  }

  void _toggleAutoSpin() {
    setState(() {
      _autoSpin = !_autoSpin;
      if (_autoSpin) {
        _lastTickVal = _spinCtrl.value;
        _spinCtrl.repeat();
      } else {
        _spinCtrl.stop();
      }
    });
  }

  Future<void> _ensureGarmentImage(Product? product, {required bool isSwatch}) async {
    if (product == null || isSwatch || product.imageUrl.trim().isEmpty) return;
    final id = product.productId;
    if (_garmentImages.containsKey(id) || _loadingGarments.contains(id)) return;
    _loadingGarments.add(id);
    try {
      final rawUrl = product.imageUrl.trim();
      final resolved = rawUrl.startsWith('http')
          ? rawUrl
          : '${widget.store.api.baseUrl.replaceAll(RegExp(r'/$'), '')}${rawUrl.startsWith('/') ? '' : '/'}$rawUrl';
      final uri = Uri.tryParse(resolved);
      if (uri == null) return;
      final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
      try {
        final req = await client.getUrl(uri);
        final res = await req.close();
        if (res.statusCode != 200) return;
        final builder = BytesBuilder(copy: false);
        await for (final chunk in res) {
          builder.add(chunk);
        }
        final bytes = builder.takeBytes();
        if (bytes.isEmpty) return;
        final codec = await ui.instantiateImageCodec(
          bytes,
          targetWidth: 360,
        );
        final frame = await codec.getNextFrame();
        if (!mounted) {
          frame.image.dispose();
          return;
        }
        setState(() {
          _garmentImages[id]?.dispose();
          _garmentImages[id] = frame.image;
        });
      } finally {
        client.close();
      }
    } catch (_) {
      // Silently fall back to color-detected 3D vector garment
    } finally {
      _loadingGarments.remove(id);
    }
  }

  Future<void> _startCamera() async {
    setState(() => _statusMsg = 'Opening front camera...');
    try {
      final cams = await availableCameras();
      if (cams.isEmpty) {
        setState(() => _statusMsg = 'No camera detected. Use Upload Face instead.');
        return;
      }
      _activeCam = cams.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
        orElse: () => cams.first,
      );
      await _stopCamera(updateState: false);
      final ctrl = CameraController(
        _activeCam!,
        ResolutionPreset.medium,
        enableAudio: false,
      );
      await ctrl.initialize();
      if (!mounted) {
        await ctrl.dispose();
        return;
      }
      setState(() {
        _camera = ctrl;
        _cameraOpen = true;
        _autoSpin = false;
        _spinCtrl.stop();
        _statusMsg = 'Align your face inside the golden oval, then tap Capture.';
      });
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Camera unavailable ($e). Try Camera Snap or Upload Face.');
      }
    }
  }

  Future<void> _stopCamera({bool updateState = true}) async {
    final ctrl = _camera;
    _camera = null;
    if (ctrl != null) {
      try {
        await ctrl.dispose();
      } catch (_) {}
    }
    if (updateState && mounted) {
      setState(() {
        _cameraOpen = false;
        _capturing = false;
      });
    }
  }

  Future<void> _captureFromLiveCamera() async {
    final ctrl = _camera;
    if (ctrl == null || !ctrl.value.isInitialized || _capturing) return;
    setState(() {
      _capturing = true;
      _statusMsg = 'Mapping your face onto the 3D mannequin...';
    });
    try {
      final shot = await ctrl.takePicture();
      final bytes = await shot.readAsBytes();
      final file = File(shot.path);
      await _stopCamera(updateState: true);
      await _loadFaceBytes(bytes, file: file, notifyParent: true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _capturing = false;
          _statusMsg = 'Could not capture face: $e';
        });
      }
    }
  }

  Future<void> _pickFace(ImageSource source) async {
    if (_cameraOpen) {
      await _stopCamera(updateState: true);
    }
    try {
      final picked = await _picker.pickImage(
        source: source,
        preferredCameraDevice: source == ImageSource.camera ? CameraDevice.front : CameraDevice.rear,
        maxWidth: 1024,
        maxHeight: 1280,
        imageQuality: 90,
      );
      if (picked == null || !mounted) return;
      final bytes = await picked.readAsBytes();
      File? file;
      try {
        final candidate = File(picked.path);
        if (await candidate.exists()) file = candidate;
      } catch (_) {}
      await _loadFaceBytes(bytes, file: file, notifyParent: true);
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Could not load face photo: $e');
      }
    }
  }

  Future<void> _loadFaceFile(File file, {required bool notifyParent}) async {
    try {
      if (!await file.exists()) return;
      final bytes = await file.readAsBytes();
      await _loadFaceBytes(bytes, file: file, notifyParent: notifyParent);
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Could not read face image: $e');
      }
    }
  }

  Future<void> _loadFaceBytes(
    Uint8List bytes, {
    File? file,
    required bool notifyParent,
  }) async {
    if (bytes.isEmpty) {
      if (mounted) setState(() => _statusMsg = 'Selected photo was empty. Try another image.');
      return;
    }
    ui.Image? decoded;
    try {
      final codec = await ui.instantiateImageCodec(bytes, targetWidth: 640);
      final frame = await codec.getNextFrame();
      decoded = frame.image;
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Unsupported image format — please select a JPG or PNG selfie.');
      }
      return;
    }

    File resolvedFile;
    if (file != null && file.existsSync()) {
      resolvedFile = file;
    } else {
      resolvedFile = File('${Directory.systemTemp.path}/dzone_face_${DateTime.now().millisecondsSinceEpoch}.jpg');
      await resolvedFile.writeAsBytes(bytes, flush: true);
    }

    Rect? faceNorm;
    try {
      final faces = await _faceDetector.processImage(InputImage.fromFilePath(resolvedFile.path));
      if (faces.isNotEmpty) {
        final b = faces.first.boundingBox;
        double iw = decoded.width.toDouble();
        double ih = decoded.height.toDouble();
        try {
          final fullCodec = await ui.instantiateImageCodec(bytes);
          final fullFrame = await fullCodec.getNextFrame();
          iw = fullFrame.image.width.toDouble();
          ih = fullFrame.image.height.toDouble();
          fullFrame.image.dispose();
        } catch (_) {}
        if (b.right > iw * 1.05 || b.bottom > ih * 1.05) {
          final tmp = iw;
          iw = ih;
          ih = tmp;
        }
        // Expand slightly to include forehead, cheeks, and chin cleanly
        final cx = b.center.dx;
        final cy = b.center.dy - b.height * 0.04;
        final halfW = b.width * 0.56;
        final halfH = b.height * 0.62;
        final candidate = Rect.fromLTRB(
          ((cx - halfW) / math.max(1.0, iw)).clamp(0.0, 1.0),
          ((cy - halfH) / math.max(1.0, ih)).clamp(0.0, 1.0),
          ((cx + halfW) / math.max(1.0, iw)).clamp(0.0, 1.0),
          ((cy + halfH) / math.max(1.0, ih)).clamp(0.0, 1.0),
        );
        if (candidate.width >= 0.08 && candidate.height >= 0.08) {
          faceNorm = candidate;
        }
      }
    } catch (_) {
      // ML Kit optional fallback: crop centered oval
    }

    final sampledTone = await _sampleSkinTone(decoded, faceNorm);
    if (!mounted) {
      decoded.dispose();
      return;
    }
    final oldFace = _faceImage;
    setState(() {
      _faceFile = resolvedFile;
      _faceImage = decoded;
      _faceBoxNorm = faceNorm;
      _autoSpin = false;
      _spinCtrl.stop();
      _yawDeg = 0.0;
      _statusMsg = faceNorm != null
          ? 'Face locked onto 3D mannequin! Drag to spin 360°.'
          : 'Face added! Use Face Fit sliders if you want to nudge framing.';
    });
    if (oldFace != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => oldFace.dispose());
    }
    if (sampledTone != null) {
      widget.onSkinToneChanged(sampledTone);
    }
    if (notifyParent) {
      widget.onFaceCaptured?.call(resolvedFile);
    }
  }

  Future<Color?> _sampleSkinTone(ui.Image img, Rect? faceNorm) async {
    try {
      final bd = await img.toByteData(format: ui.ImageByteFormat.rawRgba);
      if (bd == null) return null;
      final w = img.width;
      final h = img.height;
      final rect = faceNorm ?? const Rect.fromLTWH(0.32, 0.24, 0.36, 0.36);
      final x0 = ((rect.left + rect.width * 0.28) * w).round().clamp(0, w - 1);
      final x1 = ((rect.left + rect.width * 0.72) * w).round().clamp(x0 + 1, w);
      final y0 = ((rect.top + rect.height * 0.30) * h).round().clamp(0, h - 1);
      final y1 = ((rect.top + rect.height * 0.70) * h).round().clamp(y0 + 1, h);

      int rSum = 0, gSum = 0, bSum = 0, count = 0;
      final stepX = math.max(1, (x1 - x0) ~/ 12);
      final stepY = math.max(1, (y1 - y0) ~/ 12);
      for (int y = y0; y < y1; y += stepY) {
        for (int x = x0; x < x1; x += stepX) {
          final off = (y * w + x) * 4;
          if (off + 3 >= bd.lengthInBytes) continue;
          final r = bd.getUint8(off);
          final g = bd.getUint8(off + 1);
          final b = bd.getUint8(off + 2);
          final a = bd.getUint8(off + 3);
          if (a < 180) continue;
          final lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 42 && lum < 238) {
            rSum += r;
            gSum += g;
            bSum += b;
            count++;
          }
        }
      }
      if (count < 8) return null;
      return Color.fromARGB(
        255,
        (rSum / count).round().clamp(0, 255),
        (gSum / count).round().clamp(0, 255),
        (bSum / count).round().clamp(0, 255),
      );
    } catch (_) {
      return null;
    }
  }

  void _clearFace() {
    setState(() {
      _faceImage?.dispose();
      _faceImage = null;
      _faceFile = null;
      _faceBoxNorm = null;
      _faceZoom = 1.0;
      _faceOffsetY = 0.0;
      _statusMsg = 'Face removed — showing studio 3D mannequin.';
    });
  }

  Color _resolveTopColor() {
    if (widget.topSwatchColor != null) return widget.topSwatchColor!;
    if (widget.selectedTop != null) {
      return detectColorFromProduct(widget.selectedTop!, slot: GarmentSlot.top).color;
    }
    return const Color(0xFFF3EDE0);
  }

  Color _resolveBottomColor() {
    if (widget.bottomSwatchColor != null) return widget.bottomSwatchColor!;
    if (widget.selectedBottom != null) {
      return detectColorFromProduct(widget.selectedBottom!, slot: GarmentSlot.bottom).color;
    }
    return const Color(0xFF2F4670);
  }

  @override
  Widget build(BuildContext context) {
    final topColor = _resolveTopColor();
    final bottomColor = _resolveBottomColor();
    final topImg = widget.selectedTop != null && widget.topSwatchColor == null
        ? _garmentImages[widget.selectedTop!.productId]
        : null;
    final bottomImg = widget.selectedBottom != null && widget.bottomSwatchColor == null
        ? _garmentImages[widget.selectedBottom!.productId]
        : null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Camera / Upload / Spin Action Bar
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: _cameraOpen ? DZoneTheme.crimson : DZoneTheme.ink,
                foregroundColor: DZoneTheme.paper,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                minimumSize: const Size(0, 36),
              ),
              onPressed: _cameraOpen ? () => _stopCamera() : _startCamera,
              icon: Icon(
                _cameraOpen ? Icons.videocam_off_rounded : Icons.face_retouching_natural_rounded,
                size: 16,
              ),
              label: Text(
                _cameraOpen ? 'Stop Camera' : (_faceImage != null ? 'Retake Face' : 'Face Camera'),
                style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
              ),
            ),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                minimumSize: const Size(0, 36),
              ),
              onPressed: () => _pickFace(ImageSource.camera),
              icon: const Icon(Icons.camera_alt_outlined, size: 15),
              label: const Text('Snap', style: TextStyle(fontSize: 11.5)),
            ),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                minimumSize: const Size(0, 36),
              ),
              onPressed: () => _pickFace(ImageSource.gallery),
              icon: const Icon(Icons.photo_library_outlined, size: 15),
              label: const Text('Upload', style: TextStyle(fontSize: 11.5)),
            ),
            FilterChip(
              selected: _autoSpin,
              label: Text(_autoSpin ? 'Spinning' : '360° Spin', style: const TextStyle(fontSize: 11)),
              avatar: Icon(_autoSpin ? Icons.pause_rounded : Icons.play_arrow_rounded, size: 15),
              onSelected: (_) => _toggleAutoSpin(),
            ),
          ],
        ),
        const SizedBox(height: 10),

        // 3D Mannequin Canvas / Live Camera Capture Stage
        Container(
          height: 410,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: DZoneTheme.gold, width: 1.5),
            gradient: const RadialGradient(
              center: Alignment(0, -0.25),
              radius: 1.0,
              colors: [Color(0xFFF7F2EA), Color(0xFFE6DCCE), Color(0xFFD9CBB8)],
            ),
            boxShadow: [
              BoxShadow(
                color: DZoneTheme.wine.withValues(alpha: 0.16),
                blurRadius: 16,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: _cameraOpen && _camera != null && _camera!.value.isInitialized
              ? _buildLiveCameraStage()
              : _build3DMannequinStage(
                  topColor: topColor,
                  bottomColor: bottomColor,
                  topImg: topImg,
                  bottomImg: bottomImg,
                ),
        ),

        if (_statusMsg.isNotEmpty) ...[
          const SizedBox(height: 7),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(11),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Row(
              children: [
                const Icon(Icons.auto_awesome_rounded, size: 14, color: DZoneTheme.crimson),
                const SizedBox(width: 7),
                Expanded(child: Text(_statusMsg, style: const TextStyle(fontSize: 11, color: DZoneTheme.ink))),
                if (_faceImage != null)
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: 'Remove face',
                    onPressed: _clearFace,
                    icon: const Icon(Icons.close_rounded, size: 16),
                  ),
              ],
            ),
          ),
        ],

        const SizedBox(height: 8),

        // Turn 3D Slider + Zoom + Face Fit Toggle
        Container(
          padding: const EdgeInsets.fromLTRB(12, 6, 8, 6),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: DZoneTheme.border),
          ),
          child: Column(
            children: [
              Row(
                children: [
                  const Text('Turn 3D', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
                  Expanded(
                    child: Slider(
                      value: _yawDeg,
                      min: -180,
                      max: 180,
                      activeColor: DZoneTheme.crimson,
                      onChanged: (v) {
                        if (_autoSpin) {
                          _autoSpin = false;
                          _spinCtrl.stop();
                        }
                        setState(() => _yawDeg = v);
                      },
                    ),
                  ),
                  SizedBox(
                    width: 40,
                    child: Text(
                      '${_yawDeg.round()}°',
                      textAlign: TextAlign.right,
                      style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                    ),
                  ),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: 'Reset angle',
                    onPressed: () => setState(() {
                      _yawDeg = 0;
                      _zoom = 1.0;
                    }),
                    icon: const Icon(Icons.refresh_rounded, size: 18),
                  ),
                ],
              ),
              Row(
                children: [
                  const Text('Zoom', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
                  Expanded(
                    child: Slider(
                      value: _zoom,
                      min: 0.85,
                      max: 1.45,
                      activeColor: DZoneTheme.ink,
                      onChanged: (v) => setState(() => _zoom = v),
                    ),
                  ),
                  if (_faceImage != null)
                    TextButton.icon(
                      style: TextButton.styleFrom(
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        minimumSize: const Size(0, 30),
                      ),
                      onPressed: () => setState(() => _showFaceControls = !_showFaceControls),
                      icon: const Icon(Icons.tune_rounded, size: 14),
                      label: const Text('Face Fit', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                    ),
                ],
              ),
              if (_showFaceControls && _faceImage != null) ...[
                const Divider(height: 10),
                Row(
                  children: [
                    const Text('Face Zoom', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700)),
                    Expanded(
                      child: Slider(
                        value: _faceZoom,
                        min: 0.75,
                        max: 1.55,
                        activeColor: DZoneTheme.gold,
                        onChanged: (v) => setState(() => _faceZoom = v),
                      ),
                    ),
                    const Text('Y', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700)),
                    Expanded(
                      child: Slider(
                        value: _faceOffsetY,
                        min: -0.25,
                        max: 0.25,
                        activeColor: DZoneTheme.gold,
                        onChanged: (v) => setState(() => _faceOffsetY = v),
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),

        const SizedBox(height: 8),

        // Body Preset + Skin Tone Row
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Wrap(
              spacing: 5,
              children: ['male', 'female', 'neutral'].map((p) {
                final active = widget.preset == p;
                return ChoiceChip(
                  label: Text(
                    p[0].toUpperCase() + p.substring(1),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: active ? Colors.white : DZoneTheme.ink,
                    ),
                  ),
                  selected: active,
                  selectedColor: DZoneTheme.ink,
                  onSelected: (_) => widget.onPresetChanged(p),
                );
              }).toList(),
            ),
            Row(
              children: const [
                Color(0xFFE8C3A5),
                Color(0xFFC69069),
                Color(0xFF8E5A3C),
                Color(0xFF5E3824),
              ].map((c) {
                final selected = widget.skinTone.toARGB32() == c.toARGB32();
                return GestureDetector(
                  onTap: () => widget.onSkinToneChanged(c),
                  child: Container(
                    width: 22,
                    height: 22,
                    margin: const EdgeInsets.only(left: 5),
                    decoration: BoxDecoration(
                      color: c,
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: selected ? DZoneTheme.crimson : Colors.white,
                        width: selected ? 2.5 : 1.5,
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildLiveCameraStage() {
    final isFront = _activeCam?.lensDirection == CameraLensDirection.front;
    return Stack(
      fit: StackFit.expand,
      children: [
        FittedBox(
          fit: BoxFit.cover,
          child: SizedBox(
            width: _camera!.value.previewSize?.height ?? 720,
            height: _camera!.value.previewSize?.width ?? 960,
            child: isFront
                ? Transform(
                    alignment: Alignment.center,
                    transform: Matrix4.diagonal3Values(-1, 1, 1),
                    child: CameraPreview(_camera!),
                  )
                : CameraPreview(_camera!),
          ),
        ),
        // Golden oval face guide overlay
        CustomPaint(painter: _FaceGuideOvalPainter()),
        Positioned(
          top: 12,
          left: 12,
          right: 12,
          child: Center(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
              decoration: BoxDecoration(
                color: DZoneTheme.ink.withValues(alpha: 0.78),
                borderRadius: BorderRadius.circular(99),
                border: Border.all(color: DZoneTheme.gold),
              ),
              child: const Text(
                'Center your face inside the golden oval',
                style: TextStyle(color: DZoneTheme.paper, fontSize: 10.5, fontWeight: FontWeight.w700),
              ),
            ),
          ),
        ),
        Positioned(
          bottom: 16,
          left: 16,
          right: 16,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: DZoneTheme.gold,
                  foregroundColor: DZoneTheme.ink,
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                ),
                onPressed: _capturing ? null : _captureFromLiveCamera,
                icon: const Icon(Icons.camera_alt_rounded, size: 18),
                label: Text(
                  _capturing ? 'Capturing...' : 'Capture Face',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
                ),
              ),
              const SizedBox(width: 10),
              OutlinedButton(
                style: OutlinedButton.styleFrom(
                  backgroundColor: Colors.white.withValues(alpha: 0.9),
                  foregroundColor: DZoneTheme.ink,
                ),
                onPressed: () => _stopCamera(),
                child: const Text('Cancel', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _build3DMannequinStage({
    required Color topColor,
    required Color bottomColor,
    required ui.Image? topImg,
    required ui.Image? bottomImg,
  }) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onHorizontalDragStart: (d) {
        if (_autoSpin) {
          _autoSpin = false;
          _spinCtrl.stop();
        }
        _dragStartX = d.localPosition.dx;
        _dragStartYaw = _yawDeg;
      },
      onHorizontalDragUpdate: (d) {
        final dx = d.localPosition.dx - _dragStartX;
        var next = _dragStartYaw + dx * 0.85;
        while (next > 180) {
          next -= 360;
        }
        while (next < -180) {
          next += 360;
        }
        setState(() => _yawDeg = next);
      },
      child: Stack(
        fit: StackFit.expand,
        children: [
          CustomPaint(
            painter: _Mannequin3DPainter(
              yawDeg: _yawDeg,
              zoom: _zoom,
              preset: widget.preset,
              skinTone: widget.skinTone,
              faceImage: _faceImage,
              faceBoxNorm: _faceBoxNorm,
              faceZoom: _faceZoom,
              faceOffsetY: _faceOffsetY,
              topColor: topColor,
              bottomColor: bottomColor,
              topImage: widget.showOriginal ? null : topImg,
              bottomImage: widget.showOriginal ? null : bottomImg,
              showClothes: !widget.showOriginal,
              hasTop: widget.selectedTop != null,
              hasBottom: widget.selectedBottom != null,
              tuckedIn: widget.tuckedIn,
              topScale: widget.topScale,
              bottomScale: widget.bottomScale,
            ),
          ),
          Positioned(
            top: 10,
            left: 10,
            right: 10,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                  decoration: BoxDecoration(
                    color: DZoneTheme.ink.withValues(alpha: 0.78),
                    borderRadius: BorderRadius.circular(99),
                    border: Border.all(color: DZoneTheme.gold.withValues(alpha: 0.5)),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        _faceImage != null ? Icons.verified_user_rounded : Icons.view_in_ar_rounded,
                        size: 12,
                        color: _faceImage != null ? const Color(0xFF34D399) : DZoneTheme.gold,
                      ),
                      const SizedBox(width: 5),
                      Text(
                        _faceImage != null ? 'YOUR FACE · 3D VIEW' : 'DRAG TO ROTATE 360°',
                        style: const TextStyle(color: DZoneTheme.paper, fontSize: 9.5, fontWeight: FontWeight.w800),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.9),
                    borderRadius: BorderRadius.circular(99),
                    border: Border.all(color: DZoneTheme.gold),
                  ),
                  child: Text(
                    _yawDeg.abs() > 110 ? 'BACK VIEW' : (_yawDeg.abs() > 40 ? 'SIDE VIEW' : 'FRONT VIEW'),
                    style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: DZoneTheme.ink),
                  ),
                ),
              ],
            ),
          ),
          Positioned(
            bottom: 10,
            left: 0,
            right: 0,
            child: Center(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.78),
                  borderRadius: BorderRadius.circular(99),
                ),
                child: Text(
                  _faceImage == null
                      ? 'Tap Face Camera to put your face on this 3D mannequin'
                      : 'Private on device · Swipe left/right to inspect outfit',
                  style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w600, color: DZoneTheme.ink),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FaceGuideOvalPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final ovalW = size.width * 0.56;
    final ovalH = size.height * 0.58;
    final ovalRect = Rect.fromCenter(
      center: Offset(size.width * 0.5, size.height * 0.44),
      width: ovalW,
      height: ovalH,
    );
    final overlay = Path()
      ..addRect(Offset.zero & size)
      ..addOval(ovalRect)
      ..fillType = PathFillType.evenOdd;
    canvas.drawPath(overlay, Paint()..color = Colors.black.withValues(alpha: 0.42));
    canvas.drawOval(
      ovalRect,
      Paint()
        ..color = DZoneTheme.gold
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.6,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _Mannequin3DPainter extends CustomPainter {
  final double yawDeg;
  final double zoom;
  final String preset;
  final Color skinTone;
  final ui.Image? faceImage;
  final Rect? faceBoxNorm;
  final double faceZoom;
  final double faceOffsetY;
  final Color topColor;
  final Color bottomColor;
  final ui.Image? topImage;
  final ui.Image? bottomImage;
  final bool showClothes;
  final bool hasTop;
  final bool hasBottom;
  final bool tuckedIn;
  final double topScale;
  final double bottomScale;

  _Mannequin3DPainter({
    required this.yawDeg,
    required this.zoom,
    required this.preset,
    required this.skinTone,
    required this.faceImage,
    required this.faceBoxNorm,
    required this.faceZoom,
    required this.faceOffsetY,
    required this.topColor,
    required this.bottomColor,
    required this.topImage,
    required this.bottomImage,
    required this.showClothes,
    required this.hasTop,
    required this.hasBottom,
    required this.tuckedIn,
    required this.topScale,
    required this.bottomScale,
  });

  Color _shade(Color c, double factor) {
    return Color.fromARGB(
      (c.a * 255).round().clamp(0, 255),
      ((c.r * 255) * factor).round().clamp(0, 255),
      ((c.g * 255) * factor).round().clamp(0, 255),
      ((c.b * 255) * factor).round().clamp(0, 255),
    );
  }

  @override
  void paint(Canvas canvas, Size size) {
    final rad = yawDeg * math.pi / 180.0;
    final sinY = math.sin(rad);
    final cosY = math.cos(rad);
    final isBack = cosY < 0;
    final absCos = cosY.abs();

    final cx = size.width * 0.5;
    final baseY = size.height * 0.90;
    final h = size.height * 0.78 * zoom;

    // Body proportion tuning
    final shoulderBase = preset == 'male' ? 0.145 : (preset == 'female' ? 0.122 : 0.132);
    final hipBase = preset == 'male' ? 0.095 : (preset == 'female' ? 0.112 : 0.102);
    final waistBase = preset == 'male' ? 0.088 : (preset == 'female' ? 0.072 : 0.080);

    final shoulderW = h * (shoulderBase * (0.48 + 0.52 * absCos));
    final waistW = h * (waistBase * (0.58 + 0.42 * absCos));
    final hipW = h * (hipBase * (0.58 + 0.42 * absCos));
    final limbX = h * (preset == 'female' ? 0.064 : 0.068);
    final armX = shoulderW + h * 0.018;

    final headY = baseY - h * 0.88;
    final headRx = h * (0.064 + 0.008 * (1 - absCos));
    final headRy = h * 0.078;
    final neckTop = headY + headRy * 0.76;
    final shoulderY = baseY - h * 0.74;
    final waistY = baseY - h * 0.50;
    final hipY = baseY - h * 0.42;
    final kneeY = baseY - h * 0.22;
    final ankleY = baseY - h * 0.035;

    // Subtle studio floor grid & turntable pedestal
    final pedRect = Rect.fromCenter(center: Offset(cx, baseY + 6), width: h * 0.44, height: h * 0.075);
    canvas.drawOval(
      pedRect.shift(const Offset(0, 8)),
      Paint()..color = Colors.black.withValues(alpha: 0.14)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
    );
    canvas.drawOval(
      pedRect,
      Paint()
        ..shader = ui.Gradient.linear(
          pedRect.topLeft,
          pedRect.bottomRight,
          [const Color(0xFFF6EFE5), const Color(0xFFCCB89E), const Color(0xFFA99276)],
        ),
    );
    canvas.drawOval(
      pedRect.deflate(6),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2
        ..color = DZoneTheme.gold.withValues(alpha: 0.75),
    );

    // Contact shadow beneath feet
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, baseY), width: h * 0.26, height: h * 0.03),
      Paint()..color = Colors.black.withValues(alpha: 0.20)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
    );

    // Compute 3D depth-projected positions for left/right sides
    final leftShift = -cosY * armX;
    final rightShift = cosY * armX;
    final leftDepth = -sinY; // > 0 means closer to camera
    final rightDepth = sinY;

    void drawLeg(double sideSign, double depth) {
      final lx = cx + sideSign * limbX * cosY + sinY * sideSign * h * 0.012;
      final footW = h * (0.042 + 0.014 * sinY.abs());
      final legShade = depth >= 0 ? 1.0 : 0.88;
      final calfColor = _shade(skinTone, legShade);

      // Bare calf/ankle
      final legPaint = Paint()
        ..shader = ui.Gradient.linear(
          Offset(lx - h * 0.03, 0),
          Offset(lx + h * 0.03, 0),
          [_shade(calfColor, 0.78), _shade(calfColor, 1.08), _shade(calfColor, 0.72)],
          const [0.0, 0.45, 1.0],
        );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: Offset(lx, (kneeY + ankleY) * 0.5), width: h * 0.048, height: ankleY - kneeY + h * 0.04),
          Radius.circular(h * 0.025),
        ),
        legPaint,
      );

      // Minimalist studio sneaker/shoe
      final shoeCenter = Offset(lx + sinY * h * 0.018, baseY - h * 0.012);
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: shoeCenter, width: footW, height: h * 0.032),
          Radius.circular(h * 0.016),
        ),
        Paint()..color = const Color(0xFF2D2623),
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: shoeCenter.translate(0, h * 0.012), width: footW + 2, height: h * 0.01),
          Radius.circular(h * 0.005),
        ),
        Paint()..color = const Color(0xFFF3ECE1),
      );
    }

    void drawArm(double xOffset, double depth) {
      final ax = cx + xOffset;
      final armShade = depth >= 0 ? 1.0 : 0.85;
      final aW = h * 0.042;
      final armBottom = waistY + h * 0.08;
      final armPaint = Paint()
        ..shader = ui.Gradient.linear(
          Offset(ax - aW * 0.6, 0),
          Offset(ax + aW * 0.6, 0),
          [_shade(skinTone, 0.76 * armShade), _shade(skinTone, 1.08 * armShade), _shade(skinTone, 0.72 * armShade)],
          const [0.0, 0.42, 1.0],
        );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTRB(ax - aW * 0.5, shoulderY + h * 0.015, ax + aW * 0.5, armBottom),
          Radius.circular(aW * 0.5),
        ),
        armPaint,
      );
      // Hand
      canvas.drawOval(
        Rect.fromCenter(center: Offset(ax, armBottom + h * 0.014), width: aW * 0.88, height: h * 0.038),
        Paint()..color = _shade(skinTone, armShade * 0.96),
      );
    }

    // Back arm (farther from viewer)
    if (leftDepth < rightDepth) {
      drawArm(leftShift, leftDepth);
    } else {
      drawArm(rightShift, rightDepth);
    }

    // Legs behind pants
    if (leftDepth < rightDepth) {
      drawLeg(-1, leftDepth);
      drawLeg(1, rightDepth);
    } else {
      drawLeg(1, rightDepth);
      drawLeg(-1, leftDepth);
    }

    // Neck cylinder
    final neckW = h * 0.046;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTRB(cx - neckW * 0.5, neckTop - h * 0.012, cx + neckW * 0.5, shoulderY + h * 0.032),
        Radius.circular(neckW * 0.4),
      ),
      Paint()
        ..shader = ui.Gradient.linear(
          Offset(cx - neckW * 0.6, 0),
          Offset(cx + neckW * 0.6, 0),
          [_shade(skinTone, 0.78), _shade(skinTone, 1.04), _shade(skinTone, 0.72)],
          const [0.0, 0.45, 1.0],
        ),
    );

    // Base mannequin torso (shown when no top or comparing original)
    final torsoPath = Path()
      ..moveTo(cx - shoulderW, shoulderY)
      ..quadraticBezierTo(cx, shoulderY - h * 0.02, cx + shoulderW, shoulderY)
      ..quadraticBezierTo(cx + waistW * 1.15, (shoulderY + waistY) * 0.55, cx + waistW, waistY)
      ..quadraticBezierTo(cx + hipW * 1.08, (waistY + hipY) * 0.55, cx + hipW, hipY)
      ..lineTo(cx - hipW, hipY)
      ..quadraticBezierTo(cx - hipW * 1.08, (waistY + hipY) * 0.55, cx - waistW, waistY)
      ..quadraticBezierTo(cx - waistW * 1.15, (shoulderY + waistY) * 0.55, cx - shoulderW, shoulderY)
      ..close();

    final baseBodyShade = Paint()
      ..shader = ui.Gradient.linear(
        Offset(cx - shoulderW, 0),
        Offset(cx + shoulderW, 0),
        [_shade(skinTone, 0.74), _shade(skinTone, 1.08), _shade(skinTone, 0.70)],
        const [0.0, 0.42, 1.0],
      );
    canvas.drawPath(torsoPath, baseBodyShade);

    // Helper to render pants/bottom
    void drawBottom() {
      if (!showClothes || !hasBottom) return;
      final bw = hipW * (1.03 + (bottomScale - 1.0) * 0.25);
      final legGap = h * 0.012;
      final pantTop = waistY + h * 0.008;
      final cuffY = ankleY + h * 0.008;
      final legW = (bw - legGap * 0.5).clamp(h * 0.045, h * 0.14);

      final pantPath = Path()
        ..moveTo(cx - bw, pantTop)
        ..lineTo(cx + bw, pantTop)
        ..lineTo(cx + bw * 0.94, hipY + h * 0.02)
        ..lineTo(cx + legGap * 0.5 + legW * 0.88, cuffY)
        ..lineTo(cx + legGap * 0.5 + legW * 0.1, cuffY)
        ..lineTo(cx, hipY + h * 0.055)
        ..lineTo(cx - legGap * 0.5 - legW * 0.1, cuffY)
        ..lineTo(cx - legGap * 0.5 - legW * 0.88, cuffY)
        ..lineTo(cx - bw * 0.94, hipY + h * 0.02)
        ..close();

      canvas.save();
      canvas.clipPath(pantPath);
      if (bottomImage != null) {
        final bounds = pantPath.getBounds();
        paintImage(
          canvas: canvas,
          rect: bounds,
          image: bottomImage!,
          fit: BoxFit.cover,
        );
      } else {
        canvas.drawRect(
          pantPath.getBounds(),
          Paint()..color = bottomColor,
        );
      }
      // 3D cylindrical shadow overlay on pants
      canvas.drawRect(
        pantPath.getBounds(),
        Paint()
          ..shader = ui.Gradient.linear(
            Offset(cx - bw, 0),
            Offset(cx + bw, 0),
            [
              Colors.black.withValues(alpha: 0.28),
              Colors.white.withValues(alpha: 0.10),
              Colors.black.withValues(alpha: 0.06),
              Colors.black.withValues(alpha: 0.30),
            ],
            const [0.0, 0.36, 0.65, 1.0],
          ),
      );
      // Waistband, fly/pocket details
      final detailPaint = Paint()
        ..color = Colors.black.withValues(alpha: 0.26)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2;
      canvas.drawLine(Offset(cx - bw, pantTop + h * 0.028), Offset(cx + bw, pantTop + h * 0.028), detailPaint);
      if (!isBack) {
        canvas.drawLine(Offset(cx + sinY * 4, pantTop + h * 0.028), Offset(cx + sinY * 4, hipY + h * 0.03), detailPaint);
      } else {
        // Back pockets
        final pkW = bw * 0.34;
        final pkH = h * 0.055;
        canvas.drawRect(Rect.fromCenter(center: Offset(cx - bw * 0.42, pantTop + h * 0.08), width: pkW, height: pkH), detailPaint);
        canvas.drawRect(Rect.fromCenter(center: Offset(cx + bw * 0.42, pantTop + h * 0.08), width: pkW, height: pkH), detailPaint);
      }
      // Leg cuffs
      canvas.drawLine(Offset(cx - bw, cuffY - 5), Offset(cx + bw, cuffY - 5), detailPaint);
      canvas.restore();
    }

    // Helper to render shirt/top
    void drawTop() {
      if (!showClothes || !hasTop) return;
      final sw = shoulderW * (1.04 + (topScale - 1.0) * 0.22);
      final ww = waistW * (1.08 + (topScale - 1.0) * 0.22);
      final hemY = tuckedIn ? waistY + h * 0.022 : hipY + h * 0.035;
      final sleeveEnd = shoulderY + h * 0.145;
      final sleeveW = h * 0.054;

      final shirtPath = Path()
        ..moveTo(cx - neckW * 0.85, shoulderY - h * 0.008)
        ..quadraticBezierTo(cx, shoulderY + (isBack ? 0 : h * 0.025), cx + neckW * 0.85, shoulderY - h * 0.008)
        ..lineTo(cx + sw * 0.96, shoulderY + h * 0.01)
        ..lineTo(cx + sw + sleeveW * 0.65, sleeveEnd)
        ..lineTo(cx + sw * 0.84, sleeveEnd + h * 0.01)
        ..lineTo(cx + sw * 0.78, shoulderY + h * 0.115)
        ..lineTo(cx + ww, hemY)
        ..quadraticBezierTo(cx, hemY + h * 0.014, cx - ww, hemY)
        ..lineTo(cx - sw * 0.78, shoulderY + h * 0.115)
        ..lineTo(cx - sw * 0.84, sleeveEnd + h * 0.01)
        ..lineTo(cx - sw - sleeveW * 0.65, sleeveEnd)
        ..lineTo(cx - sw * 0.96, shoulderY + h * 0.01)
        ..close();

      canvas.save();
      canvas.clipPath(shirtPath);
      if (topImage != null) {
        final bounds = shirtPath.getBounds();
        paintImage(
          canvas: canvas,
          rect: bounds,
          image: topImage!,
          fit: BoxFit.cover,
        );
      } else {
        canvas.drawRect(shirtPath.getBounds(), Paint()..color = topColor);
      }
      // 3D specular shading + cloth folds
      canvas.drawRect(
        shirtPath.getBounds(),
        Paint()
          ..shader = ui.Gradient.linear(
            Offset(cx - sw, 0),
            Offset(cx + sw, 0),
            [
              Colors.black.withValues(alpha: 0.25),
              Colors.white.withValues(alpha: 0.16),
              Colors.black.withValues(alpha: 0.05),
              Colors.black.withValues(alpha: 0.28),
            ],
            const [0.0, 0.34, 0.66, 1.0],
          ),
      );
      final seamPaint = Paint()
        ..color = Colors.black.withValues(alpha: 0.22)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.1;
      if (!isBack) {
        // Placket + buttons + collar
        final px = cx + sinY * 6;
        canvas.drawLine(Offset(px, shoulderY + h * 0.025), Offset(px, hemY), seamPaint);
        final btnPaint = Paint()..color = _shade(topColor, 0.55);
        for (int i = 0; i < 4; i++) {
          canvas.drawCircle(Offset(px, shoulderY + h * (0.075 + i * 0.055)), 2.2, btnPaint);
        }
        // Subtle collar points
        canvas.drawLine(Offset(cx - neckW * 0.72, shoulderY), Offset(px - 6, shoulderY + h * 0.042), seamPaint);
        canvas.drawLine(Offset(cx + neckW * 0.72, shoulderY), Offset(px + 6, shoulderY + h * 0.042), seamPaint);
      } else {
        // Back yoke seam + center pleat
        canvas.drawLine(
          Offset(cx - sw * 0.88, shoulderY + h * 0.065),
          Offset(cx + sw * 0.88, shoulderY + h * 0.065),
          seamPaint,
        );
        canvas.drawLine(
          Offset(cx, shoulderY + h * 0.065),
          Offset(cx, shoulderY + h * 0.165),
          seamPaint,
        );
      }
      canvas.restore();
    }

    // Layer order depends on tuckedIn
    if (tuckedIn) {
      drawTop();
      drawBottom();
    } else {
      drawBottom();
      drawTop();
    }

    // Front arm (closer to viewer)
    if (leftDepth >= rightDepth) {
      drawArm(leftShift, leftDepth);
    } else {
      drawArm(rightShift, rightDepth);
    }

    // 3D Head with Hair + User Face Mapping
    final headRect = Rect.fromCenter(center: Offset(cx, headY), width: headRx * 2, height: headRy * 2);
    // Hair back dome
    final hairColor = const Color(0xFF2B1E1A);
    canvas.drawOval(
      Rect.fromCenter(
        center: Offset(cx, headY - headRy * 0.10),
        width: headRx * 2.10,
        height: headRy * 2.08,
      ),
      Paint()
        ..shader = ui.Gradient.radial(
          Offset(cx - headRx * 0.3, headY - headRy * 0.5),
          headRy * 1.6,
          [const Color(0xFF4A342C), hairColor, const Color(0xFF1A110E)],
        ),
    );

    // Base head sphere
    canvas.drawOval(
      headRect,
      Paint()
        ..shader = ui.Gradient.radial(
          Offset(cx - headRx * 0.25 + sinY * headRx * 0.2, headY - headRy * 0.22),
          headRy * 1.35,
          [_shade(skinTone, 1.12), skinTone, _shade(skinTone, 0.72)],
          const [0.0, 0.55, 1.0],
        ),
    );

    // If rotated to back, paint hair cap covering the head
    final faceVisibility = (cosY).clamp(0.0, 1.0);
    if (faceVisibility < 0.20) {
      canvas.drawOval(
        headRect.inflate(1.5),
        Paint()
          ..shader = ui.Gradient.radial(
            Offset(cx - headRx * 0.2, headY - headRy * 0.35),
            headRy * 1.4,
            [const Color(0xFF473129), hairColor, const Color(0xFF1C1310)],
          ),
      );
      return;
    }

    // Draw user's captured face image mapped onto the 3D oval head
    if (faceImage != null) {
      canvas.save();
      final ovalClip = Path()..addOval(headRect.deflate(1.2));
      canvas.clipPath(ovalClip);

      final imgW = faceImage!.width.toDouble();
      final imgH = faceImage!.height.toDouble();
      final srcNorm = faceBoxNorm ?? const Rect.fromLTWH(0.18, 0.12, 0.64, 0.74);
      final srcRect = Rect.fromLTRB(
        srcNorm.left * imgW,
        srcNorm.top * imgH,
        srcNorm.right * imgW,
        srcNorm.bottom * imgH,
      );

      final shiftX = sinY * headRx * 0.32;
      final dstW = headRect.width * faceZoom;
      final dstH = headRect.height * faceZoom;
      final dstRect = Rect.fromCenter(
        center: Offset(cx + shiftX, headY + faceOffsetY * headRy),
        width: dstW,
        height: dstH,
      );

      canvas.drawImageRect(
        faceImage!,
        srcRect,
        dstRect,
        Paint()
          ..filterQuality = FilterQuality.high
          ..color = Color.fromARGB((faceVisibility.clamp(0.0, 1.0) * 255).round(), 255, 255, 255),
      );

      // Soft directional 3D rim shading so face blends naturally with head curvature
      canvas.drawOval(
        headRect,
        Paint()
          ..shader = ui.Gradient.radial(
            Offset(cx - headRx * 0.2, headY - headRy * 0.15),
            headRy * 1.15,
            [
              Colors.transparent,
              Colors.transparent,
              _shade(skinTone, 0.62).withValues(alpha: 0.42),
            ],
            const [0.0, 0.66, 1.0],
          ),
      );
      canvas.restore();
    } else {
      // Minimal studio mannequin facial contours
      final fx = cx + sinY * headRx * 0.42;
      final eyePaint = Paint()..color = _shade(skinTone, 0.45).withValues(alpha: 0.78 * faceVisibility);
      canvas.drawOval(Rect.fromCenter(center: Offset(fx - headRx * 0.34, headY - headRy * 0.08), width: headRx * 0.20, height: headRy * 0.08), eyePaint);
      canvas.drawOval(Rect.fromCenter(center: Offset(fx + headRx * 0.34, headY - headRy * 0.08), width: headRx * 0.20, height: headRy * 0.08), eyePaint);
      final lipPaint = Paint()
        ..color = _shade(skinTone, 0.62).withValues(alpha: 0.7 * faceVisibility)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6
        ..strokeCap = StrokeCap.round;
      canvas.drawLine(Offset(fx - headRx * 0.20, headY + headRy * 0.36), Offset(fx + headRx * 0.20, headY + headRy * 0.36), lipPaint);
    }

    // Hair fringe arc across top of forehead
    canvas.drawArc(
      headRect.inflate(2.5),
      math.pi * 1.06,
      math.pi * 0.88,
      false,
      Paint()
        ..color = hairColor.withValues(alpha: 0.90)
        ..style = PaintingStyle.stroke
        ..strokeWidth = headRy * 0.26
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(covariant _Mannequin3DPainter old) {
    return old.yawDeg != yawDeg ||
        old.zoom != zoom ||
        old.preset != preset ||
        old.skinTone != skinTone ||
        old.faceImage != faceImage ||
        old.faceBoxNorm != faceBoxNorm ||
        old.faceZoom != faceZoom ||
        old.faceOffsetY != faceOffsetY ||
        old.topColor != topColor ||
        old.bottomColor != bottomColor ||
        old.topImage != topImage ||
        old.bottomImage != bottomImage ||
        old.showClothes != showClothes ||
        old.hasTop != hasTop ||
        old.hasBottom != hasBottom ||
        old.tuckedIn != tuckedIn ||
        old.topScale != topScale ||
        old.bottomScale != bottomScale;
  }
}
