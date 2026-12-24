import { auth } from './firebase';
import type {
  GeoBroadcastType,
  GeoVendorBroadcast,
  GeoVendorType,
  NearbyVendorPreview,
  VendorLocationProfile,
} from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export type LocationPermissionState =
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unsupported'
  | 'insecure';

export interface SmartDetectedLocation {
  lat: number;
  lng: number;
  city: string;
  postalCode: string;
  areaName: string;
  formattedAddress: string;
  source:
    | 'gps'
    | 'geoapify'
    | 'google_maps'
    | 'nominatim'
    | 'network_ip'
    | 'city_lookup'
    | 'pin_lookup'
    | 'default';
  message: string;
  accuracyMeters?: number;
  permissionState?: LocationPermissionState;
}

function notifyGmpQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function extractGeoErrorMessage(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed && trimmed !== '[object Object]') return trimmed;
  }
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    const candidate =
      (typeof rec.message === 'string' && rec.message.trim()) ||
      (typeof rec.error === 'string' && rec.error.trim()) ||
      (typeof rec.code === 'string' && rec.code.trim()) ||
      '';
    if (candidate && candidate !== '[object Object]') return candidate;
  }
  return fallback;
}

export async function reverseGeocodeCoordinates(
  lat: number,
  lng: number
): Promise<{
  city: string;
  postalCode: string;
  areaName: string;
  formattedAddress: string;
  source: SmartDetectedLocation['source'];
}> {
  const qs = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
  });
  const res = await fetch(`/api/geo-dispatch/reverse-geocode?${qs.toString()}`);
  const data = (await res.json().catch(() => ({}))) as {
    city?: string;
    postalCode?: string;
    areaName?: string;
    formattedAddress?: string;
    source?: SmartDetectedLocation['source'];
    quotaExceeded?: boolean;
  };
  if (res.status === 429 || data.quotaExceeded) {
    notifyGmpQuotaExceeded();
  }
  return {
    city: String(data.city || '').trim(),
    postalCode: String(data.postalCode || '').trim(),
    areaName: String(data.areaName || '').trim(),
    formattedAddress: String(data.formattedAddress || '').trim(),
    source: data.source || 'google_maps',
  };
}

const smartLocateCache = new Map<string, SmartDetectedLocation>();

export async function getLocationPermissionState(): Promise<LocationPermissionState> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'insecure';
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return 'unsupported';
  }
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    }
  } catch {
    // Safari / embedded WebViews without permissions API
  }
  return 'prompt';
}

function formatGeolocationError(err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? Number((err as { code?: number }).code)
      : 0;
  if (code === 1) {
    return new Error(
      'Location permission is blocked in your browser. Click the site settings / lock icon near the URL bar, set Location to Allow, and try again.'
    );
  }
  if (code === 2) {
    return new Error(
      'Device GPS position is currently unavailable. Turn on Windows/Device Location Services or type your City / PIN code.'
    );
  }
  if (code === 3) {
    return new Error(
      'Location request timed out before GPS lock completed. Allow browser Location access when prompted or try typing your City / PIN.'
    );
  }
  return new Error(
    'Unable to access browser GPS. Check browser Location permission or enter your City / PIN.'
  );
}

