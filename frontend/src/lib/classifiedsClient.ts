import { apiFetch } from './firebase';

export const CLASSIFIED_IMAGE_PREFIX = 'classified-img://';

export const CLASSIFIED_CATEGORIES = [
  'Cars & Bikes',
  'Mobiles & Tablets',
  'Electronics & Appliances',
  'Furniture & Home',
  'Fashion & Accessories',
  'Books & Sports',
  'Rentals & Property',
  'Others',
] as const;

export type ClassifiedCategory = (typeof CLASSIFIED_CATEGORIES)[number];

export const CLASSIFIED_CONDITIONS = [
  'Like New',
  'Gently Used',
  'Used',
  'For Parts',
] as const;

export interface ClassifiedListing {
  listingId: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  hidePhone: boolean;
  title: string;
  category: string;
  subCategory: string;
  brand: string;
  conditionGrade: string;
  purchaseYear?: number | null;
  itemAge: string;
  hasBill: boolean;
  hasBox: boolean;
  hasWarranty: boolean;
  warrantyDetails: string;
  description: string;
  price: number;
  negotiable: boolean;
  freeGiveaway: boolean;
  city: string;
  area: string;
  pincode: string;
  imageUrl: string;
  imageUrls: string[];
  status: 'active' | 'reserved' | 'sold' | 'paused' | 'removed' | 'inactive';
  buyerId?: string | null;
  buyerName?: string | null;
  soldPrice?: number | null;
  soldAt?: string | null;
  viewsCount: number;
  favoritesCount: number;
  isFeatured: boolean;
  isFavorited: boolean;
  bumpedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClassifiedThread {
  threadId: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  listingPrice: number;
  listingStatus: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  myRole: 'buyer' | 'seller';
  lastMessage: string;
  lastMessageType: string;
  lastOfferAmount?: number | null;
  lastMessageAt: string;
  unreadCount: number;
  pendingOffers: number;
}

export interface ClassifiedMessage {
  messageId: string;
  threadId: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  listingPrice: number;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  senderId: string;
  senderName: string;
  senderRole: 'buyer' | 'seller';
  messageType: 'text' | 'offer' | 'offer_accepted' | 'offer_declined' | 'deal_closed' | 'system';
  text: string;
  offerAmount?: number | null;
  offerStatus?: 'pending' | 'accepted' | 'declined' | 'countered' | null;
  read?: boolean;
  createdAt: string;
}

export interface ClassifiedStats {
  activeAds: number;
  reservedAds: number;
  soldDeals: number;
  citiesCount: number;
  cities: string[];
}

const imageCache = new Map<string, string>();
const inflightImages = new Map<string, Promise<string | null>>();

export function isClassifiedImgRef(url?: string | null): boolean {
  return Boolean(url && url.startsWith(CLASSIFIED_IMAGE_PREFIX));
}

export async function resolveClassifiedImage(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (!isClassifiedImgRef(url)) return url;
  const id = url.slice(CLASSIFIED_IMAGE_PREFIX.length);
  if (!id) return null;
  if (imageCache.has(id)) return imageCache.get(id)!;
  if (inflightImages.has(id)) return inflightImages.get(id)!;
  const p = (async () => {
    try {
      const res = await apiFetch<{ dataUrl?: string }>(
        `/api/classifieds/images/${encodeURIComponent(id)}`,
        { method: 'GET' },
        false
      );
      if (res?.dataUrl) {
        imageCache.set(id, res.dataUrl);
        return res.dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightImages.delete(id);
    }
  })();
  inflightImages.set(id, p);
  return p;
}

export async function uploadClassifiedImage(dataUrl: string, fileName: string, mimeType: string) {
  return apiFetch<{ imageId: string; ref: string }>('/api/classifieds/images', {
    method: 'POST',
    body: JSON.stringify({ dataUrl, fileName, mimeType }),
  });
}

export async function fetchClassifiedStats(): Promise<ClassifiedStats> {
  return apiFetch<ClassifiedStats>('/api/classifieds/stats', { method: 'GET' }, false);
}

export async function fetchClassifiedListings(filters: {
  q?: string;
  category?: string;
  city?: string;
  condition?: string;
  minPrice?: string;
  maxPrice?: string;
  negotiable?: boolean;
  freeOnly?: boolean;
  sort?: string;
  includeSold?: boolean;
}): Promise<ClassifiedListing[]> {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.category && filters.category !== 'All') params.set('category', filters.category);
  if (filters.city && filters.city !== 'All') params.set('city', filters.city);
  if (filters.condition && filters.condition !== 'All') params.set('condition', filters.condition);
  if (filters.minPrice) params.set('minPrice', filters.minPrice);
  if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
  if (filters.negotiable) params.set('negotiable', 'true');
  if (filters.freeOnly) params.set('freeOnly', 'true');
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.includeSold) params.set('includeSold', 'true');
  return apiFetch<ClassifiedListing[]>(`/api/classifieds/listings?${params.toString()}`, { method: 'GET' }, false);
}

