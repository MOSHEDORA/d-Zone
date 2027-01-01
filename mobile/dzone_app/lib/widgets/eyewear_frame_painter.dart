import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../models/eyewear_models.dart';

/// Builds realistic lens contour paths for every frame style.
Path buildEyewearLensPath({
  required EyewearStyleId style,
  required double cx,
  required double cy,
  required double w,
  required double h,
  required bool isLeft,
}) {
  final s = isLeft ? 1.0 : -1.0;
  final hw = w / 2;
  final hh = h / 2;
  final path = Path();

  switch (style) {
    case EyewearStyleId.aviator:
      path.moveTo(cx - s * hw * 0.88, cy - hh * 0.82);
      path.quadraticBezierTo(cx, cy - hh * 1.02, cx + s * hw * 0.92, cy - hh * 0.66);
      path.cubicTo(
        cx + s * hw * 1.04, cy + hh * 0.16,
        cx + s * hw * 0.78, cy + hh * 1.06,
        cx + s * hw * 0.08, cy + hh * 1.02,
      );
      path.cubicTo(
        cx - s * hw * 0.66, cy + hh * 0.98,
        cx - s * hw * 1.06, cy + hh * 0.32,
        cx - s * hw * 0.96, cy - hh * 0.42,
      );
      path.close();
      break;
    case EyewearStyleId.round:
      path.addOval(Rect.fromCenter(center: Offset(cx, cy), width: w * 0.95, height: h * 0.96));
      break;
    case EyewearStyleId.cateye:
      path.moveTo(cx - s * hw * 1.08, cy - hh * 0.98);
      path.quadraticBezierTo(cx, cy - hh * 0.76, cx + s * hw * 0.86, cy - hh * 0.62);
      path.cubicTo(
        cx + s * hw * 1.02, cy - hh * 0.1,
        cx + s * hw * 0.86, cy + hh * 0.9,
        cx + s * hw * 0.08, cy + hh * 0.92,
      );
      path.cubicTo(
        cx - s * hw * 0.72, cy + hh * 0.94,
        cx - s * hw * 1.06, cy + hh * 0.2,
        cx - s * hw * 1.08, cy - hh * 0.98,
      );
      path.close();
      break;
    case EyewearStyleId.hexagonal:
      final pts = <Offset>[
        Offset(cx + s * (-hw * 0.56), cy - hh * 0.92),
        Offset(cx + s * (hw * 0.58), cy - hh * 0.92),
        Offset(cx + s * (hw * 1.0), cy - hh * 0.06),
        Offset(cx + s * (hw * 0.56), cy + hh * 0.92),
        Offset(cx + s * (-hw * 0.58), cy + hh * 0.92),
        Offset(cx + s * (-hw * 1.0), cy + hh * 0.06),
      ];
      path.addPolygon(pts, true);
      break;
    case EyewearStyleId.rectangle:
      path.addRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: Offset(cx, cy), width: w, height: h),
          Radius.circular(math.min(w, h) * 0.18),
        ),
      );
      break;
    case EyewearStyleId.sport:
      path.moveTo(cx - s * hw * 1.05, cy - hh * 0.72);
      path.quadraticBezierTo(cx, cy - hh * 1.02, cx + s * hw * 0.98, cy - hh * 0.62);
      path.quadraticBezierTo(cx + s * hw * 0.94, cy + hh * 0.82, cx + s * hw * 0.02, cy + hh * 0.88);
      path.quadraticBezierTo(cx - s * hw * 0.98, cy + hh * 0.76, cx - s * hw * 1.05, cy - hh * 0.72);
      path.close();
      break;
    case EyewearStyleId.clubmaster:
    case EyewearStyleId.wayfarer:
      path.moveTo(cx - s * hw * 1.02, cy - hh * 0.84);
      path.quadraticBezierTo(cx, cy - hh * 0.98, cx + s * hw * 0.92, cy - hh * 0.74);
      path.cubicTo(
        cx + s * hw * 1.04, cy - hh * 0.12,
        cx + s * hw * 0.88, cy + hh * 0.94,
        cx + s * hw * 0.04, cy + hh * 0.92,
      );
      path.cubicTo(
        cx - s * hw * 0.76, cy + hh * 0.9,
        cx - s * hw * 1.04, cy + hh * 0.14,
        cx - s * hw * 1.02, cy - hh * 0.84,
      );
      path.close();
      break;
  }
  return path;
}

