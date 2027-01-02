import {
  Camera,
  CameraOff,
  Check,
  Download,
  Eye,
  Glasses,
  RefreshCw,
  RotateCcw,
  ScanFace,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Star,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

type FrameStyleId =
  | 'wayfarer'
  | 'aviator'
  | 'round'
  | 'cateye'
  | 'hexagonal'
  | 'clubmaster'
  | 'rectangle'
  | 'sport';

type LensTintId = 'clear' | 'bluecut' | 'smoke' | 'amber' | 'rose' | 'emerald';
type FrameSize = 'S' | 'M' | 'L';
type FaceShape = 'Oval' | 'Round' | 'Square' | 'Heart' | 'Diamond';

interface EyewearFrameDef {
  id: FrameStyleId;
  name: string;
  subtitle: string;
  material: string;
  price: number;
  bestShapes: FaceShape[];
  defaultColor: string;
  accentColor: string;
  colors: { label: string; hex: string; accent: string }[];
  defaultTint: LensTintId;
  bridgeRatio: number;
  lensWidthRatio: number;
  lensHeightRatio: number;
  rimThickness: number;
}

interface LensTintDef {
  id: LensTintId;
  label: string;
  topColor: string;
  bottomColor: string;
  sheenColor: string;
  swatch: string;
}

interface PoseState {
  cx: number; // normalized 0..1
  cy: number; // normalized 0..1
  eyeDist: number; // normalized width fraction
  yaw: number; // degrees (-45..45)
  pitch: number; // degrees (-30..30)
  roll: number; // degrees (-35..35)
}

interface FaceMetrics {
  shape: FaceShape;
  pdMm: number;
  recommendedSize: FrameSize;
  confidence: number;
}

const EYEWEAR_FRAMES: EyewearFrameDef[] = [
  {
    id: 'wayfarer',
    name: 'Atelier Wayfarer',
    subtitle: 'Classic Acetate · Full Rim',
    material: 'Hand-polished Acetate',
    price: 1699,
    bestShapes: ['Oval', 'Round', 'Heart'],
    defaultColor: '#1E1A18',
    accentColor: '#DFB892',
    colors: [
      { label: 'Obsidian', hex: '#1E1A18', accent: '#DFB892' },
      { label: 'Tortoise', hex: '#5A341C', accent: '#D8A45D' },
      { label: 'Wine', hex: '#5E1324', accent: '#DFB892' },
      { label: 'Matte Slate', hex: '#3B424D', accent: '#B8C4D4' },
    ],
    defaultTint: 'clear',
    bridgeRatio: 0.24,
    lensWidthRatio: 0.78,
    lensHeightRatio: 0.62,
    rimThickness: 6.2,
  },
  {
    id: 'aviator',
    name: 'Airborne Aviator',
    subtitle: 'Double Bridge · Teardrop',
    material: 'Titanium Wire Alloy',
    price: 2199,
    bestShapes: ['Square', 'Oval', 'Heart'],
    defaultColor: '#C59A4B',
    accentColor: '#F3D89A',
    colors: [
      { label: '18K Gold', hex: '#C59A4B', accent: '#F3D89A' },
      { label: 'Gunmetal', hex: '#4A4E55', accent: '#C4CAD2' },
      { label: 'Rose Gold', hex: '#C48175', accent: '#F2CBC2' },
      { label: 'Jet Metal', hex: '#1C1D1F', accent: '#6A6E75' },
    ],
    defaultTint: 'emerald',
    bridgeRatio: 0.22,
    lensWidthRatio: 0.84,
    lensHeightRatio: 0.74,
    rimThickness: 2.6,
  },
  {
    id: 'round',
    name: 'Retro Round',
    subtitle: 'Keyhole Bridge · Heritage',
    material: 'Bio-Acetate & Brass',
    price: 1899,
    bestShapes: ['Square', 'Diamond', 'Heart'],
    defaultColor: '#693B1F',
    accentColor: '#D6A45B',
    colors: [
      { label: 'Havana', hex: '#693B1F', accent: '#D6A45B' },
      { label: 'Antique Gold', hex: '#B4883E', accent: '#EFE0AC' },
      { label: 'Espresso', hex: '#2B1B15', accent: '#C08964' },
      { label: 'Amber Clear', hex: '#9A6B37', accent: '#F4CE93' },
    ],
    defaultTint: 'bluecut',
    bridgeRatio: 0.26,
    lensWidthRatio: 0.74,
    lensHeightRatio: 0.72,
    rimThickness: 4.5,
  },
  {
    id: 'cateye',
    name: 'Noir Cat-Eye',
    subtitle: 'Upswept Wing · Editorial',
    material: 'Italian Acetate',
    price: 2099,
    bestShapes: ['Round', 'Square', 'Diamond', 'Oval'],
    defaultColor: '#241418',
    accentColor: '#E4C5A3',
    colors: [
      { label: 'Jet Noir', hex: '#241418', accent: '#E4C5A3' },
      { label: 'Ruby Wine', hex: '#7A1631', accent: '#F3C79D' },
      { label: 'Champagne', hex: '#A98A68', accent: '#FFF1DC' },
      { label: 'Emerald', hex: '#18473D', accent: '#DFB892' },
    ],
    defaultTint: 'rose',
    bridgeRatio: 0.22,
    lensWidthRatio: 0.80,
    lensHeightRatio: 0.60,
    rimThickness: 5.5,
  },
  {
    id: 'hexagonal',
    name: 'Hexa Prism',
    subtitle: 'Geometric Slim · Ultralight',
    material: 'Stainless Steel',
    price: 1999,
    bestShapes: ['Round', 'Oval', 'Heart'],
    defaultColor: '#B87E5F',
    accentColor: '#F3CBB2',
    colors: [
      { label: 'Rose Brass', hex: '#B87E5F', accent: '#F3CBB2' },
      { label: 'Brushed Gold', hex: '#C69D4E', accent: '#F7E3AF' },
      { label: 'Matte Black', hex: '#222120', accent: '#9B958F' },
      { label: 'Silver', hex: '#98A0AA', accent: '#E3E7EC' },
    ],
    defaultTint: 'clear',
    bridgeRatio: 0.24,
    lensWidthRatio: 0.78,
    lensHeightRatio: 0.66,
    rimThickness: 2.5,
  },
  {
    id: 'clubmaster',
    name: 'Club Browline',
    subtitle: 'Semi-Rimless · Executive',
    material: 'Acetate & Gold Wire',
    price: 2299,
    bestShapes: ['Oval', 'Diamond', 'Round'],
    defaultColor: '#2E1E17',
    accentColor: '#CFA356',
    colors: [
      { label: 'Walnut Gold', hex: '#2E1E17', accent: '#CFA356' },
      { label: 'Onyx Silver', hex: '#1B1B1D', accent: '#C6CCD4' },
      { label: 'Tortoise Gold', hex: '#63371E', accent: '#E2BA6F' },
      { label: 'Ruby Brass', hex: '#620F15', accent: '#DFB892' },
    ],
    defaultTint: 'smoke',
    bridgeRatio: 0.25,
    lensWidthRatio: 0.79,
    lensHeightRatio: 0.63,
    rimThickness: 5.8,
  },
  {
    id: 'rectangle',
    name: 'Aero Titanium',
    subtitle: 'Featherlight · Office Pro',
    material: 'Beta-Titanium',
    price: 2499,
    bestShapes: ['Round', 'Oval', 'Heart'],
    defaultColor: '#454952',
    accentColor: '#B8BFC9',
    colors: [
      { label: 'Gunmetal', hex: '#454952', accent: '#B8BFC9' },
      { label: 'Matte Ink', hex: '#1E1D1C', accent: '#8E8882' },
      { label: 'Champagne Gold', hex: '#BA9858', accent: '#F2DDA8' },
      { label: 'Deep Navy', hex: '#1E2D4C', accent: '#B4C7E7' },
    ],
    defaultTint: 'bluecut',
    bridgeRatio: 0.24,
    lensWidthRatio: 0.80,
    lensHeightRatio: 0.50,
    rimThickness: 3.1,
  },
  {
    id: 'sport',
    name: 'Velocity Wrap',
    subtitle: 'Polarized Shield · Active',
    material: 'TR-90 Flex Polymer',
    price: 1599,
    bestShapes: ['Oval', 'Square', 'Diamond'],
    defaultColor: '#232020',
    accentColor: '#A6153A',
    colors: [
      { label: 'Carbon Ruby', hex: '#232020', accent: '#A6153A' },
      { label: 'Graphite Teal', hex: '#263238', accent: '#14B8A6' },
      { label: 'Sand Amber', hex: '#524034', accent: '#E59A3E' },
    ],
    defaultTint: 'amber',
    bridgeRatio: 0.16,
    lensWidthRatio: 0.88,
    lensHeightRatio: 0.58,
    rimThickness: 4.8,
  },
];

const LENS_TINTS: LensTintDef[] = [
  {
    id: 'clear',
    label: 'Clear AR',
    topColor: 'rgba(220, 245, 238, 0.12)',
    bottomColor: 'rgba(205, 225, 255, 0.08)',
    sheenColor: 'rgba(130, 255, 210, 0.26)',
    swatch: '#E7F6F2',
  },
  {
    id: 'bluecut',
    label: 'Blue-Cut',
    topColor: 'rgba(120, 170, 255, 0.18)',
    bottomColor: 'rgba(180, 210, 255, 0.10)',
    sheenColor: 'rgba(110, 175, 255, 0.36)',
    swatch: '#BFD8FF',
  },
  {
    id: 'smoke',
    label: 'Smoke Sun',
    topColor: 'rgba(18, 18, 22, 0.80)',
    bottomColor: 'rgba(42, 42, 50, 0.54)',
    sheenColor: 'rgba(255, 255, 255, 0.32)',
    swatch: '#2C2D33',
  },
  {
    id: 'amber',
    label: 'Amber Drive',
    topColor: 'rgba(155, 82, 18, 0.72)',
    bottomColor: 'rgba(220, 152, 58, 0.44)',
    sheenColor: 'rgba(255, 232, 175, 0.34)',
    swatch: '#C97B2E',
  },
  {
    id: 'rose',
    label: 'Rose Mirror',
    topColor: 'rgba(166, 21, 58, 0.60)',
    bottomColor: 'rgba(236, 150, 168, 0.36)',
    sheenColor: 'rgba(255, 220, 230, 0.42)',
    swatch: '#D45A7A',
  },
  {
    id: 'emerald',
    label: 'Emerald Sun',
    topColor: 'rgba(8, 72, 58, 0.78)',
    bottomColor: 'rgba(20, 132, 102, 0.48)',
    sheenColor: 'rgba(168, 255, 224, 0.36)',
    swatch: '#0F766E',
  },
];

const SIZE_MULT: Record<FrameSize, number> = { S: 0.91, M: 1.0, L: 1.1 };

function buildLensPath(
  ctx: CanvasRenderingContext2D,
  style: FrameStyleId,
  cx: number,
  cy: number,
  w: number,
  h: number,
  isLeft: boolean
) {
  const s = isLeft ? 1 : -1;
  const hw = w / 2;
  const hh = h / 2;
  ctx.beginPath();
  switch (style) {
    case 'aviator': {
      ctx.moveTo(cx - s * hw * 0.88, cy - hh * 0.82);
      ctx.quadraticCurveTo(cx, cy - hh * 1.02, cx + s * hw * 0.92, cy - hh * 0.66);
      ctx.bezierCurveTo(
        cx + s * hw * 1.04,
        cy + hh * 0.16,
        cx + s * hw * 0.78,
        cy + hh * 1.06,
        cx + s * hw * 0.08,
        cy + hh * 1.02
      );
      ctx.bezierCurveTo(
        cx - s * hw * 0.66,
        cy + hh * 0.98,
        cx - s * hw * 1.06,
        cy + hh * 0.32,
        cx - s * hw * 0.96,
        cy - hh * 0.42
      );
      ctx.closePath();
      break;
    }
    case 'round': {
      ctx.ellipse(cx, cy, hw * 0.95, hh * 0.96, 0, 0, Math.PI * 2);
      break;
    }
    case 'cateye': {
      ctx.moveTo(cx - s * hw * 1.08, cy - hh * 0.98);
      ctx.quadraticCurveTo(cx, cy - hh * 0.76, cx + s * hw * 0.86, cy - hh * 0.62);
      ctx.bezierCurveTo(
        cx + s * hw * 1.02,
        cy - hh * 0.1,
        cx + s * hw * 0.86,
        cy + hh * 0.9,
        cx + s * hw * 0.08,
        cy + hh * 0.92
      );
      ctx.bezierCurveTo(
        cx - s * hw * 0.72,
        cy + hh * 0.94,
        cx - s * hw * 1.06,
        cy + hh * 0.2,
        cx - s * hw * 1.08,
        cy - hh * 0.98
      );
      ctx.closePath();
      break;
    }
    case 'hexagonal': {
      const pts: [number, number][] = [
        [-hw * 0.56, -hh * 0.92],
        [hw * 0.58, -hh * 0.92],
        [hw * 1.0, -hh * 0.06],
        [hw * 0.56, hh * 0.92],
        [-hw * 0.58, hh * 0.92],
        [-hw * 1.0, hh * 0.06],
      ];
      ctx.moveTo(cx + s * pts[0][0], cy + pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(cx + s * pts[i][0], cy + pts[i][1]);
      }
      ctx.closePath();
      break;
    }
    case 'rectangle': {
      const r = Math.min(w, h) * 0.18;
      ctx.roundRect(cx - hw, cy - hh, w, h, r);
      break;
    }
    case 'sport': {
      ctx.moveTo(cx - s * hw * 1.05, cy - hh * 0.72);
      ctx.quadraticCurveTo(cx, cy - hh * 1.02, cx + s * hw * 0.98, cy - hh * 0.62);
      ctx.quadraticCurveTo(cx + s * hw * 0.94, cy + hh * 0.82, cx + s * hw * 0.02, cy + hh * 0.88);
      ctx.quadraticCurveTo(cx - s * hw * 0.98, cy + hh * 0.76, cx - s * hw * 1.05, cy - hh * 0.72);
      ctx.closePath();
      break;
    }
    case 'clubmaster':
    case 'wayfarer':
    default: {
      ctx.moveTo(cx - s * hw * 1.02, cy - hh * 0.84);
      ctx.quadraticCurveTo(cx, cy - hh * 0.98, cx + s * hw * 0.92, cy - hh * 0.74);
      ctx.bezierCurveTo(
        cx + s * hw * 1.04,
        cy - hh * 0.12,
        cx + s * hw * 0.88,
        cy + hh * 0.94,
        cx + s * hw * 0.04,
        cy + hh * 0.92
      );
      ctx.bezierCurveTo(
        cx - s * hw * 0.76,
        cy + hh * 0.9,
        cx - s * hw * 1.04,
        cy + hh * 0.14,
        cx - s * hw * 1.02,
        cy - hh * 0.84
      );
      ctx.closePath();
      break;
    }
  }
}

function drawRealisticGlasses(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pose: PoseState,
  frame: EyewearFrameDef,
  frameColor: string,
  accentColor: string,
  tint: LensTintDef,
  size: FrameSize,
  nudgeY: number,
  manualScale: number,
  gleamPhase: number
) {
  const baseEyePx = pose.eyeDist * width;
  const totalScale = SIZE_MULT[size] * manualScale;
  const lensW = baseEyePx * frame.lensWidthRatio * totalScale;
  const lensH = baseEyePx * frame.lensHeightRatio * totalScale;
  const bridgeW = baseEyePx * frame.bridgeRatio * totalScale;

  // Yaw foreshortening (realistic 3D turn like Lenskart!)
  const yawRad = (pose.yaw * Math.PI) / 180;
  const pitchRad = (pose.pitch * Math.PI) / 180;
  const rollRad = (pose.roll * Math.PI) / 180;
  const cosYaw = Math.max(0.45, Math.cos(yawRad));
  const leftScaleX = Math.max(0.55, cosYaw + Math.sin(yawRad) * 0.24);
  const rightScaleX = Math.max(0.55, cosYaw - Math.sin(yawRad) * 0.24);

  const centerX = pose.cx * width;
  const centerY = pose.cy * height + nudgeY * (baseEyePx * 0.12) + Math.sin(pitchRad) * baseEyePx * 0.14;
  const rimPx = Math.max(1.8, (frame.rimThickness * baseEyePx) / 115);

  const leftCenterX = -(bridgeW / 2 + (lensW * leftScaleX) / 2);
  const rightCenterX = bridgeW / 2 + (lensW * rightScaleX) / 2;
  const leftOuterX = leftCenterX - (lensW * leftScaleX) / 2;
  const rightOuterX = rightCenterX + (lensW * rightScaleX) / 2;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(rollRad);

  // 1. Soft drop shadows cast on cheeks & nose bridge for real depth
  ctx.save();
  ctx.translate(Math.sin(yawRad) * -5, Math.max(3, baseEyePx * 0.08));
  ctx.filter = `blur(${Math.max(4, baseEyePx * 0.055)}px)`;
  ctx.fillStyle = 'rgba(24, 14, 12, 0.28)';
  buildLensPath(ctx, frame.id, leftCenterX, 2, lensW * leftScaleX, lensH, true);
  ctx.fill();
  buildLensPath(ctx, frame.id, rightCenterX, 2, lensW * rightScaleX, lensH, false);
  ctx.fill();
  ctx.restore();

  // 2. Curved glossy temple arms tucking behind ears (with realistic yaw occlusion)
  const drawTemple = (side: -1 | 1, outerX: number) => {
    const turnAway = side * Math.sin(yawRad); // positive = arm moves behind head
    const armLen = Math.max(baseEyePx * 0.22, baseEyePx * (0.98 + turnAway * 0.72));
    if (turnAway < -0.46) return; // tucked completely behind cheek
    const endX = outerX + side * armLen * (0.62 + Math.max(0, turnAway) * 0.35);
    const endY = -lensH * 0.06 - baseEyePx * 0.08 + Math.sin(pitchRad) * baseEyePx * 0.16;
    const cpX = outerX + side * armLen * 0.45;
    const cpY = -lensH * 0.24;

    ctx.save();
    ctx.globalAlpha = Math.max(0.28, 1 - Math.max(0, -turnAway) * 1.4);
    ctx.lineCap = 'round';
    // dark core shadow
    ctx.strokeStyle = 'rgba(18, 12, 10, 0.35)';
    ctx.lineWidth = rimPx * 1.15;
    ctx.beginPath();
    ctx.moveTo(outerX, -lensH * 0.24 + 2.5);
    ctx.quadraticCurveTo(cpX, cpY + 2.5, endX, endY + 2.5);
    ctx.stroke();

    // main temple body
    ctx.strokeStyle = frame.id === 'clubmaster' ? accentColor : frameColor;
    ctx.lineWidth = Math.max(2.0, rimPx * 0.85);
    ctx.beginPath();
    ctx.moveTo(outerX, -lensH * 0.24);
    ctx.quadraticCurveTo(cpX, cpY, endX, endY);
    ctx.stroke();

    // top metallic sheen highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = Math.max(0.9, rimPx * 0.24);
    ctx.beginPath();
    ctx.moveTo(outerX, -lensH * 0.26);
    ctx.quadraticCurveTo(cpX, cpY - 1.2, endX, endY - 1);
    ctx.stroke();
    ctx.restore();
  };

  drawTemple(-1, leftOuterX);
  drawTemple(1, rightOuterX);

  // 3. Nose pads (wire / aviator / clubmaster / hex)
  if (['aviator', 'hexagonal', 'clubmaster', 'rectangle', 'round'].includes(frame.id)) {
    const padColor = 'rgba(255, 248, 236, 0.58)';
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(side * (bridgeW * 0.52), lensH * 0.04);
      ctx.rotate(side * -0.22);
      ctx.fillStyle = padColor;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(2.2, baseEyePx * 0.032), Math.max(4.2, baseEyePx * 0.06), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  // 4. Lenses + anti-reflective / polarized coating + animated diagonal sheen
  const drawLensAndFrame = (side: -1 | 1, cxLens: number, scaleX: number) => {
    const isLeft = side < 0;
    const lw = lensW * scaleX;

    // Lens fill
    ctx.save();
    buildLensPath(ctx, frame.id, cxLens, 0, lw, lensH, isLeft);
    ctx.clip();

    const grad = ctx.createLinearGradient(cxLens, -lensH / 2, cxLens, lensH / 2);
    grad.addColorStop(0, tint.topColor);
    grad.addColorStop(1, tint.bottomColor);
    ctx.fillStyle = grad;
    ctx.fillRect(cxLens - lw, -lensH, lw * 2, lensH * 2);

    // Subtle internal rim vignette
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 3;
    buildLensPath(ctx, frame.id, cxLens, 0, lw, lensH, isLeft);
    ctx.stroke();

    // Moving anti-reflective specular gleam across lens
    const sweepX = cxLens + Math.sin(gleamPhase + yawRad * 1.4) * lw * 0.35;
    const sheenGrad = ctx.createLinearGradient(
      sweepX - lw * 0.45,
      -lensH * 0.7,
      sweepX + lw * 0.15,
      lensH * 0.65
    );
    sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
    sheenGrad.addColorStop(0.42, tint.sheenColor);
    sheenGrad.addColorStop(0.55, 'rgba(255,255,255,0.42)');
    sheenGrad.addColorStop(0.7, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(cxLens - lw, -lensH, lw * 2, lensH * 2);
    ctx.restore();

    // Outer frame stroke with glossy specular bevel
    ctx.save();
    buildLensPath(ctx, frame.id, cxLens, 0, lw, lensH, isLeft);
    if (frame.id === 'clubmaster') {
      // Lower metallic rim
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(1.8, rimPx * 0.38);
      ctx.stroke();
      // Heavy top acetate browline
      ctx.save();
      ctx.beginPath();
      ctx.rect(cxLens - lw * 0.65, -lensH * 0.75, lw * 1.3, lensH * 0.62);
      ctx.clip();
      buildLensPath(ctx, frame.id, cxLens, 0, lw, lensH, isLeft);
      ctx.strokeStyle = frameColor;
      ctx.lineWidth = rimPx * 1.7;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.strokeStyle = frameColor;
      ctx.lineWidth = rimPx;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Specular rim highlight along top edge
    ctx.save();
    ctx.beginPath();
    ctx.rect(cxLens - lw * 0.6, -lensH * 0.72, lw * 1.2, lensH * 0.42);
    ctx.clip();
    buildLensPath(ctx, frame.id, cxLens, 0, lw, lensH, isLeft);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(1, rimPx * 0.25);
    ctx.stroke();
    ctx.restore();

    // Corner metallic hinge rivets (Wayfarer, Cat-Eye, Round, Clubmaster)
    if (['wayfarer', 'cateye', 'round', 'clubmaster'].includes(frame.id)) {
      const rx = cxLens + side * (lw * 0.47);
      const ry = -lensH * 0.34;
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(rx - 2.6, ry - 1.3, 5.2, 2.6, 1.3);
      ctx.fill();
    }
    ctx.restore();
  };

  drawLensAndFrame(-1, leftCenterX, leftScaleX);
  drawLensAndFrame(1, rightCenterX, rightScaleX);

  // 5. Center bridge (single / keyhole / aviator double bar)
  const bLeft = leftCenterX + (lensW * leftScaleX) * 0.44;
  const bRight = rightCenterX - (lensW * rightScaleX) * 0.44;
  ctx.strokeStyle = frameColor;
  ctx.lineWidth = Math.max(2.0, rimPx * 0.78);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bLeft, -lensH * 0.14);
  ctx.quadraticCurveTo(0, -lensH * 0.32, bRight, -lensH * 0.14);
  ctx.stroke();

  if (frame.id === 'aviator') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(1.8, rimPx * 0.65);
    ctx.beginPath();
    ctx.moveTo(bLeft, -lensH * 0.42);
    ctx.quadraticCurveTo(0, -lensH * 0.46, bRight, -lensH * 0.42);
    ctx.stroke();
  }

  ctx.restore();
}

function drawStudioFace(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  skinTone: string,
  pose: PoseState
) {
  // Soft Atelier warm backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.45, Math.max(w, h) * 0.75);
  bg.addColorStop(0, '#FFFDF9');
  bg.addColorStop(0.55, '#F3EAE0');
  bg.addColorStop(1, '#DCCBC0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * pose.cx;
  const cy = h * (pose.cy + 0.04);
  const fW = w * 0.255;
  const fH = h * 0.295;

  // Neck + shoulders
  ctx.fillStyle = skinTone;
  ctx.beginPath();
  ctx.roundRect(cx - fW * 0.34, cy + fH * 0.65, fW * 0.68, fH * 0.55, 22);
  ctx.fill();
  ctx.fillStyle = '#271215';
  ctx.beginPath();
  ctx.ellipse(cx, cy + fH * 1.48, fW * 1.38, fH * 0.62, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Ears
  [-1, 1].forEach((side) => {
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.ellipse(cx + side * fW * 0.96, cy - fH * 0.06, fW * 0.16, fH * 0.24, side * -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,14,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Head silhouette with shading
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy - fH * 0.04, fW * 0.96, fH * 1.0, 0, 0, Math.PI * 2);
  ctx.fillStyle = skinTone;
  ctx.fill();
  const faceShade = ctx.createLinearGradient(cx - fW, cy, cx + fW, cy);
  faceShade.addColorStop(0, 'rgba(38,20,16,0.22)');
  faceShade.addColorStop(0.35, 'rgba(255,255,255,0.14)');
  faceShade.addColorStop(0.68, 'rgba(255,255,255,0.06)');
  faceShade.addColorStop(1, 'rgba(38,20,16,0.22)');
  ctx.fillStyle = faceShade;
  ctx.fill();
  ctx.restore();

  // Hair
  ctx.fillStyle = '#241816';
  ctx.beginPath();
  ctx.ellipse(cx, cy - fH * 0.68, fW * 1.03, fH * 0.52, 0, Math.PI * 0.94, Math.PI * 2.06);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - fW * 0.92, cy - fH * 0.34, fW * 0.14, fH * 0.34, 0.14, 0, Math.PI * 2);
  ctx.ellipse(cx + fW * 0.92, cy - fH * 0.34, fW * 0.14, fH * 0.34, -0.14, 0, Math.PI * 2);
  ctx.fill();

  const eyeY = h * pose.cy;
  const halfEye = (w * pose.eyeDist) / 2;

  // Eyebrows
  [-1, 1].forEach((side) => {
    ctx.strokeStyle = '#2A1B16';
    ctx.lineWidth = Math.max(4, w * 0.008);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + side * (halfEye - fW * 0.24), eyeY - fH * 0.20);
    ctx.quadraticCurveTo(cx + side * halfEye, eyeY - fH * 0.28, cx + side * (halfEye + fW * 0.24), eyeY - fH * 0.18);
    ctx.stroke();
  });

  // Realistic Eyes
  [-1, 1].forEach((side) => {
    const ex = cx + side * halfEye;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, fW * 0.18, fH * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3B2316';
    ctx.beginPath();
    ctx.arc(ex, eyeY, fH * 0.056, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F0A08';
    ctx.beginPath();
    ctx.arc(ex, eyeY, fH * 0.028, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ex - 2.5, eyeY - 2.5, Math.max(1.5, fH * 0.015), 0, Math.PI * 2);
    ctx.fill();
  });

  // Subtle Nose bridge & nostrils
  ctx.strokeStyle = 'rgba(42,20,14,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 2, eyeY + fH * 0.04);
  ctx.quadraticCurveTo(cx - fW * 0.07, eyeY + fH * 0.30, cx - fW * 0.12, eyeY + fH * 0.38);
  ctx.stroke();
  ctx.fillStyle = 'rgba(42,20,14,0.26)';
  ctx.beginPath();
  ctx.ellipse(cx - fW * 0.09, eyeY + fH * 0.42, fW * 0.055, fH * 0.024, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + fW * 0.09, eyeY + fH * 0.42, fW * 0.055, fH * 0.024, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lips
  ctx.fillStyle = 'rgba(150, 62, 62, 0.56)';
  ctx.beginPath();
  ctx.moveTo(cx - fW * 0.28, eyeY + fH * 0.62);
  ctx.quadraticCurveTo(cx, eyeY + fH * 0.56, cx + fW * 0.28, eyeY + fH * 0.62);
  ctx.quadraticCurveTo(cx, eyeY + fH * 0.77, cx - fW * 0.28, eyeY + fH * 0.62);
  ctx.fill();
}

function classifyFaceShape(widthToHeight: number, jawToCheek: number, foreheadToCheek: number): FaceShape {
  if (widthToHeight >= 0.88 && jawToCheek >= 0.84) return 'Square';
  if (widthToHeight >= 0.87 && jawToCheek < 0.84) return 'Round';
  if (foreheadToCheek > 0.94 && jawToCheek < 0.76) return 'Heart';
  if (jawToCheek < 0.75 && foreheadToCheek < 0.88) return 'Diamond';
  return 'Oval';
}

export function EyewearArTryOn({
  onNotify,
  onFaceCaptured,
}: {
  onNotify?: (msg: string) => void;
  onFaceCaptured?: (dataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<{
    detectForVideo: (video: HTMLVideoElement, timestampMs: number) => {
      faceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
    };
    close?: () => void;
  } | null>(null);
  const rafRef = useRef<number>(0);
  const smoothedPoseRef = useRef<PoseState>({
    cx: 0.5,
    cy: 0.44,
    eyeDist: 0.24,
    yaw: 0,
    pitch: 0,
    roll: 0,
  });
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const camCaptureInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'studio' | 'camera' | 'photo'>('studio');
  const [skinTone, setSkinTone] = useState('#C69069');
  const [trackingState, setTrackingState] = useState<'idle' | 'loading' | 'tracking' | 'fallback'>('idle');
  const [statusMessage, setStatusMessage] = useState('');

  const [selectedFrameId, setSelectedFrameId] = useState<FrameStyleId>('wayfarer');
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [selectedTintId, setSelectedTintId] = useState<LensTintId>('clear');
  const [frameSize, setFrameSize] = useState<FrameSize>('M');
  const [compareSplit, setCompareSplit] = useState(false);
  const [splitPos, setSplitPos] = useState(0.5);
  const [showOriginal, setShowOriginal] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);
  const [manualScale, setManualScale] = useState(1.0);
  const [nudgeY, setNudgeY] = useState(0);
  const [previewYaw, setPreviewYaw] = useState(0);

  const [faceMetrics, setFaceMetrics] = useState<FaceMetrics>({
    shape: 'Oval',
    pdMm: 62,
    recommendedSize: 'M',
    confidence: 0.92,
  });

  const dragRef = useRef<{ x: number; y: number; origCx: number; origCy: number } | null>(null);

  const selectedFrame = useMemo(
    () => EYEWEAR_FRAMES.find((f) => f.id === selectedFrameId) || EYEWEAR_FRAMES[0],
    [selectedFrameId]
  );
  const activeColor = selectedFrame.colors[selectedColorIdx] || selectedFrame.colors[0];
  const selectedTint = useMemo(
    () => LENS_TINTS.find((t) => t.id === selectedTintId) || LENS_TINTS[0],
    [selectedTintId]
  );

  const fitScore = useMemo(() => {
    const isBest = selectedFrame.bestShapes.includes(faceMetrics.shape);
    const sizeBonus = frameSize === faceMetrics.recommendedSize ? 0.5 : 0;
    const base = isBest ? 9.1 : 7.8;
    return Math.min(9.9, Number((base + sizeBonus).toFixed(1)));
  }, [selectedFrame, faceMetrics, frameSize]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current?.close?.();
      landmarkerRef.current = null;
    };
  }, [stopCamera]);

  const loadFaceLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    setTrackingState('loading');
    setStatusMessage('Loading 3D face tracker...');
    try {
      const cdnModuleUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
      const mod = (await import(/* @vite-ignore */ cdnModuleUrl)) as {
        FilesetResolver: { forVisionTasks: (url: string) => Promise<unknown> };
        FaceLandmarker: {
          createFromOptions: (
            vision: unknown,
            opts: Record<string, unknown>
          ) => Promise<typeof landmarkerRef.current>;
        };
      };
      const vision = await mod.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
      );
      const landmarker = await mod.FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
      });
      landmarkerRef.current = landmarker;
      return landmarker;
    } catch {
      setTrackingState('fallback');
      setStatusMessage('Live AI tracker unavailable offline — use drag/size controls or turn-head slider.');
      return null;
    }
  }, []);

  const handleStartLiveAr = async () => {
    setStatusMessage('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMessage('Camera API unavailable in this browser. Upload a selfie instead.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setMode('camera');
      window.setTimeout(() => {
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play();
        }
      }, 40);
      await loadFaceLandmarker();
    } catch {
      setStatusMessage('Camera permission denied — switch to Selfie Photo or Studio Face.');
      setMode('studio');
    }
  };

  const handleUploadSelfie = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    const reader = new FileReader();
    reader.onerror = () => {
      setStatusMessage('Could not read the selected photo. Please try a JPG or PNG image.');
    };
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        photoImgRef.current = img;
        smoothedPoseRef.current = { cx: 0.5, cy: 0.44, eyeDist: 0.25, yaw: 0, pitch: 0, roll: 0 };
        setMode('photo');
        setTrackingState('idle');
        setStatusMessage('Photo captured! Drag glasses onto your eyes or adjust width & tilt. Face saved for 3D Clothing too.');
        onFaceCaptured?.(dataUrl);
      };
      img.onerror = () => {
        setStatusMessage('Unsupported image format — please upload a JPG, PNG, or WebP selfie.');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCaptureCurrentFrame = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) {
      setStatusMessage('Camera is still warming up — wait a moment and try again.');
      return;
    }
    const snap = document.createElement('canvas');
    snap.width = video.videoWidth;
    snap.height = video.videoHeight;
    const sCtx = snap.getContext('2d');
    if (!sCtx) return;
    // Mirror horizontally so the snapped photo matches the live preview
    sCtx.translate(snap.width, 0);
    sCtx.scale(-1, 1);
    sCtx.drawImage(video, 0, 0, snap.width, snap.height);
    const dataUrl = snap.toDataURL('image/jpeg', 0.92);
    const img = new Image();
    img.onload = () => {
      photoImgRef.current = img;
      stopCamera();
      setMode('photo');
      setTrackingState('idle');
      setStatusMessage('Live AR snapshot captured! Shared with 3D Clothing Mannequin.');
      onFaceCaptured?.(dataUrl);
    };
    img.onerror = () => {
      setStatusMessage('Could not process snapshot — try taking the photo again.');
    };
    img.src = dataUrl;
  };

  // Real-time render loop (handles Live AR, Selfie Photo & Studio Face with silky 60fps sheen)
  useEffect(() => {
    let active = true;
    const renderFrame = (timeMs: number) => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = requestAnimationFrame(renderFrame);
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(320, Math.round(rect.width * dpr));
      const targetH = Math.max(360, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = requestAnimationFrame(renderFrame);
        return;
      }
      ctx.clearRect(0, 0, targetW, targetH);

      const pose = smoothedPoseRef.current;

      if (mode === 'camera' && videoRef.current && videoRef.current.readyState >= 2) {
        const video = videoRef.current;
        // Cover-crop mirrored webcam feed
        const vAspect = video.videoWidth / Math.max(1, video.videoHeight);
        const cAspect = targetW / Math.max(1, targetH);
        let drawW = targetW;
        let drawH = targetH;
        let offX = 0;
        let offY = 0;
        if (vAspect > cAspect) {
          drawW = targetH * vAspect;
          offX = (targetW - drawW) / 2;
        } else {
          drawH = targetW / vAspect;
          offY = (targetH - drawH) / 2;
        }
        ctx.save();
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, offX, offY, drawW, drawH);
        ctx.restore();

        // Detect landmarks in real time with MediaPipe
        const landmarker = landmarkerRef.current;
        if (landmarker) {
          try {
            const res = landmarker.detectForVideo(video, timeMs);
            const lm = res?.faceLandmarks?.[0];
            if (lm && lm.length >= 455) {
              const mapX = (nx: number) => (offX + (1 - nx) * drawW) / targetW;
              const mapY = (ny: number) => (offY + ny * drawH) / targetH;
              const lEye = { x: mapX(lm[33].x), y: mapY(lm[33].y) };
              const rEye = { x: mapX(lm[263].x), y: mapY(lm[263].y) };
              const noseBridge = { x: mapX(lm[168].x), y: mapY(lm[168].y) };
              const lTemple = { x: mapX(lm[234].x), y: mapY(lm[234].y) };
              const rTemple = { x: mapX(lm[454].x), y: mapY(lm[454].y) };
              const forehead = { x: mapX(lm[10].x), y: mapY(lm[10].y) };
              const chin = { x: mapX(lm[152].x), y: mapY(lm[152].y) };
              const lJaw = { x: mapX(lm[172].x), y: mapY(lm[172].y) };
              const rJaw = { x: mapX(lm[397].x), y: mapY(lm[397].y) };

              const rawEyeDist = Math.hypot((rEye.x - lEye.x), (rEye.y - lEye.y) * (targetH / targetW));
              const rawRoll = (Math.atan2((rEye.y - lEye.y) * targetH, (rEye.x - lEye.x) * targetW) * 180) / Math.PI;
              const dL = Math.hypot(noseBridge.x - lTemple.x, noseBridge.y - lTemple.y);
              const dR = Math.hypot(rTemple.x - noseBridge.x, rTemple.y - noseBridge.y);
              const rawYaw = Math.max(-42, Math.min(42, ((dR - dL) / Math.max(0.05, dR + dL)) * 88));
              const rawPitch = Math.max(-25, Math.min(25, ((noseBridge.y - (lEye.y + rEye.y) / 2) * 180)));

              const alpha = 0.42;
              pose.cx = pose.cx + (noseBridge.x - pose.cx) * alpha;
              pose.cy = pose.cy + (noseBridge.y - pose.cy) * alpha;
              pose.eyeDist = pose.eyeDist + (rawEyeDist * 1.12 - pose.eyeDist) * alpha;
              pose.roll = pose.roll + (rawRoll - pose.roll) * alpha;
              pose.yaw = pose.yaw + (rawYaw - pose.yaw) * alpha;
              pose.pitch = pose.pitch + (rawPitch - pose.pitch) * alpha;

              // Update face shape metrics periodically
              if (Math.round(timeMs) % 24 === 0) {
                const faceW = Math.hypot(rTemple.x - lTemple.x, rTemple.y - lTemple.y);
                const faceH = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
                const jawW = Math.hypot(rJaw.x - lJaw.x, rJaw.y - lJaw.y);
                const ratio = faceW / Math.max(0.05, faceH);
                const jawRatio = jawW / Math.max(0.05, faceW);
                const estPd = Math.round(Math.max(54, Math.min(70, rawEyeDist * 240)));
                setFaceMetrics({
                  shape: classifyFaceShape(ratio, jawRatio, 0.9),
                  pdMm: estPd,
                  recommendedSize: estPd <= 59 ? 'S' : estPd >= 65 ? 'L' : 'M',
                  confidence: 0.94,
                });
              }
              if (trackingState !== 'tracking') {
                setTrackingState('tracking');
                setStatusMessage('Live 3D face lock active — turn head left/right to check temple fit');
              }
            }
          } catch {
            // keep last smooth pose on transient frame drop
          }
        }
      } else if (mode === 'photo' && photoImgRef.current) {
        const img = photoImgRef.current;
        const iAspect = img.width / Math.max(1, img.height);
        const cAspect = targetW / Math.max(1, targetH);
        let drawW = targetW;
        let drawH = targetH;
        let offX = 0;
        let offY = 0;
        if (iAspect > cAspect) {
          drawW = targetH * iAspect;
          offX = (targetW - drawW) / 2;
        } else {
          drawH = targetW / iAspect;
          offY = (targetH - drawH) / 2;
        }
        ctx.drawImage(img, offX, offY, drawW, drawH);
      } else {
        drawStudioFace(ctx, targetW, targetH, skinTone, {
          ...pose,
          yaw: previewYaw,
        });
      }

      if (!showOriginal) {
        const drawPose: PoseState = mode === 'studio' ? { ...pose, yaw: previewYaw } : pose;
        if (compareSplit) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(targetW * splitPos, 0, targetW * (1 - splitPos), targetH);
          ctx.clip();
          drawRealisticGlasses(
            ctx,
            targetW,
            targetH,
            drawPose,
            selectedFrame,
            activeColor.hex,
            activeColor.accent,
            selectedTint,
            frameSize,
            nudgeY,
            manualScale,
            timeMs * 0.0014
          );
          ctx.restore();
          ctx.strokeStyle = '#DFB892';
          ctx.lineWidth = 2.5 * dpr;
          ctx.beginPath();
          ctx.moveTo(targetW * splitPos, 0);
          ctx.lineTo(targetW * splitPos, targetH);
          ctx.stroke();
        } else {
          drawRealisticGlasses(
            ctx,
            targetW,
            targetH,
            drawPose,
            selectedFrame,
            activeColor.hex,
            activeColor.accent,
            selectedTint,
            frameSize,
            nudgeY,
            manualScale,
            timeMs * 0.0014
          );
        }
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    };
    rafRef.current = requestAnimationFrame(renderFrame);
    return () => {
      active = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    mode,
    skinTone,
    previewYaw,
    selectedFrame,
    activeColor,
    selectedTint,
    frameSize,
    nudgeY,
    manualScale,
    compareSplit,
    splitPos,
    showOriginal,
    trackingState,
  ]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode === 'camera' && trackingState === 'tracking') return;
    (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      origCx: smoothedPoseRef.current.cx,
      origCy: smoothedPoseRef.current.cy,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    smoothedPoseRef.current.cx = Math.max(0.2, Math.min(0.8, drag.origCx + (e.clientX - drag.x) / rect.width));
    smoothedPoseRef.current.cy = Math.max(0.18, Math.min(0.82, drag.origCy + (e.clientY - drag.y) / rect.height));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `dzone-specs-${selectedFrame.id}.png`;
    a.click();
    onNotify?.(`Saved snapshot of ${selectedFrame.name}!`);
  };

  const handleSelectFrame = (f: EyewearFrameDef) => {
    setSelectedFrameId(f.id);
    setSelectedColorIdx(0);
    setSelectedTintId(f.defaultTint);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-[#FCF3E8]">
      {/* Column 1: Frame & Tint Selector */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E4C5A3] bg-white flex flex-col lg:h-full min-h-0">
        <div className="p-4 border-b border-[#EFE3D2] flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A6153A] font-bold">
              Lenskart-Style 3D Try-On
            </p>
            <h3 className="font-editorial text-lg font-bold text-[#271215]">
              Choose Frame ({EYEWEAR_FRAMES.length} Styles)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[10px] font-bold">
            <ScanFace className="w-3 h-3" />
            AR Ready
          </span>
        </div>

        <div className="p-3.5 overflow-y-auto flex-1 space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {EYEWEAR_FRAMES.map((f) => {
              const active = f.id === selectedFrameId;
              const matchShape = f.bestShapes.includes(faceMetrics.shape);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleSelectFrame(f)}
                  className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#FFF7EE] border-[#A6153A] ring-2 ring-[#A6153A]/20 shadow-sm'
                      : 'bg-[#FFFBF6] border-[#E4C5A3] hover:border-[#C08964]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className="w-4 h-4 rounded-full border border-black/15"
                      style={{ backgroundColor: f.defaultColor }}
                    />
                    {matchShape && (
                      <span className="text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        Best Fit
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-[#271215] truncate">{f.name}</p>
                  <p className="text-[10px] text-[#6E5552] truncate">{f.subtitle}</p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#A6153A]">
                      ₹{f.price.toLocaleString('en-IN')}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-[#A6153A]" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Frame Color Swatches */}
          <div className="border-t border-[#EFE3D2] pt-3.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#6E5552] font-bold mb-2">
              Frame Finish · {activeColor.label}
            </p>
            <div className="flex flex-wrap gap-2">
              {selectedFrame.colors.map((c, idx) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setSelectedColorIdx(idx)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                    idx === selectedColorIdx
                      ? 'bg-[#271215] text-[#FCF3E8] border-[#DFB892]'
                      : 'bg-[#FFFBF6] text-[#271215] border-[#E4C5A3]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/60"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lens Coatings / Tints */}
          <div className="border-t border-[#EFE3D2] pt-3.5">
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#6E5552] font-bold mb-2">
              Lens Coating &amp; Tint
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {LENS_TINTS.map((t) => {
                const active = t.id === selectedTintId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTintId(t.id)}
                    className={`flex items-center gap-1.5 px-2 py-2 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                      active
                        ? 'bg-[#A6153A] text-white border-[#A6153A]'
                        : 'bg-[#FFFBF6] text-[#271215] border-[#E4C5A3] hover:border-[#A6153A]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Column 2: Live 3D Mirror Stage */}
      <div className="lg:col-span-5 flex flex-col p-3.5 sm:p-4 gap-3 min-h-[460px] lg:h-full">
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'camera' ? (
            <>
              <button
                type="button"
                onClick={handleCaptureCurrentFrame}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#D4AF6A] to-[#B68D40] text-[#271215] text-xs font-bold shadow cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Snap Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode('studio');
                  setTrackingState('idle');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#A6153A] text-white text-xs font-bold cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                Stop AR Camera
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void handleStartLiveAr()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#A6153A] to-[#620F15] text-[#FCF3E8] border border-[#DFB892]/60 text-xs font-bold shadow cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Live 3D AR Camera
            </button>
          )}
          <input
            ref={camCaptureInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleUploadSelfie}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => camCaptureInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#271215] text-[#FCF3E8] border border-[#DFB892]/70 text-xs font-semibold hover:bg-[#3A1C20] cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            Camera Selfie
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadSelfie}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DFB892] text-[#271215] text-xs font-semibold hover:border-[#A6153A] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Selfie Photo
          </button>
          <button
            type="button"
            onClick={() => setCompareSplit((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              compareSplit ? 'bg-[#271215] text-[#FCF3E8] border-[#DFB892]' : 'bg-white text-[#271215] border-[#DFB892]'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            Split
          </button>
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              showOriginal ? 'bg-[#271215] text-[#FCF3E8] border-[#DFB892]' : 'bg-white text-[#271215] border-[#DFB892]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {showOriginal ? 'Original' : 'Compare'}
          </button>
        </div>

        {/* Mirror Canvas */}
        <div className="relative flex-1 min-h-[340px] rounded-2xl overflow-hidden border-2 border-[#DFB892] bg-[#EAE0D5] shadow-xl">
          <video ref={videoRef} playsInline muted className="hidden" />
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
          />

          {/* Top Status Pill */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#271215]/80 text-[#FCF3E8] text-[10px] font-bold backdrop-blur-sm border border-[#DFB892]/40">
              {mode === 'camera' ? (
                <>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      trackingState === 'tracking' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  {trackingState === 'tracking'
                    ? '3D FACE LOCK · LIVE'
                    : trackingState === 'loading'
                      ? 'CALIBRATING...'
                      : 'AR FALLBACK · DRAG'}
                </>
              ) : (
                <>
                  <Glasses className="w-3 h-3 text-[#DFB892]" />
                  {mode === 'photo' ? 'SELFIE PREVIEW · DRAG TO FIT' : 'STUDIO 3D PREVIEW'}
                </>
              )}
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 text-[#271215] text-[10px] font-extrabold border border-[#DFB892]">
              <Star className="w-3 h-3 fill-[#C7922B] text-[#C7922B]" />
              {fitScore}/10 Fit
            </span>
          </div>

          {compareSplit && (
            <div className="absolute bottom-3 inset-x-6 flex items-center gap-2 bg-[#271215]/75 backdrop-blur-sm px-3 py-1.5 rounded-full">
              <span className="text-[9.5px] font-bold text-[#FCF3E8]">Before</span>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.01}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                className="flex-1 accent-[#DFB892]"
              />
              <span className="text-[9.5px] font-bold text-[#FCF3E8]">With Specs</span>
            </div>
          )}

          {mode === 'studio' && !compareSplit && (
            <div className="absolute bottom-3 inset-x-4 flex items-center justify-between gap-3 bg-[#271215]/78 backdrop-blur-sm px-3 py-1.5 rounded-full text-[#FCF3E8]">
              <span className="text-[9.5px] font-bold whitespace-nowrap">Turn Head 3D</span>
              <input
                type="range"
                min={-34}
                max={34}
                step={1}
                value={previewYaw}
                onChange={(e) => setPreviewYaw(Number(e.target.value))}
                className="flex-1 accent-[#DFB892]"
              />
              <span className="font-mono text-[10px] text-[#FCE7CA] w-8 text-right">{previewYaw}°</span>
            </div>
          )}
        </div>

        {statusMessage && (
          <p className="text-[11px] font-medium text-[#6E5552] bg-white border border-[#E4C5A3] rounded-xl px-3 py-2 flex items-center gap-2">
            {trackingState === 'loading' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#A6153A] shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#A6153A] shrink-0" />
            )}
            {statusMessage}
          </p>
        )}

        {mode === 'studio' && (
          <div className="flex items-center justify-between gap-2 bg-white border border-[#E4C5A3] rounded-xl px-3 py-2">
            <span className="text-[11px] font-semibold text-[#6E5552]">Skin tone</span>
            <div className="flex items-center gap-2">
              {['#E8C3A5', '#C69069', '#8E5A3C', '#5E3824'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSkinTone(c)}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    skinTone === c ? 'border-[#A6153A] scale-110' : 'border-white shadow'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Column 3: Lenskart-style Face Analysis & Fit Controls */}
      <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#E4C5A3] bg-white p-4 overflow-y-auto space-y-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#271215] to-[#620F15] text-[#FCF3E8] p-4 border border-[#DFB892]/40">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#DFB892]">
            Face Fit Analysis
          </p>
          <div className="mt-2 flex items-end justify-between">
            <div>
              <p className="font-editorial text-3xl font-bold leading-none">{fitScore}/10</p>
              <p className="text-[11px] text-[#FCE7CA] mt-1">
                {selectedFrame.bestShapes.includes(faceMetrics.shape)
                  ? `Ideal for ${faceMetrics.shape} Face`
                  : `Styled Bold on ${faceMetrics.shape} Face`}
              </p>
            </div>
            <ScanFace className="w-8 h-8 text-[#DFB892]/80" />
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white/10 py-1.5">
              <p className="text-[9px] text-[#DFB892] uppercase">Shape</p>
              <p className="text-[11px] font-bold">{faceMetrics.shape}</p>
            </div>
            <div className="rounded-lg bg-white/10 py-1.5">
              <p className="text-[9px] text-[#DFB892] uppercase">Est. PD</p>
              <p className="text-[11px] font-bold">{faceMetrics.pdMm} mm</p>
            </div>
            <div className="rounded-lg bg-white/10 py-1.5">
              <p className="text-[9px] text-[#DFB892] uppercase">Best Size</p>
              <p className="text-[11px] font-bold">{faceMetrics.recommendedSize}</p>
            </div>
          </div>
        </div>

        {/* Frame Width Selector */}
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#6E5552] font-bold mb-2">
            Frame Size
          </p>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'S', label: 'Narrow', mm: '130mm' },
              { id: 'M', label: 'Medium', mm: '138mm' },
              { id: 'L', label: 'Wide', mm: '146mm' },
            ] as const).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => setFrameSize(sz.id)}
                className={`py-2 px-1 rounded-xl border text-center cursor-pointer ${
                  frameSize === sz.id
                    ? 'bg-[#271215] text-[#FCF3E8] border-[#DFB892]'
                    : 'bg-[#FFFBF6] text-[#271215] border-[#E4C5A3]'
                }`}
              >
                <p className="text-xs font-extrabold">{sz.id}</p>
                <p className="text-[9.5px] opacity-80">{sz.mm}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Fine-Tune Controls */}
        <div className="border border-[#E4C5A3] rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAdjust((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2.5 bg-[#FFFBF6] text-xs font-bold text-[#271215] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#A6153A]" />
              Fine-Tune Fit
            </span>
            <span className="text-[10px] text-[#6E5552]">{showAdjust ? 'Hide' : 'Adjust'}</span>
          </button>
          {showAdjust && (
            <div className="p-3 space-y-3 bg-white border-t border-[#EFE3D2]">
              <div>
                <div className="flex justify-between text-[10.5px] font-semibold mb-1">
                  <span>Frame Width Scale</span>
                  <span>{Math.round(manualScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.01}
                  value={manualScale}
                  onChange={(e) => setManualScale(Number(e.target.value))}
                  className="w-full accent-[#A6153A]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10.5px] font-semibold mb-1">
                  <span>Nose Bridge Height</span>
                  <span>{nudgeY > 0 ? `+${nudgeY.toFixed(1)}` : nudgeY.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={-2.0}
                  max={2.0}
                  step={0.1}
                  value={nudgeY}
                  onChange={(e) => setNudgeY(Number(e.target.value))}
                  className="w-full accent-[#A6153A]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setManualScale(1);
                  setNudgeY(0);
                  setPreviewYaw(0);
                  smoothedPoseRef.current = { cx: 0.5, cy: 0.44, eyeDist: 0.24, yaw: 0, pitch: 0, roll: 0 };
                }}
                className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-[#E4C5A3] text-[11px] font-semibold text-[#271215] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset Position
              </button>
            </div>
          )}
        </div>

        {/* Selected Frame Summary & Snapshot */}
        <div className="rounded-xl bg-[#FFFBF6] border border-[#E4C5A3] p-3 space-y-2">
          <div className="flex justify-between items-start gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#271215]">{selectedFrame.name}</p>
              <p className="text-[10.5px] text-[#6E5552]">{selectedFrame.material} · {selectedTint.label}</p>
            </div>
            <p className="text-sm font-extrabold text-[#A6153A]">
              ₹{selectedFrame.price.toLocaleString('en-IN')}
            </p>
          </div>
          <p className="text-[10.5px] text-[#575049]">
            Best for: <span className="font-semibold">{selectedFrame.bestShapes.join(', ')}</span> faces
          </p>
          <button
            type="button"
            onClick={handleSnapshot}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#271215] text-[#FCF3E8] text-xs font-bold hover:bg-[#3A1B1F] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Save AR Try-On Photo
          </button>
        </div>

        <p className="text-[10px] text-[#6E5552] leading-relaxed">
          All camera frames and face measurements stay 100% private on your device — nothing is uploaded.
        </p>
      </div>
    </div>
  );
}
