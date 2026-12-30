import { auth } from './firebase';

export interface DetectedSellerCityZone {
  city: string;
  storeCount: number;
  postalCodes: string[];
}

export interface PublicServiceRegionConfig {
  restrictToConfiguredRegions: boolean;
  allowIntercityOrders: boolean;
  activeCities: string[];
  activePincodePrefixes: string[];
  detectedSellerCities?: DetectedSellerCityZone[];
  outOfAreaMessage: string;
  summaryLabel: string;
  updatedAt?: string | null;
}

export interface CatalogRegionMatch {
  deliverable: boolean;
  restricted: boolean;
  hasBuyerLocation: boolean;
  buyerPlaceLabel: string;
  allowedPlaceLabel: string;
  badgeText: string;
}

function normalizeCityToken(city?: string): string {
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

export function evaluateCatalogRegionAvailability(
  cfg: PublicServiceRegionConfig | null | undefined,
  opts: {
    buyerCity?: string;
    buyerPostalCode?: string;
    sellerCity?: string;
    sellerPostalCode?: string;
  }
): CatalogRegionMatch {
  const buyerCityClean = (opts.buyerCity || '').trim();
  const buyerPinClean = (opts.buyerPostalCode || '').replace(/\s+/g, '');
  const hasBuyerLocation = buyerCityClean.length >= 2 || buyerPinClean.length >= 3;
  const buyerPlaceLabel =
    buyerPinClean && buyerCityClean
      ? `${buyerCityClean} (${buyerPinClean})`
      : buyerPinClean
        ? `PIN ${buyerPinClean}`
        : buyerCityClean;

  const intercityBlocked = (() => {
    if (!cfg || cfg.allowIntercityOrders !== false || !hasBuyerLocation) return false;
    const sCity = normalizeCityToken(opts.sellerCity);
    const bCity = normalizeCityToken(buyerCityClean);
    const sPin = (opts.sellerPostalCode || '').replace(/\D/g, '');
    const bPin = buyerPinClean.replace(/\D/g, '');
    if (sPin.length >= 6 && sPin === bPin) return false;
    if (sCity && bCity) {
      return !(sCity === bCity || sCity.includes(bCity) || bCity.includes(sCity));
    }
    if (sPin.length >= 3 && bPin.length >= 3) {
      return sPin.slice(0, 3) !== bPin.slice(0, 3);
    }
    return false;
  })();

  if (!cfg || !cfg.restrictToConfiguredRegions) {
    const sellerHint = opts.sellerCity
      ? `${opts.sellerCity}${opts.sellerPostalCode ? ` · ${opts.sellerPostalCode}` : ''}`
      : 'All India';
    if (intercityBlocked) {
      return {
        deliverable: false,
        restricted: true,
        hasBuyerLocation,
        buyerPlaceLabel,
        allowedPlaceLabel: sellerHint,
        badgeText: `In-city only right now · Ships from ${sellerHint}`,
      };
    }
    return {
      deliverable: true,
      restricted: false,
      hasBuyerLocation,
      buyerPlaceLabel,
      allowedPlaceLabel: sellerHint,
      badgeText: `Ships from ${sellerHint}`,
    };
  }

  const activeCities = cfg.activeCities || [];
  const activePins = cfg.activePincodePrefixes || [];
  const sellerPinClean = (opts.sellerPostalCode || '').trim();

  const citySummary = activeCities.length > 0 ? activeCities.join(', ') : 'Configured Region';
  const pinSummary =
    activePins.length > 0
      ? `PIN ${activePins.join(', ')}`
      : sellerPinClean && activeCities.length <= 1
        ? `PIN ${sellerPinClean}`
        : '';
  const allowedPlaceLabel = pinSummary ? `${citySummary} (${pinSummary})` : citySummary;

  if (!hasBuyerLocation) {
    return {
      deliverable: true,
      restricted: true,
      hasBuyerLocation: false,
      buyerPlaceLabel: '',
      allowedPlaceLabel,
      badgeText: `Available only in ${allowedPlaceLabel}`,
    };
  }

  let cityMatches = true;
  if (activeCities.length > 0 && buyerCityClean.length >= 2) {
    const reqNorm = normalizeCityToken(buyerCityClean);
    cityMatches = activeCities.some((allowed) => {
      const aNorm = normalizeCityToken(allowed);
      return (
        Boolean(aNorm) &&
        (reqNorm === aNorm || reqNorm.startsWith(`${aNorm} `) || reqNorm.endsWith(` ${aNorm}`))
      );
    });
  }

  let pinMatches = true;
  if (activePins.length > 0 && buyerPinClean.length >= 3) {
    pinMatches = activePins.some((p) => p && buyerPinClean.startsWith(p));
  } else if (
    activePins.length === 0 &&
    buyerCityClean.length < 2 &&
    buyerPinClean.length >= 3 &&
    sellerPinClean.length >= 3 &&
    activeCities.length <= 1
  ) {
    // When user only typed a PIN without city resolved yet, compare 3-digit postal zone with sole seller city PIN
    pinMatches = buyerPinClean.slice(0, 3) === sellerPinClean.slice(0, 3);
  }

  const deliverable = cityMatches && pinMatches && !intercityBlocked;
  return {
    deliverable,
    restricted: true,
    hasBuyerLocation: true,
    buyerPlaceLabel,
    allowedPlaceLabel,
    badgeText: intercityBlocked
      ? `In-city only right now · Ships from ${opts.sellerCity || allowedPlaceLabel}`
      : deliverable
        ? `Deliverable in ${buyerPlaceLabel} · Region: ${allowedPlaceLabel}`
        : `Available only in ${allowedPlaceLabel} · Not in ${buyerPlaceLabel} yet`,
  };
}

export interface AdminServiceRegionConfig extends PublicServiceRegionConfig {
  suggestedCities: string[];
  updatedByEmail?: string;
}

export interface RegionAvailabilityCheck {
  serviceable: boolean;
  restrictToConfiguredRegions: boolean;
  allowIntercityOrders: boolean;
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
    allowIntercityOrders: data.allowIntercityOrders ?? false,
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    detectedSellerCities: Array.isArray(data.detectedSellerCities) ? data.detectedSellerCities : [],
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
    allowIntercityOrders: data.allowIntercityOrders ?? false,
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
    allowIntercityOrders: data.allowIntercityOrders ?? false,
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    detectedSellerCities: Array.isArray(data.detectedSellerCities) ? data.detectedSellerCities : [],
    outOfAreaMessage: data.outOfAreaMessage || '',
    summaryLabel: data.summaryLabel || 'Bengaluru',
    suggestedCities: Array.isArray(data.suggestedCities) ? data.suggestedCities : [],
    updatedByEmail: data.updatedByEmail || '',
    updatedAt: data.updatedAt ?? null,
  };
}

export async function updateAdminServiceRegions(payload: {
  restrictToConfiguredRegions?: boolean;
  allowIntercityOrders?: boolean;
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
    allowIntercityOrders: data.allowIntercityOrders ?? false,
    activeCities: Array.isArray(data.activeCities) ? data.activeCities : ['Bengaluru'],
    activePincodePrefixes: Array.isArray(data.activePincodePrefixes) ? data.activePincodePrefixes : [],
    outOfAreaMessage: data.outOfAreaMessage || '',
    summaryLabel: data.summaryLabel || '',
    suggestedCities: Array.isArray(data.suggestedCities) ? data.suggestedCities : [],
    updatedByEmail: data.updatedByEmail || '',
    updatedAt: data.updatedAt ?? null,
  };
}