/// 3D perspective eyewear renderer with yaw foreshortening, temple arm occlusion,
/// soft cheek shadows, nose pads, hinge rivets, and animated lens sheen.
class EyewearFramePainter extends CustomPainter {
  final FacePose pose;
  final EyewearFramePreset frame;
  final Color frameColor;
  final Color accentColor;
  final LensTintPreset tint;
  final String sizeLabel;
  final double manualScale;
  final double nudgeY;
  final double gleamPhase;
  final double? splitClipRight; // 0..1 when split before/after is active

  const EyewearFramePainter({
    required this.pose,
    required this.frame,
    required this.frameColor,
    required this.accentColor,
    required this.tint,
    required this.sizeLabel,
    this.manualScale = 1.0,
    this.nudgeY = 0.0,
    this.gleamPhase = 0.0,
    this.splitClipRight,
  });

  @override
  void paint(Canvas canvas, Size size) {
    if (splitClipRight != null) {
      canvas.save();
      canvas.clipRect(
        Rect.fromLTRB(size.width * splitClipRight!, 0, size.width, size.height),
      );
    }

    final baseEyePx = pose.eyeDist * size.width;
    final totalScale = sizeMultiplier(sizeLabel) * manualScale;
    final lensW = baseEyePx * frame.lensWidthRatio * totalScale;
    final lensH = baseEyePx * frame.lensHeightRatio * totalScale;
    final bridgeW = baseEyePx * frame.bridgeRatio * totalScale;

    final yawRad = pose.yaw * math.pi / 180.0;
    final pitchRad = pose.pitch * math.pi / 180.0;
    final rollRad = pose.roll * math.pi / 180.0;

    final cosYaw = math.max(0.45, math.cos(yawRad));
    final leftScaleX = math.max(0.55, cosYaw + math.sin(yawRad) * 0.24);
    final rightScaleX = math.max(0.55, cosYaw - math.sin(yawRad) * 0.24);

    final centerX = pose.cx * size.width;
    final centerY = pose.cy * size.height +
        nudgeY * (baseEyePx * 0.12) +
        math.sin(pitchRad) * baseEyePx * 0.14;
    final rimPx = math.max(1.8, (frame.rimThickness * baseEyePx) / 115.0);

    final leftCenterX = -(bridgeW / 2 + (lensW * leftScaleX) / 2);
    final rightCenterX = bridgeW / 2 + (lensW * rightScaleX) / 2;
    final leftOuterX = leftCenterX - (lensW * leftScaleX) / 2;
    final rightOuterX = rightCenterX + (lensW * rightScaleX) / 2;

    canvas.save();
    canvas.translate(centerX, centerY);
    canvas.rotate(rollRad);

    // 1. Soft drop shadows cast on cheeks & nose bridge
    final shadowPaint = Paint()
      ..color = const Color(0x47180E0C)
      ..maskFilter = MaskFilter.blur(BlurStyle.normal, math.max(4.0, baseEyePx * 0.055));
    canvas.save();
    canvas.translate(math.sin(yawRad) * -5.0, math.max(3.0, baseEyePx * 0.08));
    canvas.drawPath(
      buildEyewearLensPath(style: frame.id, cx: leftCenterX, cy: 2, w: lensW * leftScaleX, h: lensH, isLeft: true),
      shadowPaint,
    );
    canvas.drawPath(
      buildEyewearLensPath(style: frame.id, cx: rightCenterX, cy: 2, w: lensW * rightScaleX, h: lensH, isLeft: false),
      shadowPaint,
    );
    canvas.restore();

    // 2. Curved glossy temple arms with yaw-based ear occlusion
    void drawTemple(double side, double outerX) {
      final turnAway = side * math.sin(yawRad);
      if (turnAway < -0.46) return;
      final armLen = math.max(baseEyePx * 0.22, baseEyePx * (0.98 + turnAway * 0.72));
      final endX = outerX + side * armLen * (0.62 + math.max(0.0, turnAway) * 0.35);
      final endY = -lensH * 0.06 - baseEyePx * 0.08 + math.sin(pitchRad) * baseEyePx * 0.16;
      final cpX = outerX + side * armLen * 0.45;
      final cpY = -lensH * 0.24;
      final alpha = (1.0 - math.max(0.0, -turnAway) * 1.4).clamp(0.28, 1.0);

      final path = Path()
        ..moveTo(outerX, -lensH * 0.24)
        ..quadraticBezierTo(cpX, cpY, endX, endY);
      final shadowPath = Path()
        ..moveTo(outerX, -lensH * 0.24 + 2.5)
        ..quadraticBezierTo(cpX, cpY + 2.5, endX, endY + 2.5);

      canvas.drawPath(
        shadowPath,
        Paint()
          ..color = const Color(0x55120C0A).withValues(alpha: 0.35 * alpha)
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = rimPx * 1.1,
      );
      final armColor = frame.id == EyewearStyleId.clubmaster ? accentColor : frameColor;
      canvas.drawPath(
        path,
        Paint()
          ..color = armColor.withValues(alpha: alpha)
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = math.max(2.0, rimPx * 0.85),
      );
      final gleamPath = Path()
        ..moveTo(outerX, -lensH * 0.26)
        ..quadraticBezierTo(cpX, cpY - 1.2, endX, endY - 1.0);
      canvas.drawPath(
        gleamPath,
        Paint()
          ..color = Colors.white.withValues(alpha: 0.36 * alpha)
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = math.max(0.8, rimPx * 0.22),
      );
    }

    drawTemple(-1, leftOuterX);
    drawTemple(1, rightOuterX);

    // 3. Silicone nose pads for wire / browline styles
    const padStyles = {
      EyewearStyleId.aviator,
      EyewearStyleId.hexagonal,
      EyewearStyleId.clubmaster,
      EyewearStyleId.rectangle,
      EyewearStyleId.round,
    };
    if (padStyles.contains(frame.id)) {
      for (final side in const [-1.0, 1.0]) {
        canvas.save();
        canvas.translate(side * (bridgeW * 0.52), lensH * 0.04);
        canvas.rotate(side * -0.22);
        final padRect = Rect.fromCenter(
          center: Offset.zero,
          width: math.max(4.0, baseEyePx * 0.055),
          height: math.max(8.0, baseEyePx * 0.11),
        );
        canvas.drawOval(padRect, Paint()..color = const Color(0x94FFF8EC));
        canvas.drawOval(
          padRect,
          Paint()
            ..color = accentColor
            ..style = PaintingStyle.stroke
            ..strokeWidth = 0.9,
        );
        canvas.restore();
      }
    }

    // 4. Lenses + Anti-Reflective sheen + Glossy frame strokes
    void drawLens(double side, double cxLens, double scaleX) {
      final isLeft = side < 0;
      final lw = lensW * scaleX;
      final lensPath = buildEyewearLensPath(
        style: frame.id,
        cx: cxLens,
        cy: 0,
        w: lw,
        h: lensH,
        isLeft: isLeft,
      );

      canvas.save();
      canvas.clipPath(lensPath);
      final bounds = Rect.fromCenter(center: Offset(cxLens, 0), width: lw * 1.4, height: lensH * 1.4);
      canvas.drawRect(
        bounds,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [tint.topColor, tint.bottomColor],
          ).createShader(bounds),
      );

      // Sweeping diagonal lens reflection gleam
      final sweepX = cxLens + math.sin(gleamPhase + yawRad * 1.4) * lw * 0.35;
      final sheenRect = Rect.fromLTRB(sweepX - lw * 0.45, -lensH * 0.8, sweepX + lw * 0.25, lensH * 0.8);
      canvas.drawRect(
        bounds,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Colors.white.withValues(alpha: 0.0),
              tint.sheenColor,
              Colors.white.withValues(alpha: 0.38),
              Colors.white.withValues(alpha: 0.0),
            ],
            stops: const [0.0, 0.42, 0.55, 0.72],
          ).createShader(sheenRect),
      );
      canvas.restore();

      // Rim stroke
      if (frame.id == EyewearStyleId.clubmaster) {
        canvas.drawPath(
          lensPath,
          Paint()
            ..color = accentColor
            ..style = PaintingStyle.stroke
            ..strokeWidth = math.max(1.8, rimPx * 0.38),
        );
        canvas.save();
        canvas.clipRect(Rect.fromLTWH(cxLens - lw * 0.65, -lensH * 0.75, lw * 1.3, lensH * 0.62));
        canvas.drawPath(
          lensPath,
          Paint()
            ..color = frameColor
            ..style = PaintingStyle.stroke
            ..strokeWidth = rimPx * 1.7,
        );
        canvas.restore();
      } else {
        canvas.drawPath(
          lensPath,
          Paint()
            ..color = frameColor
            ..style = PaintingStyle.stroke
            ..strokeJoin = StrokeJoin.round
            ..strokeWidth = rimPx,
        );
      }

      // Specular rim top highlight
      canvas.save();
      canvas.clipRect(Rect.fromLTWH(cxLens - lw * 0.6, -lensH * 0.72, lw * 1.2, lensH * 0.40));
      canvas.drawPath(
        lensPath,
        Paint()
          ..color = Colors.white.withValues(alpha: 0.28)
          ..style = PaintingStyle.stroke
          ..strokeWidth = math.max(1.0, rimPx * 0.24),
      );
      canvas.restore();

      // Hinge rivets
      if (const {
        EyewearStyleId.wayfarer,
        EyewearStyleId.cateye,
        EyewearStyleId.round,
        EyewearStyleId.clubmaster,
      }.contains(frame.id)) {
        final rx = cxLens + side * (lw * 0.47);
        final ry = -lensH * 0.34;
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset(rx, ry), width: 5.2, height: 2.6),
            const Radius.circular(1.3),
          ),
          Paint()..color = accentColor,
        );
      }
    }

    drawLens(-1, leftCenterX, leftScaleX);
    drawLens(1, rightCenterX, rightScaleX);

    // 5. Nose bridge (double bar for Aviator)
    final bLeft = leftCenterX + (lensW * leftScaleX) * 0.44;
    final bRight = rightCenterX - (lensW * rightScaleX) * 0.44;
    final bridgePath = Path()
      ..moveTo(bLeft, -lensH * 0.14)
      ..quadraticBezierTo(0, -lensH * 0.32, bRight, -lensH * 0.14);
    canvas.drawPath(
      bridgePath,
      Paint()
        ..color = frameColor
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = math.max(2.0, rimPx * 0.78),
    );
    if (frame.id == EyewearStyleId.aviator) {
      final topBar = Path()
        ..moveTo(bLeft, -lensH * 0.42)
        ..quadraticBezierTo(0, -lensH * 0.46, bRight, -lensH * 0.42);
      canvas.drawPath(
        topBar,
        Paint()
          ..color = accentColor
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = math.max(1.8, rimPx * 0.65),
      );
    }

    canvas.restore();

    if (splitClipRight != null) {
      canvas.restore();
      final splitX = size.width * splitClipRight!;
      canvas.drawLine(
        Offset(splitX, 0),
        Offset(splitX, size.height),
        Paint()
          ..color = const Color(0xFFDFB892)
          ..strokeWidth = 2.5,
      );
    }
  }

  @override
  bool shouldRepaint(covariant EyewearFramePainter old) =>
      old.pose.cx != pose.cx ||
      old.pose.cy != pose.cy ||
      old.pose.eyeDist != pose.eyeDist ||
      old.pose.yaw != pose.yaw ||
      old.pose.pitch != pose.pitch ||
      old.pose.roll != pose.roll ||
      old.frame.id != frame.id ||
      old.frameColor != frameColor ||
      old.tint.id != tint.id ||
      old.sizeLabel != sizeLabel ||
      old.manualScale != manualScale ||
      old.nudgeY != nudgeY ||
      old.gleamPhase != gleamPhase ||
      old.splitClipRight != splitClipRight;
}