function getPositionPromise(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

async function acquireBrowserCoordinates(): Promise<{ lat: number; lng: number; accuracyMeters: number }> {
  const perm = await getLocationPermissionState();
  if (perm === 'insecure') {
    throw new Error(
      'Browser GPS requires HTTPS or http://localhost. Open on localhost/HTTPS or type your City / PIN.'
    );
  }
  if (perm === 'unsupported') {
    throw new Error('Geolocation is not supported in this browser. Type your City / PIN instead.');
  }
  if (perm === 'denied') {
    throw new Error(
      'Location permission is blocked in your browser. Click the site settings / lock icon in the address bar, change Location to Allow, and try again.'
    );
  }

  // Sample fresh high-accuracy GPS readings for up to 6s, stopping early once accuracy <= 35m.
  const bestFix = await new Promise<{ lat: number; lng: number; accuracyMeters: number }>((resolve, reject) => {
    let settled = false;
    let watchId: number | null = null;
    let best: { lat: number; lng: number; accuracyMeters: number } | null = null;

    const cleanup = () => {
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {
          // Ignore cleanup errors
        }
        watchId = null;
      }
      window.clearTimeout(settleTimer);
      window.clearTimeout(hardTimer);
    };

    const finishWithBest = () => {
      if (settled || !best) return;
      settled = true;
      cleanup();
      resolve(best);
    };

    const settleTimer = window.setTimeout(() => {
      if (best) finishWithBest();
    }, 6000);

    const hardTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      if (best) {
        resolve(best);
      } else {
        reject(Object.assign(new Error('GPS timeout'), { code: 3 }));
      }
    }, 12000);

    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const acc =
            typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
              ? pos.coords.accuracy
              : 9999;
          const candidate = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Number(acc.toFixed(1)),
          };
          if (!best || candidate.accuracyMeters < best.accuracyMeters) {
            best = candidate;
          }
          // Stop immediately once we have a crisp street-level fix (<= 35m)
          if (candidate.accuracyMeters <= 35) {
            finishWithBest();
          }
        },
        (err) => {
          if (settled) return;
          // Permission denied should abort immediately; transient errors wait if we already have a reading
          if (err && err.code === 1) {
            settled = true;
            cleanup();
            reject(err);
          } else if (!best && err && err.code === 2) {
            settled = true;
            cleanup();
            reject(err);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }
      );
    } catch (syncErr) {
      settled = true;
      cleanup();
      reject(syncErr);
    }
  }).catch(async (err) => {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? Number((err as { code?: number }).code)
        : 0;
    if (code === 2 || code === 3) {
      try {
        const fastPos = await getPositionPromise({
          enableHighAccuracy: false,
          timeout: 7000,
          maximumAge: 30000,
        });
        const acc =
          typeof fastPos.coords.accuracy === 'number' && Number.isFinite(fastPos.coords.accuracy)
            ? Number(fastPos.coords.accuracy.toFixed(1))
            : 0;
        return {
          lat: Number(fastPos.coords.latitude.toFixed(6)),
          lng: Number(fastPos.coords.longitude.toFixed(6)),
          accuracyMeters: acc,
        };
      } catch (fallbackErr) {
        throw formatGeolocationError(fallbackErr);
      }
    }
    throw formatGeolocationError(err);
  });

  return bestFix;
}

