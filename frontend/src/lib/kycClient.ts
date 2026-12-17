import { apiFetch, getAuthToken, subscribeRealtimeTopic } from './firebase';
import type {
  KycProofType,
  KycVendorRole,
  VendorKycRecord,
} from '../types';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const MAX_DATA_URL_CHARS = 740_000;

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.max(1, Math.floor((b64.length * 3) / 4));
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode Government Proof image.'));
    img.src = dataUrl;
  });
}

async function optimizeProofPayload(
  dataUrl: string,
  mimeType: string
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  const normalizedMime = mimeType.toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new Error('Please upload a JPG, PNG, WEBP image or PDF document.');
  }

  if (normalizedMime === 'application/pdf') {
    if (!dataUrl.startsWith('data:application/pdf;base64,')) {
      throw new Error('Invalid PDF document format.');
    }
    if (dataUrl.length > MAX_DATA_URL_CHARS) {
      throw new Error('PDF is larger than 500 KB. Please upload a smaller PDF or JPG/PNG photo.');
    }
    return { dataUrl, mimeType: 'application/pdf', sizeBytes: estimateBase64Bytes(dataUrl) };
  }

  if (dataUrl.length <= 450_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
    return { dataUrl, mimeType: normalizedMime, sizeBytes: estimateBase64Bytes(dataUrl) };
  }

  const img = await loadImageFromDataUrl(dataUrl);
  const attempts = [
    { maxDim: 1500, quality: 0.84 },
    { maxDim: 1200, quality: 0.76 },
    { maxDim: 960, quality: 0.68 },
    { maxDim: 760, quality: 0.58 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 800) * scale));
    const height = Math.max(1, Math.round((img.height || 600) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to prepare Government Proof image.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const compressed = canvas.toDataURL('image/jpeg', quality);
    if (compressed.length <= MAX_DATA_URL_CHARS) {
      return { dataUrl: compressed, mimeType: 'image/jpeg', sizeBytes: estimateBase64Bytes(compressed) };
    }
  }

  throw new Error('Government Proof image is still too large after optimization.');
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read Government Proof file.'));
    reader.readAsDataURL(file);
  });
}

export async function submitVendorKyc(input: {
  vendorRole: KycVendorRole;
  businessName: string;
  legalName: string;
  proofType: KycProofType;
  proofNumber: string;
  secondaryProofType?: KycProofType | '';
  secondaryProofNumber?: string;
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  documentFileName?: string;
  documentMimeType?: string;
  documentDataUrl?: string;
}): Promise<VendorKycRecord> {
  const rawDataUrl = input.base64Data || input.documentDataUrl || '';
  const rawMime = input.mimeType || input.documentMimeType || 'image/jpeg';
  const rawFileName = input.fileName || input.documentFileName || 'government-proof.jpg';
  const optimized = await optimizeProofPayload(rawDataUrl, rawMime);
  const res = await apiFetch<{ record: VendorKycRecord }>('/api/kyc/submit', {
    method: 'POST',
    body: JSON.stringify({
      vendorRole: input.vendorRole,
      businessName: input.businessName,
      legalName: input.legalName,
      proofType: input.proofType,
      proofNumber: input.proofNumber,
      secondaryProofType: input.secondaryProofType,
      secondaryProofNumber: input.secondaryProofNumber,
      documentFileName: rawFileName,
      documentMimeType: optimized.mimeType,
      documentDataUrl: optimized.dataUrl,
    }),
  });
  return res.record;
}

export async function fetchMyVendorKyc(): Promise<{
  seller: VendorKycRecord | null;
  service_supplier: VendorKycRecord | null;
  serviceSupplier: VendorKycRecord | null;
}> {
  try {
    const res = await apiFetch<{
      seller: VendorKycRecord | null;
      service_supplier: VendorKycRecord | null;
    }>('/api/kyc/me', { method: 'GET' });
    return {
      seller: res.seller ?? null,
      service_supplier: res.service_supplier ?? null,
      serviceSupplier: res.service_supplier ?? null,
    };
  } catch {
    return { seller: null, service_supplier: null, serviceSupplier: null };
  }
}

export function subscribeVendorKycByRole(
  _userId: string,
  vendorRole: KycVendorRole,
  onUpdate: (record: VendorKycRecord | null) => void,
  onSettled?: () => void
): () => void {
  let cancelled = false;
  const load = () => {
    void fetchMyVendorKyc().then((res) => {
      if (!cancelled) {
        onUpdate(res[vendorRole] ?? null);
        onSettled?.();
      }
    });
  };
  load();
  const unsub = subscribeRealtimeTopic(['kyc'], load, 15000);
  return () => {
    cancelled = true;
    unsub();
  };
}

export function subscribePendingKycCount(onUpdate: (count: number) => void): () => void {
  let cancelled = false;
  const load = () => {
    void apiFetch<{ count: number }>('/api/kyc/pending-count', { method: 'GET' })
      .then((res) => {
        if (!cancelled) onUpdate(res.count || 0);
      })
      .catch(() => {});
  };
  load();
  const unsub = subscribeRealtimeTopic(['kyc'], load, 15000);
  return () => {
    cancelled = true;
    unsub();
  };
}

export async function fetchAllKycSubmissions(): Promise<VendorKycRecord[]> {
  const res = await apiFetch<{ submissions: VendorKycRecord[] }>('/api/kyc/submissions', {
    method: 'GET',
  });
  return Array.isArray(res.submissions) ? res.submissions : [];
}

export async function fetchAllKycSubmissionBundle(): Promise<{
  submissions: VendorKycRecord[];
  serviceProviders: Record<string, unknown>;
  payoutProfiles: Record<string, unknown>;
}> {
  return apiFetch('/api/kyc/submissions', { method: 'GET' });
}

export async function reviewVendorKyc(
  kycId: string,
  decision: 'verified' | 'rejected',
  reviewNote: string
): Promise<VendorKycRecord> {
  const res = await apiFetch<{ record: VendorKycRecord }>(
    `/api/kyc/${encodeURIComponent(kycId)}/review`,
    {
      method: 'PATCH',
      body: JSON.stringify({ decision, reviewNote }),
    }
  );
  return res.record;
}

export async function fetchKycDocumentBlobUrl(documentId: string): Promise<string> {
  const token = getAuthToken();
  const res = await fetch(`/api/kyc/document/${encodeURIComponent(documentId)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Unable to load Government Proof document preview.');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
