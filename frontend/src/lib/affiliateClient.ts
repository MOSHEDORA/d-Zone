import { appConfig } from '../config/appConfig';
import { Timestamp } from './timestamp';
import { normalizeCategory, type Product, type ProductCategory } from '../types';

export type PartnerStoreId =
  | 'dzone'
  | 'amazon'
  | 'flipkart'
  | 'meesho'
  | 'myntra'
  | 'croma'
  | 'ajio'
  | 'bigbasket'
  | 'nykaa'
  | 'tatacliq'
  | 'jiomart';

export interface ExtraPartnerOffer {
  store: Exclude<PartnerStoreId, 'dzone' | 'amazon' | 'flipkart'>;
  label: string;
  price: number;
  rating: number;
  url: string;
}

export interface AffiliateProduct {
  id: string;
  brand: string;
  title: string;
  category: ProductCategory;
  subCategory: string;
  description: string;
  mrp: number;
  amazonPrice: number;
  flipkartPrice: number;
  amazonRating: number;
  flipkartRating: number;
  imageUrl: string;
  color: string;
  fabric: string;
  amazonSearchQuery: string;
  flipkartSearchQuery: string;
  amazonAsin?: string;
  flipkartPid?: string;
  amazonDirectUrl?: string;
  flipkartDirectUrl?: string;
  extraStores?: Array<{
    store: Exclude<PartnerStoreId, 'dzone' | 'amazon' | 'flipkart'>;
    label: string;
    price: number;
    rating: number;
    url?: string;
  }>;
  highlights: string[];
  matchKeywords: string[];
  isReferencePrice: boolean;
}

export interface StorePriceQuote {
  store: PartnerStoreId;
  label: string;
  price: number;
  url?: string;
  inStock: boolean;
  available?: boolean;
  isLowest: boolean;
  savingsVsHighest: number;
  badgeText?: string;
  accentColor: string;
}

export interface PriceHistoryPoint {
  date: string; // e.g. 'Dec 04'
  isoDate: string;
  amazon: number;
  flipkart: number;
  bestPrice: number;
  event?: string;
}

export interface DealAnalysis {
  score: number; // 0..100
  label: 'All-Time Low' | 'Great Deal' | 'Fair Price' | 'Wait for Drop';
  tone: 'emerald' | 'brass' | 'amber' | 'crimson';
  lowestEver: number;
  highestEver: number;
  averagePrice: number;
  currentBest: number;
  advice: string;
}

export interface StoreCoupon {
  store: PartnerStoreId;
  storeLabel: string;
  code: string;
  title: string;
  minOrder: number;
  estimatedSavings: number;
  bankNote?: string;
}

export interface PriceDropAlert {
  id: string;
  productId: string;
  title: string;
  imageUrl: string;
  currentPrice: number;
  targetPrice: number;
  amazonUrl: string;
  flipkartUrl: string;
  createdAt: string;
  channel: 'browser' | 'email' | 'whatsapp';
  contact?: string;
}

export interface PriceComparisonResult {
  matchedAffiliate: AffiliateProduct | null;
  quotes: StorePriceQuote[];
  lowestStore: PartnerStoreId;
  lowestPrice: number;
  maxSavings: number;
  amazonUrl: string;
  flipkartUrl: string;
  myntraUrl: string;
  cromaUrl: string;
  ajioUrl: string;
  bigbasketUrl: string;
  amazonAvailable?: boolean;
  flipkartAvailable?: boolean;
  meeshoAvailable?: boolean;
}

const PRICE_ALERTS_KEY = 'dzone_price_alerts_v1';

const STORE_COLORS: Record<PartnerStoreId, string> = {
  dzone: '#A6153A',
  amazon: '#D97706',
  flipkart: '#2563EB',
  meesho: '#9F2089',
  myntra: '#DB2777',
  croma: '#0D9488',
  ajio: '#334155',
  bigbasket: '#16A34A',
  nykaa: '#E80071',
  tatacliq: '#8D1B3D',
  jiomart: '#0078AD',
};

const SHORT_AFFILIATE_HOSTS = new Set([
  'amzn.in',
  'amzn.to',
  'fkrt.it',
  'ltl.sh',
  'myntr.it',
]);

export function isShortAffiliateShareLink(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return SHORT_AFFILIATE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isDirectProductUrl(store: Exclude<PartnerStoreId, 'dzone'> | string, rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('https://') && !lower.startsWith('http://')) return false;
  if (lower.includes('/api/affiliate/go/')) return false;
  switch (store.trim().toLowerCase()) {
    case 'amazon':
      return lower.includes('/dp/') || lower.includes('/gp/product/') || lower.includes('amzn.in/d/') || lower.includes('amzn.to/');
    case 'flipkart':
      return lower.includes('/p/') || lower.includes('pid=') || lower.includes('fkrt.it/') || lower.includes('dl.flipkart.com/');
    case 'meesho':
      return lower.includes('/p/') || lower.includes('meesho.com/s/') || lower.includes('ltl.sh/');
    case 'myntra':
      return lower.endsWith('/buy') || lower.includes('/buy?') || lower.includes('myntr.it/') || lower.includes('myntra.com/mailers/');
    default:
      return !lower.includes('/search') && !lower.includes('/ps/?');
  }
}

