export type FeatureStatus = 'ACTIVE' | 'COMING_SOON' | 'HIDDEN';

export type VerticalFeatureKey =
  | 'marketplace'
  | 'kirana'
  | 'reuse'
  | 'food'
  | 'pharmacy'
  | 'home_services'
  | 'logistics'
  | 'volunteer';

export interface VerticalFeatureConfig {
  featureKey: VerticalFeatureKey | string;
  displayName: string;
  status: FeatureStatus;
  launchCity: string;
  bannerMessage: string;
  description: string;
  sortOrder: number;
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface FeatureAvailabilityPayload {
  launchCity: string;
  statusMap: Record<string, FeatureStatus>;
  activeVerticals: string[];
  comingSoonVerticals: string[];
  features: VerticalFeatureConfig[];
}

export const DEFAULT_FEATURE_CONFIG: FeatureAvailabilityPayload = {
  launchCity: 'Kakinada',
  statusMap: {
    marketplace: 'ACTIVE',
    kirana: 'ACTIVE',
    reuse: 'ACTIVE',
    food: 'COMING_SOON',
    pharmacy: 'COMING_SOON',
    home_services: 'COMING_SOON',
    logistics: 'COMING_SOON',
    volunteer: 'COMING_SOON',
  },
  activeVerticals: ['marketplace', 'kirana', 'reuse'],
  comingSoonVerticals: ['food', 'pharmacy', 'home_services', 'logistics', 'volunteer'],
  features: [
    {
      featureKey: 'marketplace',
      displayName: 'Marketplace',
      status: 'ACTIVE',
      launchCity: 'Kakinada',
      bannerMessage: '',
      description: 'General retail, electronics, clothing, home essentials, and accessories from verified local sellers.',
      sortOrder: 1,
    },
    {
      featureKey: 'kirana',
      displayName: 'Kirana / Groceries',
      status: 'ACTIVE',
      launchCity: 'Kakinada',
      bannerMessage: '',
      description: 'Local grocery shops, daily essentials, snacks, and household supplies delivered across Kakinada.',
      sortOrder: 2,
    },
    {
      featureKey: 'reuse',
      displayName: 'D-Zone ReUse',
      status: 'ACTIVE',
      launchCity: 'Kakinada',
      bannerMessage: '',
      description: 'Peer-to-peer second-hand buying and selling with free listings, chat, offers, and ad reporting.',
      sortOrder: 3,
    },
    {
      featureKey: 'food',
      displayName: 'Food & Dining',
      status: 'COMING_SOON',
      launchCity: 'Kakinada',
      bannerMessage: 'Food & Dining is launching soon in Kakinada! We are onboarding trusted local restaurants.',
      description: 'Fresh meals from local restaurants, tiffin centers, and bakeries.',
      sortOrder: 4,
    },
    {
      featureKey: 'pharmacy',
      displayName: 'Health & Pharmacy',
      status: 'COMING_SOON',
      launchCity: 'Kakinada',
      bannerMessage: 'Health & Pharmacy is launching soon in Kakinada! Licensed local pharmacies are being verified.',
      description: 'OTC wellness essentials and prescription-assisted local pharmacy delivery.',
      sortOrder: 5,
    },
    {
      featureKey: 'home_services',
      displayName: 'Home Services',
      status: 'COMING_SOON',
      launchCity: 'Kakinada',
      bannerMessage: 'Home Services is launching soon in Kakinada! Skilled local professionals are registering now.',
      description: 'Verified local electricians, plumbers, AC technicians, mechanics, and home helpers.',
      sortOrder: 6,
    },
    {
      featureKey: 'logistics',
      displayName: 'Logistics & Delivery',
      status: 'COMING_SOON',
      launchCity: 'Kakinada',
      bannerMessage: 'Standalone Logistics & Courier booking is launching soon in Kakinada. Local Marketplace & Kirana delivery remains active.',
      description: 'Standalone parcel booking and third-party courier hub partner module.',
      sortOrder: 7,
    },
    {
      featureKey: 'volunteer',
      displayName: 'Volunteer & Care Hub',
      status: 'COMING_SOON',
      launchCity: 'Kakinada',
      bannerMessage: 'Volunteer & Care Hub is launching soon in Kakinada! Stay tuned for community drives and donor alerts.',
      description: 'Community blood donor registry, food sharing alerts, and local volunteer drives.',
      sortOrder: 8,
    },
  ],
};

export function getFeatureStatus(
  payload: FeatureAvailabilityPayload | null | undefined,
  key: string
): FeatureStatus {
  const norm = key.trim().toLowerCase().replace('-', '_');
  const mapped =
    norm === 'medicines' ? 'pharmacy'
    : norm === 'groceries' ? 'kirana'
    : norm === 'services' ? 'home_services'
    : norm === 'classifieds' || norm === 'old_products' ? 'reuse'
    : norm === 'others' ? 'marketplace'
    : norm;
  const src = payload?.statusMap || DEFAULT_FEATURE_CONFIG.statusMap;
  return src[mapped] || DEFAULT_FEATURE_CONFIG.statusMap[mapped] || 'COMING_SOON';
}

export function isFeatureActive(
  payload: FeatureAvailabilityPayload | null | undefined,
  key: string
): boolean {
  return getFeatureStatus(payload, key) === 'ACTIVE';
}

export function findFeatureMeta(
  payload: FeatureAvailabilityPayload | null | undefined,
  key: string
): VerticalFeatureConfig {
  const norm = key.trim().toLowerCase().replace('-', '_');
  const mapped =
    norm === 'medicines' ? 'pharmacy'
    : norm === 'groceries' ? 'kirana'
    : norm === 'services' ? 'home_services'
    : norm === 'classifieds' || norm === 'old_products' ? 'reuse'
    : norm === 'others' ? 'marketplace'
    : norm;
  const list = payload?.features?.length ? payload.features : DEFAULT_FEATURE_CONFIG.features;
  return (
    list.find((f) => f.featureKey === mapped) ||
    DEFAULT_FEATURE_CONFIG.features.find((f) => f.featureKey === mapped) || {
      featureKey: mapped,
      displayName: mapped,
      status: 'COMING_SOON',
      launchCity: payload?.launchCity || 'Kakinada',
      bannerMessage: `This service is launching soon in ${payload?.launchCity || 'Kakinada'}.`,
      description: '',
      sortOrder: 99,
    }
  );
}

export async function fetchPublicFeatures(): Promise<FeatureAvailabilityPayload> {
  const res = await fetch('/api/features');
  if (!res.ok) return DEFAULT_FEATURE_CONFIG;
  const data = (await res.json()) as Partial<FeatureAvailabilityPayload>;
  if (!data || !data.statusMap || !Array.isArray(data.features)) {
    return DEFAULT_FEATURE_CONFIG;
  }
  return {
    launchCity: data.launchCity || 'Kakinada',
    statusMap: { ...DEFAULT_FEATURE_CONFIG.statusMap, ...data.statusMap },
    activeVerticals: data.activeVerticals || DEFAULT_FEATURE_CONFIG.activeVerticals,
    comingSoonVerticals: data.comingSoonVerticals || DEFAULT_FEATURE_CONFIG.comingSoonVerticals,
    features: data.features,
  };
}

export async function updateAdminFeature(
  token: string,
  featureKey: string,
  patch: { status?: FeatureStatus; launchCity?: string; bannerMessage?: string }
): Promise<FeatureAvailabilityPayload> {
  const res = await fetch(`/api/features/admin/${encodeURIComponent(featureKey)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update vertical availability.');
  }
  return data.payload as FeatureAvailabilityPayload;
}
