export type EnvSettingSource = 'ADMIN_PANEL' | 'SERVER_ENV' | 'DEFAULT' | 'UNSET';

export interface RuntimeEnvSetting {
  key: string;
  label: string;
  category: string;
  valueType: 'string' | 'secret' | 'boolean' | 'number';
  isSecret: boolean;
  requiresRestart: boolean;
  description: string;
  configured: boolean;
  source: EnvSettingSource;
  overridden: boolean;
  maskedValue: string;
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface RuntimeEnvCategory {
  id: string;
  label: string;
}

export interface ProtectedEnvKey {
  key: string;
  configured: boolean;
}

export interface RuntimeEnvPayload {
  settings: RuntimeEnvSetting[];
  protectedKeys: ProtectedEnvKey[];
  categories: RuntimeEnvCategory[];
  totalCount: number;
  configuredCount: number;
  adminOverrideCount: number;
}

export interface RuntimeEnvEntryInput {
  key: string;
  value: string;
  isSecret?: boolean;
  category?: string;
}

export async function fetchAdminEnvSettings(token: string): Promise<RuntimeEnvPayload> {
  const res = await fetch('/api/admin/settings/env', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load environment settings.');
  }
  return data as RuntimeEnvPayload;
}

export async function saveAdminEnvSettings(
  token: string,
  entries: RuntimeEnvEntryInput[]
): Promise<{ ok: boolean; updatedKeys: string[]; payload: RuntimeEnvPayload }> {
  const res = await fetch('/api/admin/settings/env', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ entries }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to save API keys / environment variables.');
  }
  return data as { ok: boolean; updatedKeys: string[]; payload: RuntimeEnvPayload };
}

export async function resetAdminEnvSetting(
  token: string,
  envKey: string
): Promise<{ ok: boolean; resetKey: string; payload: RuntimeEnvPayload }> {
  const res = await fetch(`/api/admin/settings/env/${encodeURIComponent(envKey)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to reset ${envKey}.`);
  }
  return data as { ok: boolean; resetKey: string; payload: RuntimeEnvPayload };
}
