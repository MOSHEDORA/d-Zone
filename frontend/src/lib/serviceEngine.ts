import {
  type PaymentMethod,
  type ServiceAlert,
  type ServiceBooking,
  type ServiceBookingStatus,
  type ServiceCategory,
  type ServiceCostItem,
  type ServiceMatchReason,
  type ServiceOffering,
  type ServiceProviderProfile,
} from '../types';
import { apiFetch } from './firebase';
import { normalizeTimestamps, type Timestamp } from './timestamp';

export function normalizeCityKey(city: string): string {
  return city
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPinPrefix(postalCode: string): string {
  const digits = postalCode.replace(/\D/g, '');
  if (digits.length >= 3) return digits.slice(0, 3);
  return '000';
}

export function generateServiceBookingNumber(): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const tail = String(Date.now()).slice(-4);
  return `SRV-${tail}${rand}`;
}

export function generateCompletionOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface MatchedSurroundingProvider {
  provider: ServiceProviderProfile;
  distanceKm: number;
  matchReason: ServiceMatchReason;
}

const CITY_ALIAS_GROUPS: string[][] = [
  ['bengaluru', 'bangalore'],
  ['mumbai', 'bombay'],
  ['chennai', 'madras'],
  ['kolkata', 'calcutta'],
  ['visakhapatnam', 'vizag', 'vishakhapatnam'],
  ['rajahmundry', 'rajamahendravaram'],
  ['hyderabad', 'secunderabad', 'cyberabad'],
  ['gurugram', 'gurgaon'],
  ['mysuru', 'mysore'],
  ['mangaluru', 'mangalore'],
  ['prayagraj', 'allahabad'],
  ['vadodara', 'baroda'],
  ['thiruvananthapuram', 'trivandrum'],
  ['kochi', 'cochin'],
  ['pune', 'poona'],
];

function canonicalCityAlias(cityKey: string): string {
  for (const group of CITY_ALIAS_GROUPS) {
    if (group.some((alias) => cityKey === alias || cityKey.includes(alias))) {
      return group[0];
    }
  }
  return cityKey;
}

function cityOrAreaMatches(targetKey: string, providerCity: string, providerArea: string): boolean {
  if (!targetKey) return false;
  const targetCanon = canonicalCityAlias(targetKey);
  const candidates = [normalizeCityKey(providerCity), normalizeCityKey(providerArea)].filter(Boolean);
  for (const cand of candidates) {
    if (cand === targetKey) return true;
    if (cand.length >= 3 && targetKey.length >= 3) {
      if (cand.includes(targetKey) || targetKey.includes(cand)) return true;
    }
    if (canonicalCityAlias(cand) === targetCanon) return true;
  }
  return false;
}

export function matchSurroundingProvidersFromList(
  providers: ServiceProviderProfile[],
  params: {
    category: 'All' | ServiceCategory;
    city: string;
    postalCode: string;
    lat: number;
    lng: number;
    hasCoords: boolean;
  }
): MatchedSurroundingProvider[] {
  const targetCityKey = normalizeCityKey(params.city);
  const cleanTargetPin = params.postalCode.replace(/\D/g, '');
  const targetPinPrefix = extractPinPrefix(params.postalCode);
  const buyerHasValidCoords =
    params.hasCoords &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng) &&
    (Math.abs(params.lat) > 0.001 || Math.abs(params.lng) > 0.001);

  const matched: MatchedSurroundingProvider[] = [];

  for (const p of providers) {
    if (!p.isOnline) continue;
    if (
      params.category !== 'All' &&
      (!Array.isArray(p.categories) || !p.categories.includes(params.category))
    ) {
      continue;
    }

    const providerHasValidCoords =
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lng) &&
      (Math.abs(p.lat) > 0.001 || Math.abs(p.lng) > 0.001) &&
      (p.hasCoords || Math.abs(p.lat) > 0.001);

    const computedKm =
      buyerHasValidCoords && providerHasValidCoords
        ? haversineKm(params.lat, params.lng, p.lat, p.lng)
        : -1;

    if (computedKm >= 0) {
      const maxRadius = Math.max(5, Math.min(120, p.radiusKm || 15));
      if (computedKm <= maxRadius) {
        matched.push({ provider: p, distanceKm: computedKm, matchReason: 'GPS Nearby' });
        continue;
      }
    }

    const providerCleanPin = String(p.postalCode || '').replace(/\D/g, '');
    const providerPinPrefix =
      p.pinPrefix && p.pinPrefix !== '000'
        ? p.pinPrefix
        : extractPinPrefix(p.postalCode || '');

    if (
      (cleanTargetPin.length >= 4 &&
        providerCleanPin.length >= 4 &&
        providerCleanPin === cleanTargetPin) ||
      (targetPinPrefix !== '000' &&
        providerPinPrefix !== '000' &&
        providerPinPrefix === targetPinPrefix)
    ) {
      matched.push({ provider: p, distanceKm: computedKm, matchReason: 'Same PIN Zone' });
      continue;
    }

    if (cityOrAreaMatches(targetCityKey, p.cityKey || p.city || '', p.areaName || '')) {
      matched.push({ provider: p, distanceKm: computedKm, matchReason: 'Same City' });
    }
  }

  return matched
    .sort((a, b) => {
      if (a.distanceKm >= 0 && b.distanceKm >= 0 && a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      const rank = (m: MatchedSurroundingProvider) =>
        m.matchReason === 'GPS Nearby' ? 0 : m.matchReason === 'Same PIN Zone' ? 1 : 2;
      const rDiff = rank(a) - rank(b);
      if (rDiff !== 0) return rDiff;
      return (b.provider.completedJobs || 0) - (a.provider.completedJobs || 0);
    })
    .slice(0, 30);
}

