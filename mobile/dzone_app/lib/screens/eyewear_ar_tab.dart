import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';
import 'package:image_picker/image_picker.dart';
import '../models/eyewear_models.dart';
import '../services/app_store.dart';
import '../theme/dzone_theme.dart';
import '../widgets/eyewear_frame_painter.dart';
import 'price_intelligence_screen.dart';

enum _MirrorMode { studio, camera, photo }

/// Lenskart-style 3D AR eyewear try-on powered by front camera + on-device
/// Google ML Kit face tracking (landmarks + yaw/pitch/roll head angles).
class EyewearArTab extends StatefulWidget {
  final AppStore store;
  final ValueChanged<File>? onFaceCaptured;
  const EyewearArTab({super.key, required this.store, this.onFaceCaptured});

  @override
  State<EyewearArTab> createState() => _EyewearArTabState();
}

class _EyewearArTabState extends State<EyewearArTab> with SingleTickerProviderStateMixin {
  final ImagePicker _picker = ImagePicker();
  late final FaceDetector _faceDetector;
  late final FaceDetector _photoFaceDetector;
  late final AnimationController _sheenCtrl;

  CameraController? _camera;
  CameraDescription? _frontCam;
  List<CameraDescription> _availableCams = const [];
  bool _useFrontCamera = true;
  bool _processingFrame = false;
  bool _faceLocked = false;
  String _statusMsg = '';
  _MirrorMode _mode = _MirrorMode.studio;

  File? _selfieFile;
  Uint8List? _selfieBytes;
  Size? _selfieSize;
  Color _skinTone = const Color(0xFFC69069);

  FacePose _pose = const FacePose();
  FaceFitAnalysis _analysis = const FaceFitAnalysis();
  int _frameIndex = 0;
  int _colorIndex = 0;
  LensTintId _tintId = LensTintId.clear;
  String _selectedSize = 'M';
  double _manualScale = 1.0;
  double _nudgeY = 0.0;
  double _previewYaw = 0.0;
  bool _showOriginal = false;
  bool _splitCompare = false;
  double _splitPos = 0.5;
  bool _showFineTune = false;

  // Store-relative drag baseline
  Offset? _dragStartGlobal;
  FacePose? _dragStartPose;

  EyewearFramePreset get _frame => kEyewearFrames[_frameIndex];
  FrameColorOption get _color => _frame.colors[_colorIndex.clamp(0, _frame.colors.length - 1)];
  LensTintPreset get _tint =>
      kLensTints.firstWhere((t) => t.id == _tintId, orElse: () => kLensTints.first);

