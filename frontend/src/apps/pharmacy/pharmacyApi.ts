import { createVerticalApiClient, type VerticalAppDescriptor } from '../shared/verticalApiClient';

export const PHARMACY_APP_DESCRIPTOR: VerticalAppDescriptor = {
  key: 'medicines',
  section: 'pharmacy',
  label: 'Health & Pharmacy',
  apiBase: '/api/pharmacy',
  slaBadge: 'Same-Day · Within 1–2 hrs',
  radiusKm: 20,
  tables: {
    items: 'medicine_items',
    cart: 'medicine_cart_items',
    orders: 'medicine_orders',
  },
};

export const pharmacyAppApi = createVerticalApiClient(PHARMACY_APP_DESCRIPTOR);
