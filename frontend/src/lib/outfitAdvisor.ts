import type { Product } from '../types';

export type GarmentSlot = 'top' | 'bottom' | 'full';

export interface ColorInfo {
  name: string;
  hex: string;
  family:
    | 'neutral_light'
    | 'neutral_dark'
    | 'neutral_mid'
    | 'earth'
    | 'warm'
    | 'cool'
    | 'denim'
    | 'pastel'
    | 'jewel';
  hue: number; // 0..360
  sat: number; // 0..100
  light: number; // 0..100
}

export interface OutfitEvaluation {
  scoreOutOf10: number;
  stars: number; // 1..5 in 0.5 steps
  verdict: 'Signature Pairing' | 'Great Match' | 'Balanced Look' | 'Needs Tweaking' | 'Bold Clash';
  isGood: boolean;
  tone: 'emerald' | 'brass' | 'amber' | 'crimson';
  colorScore: number; // /4
  formalityScore: number; // /2.5
  fabricScore: number; // /2
  proportionScore: number; // /1.5
  topColor: ColorInfo;
  bottomColor: ColorInfo;
  headline: string;
  advice: string[];
  stylingTip: string;
  occasionTag: string;
}

const COLOR_DICTIONARY: Array<{ keywords: string[]; info: ColorInfo }> = [
  { keywords: ['ivory', 'cream', 'off white', 'off-white', 'ecru', 'bone', 'eggshell'], info: { name: 'Ivory', hex: '#F3EDE0', family: 'neutral_light', hue: 40, sat: 42, light: 92 } },
  { keywords: ['white', 'pearl', 'snow', 'chalk'], info: { name: 'White', hex: '#F8F8F6', family: 'neutral_light', hue: 60, sat: 8, light: 97 } },
  { keywords: ['black', 'jet', 'obsidian', 'onyx', 'noir', 'ebony'], info: { name: 'Black', hex: '#1B1918', family: 'neutral_dark', hue: 20, sat: 6, light: 10 } },
  { keywords: ['charcoal', 'graphite', 'slate', 'dark grey', 'dark gray'], info: { name: 'Charcoal', hex: '#3D3E40', family: 'neutral_dark', hue: 220, sat: 3, light: 25 } },
  { keywords: ['grey', 'gray', 'ash', 'silver', 'heather'], info: { name: 'Grey', hex: '#9A9B9E', family: 'neutral_mid', hue: 225, sat: 2, light: 61 } },
  { keywords: ['beige', 'khaki', 'sand', 'taupe', 'stone', 'oat', 'biscuit', 'camel', 'tan', 'nude'], info: { name: 'Beige', hex: '#CBB89D', family: 'earth', hue: 35, sat: 31, light: 71 } },
  { keywords: ['brown', 'chocolate', 'coffee', 'espresso', 'walnut', 'mocha', 'rust', 'cocoa', 'chestnut'], info: { name: 'Brown', hex: '#6E4735', family: 'earth', hue: 19, sat: 35, light: 32 } },
  { keywords: ['olive', 'army', 'moss', 'sage', 'military'], info: { name: 'Olive', hex: '#5D6644', family: 'earth', hue: 76, sat: 20, light: 33 } },
  { keywords: ['navy', 'midnight'], info: { name: 'Navy', hex: '#1E2A4A', family: 'neutral_dark', hue: 224, sat: 42, light: 20 } },
  { keywords: ['indigo', 'denim', 'raw blue'], info: { name: 'Indigo', hex: '#2F4670', family: 'denim', hue: 219, sat: 41, light: 31 } },
  { keywords: ['sky blue', 'powder blue', 'light blue', 'ice blue', 'baby blue', 'chambray'], info: { name: 'Sky Blue', hex: '#90B9DB', family: 'pastel', hue: 207, sat: 51, light: 71 } },
  { keywords: ['teal', 'turquoise', 'aqua', 'cyan', 'peacock'], info: { name: 'Teal', hex: '#1D6F72', family: 'cool', hue: 182, sat: 59, light: 28 } },
  { keywords: ['blue', 'cobalt', 'royal blue', 'azure', 'sapphire'], info: { name: 'Blue', hex: '#2A5CAA', family: 'cool', hue: 217, sat: 60, light: 42 } },
  { keywords: ['burgundy', 'maroon', 'wine', 'crimson', 'oxblood', 'plum'], info: { name: 'Maroon', hex: '#7A1C2C', family: 'jewel', hue: 350, sat: 63, light: 30 } },
  { keywords: ['red', 'scarlet', 'ruby', 'vermilion', 'brick', 'cherry'], info: { name: 'Red', hex: '#B8292F', family: 'warm', hue: 357, sat: 64, light: 44 } },
  { keywords: ['coral', 'salmon', 'peach', 'terracotta', 'apricot'], info: { name: 'Terracotta', hex: '#C96A4A', family: 'warm', hue: 15, sat: 54, light: 54 } },
  { keywords: ['orange', 'tangerine', 'amber', 'saffron', 'burnt orange'], info: { name: 'Orange', hex: '#D96B27', family: 'warm', hue: 23, sat: 70, light: 50 } },
  { keywords: ['mustard', 'ochre', 'gold', 'golden', 'honey'], info: { name: 'Mustard', hex: '#C7922B', family: 'earth', hue: 40, sat: 64, light: 47 } },
  { keywords: ['yellow', 'lemon', 'canary', 'sunshine'], info: { name: 'Yellow', hex: '#E6C235', family: 'warm', hue: 48, sat: 78, light: 55 } },
  { keywords: ['emerald', 'forest', 'dark green', 'bottle green', 'hunter'], info: { name: 'Forest Green', hex: '#1F5C45', family: 'jewel', hue: 157, sat: 50, light: 24 } },
  { keywords: ['mint', 'pistachio', 'pastel green', 'seafoam'], info: { name: 'Mint', hex: '#9FD1B5', family: 'pastel', hue: 146, sat: 36, light: 72 } },
  { keywords: ['green', 'lime', 'leaf', 'kelly'], info: { name: 'Green', hex: '#2F7D4A', family: 'cool', hue: 141, sat: 45, light: 34 } },
  { keywords: ['lavender', 'lilac', 'mauve', 'pastel purple'], info: { name: 'Lavender', hex: '#B6A1CC', family: 'pastel', hue: 269, sat: 30, light: 72 } },
  { keywords: ['purple', 'violet', 'indigo purple', 'eggplant', 'aubergine'], info: { name: 'Purple', hex: '#633B7E', family: 'jewel', hue: 276, sat: 36, light: 36 } },
  { keywords: ['blush', 'rose', 'dusty pink', 'baby pink', 'pastel pink'], info: { name: 'Blush Pink', hex: '#E3B4B8', family: 'pastel', hue: 355, sat: 46, light: 80 } },
  { keywords: ['pink', 'magenta', 'fuchsia', 'hot pink', 'rani'], info: { name: 'Pink', hex: '#D1477B', family: 'warm', hue: 337, sat: 61, light: 55 } },
];