  @override
  void initState() {
    super.initState();
    _faceDetector = FaceDetector(
      options: FaceDetectorOptions(
        performanceMode: FaceDetectorMode.fast,
        enableLandmarks: true,
        enableContours: true,
        enableTracking: true,
      ),
    );
    _photoFaceDetector = FaceDetector(
      options: FaceDetectorOptions(
        performanceMode: FaceDetectorMode.accurate,
        enableLandmarks: true,
        enableContours: true,
        enableTracking: false,
      ),
    );
    _sheenCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 4200),
    )..repeat();
  }

  @override
  void dispose() {
    _sheenCtrl.dispose();
    _stopCamera(updateState: false);
    _faceDetector.close();
    _photoFaceDetector.close();
    super.dispose();
  }

  Future<void> _startLiveCamera() async {
    setState(() => _statusMsg = 'Starting ${_useFrontCamera ? 'front' : 'rear'} AR camera...');
    try {
      final cams = _availableCams.isNotEmpty ? _availableCams : await availableCameras();
      _availableCams = cams;
      if (cams.isEmpty) {
        setState(() => _statusMsg = 'No camera detected on this device. Use Selfie Photo or Studio Face.');
        return;
      }
      final preferred = _useFrontCamera ? CameraLensDirection.front : CameraLensDirection.back;
      _frontCam = cams.firstWhere(
        (c) => c.lensDirection == preferred,
        orElse: () => cams.first,
      );
      await _stopCamera(updateState: false);
      final ctrl = CameraController(
        _frontCam!,
        ResolutionPreset.medium,
        enableAudio: false,
        imageFormatGroup: Platform.isAndroid ? ImageFormatGroup.nv21 : ImageFormatGroup.bgra8888,
      );
      await ctrl.initialize();
      if (!mounted) {
        await ctrl.dispose();
        return;
      }
      _camera = ctrl;
      setState(() {
        _mode = _MirrorMode.camera;
        _faceLocked = false;
        _statusMsg = 'Center your face inside the golden guide oval';
      });
      await ctrl.startImageStream(_onCameraFrame);
    } catch (e) {
      if (mounted) {
        setState(() {
          _mode = _MirrorMode.studio;
          _statusMsg = 'Camera unavailable ($e). Use Selfie Photo or Studio 3D mode.';
        });
      }
    }
  }

  Future<void> _flipCamera() async {
    _useFrontCamera = !_useFrontCamera;
    await _startLiveCamera();
  }

  Future<void> _stopCamera({bool updateState = true}) async {
    final ctrl = _camera;
    _camera = null;
    if (ctrl != null) {
      try {
        if (ctrl.value.isStreamingImages) {
          await ctrl.stopImageStream();
        }
      } catch (_) {}
      try {
        await ctrl.dispose();
      } catch (_) {}
    }
    if (updateState && mounted) {
      setState(() {
        _mode = _MirrorMode.studio;
        _faceLocked = false;
        _statusMsg = '';
      });
    }
  }

  Future<void> _onCameraFrame(CameraImage image) async {
    if (_processingFrame || !mounted || _frontCam == null) return;
    _processingFrame = true;
    try {
      final input = _toInputImage(image, _frontCam!);
      if (input == null) return;
      final faces = await _faceDetector.processImage(input);
      if (!mounted) return;
      if (faces.isEmpty) {
        if (_faceLocked) {
          setState(() {
            _faceLocked = false;
            _statusMsg = 'Move your face slightly closer to lock 3D frames';
          });
        }
        return;
      }
      final face = faces.first;
      final rotated = input.metadata?.rotation == InputImageRotation.rotation90deg ||
          input.metadata?.rotation == InputImageRotation.rotation270deg;
      final imgW = rotated ? image.height.toDouble() : image.width.toDouble();
      final imgH = rotated ? image.width.toDouble() : image.height.toDouble();
      _applyDetectedFace(face, imgW, imgH, mirrorX: _frontCam!.lensDirection == CameraLensDirection.front);
    } catch (_) {
      // Ignore transient frame conversion issues
    } finally {
      _processingFrame = false;
    }
  }

  InputImage? _toInputImage(CameraImage image, CameraDescription camera) {
    final rotation = InputImageRotationValue.fromRawValue(camera.sensorOrientation) ??
        InputImageRotation.rotation0deg;
    if (Platform.isAndroid) {
      final bytes = _extractNv21Bytes(image);
      if (bytes == null) return null;
      return InputImage.fromBytes(
        bytes: bytes,
        metadata: InputImageMetadata(
          size: Size(image.width.toDouble(), image.height.toDouble()),
          rotation: rotation,
          format: InputImageFormat.nv21,
          bytesPerRow: image.planes.first.bytesPerRow,
        ),
      );
    }
    if (image.planes.isEmpty) return null;
    final plane = image.planes.first;
    final format = InputImageFormatValue.fromRawValue(image.format.raw) ?? InputImageFormat.bgra8888;
    return InputImage.fromBytes(
      bytes: plane.bytes,
      metadata: InputImageMetadata(
        size: Size(image.width.toDouble(), image.height.toDouble()),
        rotation: rotation,
        format: format,
        bytesPerRow: plane.bytesPerRow,
      ),
    );
  }

  /// Handles both single-plane NV21 and multi-plane YUV420 safely across all Android devices.
  Uint8List? _extractNv21Bytes(CameraImage image) {
    if (image.planes.isEmpty) return null;
    if (image.planes.length == 1) {
      return image.planes.first.bytes;
    }
    if (image.planes.length < 3) return null;
    final int width = image.width;
    final int height = image.height;
    final Plane yPlane = image.planes[0];
    final Plane uPlane = image.planes[1];
    final Plane vPlane = image.planes[2];
    final int ySize = width * height;
    final Uint8List nv21 = Uint8List(ySize + (width * height ~/ 2));

    // Copy Y
    int dst = 0;
    for (int row = 0; row < height; row++) {
      final int srcStart = row * yPlane.bytesPerRow;
      if (srcStart + width > yPlane.bytes.length) return null;
      nv21.setRange(dst, dst + width, yPlane.bytes, srcStart);
      dst += width;
    }
    // Interleave V and U for NV21
    final int uvHeight = height ~/ 2;
    final int uvWidth = width ~/ 2;
    final int uPixelStride = uPlane.bytesPerPixel ?? 1;
    final int vPixelStride = vPlane.bytesPerPixel ?? 1;
    for (int row = 0; row < uvHeight; row++) {
      for (int col = 0; col < uvWidth; col++) {
        final int vIdx = row * vPlane.bytesPerRow + col * vPixelStride;
        final int uIdx = row * uPlane.bytesPerRow + col * uPixelStride;
        if (vIdx >= vPlane.bytes.length || uIdx >= uPlane.bytes.length) break;
        nv21[dst++] = vPlane.bytes[vIdx];
        nv21[dst++] = uPlane.bytes[uIdx];
      }
    }
    return nv21;
  }

  void _applyDetectedFace(Face face, double imgW, double imgH, {required bool mirrorX}) {
    final lEye = face.landmarks[FaceLandmarkType.leftEye]?.position;
    final rEye = face.landmarks[FaceLandmarkType.rightEye]?.position;
    final box = face.boundingBox;

    double mapX(num px) {
      final norm = (px / math.max(1.0, imgW)).clamp(0.0, 1.0);
      return mirrorX ? (1.0 - norm) : norm;
    }

    double mapY(num py) => (py / math.max(1.0, imgH)).clamp(0.0, 1.0);

    final double rawCx;
    final double rawCy;
    final double rawEyeDist;
    double rawRoll = -(face.headEulerAngleZ ?? 0.0);

    if (lEye != null && rEye != null) {
      final lx = mapX(lEye.x);
      final ly = mapY(lEye.y);
      final rx = mapX(rEye.x);
      final ry = mapY(rEye.y);
      rawCx = (lx + rx) / 2.0;
      rawCy = (ly + ry) / 2.0;
      final dx = rx - lx;
      final dy = (ry - ly) * (imgH / math.max(1.0, imgW));
      rawEyeDist = (math.sqrt(dx * dx + dy * dy) * 1.15).clamp(0.14, 0.56);
      rawRoll = (math.atan2(dy, mirrorX ? -dx : dx) * 180.0 / math.pi).clamp(-35.0, 35.0);
    } else {
      rawCx = mapX(box.center.dx);
      rawCy = mapY(box.top + box.height * 0.36);
      rawEyeDist = ((box.width / math.max(1.0, imgW)) * 0.52).clamp(0.14, 0.56);
    }

    final rawYaw = ((face.headEulerAngleY ?? 0.0) * (mirrorX ? -1.0 : 1.0)).clamp(-42.0, 42.0);
    final rawPitch = (face.headEulerAngleX ?? 0.0).clamp(-26.0, 26.0);

    final target = FacePose(
      cx: rawCx,
      cy: rawCy,
      eyeDist: rawEyeDist,
      yaw: rawYaw,
      pitch: rawPitch,
      roll: rawRoll,
    );

    final wToH = box.width / math.max(1.0, box.height);
    final estPd = (rawEyeDist * 235).round().clamp(54, 70);
    final jawPts = face.contours[FaceContourType.face]?.points;
    double jawToCheek = 0.80;
    if (jawPts != null && jawPts.length >= 24) {
      final jawSpan = (jawPts[12].x - jawPts[24].x).abs();
      final cheekSpan = (jawPts[8].x - jawPts[28].x).abs();
      if (cheekSpan > 0) jawToCheek = (jawSpan / cheekSpan).clamp(0.55, 1.05);
    }
    final shape = FaceFitAnalysis.classifyShape(widthToHeight: wToH, jawToCheek: jawToCheek);
    final recSize = estPd <= 59 ? 'S' : (estPd >= 65 ? 'L' : 'M');

    setState(() {
      _pose = _faceLocked ? _pose.lerpTo(target, 0.42) : target;
      _faceLocked = true;
      _analysis = FaceFitAnalysis(faceShape: shape, pdMm: estPd, recommendedSize: recSize);
      _statusMsg = '3D face locked · Turn head left/right to test temple fit';
    });
  }

  Future<void> _captureLiveFrame() async {
    final ctrl = _camera;
    if (ctrl == null || !ctrl.value.isInitialized) return;
    try {
      if (ctrl.value.isStreamingImages) {
        await ctrl.stopImageStream();
      }
      final shot = await ctrl.takePicture();
      final bytes = await shot.readAsBytes();
      final file = File(shot.path);
      await _stopCamera(updateState: false);
      await _applySelfieBytes(bytes, file: file, sourceLabel: 'Live AR snapshot');
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Could not capture snapshot: $e');
      }
    }
  }

  Future<void> _pickSelfie(ImageSource source) async {
    await _stopCamera(updateState: false);
    try {
      final picked = await _picker.pickImage(
        source: source,
        preferredCameraDevice: source == ImageSource.camera ? CameraDevice.front : CameraDevice.rear,
        maxWidth: 1200,
        maxHeight: 1600,
        imageQuality: 90,
      );
      if (picked == null || !mounted) return;
      final bytes = await picked.readAsBytes();
      File? file;
      try {
        final candidate = File(picked.path);
        if (await candidate.exists()) {
          file = candidate;
        }
      } catch (_) {}
      await _applySelfieBytes(
        bytes,
        file: file,
        sourceLabel: source == ImageSource.camera ? 'Camera selfie' : 'Uploaded selfie',
      );
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Could not load selfie: $e');
      }
    }
  }

  Future<void> _applySelfieBytes(
    Uint8List bytes, {
    File? file,
    required String sourceLabel,
  }) async {
    if (bytes.isEmpty) {
      if (mounted) setState(() => _statusMsg = 'Selected photo was empty. Try another image.');
      return;
    }
    Size decodedSize;
    try {
      final codec = await ui.instantiateImageCodec(bytes, targetWidth: 1080);
      final frame = await codec.getNextFrame();
      decodedSize = Size(frame.image.width.toDouble(), frame.image.height.toDouble());
      frame.image.dispose();
    } catch (e) {
      if (mounted) {
        setState(() => _statusMsg = 'Unsupported image format — please choose a JPG or PNG selfie.');
      }
      return;
    }

    // Ensure we always have a real readable file path for ML Kit & 3D Clothing sharing
    File resolvedFile;
    if (file != null && file.existsSync()) {
      resolvedFile = file;
    } else {
      resolvedFile = File('${Directory.systemTemp.path}/dzone_selfie_${DateTime.now().millisecondsSinceEpoch}.jpg');
      await resolvedFile.writeAsBytes(bytes, flush: true);
    }

    if (!mounted) return;
    setState(() {
      _selfieFile = resolvedFile;
      _selfieBytes = bytes;
      _selfieSize = decodedSize;
      _mode = _MirrorMode.photo;
      _faceLocked = false;
      _pose = const FacePose(cx: 0.5, cy: 0.44, eyeDist: 0.28);
      _statusMsg = 'Detecting face in your $sourceLabel...';
    });
    widget.onFaceCaptured?.call(resolvedFile);

    try {
      final faces = await _photoFaceDetector.processImage(InputImage.fromFilePath(resolvedFile.path));
      if (!mounted) return;
      if (faces.isNotEmpty) {
        // Compute pose from detected face relative to the oriented image dimensions
        final face = faces.first;
        final box = face.boundingBox;
        // Scale ML Kit coords if the original file dimensions differ from our 1080px preview decode
        double imgW = decodedSize.width;
        double imgH = decodedSize.height;
        try {
          final fullCodec = await ui.instantiateImageCodec(bytes);
          final fullFrame = await fullCodec.getNextFrame();
          imgW = fullFrame.image.width.toDouble();
          imgH = fullFrame.image.height.toDouble();
          fullFrame.image.dispose();
        } catch (_) {}
        if (box.right > imgW * 1.05 || box.bottom > imgH * 1.05) {
          final tmp = imgW;
          imgW = imgH;
          imgH = tmp;
        }
        _applyDetectedFace(face, imgW, imgH, mirrorX: false);
        setState(() => _statusMsg = '$sourceLabel fitted & shared with 3D Clothing Mannequin!');
      } else {
        setState(() => _statusMsg = '$sourceLabel loaded — drag glasses onto your eyes or adjust width.');
      }
    } catch (_) {
      if (mounted) {
        setState(() => _statusMsg = '$sourceLabel loaded — drag glasses onto your eyes to fit.');
      }
    }
  }

  void _selectFrame(int idx) {
    setState(() {
      _frameIndex = idx;
      _colorIndex = 0;
      _tintId = kEyewearFrames[idx].defaultTint;
    });
  }

  @override
  Widget build(BuildContext context) {
    final fitScore = _analysis.scoreFrame(_frame, _selectedSize);
    final isIdeal = _frame.bestShapes.contains(_analysis.faceShape);

    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 24),
      children: [
        // Action Bar
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: _mode == _MirrorMode.camera ? DZoneTheme.crimson : DZoneTheme.ink,
                foregroundColor: DZoneTheme.paper,
              ),
              onPressed: _mode == _MirrorMode.camera ? () => _stopCamera() : _startLiveCamera,
              icon: Icon(
                _mode == _MirrorMode.camera ? Icons.videocam_off_rounded : Icons.videocam_rounded,
                size: 16,
              ),
              label: Text(
                _mode == _MirrorMode.camera ? 'Stop AR Camera' : 'Live 3D AR Camera',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
              ),
            ),
            if (_mode == _MirrorMode.camera) ...[
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: DZoneTheme.gold,
                  foregroundColor: DZoneTheme.ink,
                ),
                onPressed: _captureLiveFrame,
                icon: const Icon(Icons.camera_alt_rounded, size: 16),
                label: const Text('Snap Photo', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
              ),
              OutlinedButton.icon(
                onPressed: _flipCamera,
                icon: const Icon(Icons.flip_camera_ios_rounded, size: 16),
                label: const Text('Flip', style: TextStyle(fontSize: 12)),
              ),
            ],
            OutlinedButton.icon(
              onPressed: () => _pickSelfie(ImageSource.camera),
              icon: const Icon(Icons.camera_alt_outlined, size: 16),
              label: const Text('Camera', style: TextStyle(fontSize: 12)),
            ),
            OutlinedButton.icon(
              onPressed: () => _pickSelfie(ImageSource.gallery),
              icon: const Icon(Icons.face_retouching_natural_rounded, size: 16),
              label: const Text('Upload Selfie', style: TextStyle(fontSize: 12)),
            ),
            FilterChip(
              selected: _splitCompare,
              label: const Text('Split', style: TextStyle(fontSize: 11)),
              onSelected: (v) => setState(() => _splitCompare = v),
            ),
            FilterChip(
              selected: _showOriginal,
              label: Text(_showOriginal ? 'Original' : 'Compare', style: const TextStyle(fontSize: 11)),
              onSelected: (v) => setState(() => _showOriginal = v),
            ),
          ],
        ),
        const SizedBox(height: 10),

        // 3D Live Mirror Stage
        Container(
          height: 390,
          decoration: BoxDecoration(
            color: const Color(0xFFEAE0D5),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: DZoneTheme.gold, width: 1.5),
            boxShadow: [
              BoxShadow(
                color: DZoneTheme.wine.withValues(alpha: 0.18),
                blurRadius: 16,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: LayoutBuilder(
            builder: (ctx, box) {
              Rect? photoRect;
              if (_mode == _MirrorMode.photo && _selfieSize != null) {
                final containerSize = Size(box.maxWidth, box.maxHeight);
                final fitted = applyBoxFit(BoxFit.contain, _selfieSize!, containerSize);
                final dstSize = fitted.destination;
                photoRect = Alignment.center.inscribe(dstSize, Offset.zero & containerSize);
              }
              final activePose = _mode == _MirrorMode.studio
                  ? _pose.copyWith(yaw: _previewYaw)
                  : (photoRect != null
                      ? _pose.copyWith(
                          cx: (photoRect.left + _pose.cx * photoRect.width) / math.max(1.0, box.maxWidth),
                          cy: (photoRect.top + _pose.cy * photoRect.height) / math.max(1.0, box.maxHeight),
                          eyeDist: _pose.eyeDist * (photoRect.width / math.max(1.0, box.maxWidth)),
                        )
                      : _pose);
              return GestureDetector(
                onPanStart: (d) {
                  if (_mode == _MirrorMode.camera && _faceLocked) return;
                  _dragStartGlobal = d.localPosition;
                  _dragStartPose = _pose;
                },
                onPanUpdate: (d) {
                  if (_dragStartGlobal == null || _dragStartPose == null) return;
                  final refW = photoRect?.width ?? box.maxWidth;
                  final refH = photoRect?.height ?? box.maxHeight;
                  final dx = (d.localPosition.dx - _dragStartGlobal!.dx) / math.max(1.0, refW);
                  final dy = (d.localPosition.dy - _dragStartGlobal!.dy) / math.max(1.0, refH);
                  setState(() {
                    _pose = _dragStartPose!.copyWith(
                      cx: (_dragStartPose!.cx + dx).clamp(0.08, 0.92),
                      cy: (_dragStartPose!.cy + dy).clamp(0.08, 0.92),
                    );
                  });
                },
                onPanEnd: (_) {
                  _dragStartGlobal = null;
                  _dragStartPose = null;
                },
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (_mode == _MirrorMode.camera && _camera != null && _camera!.value.isInitialized)
                      FittedBox(
                        fit: BoxFit.cover,
                        child: SizedBox(
                          width: _camera!.value.previewSize?.height ?? 720,
                          height: _camera!.value.previewSize?.width ?? 960,
                          child: _frontCam?.lensDirection == CameraLensDirection.front
                              ? Transform(
                                  alignment: Alignment.center,
                                  transform: Matrix4.diagonal3Values(-1, 1, 1),
                                  child: CameraPreview(_camera!),
                                )
                              : CameraPreview(_camera!),
                        ),
                      )
                    else if (_mode == _MirrorMode.photo && (_selfieBytes != null || _selfieFile != null))
                      photoRect != null
                          ? Positioned.fromRect(
                              rect: photoRect,
                              child: _selfieBytes != null
                                  ? Image.memory(
                                      _selfieBytes!,
                                      fit: BoxFit.fill,
                                      gaplessPlayback: true,
                                    )
                                  : Image.file(
                                      _selfieFile!,
                                      fit: BoxFit.fill,
                                      gaplessPlayback: true,
                                    ),
                            )
                          : (_selfieBytes != null
                              ? Image.memory(_selfieBytes!, fit: BoxFit.contain, gaplessPlayback: true)
                              : Image.file(_selfieFile!, fit: BoxFit.contain, gaplessPlayback: true))
                    else
                      CustomPaint(
                        painter: StudioFacePainter(skinTone: _skinTone, pose: activePose),
                      ),

                    if (_mode == _MirrorMode.camera && !_faceLocked)
                      CustomPaint(painter: FaceScanReticlePainter(locked: _faceLocked)),

                    if (!_showOriginal)
                      AnimatedBuilder(
                        animation: _sheenCtrl,
                        builder: (_, __) => CustomPaint(
                          painter: EyewearFramePainter(
                            pose: activePose,
                            frame: _frame,
                            frameColor: _color.frame,
                            accentColor: _color.accent,
                            tint: _tint,
                            sizeLabel: _selectedSize,
                            manualScale: _manualScale,
                            nudgeY: _nudgeY,
                            gleamPhase: _sheenCtrl.value * math.pi * 2,
                            splitClipRight: _splitCompare ? _splitPos : null,
                          ),
                        ),
                      ),

                    // Top live status & fit score badges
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
                                  _mode == _MirrorMode.camera
                                      ? (_faceLocked ? Icons.verified_rounded : Icons.center_focus_weak_rounded)
                                      : Icons.auto_awesome_rounded,
                                  size: 12,
                                  color: _faceLocked ? const Color(0xFF34D399) : DZoneTheme.gold,
                                ),
                                const SizedBox(width: 5),
                                Text(
                                  _mode == _MirrorMode.camera
                                      ? (_faceLocked ? '3D FACE LOCK · LIVE' : 'SCANNING FACE...')
                                      : (_mode == _MirrorMode.photo ? 'SELFIE · DRAG TO FIT' : 'STUDIO 3D MIRROR'),
                                  style: const TextStyle(color: DZoneTheme.paper, fontSize: 9.5, fontWeight: FontWeight.w800),
                                ),
                              ],
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.92),
                              borderRadius: BorderRadius.circular(99),
                              border: Border.all(color: DZoneTheme.gold),
                            ),
                            child: Text(
                              '★ ${fitScore.toStringAsFixed(1)}/10',
                              style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, color: DZoneTheme.ink),
                            ),
                          ),
                        ],
                      ),
                    ),

                    if (_splitCompare)
                      Positioned(
                        left: 16,
                        right: 16,
                        bottom: 10,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
                          decoration: BoxDecoration(
                            color: DZoneTheme.ink.withValues(alpha: 0.78),
                            borderRadius: BorderRadius.circular(99),
                          ),
                          child: Row(
                            children: [
                              const Text('Before', style: TextStyle(color: DZoneTheme.paper, fontSize: 9.5, fontWeight: FontWeight.w700)),
                              Expanded(
                                child: Slider(
                                  value: _splitPos,
                                  min: 0.1,
                                  max: 0.9,
                                  activeColor: DZoneTheme.gold,
                                  onChanged: (v) => setState(() => _splitPos = v),
                                ),
                              ),
                              const Text('Specs', style: TextStyle(color: DZoneTheme.paper, fontSize: 9.5, fontWeight: FontWeight.w700)),
                            ],
                          ),
                        ),
                      )
                    else if (_mode == _MirrorMode.studio)
                      Positioned(
                        left: 16,
                        right: 16,
                        bottom: 10,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
                          decoration: BoxDecoration(
                            color: DZoneTheme.ink.withValues(alpha: 0.78),
                            borderRadius: BorderRadius.circular(99),
                          ),
                          child: Row(
                            children: [
                              const Text('Turn 3D', style: TextStyle(color: DZoneTheme.paper, fontSize: 9.5, fontWeight: FontWeight.w700)),
                              Expanded(
                                child: Slider(
                                  value: _previewYaw,
                                  min: -34,
                                  max: 34,
                                  activeColor: DZoneTheme.gold,
                                  onChanged: (v) => setState(() => _previewYaw = v),
                                ),
                              ),
                              Text('${_previewYaw.round()}°', style: const TextStyle(color: DZoneTheme.gold, fontSize: 10, fontWeight: FontWeight.w700)),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              );
            },
          ),
        ),

        if (_statusMsg.isNotEmpty) ...[
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Row(
              children: [
                const Icon(Icons.auto_awesome_rounded, size: 15, color: DZoneTheme.crimson),
                const SizedBox(width: 8),
                Expanded(child: Text(_statusMsg, style: const TextStyle(fontSize: 11.5, color: DZoneTheme.ink))),
              ],
            ),
          ),
        ],

        if (_mode == _MirrorMode.studio) ...[
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('Studio skin tone', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
              Row(
                children: const [Color(0xFFE8C3A5), Color(0xFFC69069), Color(0xFF8E5A3C), Color(0xFF5E3824)]
                    .map((c) => GestureDetector(
                          onTap: () => setState(() => _skinTone = c),
                          child: Container(
                            width: 24,
                            height: 24,
                            margin: const EdgeInsets.only(left: 7),
                            decoration: BoxDecoration(
                              color: c,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: _skinTone == c ? DZoneTheme.crimson : Colors.white,
                                width: _skinTone == c ? 2.5 : 1.5,
                              ),
                            ),
                          ),
                        ))
                    .toList(),
              ),
            ],
          ),
        ],

        const SizedBox(height: 14),

        // Lenskart-style Frame Selector Carousel
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Select Frame (${kEyewearFrames.length} Styles)',
              style: const TextStyle(fontFamily: 'serif', fontSize: 17, fontWeight: FontWeight.w700, color: DZoneTheme.ink),
            ),
            Text('Best for ${_analysis.faceShape}', style: const TextStyle(fontSize: 11, color: DZoneTheme.emerald, fontWeight: FontWeight.w700)),
          ],
        ),
        const SizedBox(height: 8),
        SizedBox(
          height: 116,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: kEyewearFrames.length,
            separatorBuilder: (_, __) => const SizedBox(width: 9),
            itemBuilder: (_, idx) {
              final f = kEyewearFrames[idx];
              final active = idx == _frameIndex;
              final fit = f.bestShapes.contains(_analysis.faceShape);
              return InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () => _selectFrame(idx),
                child: Container(
                  width: 126,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: active ? const Color(0xFFFFF7EE) : Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: active ? DZoneTheme.crimson : DZoneTheme.border,
                      width: active ? 2 : 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Stack(
                          children: [
                            Positioned.fill(
                              child: CustomPaint(
                                painter: EyewearThumbnailPainter(
                                  frame: f,
                                  frameColor: f.colors.first.frame,
                                  accentColor: f.colors.first.accent,
                                  tint: kLensTints.firstWhere((t) => t.id == f.defaultTint),
                                ),
                              ),
                            ),
                            if (fit)
                              Positioned(
                                top: 0,
                                right: 0,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFECFDF5),
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: const Text('FIT', style: TextStyle(fontSize: 7.5, fontWeight: FontWeight.w900, color: DZoneTheme.emerald)),
                                ),
                              ),
                          ],
                        ),
                      ),
                      Text(f.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                      Text('₹${f.priceInr}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: DZoneTheme.crimson)),
                    ],
                  ),
                ),
              );
            },
          ),
        ),

        const SizedBox(height: 12),

        // Frame Color Finish Chips
        Text('Frame Finish · ${_color.label}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: List.generate(_frame.colors.length, (i) {
            final c = _frame.colors[i];
            final active = i == _colorIndex;
            return ChoiceChip(
              avatar: CircleAvatar(backgroundColor: c.frame, radius: 7),
              label: Text(c.label, style: const TextStyle(fontSize: 11)),
              selected: active,
              selectedColor: DZoneTheme.ink,
              labelStyle: TextStyle(color: active ? DZoneTheme.paper : DZoneTheme.ink, fontWeight: FontWeight.w600),
              onSelected: (_) => setState(() => _colorIndex = i),
            );
          }),
        ),

        const SizedBox(height: 12),

        // Lens Coatings & Tints
        const Text('Lens Coating & Tint', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: DZoneTheme.muted)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 7,
          runSpacing: 6,
          children: kLensTints.map((t) {
            final active = t.id == _tintId;
            return ChoiceChip(
              avatar: CircleAvatar(backgroundColor: t.swatch, radius: 7),
              label: Text(t.label, style: const TextStyle(fontSize: 11)),
              selected: active,
              selectedColor: DZoneTheme.crimson,
              labelStyle: TextStyle(color: active ? Colors.white : DZoneTheme.ink, fontWeight: FontWeight.w600),
              onSelected: (_) => setState(() => _tintId = t.id),
            );
          }).toList(),
        ),

        const SizedBox(height: 12),

        // Frame Size & Fine-Tune
        Row(
          children: [
            Expanded(
              child: SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'S', label: Text('S · 130mm', style: TextStyle(fontSize: 10.5))),
                  ButtonSegment(value: 'M', label: Text('M · 138mm', style: TextStyle(fontSize: 10.5))),
                  ButtonSegment(value: 'L', label: Text('L · 146mm', style: TextStyle(fontSize: 10.5))),
                ],
                selected: {_selectedSize},
                onSelectionChanged: (s) => setState(() => _selectedSize = s.first),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filledTonal(
              tooltip: 'Fine-tune fit',
              onPressed: () => setState(() => _showFineTune = !_showFineTune),
              icon: const Icon(Icons.tune_rounded),
            ),
          ],
        ),

        if (_showFineTune) ...[
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: DZoneTheme.border),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    Text('Width ${(100 * _manualScale).round()}%', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                    Expanded(
                      child: Slider(
                        value: _manualScale,
                        min: 0.75,
                        max: 1.35,
                        activeColor: DZoneTheme.crimson,
                        onChanged: (v) => setState(() => _manualScale = v),
                      ),
                    ),
                  ],
                ),
                Row(
                  children: [
                    Text('Nose ${_nudgeY.toStringAsFixed(1)}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                    Expanded(
                      child: Slider(
                        value: _nudgeY,
                        min: -2.0,
                        max: 2.0,
                        activeColor: DZoneTheme.ink,
                        onChanged: (v) => setState(() => _nudgeY = v),
                      ),
                    ),
                  ],
                ),
                TextButton.icon(
                  onPressed: () => setState(() {
                    _manualScale = 1.0;
                    _nudgeY = 0.0;
                    _previewYaw = 0.0;
                    _pose = const FacePose();
                  }),
                  icon: const Icon(Icons.restart_alt_rounded, size: 16),
                  label: const Text('Reset Fit Position'),
                ),
              ],
            ),
          ),
        ],

        const SizedBox(height: 14),

        // Lenskart-style Face Fit Analysis Card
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
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('FACE FIT ANALYSIS', style: TextStyle(fontSize: 9.5, letterSpacing: 1.4, color: DZoneTheme.gold, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 2),
                      Text(
                        '${fitScore.toStringAsFixed(1)} / 10',
                        style: const TextStyle(fontFamily: 'serif', fontSize: 28, fontWeight: FontWeight.w700, color: DZoneTheme.paper),
                      ),
                      Text(
                        isIdeal
                            ? 'Ideal match for ${_analysis.faceShape} face'
                            : 'Bold style on ${_analysis.faceShape} face',
                        style: const TextStyle(fontSize: 11.5, color: Color(0xFFF2DFC7)),
                      ),
                    ],
                  ),
                  const Icon(Icons.face_retouching_natural_rounded, color: DZoneTheme.gold, size: 34),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: _MetricChip('SHAPE', _analysis.faceShape)),
                  const SizedBox(width: 8),
                  Expanded(child: _MetricChip('EST. PD', '${_analysis.pdMm} mm')),
                  const SizedBox(width: 8),
                  Expanded(child: _MetricChip('BEST SIZE', _analysis.recommendedSize)),
                ],
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: DZoneTheme.gold,
                    foregroundColor: DZoneTheme.ink,
                  ),
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => PriceIntelligenceScreen(baseUrl: widget.store.api.baseUrl),
                      ),
                    );
                  },
                  icon: const Icon(Icons.show_chart_rounded, size: 17),
                  label: Text(
                    'Compare "${_frame.name}" Prices (10 Stores)',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        const Text(
          'All live camera frames and face measurements stay 100% private on your device — nothing is uploaded.',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 10.5, color: DZoneTheme.muted),
        ),
      ],
    );
  }
}

class _MetricChip extends StatelessWidget {
  final String label;
  final String value;
  const _MetricChip(this.label, this.value);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 7),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        children: [
          Text(label, style: const TextStyle(fontSize: 8.5, color: DZoneTheme.gold, fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text(value, style: const TextStyle(fontSize: 12, color: DZoneTheme.paper, fontWeight: FontWeight.w800)),
        ],
      ),
    );
  }
}
