import { createVerticalApiClient, type VerticalAppDescriptor } from '../shared/verticalApiClient';

export const MARKETPLACE_APP_DESCRIPTOR: VerticalAppDescriptor = {
  key: 'marketplace',
  section: 'marketplace',
  label: 'Marketplace (All Others)',
  apiBase: '/api/marketplace',
  slaBadge: 'Delivered in 2–7 Days',
  radiusKm: null,
  tables: {
    items: 'marketplace_other_items',
    cart: 'marketplace_cart_items',
    orders: 'marketplace_orders',
  },
};

export const marketplaceAppApi = createVerticalApiClient(MARKETPLACE_APP_DESCRIPTOR);