export const DEFAULT_COLOR_FALLBACK_TOP: ColorInfo = {
  name: 'Ivory',
  hex: '#F3EDE0',
  family: 'neutral_light',
  hue: 40,
  sat: 42,
  light: 92,
};

export const DEFAULT_COLOR_FALLBACK_BOTTOM: ColorInfo = {
  name: 'Indigo',
  hex: '#2F4670',
  family: 'denim',
  hue: 219,
  sat: 41,
  light: 31,
};

const TOP_KEYWORDS = [
  'shirt',
  't-shirt',
  'tshirt',
  'tee',
  'polo',
  'kurta',
  'kurti',
  'blouse',
  'top',
  'hoodie',
  'sweater',
  'sweatshirt',
  'jacket',
  'blazer',
  'coat',
  'cardigan',
  'tunic',
  'sherwani',
  'waistcoat',
  'nehru',
  'pullover',
  'camisole',
  'shrug',
  'crop',
  'flannel',
  'linen shirt',
  'oxford',
];

const BOTTOM_KEYWORDS = [
  'pant',
  'trouser',
  'jean',
  'denim',
  'chino',
  'cargo',
  'jogger',
  'pyjama',
  'pajama',
  'palazzo',
  'skirt',
  'short',
  'legging',
  'dhoti',
  'salwar',
  'churidar',
  'slack',
  'culotte',
  'trackpant',
  'track pant',
  'bottom',
  'capri',
];

