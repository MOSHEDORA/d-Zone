import { auth } from './firebase';
import type { Product } from '../types';

export interface KafkaInfraStatus {
  enabled: boolean;
  bootstrapServers?: string;
  groupId?: string;
  topics?: string[];
  consumerActive?: boolean;
  publishedCount?: number;
  consumedCount?: number;
  failedCount?: number;
  fallbackCount?: number;
  lastPublishedAt?: string;
  lastConsumedAt?: string;
  lastError?: string;
}

export interface SolrInfraStatus {
  enabled: boolean;
  url?: string;
  core?: string;
  reachable?: boolean;
  indexedCount?: number;
  lastIndexedAt?: string;
  lastError?: string;
}

export interface InfraStatusResponse {
  kafka: KafkaInfraStatus;
  solr: SolrInfraStatus;
}

export interface SolrSearchResponse {
  engine: string;
  total: number;
  products: Product[];
  facets?: Record<string, Record<string, number>>;
}

export async function fetchInfraStatus(): Promise<InfraStatusResponse> {
  const res = await fetch('/api/infra/status', { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as Partial<InfraStatusResponse>;
  return {
    kafka: data.kafka || { enabled: false },
    solr: data.solr || { enabled: false },
  };
}

export async function reindexSolr(): Promise<{ ok: boolean; indexedDocs: number; solr: SolrInfraStatus }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as Admin first.');
  const token = await user.getIdToken();
  const res = await fetch('/api/search/reindex', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    indexedDocs?: number;
    solr?: SolrInfraStatus;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || 'Failed to reindex Apache Solr.');
  return {
    ok: Boolean(data.ok),
    indexedDocs: data.indexedDocs ?? 0,
    solr: data.solr || { enabled: false },
  };
}

export async function searchProductsViaSolr(params: {
  q?: string;
  category?: string;
  city?: string;
  stockPincode?: string;
  minPrice?: number;
  maxPrice?: number;
  limit?: number;
}): Promise<SolrSearchResponse> {
  const qs = new URLSearchParams();
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  if (params.category && params.category.trim()) qs.set('category', params.category.trim());
  if (params.city && params.city.trim()) qs.set('city', params.city.trim());
  if (params.stockPincode && params.stockPincode.trim()) qs.set('stockPincode', params.stockPincode.trim());
  if (params.minPrice != null) qs.set('minPrice', String(params.minPrice));
  if (params.maxPrice != null) qs.set('maxPrice', String(params.maxPrice));
  qs.set('limit', String(params.limit ?? 80));
  const res = await fetch(`/api/search/products?${qs.toString()}`, { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as Partial<SolrSearchResponse>;
  return {
    engine: data.engine || 'sql-fallback',
    total: data.total ?? 0,
    products: Array.isArray(data.products) ? data.products : [],
    facets: data.facets,
  };
}
