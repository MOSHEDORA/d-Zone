import { getDeliveryPromise, type Product } from '../types';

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
 * Returns the effective pincode where a product's stock is available,
 * preferring the explicit stockPincode and falling back to the seller's address pincode.
 */
export function getEffectiveStockPincode(product: Pick<Product, 'stockPincode' | 'sellerPostalCode'>): string {
  return cleanPin(product.stockPincode) || cleanPin(product.sellerPostalCode);
}

/**
 * Classifies a product into Quick Delivery (near the customer) or Normal Delivery
 * based on stock pincode, seller distance in km, and city matching.
 *
 * When the customer has not set any location yet, hyperlocal same-day categories
 * default to Quick Delivery while multi-day categories default to Normal Delivery.
 */
export function classifyProductDeliveryTab(
  product: Pick<Product, 'stockPincode' | 'sellerPostalCode' | 'sellerCity' | 'category' | 'attributes'>,
  customer: CustomerDeliveryLocation,
  sellerDistanceKm?: number
): ProductDeliveryClassification {
  const stockPin = getEffectiveStockPincode(product);
  const sellerPin = cleanPin(product.sellerPostalCode);
  const explicitStockOverride = Boolean(cleanPin(product.stockPincode) && cleanPin(product.stockPincode) !== sellerPin);
  const sellerCity = (product.sellerCity || '').trim();

  const buyerPin = cleanPin(customer.postalCode);
  const buyerCity = (customer.city || '').trim();
  const hasBuyerPin = buyerPin.length >= 3;
  const hasBuyerCity = buyerCity.length >= 2;
  const hasBuyerCoords = Boolean(customer.hasCoords && typeof sellerDistanceKm === 'number' && !Number.isNaN(sellerDistanceKm));

  const sla = getDeliveryPromise(product.category, product.attributes?.prepTimeMins);

  // 1. Pincode comparison takes priority whenever stock PIN and customer PIN are known.
  if (hasBuyerPin && stockPin.length >= 3) {
    if (buyerPin.length === 6 && stockPin.length === 6 && buyerPin === stockPin) {
      return {
        tab: 'quick',
        isNearCustomer: true,
        stockPincode: stockPin,
        reason: `Same PIN ${stockPin}`,
        badgeLabel: `Quick · Same PIN ${stockPin}`,
        distanceKm: explicitStockOverride ? undefined : sellerDistanceKm,
      };
    }
    if (buyerPin.slice(0, 3) === stockPin.slice(0, 3)) {
      return {
        tab: 'quick',
        isNearCustomer: true,
        stockPincode: stockPin,
        reason: `Nearby PIN ${stockPin}`,
        badgeLabel: `Quick · Nearby (${stockPin})`,
        distanceKm: explicitStockOverride ? undefined : sellerDistanceKm,
      };
    }
    // If stock is at the seller's store (not overridden) and live GPS confirms <= 20km, allow Quick.
    if (!explicitStockOverride && hasBuyerCoords && (sellerDistanceKm as number) <= QUICK_DELIVERY_MAX_KM) {
      const km = sellerDistanceKm as number;
      return {
        tab: 'quick',
        isNearCustomer: true,
        stockPincode: stockPin,
        reason: `${km.toFixed(1)} km away`,
        badgeLabel: `Quick · ${km.toFixed(1)} km away`,
        distanceKm: km,
      };
    }
    return {
      tab: 'normal',
      isNearCustomer: false,
      stockPincode: stockPin,
      reason: `Stock at PIN ${stockPin}`,
      badgeLabel: `Normal · PIN ${stockPin}`,
      distanceKm: explicitStockOverride ? undefined : sellerDistanceKm,
    };
  }

  // 2. GPS distance check when stock is at the seller's store location.
  if (!explicitStockOverride && hasBuyerCoords) {
    const km = sellerDistanceKm as number;
    if (km <= QUICK_DELIVERY_MAX_KM) {
      return {
        tab: 'quick',
        isNearCustomer: true,
        stockPincode: stockPin,
        reason: `${km.toFixed(1)} km away`,
        badgeLabel: `Quick · ${km.toFixed(1)} km away`,
        distanceKm: km,
      };
    }
    return {
      tab: 'normal',
      isNearCustomer: false,
      stockPincode: stockPin,
      reason: `${km.toFixed(1)} km away`,
      badgeLabel: `Normal · ${km.toFixed(1)} km away`,
      distanceKm: km,
    };
  }

  // 3. City match fallback when pincodes/coords are unavailable.
  if (hasBuyerCity && sellerCity.length >= 2) {
    if (normalizeCityName(buyerCity) === normalizeCityName(sellerCity)) {
      return {
        tab: 'quick',
        isNearCustomer: true,
        stockPincode: stockPin,
        reason: `Local stock in ${sellerCity}`,
        badgeLabel: `Quick · ${sellerCity}`,
      };
    }
    return {
      tab: 'normal',
      isNearCustomer: false,
      stockPincode: stockPin,
      reason: `Ships from ${sellerCity}`,
      badgeLabel: `Normal · From ${sellerCity}`,
    };
  }

  // 4. Customer location not set yet -> fall back to category SLA so both tabs stay meaningful.
  if (sla.isSameDay) {
    return {
      tab: 'quick',
      isNearCustomer: false,
      stockPincode: stockPin,
      reason: stockPin ? `Stock PIN ${stockPin} · Set your PIN to verify` : 'Same-day category · Set your PIN',
      badgeLabel: stockPin ? `Quick · PIN ${stockPin}` : `Quick · ${sla.etaWindow}`,
    };
  }

  return {
    tab: 'normal',
    isNearCustomer: false,
    stockPincode: stockPin,
    reason: stockPin ? `Stock PIN ${stockPin}` : 'Set your PIN to check Quick Delivery',
    badgeLabel: stockPin ? `Normal · PIN ${stockPin}` : `Normal · ${sla.etaWindow}`,
  };
}
