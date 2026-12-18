import { kiranaAppApi, KIRANA_APP_DESCRIPTOR } from './kirana/kiranaApi';
import { foodAppApi, FOOD_APP_DESCRIPTOR } from './food/foodApi';
import { pharmacyAppApi, PHARMACY_APP_DESCRIPTOR } from './pharmacy/pharmacyApi';
import { marketplaceAppApi, MARKETPLACE_APP_DESCRIPTOR } from './marketplace/marketplaceApi';
import type { VerticalApiClient, VerticalAppDescriptor, VerticalBackendKey, VerticalSectionId } from './shared/verticalApiClient';

export { kiranaAppApi, KIRANA_APP_DESCRIPTOR } from './kirana/kiranaApi';
export { foodAppApi, FOOD_APP_DESCRIPTOR } from './food/foodApi';
export { pharmacyAppApi, PHARMACY_APP_DESCRIPTOR } from './pharmacy/pharmacyApi';
export { marketplaceAppApi, MARKETPLACE_APP_DESCRIPTOR } from './marketplace/marketplaceApi';
export type { VerticalApiClient, VerticalAppDescriptor, VerticalBackendKey, VerticalSectionId } from './shared/verticalApiClient';

export const VERTICAL_APP_DESCRIPTORS: VerticalAppDescriptor[] = [
  MARKETPLACE_APP_DESCRIPTOR,
  KIRANA_APP_DESCRIPTOR,
  PHARMACY_APP_DESCRIPTOR,
  FOOD_APP_DESCRIPTOR,
];

const API_BY_SECTION: Record<VerticalSectionId, VerticalApiClient> = {
  marketplace: marketplaceAppApi,
  groceries: kiranaAppApi,
  pharmacy: pharmacyAppApi,
  food: foodAppApi,
};

const API_BY_VERTICAL_KEY: Record<string, VerticalApiClient> = {
  marketplace: marketplaceAppApi,
  others: marketplaceAppApi,
  kirana: kiranaAppApi,
  groceries: kiranaAppApi,
  medicines: pharmacyAppApi,
  pharmacy: pharmacyAppApi,
  food: foodAppApi,
};

export function getVerticalAppForSection(section: string): VerticalApiClient {
  return API_BY_SECTION[(section as VerticalSectionId)] ?? marketplaceAppApi;
}

export function getVerticalAppForKey(key?: string): VerticalApiClient {
  const k = (key || '').trim().toLowerCase();
  return API_BY_VERTICAL_KEY[k] ?? marketplaceAppApi;
}

export function getVerticalAppForCategory(category?: string): VerticalApiClient {
  const c = (category || '').trim().toLowerCase();
  if (c === 'groceries & essentials') return kiranaAppApi;
  if (c === 'food & restaurants') return foodAppApi;
  if (c === 'health & wellness') return pharmacyAppApi;
  return marketplaceAppApi;
}

export function normalizeVerticalKey(key?: string): VerticalBackendKey {
  return getVerticalAppForKey(key).descriptor.key;
}
