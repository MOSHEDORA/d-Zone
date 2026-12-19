import { apiFetch } from '../../lib/firebase';
import { normalizeTimestamps } from '../../lib/timestamp';
import type { CartItem, Order, Product } from '../../types';
import type { CreatedOrderSummary } from '../../lib/storeService';

export type VerticalSectionId = 'marketplace' | 'groceries' | 'pharmacy' | 'food';
export type VerticalBackendKey = 'marketplace' | 'kirana' | 'medicines' | 'food';

export interface VerticalAppDescriptor {
  key: VerticalBackendKey;
  section: VerticalSectionId;
  label: string;
  apiBase: string;
  slaBadge: string;
  radiusKm: number | null;
  tables: {
    items: string;
    cart: string;
    orders: string;
  };
}

export interface VerticalCheckoutPayload {
  buyerName: string;
  buyerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  paymentMethod: string;
}

export function createVerticalApiClient(descriptor: VerticalAppDescriptor) {
  const base = descriptor.apiBase;

  return {
    descriptor,

    async fetchHealth(): Promise<{
      app: string;
      vertical: string;
      tables: { items: string; cart: string; orders: string };
      counts: Record<string, number>;
    }> {
      return apiFetch(`${base}/health`, {}, false);
    },

    async fetchProducts(): Promise<Product[]> {
      const rows = await apiFetch<Product[]>(`${base}/products`, {}, false);
      return Array.isArray(rows) ? rows.map(normalizeTimestamps) : [];
    },

    async fetchSellers(params?: { lat?: number; lng?: number; city?: string }): Promise<Array<Record<string, unknown>>> {
      const qs = new URLSearchParams();
      if (params?.lat != null) qs.set('lat', String(params.lat));
      if (params?.lng != null) qs.set('lng', String(params.lng));
      if (params?.city) qs.set('city', params.city);
      const query = qs.toString();
      const rows = await apiFetch<Array<Record<string, unknown>>>(`${base}/sellers${query ? `?${query}` : ''}`, {}, false);
      return Array.isArray(rows) ? rows : [];
    },

    async fetchCart(): Promise<CartItem[]> {
      const rows = await apiFetch<CartItem[]>(`${base}/cart`);
      return Array.isArray(rows) ? rows.map(normalizeTimestamps) : [];
    },

    async addToCart(productId: string, size: string, quantity = 1): Promise<CartItem> {
      const row = await apiFetch<CartItem>(`${base}/cart`, {
        method: 'POST',
        body: JSON.stringify({ productId, size, quantity }),
      });
      return normalizeTimestamps(row);
    },

    async updateCartQty(cartItemId: string, quantity: number): Promise<CartItem | null> {
      const row = await apiFetch<CartItem | null>(`${base}/cart/${encodeURIComponent(cartItemId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      return row ? normalizeTimestamps(row) : null;
    },

    async removeCartItem(cartItemId: string): Promise<void> {
      await apiFetch<void>(`${base}/cart/${encodeURIComponent(cartItemId)}`, {
        method: 'DELETE',
      });
    },

    async fetchOrders(): Promise<Order[]> {
      const rows = await apiFetch<Order[]>(`${base}/orders`);
      return Array.isArray(rows) ? rows.map(normalizeTimestamps) : [];
    },

    async checkout(payload: VerticalCheckoutPayload): Promise<{
      vertical: string;
      orderIds: string[];
      orders: CreatedOrderSummary[];
    }> {
      return apiFetch(`${base}/orders/checkout`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };
}

export type VerticalApiClient = ReturnType<typeof createVerticalApiClient>;
