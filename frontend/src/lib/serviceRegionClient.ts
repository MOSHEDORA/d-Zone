import { auth } from './firebase';

export interface PublicServiceRegionConfig {
  restrictToConfiguredRegions: boolean;
  activeCities: string[];
  activePincodePrefixes: string[];
  outOfAreaMessage: string;
  summaryLabel: string;
  updatedAt?: string | null;
}

export interface AdminServiceRegionConfig extends PublicServiceRegionConfig {
  suggestedCities: string[];
  updatedByEmail?: string;
}

export interface RegionAvailabilityCheck {
  serviceable: boolean;
  restrictToConfiguredRegions: boolean;
  requestedCity: string;
  requestedPostalCode: string;
  activeCities: string[];
  activePincodePrefixes: string[];
  message: string;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as Admin first.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPublicServiceRegions(): Promise<PublicServiceRegionConfig> {
  const res = await fetch('/api/service-regions/public', { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as Partial<PublicServiceRegionConfig>;
  return {
    restrictToConfiguredRegions: data.restrictToConfiguredRegions ?? true,
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    outOfAreaMessage: data.outOfAreaMessage || '',
    summaryLabel: data.summaryLabel || 'Bengaluru',
    updatedAt: data.updatedAt ?? null,
  };
}

export async function checkServiceRegionAvailability(
  city: string,
  postalCode?: string
): Promise<RegionAvailabilityCheck> {
  const params = new URLSearchParams();
  if (city.trim()) params.set('city', city.trim());
  if (postalCode && postalCode.trim()) params.set('postalCode', postalCode.trim());
  const res = await fetch(`/api/service-regions/check?${params.toString()}`, { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as Partial<RegionAvailabilityCheck>;
  return {
    serviceable: data.serviceable ?? true,
    restrictToConfiguredRegions: data.restrictToConfiguredRegions ?? true,
    requestedCity: data.requestedCity || city.trim(),
    requestedPostalCode: data.requestedPostalCode || (postalCode || '').trim(),
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    message: data.message || '',
  };
}

export async function fetchAdminServiceRegions(): Promise<AdminServiceRegionConfig> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/service-regions/admin', { method: 'GET', headers });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminServiceRegionConfig> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load Admin service region configuration.');
  }
  return {
    restrictToConfiguredRegions: data.restrictToConfiguredRegions ?? true,
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    outOfAreaMessage: data.outOfAreaMessage || '',
    summaryLabel: data.summaryLabel || 'Bengaluru',
    suggestedCities: Array.isArray(data.suggestedCities) ? data.suggestedCities : [],
    updatedByEmail: data.updatedByEmail || '',
    updatedAt: data.updatedAt ?? null,
  };
}

export async function updateAdminServiceRegions(payload: {
  restrictToConfiguredRegions?: boolean;
  activeCities?: string[];
  activePincodePrefixes?: string[];
  outOfAreaMessage?: string;
}): Promise<AdminServiceRegionConfig> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/service-regions/admin', {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminServiceRegionConfig> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to save Admin service region settings.');
  }
  return {
    restrictToConfiguredRegions: data.restrictToConfiguredRegions ?? true,
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    outOfAreaMessage: data.outOfAreaMessage || '',
    summaryLabel: data.summaryLabel || '',
    suggestedCities: Array.isArray(data.suggestedCities) ? data.suggestedCities : [],
    updatedByEmail: data.updatedByEmail || '',
    updatedAt: data.updatedAt ?? null,
  };
}