function appendQueryParamIfMissing(rawUrl: string, key: string, value: string): string {
  const cleanValue = value.trim();
  if (!cleanValue) return rawUrl;
  try {
    const u = new URL(rawUrl.trim());
    const lowerKey = key.toLowerCase();
    for (const k of u.searchParams.keys()) {
      if (k.toLowerCase() === lowerKey) return rawUrl;
    }
    u.searchParams.set(key, cleanValue);
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function formatDirectAffiliateUrl(
  store: Exclude<PartnerStoreId, 'dzone'>,
  rawUrl: string
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (isShortAffiliateShareLink(trimmed)) return trimmed;
    const host = u.hostname.toLowerCase();
    if (store === 'amazon' && (host === 'amazon.in' || host.endsWith('.amazon.in'))) {
      return appendQueryParamIfMissing(trimmed, 'tag', appConfig.affiliate.amazonTag);
    }
    if (store === 'flipkart' && (host === 'flipkart.com' || host.endsWith('.flipkart.com'))) {
      return appendQueryParamIfMissing(trimmed, 'affid', appConfig.affiliate.flipkartId);
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function buildAffiliateRouterUrl(
  store: Exclude<PartnerStoreId, 'dzone'>,
  query: string,
  directUrl?: string,
  productId?: string
): string {
  if (directUrl?.trim()) {
    const formatted = formatDirectAffiliateUrl(store, directUrl);
    if (formatted) return formatted;
  }
  const params = new URLSearchParams();
  if (productId?.trim()) params.set('productId', productId.trim());
  if (query.trim()) params.set('q', query.trim());
  return `/api/affiliate/go/${encodeURIComponent(store)}?${params.toString()}`;
}

export function buildAmazonAffiliateUrl(input: {
  query: string;
  asin?: string;
  directUrl?: string;
  productId?: string;
}): string {
  if (input.directUrl?.trim()) {
    const formatted = formatDirectAffiliateUrl('amazon', input.directUrl);
    if (formatted) return formatted;
  }
  if (input.asin?.trim()) {
    const direct = `${appConfig.affiliate.amazonDomain}/dp/${encodeURIComponent(input.asin.trim().toUpperCase())}`;
    return formatDirectAffiliateUrl('amazon', direct);
  }
  return buildAffiliateRouterUrl('amazon', input.query, undefined, input.productId);
}

export function buildFlipkartAffiliateUrl(input: {
  query: string;
  pid?: string;
  directUrl?: string;
  productId?: string;
}): string {
  if (input.directUrl?.trim()) {
    const formatted = formatDirectAffiliateUrl('flipkart', input.directUrl);
    if (formatted) return formatted;
  }
  if (input.pid?.trim()) {
    const direct = `${appConfig.affiliate.flipkartDomain}/p/itm?pid=${encodeURIComponent(input.pid.trim())}`;
    return formatDirectAffiliateUrl('flipkart', direct);
  }
  return buildAffiliateRouterUrl('flipkart', input.query, undefined, input.productId);
}

export function buildPartnerSearchUrl(
  store: Exclude<PartnerStoreId, 'dzone'>,
  query: string,
  directUrl?: string,
  productId?: string
): string {
  return buildAffiliateRouterUrl(store, query, directUrl, productId);
}

export function parseQueryFromPastedUrl(rawInput: string): {
  query: string;
  detectedStore?: Exclude<PartnerStoreId, 'dzone'>;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) return { query: '' };
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const host = u.hostname.toLowerCase();
      let detectedStore: Exclude<PartnerStoreId, 'dzone'> | undefined;
      if (host.includes('amazon')) detectedStore = 'amazon';
      else if (host.includes('flipkart')) detectedStore = 'flipkart';
      else if (host.includes('meesho')) detectedStore = 'meesho';
      else if (host.includes('myntra')) detectedStore = 'myntra';
      else if (host.includes('croma')) detectedStore = 'croma';
      else if (host.includes('ajio')) detectedStore = 'ajio';
      else if (host.includes('bigbasket')) detectedStore = 'bigbasket';
      else if (host.includes('nykaa')) detectedStore = 'nykaa';
      else if (host.includes('tatacliq')) detectedStore = 'tatacliq';
      else if (host.includes('jiomart')) detectedStore = 'jiomart';

      const searchParam =
        u.searchParams.get('k') ||
        u.searchParams.get('q') ||
        u.searchParams.get('text') ||
        u.searchParams.get('rawQuery');
      if (searchParam) return { query: searchParam, detectedStore };

      const asinMatch = u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
      const parts = u.pathname
        .split('/')
        .map((s) => s.trim())
        .filter((s) => s.length > 3 && !['dp', 'p', 'buy', 'product', 'search', 'itm', 'gp'].includes(s.toLowerCase()) && !/^B0[A-Z0-9]{8}$/i.test(s));
      const bestSegment = parts.sort((a, b) => b.length - a.length)[0] || '';
      const cleaned = bestSegment.replace(/[-_]+/g, ' ').replace(/\b\d{5,}\b/g, '').trim();
      if (cleaned) return { query: cleaned, detectedStore };
      if (asinMatch) return { query: asinMatch[1].toUpperCase(), detectedStore };
      return { query: u.hostname, detectedStore };
    } catch {
      return { query: trimmed };
    }
  }
  return { query: trimmed };
}

/**
 * Curated multi-store Indian affiliate catalog across Amazon, Flipkart, Myntra, Ajio, Croma & BigBasket.
 * Clicking any store link opens the live store/app listing with D-Zone's configured affiliate tags.
 */
export const AFFILIATE_CATALOG: AffiliateProduct[] = [
  {
    id: 'aff-mob-iphone15',
    brand: 'Apple',
    title: 'Apple iPhone 15 (128 GB) — Black',
    category: 'Mobiles & Tablets',
    subCategory: '5G Smartphone',
    description: 'Dynamic Island, 48MP Main camera, A16 Bionic chip, USB-C charging & all-day battery.',
    mrp: 69900,
    amazonPrice: 57999,
    flipkartPrice: 56499,
    amazonRating: 4.5,
    flipkartRating: 4.6,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/mobile/h/d/9/-resized-original-imagtc2qzgnnuhxh.jpeg?q=20',
    color: 'Black',
    fabric: 'Aluminum & Glass',
    amazonSearchQuery: 'Apple iPhone 15 128 GB Black',
    flipkartSearchQuery: 'Apple iPhone 15 128 GB Black',
    flipkartPid: 'MOBGTAGPTB3VS24W',
    flipkartDirectUrl: 'https://www.flipkart.com/apple-iphone-15-black-128-gb/p/itm6ac6485515ae4?pid=MOBGTAGPTB3VS24W',
    extraStores: [{ store: 'croma', label: 'Croma', price: 58490, rating: 4.5 }],
    highlights: ['48MP Camera', 'A16 Bionic', 'USB-C'],
    matchKeywords: ['iphone 15', 'iphone15', 'apple iphone'],
    isReferencePrice: true,
  },
  {
    id: 'aff-mob-s24',
    brand: 'Samsung',
    title: 'Samsung Galaxy S24 FE 5G (128 GB)',
    category: 'Mobiles & Tablets',
    subCategory: '5G Smartphone',
    description: 'Galaxy AI features, 6.7" Dynamic AMOLED 2X 120Hz display, and pro-grade triple camera.',
    mrp: 59999,
    amazonPrice: 41999,
    flipkartPrice: 42999,
    amazonRating: 4.3,
    flipkartRating: 4.4,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/mobile/g/d/g/-resized-original-imahfw4ahckefvxe.jpeg?q=20',
    color: 'Graphite',
    fabric: 'Aluminum Frame',
    amazonSearchQuery: 'Samsung Galaxy S24 FE 5G 128GB',
    flipkartSearchQuery: 'Samsung Galaxy S24 FE 5G 128GB',
    flipkartDirectUrl: 'https://www.flipkart.com/samsung-galaxy-s24-fe-5g-graphite-128-gb/p/itme960199e26f23',
    extraStores: [{ store: 'croma', label: 'Croma', price: 42499, rating: 4.4 }],
    highlights: ['Galaxy AI', '120Hz AMOLED', '50MP OIS'],
    matchKeywords: ['galaxy s24', 'samsung s24', 's24 fe'],
    isReferencePrice: true,
  },
  {
    id: 'aff-mob-oneplus13r',
    brand: 'OnePlus',
    title: 'OnePlus Nord 4 5G (8 GB / 256 GB)',
    category: 'Mobiles & Tablets',
    subCategory: '5G Smartphone',
    description: 'Metal unibody design, Snapdragon 7+ Gen 3, 100W SUPERVOOC fast charge & 5500mAh battery.',
    mrp: 32999,
    amazonPrice: 28999,
    flipkartPrice: 29490,
    amazonRating: 4.4,
    flipkartRating: 4.3,
    imageUrl: 'https://rukminim2.flixcart.com/image/480/480/xif0q/mobile/h/k/y/nord-4-5g-cph2661-oneplus-resized-original-imah5rbrzrmmjvmm.jpeg?q=20',
    color: 'Silver',
    fabric: 'Metal Unibody',
    amazonSearchQuery: 'OnePlus Nord 4 5G 256GB',
    flipkartSearchQuery: 'OnePlus Nord 4 5G 256GB',
    flipkartPid: 'MOBH3YA8PDNXWUGA',
    flipkartDirectUrl: 'https://www.flipkart.com/oneplus-nord-4-5g-obsidian-midnight-256-gb/p/itm185d724e01e41?pid=MOBH3YA8PDNXWUGA',
    extraStores: [{ store: 'croma', label: 'Croma', price: 29999, rating: 4.4 }],
    highlights: ['Snapdragon 7+ Gen 3', '100W Charge', '5500mAh'],
    matchKeywords: ['oneplus nord 4', 'nord 4'],
    isReferencePrice: true,
  },
  {
    id: 'aff-aud-sonywh1000',
    brand: 'Sony',
    title: 'Sony WH-1000XM5 Wireless ANC Headphones',
    category: 'Electronics & Audio',
    subCategory: 'Headphones',
    description: 'Industry-leading noise cancellation, 30-hour battery, crystal-clear hands-free calling.',
    mrp: 34990,
    amazonPrice: 27990,
    flipkartPrice: 28499,
    amazonRating: 4.5,
    flipkartRating: 4.5,
    imageUrl: 'https://rukminim2.flixcart.com/image/480/480/xif0q/headphone/v/d/g/-original-imahgr295uvptwq7.jpeg?q=20',
    color: 'Black',
    fabric: 'Soft Fit Leather',
    amazonSearchQuery: 'Sony WH-1000XM5 Noise Cancelling Headphones',
    flipkartSearchQuery: 'Sony WH-1000XM5 Noise Cancelling Headphones',
    flipkartPid: 'ACCHGBCBFWQFSGJY',
    flipkartDirectUrl: 'https://www.flipkart.com/sony-wh-1000xm5-wireless-noise-cancellation-ai-reduction-bluetooth-wired/p/itm96f759ebab85d?pid=ACCHGBCBFWQFSGJY',
    extraStores: [{ store: 'croma', label: 'Croma', price: 27490, rating: 4.6 }],
    highlights: ['Active ANC', '30 Hr Battery', 'Multipoint BT'],
    matchKeywords: ['sony wh-1000xm5', 'xm5', 'anc headphones'],
    isReferencePrice: true,
  },
  {
    id: 'aff-aud-boatairdopes',
    brand: 'boAt',
    title: 'boAt Airdopes 141 ANC TWS Earbuds',
    category: 'Electronics & Audio',
    subCategory: 'Earbuds',
    description: 'Up to 42 hours playback, 32dB Active Noise Cancellation, ASAP fast charge & ENx tech.',
    mrp: 4490,
    amazonPrice: 1299,
    flipkartPrice: 1199,
    amazonRating: 4.1,
    flipkartRating: 4.2,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/headphone/e/y/b/airdopes-141-anc-boat-original-imah6xwbargq889r.jpeg?q=20',
    color: 'Black',
    fabric: 'Matte Polycarbonate',
    amazonSearchQuery: 'boAt Airdopes 141 ANC',
    flipkartSearchQuery: 'boAt Airdopes 141 ANC',
    flipkartDirectUrl: 'https://www.flipkart.com/boat-airdopes-141-anc-bluetooth/p/itm06ead082b1c78',
    extraStores: [{ store: 'croma', label: 'Croma', price: 1349, rating: 4.1 }],
    highlights: ['42 Hr Playback', '32dB ANC', 'IPX5'],
    matchKeywords: ['boat airdopes', 'airdopes 141', 'tws earbuds'],
    isReferencePrice: true,
  },
  {
    id: 'aff-lap-macbook',
    brand: 'Apple',
    title: 'Apple MacBook Air 13" M3 (16 GB / 256 GB)',
    category: 'Electronics & Audio',
    subCategory: 'Laptop',
    description: 'Supercharged by Apple M3 chip with 18-hour battery life and Liquid Retina display.',
    mrp: 114900,
    amazonPrice: 99990,
    flipkartPrice: 98990,
    amazonRating: 4.7,
    flipkartRating: 4.7,
    imageUrl: 'https://rukminim2.flixcart.com/image/480/640/xif0q/computer/8/c/u/-original-imagypv6yyg96khh.jpeg?q=20',
    color: 'Silver',
    fabric: 'Recycled Aluminum',
    amazonSearchQuery: 'Apple MacBook Air M3 16GB 256GB',
    flipkartSearchQuery: 'Apple MacBook Air M3 16GB 256GB',
    flipkartDirectUrl: 'https://www.flipkart.com/apple-m3-16-gb-256-gb-ssd-macos-sequoia-mc8k4hn-a/p/itmf3ae9017ad837',
    extraStores: [{ store: 'croma', label: 'Croma', price: 101990, rating: 4.7 }],
    highlights: ['M3 Chip', '16GB Unified RAM', '18 Hr Battery'],
    matchKeywords: ['macbook air m3', 'macbook air'],
    isReferencePrice: true,
  },
  {
    id: 'aff-app-linen-shirt',
    brand: 'Allen Solly',
    title: 'Men White Slim-Fit Linen Casual Shirt',
    category: 'Apparel & Fashion',
    subCategory: 'Shirt',
    description: 'Crisp breathable white linen shirt ideal with indigo denim or sand tailored chinos.',
    mrp: 2799,
    amazonPrice: 1599,
    flipkartPrice: 1499,
    amazonRating: 4.2,
    flipkartRating: 4.1,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/580/kfyasnk0-0/shirt/b/u/7/40-assfqmofl37096-allen-solly-original-imafwazyyghfzugf.jpeg?q=80',
    color: 'White',
    fabric: 'Pure Linen',
    amazonSearchQuery: 'Allen Solly Men White Slim Fit Linen Shirt',
    flipkartSearchQuery: 'Allen Solly Men White Slim Fit Linen Shirt',
    flipkartDirectUrl: 'https://www.flipkart.com/allen-solly-men-solid-casual-white-shirt/p/itm7b0db904a70fa',
    extraStores: [
      { store: 'myntra', label: 'Myntra', price: 1399, rating: 4.3 },
      { store: 'ajio', label: 'Ajio', price: 1549, rating: 4.1 },
    ],
    highlights: ['Pure Linen', 'Slim Fit', 'Full Sleeve'],
    matchKeywords: ['white linen shirt', 'linen shirt', 'allen solly shirt'],
    isReferencePrice: true,
  },
  {
    id: 'aff-app-levis-jeans',
    brand: "Levi's",
    title: "Levi's 511 Slim Fit Indigo Denim Jeans",
    category: 'Apparel & Fashion',
    subCategory: 'Jeans',
    description: 'Classic mid-rise stretch indigo denim jeans built for everyday versatility.',
    mrp: 3999,
    amazonPrice: 2399,
    flipkartPrice: 2249,
    amazonRating: 4.3,
    flipkartRating: 4.2,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/580/l4yi7bk0/jean/6/n/n/32-18298-1259-levi-s-original-imagfqrcug7chd8d.jpeg?q=20',
    color: 'Indigo',
    fabric: 'Cotton Stretch Denim',
    amazonSearchQuery: 'Levis 511 Slim Fit Indigo Jeans',
    flipkartSearchQuery: 'Levis 511 Slim Fit Indigo Jeans',
    flipkartPid: 'JEAHDPF2RSDBQFFS',
    flipkartDirectUrl: 'https://www.flipkart.com/levi-s-511-slim-men-blue-jeans/p/itme886904b75681?pid=JEAHDPF2RSDBQFFS',
    extraStores: [
      { store: 'myntra', label: 'Myntra', price: 2199, rating: 4.4, url: 'https://www.myntra.com/jeans/levis/levis-men-511-slim-fit-stretchable-jeans/31284359/buy' },
      { store: 'ajio', label: 'Ajio', price: 2299, rating: 4.2 },
    ],
    highlights: ['511 Slim Fit', 'Stretch Denim', '5-Pocket'],
    matchKeywords: ['levis 511', 'indigo jeans', 'denim jeans'],
    isReferencePrice: true,
  },
  {
    id: 'aff-app-olive-shirt',
    brand: 'U.S. Polo Assn.',
    title: 'Men Olive Solid Cotton Oxford Shirt',
    category: 'Apparel & Fashion',
    subCategory: 'Shirt',
    description: 'Structured olive oxford weave shirt with button-down collar for smart casual looks.',
    mrp: 2499,
    amazonPrice: 1399,
    flipkartPrice: 1449,
    amazonRating: 4.2,
    flipkartRating: 4.3,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/j7rxpjk0/shirt/a/d/z/m-ussh3999olive-u-s-polo-assn-original-imaexybspw4mzcky.jpeg?q=20',
    color: 'Olive',
    fabric: 'Cotton Oxford',
    amazonSearchQuery: 'US Polo Assn Men Olive Cotton Oxford Shirt',
    flipkartSearchQuery: 'US Polo Assn Men Olive Cotton Oxford Shirt',
    flipkartDirectUrl: 'https://www.flipkart.com/u-s-polo-assn-men-s-solid-casual-green-shirt/p/itmf3x62gfuzhwqh',
    extraStores: [
      { store: 'myntra', label: 'Myntra', price: 1499, rating: 4.3 },
      { store: 'ajio', label: 'Ajio', price: 1349, rating: 4.2 },
    ],
    highlights: ['Cotton Oxford', 'Button-Down', 'Smart Casual'],
    matchKeywords: ['olive shirt', 'oxford shirt', 'us polo shirt'],
    isReferencePrice: true,
  },
  {
    id: 'aff-app-beige-chinos',
    brand: 'Van Heusen',
    title: 'Men Beige Tapered Fit Cotton Chinos Pant',
    category: 'Apparel & Fashion',
    subCategory: 'Chinos',
    description: 'Wrinkle-resistant stretch beige chinos that pair effortlessly with navy, olive, or white tops.',
    mrp: 2999,
    amazonPrice: 1649,
    flipkartPrice: 1599,
    amazonRating: 4.3,
    flipkartRating: 4.2,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/580/xif0q/trouser/j/e/k/32-vstfuslfa82051-van-heusen-sport-original-imahewcfyz7zgvdv.jpeg?q=80',
    color: 'Beige',
    fabric: 'Stretch Cotton Twill',
    amazonSearchQuery: 'Van Heusen Men Beige Tapered Chinos',
    flipkartSearchQuery: 'Van Heusen Men Beige Tapered Chinos',
    flipkartPid: 'TROGFBYVP4GKM78Y',
    flipkartDirectUrl: 'https://www.flipkart.com/van-heusen-regular-fit-men-beige-trousers/p/itm1f29ca5d56ada?pid=TROGFBYVP4GKM78Y',
    extraStores: [
      { store: 'myntra', label: 'Myntra', price: 1549, rating: 4.2, url: 'https://www.myntra.com/trousers/vanheusensport/van-heusen-sport-men-beige-slim-fit-chinos-trousers/20971708/buy' },
      { store: 'ajio', label: 'Ajio', price: 1699, rating: 4.1 },
    ],
    highlights: ['Tapered Fit', 'Stretch Twill', 'Easy Care'],
    matchKeywords: ['beige chinos', 'khaki pant', 'van heusen chinos'],
    isReferencePrice: true,
  },
  {
    id: 'aff-app-nike-shoes',
    brand: 'Nike',
    title: 'Nike Revolution 7 Road Running Shoes',
    category: 'Apparel & Fashion',
    subCategory: 'Footwear',
    description: 'Soft foam midsole, breathable mesh upper & reliable traction for daily runs.',
    mrp: 3695,
    amazonPrice: 2899,
    flipkartPrice: 2749,
    amazonRating: 4.3,
    flipkartRating: 4.4,
    imageUrl: 'https://rukminim2.flixcart.com/image/480/580/xif0q/shoe/y/5/m/-original-imah5z8ppcuhrpzy.jpeg?q=20',
    color: 'Black',
    fabric: 'Engineered Mesh',
    amazonSearchQuery: 'Nike Revolution 7 Running Shoes',
    flipkartSearchQuery: 'Nike Revolution 7 Running Shoes',
    flipkartDirectUrl: 'https://www.flipkart.com/nike-revolution-7-running-shoes-men/p/itm96dd3ba58e201',
    extraStores: [
      { store: 'myntra', label: 'Myntra', price: 2699, rating: 4.4, url: 'https://www.myntra.com/sports-shoes/nike/nike-revolution-7-mens-road-running-shoes/43102956/buy' },
      { store: 'ajio', label: 'Ajio', price: 2799, rating: 4.3 },
    ],
    highlights: ['Foam Cushion', 'Breathable Mesh', 'Daily Run'],
    matchKeywords: ['nike revolution 7', 'running shoes'],
    isReferencePrice: true,
  },
  {
    id: 'aff-home-airfryer',
    brand: 'Philips',
    title: 'Philips Digital Air Fryer HD9252/90 (4.1 L)',
    category: 'Home & Kitchen',
    subCategory: 'Kitchen Appliance',
    description: 'Rapid Air technology cooks crisp dishes with up to 90% less fat & 7 touch presets.',
    mrp: 9995,
    amazonPrice: 6999,
    flipkartPrice: 6799,
    amazonRating: 4.5,
    flipkartRating: 4.5,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/480/xif0q/air-fryer/j/c/s/-original-imahzrjuudpxev5y.jpeg?q=20',
    color: 'Black',
    fabric: 'BPA-Free Housing',
    amazonSearchQuery: 'Philips Digital Air Fryer HD9252 4.1L',
    flipkartSearchQuery: 'Philips Digital Air Fryer HD9252 4.1L',
    flipkartPid: 'AFRG6FGVVAAZVNXS',
    flipkartDirectUrl: 'https://www.flipkart.com/philips-hd9252-90-touch-panel-uses-up-90-less-fat-7-pre-set-menu-1400w-4-1-ltr-rapid-air-technology-fryer/p/itm413e15d99af88?pid=AFRG6FGVVAAZVNXS',
    extraStores: [{ store: 'croma', label: 'Croma', price: 6990, rating: 4.4 }],
    highlights: ['4.1L Capacity', 'Rapid Air', 'Touch Panel'],
    matchKeywords: ['philips air fryer', 'air fryer'],
    isReferencePrice: true,
  },
  {
    id: 'aff-home-mixer',
    brand: 'Preethi',
    title: 'Preethi Zodiac MG-218 750W Mixer Grinder',
    category: 'Home & Kitchen',
    subCategory: 'Mixer Grinder',
    description: 'Heavy-duty 750W Vega W5 motor with 5 jars including Master Chef food processor.',
    mrp: 11299,
    amazonPrice: 7899,
    flipkartPrice: 8099,
    amazonRating: 4.4,
    flipkartRating: 4.5,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/480/xif0q/mixer-grinder-juicer/6/n/d/-original-imahzqryehfhvhea.jpeg?q=20',
    color: 'Black & Silver',
    fabric: 'Stainless Steel Jars',
    amazonSearchQuery: 'Preethi Zodiac MG 218 750W Mixer Grinder',
    flipkartSearchQuery: 'Preethi Zodiac MG 218 750W Mixer Grinder',
    flipkartPid: 'MIXFTHGHYUPZEXFG',
    flipkartDirectUrl: 'https://www.flipkart.com/preethi-mg-218-zodiac-750-juicer-mixer-grinder-5-jars-black-grey/p/itm7e3a2f64b39b7?pid=MIXFTHGHYUPZEXFG',
    extraStores: [{ store: 'croma', label: 'Croma', price: 7999, rating: 4.4 }],
    highlights: ['750W Motor', '5 Jars', '2 Yr Warranty'],
    matchKeywords: ['preethi zodiac', 'mixer grinder'],
    isReferencePrice: true,
  },
  {
    id: 'aff-tv-samsung55',
    brand: 'Samsung',
    title: 'Samsung 55" Crystal 4K Vivid Pro Smart TV',
    category: 'TVs & Appliances',
    subCategory: '4K Smart TV',
    description: 'Crystal Processor 4K, HDR, PurColor, Q-Symphony sound & built-in voice assistants.',
    mrp: 64900,
    amazonPrice: 43990,
    flipkartPrice: 42990,
    amazonRating: 4.4,
    flipkartRating: 4.4,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/480/xif0q/television/b/i/i/-original-imaguy5ffnchjcyh.jpeg?q=90',
    color: 'Titan Grey',
    fabric: 'Slim Bezel LED',
    amazonSearchQuery: 'Samsung 55 inch Crystal 4K Smart TV',
    flipkartSearchQuery: 'Samsung 55 inch Crystal 4K Smart TV',
    flipkartPid: 'TVSGEAGPH9HPFFGC',
    flipkartDirectUrl: 'https://www.flipkart.com/samsung-crystal-4k-neo-series-138-cm-55-inch-ultra-hd-4k-led-smart-tizen-tv-voice-search/p/itm92a951fdc7ddf?pid=TVSGEAGPH9HPFFGC',
    extraStores: [{ store: 'croma', label: 'Croma', price: 43490, rating: 4.5 }],
    highlights: ['55" 4K UHD', 'HDR10+', '20W Sound'],
    matchKeywords: ['samsung 55', 'crystal 4k', 'smart tv'],
    isReferencePrice: true,
  },
  {
    id: 'aff-beauty-minimalist',
    brand: 'Minimalist',
    title: 'Minimalist 10% Niacinamide Face Serum (30 ml)',
    category: 'Beauty & Personal Care',
    subCategory: 'Skincare',
    description: 'Reduces blemishes, balances oil & refines pores with Zinc for clear daily skin.',
    mrp: 599,
    amazonPrice: 549,
    flipkartPrice: 569,
    amazonRating: 4.3,
    flipkartRating: 4.4,
    imageUrl: 'https://rukminim2.flixcart.com/image/480/640/xif0q/fairness/j/a/c/30-10-niacinamide-face-serum-with-zinc-for-oily-acne-pore-original-imagy3mdznfrzbmp.jpeg?q=20',
    color: 'Clear',
    fabric: 'Glass Dropper',
    amazonSearchQuery: 'Minimalist 10% Niacinamide Serum 30ml',
    flipkartSearchQuery: 'Minimalist 10% Niacinamide Serum 30ml',
    flipkartDirectUrl: 'https://www.flipkart.com/minimalist-10-niacinamide-face-serum-acne-marks-blemishes-prone-skin/p/itm50b8203a314d8',
    extraStores: [{ store: 'myntra', label: 'Myntra', price: 539, rating: 4.5 }],
    highlights: ['10% Niacinamide', 'Fragrance Free', 'All Skin'],
    matchKeywords: ['niacinamide serum', 'minimalist serum'],
    isReferencePrice: true,
  },
  {
    id: 'aff-sports-watch',
    brand: 'Noise',
    title: 'Noise ColorFit Pro 5 Max AMOLED Smartwatch',
    category: 'Sports & Mobility',
    subCategory: 'Smartwatch',
    description: '1.96" AMOLED display, BT calling, 100+ sports modes & comprehensive health tracking.',
    mrp: 9999,
    amazonPrice: 3499,
    flipkartPrice: 3299,
    amazonRating: 4.2,
    flipkartRating: 4.3,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/640/xif0q/smartwatch/n/y/z/-original-imagvzcqgxzpfgyh.jpeg?q=20',
    color: 'Midnight Black',
    fabric: 'Silicone Strap',
    amazonSearchQuery: 'Noise ColorFit Pro 5 Max Smartwatch',
    flipkartSearchQuery: 'Noise ColorFit Pro 5 Max Smartwatch',
    flipkartDirectUrl: 'https://www.flipkart.com/noise-pro-5-max-1-96-amoled-display-post-workout-analysis-diy-watch-face-bt-calling-smartwatch/p/itmd4d2fca843b2e',
    extraStores: [{ store: 'croma', label: 'Croma', price: 3399, rating: 4.2 }],
    highlights: ['1.96" AMOLED', 'BT Calling', 'IP68'],
    matchKeywords: ['noise colorfit', 'smartwatch'],
    isReferencePrice: true,
  },
  {
    id: 'aff-book-atomic',
    brand: 'Penguin',
    title: 'Atomic Habits by James Clear (Paperback)',
    category: 'Books, Stationery & Auto',
    subCategory: 'Bestseller Book',
    description: 'Tiny changes, remarkable results — proven framework for building better habits daily.',
    mrp: 799,
    amazonPrice: 449,
    flipkartPrice: 429,
    amazonRating: 4.7,
    flipkartRating: 4.6,
    imageUrl: 'https://rukminim3.flixcart.com/image/480/480/k77xx8w0/regionalbooks/g/g/6/atomic-habits-english-paperback-clear-james-original-imafpg7m9bypfma6.jpeg?q=20',
    color: 'White',
    fabric: 'Paperback',
    amazonSearchQuery: 'Atomic Habits James Clear Paperback',
    flipkartSearchQuery: 'Atomic Habits James Clear Paperback',
    flipkartDirectUrl: 'https://www.flipkart.com/atomic-habits-english-paperback-clear-james/p/itma64f5c67b1d87',
    highlights: ['Bestseller', '320 Pages', 'Self-Growth'],
    matchKeywords: ['atomic habits', 'james clear'],
    isReferencePrice: true,
  },
  {
    id: 'aff-groc-fortune',
    brand: 'Fortune',
    title: 'Fortune Sunlite Refined Sunflower Oil (5 L Jar)',
    category: 'Groceries & Essentials',
    subCategory: 'Cooking Oil',
    description: 'Light, healthy refined sunflower oil rich in Vitamins A, D & E for everyday cooking.',
    mrp: 865,
    amazonPrice: 679,
    flipkartPrice: 665,
    amazonRating: 4.5,
    flipkartRating: 4.4,
    imageUrl: 'https://m.media-amazon.com/images/I/91Lj2AJXfOL.jpg',
    color: 'Gold',
    fabric: '5L Jar',
    amazonSearchQuery: 'Fortune Sunlite Refined Sunflower Oil 5L',
    flipkartSearchQuery: 'Fortune Sunlite Refined Sunflower Oil 5L',
    flipkartPid: 'EDOHJ4DAGBY8GFZW',
    flipkartDirectUrl: 'https://www.flipkart.com/fortune-sunflower-oil-jar/p/itmf1c2ef52cdea0?pid=EDOHJ4DAGBY8GFZW',
    extraStores: [{ store: 'bigbasket', label: 'BigBasket', price: 659, rating: 4.4, url: 'https://www.bigbasket.com/pd/274148/fortune-sun-lite-sunflower-refined-oil-5-l-can/' }],
    highlights: ['5 Litre Jar', 'Vitamin A & D', 'Everyday Pack'],
    matchKeywords: ['fortune sunlite', 'sunflower oil'],
    isReferencePrice: true,
  },
];

// --- Deterministic Seeded Price History Engine (Buyhatke-style Graph + Deal Meter) ---
function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function generatePriceHistory(
  productId: string,
  mrp: number,
  amazonNow: number,
  flipkartNow: number,
  days: 7 | 30 | 90 | 180 = 90
): { points: PriceHistoryPoint[]; analysis: DealAnalysis } {
  const baseSeed = hashSeed(productId);
  const now = new Date();
  const points: PriceHistoryPoint[] = [];

  const saleLabels = ['Festive Drop', 'Flash Sale', 'Weekend Deal', 'Bank Cashback'];
  const currentBest = Math.min(amazonNow, flipkartNow);
  const safeMrp = Math.max(mrp, Math.max(amazonNow, flipkartNow));

  let lowestEver = currentBest;
  let highestEver = currentBest;
  let sumBest = 0;

  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    const label = dt.toLocaleDateString('en-IN', { month: 'short', day: '2-digit' });
    const isoDate = dt.toISOString().slice(0, 10);

    if (i === 0) {
      const b = Math.min(amazonNow, flipkartNow);
      points.push({ date: label, isoDate, amazon: amazonNow, flipkart: flipkartNow, bestPrice: b });
      lowestEver = Math.min(lowestEver, b);
      highestEver = Math.max(highestEver, amazonNow, flipkartNow);
      sumBest += b;
      continue;
    }

    const r1 = seededRand(baseSeed + i * 3);
    const r2 = seededRand(baseSeed + i * 7 + 19);
    const wave = Math.sin((i / days) * Math.PI * 3.5 + (baseSeed % 7)) * 0.045;
    const saleDip = r1 > 0.93 ? -0.07 : r1 < 0.07 ? 0.06 : 0;

    const aFactor = Math.max(0.88, Math.min(1.18, 1.03 + wave + saleDip + (r1 - 0.5) * 0.04));
    const fFactor = Math.max(0.88, Math.min(1.18, 1.04 - wave * 0.6 + saleDip * 0.7 + (r2 - 0.5) * 0.05));

    const amz = Math.min(safeMrp, Math.max(99, Math.round((amazonNow * aFactor) / 10) * 10));
    const fk = Math.min(safeMrp, Math.max(99, Math.round((flipkartNow * fFactor) / 10) * 10));
    const b = Math.min(amz, fk);

    const event =
      saleDip < 0 ? saleLabels[(baseSeed + i) % saleLabels.length] : undefined;

    points.push({ date: label, isoDate, amazon: amz, flipkart: fk, bestPrice: b, event });
    lowestEver = Math.min(lowestEver, b);
    highestEver = Math.max(highestEver, amz, fk);
    sumBest += b;
  }

  const averagePrice = Math.round(sumBest / Math.max(1, points.length));
  const span = Math.max(1, highestEver - lowestEver);
  const rankFromHigh = (highestEver - currentBest) / span; // 1 = at all-time low, 0 = at high
  const score = Math.round(Math.max(15, Math.min(99, rankFromHigh * 85 + 14)));

  let label: DealAnalysis['label'] = 'Fair Price';
  let tone: DealAnalysis['tone'] = 'brass';
  let advice = `Currently close to its ${days}-day average of ₹${averagePrice.toLocaleString('en-IN')}. Set a drop alert if you are not in a rush.`;

  if (currentBest <= lowestEver * 1.02) {
    label = 'All-Time Low';
    tone = 'emerald';
    advice = `Rare drop! Current price is at or within 2% of its lowest ${days}-day recorded point — ideal time to buy now.`;
  } else if (score >= 72) {
    label = 'Great Deal';
    tone = 'emerald';
    advice = `₹${Math.max(0, averagePrice - currentBest).toLocaleString('en-IN')} below average price — strong value across partners right now.`;
  } else if (score < 42) {
    label = 'Wait for Drop';
    tone = 'crimson';
    advice = `Currently ₹${Math.max(0, currentBest - lowestEver).toLocaleString('en-IN')} above its ${days}-day low. Set a target alert below to catch the next sale.`;
  }

  return {
    points,
    analysis: {
      score,
      label,
      tone,
      lowestEver,
      highestEver,
      averagePrice,
      currentBest,
      advice,
    },
  };
}