export async function detectLocationSmart(hint?: {
  city?: string;
  postalCode?: string;
  areaName?: string;
  forceGps?: boolean;
}): Promise<SmartDetectedLocation> {
  const hintCity = (hint?.city || '').trim();
  const hintPin = (hint?.postalCode || '').trim();
  const hintArea = (hint?.areaName || '').trim();
  const hasTextHint = Boolean(hintCity || hintPin || hintArea);
  const cacheKey = `v2|${hintCity.toLowerCase()}|${hintPin.toLowerCase()}|${hintArea.toLowerCase()}`;

  if (hasTextHint && !hint?.forceGps) {
    const hit = smartLocateCache.get(cacheKey);
    if (hit) return hit;
  }

  // 1. Try browser GPS when user didn't supply a city/PIN or explicitly requested GPS
  if (!hasTextHint || hint?.forceGps) {
    try {
      const gps = await acquireBrowserCoordinates();

      let resolvedCity = '';
      let resolvedPin = '';
      let resolvedArea = '';
      let formattedAddress = '';

      try {
        const rev = await reverseGeocodeCoordinates(gps.lat, gps.lng);
        if (rev.city) resolvedCity = rev.city;
        if (rev.postalCode) resolvedPin = rev.postalCode;
        if (rev.areaName) resolvedArea = rev.areaName;
        if (rev.formattedAddress) formattedAddress = rev.formattedAddress;
      } catch {
        // Keep GPS coordinates even if reverse-geocode fails
      }

      const placeParts = [resolvedArea, resolvedCity, resolvedPin ? `PIN ${resolvedPin}` : ''].filter(
        Boolean
      );
      const accuracyNote = gps.accuracyMeters > 0 ? ` ±${Math.round(gps.accuracyMeters)}m` : '';
      return {
        lat: gps.lat,
        lng: gps.lng,
        city: resolvedCity,
        postalCode: resolvedPin,
        areaName: resolvedArea,
        formattedAddress,
        accuracyMeters: gps.accuracyMeters,
        source: 'gps',
        permissionState: 'granted',
        message:
          placeParts.length > 0
            ? `GPS locked (${accuracyNote.trim()}): ${placeParts.join(', ')} (${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}).`
            : `Live GPS coordinates locked${accuracyNote} (${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}).`,
      };
    } catch (gpsErr) {
      // If user explicitly clicked Use Current GPS, surface permission / GPS block clearly instead of silent wrong-city fallback
      if (hint?.forceGps) {
        throw gpsErr;
      }
      // Passive background lookups fall through to Geoapify city/IP locator
    }
  }

  // 2. Fast Geoapify Geocoding / City Locator via backend
  const qs = new URLSearchParams();
  if (hintCity) qs.set('city', hintCity);
  if (hintPin) qs.set('postalCode', hintPin);
  if (hintArea) qs.set('areaName', hintArea);

  const res = await fetch(`/api/geo-dispatch/locate?${qs.toString()}`);
  const data = (await res.json().catch(() => ({}))) as {
    lat?: number;
    lng?: number;
    city?: string;
    postalCode?: string;
    areaName?: string;
    formattedAddress?: string;
    source?: SmartDetectedLocation['source'];
    label?: string;
    quotaExceeded?: boolean;
    error?: string;
  };

  if (res.status === 429 || data.quotaExceeded) {
    notifyGmpQuotaExceeded();
  }

  if (!res.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
    throw new Error(
      extractGeoErrorMessage(data.error, 'Enter your City & PIN code to lock your location.')
    );
  }

  const resolvedCity = data.city || hintCity;
  const resolvedPin = data.postalCode || hintPin;
  const resolvedArea = data.areaName || hintArea;
  const placeLabel =
    [resolvedArea, resolvedCity, resolvedPin ? `PIN ${resolvedPin}` : ''].filter(Boolean).join(', ') ||
    data.label ||
    'your area';

  const source = data.source || 'geoapify';
  const message =
    source === 'geoapify'
      ? `Location pinned via Geoapify: ${placeLabel} (${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}).`
      : source === 'google_maps'
        ? `Location pinned via Google Maps: ${placeLabel} (${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}).`
        : source === 'network_ip'
          ? `Location detected via network: ${placeLabel} (${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}).`
          : `Location locked: ${placeLabel} (${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}).`;

  const result: SmartDetectedLocation = {
    lat: data.lat,
    lng: data.lng,
    city: resolvedCity,
    postalCode: resolvedPin,
    areaName: resolvedArea,
    formattedAddress: data.formattedAddress || '',
    source,
    message,
  };
  if (hasTextHint) {
    smartLocateCache.set(cacheKey, result);
  }
  return result;
}

export async function detectBrowserGps(hint?: {
  city?: string;
  postalCode?: string;
  areaName?: string;
}): Promise<SmartDetectedLocation> {
  return detectLocationSmart({ ...hint, forceGps: true });
}

export interface LiveGpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number;
  headingDeg: number;
  timestamp: number;
}

/**
 * Streams real-time device GPS fixes using navigator.geolocation.watchPosition.
 * Returns a cleanup stop() function.
 */
export function watchBrowserGpsPosition(
  onFix: (fix: LiveGpsFix) => void,
  onError?: (err: Error) => void,
  options?: { minIntervalMs?: number }
): () => void {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    onError?.(new Error('Real-time GPS tracking requires HTTPS or http://localhost.'));
    return () => {};
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onError?.(new Error('Geolocation API is not supported on this device/browser.'));
    return () => {};
  }

  let stopped = false;
  let lastEmitMs = 0;
  const minIntervalMs = options?.minIntervalMs ?? 3500;

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (stopped) return;
      const now = Date.now();
      if (lastEmitMs > 0 && now - lastEmitMs < minIntervalMs) {
        return;
      }
      lastEmitMs = now;
      const speedMps =
        typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
          ? pos.coords.speed
          : 0;
      const heading =
        typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading) && pos.coords.heading >= 0
          ? pos.coords.heading
          : 0;
      onFix({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracyMeters:
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Number(pos.coords.accuracy.toFixed(1))
            : 0,
        speedKmh: Number((speedMps * 3.6).toFixed(1)),
        headingDeg: Number(heading.toFixed(1)),
        timestamp: pos.timestamp || now,
      });
    },
    (err) => {
      if (!stopped) {
        onError?.(formatGeolocationError(err));
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 4000,
      timeout: 12000,
    }
  );

  return () => {
    stopped = true;
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {
      // Ignore cleanup errors
    }
  };
}

