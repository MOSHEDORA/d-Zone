import { apiFetch } from './firebase';

export interface DeliveryPricingQuote {
  areaLabel: string;
  city: string;
  postalCode: string;
  stateName: string;
  vertical: string;
  pricingSource: 'admin' | 'suggested';
  configuredByAdmin: boolean;
  petrolPricePerLitre: number;
  bikeMileageKmPerLitre: number;
  fuelCostPerKm: number;
  effectiveDistanceKm: number;
  fuelCost: number;
  baseFee: number;
  perKmMarginFee: number;
  riderHandlingCost: number;
  surgeFee: number;
  rawDeliveryFee: number;
  freeDeliveryThreshold: number;
  complimentary: boolean;
  finalDeliveryFee: number;
  suggestionNote: string;
}

export interface AreaDeliveryPricingRecord {
  pricingId: string;
  areaKey: string;
  city: string;
  postalCode: string;
  stateName: string;
  petrolPricePerLitre: number;
  bikeMileageKmPerLitre: number;
  baseFee: number;
  perKmMarginFee: number;
  surgeFee: number;
  hyperlocalFreeThreshold: number;
  marketplaceFreeThreshold: number;
  configuredByAdmin: boolean;
  updatedBy: string;
  notes: string;
  updatedAt: string;
}

export interface SuggestedFuelBaseline {
  city: string;
  stateName: string;
  petrolPricePerLitre: number;
  fuelCostPerKm: number;
  sampleHyperlocalFee: number;
  hasAdminOverride: boolean;
}

export async function fetchDeliveryPricingQuote(params: {
  city?: string;
  postalCode?: string;
  distanceKm?: number;
  vertical?: string;
  subtotal?: number;
}): Promise<DeliveryPricingQuote> {
  const qs = new URLSearchParams();
  if (params.city) qs.set('city', params.city);
  if (params.postalCode) qs.set('postalCode', params.postalCode);
  if (params.distanceKm && params.distanceKm > 0) qs.set('distanceKm', String(params.distanceKm));
  if (params.vertical) qs.set('vertical', params.vertical);
  if (typeof params.subtotal === 'number') qs.set('subtotal', String(params.subtotal));
  return apiFetch<DeliveryPricingQuote>(`/api/delivery-pricing/quote?${qs.toString()}`, { method: 'GET' }, false);
}

export async function fetchAllAreaDeliveryPricing(): Promise<{
  adminOverrides: AreaDeliveryPricingRecord[];
  suggestedBaselines: SuggestedFuelBaseline[];
}> {
  return apiFetch('/api/delivery-pricing/areas', { method: 'GET' }, false);
}

export async function saveAdminAreaDeliveryPricing(input: {
  city?: string;
  postalCode?: string;
  stateName?: string;
  petrolPricePerLitre: number;
  bikeMileageKmPerLitre: number;
  baseFee: number;
  perKmMarginFee: number;
  surgeFee: number;
  hyperlocalFreeThreshold: number;
  marketplaceFreeThreshold: number;
  notes?: string;
}): Promise<AreaDeliveryPricingRecord> {
  return apiFetch('/api/delivery-pricing/admin/save', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteAdminAreaDeliveryPricing(pricingId: string): Promise<void> {
  await apiFetch(`/api/delivery-pricing/admin/${encodeURIComponent(pricingId)}`, {
    method: 'DELETE',
  });
}
