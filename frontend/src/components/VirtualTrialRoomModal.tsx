import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  Download,
  Eye,
  FlipHorizontal2,
  Glasses,
  Layers,
  RefreshCw,
  RotateCcw,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { EyewearArTryOn } from './EyewearArTryOn';
import { Clothing3DMannequin } from './Clothing3DMannequin';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { formatINR } from '../lib/format';
import { Timestamp } from '../lib/timestamp';
import {
  classifyGarmentSlot,
  detectColorFromProduct,
  evaluateOutfitCombination,
  sampleImageDominantColor,
  suggestBetterAlternatives,
  type ColorInfo,
} from '../lib/outfitAdvisor';
import {
  getFirstInStockSize,
  type GarmentSize,
  type Product,
} from '../types';

export interface VirtualTrialRoomModalProps {
  open: boolean;
  apparelProducts: Product[];
  initialTop?: Product | null;
  initialBottom?: Product | null;
  onClose: () => void;
  onQuickAdd: (product: Product, size: GarmentSize) => Promise<void>;
}

interface GarmentTransform {
  x: number; // % offset relative to center (-40..40)
  y: number; // % from top (0..100)
  scale: number; // 0.4..1.9
  stretchX: number; // 0.7..1.4
  rotate: number; // -20..20 deg
  opacity: number; // 0.3..1
  flipX: boolean;
  cutout: number; // 0..60 white removal tolerance
}

const DEFAULT_TOP_TRANSFORM: GarmentTransform = {
  x: 0,
  y: 37,
  scale: 0.94,
  stretchX: 1,
  rotate: 0,
  opacity: 0.98,
  flipX: false,
  cutout: 24,
};

const DEFAULT_BOTTOM_TRANSFORM: GarmentTransform = {
  x: 0,
  y: 70,
  scale: 0.96,
  stretchX: 1,
  rotate: 0,
  opacity: 0.98,
  flipX: false,
  cutout: 24,
};

type MannequinPreset = 'male' | 'female' | 'neutral';

type StudioSwatchProduct = Product & {
  isStudioSwatch: true;
  swatchHex: string;
  swatchKind: 'top' | 'bottom';
};

function makeStudioSwatch(input: {
  productId: string;
  title: string;
  subCategory: string;
  price: number;
  mrp: number;
  color: string;
  fabric: string;
  description: string;
  swatchHex: string;
  swatchKind: 'top' | 'bottom';
}): StudioSwatchProduct {
  const now = Timestamp.now();
  return {
    productId: input.productId,
    title: input.title,
    brand: 'D-Zone Atelier',
    category: 'Apparel & Fashion',
    subCategory: input.subCategory,
    price: input.price,
    mrp: input.mrp,
    color: input.color,
    fabric: input.fabric,
    description: input.description,
    imageUrl: '',
    imageUrls: [],
    sizes: ['S', 'M', 'L', 'XL'],
    sizeStock: { S: 10, M: 10, L: 10, XL: 10 },
    stock: 40,
    soldCount: 0,
    sellerId: 'atelier',
    storeName: 'Studio Swatch',
    status: 'active',
    lastOrderId: '',
    createdAt: now,
    updatedAt: now,
    isStudioSwatch: true,
    swatchHex: input.swatchHex,
    swatchKind: input.swatchKind,
  };
}

// Curated studio swatches so users can try BOTH shirt & pant combinations even when store inventory is sparse
const STUDIO_SWATCH_ITEMS: StudioSwatchProduct[] = [
  makeStudioSwatch({
    productId: 'studio-top-ivory-linen',
    title: 'Ivory Linen Relaxed Shirt',
    subCategory: 'Shirt',
    price: 1699,
    mrp: 2499,
    color: 'Ivory',
    fabric: 'Linen',
    description: 'Studio preview shirt — breathable pure linen cut for easy pairing.',
    swatchHex: '#F3EDE0',
    swatchKind: 'top',
  }),
  makeStudioSwatch({
    productId: 'studio-top-navy-oxford',
    title: 'Navy Oxford Button-Down',
    subCategory: 'Formal Shirt',
    price: 1899,
    mrp: 2799,
    color: 'Navy',
    fabric: 'Cotton',
    description: 'Studio preview crisp tailored oxford shirt.',
    swatchHex: '#1E2A4A',
    swatchKind: 'top',
  }),
  makeStudioSwatch({
    productId: 'studio-top-maroon-kurta',
    title: 'Crimson Heritage Kurta Shirt',
    subCategory: 'Kurta',
    price: 1599,
    mrp: 2299,
    color: 'Maroon',
    fabric: 'Cotton Silk',
    description: 'Studio preview festive mandarin-collar shirt.',
    swatchHex: '#7A1C2C',
    swatchKind: 'top',
  }),
  makeStudioSwatch({
    productId: 'studio-top-olive-polo',
    title: 'Olive Knit Smart Polo',
    subCategory: 'Polo T-Shirt',
    price: 1199,
    mrp: 1799,
    color: 'Olive',
    fabric: 'Cotton',
    description: 'Studio preview smart-casual knit polo.',
    swatchHex: '#5D6644',
    swatchKind: 'top',
  }),
  makeStudioSwatch({
    productId: 'studio-bottom-indigo-jeans',
    title: 'Indigo Straight Denim Jeans',
    subCategory: 'Jeans',
    price: 2199,
    mrp: 3199,
    color: 'Indigo',
    fabric: 'Denim',
    description: 'Studio preview classic indigo straight-leg denim.',
    swatchHex: '#2F4670',
    swatchKind: 'bottom',
  }),
  makeStudioSwatch({
    productId: 'studio-bottom-sand-chinos',
    title: 'Sand Tailored Cotton Chinos',
    subCategory: 'Chinos',
    price: 1899,
    mrp: 2699,
    color: 'Beige',
    fabric: 'Cotton',
    description: 'Studio preview tapered sand chinos.',
    swatchHex: '#CBB89D',
    swatchKind: 'bottom',
  }),
  makeStudioSwatch({
    productId: 'studio-bottom-charcoal-trousers',
    title: 'Charcoal Formal Pleated Trousers',
    subCategory: 'Trousers',
    price: 2399,
    mrp: 3499,
    color: 'Charcoal',
    fabric: 'Wool Blend',
    description: 'Studio preview structured formal trousers.',
    swatchHex: '#353638',
    swatchKind: 'bottom',
  }),
  makeStudioSwatch({
    productId: 'studio-bottom-black-joggers',
    title: 'Obsidian Relaxed Cargo Pant',
    subCategory: 'Cargo Pant',
    price: 1699,
    mrp: 2499,
    color: 'Black',
    fabric: 'Cotton',
    description: 'Studio preview everyday street cargo pant.',
    swatchHex: '#1D1B1A',
    swatchKind: 'bottom',
  }),
];