export async function upsertVendorLocation(input: {
  vendorType: GeoVendorType;
  businessName: string;
  ownerName?: string;
  categories: string[];
  city: string;
  areaName?: string;
  postalCode?: string;
  lat?: number;
  lng?: number;
  hasCoords?: boolean;
  baseRadiusKm?: number;
  isOnline?: boolean;
}): Promise<VendorLocationProfile> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/geo-dispatch/vendor-location', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    location?: VendorLocationProfile;
    error?: string;
  };
  if (!res.ok || !data.location) {
    throw new Error(data.error || 'Unable to save vendor location.');
  }
  return data.location;
}

export async function fetchMyVendorLocation(
  vendorType: GeoVendorType
): Promise<VendorLocationProfile | null> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `/api/geo-dispatch/vendor-location?vendorType=${encodeURIComponent(vendorType)}`,
    { headers }
  );
  const data = (await res.json().catch(() => ({}))) as {
    location?: VendorLocationProfile | null;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load vendor location.');
  }
  return data.location || null;
}

export async function fetchOnlineGeoVendors(
  vendorType: GeoVendorType = 'service_provider'
): Promise<VendorLocationProfile[]> {
  const res = await fetch(
    `/api/geo-dispatch/online-vendors?vendorType=${encodeURIComponent(vendorType)}`
  );
  const data = (await res.json().catch(() => ({}))) as {
    vendors?: VendorLocationProfile[];
    quotaExceeded?: boolean;
    error?: string;
  };
  if (res.status === 429 || data.quotaExceeded) {
    notifyGmpQuotaExceeded();
  }
  if (!res.ok) {
    throw new Error(extractGeoErrorMessage(data.error, 'Unable to load nearby online vendors.'));
  }
  return Array.isArray(data.vendors) ? data.vendors : [];
}

export async function geocodeLocationInput(input: {
  city?: string;
  postalCode?: string;
  areaName?: string;
}): Promise<SmartDetectedLocation | null> {
  const qs = new URLSearchParams();
  if (input.city?.trim()) qs.set('city', input.city.trim());
  if (input.postalCode?.trim()) qs.set('postalCode', input.postalCode.trim());
  if (input.areaName?.trim()) qs.set('areaName', input.areaName.trim());
  if (!qs.toString()) return null;

  const res = await fetch(`/api/geo-dispatch/locate?${qs.toString()}`);
  const data = (await res.json().catch(() => ({}))) as {
    lat?: number;
    lng?: number;
    city?: string;
    postalCode?: string;
    areaName?: string;
    formattedAddress?: string;
    source?: SmartDetectedLocation['source'];
    quotaExceeded?: boolean;
  };
  if (res.status === 429 || data.quotaExceeded) {
    notifyGmpQuotaExceeded();
  }
  if (!res.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
    return null;
  }
  return {
    lat: data.lat,
    lng: data.lng,
    city: data.city || input.city?.trim() || '',
    postalCode: data.postalCode || input.postalCode?.trim() || '',
    areaName: data.areaName || input.areaName?.trim() || '',
    formattedAddress: data.formattedAddress || '',
    source: data.source || 'google_maps',
    message: `Pinned ${data.city || input.city || ''} ${data.postalCode || input.postalCode || ''}`.trim(),
  };
}

