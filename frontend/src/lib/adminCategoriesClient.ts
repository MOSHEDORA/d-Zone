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

export interface AdminAffiliateProduct {
  id: string;
  brand: string;
  title: string;
  category: string;
  subCategory: string;
  mrp: number;
  amazonPrice: number;
  flipkartPrice: number;
  imageUrl: string;
  source: string;
  active?: boolean;
  status?: 'active' | 'inactive' | string;
  amazonAsin?: string;
  flipkartPid?: string;
  updatedAt?: string;
}

export async function fetchAdminAffiliateProducts(): Promise<AdminAffiliateProduct[]> {
  return apiFetch<AdminAffiliateProduct[]>('/api/affiliate/admin/products', { method: 'GET' });
}

export async function updateAffiliatePricesByAdmin(
  productId: string,
  payload: { amazonPrice?: number; flipkartPrice?: number; event?: string }
): Promise<{ product?: AdminAffiliateProduct }> {
  return apiFetch(`/api/affiliate/admin/products/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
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