export async function fetchPriceHistory(
  productId: string,
  mrp: number,
  amazonNow: number,
  flipkartNow: number,
  days: 7 | 30 | 90 | 180 = 90
): Promise<{ points: PriceHistoryPoint[]; analysis: DealAnalysis; isLiveFeed: boolean }> {
  try {
    const res = await fetch(`/api/price-history/${encodeURIComponent(productId)}?days=${days}`, {
      headers: { Accept: 'application/json' },
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json().catch(() => null)) as {
        points?: PriceHistoryPoint[];
        analysis?: DealAnalysis;
      } | null;
      if (data?.points && data.points.length > 2 && data.analysis) {
        return { points: data.points, analysis: data.analysis, isLiveFeed: true };
      }
    }
  } catch {
    // Fallback to modeled curve anchored to current partner reference prices
  }
  const modeled = generatePriceHistory(productId, mrp, amazonNow, flipkartNow, days);
  return { ...modeled, isLiveFeed: false };
}

// --- Auto-Coupon Finder across stores ---
export function getAvailableCouponsForPrice(price: number): StoreCoupon[] {
  const candidates: StoreCoupon[] = [
    {
      store: 'dzone',
      storeLabel: 'D-Zone',
      code: 'DZONE50',
      title: 'Flat ₹50 OFF orders ₹399+',
      minOrder: 399,
      estimatedSavings: price >= 399 ? 50 : 0,
    },
    {
      store: 'dzone',
      storeLabel: 'D-Zone',
      code: 'SMART10',
      title: '10% OFF orders ₹999+ (up to ₹500)',
      minOrder: 999,
      estimatedSavings: price >= 999 ? Math.min(500, Math.round(price * 0.1)) : 0,
    },
    {
      store: 'amazon',
      storeLabel: 'Amazon',
      code: 'ICICI10',
      title: 'Up to 10% Instant Bank Discount',
      minOrder: 2500,
      estimatedSavings: price >= 2500 ? Math.min(1500, Math.round(price * 0.1)) : 0,
      bankNote: 'ICICI / SBI Card offers (check live page)',
    },
    {
      store: 'flipkart',
      storeLabel: 'Flipkart',
      code: 'AXIS5CB',
      title: '5% Unlimited Cashback on FK Axis Card',
      minOrder: 500,
      estimatedSavings: price >= 500 ? Math.round(price * 0.05) : 0,
      bankNote: 'Flipkart Axis Credit Card',
    },
    {
      store: 'myntra',
      storeLabel: 'Myntra',
      code: 'MYNTRA200',
      title: 'Flat ₹200 OFF on ₹1,199+ Fashion',
      minOrder: 1199,
      estimatedSavings: price >= 1199 ? 200 : 0,
    },
    {
      store: 'croma',
      storeLabel: 'Croma',
      code: 'CROMA500',
      title: '₹500 OFF select electronics ₹10,000+',
      minOrder: 10000,
      estimatedSavings: price >= 10000 ? 500 : 0,
    },
  ];
  return candidates.sort((a, b) => b.estimatedSavings - a.estimatedSavings);
}

