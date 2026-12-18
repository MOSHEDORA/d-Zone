import { createVerticalApiClient, type VerticalAppDescriptor } from '../shared/verticalApiClient';

export const KIRANA_APP_DESCRIPTOR: VerticalAppDescriptor = {
  key: 'kirana',
  section: 'groceries',
  label: 'Groceries & Kirana',
  apiBase: '/api/kirana',
  slaBadge: 'Same-Day · 15–45 mins',
  radiusKm: 20,
  tables: {
    items: 'kirana_items',
    cart: 'kirana_cart_items',
    orders: 'kirana_orders',
  },
};

export const kiranaAppApi = createVerticalApiClient(KIRANA_APP_DESCRIPTOR);