const FULL_KEYWORDS = ['saree', 'sari', 'lehenga', 'gown', 'jumpsuit', 'co-ord', 'coord', 'suit set', 'maxi dress', 'anarkali'];

function matchesKeywordWord(haystack: string, keywords: string[]): boolean {
  return keywords.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
  });
}

export function classifyGarmentSlot(product: Pick<Product, 'title' | 'subCategory' | 'description' | 'category'>): GarmentSlot {
  const hay = `${product.title} ${product.subCategory} ${product.description}`.toLowerCase();
  if (matchesKeywordWord(hay, BOTTOM_KEYWORDS)) return 'bottom';
  if (matchesKeywordWord(hay, FULL_KEYWORDS)) return 'full';
  if (matchesKeywordWord(hay, TOP_KEYWORDS)) return 'top';
  // Default fallback so every Apparel item can be tried on as a top
  return 'top';
}

export function isApparelProduct(product: Pick<Product, 'category' | 'title' | 'subCategory'>): boolean {
  const cat = (product.category || '').toLowerCase();
  if (cat.includes('apparel') || cat.includes('fashion') || cat.includes('ethnic') || cat.includes('western') || cat.includes('streetwear')) {
    return true;
  }
  const hay = `${product.title} ${product.subCategory}`.toLowerCase();
  return matchesKeywordWord(hay, [...TOP_KEYWORDS, ...BOTTOM_KEYWORDS, ...FULL_KEYWORDS]);
}

export function detectColorFromProduct(
  product: Pick<Product, 'color' | 'title' | 'description' | 'subCategory'>,
  slot: GarmentSlot = 'top'
): ColorInfo {
  const colorField = (product.color || '').toLowerCase().trim();
  const titleField = `${product.title} ${product.subCategory}`.toLowerCase();
  const descField = (product.description || '').toLowerCase();

  for (const haystack of [colorField, titleField, descField]) {
    if (!haystack) continue;
    for (const entry of COLOR_DICTIONARY) {
      if (entry.keywords.some((kw) => haystack.includes(kw))) {
        return entry.info;
      }
    }
  }
  return slot === 'bottom' ? DEFAULT_COLOR_FALLBACK_BOTTOM : DEFAULT_COLOR_FALLBACK_TOP;
}