export async function fetchNearbyVendorPreview(params: {
  type: GeoBroadcastType;
  category?: string;
  city?: string;
  postalCode?: string;
  lat?: number;
  lng?: number;
}): Promise<NearbyVendorPreview> {
  const qs = new URLSearchParams();
  qs.set('type', params.type);
  if (params.category) qs.set('category', params.category);
  if (params.city) qs.set('city', params.city);
  if (params.postalCode) qs.set('postalCode', params.postalCode);
  if (typeof params.lat === 'number' && Math.abs(params.lat) > 0.001) {
    qs.set('lat', String(params.lat));
  }
  if (typeof params.lng === 'number' && Math.abs(params.lng) > 0.001) {
    qs.set('lng', String(params.lng));
  }
  const res = await fetch(`/api/geo-dispatch/nearby-preview?${qs.toString()}`);
  const data = (await res.json().catch(() => ({}))) as NearbyVendorPreview & { error?: string };
  if (!res.ok) {
    throw new Error(extractGeoErrorMessage(data.error, 'Unable to check nearby vendors.'));
  }
  return data;
}

export async function createGeoBroadcast(input: {
  broadcastType: GeoBroadcastType;
  referenceId: string;
  referenceNumber: string;
  category: string;
  title: string;
  itemSummary?: string;
  amount: number;
  paymentMethod?: string;
  preferredVendorId?: string;
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerCity: string;
  buyerPostalCode: string;
  buyerLat?: number;
  buyerLng?: number;
  buyerHasGps?: boolean;
  ringTimeoutSeconds?: number;
}): Promise<GeoVendorBroadcast> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/geo-dispatch/broadcasts', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    broadcast?: GeoVendorBroadcast;
    error?: string;
  };
  if (!res.ok || !data.broadcast) {
    throw new Error(data.error || 'Unable to launch nearby vendor search.');
  }
  return data.broadcast;
}

export async function fetchGeoBroadcasts(
  scope: 'buyer' | 'vendor' | 'all',
  type?: GeoBroadcastType
): Promise<GeoVendorBroadcast[]> {
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams({ scope });
  if (type) qs.set('type', type);
  const res = await fetch(`/api/geo-dispatch/broadcasts?${qs.toString()}`, { headers });
  const data = (await res.json().catch(() => ({}))) as {
    broadcasts?: GeoVendorBroadcast[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load nearby vendor broadcasts.');
  }
  return data.broadcasts || [];
}

export async function respondToGeoBroadcast(
  broadcastId: string,
  action: 'accept' | 'decline',
  declineReason?: string
): Promise<GeoVendorBroadcast> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `/api/geo-dispatch/broadcasts/${encodeURIComponent(broadcastId)}/respond`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, declineReason }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    broadcast?: GeoVendorBroadcast;
    error?: string;
  };
  if (!res.ok || !data.broadcast) {
    throw new Error(data.error || 'Unable to respond to nearby alert.');
  }
  return data.broadcast;
}

export async function escalateGeoBroadcastNow(
  broadcastId: string,
  options?: { forceAppTeam?: boolean }
): Promise<GeoVendorBroadcast> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `/api/geo-dispatch/broadcasts/${encodeURIComponent(broadcastId)}/escalate`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(options || {}),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    broadcast?: GeoVendorBroadcast;
    error?: string;
  };
  if (!res.ok || !data.broadcast) {
    throw new Error(data.error || 'Unable to expand search radius.');
  }
  return data.broadcast;
}

export async function updateAppTeamBroadcastStatus(
  broadcastId: string,
  appTeamStatus: 'claimed' | 'out_for_delivery' | 'delivered',
  note?: string
): Promise<GeoVendorBroadcast> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `/api/geo-dispatch/broadcasts/${encodeURIComponent(broadcastId)}/app-team`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ appTeamStatus, note }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    broadcast?: GeoVendorBroadcast;
    error?: string;
  };
  if (!res.ok || !data.broadcast) {
    throw new Error(data.error || 'Unable to update App Team fulfillment status.');
  }
  return data.broadcast;
}

export async function cancelGeoBroadcast(broadcastId: string): Promise<GeoVendorBroadcast> {
  const headers = await getAuthHeaders();
  const res = await fetch(
    `/api/geo-dispatch/broadcasts/${encodeURIComponent(broadcastId)}/cancel`,
    {
      method: 'POST',
      headers,
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    broadcast?: GeoVendorBroadcast;
    error?: string;
  };
  if (!res.ok || !data.broadcast) {
    throw new Error(data.error || 'Unable to cancel broadcast.');
  }
  return data.broadcast;
}
