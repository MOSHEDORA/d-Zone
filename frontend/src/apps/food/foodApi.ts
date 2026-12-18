import { createVerticalApiClient, type VerticalAppDescriptor } from '../shared/verticalApiClient';

export const FOOD_APP_DESCRIPTOR: VerticalAppDescriptor = {
  key: 'food',
  section: 'food',
  label: 'Food & Dining',
  apiBase: '/api/food',
  slaBadge: 'Same-Day · 20–45 mins Hot',
  radiusKm: 20,
  tables: {
    items: 'food_items',
    cart: 'food_cart_items',
    orders: 'food_orders',
  },
};

export const foodAppApi = createVerticalApiClient(FOOD_APP_DESCRIPTOR);