export function playServiceAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.34);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore audio context errors
  }
}

export async function requestBrowserNotificationAccess(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function dispatchBrowserAlertNotification(alert: ServiceAlert): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(`New ${alert.category} Job Nearby!`, {
      body: `${alert.serviceTitle} · ${alert.areaLabel} · Earn ₹${Math.round(alert.providerNetAmount)}`,
      tag: `dzone-alert-${alert.alertId}`,
    });
  } catch {
    // Ignore notification errors
  }
}

export interface SaveServiceProviderInput {
  providerId?: string;
  businessName: string;
  ownerName: string;
  categories: ServiceCategory[];
  city: string;
  areaName: string;
  postalCode: string;
  lat: number;
  lng: number;
  hasCoords: boolean;
  radiusKm: number;
  experienceYears: number;
  isOnline: boolean;
}

export async function saveServiceProviderProfile(
  uidOrInput: string | SaveServiceProviderInput,
  _existingOrUnused?: ServiceProviderProfile | null,
  inputOpt?: SaveServiceProviderInput
): Promise<void> {
  const payload = typeof uidOrInput === 'string' ? inputOpt : uidOrInput;
  if (!payload) throw new Error('Provider details are required.');
  await apiFetch('/api/services/providers/me', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function toggleServiceProviderOnline(_uid: string, isOnline: boolean): Promise<void> {
  await apiFetch('/api/services/providers/me/online', {
    method: 'PATCH',
    body: JSON.stringify({ isOnline }),
  });
}

export interface CreateServiceOfferingResult {
  offeringId: string;
  restocked: boolean;
  newStock: number;
  totalStock: number;
}

export async function createServiceOffering(
  provider: ServiceProviderProfile,
  input: {
    category: ServiceCategory;
    title: string;
    description: string;
    durationMins: number;
    price: number;
    mrp: number;
    visitingCharge?: number;
    serviceCharge?: number;
    estimateMin?: number;
    estimateMax?: number;
    pricingUnit?: string;
    estimateNote?: string;
    costItems?: { label: string; amount: number; note?: string }[];
    warrantyDays: number;
    stock?: number;
  }
): Promise<CreateServiceOfferingResult> {
  const created = await apiFetch<ServiceOffering>('/api/services/offerings', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      city: provider.city,
      stock: input.stock ?? 10,
    }),
  });
  const s = created.stock ?? 10;
  return {
    offeringId: created.offeringId,
    restocked: false,
    newStock: s,
    totalStock: s,
  };
}