function isStudioSwatch(p: Product): p is Product & { isStudioSwatch: true; swatchHex: string; swatchKind: 'top' | 'bottom' } {
  return Boolean((p as unknown as { isStudioSwatch?: boolean }).isStudioSwatch);
}

function StudioGarmentSvg({ slot, hex }: { slot: 'top' | 'bottom'; hex: string }) {
  const isLight = ['#F3EDE0', '#F8F8F6', '#CBB89D', '#E3B4B8'].includes(hex.toUpperCase());
  const stroke = isLight ? '#9E9283' : 'rgba(255,255,255,0.22)';
  if (slot === 'top') {
    return (
      <svg viewBox="0 0 220 220" className="w-full h-full drop-shadow-[0_14px_22px_rgba(22,19,17,0.28)]" aria-hidden="true">
        <defs>
          <linearGradient id={`top-shade-${hex.replace('#', '')}`} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="white" stopOpacity="0.22" />
            <stop offset="50%" stopColor="white" stopOpacity="0.02" />
            <stop offset="100%" stopColor="black" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <path
          d="M74 28 C88 42, 132 42, 146 28 L178 46 L208 102 L176 116 L160 80 L160 198 L60 198 L60 80 L44 116 L12 102 L42 46 Z"
          fill={hex}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M74 28 C88 42, 132 42, 146 28 L178 46 L208 102 L176 116 L160 80 L160 198 L60 198 L60 80 L44 116 L12 102 L42 46 Z"
          fill={`url(#top-shade-${hex.replace('#', '')})`}
        />
        <path d="M90 38 L110 56 L130 38" fill="none" stroke={stroke} strokeWidth="1.8" />
        <line x1="110" y1="56" x2="110" y2="196" stroke={stroke} strokeWidth="1.2" strokeDasharray="0" />
        {[82, 108, 134, 160].map((cy) => (
          <circle key={cy} cx="110" cy={cy} r="2.2" fill={isLight ? '#7A7065' : 'rgba(255,255,255,0.65)'} />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 260" className="w-full h-full drop-shadow-[0_14px_22px_rgba(22,19,17,0.28)]" aria-hidden="true">
      <defs>
        <linearGradient id={`bot-shade-${hex.replace('#', '')}`} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="white" stopOpacity="0.16" />
          <stop offset="50%" stopColor="white" stopOpacity="0" />
          <stop offset="100%" stopColor="black" stopOpacity="0.24" />
        </linearGradient>
      </defs>
      <path
        d="M42 18 L158 18 L166 244 L118 244 L100 94 L82 244 L34 244 Z"
        fill={hex}
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M42 18 L158 18 L166 244 L118 244 L100 94 L82 244 L34 244 Z"
        fill={`url(#bot-shade-${hex.replace('#', '')})`}
      />
      <line x1="42" y1="34" x2="158" y2="34" stroke={stroke} strokeWidth="1.4" />
      <line x1="100" y1="34" x2="100" y2="82" stroke={stroke} strokeWidth="1.2" />
    </svg>
  );
}

function StudioMannequin({ preset, skinTone }: { preset: MannequinPreset; skinTone: string }) {
  const sW = preset === 'female' ? 44 : preset === 'male' ? 54 : 49;
  const wW = preset === 'female' ? 30 : preset === 'male' ? 38 : 34;
  const hW = preset === 'female' ? 44 : preset === 'male' ? 40 : 41;
  const cx = 160;
  const bodyPath = `
    M ${cx - 11} 102
    L ${cx - 11} 118
    C ${cx - 24} 122, ${cx - sW} 126, ${cx - sW - 6} 142
    C ${cx - sW - 14} 170, ${cx - sW - 18} 214, ${cx - sW - 14} 256
    C ${cx - sW - 12} 266, ${cx - sW - 2} 266, ${cx - sW} 254
    C ${cx - sW + 4} 222, ${cx - sW + 10} 184, ${cx - sW + 12} 162
    C ${cx - sW + 14} 186, ${cx - wW} 218, ${cx - wW} 248
    C ${cx - wW} 268, ${cx - hW} 278, ${cx - hW} 302
    C ${cx - hW} 346, ${cx - 32} 422, ${cx - 28} 478
    C ${cx - 28} 486, ${cx - 12} 486, ${cx - 12} 476
    C ${cx - 12} 426, ${cx - 8} 370, ${cx} 326
    C ${cx + 8} 370, ${cx + 12} 426, ${cx + 12} 476
    C ${cx + 12} 486, ${cx + 28} 486, ${cx + 28} 478
    C ${cx + 32} 422, ${cx + hW} 346, ${cx + hW} 302
    C ${cx + hW} 278, ${cx + wW} 268, ${cx + wW} 248
    C ${cx + wW} 218, ${cx + sW - 14} 186, ${cx + sW - 12} 162
    C ${cx + sW - 10} 184, ${cx + sW - 4} 222, ${cx + sW} 254
    C ${cx + sW + 2} 266, ${cx + sW + 12} 266, ${cx + sW + 14} 256
    C ${cx + sW + 18} 214, ${cx + sW + 14} 170, ${cx + sW + 6} 142
    C ${cx + sW} 126, ${cx + 24} 122, ${cx + 11} 118
    L ${cx + 11} 102
    Z
  `;
  return (
    <svg viewBox="0 0 320 510" className="w-full h-full select-none" aria-label="Studio fitting model">
      <defs>
        <radialGradient id="studio-glow" cx="50%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#EFEAE0" />
          <stop offset="100%" stopColor="#DDD4C5" />
        </radialGradient>
        <linearGradient id="body-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#161311" stopOpacity="0.16" />
          <stop offset="38%" stopColor="#FFFFFF" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#161311" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <rect width="320" height="510" fill="url(#studio-glow)" />
      {/* Subtle floor shadow */}
      <ellipse cx={cx} cy="488" rx="58" ry="10" fill="#161311" opacity="0.11" />
      {/* Sculpted torso & limbs */}
      <path d={bodyPath} fill={skinTone} />
      <path d={bodyPath} fill="url(#body-shade)" />
      {/* Head */}
      <ellipse cx={cx} cy="68" rx="25" ry="31" fill={skinTone} />
      <ellipse cx={cx} cy="68" rx="25" ry="31" fill="url(#body-shade)" />
      {/* Hair silhouette */}
      <path
        d={`M ${cx - 26} 62 C ${cx - 26} 26, ${cx + 26} 26, ${cx + 26} 62 C ${cx + 18} 44, ${cx - 18} 44, ${cx - 26} 62 Z`}
        fill="#2B2420"
        opacity="0.9"
      />
    </svg>
  );
}

/**
 * Renders a garment image with optional real-time white/studio background removal via offscreen canvas.
 * Falls back cleanly to multiply blend mode if the remote image host disallows CORS pixel reads.
 */
function ProcessedGarmentMedia({
  product,
  slot,
  cutout,
}: {
  product: Product;
  slot: 'top' | 'bottom';
  cutout: number;
}) {
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [corsFallback, setCorsFallback] = useState(false);

  useEffect(() => {
    if (isStudioSwatch(product) || !product.imageUrl || cutout <= 0) {
      setProcessedUrl(null);
      setCorsFallback(false);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const maxSide = 460;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const d = imageData.data;
        const threshold = 255 - cutout * 1.45;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const brightness = (r + g + b) / 3;
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          if (brightness >= threshold && chroma < 24) {
            const fade = Math.max(0, Math.min(1, (255 - brightness) / Math.max(8, cutout * 0.7)));
            d[i + 3] = Math.round(d[i + 3] * fade * fade);
          }
        }
        ctx.putImageData(imageData, 0, 0);
        setProcessedUrl(canvas.toDataURL('image/png'));
        setCorsFallback(false);
      } catch {
        setProcessedUrl(null);
        setCorsFallback(true);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setProcessedUrl(null);
        setCorsFallback(true);
      }
    };
    img.src = product.imageUrl;
    return () => {
      cancelled = true;
    };
  }, [product, cutout]);

  if (isStudioSwatch(product)) {
    return <StudioGarmentSvg slot={slot} hex={product.swatchHex} />;
  }

  return (
    <img
      src={processedUrl || product.imageUrl}
      alt={product.title}
      draggable={false}
      className={`w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_10px_18px_rgba(22,19,17,0.22)] ${
        corsFallback ? 'mix-blend-multiply' : ''
      }`}
    />
  );
}

export function VirtualTrialRoomModal({
  open,
  apparelProducts,
  initialTop,
  initialBottom,
  onClose,
  onQuickAdd,
}: VirtualTrialRoomModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [trialMode, setTrialMode] = useState<'eyewear' | 'outfit'>(
    initialTop || initialBottom ? 'outfit' : 'eyewear'
  );
  const [userPhotoUrl, setUserPhotoUrl] = useState<string | null>(null);
  const [mannequinPreset, setMannequinPreset] = useState<MannequinPreset>('male');
  const [skinTone, setSkinTone] = useState<string>('#C69069');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [outfitViewMode, setOutfitViewMode] = useState<'3d_mannequin' | 'full_photo'>('3d_mannequin');
  const [sharedFaceUrl, setSharedFaceUrl] = useState<string | null>(null);

  const [catalogFilter, setCatalogFilter] = useState<'all' | 'top' | 'bottom'>('top');
  const [activeLayer, setActiveLayer] = useState<'top' | 'bottom'>('top');
  const [tuckedIn, setTuckedIn] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [showFitControls, setShowFitControls] = useState(false);

  const [selectedTop, setSelectedTop] = useState<Product | null>(null);
  const [selectedBottom, setSelectedBottom] = useState<Product | null>(null);
  const [sampledTopColor, setSampledTopColor] = useState<ColorInfo | null>(null);
  const [sampledBottomColor, setSampledBottomColor] = useState<ColorInfo | null>(null);

  const [topTransform, setTopTransform] = useState<GarmentTransform>(DEFAULT_TOP_TRANSFORM);
  const [bottomTransform, setBottomTransform] = useState<GarmentTransform>(DEFAULT_BOTTOM_TRANSFORM);
  const [addingOutfit, setAddingOutfit] = useState(false);
  const [addedNotice, setAddedNotice] = useState('');

  const dragStateRef = useRef<{
    slot: 'top' | 'bottom';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Merge real database apparel items with clearly marked Atelier Studio Swatches so users can ALWAYS pair both shirt & pant
  const mergedCatalog = useMemo(() => {
    const live = apparelProducts.filter((p) => p.imageUrl || p.title);
    const liveTops = live.filter((p) => classifyGarmentSlot(p) !== 'bottom');
    const liveBottoms = live.filter((p) => classifyGarmentSlot(p) === 'bottom');
    const studioTops = STUDIO_SWATCH_ITEMS.filter((s) => s.swatchKind === 'top');
    const studioBottoms = STUDIO_SWATCH_ITEMS.filter((s) => s.swatchKind === 'bottom');
    return {
      tops: [...liveTops, ...studioTops],
      bottoms: [...liveBottoms, ...studioBottoms],
      all: [...live, ...STUDIO_SWATCH_ITEMS],
      liveTopCount: liveTops.length,
      liveBottomCount: liveBottoms.length,
    };
  }, [apparelProducts]);

  // Seed sensible initial shirt + pant pair when opened
  useEffect(() => {
    if (!open) return;
    if (initialTop || initialBottom) {
      setTrialMode('outfit');
    }
    if (initialTop) {
      setSelectedTop(initialTop);
      setActiveLayer('top');
    } else if (!selectedTop && mergedCatalog.tops.length > 0) {
      setSelectedTop(mergedCatalog.tops[0]);
    }
    if (initialBottom) {
      setSelectedBottom(initialBottom);
      if (!initialTop) setActiveLayer('bottom');
    } else if (!selectedBottom && mergedCatalog.bottoms.length > 0) {
      setSelectedBottom(mergedCatalog.bottoms[0]);
    }
  }, [open, initialTop, initialBottom, mergedCatalog.tops.length, mergedCatalog.bottoms.length]);

  // Sample real image color when garment changes (falls back gracefully to metadata)
  useEffect(() => {
    let active = true;
    setSampledTopColor(null);
    if (selectedTop && !isStudioSwatch(selectedTop) && selectedTop.imageUrl) {
      void sampleImageDominantColor(selectedTop.imageUrl).then((c) => {
        if (active && c) setSampledTopColor(c);
      });
    }
    return () => {
      active = false;
    };
  }, [selectedTop]);

  useEffect(() => {
    let active = true;
    setSampledBottomColor(null);
    if (selectedBottom && !isStudioSwatch(selectedBottom) && selectedBottom.imageUrl) {
      void sampleImageDominantColor(selectedBottom.imageUrl).then((c) => {
        if (active && c) setSampledBottomColor(c);
      });
    }
    return () => {
      active = false;
    };
  }, [selectedBottom]);

  // Close camera cleanly on unmount/close
  useEffect(() => {
    if (!open) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraOpen(false);
    }
  }, [open]);

  // Lock body scroll & Escape key when open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const evaluation = useMemo(
    () => evaluateOutfitCombination(selectedTop, selectedBottom, sampledTopColor, sampledBottomColor),
    [selectedTop, selectedBottom, sampledTopColor, sampledBottomColor]
  );

  const betterTopSuggestions = useMemo(
    () => suggestBetterAlternatives(selectedTop, selectedBottom, mergedCatalog.tops, 'top', 3),
    [selectedTop, selectedBottom, mergedCatalog.tops]
  );

  const betterBottomSuggestions = useMemo(
    () => suggestBetterAlternatives(selectedTop, selectedBottom, mergedCatalog.bottoms, 'bottom', 3),
    [selectedTop, selectedBottom, mergedCatalog.bottoms]
  );

  const displayedCatalog = useMemo(() => {
    if (catalogFilter === 'top') return mergedCatalog.tops;
    if (catalogFilter === 'bottom') return mergedCatalog.bottoms;
    return mergedCatalog.all;
  }, [catalogFilter, mergedCatalog]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUserPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleStartCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is unavailable in this browser — please upload a photo instead.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError('Could not access camera permission. You can upload any photo from your device.');
    }
  };

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setUserPhotoUrl(canvas.toDataURL('image/jpeg', 0.92));
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const handleGarmentPointerDown = (slot: 'top' | 'bottom', e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setActiveLayer(slot);
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    const current = slot === 'top' ? topTransform : bottomTransform;
    dragStateRef.current = {
      slot,
      startX: e.clientX,
      startY: e.clientY,
      origX: current.x,
      origY: current.y,
    };
  };

  const handleGarmentPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const nextX = Math.max(-42, Math.min(42, drag.origX + dxPct));
    const nextY = Math.max(8, Math.min(92, drag.origY + dyPct));
    if (drag.slot === 'top') {
      setTopTransform((prev) => ({ ...prev, x: nextX, y: nextY }));
    } else {
      setBottomTransform((prev) => ({ ...prev, x: nextX, y: nextY }));
    }
  };

  const handleGarmentPointerUp = () => {
    dragStateRef.current = null;
  };

  const activeTransform = activeLayer === 'top' ? topTransform : bottomTransform;
  const setActiveTransform = (patch: Partial<GarmentTransform>) => {
    if (activeLayer === 'top') {
      setTopTransform((prev) => ({ ...prev, ...patch }));
    } else {
      setBottomTransform((prev) => ({ ...prev, ...patch }));
    }
  };

  const handleAddOutfitToBag = async () => {
    const liveItems = [selectedTop, selectedBottom].filter(
      (item): item is Product => Boolean(item && !isStudioSwatch(item))
    );
    if (liveItems.length === 0) {
      setAddedNotice('Select a live store item to add to your bag (studio swatches are previews).');
      return;
    }
    setAddingOutfit(true);
    try {
      for (const item of liveItems) {
        await onQuickAdd(item, getFirstInStockSize(item));
      }
      setAddedNotice(`Added ${liveItems.length === 2 ? 'both pieces' : liveItems[0].title} to your Bag!`);
      window.setTimeout(() => setAddedNotice(''), 3000);
    } finally {
      setAddingOutfit(false);
    }
  };

  const handleDownloadSnapshot = () => {
    if (!evaluation) return;
    const summaryCanvas = document.createElement('canvas');
    summaryCanvas.width = 900;
    summaryCanvas.height = 360;
    const ctx = summaryCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#F8F5EF';
    ctx.fillRect(0, 0, 900, 360);
    ctx.fillStyle = '#161311';
    ctx.fillRect(0, 0, 900, 68);
    ctx.fillStyle = '#F8F5EF';
    ctx.font = '600 26px Georgia, serif';
    ctx.fillText('D-Zone Atelier · Outfit Rating Card', 36, 44);
    ctx.fillStyle = '#9E1B32';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText(`${evaluation.scoreOutOf10.toFixed(1)} / 10`, 36, 152);
    ctx.fillStyle = '#161311';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(`${evaluation.verdict} · ${evaluation.occasionTag}`, 280, 134);
    ctx.fillStyle = '#5C544B';
    ctx.font = '16px sans-serif';
    ctx.fillText(`Top: ${selectedTop?.title || 'None'} (${evaluation.topColor.name})`, 36, 210);
    ctx.fillText(`Bottom: ${selectedBottom?.title || 'None'} (${evaluation.bottomColor.name})`, 36, 240);
    ctx.fillText(evaluation.headline, 36, 286);
    ctx.fillStyle = '#047857';
    ctx.font = '14px monospace';
    ctx.fillText(`Tip: ${evaluation.stylingTip}`, 36, 324);

    // Draw color swatch circles
    ctx.fillStyle = evaluation.topColor.hex;
    ctx.beginPath();
    ctx.arc(760, 195, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#DCD3C6';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = evaluation.bottomColor.hex;
    ctx.beginPath();
    ctx.arc(822, 195, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const a = document.createElement('a');
    a.href = summaryCanvas.toDataURL('image/png');
    a.download = `dzone-outfit-${evaluation.scoreOutOf10.toFixed(1)}.png`;
    a.click();
  };

  const livePriceTotal =
    (selectedTop && !isStudioSwatch(selectedTop) ? selectedTop.price : 0) +
    (selectedBottom && !isStudioSwatch(selectedBottom) ? selectedBottom.price : 0);

  const scoreToneClasses =
    evaluation?.tone === 'emerald'
      ? { badge: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]', bar: '#047857' }
      : evaluation?.tone === 'brass'
        ? { badge: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]', bar: '#A8824A' }
        : evaluation?.tone === 'amber'
          ? { badge: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]', bar: '#D97706' }
          : { badge: 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]', bar: '#9E1B32' };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 lg:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="D-Zone Virtual Trial Room"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#161311]/72 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full h-dvh sm:h-[min(92vh,860px)] sm:max-w-[1380px] bg-[#F8F5EF] sm:rounded-3xl overflow-hidden border border-[#DCD3C6] shadow-2xl flex flex-col"
          >
            {/* Header Bar */}
            <div className="px-4 sm:px-6 py-3 bg-[#271215] text-[#FCF3E8] flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-[#DFB892]/35">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#A6153A] to-[#620F15] border border-[#DFB892]/50 text-[#FCE7CA] inline-flex items-center justify-center shrink-0">
                  {trialMode === 'eyewear' ? <Glasses className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#DFB892] leading-none">
                    D-Zone Atelier · {trialMode === 'eyewear' ? '3D AR Eyewear Mirror' : 'Virtual Fitting Room'}
                  </p>
                  <h2 className="font-editorial text-lg sm:text-2xl font-semibold leading-tight truncate mt-0.5">
                    {trialMode === 'eyewear'
                      ? 'Lenskart-Style 3D Specs Try-On'
                      : 'Try Shirts & Pants On Your Photo'}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-xl bg-white/10 border border-[#DFB892]/35 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTrialMode('eyewear')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      trialMode === 'eyewear'
                        ? 'bg-[#DFB892] text-[#271215]'
                        : 'text-[#FCF3E8] hover:bg-white/10'
                    }`}
                  >
                    <Glasses className="w-3.5 h-3.5" />
                    Specs AR
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrialMode('outfit')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      trialMode === 'outfit'
                        ? 'bg-[#DFB892] text-[#271215]'
                        : 'text-[#FCF3E8] hover:bg-white/10'
                    }`}
                  >
                    <Shirt className="w-3.5 h-3.5" />
                    Outfits
                  </button>
                </div>
                {trialMode === 'outfit' && evaluation && (
                  <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15">
                    <Star className="w-3.5 h-3.5 fill-[#D4AF6A] text-[#D4AF6A]" />
                    <span className="font-mono text-xs font-bold tabular-nums">
                      {evaluation.scoreOutOf10.toFixed(1)}/10
                    </span>
                    <span className="text-[11px] text-[#E8D5B0]">{evaluation.verdict}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Trial Room"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-[#FCF3E8] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {trialMode === 'eyewear' ? (
              <EyewearArTryOn
                onFaceCaptured={(url) => setSharedFaceUrl(url)}
                onNotify={(msg) => {
                  setAddedNotice(msg);
                  window.setTimeout(() => setAddedNotice(''), 2800);
                }}
              />
            ) : (
            /* Body: 3-Column Studio Layout */
            <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              {/* Column 1 (4 cols): Wardrobe Picker — Shirts / Tops & Pants / Bottoms */}
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E0D8CC] bg-white flex flex-col lg:h-full min-h-0">
                <div className="p-3.5 sm:p-4 border-b border-[#EAE3D8] space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55]">
                      Select Pieces to Wear
                    </p>
                    <span className="text-[10px] font-mono text-[#047857]">
                      {mergedCatalog.liveTopCount + mergedCatalog.liveBottomCount} live · {STUDIO_SWATCH_ITEMS.length} swatches
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4EFE7]">
                    {(
                      [
                        { id: 'top', label: 'Shirts / Tops' },
                        { id: 'bottom', label: 'Pants / Jeans' },
                        { id: 'all', label: 'All' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCatalogFilter(tab.id)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          catalogFilter === tab.id
                            ? 'bg-[#161311] text-white'
                            : 'text-[#5C544B] hover:text-[#161311]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 sm:p-3.5 overflow-y-auto max-h-[290px] lg:max-h-none lg:flex-1 space-y-2">
                  {displayedCatalog.map((item) => {
                    const guessedSlot = classifyGarmentSlot(item);
                    const isPickedTop = selectedTop?.productId === item.productId;
                    const isPickedBottom = selectedBottom?.productId === item.productId;
                    const itemColor = detectColorFromProduct(item, guessedSlot === 'bottom' ? 'bottom' : 'top');
                    const swatch = isStudioSwatch(item);

                    return (
                      <div
                        key={item.productId}
                        className={`p-2 rounded-xl border flex items-center gap-2.5 transition-all ${
                          isPickedTop || isPickedBottom
                            ? 'border-[#161311] bg-[#FCFAF6] shadow-xs'
                            : 'border-[#EAE3D8] hover:border-[#C8BFB3] bg-white'
                        }`}
                      >
                        <div className="w-14 h-14 rounded-lg bg-[#F4EFE7] border border-[#E6DFD3] overflow-hidden shrink-0 flex items-center justify-center p-1">
                          {swatch ? (
                            <StudioGarmentSvg slot={item.swatchKind} hex={item.swatchHex} />
                          ) : (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              className="w-full h-full object-contain"
                            />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: itemColor.hex }}
                              title={itemColor.name}
                            />
                            <p className="text-xs font-semibold text-[#161311] truncate">{item.title}</p>
                          </div>
                          <p className="text-[10px] text-[#665E55] truncate mt-0.5">
                            {swatch ? 'Studio Swatch' : item.brand} · {itemColor.name}
                            {!swatch && ` · ${formatINR(item.price)}`}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            {guessedSlot === 'bottom' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBottom(item);
                                    setActiveLayer('bottom');
                                  }}
                                  className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                                    isPickedBottom
                                      ? 'bg-[#161311] border-[#161311] text-white'
                                      : 'bg-white border-[#DCD3C6] text-[#161311] hover:border-[#161311]'
                                  }`}
                                >
                                  {isPickedBottom ? '✓ Wearing Pant' : 'Wear as Pant'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedTop(item);
                                    setActiveLayer('top');
                                  }}
                                  className={`text-[10px] font-medium transition-colors cursor-pointer ${
                                    isPickedTop
                                      ? 'text-[#9E1B32] font-semibold underline'
                                      : 'text-[#8A8178] hover:text-[#161311]'
                                  }`}
                                >
                                  {isPickedTop ? '✓ Top' : 'Try as top'}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedTop(item);
                                    setActiveLayer('top');
                                  }}
                                  className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                                    isPickedTop
                                      ? 'bg-[#9E1B32] border-[#9E1B32] text-white'
                                      : 'bg-white border-[#DCD3C6] text-[#161311] hover:border-[#161311]'
                                  }`}
                                >
                                  {isPickedTop ? '✓ Wearing Top' : 'Wear as Top'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBottom(item);
                                    setActiveLayer('bottom');
                                  }}
                                  className={`text-[10px] font-medium transition-colors cursor-pointer ${
                                    isPickedBottom
                                      ? 'text-[#161311] font-semibold underline'
                                      : 'text-[#8A8178] hover:text-[#161311]'
                                  }`}
                                >
                                  {isPickedBottom ? '✓ Pant' : 'Try as pant'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Column 2 (4 cols): Live Interactive Fitting Mirror */}
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E0D8CC] bg-[#EFEAE0]/65 flex flex-col lg:h-full min-h-0 p-3.5 sm:p-4 gap-3">
                {/* 3D Mannequin / Full Photo Mode Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="inline-flex items-center p-0.5 rounded-full bg-white border border-[#DCD3C6] shadow-sm">
                    <button
                      type="button"
                      onClick={() => setOutfitViewMode('3d_mannequin')}
                      className={`h-7 px-3 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                        outfitViewMode === '3d_mannequin'
                          ? 'bg-[#271215] text-[#FCF3E8]'
                          : 'text-[#5C544B] hover:text-[#161311]'
                      }`}
                    >
                      3D Mannequin
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutfitViewMode('full_photo')}
                      className={`h-7 px-3 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                        outfitViewMode === 'full_photo'
                          ? 'bg-[#271215] text-[#FCF3E8]'
                          : 'text-[#5C544B] hover:text-[#161311]'
                      }`}
                    >
                      Full Photo
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {outfitViewMode === '3d_mannequin' && (
                      <button
                        type="button"
                        onClick={() => setTuckedIn((v) => !v)}
                        title="Toggle Tucked In / Untucked"
                        className={`h-7 px-2.5 rounded-full border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          tuckedIn
                            ? 'bg-[#161311] border-[#161311] text-white'
                            : 'bg-white border-[#D4CBBF] text-[#161311]'
                        }`}
                      >
                        <Layers className="w-3 h-3" />
                        <span>{tuckedIn ? 'Tucked' : 'Untucked'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onMouseDown={() => setShowOriginal(true)}
                      onMouseUp={() => setShowOriginal(false)}
                      onMouseLeave={() => setShowOriginal(false)}
                      onClick={() => setShowOriginal((v) => !v)}
                      title="Toggle original vs styled look"
                      className={`h-7 px-2.5 rounded-full border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        showOriginal
                          ? 'bg-[#9E1B32] border-[#9E1B32] text-white'
                          : 'bg-white border-[#D4CBBF] text-[#161311]'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>{showOriginal ? 'Original' : 'Compare'}</span>
                    </button>
                  </div>
                </div>

                {outfitViewMode === '3d_mannequin' ? (
                  <div className="flex-1 min-h-[420px] flex flex-col">
                    <Clothing3DMannequin
                      preset={mannequinPreset}
                      onPresetChange={setMannequinPreset}
                      skinTone={skinTone}
                      onSkinToneChange={setSkinTone}
                      selectedTop={selectedTop}
                      selectedBottom={selectedBottom}
                      topHex={evaluation?.topColor.hex ?? '#FFFFFF'}
                      bottomHex={evaluation?.bottomColor.hex ?? '#1F2A38'}
                      topIsSwatch={Boolean(selectedTop && isStudioSwatch(selectedTop))}
                      bottomIsSwatch={Boolean(selectedBottom && isStudioSwatch(selectedBottom))}
                      tuckedIn={tuckedIn}
                      showOriginal={showOriginal}
                      topScale={topTransform.scale}
                      bottomScale={bottomTransform.scale}
                      initialFaceUrl={sharedFaceUrl}
                      onFaceCaptured={(url) => setSharedFaceUrl(url)}
                    />
                  </div>
                ) : (
                  <>
                {/* Upload / Camera / Preset Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 px-3 rounded-full bg-[#161311] hover:bg-[#9E1B32] text-[#F8F5EF] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{userPhotoUrl ? 'Change Photo' : 'Upload Your Photo'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartCamera()}
                      className="h-8 px-2.5 rounded-full bg-white border border-[#D4CBBF] hover:border-[#161311] text-[#161311] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3 h-3" />
                      <span>Camera</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowFitControls((v) => !v)}
                      className={`h-8 px-2.5 rounded-full border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        showFitControls
                          ? 'bg-[#161311] border-[#161311] text-white'
                          : 'bg-white border-[#D4CBBF] text-[#161311]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Fit</span>
                    </button>
                  </div>
                </div>

                {cameraError && (
                  <p className="text-[11px] text-[#9E1B32] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-2.5 py-1.5">
                    {cameraError}
                  </p>
                )}

                {/* Fitting Stage */}
                <div
                  ref={stageRef}
                  onPointerMove={handleGarmentPointerMove}
                  onPointerUp={handleGarmentPointerUp}
                  onPointerCancel={handleGarmentPointerUp}
                  className="relative flex-1 min-h-[380px] sm:min-h-[430px] lg:min-h-0 rounded-2xl overflow-hidden border border-[#D4CBBF] bg-[#E8E1D6] select-none touch-none"
                >
                  {cameraOpen ? (
                    <div className="absolute inset-0 bg-[#161311] flex flex-col items-center justify-center">
                      <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                      <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={handleCaptureCamera}
                          className="h-11 px-5 rounded-full bg-[#9E1B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Capture Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            streamRef.current?.getTracks().forEach((t) => t.stop());
                            setCameraOpen(false);
                          }}
                          className="h-11 px-4 rounded-full bg-white/90 text-[#161311] text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {userPhotoUrl ? (
                        <img
                          src={userPhotoUrl}
                          alt="Your uploaded fitting photo"
                          draggable={false}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <StudioMannequin preset={mannequinPreset} skinTone={skinTone} />
                      )}

                      {/* Live Shirt / Top & Pant / Bottom Overlays */}
                      {!showOriginal && (
                        <>
                          {selectedBottom && (
                            <div
                              onPointerDown={(e) => handleGarmentPointerDown('bottom', e)}
                              style={{
                                left: `${50 + bottomTransform.x}%`,
                                top: `${bottomTransform.y}%`,
                                width: `${32 * bottomTransform.scale * bottomTransform.stretchX}%`,
                                height: `${43 * bottomTransform.scale}%`,
                                opacity: bottomTransform.opacity,
                                zIndex: tuckedIn ? 20 : 12,
                                transform: `translate(-50%, -50%) rotate(${bottomTransform.rotate}deg) scaleX(${
                                  bottomTransform.flipX ? -1 : 1
                                })`,
                              }}
                              className={`absolute cursor-grab active:cursor-grabbing rounded-lg ${
                                activeLayer === 'bottom' && showFitControls
                                  ? 'border border-dashed border-[#161311]/55 bg-[#161311]/[0.03]'
                                  : ''
                              }`}
                              title="Drag to align pant on your photo"
                            >
                              <ProcessedGarmentMedia
                                product={selectedBottom}
                                slot="bottom"
                                cutout={bottomTransform.cutout}
                              />
                            </div>
                          )}

                          {selectedTop && (
                            <div
                              onPointerDown={(e) => handleGarmentPointerDown('top', e)}
                              style={{
                                left: `${50 + topTransform.x}%`,
                                top: `${topTransform.y}%`,
                                width: `${46 * topTransform.scale * topTransform.stretchX}%`,
                                height: `${36 * topTransform.scale}%`,
                                opacity: topTransform.opacity,
                                zIndex: tuckedIn ? 12 : 20,
                                transform: `translate(-50%, -50%) rotate(${topTransform.rotate}deg) scaleX(${
                                  topTransform.flipX ? -1 : 1
                                })`,
                              }}
                              className={`absolute cursor-grab active:cursor-grabbing rounded-lg ${
                                activeLayer === 'top' && showFitControls
                                  ? 'border border-dashed border-[#9E1B32]/60 bg-[#9E1B32]/[0.03]'
                                  : ''
                              }`}
                              title="Drag to align shirt/top on your photo"
                            >
                              <ProcessedGarmentMedia
                                product={selectedTop}
                                slot="top"
                                cutout={topTransform.cutout}
                              />
                            </div>
                          )}
                        </>
                      )}

                      {/* Subtle top privacy & drag caption */}
                      <div className="pointer-events-none absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-[#161311]/72 backdrop-blur-md text-[#F8F5EF] font-mono text-[9.5px]">
                          Drag shirt or pant to fit
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/86 backdrop-blur-md text-[#161311] font-mono text-[9.5px]">
                          {userPhotoUrl ? 'Private on device' : 'Studio model'}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Model presets (when no user photo uploaded) OR active fit controls */}
                {!userPhotoUrl && !showFitControls && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-white border border-[#DCD3C6]">
                      {(['male', 'female', 'neutral'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setMannequinPreset(p)}
                          className={`px-2.5 py-1 rounded-full font-medium capitalize cursor-pointer ${
                            mannequinPreset === p ? 'bg-[#161311] text-white' : 'text-[#5C544B]'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {['#E0B896', '#C69069', '#8E5A3C'].map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          aria-label={`Set skin tone ${tone}`}
                          onClick={() => setSkinTone(tone)}
                          style={{ backgroundColor: tone }}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                            skinTone === tone ? 'border-[#161311] scale-110' : 'border-white'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {showFitControls && (
                  <div className="p-3 rounded-xl bg-white border border-[#DCD3C6] space-y-2 text-[11px] shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg bg-[#EFEAE0] p-0.5">
                        <button
                          type="button"
                          onClick={() => setActiveLayer('top')}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            activeLayer === 'top' ? 'bg-[#9E1B32] text-white' : 'text-[#5C544B]'
                          }`}
                        >
                          Top Fit
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveLayer('bottom')}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            activeLayer === 'bottom' ? 'bg-[#161311] text-white' : 'text-[#5C544B]'
                          }`}
                        >
                          Pant Fit
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Toggle Tucked In / Untucked"
                          onClick={() => setTuckedIn((v) => !v)}
                          className={`px-2 py-1 rounded-md border inline-flex items-center gap-1 cursor-pointer ${
                            tuckedIn ? 'bg-[#161311] text-white border-[#161311]' : 'bg-[#F8F5EF] border-[#DCD3C6]'
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          <span>{tuckedIn ? 'Tucked' : 'Untucked'}</span>
                        </button>
                        <button
                          type="button"
                          title="Mirror flip garment"
                          onClick={() => setActiveTransform({ flipX: !activeTransform.flipX })}
                          className="p-1.5 rounded-md border border-[#DCD3C6] bg-[#F8F5EF] cursor-pointer"
                        >
                          <FlipHorizontal2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Reset fit"
                          onClick={() =>
                            activeLayer === 'top'
                              ? setTopTransform(DEFAULT_TOP_TRANSFORM)
                              : setBottomTransform(DEFAULT_BOTTOM_TRANSFORM)
                          }
                          className="p-1.5 rounded-md border border-[#DCD3C6] bg-[#F8F5EF] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      <label className="space-y-0.5">
                        <span className="flex justify-between font-mono text-[10px] text-[#665E55]">
                          <span>Size</span>
                          <span>{Math.round(activeTransform.scale * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min="0.5"
                          max="1.6"
                          step="0.02"
                          value={activeTransform.scale}
                          onChange={(e) => setActiveTransform({ scale: Number(e.target.value) })}
                          className="w-full accent-[#9E1B32]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between font-mono text-[10px] text-[#665E55]">
                          <span>Width</span>
                          <span>{Math.round(activeTransform.stretchX * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min="0.72"
                          max="1.35"
                          step="0.02"
                          value={activeTransform.stretchX}
                          onChange={(e) => setActiveTransform({ stretchX: Number(e.target.value) })}
                          className="w-full accent-[#9E1B32]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between font-mono text-[10px] text-[#665E55]">
                          <span>Tilt</span>
                          <span>{activeTransform.rotate}°</span>
                        </span>
                        <input
                          type="range"
                          min="-18"
                          max="18"
                          step="1"
                          value={activeTransform.rotate}
                          onChange={(e) => setActiveTransform({ rotate: Number(e.target.value) })}
                          className="w-full accent-[#9E1B32]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="flex justify-between font-mono text-[10px] text-[#665E55]">
                          <span>BG Cutout</span>
                          <span>{activeTransform.cutout}</span>
                        </span>
                        <input
                          type="range"
                          min="0"
                          max="56"
                          step="2"
                          value={activeTransform.cutout}
                          onChange={(e) => setActiveTransform({ cutout: Number(e.target.value) })}
                          className="w-full accent-[#9E1B32]"
                        />
                      </label>
                    </div>
                  </div>
                )}
                  </>
                )}
              </div>

              {/* Column 3 (4 cols): AI Stylist Verdict, Combination Rating & Smart Swaps */}
              <div className="lg:col-span-4 bg-[#F8F5EF] p-4 sm:p-5 overflow-y-auto lg:h-full space-y-4">
                {evaluation ? (
                  <>
                    {/* Big Editorial Score Card */}
                    <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#665E55]">
                            Combination Verdict · {evaluation.occasionTag}
                          </p>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="font-editorial text-4xl font-semibold text-[#161311] leading-none tabular-nums">
                              {evaluation.scoreOutOf10.toFixed(1)}
                            </span>
                            <span className="font-mono text-xs text-[#665E55]">/ 10</span>
                          </div>
                        </div>

                        <div className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 ${scoreToneClasses.badge}`}>
                          {evaluation.isGood ? <ThumbsUp className="w-3 h-3" /> : <ThumbsDown className="w-3 h-3" />}
                          <span>{evaluation.verdict}</span>
                        </div>
                      </div>

                      {/* Star Row */}
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`w-4 h-4 ${
                              n <= Math.round(evaluation.stars)
                                ? 'fill-[#C7922B] text-[#C7922B]'
                                : 'text-[#DCD3C6]'
                            }`}
                          />
                        ))}
                        <span className="ml-1.5 text-xs font-semibold text-[#161311]">
                          {evaluation.isGood ? 'Yes — this combination looks good!' : 'Consider swapping one piece'}
                        </span>
                      </div>

                      {/* Swatch Pair Preview */}
                      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F8F5EF] border border-[#EAE3D8]">
                        <div className="flex -space-x-2 shrink-0">
                          <span
                            className="w-8 h-8 rounded-full border-2 border-white shadow-xs"
                            style={{ backgroundColor: evaluation.topColor.hex }}
                            title={`Top: ${evaluation.topColor.name}`}
                          />
                          <span
                            className="w-8 h-8 rounded-full border-2 border-white shadow-xs"
                            style={{ backgroundColor: evaluation.bottomColor.hex }}
                            title={`Bottom: ${evaluation.bottomColor.name}`}
                          />
                        </div>
                        <div className="min-w-0 text-[11px]">
                          <p className="font-semibold text-[#161311] truncate">
                            {evaluation.topColor.name} + {evaluation.bottomColor.name}
                          </p>
                          <p className="text-[#665E55] leading-snug line-clamp-2">{evaluation.headline}</p>
                        </div>
                      </div>

                      {/* 4-Factor Breakdown Bars */}
                      <div className="space-y-2 pt-1">
                        {[
                          { label: 'Color Harmony', val: evaluation.colorScore, max: 4 },
                          { label: 'Occasion Fit', val: evaluation.formalityScore, max: 2.5 },
                          { label: 'Fabric Texture', val: evaluation.fabricScore, max: 2 },
                          { label: 'Silhouette Balance', val: evaluation.proportionScore, max: 1.5 },
                        ].map((row) => (
                          <div key={row.label} className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-[#5C544B] font-medium">{row.label}</span>
                              <span className="font-mono font-semibold text-[#161311] tabular-nums">
                                {row.val.toFixed(1)}/{row.max}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#EFEAE0] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${Math.min(100, (row.val / row.max) * 100)}%`,
                                  backgroundColor: scoreToneClasses.bar,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Stylist Notes */}
                    <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E1B32] flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Atelier Stylist Notes</span>
                      </p>
                      <ul className="space-y-1.5 text-xs text-[#4A433C] leading-relaxed">
                        {evaluation.advice.map((line, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="font-mono text-[10px] text-[#A8824A] mt-0.5">0{i + 1}</span>
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="pt-2 mt-1 border-t border-[#EFEAE0] text-[11px] font-medium text-[#047857]">
                        Finishing touch: {evaluation.stylingTip}
                      </p>
                    </div>

                    {/* Smart One-Tap Swap Suggestions */}
                    {(betterBottomSuggestions.length > 0 || betterTopSuggestions.length > 0) && (
                      <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55]">
                            {evaluation.isGood ? 'Try Even Better Pairings' : 'Recommended Better Matches'}
                          </p>
                          <RefreshCw className="w-3 h-3 text-[#8A8178]" />
                        </div>
                        <div className="space-y-1.5">
                          {betterBottomSuggestions.slice(0, 2).map(({ product, evaluation: altEv }) => (
                            <button
                              key={`alt-bot-${product.productId}`}
                              type="button"
                              onClick={() => {
                                setSelectedBottom(product);
                                setActiveLayer('bottom');
                              }}
                              className="w-full p-2 rounded-xl border border-[#EAE3D8] hover:border-[#161311] bg-[#FCFAF6] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-[#161311] truncate">
                                  Swap pant → {product.title}
                                </p>
                                <p className="text-[10px] text-[#665E55]">
                                  {altEv.bottomColor.name} · {altEv.verdict}
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] font-mono text-[10px] font-bold shrink-0">
                                {altEv.scoreOutOf10.toFixed(1)}
                              </span>
                            </button>
                          ))}
                          {betterTopSuggestions.slice(0, 2).map(({ product, evaluation: altEv }) => (
                            <button
                              key={`alt-top-${product.productId}`}
                              type="button"
                              onClick={() => {
                                setSelectedTop(product);
                                setActiveLayer('top');
                              }}
                              className="w-full p-2 rounded-xl border border-[#EAE3D8] hover:border-[#161311] bg-[#FCFAF6] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-[#161311] truncate">
                                  Swap top → {product.title}
                                </p>
                                <p className="text-[10px] text-[#665E55]">
                                  {altEv.topColor.name} · {altEv.verdict}
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] font-mono text-[10px] font-bold shrink-0">
                                {altEv.scoreOutOf10.toFixed(1)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Direct Commerce Action Row */}
                    <div className="rounded-2xl bg-[#161311] text-[#F8F5EF] p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#C8BFB3]">Selected Live Items</span>
                        <span className="font-mono font-bold text-sm">
                          {livePriceTotal > 0 ? formatINR(livePriceTotal) : 'Studio Preview'}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={addingOutfit}
                          onClick={() => void handleAddOutfitToBag()}
                          className="flex-1 min-h-[42px] px-4 rounded-full bg-[#9E1B32] hover:bg-[#B8223D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{addingOutfit ? 'Adding...' : 'Add Outfit to Bag'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadSnapshot}
                          title="Download Rating Card PNG"
                          className="min-h-[42px] px-3.5 rounded-full bg-white/12 hover:bg-white/22 text-[#F8F5EF] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                      {addedNotice && (
                        <p className="text-[11px] text-emerald-300 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{addedNotice}</span>
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 bg-white rounded-2xl border border-[#E0D8CC]">
                    <Shirt className="w-10 h-10 text-[#9E1B32] mb-2" />
                    <p className="font-editorial text-xl font-semibold text-[#161311]">
                      Select both a Top &amp; Pant
                    </p>
                    <p className="text-xs text-[#665E55] mt-1">
                      Pick a shirt and a pant on the left to see them worn together and get an instant stylist rating.
                    </p>
                  </div>
                )}
              </div>
            </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
