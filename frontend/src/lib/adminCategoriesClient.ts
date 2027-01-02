import { apiFetch } from './firebase';
import type { ServiceOffering } from '../types';

export interface AdminServiceOffering extends ServiceOffering {
  serviceCode?: string;
}

export async function fetchAdminServiceOfferings(): Promise<AdminServiceOffering[]> {
  return apiFetch<AdminServiceOffering[]>('/api/services/admin/offerings', { method: 'GET' });
}

export async function updateServiceOfferingByAdmin(
  offeringId: string,
  payload: Partial<{
    title: string;
    category: string;
    description: string;
    city: string;
    price: number;
    mrp: number;
    warrantyDays: number;
    stock: number;
    status: 'active' | 'paused' | 'inactive';
  }>
): Promise<AdminServiceOffering> {
  return apiFetch<AdminServiceOffering>(
    `/api/services/admin/offerings/${encodeURIComponent(offeringId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateServiceStatusByAdmin(
  offeringId: string,
  status: 'active' | 'paused' | 'inactive'
): Promise<AdminServiceOffering> {
  return apiFetch<AdminServiceOffering>(
    `/api/services/admin/offerings/${encodeURIComponent(offeringId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export async function softDeleteServiceByAdmin(
  offeringId: string
): Promise<{ ok: boolean; softDeleted: boolean; status: string; offering: AdminServiceOffering }> {
  return apiFetch(`/api/services/admin/offerings/${encodeURIComponent(offeringId)}`, {
    method: 'DELETE',
  });
}

export interface AdminAffiliateExtraStore {
  store: string;
  label: string;
  price: number;
  rating?: number;
  url?: string;
}

export interface AdminAffiliateProduct {
  id: string;
  brand: string;
  title: string;
  category: string;
  subCategory: string;
  description?: string;
  mrp: number;
  amazonPrice: number;
  flipkartPrice: number;
  imageUrl: string;
  source: string;
  active?: boolean;
  status?: 'active' | 'inactive' | string;
  amazonAsin?: string;
  flipkartPid?: string;
  amazonDirectUrl?: string;
  flipkartDirectUrl?: string;
  extraStores?: AdminAffiliateExtraStore[];
  matchKeywords?: string[];
  updatedAt?: string;
}

export interface AdminAffiliateWritePayload {
  title?: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  description?: string;
  imageUrl?: string;
  mrp?: number;
  amazonPrice?: number;
  flipkartPrice?: number;
  amazonAsin?: string;
  flipkartPid?: string;
  amazonDirectUrl?: string;
  flipkartDirectUrl?: string;
  extraStores?: AdminAffiliateExtraStore[];
  matchKeywords?: string[] | string;
  event?: string;
}

export async function fetchAdminAffiliateProducts(): Promise<AdminAffiliateProduct[]> {
  return apiFetch<AdminAffiliateProduct[]>('/api/affiliate/admin/products', { method: 'GET' });
}

export async function createAffiliateProductByAdmin(
  payload: AdminAffiliateWritePayload
): Promise<{ ok?: boolean; product?: AdminAffiliateProduct }> {
  return apiFetch('/api/affiliate/admin/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAffiliatePricesByAdmin(
  productId: string,
  payload: AdminAffiliateWritePayload
): Promise<{ product?: AdminAffiliateProduct }> {
  return apiFetch(`/api/affiliate/admin/products/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function runAffiliateDiscoveryByAdmin(): Promise<{
  ok?: boolean;
  added?: number;
  updated?: number;
  batch?: string;
  totalAffiliateProducts?: number;
}> {
  return apiFetch('/api/affiliate/admin/discovery/run', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function updateAffiliateStatusByAdmin(
  productId: string,
  active: boolean
): Promise<{ ok: boolean; active: boolean; status: string; product?: AdminAffiliateProduct }> {
  return apiFetch(`/api/affiliate/admin/products/${encodeURIComponent(productId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ active, status: active ? 'active' : 'inactive' }),
  });
}

export async function softDeleteAffiliateProductByAdmin(
  productId: string
): Promise<{ ok: boolean; softDeleted: boolean; active: boolean; status: string }> {
  return apiFetch(`/api/affiliate/admin/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
}
