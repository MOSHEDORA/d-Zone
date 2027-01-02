import {
  Camera,
  CameraOff,
  Download,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Product } from '../types';

export type MannequinBodyPreset = 'male' | 'female' | 'neutral';

export interface Clothing3DMannequinProps {
  preset: MannequinBodyPreset;
  skinTone: string;
  onSkinToneChange: (hex: string) => void;
  onPresetChange: (preset: MannequinBodyPreset) => void;
  selectedTop: Product | null;
  selectedBottom: Product | null;
  topHex: string;
  bottomHex: string;
  topIsSwatch: boolean;
  bottomIsSwatch: boolean;
  tuckedIn: boolean;
  showOriginal: boolean;
  topScale: number;
  bottomScale: number;
  initialFaceUrl?: string | null;
  onFaceCaptured?: (dataUrl: string) => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [198, 144, 105];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (c: number) => clamp(Math.round(c * factor), 0, 255);
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

function sampleAverageSkinTone(img: HTMLImageElement): string | null {
  try {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 48, 48);
    // Sample central oval cheek/forehead region
    const data = ctx.getImageData(16, 16, 16, 16).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum > 38 && lum < 240) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n += 1;
      }
    }
    if (n < 12) return null;
    const toHex = (v: number) => clamp(Math.round(v / n), 0, 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  } catch {
    return null;
  }
}

function removeWhiteBgCanvas(img: HTMLImageElement, tolerance = 28): HTMLCanvasElement {
  const w = Math.min(360, img.naturalWidth || 360);
  const h = Math.min(420, Math.round((img.naturalHeight || 360) * (w / (img.naturalWidth || 360))));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0, w, h);
  try {
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    const thresh = 255 - tolerance;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] >= thresh && d[i + 1] >= thresh && d[i + 2] >= thresh) {
        d[i + 3] = 0;
      } else if (d[i] >= thresh - 16 && d[i + 1] >= thresh - 16 && d[i + 2] >= thresh - 16) {
        const minC = Math.min(d[i], d[i + 1], d[i + 2]);
        d[i + 3] = Math.round(((thresh - minC) / 16) * 255);
      }
    }
    ctx.putImageData(id, 0, 0);
  } catch {
    // Cross-origin image without CORS — return original draw without pixel manipulation
  }
  return c;
}