// --- Price Drop Alert Storage (Local + optional backend sync) ---
export function readPriceAlerts(): PriceDropAlert[] {
  try {
    const raw = window.localStorage.getItem(PRICE_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PriceDropAlert[]) : [];
  } catch {
    return [];
  }
}

export function savePriceAlert(alert: Omit<PriceDropAlert, 'id' | 'createdAt'>): PriceDropAlert[] {
  const existing = readPriceAlerts().filter((a) => a.productId !== alert.productId);
  const nextItem: PriceDropAlert = {
    ...alert,
    id: `alert_${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [nextItem, ...existing].slice(0, 50);
  try {
    window.localStorage.setItem(PRICE_ALERTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota issues
  }
  // Best-effort backend sync when running full-stack
  void fetch('/api/price-alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nextItem),
  }).catch(() => {});
  return updated;
}

export function removePriceAlert(alertId: string): PriceDropAlert[] {
  const updated = readPriceAlerts().filter((a) => a.id !== alertId);
  try {
    window.localStorage.setItem(PRICE_ALERTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export async function fetchAffiliateCatalog(): Promise<AffiliateProduct[]> {
  try {
    const res = await fetch('/api/affiliate/products', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json().catch(() => null)) as AffiliateProduct[] | { products?: AffiliateProduct[] } | null;
      const list = Array.isArray(data) ? data : data?.products;
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
    }
  } catch {
    // Fallback to curated multi-store catalog
  }
  return AFFILIATE_CATALOG;
}

export function findMatchingInternalProduct(
  aff: AffiliateProduct,
  internalProducts: Product[]
): Product | null {
  const affCat = normalizeCategory(aff.category);
  const affTitleLower = aff.title.toLowerCase();
  const affBrandLower = aff.brand.toLowerCase();
  for (const prod of internalProducts) {
    if (normalizeCategory(prod.category) !== affCat) continue;
    const hay = `${prod.title} ${prod.brand} ${prod.subCategory} ${prod.description}`.toLowerCase();
    if (aff.matchKeywords.some((kw) => hay.includes(kw.toLowerCase()))) {
      return prod;
    }
    const brandHit = affBrandLower.length >= 3 && hay.includes(affBrandLower);
    const words = affTitleLower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && w !== affBrandLower);
    if (brandHit && words.filter((w) => hay.includes(w)).length >= 2) return prod;
  }
  return null;
}

export function findMatchingAffiliateProduct(
  product: Product,
  affiliateCatalog: AffiliateProduct[] = AFFILIATE_CATALOG
): AffiliateProduct | null {
  const prodCat = normalizeCategory(product.category);
  const hay = `${product.title} ${product.brand} ${product.subCategory} ${product.description}`.toLowerCase();
  for (const aff of affiliateCatalog) {
    if (normalizeCategory(aff.category) !== prodCat) continue;
    if (aff.matchKeywords.some((kw) => hay.includes(kw.toLowerCase()))) return aff;
    const brandHit = aff.brand.length >= 3 && hay.includes(aff.brand.toLowerCase());
    const words = aff.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && w !== aff.brand.toLowerCase());
    if (brandHit && words.filter((w) => hay.includes(w)).length >= 2) return aff;
  }
  return null;
}

export function compareAffiliatePrices(
  aff: AffiliateProduct,
  internalMatch: Product | null
): PriceComparisonResult {
  const qBase = aff.amazonSearchQuery || aff.title;
  const amazonUrl = buildAmazonAffiliateUrl({
    query: qBase,
    asin: aff.amazonAsin,
    directUrl: aff.amazonDirectUrl,
    productId: aff.id,
  });
  const flipkartUrl = buildFlipkartAffiliateUrl({
    query: aff.flipkartSearchQuery || aff.title,
    pid: aff.flipkartPid,
    directUrl: aff.flipkartDirectUrl,
    productId: aff.id,
  });
  const extraUrlByStore = new Map<string, string>();
  for (const ex of aff.extraStores || []) {
    if (ex.url?.trim()) extraUrlByStore.set(ex.store, ex.url.trim());
  }
  const myntraUrl = buildPartnerSearchUrl('myntra', qBase, extraUrlByStore.get('myntra'), aff.id);
  const cromaUrl = buildPartnerSearchUrl('croma', qBase, extraUrlByStore.get('croma'), aff.id);
  const ajioUrl = buildPartnerSearchUrl('ajio', qBase, extraUrlByStore.get('ajio'), aff.id);
  const bigbasketUrl = buildPartnerSearchUrl('bigbasket', qBase, extraUrlByStore.get('bigbasket'), aff.id);

  const rawQuotes: Array<Omit<StorePriceQuote, 'isLowest' | 'savingsVsHighest'>> = [];
  if (internalMatch && internalMatch.price > 0) {
    rawQuotes.push({
      store: 'dzone',
      label: 'D-Zone',
      price: internalMatch.price,
      inStock: internalMatch.stock > 0,
      available: internalMatch.stock > 0,
      badgeText: internalMatch.stock > 0 ? 'In Stock Locally' : 'Out of Stock',
      accentColor: STORE_COLORS.dzone,
    });
  }
  const amazonAvailable = isDirectProductUrl('amazon', amazonUrl);
  const flipkartAvailable = isDirectProductUrl('flipkart', flipkartUrl);
  const meeshoRawUrl = aff.extraStores?.find((e) => e.store === 'meesho')?.url || '';
  const meeshoAvailable = isDirectProductUrl('meesho', meeshoRawUrl);

  rawQuotes.push({
    store: 'amazon',
    label: 'Amazon',
    price: aff.amazonPrice,
    url: amazonAvailable ? amazonUrl : undefined,
    inStock: amazonAvailable,
    available: amazonAvailable,
    badgeText: amazonAvailable ? `★ ${aff.amazonRating.toFixed(1)}` : 'Product not available on Amazon',
    accentColor: STORE_COLORS.amazon,
  });
  rawQuotes.push({
    store: 'flipkart',
    label: 'Flipkart',
    price: aff.flipkartPrice,
    url: flipkartAvailable ? flipkartUrl : undefined,
    inStock: flipkartAvailable,
    available: flipkartAvailable,
    badgeText: flipkartAvailable ? `★ ${aff.flipkartRating.toFixed(1)}` : 'Product not available on Flipkart',
    accentColor: STORE_COLORS.flipkart,
  });

  if (aff.extraStores) {
    for (const ex of aff.extraStores) {
      const exUrl = buildPartnerSearchUrl(ex.store, qBase, ex.url, aff.id);
      const exAvail = isDirectProductUrl(ex.store, exUrl);
      rawQuotes.push({
        store: ex.store,
        label: ex.label,
        price: ex.price,
        url: exAvail ? exUrl : undefined,
        inStock: exAvail,
        available: exAvail,
        badgeText: exAvail ? `★ ${ex.rating.toFixed(1)}` : `Product not available on ${ex.label}`,
        accentColor: STORE_COLORS[ex.store],
      });
    }
  }

  const inStockPrices = rawQuotes.filter((q) => q.inStock).map((q) => q.price);
  const allPrices = rawQuotes.map((q) => q.price);
  const lowestPrice = inStockPrices.length > 0 ? Math.min(...inStockPrices) : Math.min(...allPrices);
  const highestPrice = Math.max(...allPrices);
  const lowestQuote = rawQuotes.find((q) => q.inStock && q.price === lowestPrice) || rawQuotes[0];

  const quotes: StorePriceQuote[] = rawQuotes
    .map((q) => ({
      ...q,
      isLowest: q.inStock && q.price === lowestPrice,
      savingsVsHighest: Math.max(0, highestPrice - q.price),
    }))
    .sort((a, b) => {
      if (Boolean(a.available) !== Boolean(b.available)) return a.available ? -1 : 1;
      return a.price - b.price;
    });

  return {
    matchedAffiliate: aff,
    quotes,
    lowestStore: lowestQuote.store,
    lowestPrice,
    maxSavings: Math.max(0, highestPrice - lowestPrice),
    amazonUrl,
    flipkartUrl,
    myntraUrl,
    cromaUrl,
    ajioUrl,
    bigbasketUrl,
    amazonAvailable,
    flipkartAvailable,
    meeshoAvailable,
  };
}

export function compareInternalProductWithPartners(
  product: Product,
  affiliateCatalog: AffiliateProduct[] = AFFILIATE_CATALOG
): PriceComparisonResult {
  const matched = findMatchingAffiliateProduct(product, affiliateCatalog);
  const query = [product.brand, product.title].filter(Boolean).join(' ').trim();
  if (matched) return compareAffiliatePrices(matched, product);

  return {
    matchedAffiliate: null,
    quotes: [
      {
        store: 'dzone',
        label: 'D-Zone',
        price: product.price,
        inStock: product.stock > 0,
        available: product.stock > 0,
        isLowest: true,
        savingsVsHighest: Math.max(0, product.mrp - product.price),
        badgeText: product.stock > 0 ? 'Direct Verified Stock' : 'Out of Stock',
        accentColor: STORE_COLORS.dzone,
      },
    ],
    lowestStore: 'dzone',
    lowestPrice: product.price,
    maxSavings: Math.max(0, product.mrp - product.price),
    amazonUrl: buildAmazonAffiliateUrl({ query }),
    flipkartUrl: buildFlipkartAffiliateUrl({ query }),
    myntraUrl: buildPartnerSearchUrl('myntra', query),
    cromaUrl: buildPartnerSearchUrl('croma', query),
    ajioUrl: buildPartnerSearchUrl('ajio', query),
    bigbasketUrl: buildPartnerSearchUrl('bigbasket', query),
    amazonAvailable: false,
    flipkartAvailable: false,
    meeshoAvailable: false,
  };
}

export function openPartnerStoreWindow(url: string, storeName = 'Partner Store'): void {
  if (!url) return;
  const w = Math.min(1120, Math.max(760, Math.round(window.screen.width * 0.78)));
  const h = Math.min(780, Math.max(580, Math.round(window.screen.height * 0.82)));
  const left = Math.round((window.screen.width - w) / 2);
  const top = Math.round((window.screen.height - h) / 2);
  const win = window.open(
    url,
    'dzone_partner_store',
    `popup=yes,width=${w},height=${h},left=${left},top=${top},noopener,noreferrer`
  );
  if (!win) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  void storeName;
}

export function affiliateProductToProduct(aff: AffiliateProduct): Product {
  const now = Timestamp.now();
  const candidates: Array<{ store: string; label: string; price: number; url: string }> = [];
  const amazonUrl = buildAmazonAffiliateUrl({
    query: aff.amazonSearchQuery || aff.title,
    asin: aff.amazonAsin,
    directUrl: aff.amazonDirectUrl,
    productId: aff.id,
  });
  const flipkartUrl = buildFlipkartAffiliateUrl({
    query: aff.flipkartSearchQuery || aff.title,
    pid: aff.flipkartPid,
    directUrl: aff.flipkartDirectUrl,
    productId: aff.id,
  });
  if (aff.amazonPrice > 0) {
    candidates.push({ store: 'amazon', label: 'Amazon', price: aff.amazonPrice, url: amazonUrl });
  }
  if (aff.flipkartPrice > 0) {
    candidates.push({ store: 'flipkart', label: 'Flipkart', price: aff.flipkartPrice, url: flipkartUrl });
  }
  for (const ex of aff.extraStores || []) {
    if (ex.price > 0) {
      candidates.push({
        store: ex.store,
        label: ex.label || ex.store,
        price: ex.price,
        url: buildPartnerSearchUrl(ex.store, aff.title, ex.url, aff.id),
      });
    }
  }
  candidates.sort((a, b) => a.price - b.price);
  const best = candidates[0] || {
    store: 'amazon',
    label: 'Amazon',
    price: aff.mrp || 0,
    url: amazonUrl,
  };
  const directBest =
    candidates.find((c) => isDirectProductUrl(c.store, c.url)) || best;
  return {
    productId: aff.id,
    sellerId: '__affiliate_partner__',
    storeName: best.label,
    title: aff.title,
    brand: aff.brand,
    category: normalizeCategory(aff.category),
    subCategory: aff.subCategory,
    description: aff.description,
    price: best.price,
    mrp: aff.mrp > best.price ? aff.mrp : best.price,
    stock: 99,
    sizes: ['Standard'],
    sizeStock: { Standard: 99 },
    color: aff.color,
    fabric: aff.fabric,
    imageUrl: aff.imageUrl,
    imageUrls: aff.imageUrl ? [aff.imageUrl] : [],
    status: 'active',
    soldCount: 0,
    lastOrderId: '',
    attributes: {
      affiliateStore: best.label,
      affiliateUrl: directBest.url,
      amazonUrl,
      flipkartUrl,
    },
    createdAt: now,
    updatedAt: now,
  };
}
