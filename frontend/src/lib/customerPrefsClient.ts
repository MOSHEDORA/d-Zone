import { apiFetch } from './firebase';
import type { CartItem, Order, Product } from '../types';

export interface SavedAddress {
  addressId: string;
  userId?: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  default?: boolean;
  isDefault?: boolean;
  lastUsedAt?: string;
  updatedAt?: string;
}

export interface SavedCard {
  cardId: string;
  userId?: string;
  label: string;
  cardholderName: string;
  brand: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  default?: boolean;
  isDefault?: boolean;
  lastUsedAt?: string;
  updatedAt?: string;
}

export interface RecommendationsResult {
  ok: boolean;
  source: string;
  reason: string;
  products: Product[];
}

const LOCAL_VIEWS_KEY = 'dzone_recent_product_views_v1';
const LOCAL_ADDR_KEY = 'dzone_saved_addresses_v1';
const LOCAL_CARDS_KEY = 'dzone_saved_cards_v1';

export function isAddressDefault(a: SavedAddress): boolean {
  return Boolean(a.isDefault ?? a.default);
}

export function isCardDefault(c: SavedCard): boolean {
  return Boolean(c.isDefault ?? c.default);
}

export function detectCardBrand(cardNumber: string): string {
  const d = cardNumber.replace(/\D/g, '');
  if (d.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^(34|37)/.test(d)) return 'Amex';
  if (/^(60|65|81|82|508)/.test(d)) return 'RuPay';
  return 'Card';
}