export async function toggleServiceOfferingStatus(offering: ServiceOffering): Promise<void> {
  await apiFetch(`/api/services/offerings/${encodeURIComponent(offering.offeringId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: offering.status === 'active' ? 'paused' : 'active' }),
  });
}

export async function updateServiceOffering(
  offeringId: string,
  input: {
    category?: ServiceCategory;
    title?: string;
    description?: string;
    durationMins?: number;
    price?: number;
    mrp?: number;
    visitingCharge?: number;
    serviceCharge?: number;
    estimateMin?: number;
    estimateMax?: number;
    pricingUnit?: string;
    estimateNote?: string;
    costItems?: ServiceCostItem[];
    warrantyDays?: number;
    stock?: number;
    status?: 'active' | 'paused';
  }
): Promise<ServiceOffering> {
  return apiFetch<ServiceOffering>(`/api/services/offerings/${encodeURIComponent(offeringId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function markServiceOfferingOutOfStock(offeringId: string): Promise<void> {
  await apiFetch(`/api/services/offerings/${encodeURIComponent(offeringId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ stock: 0 }),
  });
}

export async function increaseServiceOfferingStock(
  offering: ServiceOffering,
  addQty = 5
): Promise<number> {
  const next = Math.min(999, (offering.stock ?? 0) + Math.max(1, addQty));
  await apiFetch(`/api/services/offerings/${encodeURIComponent(offering.offeringId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ stock: next, status: 'active' }),
  });
  return next;
}

export interface CreateServiceBookingResult {
  bookingId: string;
  bookingNumber: string;
  completionOtp: string;
  notifiedCount: number;
  alertsSent: number;
  notifiedBusinesses: string[];
  booking: ServiceBooking;
}

export async function createServiceBookingWithAlerts(input: {
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  serviceAddress: string;
  city: string;
  postalCode: string;
  lat: number;
  lng: number;
  hasCoords: boolean;
  category: ServiceCategory;
  serviceTitle: string;
  packageId: string;
  offeringProviderId?: string;
  durationMins: number;
  price: number;
  paymentMethod: PaymentMethod;
  scheduledDate: string;
  scheduledSlot: string;
  notes: string;
  onlineProviders?: ServiceProviderProfile[];
  preferredProviderId?: string;
  selectedTasks?: ServiceCostItem[];
}): Promise<CreateServiceBookingResult> {
  const res = await apiFetch<{ booking: ServiceBooking; alertsSent: number }>(
    '/api/services/bookings',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  const booking = normalizeTimestamps(res.booking);
  const count = res.alertsSent ?? booking.notifiedCount ?? 0;
  return {
    bookingId: booking.bookingId,
    bookingNumber: booking.bookingNumber,
    completionOtp: booking.completionOtp,
    notifiedCount: count,
    alertsSent: count,
    notifiedBusinesses: [],
    booking,
  };
}

export async function markServiceAlertSeen(alertId: string): Promise<void> {
  await apiFetch(`/api/services/alerts/${encodeURIComponent(alertId)}/seen`, {
    method: 'POST',
  });
}

export async function declineServiceAlert(alertId: string): Promise<void> {
  await apiFetch(`/api/services/alerts/${encodeURIComponent(alertId)}/decline`, {
    method: 'POST',
  });
}

export async function acceptServiceBookingAtomic(
  alert: ServiceAlert,
  _provider: ServiceProviderProfile
): Promise<{ accepted: boolean; reason: string }> {
  try {
    const booking = await apiFetch<ServiceBooking>(
      `/api/services/alerts/${encodeURIComponent(alert.alertId)}/accept`,
      { method: 'POST' }
    );
    return {
      accepted: true,
      reason: `Booking ${booking.bookingNumber} confirmed! Full customer address unlocked.`,
    };
  } catch (err) {
    return {
      accepted: false,
      reason: err instanceof Error ? err.message : 'This job is no longer available.',
    };
  }
}

export async function advanceServiceBookingStatus(
  bookingOrId: ServiceBooking | string,
  nextStatus: ServiceBookingStatus,
  providerOrOtp?: ServiceProviderProfile | string | null
): Promise<void> {
  const bookingId = typeof bookingOrId === 'string' ? bookingOrId : bookingOrId.bookingId;
  const otp =
    typeof providerOrOtp === 'string'
      ? providerOrOtp
      : typeof bookingOrId === 'object'
        ? bookingOrId.completionOtp
        : undefined;
  await apiFetch(`/api/services/bookings/${encodeURIComponent(bookingId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: nextStatus, otp }),
  });
}

export async function cancelServiceBookingByBuyer(booking: ServiceBooking): Promise<void> {
  await apiFetch(`/api/services/bookings/${encodeURIComponent(booking.bookingId)}/cancel`, {
    method: 'POST',
  });
}

export async function submitServiceBookingEstimate(
  bookingId: string,
  payload: {
    visitingCharge: number;
    serviceCharge: number;
    quotedEstimateAmount: number;
    quotedBreakdownNote: string;
  }
): Promise<ServiceBooking> {
  return apiFetch<ServiceBooking>(
    `/api/services/bookings/${encodeURIComponent(bookingId)}/estimate`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function approveServiceBookingEstimate(bookingId: string): Promise<ServiceBooking> {
  return apiFetch<ServiceBooking>(
    `/api/services/bookings/${encodeURIComponent(bookingId)}/approve-estimate`,
    {
      method: 'POST',
    }
  );
}

export function sortByTimestampDesc<T extends { createdAt?: Timestamp | string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const am =
      a.createdAt && typeof (a.createdAt as Timestamp).toMillis === 'function'
        ? (a.createdAt as Timestamp).toMillis()
        : typeof a.createdAt === 'string'
          ? Date.parse(a.createdAt) || 0
          : 0;
    const bm =
      b.createdAt && typeof (b.createdAt as Timestamp).toMillis === 'function'
        ? (b.createdAt as Timestamp).toMillis()
        : typeof b.createdAt === 'string'
          ? Date.parse(b.createdAt) || 0
          : 0;
    return bm - am;
  });
}