/// Compact mini preview painter used in the frame style cards.
class EyewearThumbnailPainter extends CustomPainter {
  final EyewearFramePreset frame;
  final Color frameColor;
  final Color accentColor;
  final LensTintPreset tint;

  const EyewearThumbnailPainter({
    required this.frame,
    required this.frameColor,
    required this.accentColor,
    required this.tint,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final painter = EyewearFramePainter(
      pose: const FacePose(cx: 0.5, cy: 0.52, eyeDist: 0.46),
      frame: frame,
      frameColor: frameColor,
      accentColor: accentColor,
      tint: tint,
      sizeLabel: 'M',
      gleamPhase: 0.4,
    );
    painter.paint(canvas, size);
  }

  @override
  bool shouldRepaint(covariant EyewearThumbnailPainter old) =>
      old.frame.id != frame.id || old.frameColor != frameColor || old.tint.id != tint.id;
}

/// Realistic shaded studio portrait shown when camera/photo is not active.
class StudioFacePainter extends CustomPainter {
  final Color skinTone;
  final FacePose pose;

  const StudioFacePainter({required this.skinTone, required this.pose});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final rect = Offset.zero & size;
    canvas.drawRect(
      rect,
      Paint()
        ..shader = const RadialGradient(
          center: Alignment(0, -0.25),
          radius: 0.85,
          colors: [Color(0xFFFFFDF9), Color(0xFFF3EAE0), Color(0xFFDCCBC0)],
        ).createShader(rect),
    );