export function extractMaskedCard(rawCardNumber: string): { brand: string; last4: string } {
  const d = rawCardNumber.replace(/\D/g, '');
  return {
    brand: detectCardBrand(d),
    last4: d.length >= 4 ? d.slice(-4) : '',
  };
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

// ---- Addresses ----

export async function fetchSavedAddresses(): Promise<SavedAddress[]> {
  try {
    const list = await apiFetch<SavedAddress[]>('/api/store/addresses');
    if (Array.isArray(list)) {
      writeLocalJson(LOCAL_ADDR_KEY, list);
      return list;
    }
  } catch {
    // Fallback to cached local addresses if offline or endpoint not yet deployed
  }
  return readLocalJson<SavedAddress[]>(LOCAL_ADDR_KEY, []);
}

export async function saveAddress(payload: {
  addressId?: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  isDefault?: boolean;
}): Promise<SavedAddress> {
  try {
    const saved = payload.addressId
      ? await apiFetch<SavedAddress>(`/api/store/addresses/${encodeURIComponent(payload.addressId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      : await apiFetch<SavedAddress>('/api/store/addresses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
    const cached = readLocalJson<SavedAddress[]>(LOCAL_ADDR_KEY, []);
    const next = [
      saved,
      ...cached
        .filter((a) => a.addressId !== saved.addressId)
        .map((a) => (saved.isDefault || saved.default ? { ...a, isDefault: false, default: false } : a)),
    ];
    writeLocalJson(LOCAL_ADDR_KEY, next);
    return saved;
  } catch {
    const cached = readLocalJson<SavedAddress[]>(LOCAL_ADDR_KEY, []);
    const now = new Date().toISOString();
    const id = payload.addressId || `addr_local_${Date.now()}`;
    const localSaved: SavedAddress = {
      addressId: id,
      label: payload.label || 'Home',
      recipientName: payload.recipientName,
      phone: payload.phone,
      addressLine: payload.addressLine,
      city: payload.city,
      postalCode: payload.postalCode,
      isDefault: payload.isDefault ?? cached.length === 0,
      lastUsedAt: now,
      updatedAt: now,
    };
    const next = [
      localSaved,
      ...cached
        .filter((a) => a.addressId !== id)
        .map((a) => (localSaved.isDefault ? { ...a, isDefault: false, default: false } : a)),
    ];
    writeLocalJson(LOCAL_ADDR_KEY, next);
    return localSaved;
  }
}

export async function deleteSavedAddress(addressId: string): Promise<void> {
  try {
    await apiFetch(`/api/store/addresses/${encodeURIComponent(addressId)}`, { method: 'DELETE' });
  } catch {
    // remove locally as well
  }
  const cached = readLocalJson<SavedAddress[]>(LOCAL_ADDR_KEY, []);
  writeLocalJson(
    LOCAL_ADDR_KEY,
    cached.filter((a) => a.addressId !== addressId)
  );
}

// ---- Bank Cards (MASKED ONLY — NEVER full PAN or CVV) ----

export async function fetchSavedCards(): Promise<SavedCard[]> {
  try {
    const list = await apiFetch<SavedCard[]>('/api/store/cards');
    if (Array.isArray(list)) {
      writeLocalJson(LOCAL_CARDS_KEY, list);
      return list;
    }
  } catch {
    // Fallback to cached local masked cards
  }
  return readLocalJson<SavedCard[]>(LOCAL_CARDS_KEY, []);
}

export async function saveCard(payload: {
  cardId?: string;
  label?: string;
  cardholderName: string;
  brand: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  isDefault?: boolean;
}): Promise<SavedCard> {
  const safePayload = {
    cardId: payload.cardId,
    label: (payload.label || `${payload.brand} ••${payload.last4}`).trim(),
    cardholderName: payload.cardholderName.trim(),
    brand: payload.brand || 'Card',
    last4: payload.last4.replace(/\D/g, '').slice(-4),
    expiryMonth: Math.max(1, Math.min(12, Math.floor(payload.expiryMonth || 12))),
    expiryYear: payload.expiryYear < 100 ? 2000 + payload.expiryYear : payload.expiryYear,
    isDefault: payload.isDefault,
  };
  try {
    const saved = safePayload.cardId
      ? await apiFetch<SavedCard>(`/api/store/cards/${encodeURIComponent(safePayload.cardId)}`, {
          method: 'PUT',
          body: JSON.stringify(safePayload),
        })
      : await apiFetch<SavedCard>('/api/store/cards', {
          method: 'POST',
          body: JSON.stringify(safePayload),
        });
    const cached = readLocalJson<SavedCard[]>(LOCAL_CARDS_KEY, []);
    const next = [
      saved,
      ...cached
        .filter((c) => c.cardId !== saved.cardId)
        .map((c) => (saved.isDefault || saved.default ? { ...c, isDefault: false, default: false } : c)),
    ];
    writeLocalJson(LOCAL_CARDS_KEY, next);
    return saved;
  } catch {
    const cached = readLocalJson<SavedCard[]>(LOCAL_CARDS_KEY, []);
    const now = new Date().toISOString();
    const id = safePayload.cardId || `card_local_${Date.now()}`;
    const localSaved: SavedCard = {
      cardId: id,
      label: safePayload.label,
      cardholderName: safePayload.cardholderName,
      brand: safePayload.brand,
      last4: safePayload.last4,
      expiryMonth: safePayload.expiryMonth,
      expiryYear: safePayload.expiryYear,
      isDefault: safePayload.isDefault ?? cached.length === 0,
      lastUsedAt: now,
      updatedAt: now,
    };
    const next = [
      localSaved,
      ...cached
        .filter((c) => c.cardId !== id)
        .map((c) => (localSaved.isDefault ? { ...c, isDefault: false, default: false } : c)),
    ];
    writeLocalJson(LOCAL_CARDS_KEY, next);
    return localSaved;
  }
}

export async function deleteSavedCard(cardId: string): Promise<void> {
  try {
    await apiFetch(`/api/store/cards/${encodeURIComponent(cardId)}`, { method: 'DELETE' });
  } catch {
    // remove locally as well
  }
  const cached = readLocalJson<SavedCard[]>(LOCAL_CARDS_KEY, []);
  writeLocalJson(
    LOCAL_CARDS_KEY,
    cached.filter((c) => c.cardId !== cardId)
  );
}

// ---- Product Views & Similar Products ----

export function readRecentViewedProductIds(): string[] {
  return readLocalJson<string[]>(LOCAL_VIEWS_KEY, []);
}

export function recordProductView(productId: string, isSignedIn = false): void {
  if (!productId) return;
  const prev = readRecentViewedProductIds().filter((id) => id !== productId);
  writeLocalJson(LOCAL_VIEWS_KEY, [productId, ...prev].slice(0, 40));
  if (isSignedIn) {
    void apiFetch('/api/store/product-views', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    }).catch(() => {});
  }
}

export async function fetchRecommendations(opts: {
  productId?: string;
  limit?: number;
}): Promise<RecommendationsResult | null> {
  const qs = new URLSearchParams();
  if (opts.productId) qs.set('productId', opts.productId);
  if (opts.limit) qs.set('limit', String(opts.limit));
  try {
    return await apiFetch<RecommendationsResult>(`/api/store/recommendations?${qs.toString()}`, {}, false);
  } catch {
    return null;
  }
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'your', 'new', 'set', 'pack', 'size',
  'men', 'women', 'kids', 'all', 'one', 'best', 'top', 'buy', 'free', 'cod',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function computeLocalSimilarProducts(params: {
  products: Product[];
  seed?: Product | null;
  orders?: Order[];
  cartItems?: CartItem[];
  viewedIds?: string[];
  limit?: number;
}): { reason: string; products: Product[] } {
  const { products, seed, orders = [], cartItems = [], viewedIds = [], limit = 8 } = params;
  const active = products.filter((p) => p.status === 'active');
  if (active.length === 0) return { reason: '', products: [] };
  const byId = new Map(active.map((p) => [p.productId, p]));

  const catW = new Map<string, number>();
  const subW = new Map<string, number>();
  const brandW = new Map<string, number>();
  const tokW = new Map<string, number>();
  const exclude = new Set<string>();
  const prices: number[] = [];

  const bump = (m: Map<string, number>, k: string | undefined, w: number) => {
    const key = (k || '').trim().toLowerCase();
    if (!key) return;
    m.set(key, (m.get(key) || 0) + w);
  };

  const addProd = (p: Product, w: number) => {
    bump(catW, p.category, w);
    bump(subW, p.subCategory, w);
    bump(brandW, p.brand, w);
    for (const tok of tokenize(`${p.title} ${p.subCategory || ''}`)) bump(tokW, tok, w * 0.5);
    if (p.price > 0) prices.push(p.price);
  };

  if (seed) {
    exclude.add(seed.productId);
    addProd(seed, 5);
  }
  for (const o of orders.slice(0, 15)) {
    if (!seed) exclude.add(o.productId);
    const p = byId.get(o.productId);
    if (p) addProd(p, seed ? 0.8 : 3.2);
    else for (const tok of tokenize(o.productTitle)) bump(tokW, tok, seed ? 0.4 : 1.5);
  }
  for (const ci of cartItems) {
    if (!seed) exclude.add(ci.productId);
    const p = byId.get(ci.productId);
    if (p) addProd(p, seed ? 0.6 : 2.6);
    else for (const tok of tokenize(ci.title)) bump(tokW, tok, seed ? 0.3 : 1.2);
  }
  for (const vid of viewedIds.slice(0, 20)) {
    const p = byId.get(vid);
    if (p) addProd(p, seed ? 0.4 : 1.4);
  }

  const hasSignal = Boolean(seed) || orders.length > 0 || cartItems.length > 0 || viewedIds.length > 0;
  const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;

  const scored = active
    .filter((p) => !exclude.has(p.productId))
    .map((p) => {
      let score = p.stock > 0 ? 2 : 0;
      if (hasSignal) {
        score += (catW.get((p.category || '').toLowerCase()) || 0) * 12;
        score += (subW.get((p.subCategory || '').toLowerCase()) || 0) * 18;
        score += (brandW.get((p.brand || '').toLowerCase()) || 0) * 9;
        for (const tok of tokenize(`${p.title} ${p.subCategory || ''}`)) {
          score += (tokW.get(tok) || 0) * 4.5;
        }
        if (avgPrice > 0 && p.price > 0) {
          const ratio = Math.abs(p.price - avgPrice) / avgPrice;
          if (ratio <= 0.35) score += 8;
          else if (ratio <= 0.65) score += 3.5;
        }
      }
      return { p, score };
    })
    .filter((x) => seed || !hasSignal || x.score > 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);

  const parts: string[] = [];
  if (orders.length > 0) parts.push('orders');
  if (cartItems.length > 0) parts.push('cart');
  if (viewedIds.length > 0) parts.push('views');
  return {
    reason: seed
      ? `Similar to ${seed.title}`
      : parts.length > 0
        ? `Based on your ${parts.join(', ')}`
        : 'Popular picks across D-Zone',
    products: scored,
  };
}
