import {
  focusToDefaultCategories,
  getProductSizeStock,
  normalizeCategory,
  SCHEMA_LIMITS,
  VALID_CATEGORIES,
  writeLocalSellerCategories,
  type AccountMode,
  type CartItem,
  type EmployeeDepartment,
  type EmployeeStatus,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceEntryType,
  type GarmentSize,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type PayoutMethod,
  type Product,
  type ProductCategory,
  type SellerCategoryFocus,
  type SellerPayoutAccount,
  type SellerStore,
  type SettlementCycle,
  type SizeStockMap,
} from '../types';
import { apiFetch } from './firebase';
import { normalizeTimestamps } from './timestamp';
import { getVerticalAppForCategory, getVerticalAppForKey } from '../apps';

export interface SaveUserProfileInput {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  accountMode: AccountMode;
  isNew: boolean;
}

export async function saveUserProfile(input: SaveUserProfileInput): Promise<void> {
  if (!input.displayName.trim()) throw new Error('Please enter your full name.');
  if (input.email.trim().length < 3) throw new Error('A valid account email is required.');
  await apiFetch('/api/store/profile', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function ensureUserProfileExists(
  user: {
    uid: string;
    displayName: string | null;
    email: string | null;
  },
  preferredMode: AccountMode = 'buyer'
): Promise<boolean> {
  try {
    await apiFetch('/api/store/profile', {
      method: 'PUT',
      body: JSON.stringify({
        displayName: user.displayName || user.email?.split('@')[0] || 'D-Zone Member',
        email: user.email || '',
        accountMode: preferredMode,
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function checkSellerStoreExists(sellerId: string): Promise<boolean> {
  try {
    const data = await apiFetch<SellerStore | null>(
      `/api/store/sellers/${encodeURIComponent(sellerId)}`,
      { method: 'GET' },
      false
    );
    return Boolean(data && data.sellerId);
  } catch {
    return false;
  }
}

export interface SaveSellerStoreInput {
  sellerId: string;
  storeName: string;
  tagline: string;
  categoryFocus: SellerCategoryFocus;
  registeredCategories?: ProductCategory[];
  addressLine?: string;
  city: string;
  postalCode?: string;
  gstVerified: boolean;
  isNew: boolean;
}

function sanitizeRegisteredCategories(
  categories: ProductCategory[] | undefined,
  categoryFocus: SellerCategoryFocus
): ProductCategory[] {
  const seen = new Set<ProductCategory>();
  const out: ProductCategory[] = [];
  const push = (c: ProductCategory) => {
    if ((VALID_CATEGORIES as readonly string[]).includes(c) && !seen.has(c) && out.length < 12) {
      seen.add(c);
      out.push(c);
    }
  };
  if (Array.isArray(categories)) {
    for (const c of categories) push(c);
  }
  for (const c of focusToDefaultCategories(categoryFocus)) {
    push(c);
  }
  return out;
}

export async function saveSellerStore(input: SaveSellerStoreInput): Promise<void> {
  const sanitizedCats = sanitizeRegisteredCategories(
    input.registeredCategories,
    input.categoryFocus
  );
  if (sanitizedCats.length > 0) {
    writeLocalSellerCategories(input.sellerId, sanitizedCats);
  }
  await apiFetch('/api/store/seller/store', {
    method: 'PUT',
    body: JSON.stringify({
      storeName: input.storeName.trim(),
      tagline: input.tagline.trim(),
      categoryFocus: input.categoryFocus,
      registeredCategories: sanitizedCats,
      ...(input.addressLine !== undefined ? { addressLine: input.addressLine.trim() } : {}),
      city: input.city.trim(),
      ...(input.postalCode !== undefined ? { postalCode: input.postalCode.replace(/\s+/g, '').trim() } : {}),
      gstVerified: input.gstVerified,
    }),
  });
}

export async function registerSellerCategories(
  storeOrSellerId: SellerStore | string,
  categories: ProductCategory[]
): Promise<ProductCategory[]> {
  const sellerId = typeof storeOrSellerId === 'string' ? storeOrSellerId : storeOrSellerId.sellerId;
  const clean = categories.filter((c) => (VALID_CATEGORIES as readonly string[]).includes(c)).slice(0, 12);
  if (clean.length === 0) throw new Error('Select at least one category.');
  writeLocalSellerCategories(sellerId, clean);
  await apiFetch('/api/store/seller/categories', {
    method: 'POST',
    body: JSON.stringify({ categories: clean }),
  });
  return clean;
}

export interface SavePayoutAccountInput {
  sellerId: string;
  beneficiaryName: string;
  bankName: string;
  accountLast4: string;
  ifscCode: string;
  upiId: string;
  gstNumber: string;
  settlementCycle: SettlementCycle;
  isNew?: boolean;
}

export async function saveSellerPayoutAccount(input: SavePayoutAccountInput): Promise<void> {
  await apiFetch('/api/store/seller/payout-profile', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export interface ProductFormInput {
  title: string;
  brand: string;
  category: ProductCategory;
  subCategory: string;
  description: string;
  price: number;
  mrp: number;
  stock?: number;
  stockPincode?: string;
  sizes: GarmentSize[];
  sizeStock: SizeStockMap;
  color: string;
  fabric: string;
  attributes?: Record<string, string>;
  imageUrl?: string;
  imageUrls: string[];
  status: 'active' | 'paused' | 'inactive';
}

export interface CreateProductResult {
  productId: string;
  restocked: boolean;
  totalStock: number;
}

export async function createProductListing(
  _sellerId: string,
  _storeName: string,
  input: ProductFormInput
): Promise<CreateProductResult> {
  const imgs = input.imageUrls?.length ? input.imageUrls : input.imageUrl ? [input.imageUrl] : [];
  const created = await apiFetch<Product>('/api/store/products', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      category: normalizeCategory(input.category),
      stockPincode: (input.stockPincode || '').replace(/\s+/g, '').trim(),
      imageUrl: imgs[0] || '',
      imageUrls: imgs,
    }),
  });
  return {
    productId: created.productId,
    restocked: false,
    totalStock: created.stock,
  };
}

export async function updateProductListing(
  productId: string,
  _storeName: string,
  input: ProductFormInput
): Promise<void> {
  const imgs = input.imageUrls?.length ? input.imageUrls : input.imageUrl ? [input.imageUrl] : [];
  await apiFetch(`/api/store/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...input,
      category: normalizeCategory(input.category),
      stockPincode: (input.stockPincode || '').replace(/\s+/g, '').trim(),
      imageUrl: imgs[0] || '',
      imageUrls: imgs,
    }),
  });
}

export async function updateProductFromExtractedUrl(
  product: Product,
  patch: {
    title?: string;
    brand?: string;
    category?: ProductCategory;
    subCategory?: string;
    description?: string;
    price?: number;
    mrp?: number;
    color?: string;
    fabric?: string;
    imageUrl?: string;
    imageUrls?: string[];
  }
): Promise<void> {
  const nextImages =
    patch.imageUrls && patch.imageUrls.length > 0
      ? patch.imageUrls
      : patch.imageUrl
        ? [patch.imageUrl]
        : product.imageUrls;
  await apiFetch(`/api/store/products/${encodeURIComponent(product.productId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...patch,
      imageUrls: nextImages,
    }),
  });
}

export interface AdminProductEditInput {
  title?: string;
  brand?: string;
  category?: ProductCategory;
  subCategory?: string;
  description?: string;
  price?: number;
  mrp?: number;
  stock?: number;
  stockPincode?: string;
  sizeStock?: SizeStockMap;
  status?: 'active' | 'paused' | 'inactive';
  imageUrl?: string;
  imageUrls?: string[];
}

export async function updateProductByAdmin(
  productId: string,
  patch: AdminProductEditInput
): Promise<Product> {
  return apiFetch<Product>(`/api/store/admin/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: JSON.stringify(
      patch.category ? { ...patch, category: normalizeCategory(patch.category) } : patch
    ),
  });
}

export async function softDeleteProductByAdmin(
  productId: string
): Promise<{ ok: boolean; softDeleted: boolean; status: string; product: Product }> {
  return apiFetch(`/api/store/admin/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
}

export async function markProductOutOfStock(product: Product): Promise<void> {
  const zeroMap: Record<string, number> = {};
  for (const sz of product.sizes || ['Standard']) zeroMap[sz] = 0;
  await apiFetch(`/api/store/products/${encodeURIComponent(product.productId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ stock: 0, sizeStock: zeroMap }),
  });
}

export async function increaseProductStock(product: Product, addQty = 1): Promise<number> {
  const current = getProductSizeStock(product);
  const firstSize = product.sizes?.[0] || 'Standard';
  const nextMap = { ...current, [firstSize]: (current[firstSize] ?? 0) + Math.max(1, addQty) };
  const total = Object.values(nextMap).reduce((s, v) => s + (Number(v) || 0), 0);
  await apiFetch(`/api/store/products/${encodeURIComponent(product.productId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sizeStock: nextMap, stock: total, status: 'active' }),
  });
  return total;
}

export async function addOrIncrementCartItem(
  _userId: string,
  product: Product,
  size: GarmentSize,
  quantityOrCart: number | CartItem[] = 1
): Promise<void> {
  const quantity = Array.isArray(quantityOrCart) ? 1 : quantityOrCart;
  const appClient = getVerticalAppForCategory(product.category);
  await appClient.addToCart(product.productId, size, quantity);
}

export async function updateCartItemQuantity(
  _userId: string,
  cartItemId: string,
  quantity: number,
  verticalOrCategory?: string
): Promise<void> {
  if (verticalOrCategory) {
    await getVerticalAppForKey(verticalOrCategory).updateCartQty(cartItemId, quantity);
    return;
  }
  await apiFetch(`/api/store/cart/${encodeURIComponent(cartItemId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity }),
  });
}

export async function removeCartItem(
  _userId: string,
  cartItemId: string,
  verticalOrCategory?: string
): Promise<void> {
  if (verticalOrCategory) {
    await getVerticalAppForKey(verticalOrCategory).removeCartItem(cartItemId);
    return;
  }
  await apiFetch(`/api/store/cart/${encodeURIComponent(cartItemId)}`, {
    method: 'DELETE',
  });
}

export async function toggleWishlistProduct(
  _userId: string,
  product: Product,
  _isWishlisted: boolean
): Promise<void> {
  await apiFetch('/api/store/wishlist/toggle', {
    method: 'POST',
    body: JSON.stringify({ productId: product.productId }),
  });
}

export interface CreatedOrderSummary {
  orderId: string;
  orderNumber: string;
  sellerId: string;
  storeName: string;
  productId: string;
  productTitle: string;
  category: string;
  size: GarmentSize;
  quantity: number;
  totalAmount: number;
}

export interface CheckoutInput {
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  paymentMethod: PaymentMethod;
  cartItems: CartItem[];
  productsById: Record<string, Product>;
  vertical?: string;
  cartItemIds?: string[];
  couponCode?: string;
  redeemLoyaltyPoints?: boolean;
  deliverySpeedMode?: 'normal' | 'quick' | 'scheduled';
  deliverySlot?: string;
  savedCardId?: string;
  cardBrand?: string;
  cardLast4?: string;
  cardHolder?: string;
  cardExpiryMonth?: number;
  cardExpiryYear?: number;
  onOrderCreated?: (order: CreatedOrderSummary) => void;
}

export async function placeOrdersFromCart(input: CheckoutInput): Promise<string[]> {
  const payload = {
    buyerName: input.buyerName.trim().slice(0, SCHEMA_LIMITS.MAX_DISPLAY_NAME),
    buyerPhone: input.buyerPhone.trim().slice(0, SCHEMA_LIMITS.MAX_PHONE),
    shippingAddress: input.shippingAddress.trim().slice(0, SCHEMA_LIMITS.MAX_ADDRESS),
    shippingCity: input.shippingCity.trim().slice(0, SCHEMA_LIMITS.MAX_CITY),
    shippingPostalCode: input.shippingPostalCode.trim().slice(0, SCHEMA_LIMITS.MAX_POSTAL),
    paymentMethod: input.paymentMethod,
    ...(input.couponCode ? { couponCode: input.couponCode } : {}),
    ...(input.redeemLoyaltyPoints ? { redeemLoyaltyPoints: true } : {}),
    ...(input.deliverySpeedMode ? { deliverySpeedMode: input.deliverySpeedMode } : {}),
    ...(input.deliverySlot ? { deliverySlot: input.deliverySlot } : {}),
    ...(input.savedCardId ? { savedCardId: input.savedCardId } : {}),
    ...(input.cardLast4
      ? {
          cardBrand: input.cardBrand || 'Card',
          cardLast4: input.cardLast4.replace(/\D/g, '').slice(-4),
          cardHolder: input.cardHolder || '',
          cardExpiryMonth: input.cardExpiryMonth || 12,
          cardExpiryYear: input.cardExpiryYear || 2029,
        }
      : {}),
  };

  let res: { orders: CreatedOrderSummary[]; orderIds: string[] };
  if (
    input.vertical &&
    input.vertical !== 'services' &&
    !input.couponCode &&
    !input.redeemLoyaltyPoints
  ) {
    const appClient = getVerticalAppForKey(input.vertical);
    res = await appClient.checkout(payload);
  } else {
    res = await apiFetch<{ orders: CreatedOrderSummary[]; orderIds: string[] }>(
      '/api/store/orders/checkout',
      {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          ...(input.vertical ? { vertical: input.vertical } : {}),
          ...(input.cartItemIds && input.cartItemIds.length > 0
            ? { cartItemIds: input.cartItemIds }
            : {}),
        }),
      }
    );
  }
  const created = Array.isArray(res.orders) ? res.orders : [];
  if (input.onOrderCreated) {
    for (const o of created) input.onOrderCreated(o);
  }
  return created.map((o) => o.orderNumber);
}

export async function advanceOrderStatusBySeller(
  order: Order,
  nextStatus: OrderStatus,
  trackingCode?: string
): Promise<void> {
  await apiFetch(`/api/store/orders/${encodeURIComponent(order.orderId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      status: nextStatus,
      trackingCode: trackingCode !== undefined ? trackingCode : order.trackingCode,
    }),
  });
}

export async function cancelOrderByBuyer(orderId: string): Promise<void> {
  await apiFetch(`/api/store/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
  });
}

export async function closeReturnedCancelledOrderBySeller(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/store/orders/${encodeURIComponent(orderId)}/close-return`, {
    method: 'POST',
  });
}

export async function requestSellerPayout(
  _sellerId: string,
  amount: number,
  method: PayoutMethod,
  payoutAccountOrDest: SellerPayoutAccount | string | null,
  note = ''
): Promise<string> {
  if (!payoutAccountOrDest) {
    throw new Error('Please save your bank or UPI settlement profile before requesting a payout.');
  }
  const destinationMasked =
    typeof payoutAccountOrDest === 'string'
      ? payoutAccountOrDest
      : method === 'UPI Instant'
        ? payoutAccountOrDest.upiId || 'UPI'
        : `${payoutAccountOrDest.bankName} •••• ${payoutAccountOrDest.accountLast4}`;
  const res = await apiFetch<{ referenceNo: string }>('/api/store/payouts', {
    method: 'POST',
    body: JSON.stringify({ amount, method, destinationMasked, note }),
  });
  return res.referenceNo || 'PAY-REQUESTED';
}

export async function markPayoutSettled(payoutId: string): Promise<void> {
  await apiFetch(`/api/store/payouts/${encodeURIComponent(payoutId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'settled' }),
  });
}

export async function advancePayoutStatusByAdmin(
  payoutId: string,
  nextStatus: 'processing' | 'settled'
): Promise<void> {
  await apiFetch(`/api/store/payouts/${encodeURIComponent(payoutId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: nextStatus }),
  });
}

export async function updateUserAccountModeByAdmin(
  uid: string,
  accountMode: AccountMode
): Promise<void> {
  await apiFetch(`/api/store/admin/users/${encodeURIComponent(uid)}/account-mode`, {
    method: 'PATCH',
    body: JSON.stringify({ accountMode }),
  });
}

export async function softDeleteUserByAdmin(
  uid: string
): Promise<{ ok: boolean; softDeleted: boolean; status: string; user: UserProfile }> {
  return apiFetch(`/api/store/admin/users/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

export async function updateUserStatusByAdmin(
  uid: string,
  status: 'active' | 'inactive'
): Promise<UserProfile> {
  return apiFetch<UserProfile>(`/api/store/admin/users/${encodeURIComponent(uid)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export interface EmployeeFormInput {
  fullName: string;
  email: string;
  phone: string;
  roleTitle: string;
  department: EmployeeDepartment;
  monthlySalary: number;
  status: EmployeeStatus;
  joinedDate: string;
  notes: string;
}

export async function createEmployee(input: EmployeeFormInput): Promise<string> {
  const res = await apiFetch<{ employeeId: string }>('/api/store/admin/employees', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.employeeId;
}

export async function updateEmployee(
  employeeId: string,
  input: EmployeeFormInput
): Promise<void> {
  await apiFetch(`/api/store/admin/employees/${encodeURIComponent(employeeId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  await apiFetch(`/api/store/admin/employees/${encodeURIComponent(employeeId)}`, {
    method: 'DELETE',
  });
}

export interface FinanceEntryFormInput {
  type: FinanceEntryType;
  category: FinanceCategory;
  amount: number;
  accountName: FinanceAccount;
  counterparty: string;
  relatedUserId?: string;
  entryDate: string;
  notes: string;
}

export async function createFinanceEntry(input: FinanceEntryFormInput): Promise<string> {
  const res = await apiFetch<{ entryId: string }>('/api/store/admin/finance', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.entryId;
}

export async function deleteFinanceEntry(entryId: string): Promise<void> {
  await apiFetch(`/api/store/admin/finance/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  });
}

export async function fetchActiveProducts(): Promise<Product[]> {
  const list = await apiFetch<Product[]>('/api/store/products', { method: 'GET' }, false);
  return normalizeTimestamps(list);
}

export async function fetchSellerProducts(sellerId: string): Promise<Product[]> {
  const list = await apiFetch<Product[]>(
    `/api/store/products?sellerId=${encodeURIComponent(sellerId)}`,
    { method: 'GET' },
    false
  );
  return normalizeTimestamps(list);
}

export async function fetchSellerPayoutAccount(): Promise<SellerPayoutAccount | null> {
  const acc = await apiFetch<SellerPayoutAccount | null>('/api/store/seller/payout-profile', {
    method: 'GET',
  });
  return acc ? normalizeTimestamps(acc) : null;
}

export async function fetchStoreCoupons(): Promise<import('../types').CouponOffer[]> {
  const res = await apiFetch<{ coupons?: import('../types').CouponOffer[] }>(
    '/api/store/coupons',
    { method: 'GET' },
    false
  );
  return Array.isArray(res.coupons) ? res.coupons : [];
}

export async function validateStoreCoupon(payload: {
  couponCode: string;
  subtotal: number;
  vertical?: string;
  redeemLoyaltyPoints?: boolean;
}): Promise<import('../types').CouponValidationResult> {
  return apiFetch<import('../types').CouponValidationResult>('/api/store/coupons/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchShoppingList(): Promise<import('../types').ShoppingListItem[]> {
  return apiFetch<import('../types').ShoppingListItem[]>('/api/store/shopping-list', {
    method: 'GET',
  });
}

export async function toggleShoppingListItem(payload: {
  productId: string;
  size?: string;
  quantity?: number;
}): Promise<{ saved: boolean; items: import('../types').ShoppingListItem[] }> {
  return apiFetch<{ saved: boolean; items: import('../types').ShoppingListItem[] }>(
    '/api/store/shopping-list/toggle',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function addShoppingListAllToCart(): Promise<{ addedCount: number }> {
  return apiFetch<{ addedCount: number }>('/api/store/shopping-list/add-all-to-cart', {
    method: 'POST',
  });
}