    final cx = w * pose.cx;
    final cy = h * (pose.cy + 0.04);
    final fW = w * 0.255;
    final fH = h * 0.295;

    // Neck & shoulders
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(cx - fW * 0.34, cy + fH * 0.65, fW * 0.68, fH * 0.55),
        const Radius.circular(20),
      ),
      Paint()..color = skinTone,
    );
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, cy + fH * 1.48), width: fW * 2.75, height: fH * 1.24),
      Paint()..color = const Color(0xFF271215),
    );

    // Ears
    for (final side in const [-1.0, 1.0]) {
      final earRect = Rect.fromCenter(
        center: Offset(cx + side * fW * 0.96, cy - fH * 0.06),
        width: fW * 0.32,
        height: fH * 0.48,
      );
      canvas.drawOval(earRect, Paint()..color = skinTone);
      canvas.drawOval(
        earRect,
        Paint()
          ..color = const Color(0x2828140E)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.6,
      );
    }

    // Head oval + side shading
    final headRect = Rect.fromCenter(center: Offset(cx, cy - fH * 0.04), width: fW * 1.92, height: fH * 2.0);
    canvas.drawOval(headRect, Paint()..color = skinTone);
    canvas.drawOval(
      headRect,
      Paint()
        ..shader = const LinearGradient(
          colors: [Color(0x38261410), Color(0x22FFFFFF), Color(0x10FFFFFF), Color(0x38261410)],
          stops: [0.0, 0.35, 0.68, 1.0],
        ).createShader(headRect),
    );

    // Hair
    canvas.drawArc(
      Rect.fromCenter(center: Offset(cx, cy - fH * 0.64), width: fW * 2.08, height: fH * 1.08),
      math.pi * 0.94,
      math.pi * 1.12,
      true,
      Paint()..color = const Color(0xFF241816),
    );
    for (final side in const [-1.0, 1.0]) {
      canvas.drawOval(
        Rect.fromCenter(center: Offset(cx + side * fW * 0.91, cy - fH * 0.34), width: fW * 0.28, height: fH * 0.68),
        Paint()..color = const Color(0xFF241816),
      );
    }

    final eyeY = h * pose.cy;
    final halfEye = (w * pose.eyeDist) / 2;

    // Eyebrows
    final browPaint = Paint()
      ..color = const Color(0xFF2A1B16)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = math.max(3.5, w * 0.011);
    for (final side in const [-1.0, 1.0]) {
      final brow = Path()
        ..moveTo(cx + side * (halfEye - fW * 0.24), eyeY - fH * 0.20)
        ..quadraticBezierTo(cx + side * halfEye, eyeY - fH * 0.28, cx + side * (halfEye + fW * 0.24), eyeY - fH * 0.18);
      canvas.drawPath(brow, browPaint);
    }

    // Realistic eyes
    for (final side in const [-1.0, 1.0]) {
      final ex = cx + side * halfEye;
      canvas.drawOval(
        Rect.fromCenter(center: Offset(ex, eyeY), width: fW * 0.36, height: fH * 0.15),
        Paint()..color = Colors.white,
      );
      canvas.drawCircle(Offset(ex, eyeY), fH * 0.056, Paint()..color = const Color(0xFF3B2316));
      canvas.drawCircle(Offset(ex, eyeY), fH * 0.028, Paint()..color = const Color(0xFF0F0A08));
      canvas.drawCircle(Offset(ex - 2.2, eyeY - 2.2), math.max(1.4, fH * 0.015), Paint()..color = Colors.white.withValues(alpha: 0.88));
    }

    // Nose bridge & nostrils
    final nosePath = Path()
      ..moveTo(cx - 2, eyeY + fH * 0.04)
      ..quadraticBezierTo(cx - fW * 0.07, eyeY + fH * 0.30, cx - fW * 0.12, eyeY + fH * 0.38);
    canvas.drawPath(
      nosePath,
      Paint()
        ..color = const Color(0x382A140E)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx - fW * 0.09, eyeY + fH * 0.42), width: fW * 0.11, height: fH * 0.048),
      Paint()..color = const Color(0x422A140E),
    );
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx + fW * 0.09, eyeY + fH * 0.42), width: fW * 0.11, height: fH * 0.048),
      Paint()..color = const Color(0x422A140E),
    );

    // Lips
    final lipPath = Path()
      ..moveTo(cx - fW * 0.28, eyeY + fH * 0.62)
      ..quadraticBezierTo(cx, eyeY + fH * 0.56, cx + fW * 0.28, eyeY + fH * 0.62)
      ..quadraticBezierTo(cx, eyeY + fH * 0.77, cx - fW * 0.28, eyeY + fH * 0.62);
    canvas.drawPath(lipPath, Paint()..color = const Color(0x90963E3E));
  }

  @override
  bool shouldRepaint(covariant StudioFacePainter old) =>
      old.skinTone != skinTone || old.pose.cx != pose.cx || old.pose.cy != pose.cy;
}

/// Golden Lenskart-style alignment reticle shown while calibrating live AR camera.
class FaceScanReticlePainter extends CustomPainter {
  final bool locked;
  const FaceScanReticlePainter({required this.locked});

  @override
  void paint(Canvas canvas, Size size) {
    if (locked) return;
    final oval = Rect.fromCenter(
      center: Offset(size.width * 0.5, size.height * 0.46),
      width: size.width * 0.56,
      height: size.height * 0.62,
    );
    canvas.drawOval(
      oval,
      Paint()
        ..color = const Color(0xCCDFB892)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.0,
    );
  }

  @override
  bool shouldRepaint(covariant FaceScanReticlePainter old) => old.locked != locked;
}
