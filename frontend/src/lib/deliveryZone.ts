import { normalizeCategory, type Product } from '../types';

export type DeliverySpeedTab = 'quick' | 'normal';

export const QUICK_DELIVERY_MAX_KM = 20;

export interface CustomerDeliveryLocation {
  city?: string;
  postalCode?: string;
  lat?: number;
  lng?: number;
  hasCoords?: boolean;
}

export interface ProductDeliveryClassification {
  tab: DeliverySpeedTab;
  isNearCustomer: boolean;
  isQuickOnlyCategory: boolean;
  stockPincode: string;
  reason: string;
  badgeLabel: string;
  distanceKm?: number;
}

function normalizeCityName(city?: string | null): string {
  const c = (city || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (c === 'bangalore') return 'bengaluru';
  if (c === 'vizag') return 'visakhapatnam';
  if (c === 'mysore') return 'mysuru';
  if (c === 'new delhi') return 'delhi';
  if (c === 'gurgaon') return 'gurugram';
  if (c === 'bombay') return 'mumbai';
  if (c === 'madras') return 'chennai';
  if (c === 'calcutta') return 'kolkata';
  return c;
}

function cleanPin(pin?: string | null): string {
  return (pin || '').replace(/\s+/g, '').trim();
}

/**
 * Returns true for categories that must ONLY appear in Quick delivery (Groceries & Food).
 */
export function isQuickOnlyCategory(category?: string | null): boolean {
  const cat = normalizeCategory(category);
  return cat === 'Groceries & Essentials' || cat === 'Food & Restaurants';
}

/**
 * Returns the effective pincode where a product's stock is available,
 * preferring the explicit stockPincode and falling back to the seller's address pincode.
 */
export function getEffectiveStockPincode(product: Pick<Product, 'stockPincode' | 'sellerPostalCode'>): string {
  return cleanPin(product.stockPincode) || cleanPin(product.sellerPostalCode);
}

/**
 * Classifies a product into Quick Delivery ("Quick delivery available") or
 * Normal Delivery ("Normal delivery only available") based on stock pincode,
 * seller distance in km, and city matching.
 *
 * Groceries & Essentials and Food & Restaurants are always Quick Delivery only.
 */
export function classifyProductDeliveryTab(
  product: Pick<Product, 'stockPincode' | 'sellerPostalCode' | 'sellerCity' | 'category' | 'attributes'>,
  customer: CustomerDeliveryLocation,
  sellerDistanceKm?: number
): ProductDeliveryClassification {
  const quickOnly = isQuickOnlyCategory(product.category);
  const stockPin = getEffectiveStockPincode(product);
  const sellerPin = cleanPin(product.sellerPostalCode);
  const explicitStockOverride = Boolean(cleanPin(product.stockPincode) && cleanPin(product.stockPincode) !== sellerPin);
  const sellerCity = (product.sellerCity || '').trim();

  const buyerPin = cleanPin(customer.postalCode);
  const buyerCity = (customer.city || '').trim();
  const hasBuyerPin = buyerPin.length >= 3;
  const hasBuyerCity = buyerCity.length >= 2;
  const hasBuyerCoords = Boolean(customer.hasCoords && typeof sellerDistanceKm === 'number' && !Number.isNaN(sellerDistanceKm));

  const makeQuick = (reason: string, isNearCustomer: boolean, distanceKm?: number): ProductDeliveryClassification => ({
    tab: 'quick',
    isNearCustomer,
    isQuickOnlyCategory: quickOnly,
    stockPincode: stockPin,
    reason,
    badgeLabel: 'Quick delivery available',
    distanceKm,
  });

  const makeNormal = (reason: string, distanceKm?: number): ProductDeliveryClassification => {
    // Food & Groceries MUST remain in Quick delivery only.
    if (quickOnly) {
      return {
        tab: 'quick',
        isNearCustomer: false,
        isQuickOnlyCategory: true,
        stockPincode: stockPin,
        reason: stockPin ? `Quick delivery only · Stock PIN ${stockPin}` : 'Quick delivery only',
        badgeLabel: 'Quick delivery available',
        distanceKm,
      };
    }
    return {
      tab: 'normal',
      isNearCustomer: false,
      isQuickOnlyCategory: false,
      stockPincode: stockPin,
      reason,
      badgeLabel: 'Normal delivery only available',
      distanceKm,
    };
  };

  // Non-perishable products default to Normal Delivery unless the seller explicitly marks them Quick.
  const explicitDeliveryType = (product.attributes?.deliveryType || '').trim().toLowerCase();
  if (!quickOnly && explicitDeliveryType !== 'quick') {
    return makeNormal(
      explicitDeliveryType === 'normal'
        ? 'Normal delivery selected by seller'
        : 'Normal delivery (default)'
    );
  }

  // 1. Pincode comparison takes priority whenever stock PIN and customer PIN are known.
  if (hasBuyerPin && stockPin.length >= 3) {
    if (buyerPin.length === 6 && stockPin.length === 6 && buyerPin === stockPin) {
      return makeQuick(`Same PIN ${stockPin}`, true, explicitStockOverride ? undefined : sellerDistanceKm);
    }
    if (buyerPin.slice(0, 3) === stockPin.slice(0, 3)) {
      return makeQuick(`Nearby PIN ${stockPin}`, true, explicitStockOverride ? undefined : sellerDistanceKm);
    }
    if (!explicitStockOverride && hasBuyerCoords && (sellerDistanceKm as number) <= QUICK_DELIVERY_MAX_KM) {
      const km = sellerDistanceKm as number;
      return makeQuick(`${km.toFixed(1)} km away`, true, km);
    }
    return makeNormal(`Stock at PIN ${stockPin}`, explicitStockOverride ? undefined : sellerDistanceKm);
  }

  // 2. GPS distance check when stock is at the seller's store location.
  if (!explicitStockOverride && hasBuyerCoords) {
    const km = sellerDistanceKm as number;
    if (km <= QUICK_DELIVERY_MAX_KM) {
      return makeQuick(`${km.toFixed(1)} km away`, true, km);
    }
    return makeNormal(`${km.toFixed(1)} km away`, km);
  }

  // 3. City match fallback when pincodes/coords are unavailable.
  if (hasBuyerCity && sellerCity.length >= 2) {
    if (normalizeCityName(buyerCity) === normalizeCityName(sellerCity)) {
      return makeQuick(`Local stock in ${sellerCity}`, true);
    }
    return makeNormal(`Ships from ${sellerCity}`);
  }

  // 4. Customer location not set yet -> only quick-only categories stay in Quick; others default to Normal.
  if (quickOnly) {
    return makeQuick(
      stockPin ? `Stock PIN ${stockPin}` : 'Same-day Quick Delivery',
      false
    );
  }

  return makeNormal(stockPin ? `Stock PIN ${stockPin}` : 'Normal delivery (default)');
}