function getFormalityLevel(product: Pick<Product, 'title' | 'subCategory' | 'fabric' | 'description'>): {
  level: number; // 1 = Athleisure, 2 = Casual, 3 = Smart Casual, 4 = Formal / Festive
  tag: string;
} {
  const hay = `${product.title} ${product.subCategory} ${product.fabric} ${product.description}`.toLowerCase();
  if (/(blazer|suit|formal|oxford|trouser|slack|tuxedo|bandhgala|sherwani|silk|brocade|chanderi|banarasi|dress shirt)/.test(hay)) {
    return { level: 4, tag: /(sherwani|silk|brocade|chanderi|banarasi|kurta|ethnic)/.test(hay) ? 'Festive / Ethnic' : 'Formal / Tailored' };
  }
  if (/(polo|chino|linen|button|collared|loafer|kurta|kurti|palazzo|dhoti|smart)/.test(hay)) {
    return { level: 3, tag: 'Smart Casual' };
  }
  if (/(jogger|track|gym|sport|hoodie|sweatshirt|cargo|athletic|running|dry-fit|dryfit|mesh)/.test(hay)) {
    return { level: 1, tag: 'Street / Active' };
  }
  return { level: 2, tag: 'Everyday Casual' };
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function isNeutral(c: ColorInfo): boolean {
  return c.family === 'neutral_light' || c.family === 'neutral_dark' || c.family === 'neutral_mid';
}

function computeColorHarmony(top: ColorInfo, bottom: ColorInfo): {
  score: number;
  note: string;
} {
  const tNeu = isNeutral(top);
  const bNeu = isNeutral(bottom);
  const tEarth = top.family === 'earth';
  const bEarth = bottom.family === 'earth';
  const dist = hueDistance(top.hue, bottom.hue);

  // Classic timeless pairs
  if (top.name === 'White' || top.name === 'Ivory') {
    if (bottom.family === 'denim' || bottom.name === 'Navy' || bottom.name === 'Black' || bottom.name === 'Olive' || bottom.name === 'Beige' || bottom.name === 'Charcoal' || bottom.name === 'Brown') {
      return {
        score: 3.9,
        note: `${top.name} top over ${bottom.name} bottom is a timeless, effortless palette.`,
      };
    }
    return { score: 3.6, note: `Crisp ${top.name} anchors the ${bottom.name} bottom cleanly.` };
  }

  if (bottom.name === 'White' || bottom.name === 'Ivory' || bottom.name === 'Beige') {
    if (top.family === 'neutral_dark' || top.family === 'jewel' || top.family === 'denim' || top.name === 'Olive' || top.name === 'Terracotta') {
      return {
        score: 3.9,
        note: `Light ${bottom.name} bottoms make the ${top.name} top look tailored and deliberate.`,
      };
    }
    return { score: 3.5, note: `Balanced light-bottom pairing with ${top.name}.` };
  }

  // Both dark neutrals
  if (top.family === 'neutral_dark' && bottom.family === 'neutral_dark') {
    if (top.name === bottom.name) {
      return { score: 3.7, note: `Sleek monochrome ${top.name}-on-${bottom.name} silhouette.` };
    }
    if ((top.name === 'Black' && bottom.name === 'Navy') || (top.name === 'Navy' && bottom.name === 'Black')) {
      return { score: 2.3, note: `Black and Navy sit very close in darkness — add a lighter layer or swap one to Charcoal/Beige.` };
    }
    return { score: 3.5, note: `Sharp dark tonal pairing between ${top.name} and ${bottom.name}.` };
  }

  // Neutral + Color
  if (tNeu || bNeu) {
    if (top.family === 'pastel' && bottom.family === 'neutral_mid') {
      return { score: 3.4, note: `Soft ${top.name} pairs gently with ${bottom.name}.` };
    }
    return {
      score: 3.6,
      note: `Grounded neutral keeps the ${tNeu ? bottom.name : top.name} piece looking clean and cohesive.`,
    };
  }

  // Earth + Denim or Earth + Earth
  if ((tEarth && bottom.family === 'denim') || (bEarth && top.family === 'denim')) {
    return { score: 3.8, note: `${top.name} and ${bottom.name} form a rugged, well-balanced everyday duo.` };
  }
  if (tEarth && bEarth) {
    return { score: 3.6, note: `Warm organic earth tones (${top.name} + ${bottom.name}) blend harmoniously.` };
  }

  // Same hue monochrome / tonal
  if (dist <= 28) {
    if (Math.abs(top.light - bottom.light) >= 18) {
      return { score: 3.7, note: `Elevated tonal look — different shades of the same family give clear depth.` };
    }
    return { score: 2.5, note: `Very similar shades (${top.name} & ${bottom.name}) can look uniform — contrast with a belt or lighter shade.` };
  }

  // Pastel + Denim
  if ((top.family === 'pastel' && bottom.family === 'denim') || (bottom.family === 'pastel' && top.family === 'denim')) {
    return { score: 3.7, note: `Airy ${top.name} over structured ${bottom.name} looks fresh and approachable.` };
  }

  // Analogous harmony
  if (dist <= 65) {
    return { score: 3.2, note: `Adjacent hues (${top.name} and ${bottom.name}) create a smooth, expressive transition.` };
  }

  // Complementary contrast
  if (dist >= 150 && dist <= 210) {
    if (top.sat > 60 && bottom.sat > 60) {
      return { score: 1.9, note: `Both ${top.name} and ${bottom.name} are highly saturated opposites — high visual clash.` };
    }
    return { score: 3.1, note: `Controlled complementary contrast between ${top.name} and ${bottom.name}.` };
  }

  // Loud clash penalty
  if ((top.family === 'warm' && bottom.family === 'warm' && dist > 35) || (top.sat >= 55 && bottom.sat >= 55)) {
    return { score: 1.6, note: `Competing bold tones (${top.name} + ${bottom.name}) fight for attention — swap one to a neutral.` };
  }

  return { score: 2.6, note: `Playful contrast between ${top.name} and ${bottom.name}; ground it with neutral footwear.` };
}

function computeFabricHarmony(topFabric: string, bottomFabric: string): { score: number; note: string } {
  const tf = (topFabric || '').toLowerCase();
  const bf = (bottomFabric || '').toLowerCase();
  if (!tf && !bf) return { score: 1.5, note: 'Balanced everyday fabric pairing.' };
  const luxurious = /(silk|linen|cashmere|wool|velvet|chanderi|banarasi)/;
  const rough = /(fleece|jersey|mesh|nylon|poly|spandex|sweat)/;

  if (tf.includes('linen') && (bf.includes('linen') || bf.includes('cotton') || bf.includes('chino') || bf.includes('denim'))) {
    return { score: 1.95, note: 'Breathable natural texture pairing — crisp and refined.' };
  }
  if (tf.includes('cotton') && (bf.includes('denim') || bf.includes('cotton') || bf.includes('chino') || bf.includes('linen'))) {
    return { score: 1.85, note: 'Reliable cotton/structured weave pairing works all day.' };
  }
  if (luxurious.test(tf) && rough.test(bf)) {
    return { score: 0.9, note: 'Fabric tension: refined top paired with sporty/heavy bottom.' };
  }
  if (rough.test(tf) && luxurious.test(bf)) {
    return { score: 1.0, note: 'Mismatch in drape: relaxed top slightly dresses down a refined bottom.' };
  }
  return { score: 1.6, note: 'Complementary fabric weight between top and bottom.' };
}

export function evaluateOutfitCombination(
  topProduct: Product | null,
  bottomProduct: Product | null,
  overrideTopColor?: ColorInfo | null,
  overrideBottomColor?: ColorInfo | null
): OutfitEvaluation | null {
  if (!topProduct || !bottomProduct) return null;

  const topColor = overrideTopColor || detectColorFromProduct(topProduct, 'top');
  const bottomColor = overrideBottomColor || detectColorFromProduct(bottomProduct, 'bottom');

  const colorResult = computeColorHarmony(topColor, bottomColor);
  const topFormality = getFormalityLevel(topProduct);
  const bottomFormality = getFormalityLevel(bottomProduct);
  const formalityGap = Math.abs(topFormality.level - bottomFormality.level);

  let formalityScore = 2.4;
  let formalityNote = `Cohesive ${topFormality.tag} energy from top to bottom.`;
  if (formalityGap === 1) {
    formalityScore = 1.9;
    formalityNote = `Smart hi-low mix: ${topFormality.tag} top meets ${bottomFormality.tag} bottom.`;
  } else if (formalityGap === 2) {
    formalityScore = 1.25;
    formalityNote = `Occasion gap between ${topFormality.tag} top and ${bottomFormality.tag} bottom.`;
  } else if (formalityGap >= 3) {
    formalityScore = 0.7;
    formalityNote = `Strong style mismatch: ${topFormality.tag} top doesn't belong with ${bottomFormality.tag} bottom.`;
  }

  const fabricResult = computeFabricHarmony(topProduct.fabric, bottomProduct.fabric);

  // Proportion balance based on light/dark anchoring (dark bottoms elongate naturally)
  let proportionScore = 1.2;
  let proportionNote = 'Clean visual break at the waist.';
  if (bottomColor.light < topColor.light - 12) {
    proportionScore = 1.45;
    proportionNote = 'Darker bottom visually elongates your silhouette and grounds the lighter top.';
  } else if (Math.abs(bottomColor.light - topColor.light) <= 10) {
    proportionScore = 1.3;
    proportionNote = 'Monotone balance creates a sleek, continuous frame.';
  }

  const rColor = Math.round(colorResult.score * 10) / 10;
  const rFormality = Math.round(formalityScore * 10) / 10;
  const rFabric = Math.round(fabricResult.score * 10) / 10;
  const rProportion = Math.round(proportionScore * 10) / 10;
  const scoreOutOf10 = Math.max(2.5, Math.min(9.9, Math.round((rColor + rFormality + rFabric + rProportion) * 10) / 10));
  const stars = Math.max(1, Math.min(5, Math.round(scoreOutOf10) / 2));

  let verdict: OutfitEvaluation['verdict'] = 'Balanced Look';
  let tone: OutfitEvaluation['tone'] = 'brass';
  let headline = 'Works well for everyday wear.';
  if (scoreOutOf10 >= 8.6) {
    verdict = 'Signature Pairing';
    tone = 'emerald';
    headline = 'Standout combination — balanced color, texture & proportion.';
  } else if (scoreOutOf10 >= 7.5) {
    verdict = 'Great Match';
    tone = 'emerald';
    headline = 'Strong pairing — ready to wear out right away.';
  } else if (scoreOutOf10 >= 6.4) {
    verdict = 'Balanced Look';
    tone = 'brass';
    headline = 'Good foundation — one small styling tweak elevates it further.';
  } else if (scoreOutOf10 >= 5.0) {
    verdict = 'Needs Tweaking';
    tone = 'amber';
    headline = 'Slightly uneven pairing — consider swapping one piece below.';
  } else {
    verdict = 'Bold Clash';
    tone = 'crimson';
    headline = 'Competing tones or styles — we recommend a better match.';
  }

  let stylingTip = 'Finish with clean minimalist sneakers or leather loafers in a neutral tone.';
  if (bottomColor.name === 'Beige' || bottomColor.name === 'Olive') {
    stylingTip = 'Pair with tan suede loafers or crisp white sneakers and a warm leather belt.';
  } else if (topFormality.level === 4 && bottomFormality.level === 4) {
    stylingTip = 'Tuck neatly, match belt & shoe leather tones, and add a minimal dress watch.';
  } else if (topColor.family === 'jewel' || topColor.family === 'warm') {
    stylingTip = 'Keep accessories quiet — brushed silver or dark leather lets the top lead.';
  } else if (topFormality.level === 1 || bottomFormality.level === 1) {
    stylingTip = 'Keep it effortless with monochrome chunky runners or crisp canvas lows.';
  }

  const occasionTag =
    formalityGap >= 2
      ? 'Experimental Mix'
      : topFormality.level >= 4
        ? 'Formal / Evening'
        : topFormality.level === 3
          ? 'Smart Casual / Office'
          : topFormality.level === 1
            ? 'Street / Weekend'
            : 'Daily Casual';

  return {
    scoreOutOf10,
    stars,
    verdict,
    isGood: scoreOutOf10 >= 7.0,
    tone,
    colorScore: Math.round(colorResult.score * 10) / 10,
    formalityScore: Math.round(formalityScore * 10) / 10,
    fabricScore: Math.round(fabricResult.score * 10) / 10,
    proportionScore: Math.round(proportionScore * 10) / 10,
    topColor,
    bottomColor,
    headline,
    advice: [colorResult.note, formalityNote, fabricResult.note, proportionNote],
    stylingTip,
    occasionTag,
  };
}

export function suggestBetterAlternatives(
  activeTop: Product | null,
  activeBottom: Product | null,
  candidates: Product[],
  targetSlot: 'top' | 'bottom',
  limit = 3
): Array<{ product: Product; evaluation: OutfitEvaluation }> {
  const anchor = targetSlot === 'top' ? activeBottom : activeTop;
  if (!anchor) return [];
  const scored: Array<{ product: Product; evaluation: OutfitEvaluation }> = [];
  for (const item of candidates) {
    if (item.productId === anchor.productId) continue;
    if (targetSlot === 'top' && activeTop && item.productId === activeTop.productId) continue;
    if (targetSlot === 'bottom' && activeBottom && item.productId === activeBottom.productId) continue;
    const ev =
      targetSlot === 'top'
        ? evaluateOutfitCombination(item, activeBottom)
        : evaluateOutfitCombination(activeTop, item);
    if (ev) scored.push({ product: item, evaluation: ev });
  }
  return scored.sort((a, b) => b.evaluation.scoreOutOf10 - a.evaluation.scoreOutOf10).slice(0, limit);
}

/**
 * Sample dominant non-white, non-transparent color from a garment image URL using an offscreen canvas.
 * Falls back silently to null when blocked by CORS so metadata color detection stays instant.
 */
export function sampleImageDominantColor(url: string): Promise<ColorInfo | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;
          // Ignore pure white / studio paper background
          if (r > 238 && g > 238 && b > 238) continue;
          rSum += r;
          gSum += g;
          bSum += b;
          count += 1;
        }
        if (count < 12) return resolve(null);
        const r = Math.round(rSum / count);
        const g = Math.round(gSum / count);
        const b = Math.round(bSum / count);
        const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const max = Math.max(rn, gn, bn);
        const min = Math.min(rn, gn, bn);
        const delta = max - min;
        const light = Math.round(((max + min) / 2) * 100);
        const sat = delta === 0 ? 0 : Math.round((delta / (1 - Math.abs(2 * (light / 100) - 1))) * 100);
        let hue = 0;
        if (delta !== 0) {
          if (max === rn) hue = 60 * (((gn - bn) / delta) % 6);
          else if (max === gn) hue = 60 * ((bn - rn) / delta + 2);
          else hue = 60 * ((rn - gn) / delta + 4);
        }
        hue = Math.round((hue + 360) % 360);

        let family: ColorInfo['family'] = 'cool';
        let name = 'Custom Tone';
        if (light >= 85 && sat <= 25) {
          family = 'neutral_light';
          name = 'Ivory / White';
        } else if (light <= 22) {
          family = 'neutral_dark';
          name = hue >= 200 && hue <= 250 && sat >= 20 ? 'Navy' : 'Black / Charcoal';
        } else if (sat <= 12) {
          family = 'neutral_mid';
          name = 'Grey';
        } else if (hue >= 20 && hue <= 55 && sat <= 45) {
          family = 'earth';
          name = light >= 55 ? 'Beige / Sand' : 'Brown';
        } else if (hue >= 60 && hue <= 105 && sat <= 40) {
          family = 'earth';
          name = 'Olive';
        } else if (hue >= 200 && hue <= 240) {
          family = light <= 45 ? 'denim' : 'cool';
          name = light <= 45 ? 'Indigo / Blue' : 'Sky Blue';
        } else if (hue < 45 || hue >= 330) {
          family = light <= 35 ? 'jewel' : 'warm';
          name = light <= 35 ? 'Maroon / Wine' : 'Warm Red / Coral';
        } else if (hue >= 110 && hue <= 190) {
          family = light <= 35 ? 'jewel' : 'cool';
          name = 'Green / Teal';
        }

        resolve({ name, hex, family, hue, sat, light });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