export async function fetchClassifiedDetail(listingId: string, trackView = true): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>(
    `/api/classifieds/listings/${encodeURIComponent(listingId)}?trackView=${trackView}`,
    { method: 'GET' },
    false
  );
}

export async function createClassifiedAd(payload: Record<string, unknown>): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>('/api/classifieds/listings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateClassifiedAd(listingId: string, payload: Record<string, unknown>): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>(`/api/classifieds/listings/${encodeURIComponent(listingId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateClassifiedStatus(
  listingId: string,
  payload: { status: string; buyerId?: string; buyerName?: string; soldPrice?: number }
): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>(`/api/classifieds/listings/${encodeURIComponent(listingId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function bumpClassifiedAd(listingId: string): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>(`/api/classifieds/listings/${encodeURIComponent(listingId)}/bump`, {
    method: 'POST',
  });
}

export async function deleteClassifiedAd(listingId: string): Promise<void> {
  await apiFetch(`/api/classifieds/listings/${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
  });
}

export async function fetchMyAds(): Promise<ClassifiedListing[]> {
  return apiFetch<ClassifiedListing[]>('/api/classifieds/my-ads', { method: 'GET' });
}

export async function fetchMyPurchases(): Promise<ClassifiedListing[]> {
  return apiFetch<ClassifiedListing[]>('/api/classifieds/my-purchases', { method: 'GET' });
}

export async function fetchClassifiedFavorites(): Promise<ClassifiedListing[]> {
  return apiFetch<ClassifiedListing[]>('/api/classifieds/favorites', { method: 'GET' });
}

export async function toggleClassifiedFavorite(listingId: string): Promise<{ favorited: boolean; favoritesCount: number }> {
  return apiFetch(`/api/classifieds/listings/${encodeURIComponent(listingId)}/favorite`, {
    method: 'POST',
  });
}

export async function fetchClassifiedThreads(): Promise<ClassifiedThread[]> {
  return apiFetch<ClassifiedThread[]>('/api/classifieds/threads', { method: 'GET' });
}

export async function fetchThreadMessages(threadId: string): Promise<ClassifiedMessage[]> {
  return apiFetch<ClassifiedMessage[]>(
    `/api/classifieds/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'GET' }
  );
}

export async function sendClassifiedMessage(
  listingId: string,
  payload: {
    buyerId?: string;
    buyerName?: string;
    senderName?: string;
    messageType?: 'text' | 'offer';
    text?: string;
    offerAmount?: number;
  }
): Promise<ClassifiedMessage> {
  return apiFetch<ClassifiedMessage>(
    `/api/classifieds/listings/${encodeURIComponent(listingId)}/messages`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function respondClassifiedOffer(
  messageId: string,
  payload: { action: 'accept' | 'decline' | 'counter'; counterAmount?: number; reserveListing?: boolean }
) {
  return apiFetch<{ updatedOffer: ClassifiedMessage; reply: ClassifiedMessage }>(
    `/api/classifieds/messages/${encodeURIComponent(messageId)}/offer`,
    { method: 'PATCH', body: JSON.stringify(payload) }
  );
}

export async function reportClassifiedAd(listingId: string, reason: string, details: string) {
  return apiFetch(`/api/classifieds/listings/${encodeURIComponent(listingId)}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason, details }),
  });
}

export async function fetchAdminClassifiedListings(): Promise<ClassifiedListing[]> {
  return apiFetch<ClassifiedListing[]>('/api/classifieds/admin/listings', { method: 'GET' });
}

export async function updateClassifiedByAdmin(
  listingId: string,
  payload: Record<string, unknown>
): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>(
    `/api/classifieds/admin/listings/${encodeURIComponent(listingId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) }
  );
}

export async function updateClassifiedStatusByAdmin(
  listingId: string,
  status: ClassifiedListing['status']
): Promise<ClassifiedListing> {
  return apiFetch<ClassifiedListing>(
    `/api/classifieds/admin/listings/${encodeURIComponent(listingId)}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) }
  );
}

export async function softDeleteClassifiedByAdmin(
  listingId: string
): Promise<{ ok: boolean; softDeleted: boolean; status: string; listingId: string }> {
  return apiFetch(`/api/classifieds/admin/listings/${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
  });
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Recently';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