export function Clothing3DMannequin({
  preset,
  skinTone,
  onSkinToneChange,
  onPresetChange,
  selectedTop,
  selectedBottom,
  topHex,
  bottomHex,
  topIsSwatch,
  bottomIsSwatch,
  tuckedIn,
  showOriginal,
  topScale,
  bottomScale,
  initialFaceUrl,
  onFaceCaptured,
}: Clothing3DMannequinProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const camInputRef = useRef<HTMLInputElement | null>(null);
  const faceImgRef = useRef<HTMLImageElement | null>(null);
  const topImgRef = useRef<HTMLCanvasElement | null>(null);
  const bottomImgRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ x: number; yaw: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFaceUrlRef = useRef<string | null>(null);

  const [yaw, setYaw] = useState<number>(14); // -180..180 deg
  const [zoom, setZoom] = useState<number>(1.0);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [hasFace, setHasFace] = useState<boolean>(Boolean(initialFaceUrl));
  const [faceVersion, setFaceVersion] = useState<number>(0);
  const [faceZoom, setFaceZoom] = useState<number>(1.08);
  const [faceOffsetY, setFaceOffsetY] = useState<number>(0);
  const [showFaceTune, setShowFaceTune] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>(
    'Drag mannequin left/right to rotate 360°. Use Face Camera to put your face on it.'
  );

  // Stop live camera on unmount
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  // Load initial face URL if passed (e.g., shared from Specs AR tab)
  useEffect(() => {
    if (!initialFaceUrl || initialFaceUrl === lastFaceUrlRef.current) return;
    lastFaceUrlRef.current = initialFaceUrl;
    const img = new Image();
    img.onload = () => {
      faceImgRef.current = img;
      setHasFace(true);
      setFaceVersion((v) => v + 1);
      setYaw(0);
      const tone = sampleAverageSkinTone(img);
      if (tone) onSkinToneChange(tone);
    };
    img.onerror = () => {
      setStatusMsg('Could not load face image — please upload a JPG or PNG selfie.');
    };
    img.src = initialFaceUrl;
  }, [initialFaceUrl, onSkinToneChange]);

  // Load real store top image if not swatch
  useEffect(() => {
    if (!selectedTop || topIsSwatch || !selectedTop.imageUrl) {
      topImgRef.current = null;
      return;
    }
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (alive) topImgRef.current = removeWhiteBgCanvas(img, 26);
    };
    img.onerror = () => {
      if (alive) topImgRef.current = null;
    };
    img.src = selectedTop.imageUrl;
    return () => {
      alive = false;
    };
  }, [selectedTop, topIsSwatch]);

  // Load real store bottom image if not swatch
  useEffect(() => {
    if (!selectedBottom || bottomIsSwatch || !selectedBottom.imageUrl) {
      bottomImgRef.current = null;
      return;
    }
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (alive) bottomImgRef.current = removeWhiteBgCanvas(img, 26);
    };
    img.onerror = () => {
      if (alive) bottomImgRef.current = null;
    };
    img.src = selectedBottom.imageUrl;
    return () => {
      alive = false;
    };
  }, [selectedBottom, bottomIsSwatch]);

  // Auto-spin turntable
  useEffect(() => {
    if (!autoSpin || cameraOpen) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(60, now - last);
      last = now;
      setYaw((prev) => {
        let next = prev + dt * 0.045;
        if (next > 180) next -= 360;
        return next;
      });
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [autoSpin, cameraOpen]);

  const applyFaceDataUrl = (dataUrl: string, msg: string) => {
    const img = new Image();
    img.onload = () => {
      lastFaceUrlRef.current = dataUrl;
      faceImgRef.current = img;
      setHasFace(true);
      setFaceVersion((v) => v + 1);
      setYaw(0);
      setAutoSpin(false);
      const tone = sampleAverageSkinTone(img);
      if (tone) onSkinToneChange(tone);
      setStatusMsg(msg);
      onFaceCaptured?.(dataUrl);
    };
    img.onerror = () => {
      setStatusMsg('Unsupported image format — please upload a JPG, PNG, or WebP selfie.');
    };
    img.src = dataUrl;
  };

  const handleStartFaceCamera = async () => {
    setCameraError('');
    setAutoSpin(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      // Fallback to native camera capture input on mobile browsers
      camInputRef.current?.click();
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setStatusMsg('Center your face in the golden oval and tap Capture Face.');
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 50);
    } catch {
      setCameraError('Camera permission denied — tap Upload Selfie instead.');
    }
  };

  const handleCaptureFaceFromVideo = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0) return;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    // Crop square centered around the oval guide (mirrored like a selfie mirror)
    const size = Math.min(vw, vh) * 0.68;
    const sx = (vw - size) / 2;
    const sy = Math.max(0, (vh - size) * 0.42);
    const out = document.createElement('canvas');
    out.width = 420;
    out.height = 480;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.translate(out.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, size, size * (480 / 420), 0, 0, out.width, out.height);
    const dataUrl = out.toDataURL('image/jpeg', 0.92);
    stopCamera();
    applyFaceDataUrl(dataUrl, 'Your face is now on the 3D mannequin! Drag to spin 360°.');
  };

  const handleFileFace = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    const reader = new FileReader();
    reader.onerror = () => {
      setStatusMsg('Could not read the selected photo. Please try a JPG or PNG selfie.');
    };
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      applyFaceDataUrl(reader.result, 'Face applied! Drag mannequin to inspect 360° outfit fit.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Render 3D Mannequin scene at 60fps when props change
  useEffect(() => {
    let alive = true;
    const draw = () => {
      if (!alive) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(280, Math.round(rect.width * dpr));
      const H = Math.max(360, Math.round(rect.height * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      const cw = rect.width || W / dpr;
      const ch = rect.height || H / dpr;

      // Studio radial lighting backdrop
      const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.34, 16, cw * 0.5, ch * 0.45, Math.max(cw, ch) * 0.72);
      bg.addColorStop(0, '#FFFDF9');
      bg.addColorStop(0.55, '#EFE7DB');
      bg.addColorStop(1, '#D9CCBA');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);

      // Subtle vertical atelier studio lines
      ctx.strokeStyle = 'rgba(130, 108, 86, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = cw * 0.2; gx < cw; gx += cw * 0.2) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ch);
        ctx.stroke();
      }

      const cx = cw * 0.5;
      const baseH = Math.min(ch * 0.86, 440) * zoom;
      const s = baseH / 420; // normalized scale unit
      const footY = ch * 0.5 + baseH * 0.47;

      // 3D turntable pedestal
      ctx.save();
      const pedGrad = ctx.createLinearGradient(cx - 88 * s, footY, cx + 88 * s, footY);
      pedGrad.addColorStop(0, '#B9AA96');
      pedGrad.addColorStop(0.45, '#EFE8DC');
      pedGrad.addColorStop(1, '#9A8B78');
      ctx.fillStyle = pedGrad;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 6 * s, 96 * s, 18 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(39, 18, 21, 0.18)';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();

      // Floor contact shadow under feet
      const shGrad = ctx.createRadialGradient(cx, footY + 3 * s, 4 * s, cx, footY + 3 * s, 68 * s);
      shGrad.addColorStop(0, 'rgba(39, 18, 21, 0.30)');
      shGrad.addColorStop(1, 'rgba(39, 18, 21, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 3 * s, 68 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3D rotation trigonometry
      const rad = (yaw * Math.PI) / 180;
      const cosY = Math.cos(rad);
      const sinY = Math.sin(rad);
      const absCos = Math.abs(cosY);
      const isBack = cosY < 0;
      // Width foreshortening keeps torso volumetric even at 90° profile
      const profileW = 0.44 + 0.56 * absCos;
      const depthShift = sinY; // -1 (left) .. +1 (right)

      // Body preset proportions
      const shoulderHalf = (preset === 'male' ? 49 : preset === 'female' ? 41 : 45) * s * profileW;
      const chestHalf = (preset === 'male' ? 42 : preset === 'female' ? 37 : 39) * s * profileW;
      const waistHalf = (preset === 'male' ? 35 : preset === 'female' ? 28 : 32) * s * profileW;
      const hipHalf = (preset === 'male' ? 37 : preset === 'female' ? 41 : 38) * s * profileW;
      const headRx = (preset === 'female' ? 25 : 27) * s * (0.78 + 0.22 * absCos);
      const headRy = (preset === 'female' ? 32 : 34) * s;

      // Vertical landmarks
      const headCy = footY - 368 * s;
      const neckTopY = headCy + headRy - 5 * s;
      const shoulderY = footY - 306 * s;
      const chestY = footY - 266 * s;
      const waistY = footY - 210 * s;
      const hipY = footY - 176 * s;
      const kneeY = footY - 94 * s;
      const ankleY = footY - 14 * s;

      // Directional 3D cylindrical gradient helper
      const makeCylinderGrad = (xCenter: number, halfW: number, hex: string) => {
        const g = ctx.createLinearGradient(xCenter - halfW, 0, xCenter + halfW, 0);
        const lightBias = 0.34 - sinY * 0.14;
        g.addColorStop(0, shadeHex(hex, 0.62));
        g.addColorStop(clamp(lightBias, 0.15, 0.62), shadeHex(hex, 1.15));
        g.addColorStop(clamp(lightBias + 0.28, 0.45, 0.85), shadeHex(hex, 0.96));
        g.addColorStop(1, shadeHex(hex, 0.56));
        return g;
      };

      // Left / Right leg & arm lateral separation in 3D projection
      const legSpread = (preset === 'female' ? 16 : 19) * s * cosY;
      const legDepth = 8 * s * sinY;
      const armSpread = shoulderHalf + 11 * s * profileW;
      const armDepth = 10 * s * sinY;

      const drawLeg = (isLeft: boolean, withPant: boolean) => {
        const sign = isLeft ? -1 : 1;
        const xTop = cx + sign * legSpread * 0.85 + sign * legDepth * 0.25;
        const xKnee = cx + sign * legSpread * 0.92 + sign * legDepth * 0.5;
        const xAnkle = cx + sign * legSpread + sign * legDepth * 0.65;
        const thighW = (preset === 'female' ? 18.5 : 19.5) * s * (0.72 + 0.28 * absCos) * (withPant ? clamp(bottomScale, 0.85, 1.25) : 1);
        const calfW = (withPant ? 15.5 * clamp(bottomScale, 0.85, 1.25) : 12.5) * s * (0.75 + 0.25 * absCos);
        const color = withPant ? bottomHex : skinTone;

        ctx.save();
        ctx.fillStyle = makeCylinderGrad(xTop, thighW, color);
        ctx.beginPath();
        ctx.moveTo(xTop - thighW, hipY - 6 * s);
        ctx.quadraticCurveTo(xKnee - thighW * 0.86, kneeY, xAnkle - calfW, ankleY);
        ctx.lineTo(xAnkle + calfW, ankleY);
        ctx.quadraticCurveTo(xKnee + thighW * 0.86, kneeY, xTop + thighW, hipY - 6 * s);
        ctx.closePath();
        ctx.fill();

        if (withPant) {
          // Outer seam / crease highlight
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1.2 * s;
          ctx.beginPath();
          ctx.moveTo(xTop + sign * thighW * 0.15, hipY + 8 * s);
          ctx.lineTo(xAnkle + sign * calfW * 0.1, ankleY - 6 * s);
          ctx.stroke();

          // Ankle cuff hem
          ctx.fillStyle = shadeHex(bottomHex, 0.68);
          ctx.fillRect(xAnkle - calfW, ankleY - 8 * s, calfW * 2, 8 * s);
        }

        // Shoe / foot
        const shoeShift = sinY * 10 * s * (isBack ? -1 : 1);
        ctx.fillStyle = showOriginal ? shadeHex(skinTone, 0.72) : '#26201E';
        ctx.beginPath();
        ctx.ellipse(xAnkle + shoeShift * 0.65, footY - 4 * s, (13 + Math.abs(sinY) * 6) * s, 7.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      const drawArm = (isLeft: boolean, withSleeve: boolean) => {
        const sign = isLeft ? -1 : 1;
        const ax = cx + sign * armSpread;
        const elbowX = cx + sign * (armSpread + 5 * s * profileW) + sign * armDepth * 0.35;
        const handX = cx + sign * (armSpread + 1.5 * s * profileW) + sign * armDepth * 0.55;
        const elbowY = footY - 232 * s;
        const wristY = footY - 168 * s;
        const r = (preset === 'male' ? 12.5 : 10.5) * s * (0.75 + 0.25 * absCos);

        ctx.save();
        // Bare lower arm / skin
        ctx.fillStyle = makeCylinderGrad(ax, r, skinTone);
        ctx.beginPath();
        ctx.moveTo(ax - r, shoulderY + 4 * s);
        ctx.quadraticCurveTo(elbowX - r * 0.85, elbowY, handX - r * 0.65, wristY);
        ctx.lineTo(handX + r * 0.65, wristY);
        ctx.quadraticCurveTo(elbowX + r * 0.85, elbowY, ax + r, shoulderY + 4 * s);
        ctx.closePath();
        ctx.fill();

        // Sculpted hand
        ctx.fillStyle = shadeHex(skinTone, 0.92);
        ctx.beginPath();
        ctx.ellipse(handX, wristY + 10 * s, r * 0.68, 12 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shirt sleeve overlay
        if (withSleeve && selectedTop && (topIsSwatch || !topImgRef.current)) {
          const slScale = clamp(topScale, 0.85, 1.25);
          const sleeveEndY = selectedTop.subCategory.toLowerCase().includes('polo') ||
            selectedTop.subCategory.toLowerCase().includes('t-shirt') ||
            selectedTop.title.toLowerCase().includes('polo')
            ? shoulderY + 52 * s
            : shoulderY + 86 * s;
          const sr = r * 1.22 * slScale;
          ctx.fillStyle = makeCylinderGrad(ax, sr, topHex);
          ctx.beginPath();
          ctx.moveTo(ax - sr, shoulderY - 3 * s);
          ctx.lineTo(elbowX - sr * 0.92, sleeveEndY);
          ctx.lineTo(elbowX + sr * 0.92, sleeveEndY);
          ctx.lineTo(ax + sr, shoulderY - 3 * s);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.16)';
          ctx.lineWidth = 1.2 * s;
          ctx.stroke();
        }
        ctx.restore();
      };

      const wearTop = !showOriginal && Boolean(selectedTop);
      const wearBottom = !showOriginal && Boolean(selectedBottom);

      // Depth order for arms based on rotation yaw (draw far arm first, near arm last)
      const leftArmBehind = sinY > 0;
      drawArm(leftArmBehind, wearTop);

      // Legs (depth-ordered)
      const leftLegBehind = sinY > 0;
      drawLeg(leftLegBehind, wearBottom);
      drawLeg(!leftLegBehind, wearBottom);

      // Mannequin base torso (skin / sculpted studio form)
      ctx.save();
      ctx.fillStyle = makeCylinderGrad(cx, shoulderHalf, skinTone);
      ctx.beginPath();
      ctx.moveTo(cx - shoulderHalf, shoulderY);
      ctx.quadraticCurveTo(cx - chestHalf, chestY, cx - waistHalf, waistY);
      ctx.quadraticCurveTo(cx - hipHalf, hipY, cx - hipHalf * 0.96, hipY + 18 * s);
      ctx.lineTo(cx + hipHalf * 0.96, hipY + 18 * s);
      ctx.quadraticCurveTo(cx + hipHalf, hipY, cx + waistHalf, waistY);
      ctx.quadraticCurveTo(cx + chestHalf, chestY, cx + shoulderHalf, shoulderY);
      ctx.quadraticCurveTo(cx, shoulderY - 11 * s, cx - shoulderHalf, shoulderY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const drawBottomGarment = () => {
        if (!wearBottom || !selectedBottom) return;
        const bW = hipHalf * 1.07 * clamp(bottomScale, 0.85, 1.28);
        const wW = waistHalf * 1.08 * clamp(bottomScale, 0.85, 1.28);
        ctx.save();
        if (!bottomIsSwatch && bottomImgRef.current) {
          const bw = Math.max(70 * s, bW * 2.4);
          const bh = (ankleY - waistY + 14 * s) * clamp(bottomScale, 0.85, 1.18);
          ctx.drawImage(bottomImgRef.current, cx - bw / 2, waistY - 4 * s, bw, bh);
          // Subtle cylindrical 3D shadow sheen over real image
          const ov = ctx.createLinearGradient(cx - bw * 0.45, 0, cx + bw * 0.45, 0);
          ov.addColorStop(0, 'rgba(20,12,10,0.28)');
          ov.addColorStop(0.5, 'rgba(255,255,255,0.08)');
          ov.addColorStop(1, 'rgba(20,12,10,0.32)');
          ctx.fillStyle = ov;
          ctx.fillRect(cx - bw * 0.36, waistY - 2 * s, bw * 0.72, bh * 0.96);
        } else {
          // Sculpted 3D waistband & pelvis
          ctx.fillStyle = makeCylinderGrad(cx, bW, bottomHex);
          ctx.beginPath();
          ctx.moveTo(cx - wW, waistY - 2 * s);
          ctx.lineTo(cx + wW, waistY - 2 * s);
          ctx.quadraticCurveTo(cx + bW, hipY, cx + bW * 0.95, hipY + 16 * s);
          ctx.lineTo(cx - bW * 0.95, hipY + 16 * s);
          ctx.quadraticCurveTo(cx - bW, hipY, cx - wW, waistY - 2 * s);
          ctx.closePath();
          ctx.fill();

          // Belt band
          ctx.fillStyle = shadeHex(bottomHex, 0.65);
          ctx.fillRect(cx - wW, waistY - 4 * s, wW * 2, 10 * s);

          // Front fly & pockets vs Back yoke & rear pockets
          const centerShift = depthShift * wW * 0.32;
          if (!isBack && absCos > 0.25) {
            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 1.2 * s;
            ctx.beginPath();
            ctx.moveTo(cx + centerShift, waistY + 6 * s);
            ctx.lineTo(cx + centerShift, hipY + 8 * s);
            ctx.stroke();
            // Button
            ctx.fillStyle = '#E4C5A3';
            ctx.beginPath();
            ctx.arc(cx + centerShift, waistY + 1 * s, 2.2 * s, 0, Math.PI * 2);
            ctx.fill();
          } else if (isBack && absCos > 0.25) {
            // Back pockets
            ctx.strokeStyle = 'rgba(255,255,255,0.18)';
            ctx.lineWidth = 1.2 * s;
            const pw = 13 * s * absCos;
            ctx.strokeRect(cx - wW * 0.62 - centerShift * 0.4, waistY + 18 * s, pw, 16 * s);
            ctx.strokeRect(cx + wW * 0.62 - pw - centerShift * 0.4, waistY + 18 * s, pw, 16 * s);
          }
        }
        ctx.restore();
      };

      const drawTopGarment = () => {
        if (!wearTop || !selectedTop) return;
        const sc = clamp(topScale, 0.85, 1.28);
        const tShoulder = shoulderHalf * 1.07 * sc;
        const tChest = chestHalf * 1.09 * sc;
        const tWaist = waistHalf * (tuckedIn ? 1.04 : 1.15) * sc;
        const hemY = tuckedIn ? waistY + 6 * s : hipY + 18 * s;

        ctx.save();
        if (!topIsSwatch && topImgRef.current) {
          const tw = Math.max(92 * s, tShoulder * 2.55);
          const th = (hemY - shoulderY + 18 * s) * clamp(topScale, 0.85, 1.18);
          ctx.drawImage(topImgRef.current, cx - tw / 2, shoulderY - 8 * s, tw, th);
          // 3D cylindrical lighting wrap
          const ov = ctx.createLinearGradient(cx - tw * 0.42, 0, cx + tw * 0.42, 0);
          ov.addColorStop(0, 'rgba(20,12,10,0.28)');
          ov.addColorStop(0.48, 'rgba(255,255,255,0.10)');
          ov.addColorStop(1, 'rgba(20,12,10,0.32)');
          ctx.fillStyle = ov;
          ctx.fillRect(cx - tw * 0.34, shoulderY - 2 * s, tw * 0.68, th * 0.92);
        } else {
          ctx.fillStyle = makeCylinderGrad(cx, tShoulder, topHex);
          ctx.beginPath();
          ctx.moveTo(cx - tShoulder, shoulderY);
          ctx.quadraticCurveTo(cx - tChest, chestY, cx - tWaist, hemY);
          ctx.quadraticCurveTo(cx, hemY + 5 * s, cx + tWaist, hemY);
          ctx.quadraticCurveTo(cx + tChest, chestY, cx + tShoulder, shoulderY);
          ctx.quadraticCurveTo(cx, shoulderY - 12 * s, cx - tShoulder, shoulderY);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.14)';
          ctx.lineWidth = 1.1 * s;
          ctx.stroke();

          // Collar
          ctx.fillStyle = shadeHex(topHex, 0.78);
          ctx.beginPath();
          ctx.ellipse(cx, shoulderY - 3 * s, 18 * s * profileW, 7.5 * s, 0, 0, Math.PI * 2);
          ctx.fill();

          const centerShift = depthShift * tChest * 0.38;
          if (!isBack && absCos > 0.22) {
            // Front placket & buttons
            ctx.strokeStyle = 'rgba(0,0,0,0.16)';
            ctx.lineWidth = 1.2 * s;
            ctx.beginPath();
            ctx.moveTo(cx + centerShift, shoulderY + 4 * s);
            ctx.lineTo(cx + centerShift, hemY - 2 * s);
            ctx.stroke();
            for (let by = shoulderY + 18 * s; by < hemY - 10 * s; by += 21 * s) {
              ctx.fillStyle = topHex.toUpperCase() === '#F3EDE0' ? '#A09588' : '#F4ECE2';
              ctx.beginPath();
              ctx.arc(cx + centerShift, by, 2 * s, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (isBack && absCos > 0.22) {
            // Back shoulder yoke seam & center pleat
            ctx.strokeStyle = 'rgba(0,0,0,0.18)';
            ctx.lineWidth = 1.1 * s;
            ctx.beginPath();
            ctx.moveTo(cx - tShoulder * 0.88, shoulderY + 18 * s);
            ctx.lineTo(cx + tShoulder * 0.88, shoulderY + 18 * s);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - centerShift * 0.5, shoulderY + 18 * s);
            ctx.lineTo(cx - centerShift * 0.5, hemY - 8 * s);
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      // Tucked vs Untucked layering
      if (tuckedIn) {
        drawTopGarment();
        drawBottomGarment();
      } else {
        drawBottomGarment();
        drawTopGarment();
      }

      // Near arm drawn in front of torso for convincing 3D occlusion
      drawArm(!leftArmBehind, wearTop);

      // Sculpted neck
      ctx.save();
      const neckW = 13.5 * s;
      ctx.fillStyle = makeCylinderGrad(cx, neckW, skinTone);
      ctx.fillRect(cx - neckW, neckTopY - 4 * s, neckW * 2, shoulderY - neckTopY + 8 * s);
      // Soft jaw shadow under chin
      ctx.fillStyle = 'rgba(39, 18, 21, 0.18)';
      ctx.beginPath();
      ctx.ellipse(cx, neckTopY + 2 * s, neckW, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3D Head + Ears + Hair Back + User's Real Face Projection
      ctx.save();
      // Ears project laterally based on yaw
      const earX = headRx * 0.96;
      if (sinY < 0.72) {
        ctx.fillStyle = shadeHex(skinTone, 0.84);
        ctx.beginPath();
        ctx.ellipse(cx - earX * (0.9 - sinY * 0.25), headCy + 2 * s, 5.5 * s, 9.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sinY > -0.72) {
        ctx.fillStyle = shadeHex(skinTone, 0.84);
        ctx.beginPath();
        ctx.ellipse(cx + earX * (0.9 + sinY * 0.25), headCy + 2 * s, 5.5 * s, 9.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Head base sphere/oval
      const headGrad = ctx.createRadialGradient(
        cx - headRx * 0.28 + sinY * 8 * s,
        headCy - headRy * 0.26,
        headRx * 0.18,
        cx,
        headCy,
        headRy * 1.1
      );
      headGrad.addColorStop(0, shadeHex(skinTone, 1.16));
      headGrad.addColorStop(0.68, skinTone);
      headGrad.addColorStop(1, shadeHex(skinTone, 0.68));
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.ellipse(cx, headCy, headRx, headRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back/top hair volume for 3D realism
      if (isBack || absCos < 0.52) {
        ctx.fillStyle = '#2B1F1B';
        ctx.beginPath();
        ctx.ellipse(cx, headCy - 4 * s, headRx * 1.02, headRy * 0.95, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Crown hair cap
        ctx.fillStyle = '#2B1F1B';
        ctx.beginPath();
        ctx.ellipse(cx, headCy - headRy * 0.56, headRx * 0.98, headRy * 0.5, 0, Math.PI, 0);
        ctx.fill();
      }

      // Map USER'S FACE from Camera / Selfie onto the 3D head
      const faceVisible = !isBack && absCos > 0.16;
      if (faceImgRef.current && faceVisible) {
        ctx.save();
        const faceAlpha = clamp((absCos - 0.16) / 0.34, 0, 1);
        ctx.globalAlpha = faceAlpha;
        const faceShiftX = sinY * headRx * 0.28;
        const fRx = headRx * 0.92 * (0.65 + 0.35 * absCos);
        const fRy = headRy * 0.94;
        ctx.beginPath();
        ctx.ellipse(cx + faceShiftX, headCy + 2 * s, fRx, fRy, 0, 0, Math.PI * 2);
        ctx.clip();

        const img = faceImgRef.current;
        const iw = img.naturalWidth || 420;
        const ih = img.naturalHeight || 480;
        const fitScale = Math.max((fRx * 2.15) / iw, (fRy * 2.15) / ih) * faceZoom;
        const dw = iw * fitScale;
        const dh = ih * fitScale;
        ctx.drawImage(
          img,
          cx + faceShiftX - dw / 2,
          headCy + 2 * s + faceOffsetY * s - dh / 2,
          dw,
          dh
        );

        // Edge feather + subtle 3D directional lighting over face so it blends naturally with head
        const blend = ctx.createRadialGradient(
          cx + faceShiftX,
          headCy + 2 * s,
          fRx * 0.55,
          cx + faceShiftX,
          headCy + 2 * s,
          fRy * 1.04
        );
        blend.addColorStop(0, 'rgba(0,0,0,0)');
        blend.addColorStop(1, shadeHex(skinTone, 0.78).replace('rgb(', 'rgba(').replace(')', ', 0.48)'));
        ctx.fillStyle = blend;
        ctx.fillRect(cx - headRx * 1.5, headCy - headRy * 1.5, headRx * 3, headRy * 3);
        ctx.restore();
      } else if (faceVisible) {
        // Subtle stylized mannequin face guide when no camera face yet
        const fx = cx + sinY * headRx * 0.32;
        ctx.globalAlpha = clamp((absCos - 0.16) / 0.3, 0, 0.65);
        ctx.fillStyle = 'rgba(39, 18, 21, 0.28)';
        ctx.beginPath();
        ctx.ellipse(fx - 8 * s * absCos, headCy - 4 * s, 2.8 * s, 2.2 * s, 0, 0, Math.PI * 2);
        ctx.ellipse(fx + 8 * s * absCos, headCy - 4 * s, 2.8 * s, 2.2 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(39, 18, 21, 0.24)';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(fx, headCy - 2 * s);
        ctx.lineTo(fx + sinY * 2.5 * s, headCy + 9 * s);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, headCy + 14 * s, 6 * s * absCos, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // View angle pill inside bottom-right
      const angleLabel =
        absCos > 0.82 && !isBack
          ? 'FRONT'
          : isBack && absCos > 0.82
            ? 'BACK'
            : `${Math.round(yaw)}°`;
      ctx.fillStyle = 'rgba(39, 18, 21, 0.72)';
      ctx.beginPath();
      ctx.roundRect(cw - 68, ch - 30, 56, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#FCE7CA';
      ctx.font = 'bold 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(angleLabel, cw - 40, ch - 16.5);

      ctx.restore();
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      alive = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [
    preset,
    skinTone,
    yaw,
    zoom,
    selectedTop,
    selectedBottom,
    topHex,
    bottomHex,
    topIsSwatch,
    bottomIsSwatch,
    tuckedIn,
    showOriginal,
    topScale,
    bottomScale,
    hasFace,
    faceVersion,
    cameraOpen,
    faceZoom,
    faceOffsetY,
  ]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    setAutoSpin(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, yaw };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    let next = dragRef.current.yaw + dx * 0.72;
    while (next > 180) next -= 360;
    while (next < -180) next += 360;
    setYaw(next);
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleDownload3DSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'dzone-3d-mannequin-look.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="flex flex-col h-full gap-2.5">
      {/* Camera / Upload / Spin Bar */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {cameraOpen ? (
          <button
            type="button"
            onClick={stopCamera}
            className="h-8 px-3 rounded-full bg-[#9E1B32] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CameraOff className="w-3.5 h-3.5" />
            <span>Stop Camera</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleStartFaceCamera()}
            className="h-8 px-3 rounded-full bg-gradient-to-r from-[#A6153A] to-[#620F15] text-[#FCF3E8] border border-[#DFB892]/60 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{hasFace ? 'Retake Face Cam' : 'Add Face (Camera)'}</span>
          </button>
        )}

        <input
          ref={camInputRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={handleFileFace}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileFace}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-8 px-2.5 rounded-full bg-white border border-[#D4CBBF] hover:border-[#161311] text-[#161311] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span>Upload Face</span>
        </button>

        <button
          type="button"
          onClick={() => setAutoSpin((v) => !v)}
          className={`h-8 px-2.5 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
            autoSpin
              ? 'bg-[#161311] border-[#161311] text-white'
              : 'bg-white border-[#D4CBBF] text-[#161311]'
          }`}
        >
          {autoSpin ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>360° Spin</span>
        </button>

        {hasFace && (
          <button
            type="button"
            onClick={() => setShowFaceTune((v) => !v)}
            className={`h-8 px-2.5 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
              showFaceTune
                ? 'bg-[#161311] border-[#161311] text-white'
                : 'bg-white border-[#D4CBBF] text-[#161311]'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Face Fit</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDownload3DSnapshot}
          title="Download 3D Mannequin Look"
          className="h-8 px-2 rounded-full bg-white border border-[#D4CBBF] text-[#161311] hover:border-[#161311] inline-flex items-center cursor-pointer ml-auto"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>

      {cameraError && (
        <p className="text-[11px] text-[#9E1B32] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-2.5 py-1.5">
          {cameraError}
        </p>
      )}

      {/* 3D Canvas Stage */}
      <div className="relative flex-1 min-h-[370px] sm:min-h-[420px] lg:min-h-0 rounded-2xl overflow-hidden border-2 border-[#DFB892] bg-[#EAE0D5] select-none shadow-md">
        {cameraOpen ? (
          <div className="absolute inset-0 bg-[#161311] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
              style={{ transform: 'scaleX(-1)' }}
            />
            {/* Golden Oval Face Guide */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[54%] max-w-[210px] aspect-[3/4] rounded-[999px] border-2 border-dashed border-[#DFB892] shadow-[0_0_0_9999px_rgba(22,19,17,0.45)]" />
            </div>
            <div className="absolute top-3 inset-x-0 text-center pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-[#161311]/80 text-[#FCE7CA] text-[10px] font-bold border border-[#DFB892]/50">
                Align your face inside the oval
              </span>
            </div>
            <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleCaptureFaceFromVideo}
                className="h-10 px-5 rounded-full bg-[#9E1B32] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                <Camera className="w-4 h-4" />
                <span>Capture Face</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="h-10 px-4 rounded-full bg-white/90 text-[#161311] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
            />
            <div className="pointer-events-none absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#161311]/78 text-[#FCF3E8] text-[9.5px] font-bold border border-[#DFB892]/40">
                <Sparkles className="w-3 h-3 text-[#DFB892]" />
                {hasFace ? '3D MANNEQUIN · YOUR FACE' : '3D MANNEQUIN · DRAG 360°'}
              </span>
              {hasFace && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600/90 text-white text-[9.5px] font-bold">
                  <UserCheck className="w-3 h-3" />
                  Face Mapped
                </span>
              )}
            </div>
            {/* Quick 3D Turn Slider */}
            <div className="absolute bottom-2.5 left-3 right-[76px] flex items-center gap-2 bg-[#161311]/75 backdrop-blur-sm px-2.5 py-1 rounded-full">
              <span className="text-[9px] font-bold text-[#FCE7CA] whitespace-nowrap">Turn 3D</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={yaw}
                onChange={(e) => {
                  setAutoSpin(false);
                  setYaw(Number(e.target.value));
                }}
                className="flex-1 accent-[#DFB892]"
              />
            </div>
          </>
        )}
      </div>

      {/* Body preset + Skin tone + Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] shrink-0">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-white border border-[#DCD3C6]">
          {(['male', 'female', 'neutral'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPresetChange(p)}
              className={`px-2.5 py-1 rounded-full font-semibold capitalize cursor-pointer ${
                preset === p ? 'bg-[#161311] text-white' : 'text-[#5C544B]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {['#E8C3A5', '#C69069', '#8E5A3C', '#5E3824'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSkinToneChange(c)}
              aria-label={`Skin tone ${c}`}
              className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                skinTone.toLowerCase() === c.toLowerCase() ? 'border-[#9E1B32] scale-110' : 'border-white'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-[#DCD3C6] rounded-full px-2 py-0.5">
          <span className="text-[9.5px] font-semibold text-[#5C544B]">Zoom</span>
          <input
            type="range"
            min={0.82}
            max={1.28}
            step={0.02}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-16 accent-[#9E1B32]"
          />
          <button
            type="button"
            onClick={() => {
              setYaw(14);
              setZoom(1.0);
              setFaceZoom(1.08);
              setFaceOffsetY(0);
            }}
            title="Reset 3D view"
            className="text-[#5C544B] hover:text-[#161311] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Optional Face Alignment Fine-Tune */}
      {showFaceTune && hasFace && (
        <div className="bg-white border border-[#E4C5A3] rounded-xl px-3 py-2 grid grid-cols-2 gap-3 text-[10.5px] shrink-0">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-[#6E5552]">Face Zoom ({Math.round(faceZoom * 100)}%)</span>
            <input
              type="range"
              min={0.8}
              max={1.6}
              step={0.02}
              value={faceZoom}
              onChange={(e) => setFaceZoom(Number(e.target.value))}
              className="accent-[#9E1B32]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-[#6E5552]">Face Vertical ({faceOffsetY}px)</span>
            <input
              type="range"
              min={-16}
              max={16}
              step={1}
              value={faceOffsetY}
              onChange={(e) => setFaceOffsetY(Number(e.target.value))}
              className="accent-[#161311]"
            />
          </label>
        </div>
      )}

      <p className="text-[10.5px] text-[#6E5552] truncate shrink-0">{statusMsg}</p>
    </div>
  );
}
