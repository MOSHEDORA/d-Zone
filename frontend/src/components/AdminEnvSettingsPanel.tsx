import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { getAuthToken } from '../lib/firebase';
import {
  fetchAdminEnvSettings,
  resetAdminEnvSetting,
  saveAdminEnvSettings,
  type RuntimeEnvPayload,
  type RuntimeEnvSetting,
} from '../lib/runtimeSettingsClient';

interface AdminEnvSettingsPanelProps {
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const SOURCE_BADGE: Record<
  RuntimeEnvSetting['source'],
  { label: string; cls: string }
> = {
  ADMIN_PANEL: {
    label: 'Admin Panel',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  SERVER_ENV: {
    label: 'Server Env',
    cls: 'bg-blue-100 text-blue-800 border-blue-300',
  },
  DEFAULT: {
    label: 'Default',
    cls: 'bg-stone-100 text-stone-700 border-stone-300',
  },
  UNSET: {
    label: 'Not Set',
    cls: 'bg-amber-100 text-amber-900 border-amber-300',
  },
};

export const AdminEnvSettingsPanel: React.FC<AdminEnvSettingsPanelProps> = ({
  onNotify,
}) => {
  const [payload, setPayload] = useState<RuntimeEnvPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Add custom env var state
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customKey, setCustomKey] = useState('');
  const [customValue, setCustomValue] = useState('');
  const [customSecret, setCustomSecret] = useState(true);
  const [customCategory, setCustomCategory] = useState('custom');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Admin sign-in required.');
      const data = await fetchAdminEnvSettings(token);
      setPayload(data);
      setDrafts({});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load API keys & env settings.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const list = payload?.settings || [];
    const q = query.trim().toLowerCase();
    return list.filter((s) => {
      if (activeCategory !== 'all' && s.category !== activeCategory) return false;
      if (!q) return true;
      return (
        s.key.toLowerCase().includes(q) ||
        s.label.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [payload, activeCategory, query]);

  const dirtyKeys = useMemo(
    () =>
      Object.entries(drafts)
        .filter(([, val]) => val !== undefined && !val.startsWith('••••'))
        .map(([k]) => k),
    [drafts]
  );

  const handleSaveOne = async (setting: RuntimeEnvSetting) => {
    const value = drafts[setting.key];
    if (value === undefined) return;
    setSavingKey(setting.key);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Admin sign-in required.');
      const res = await saveAdminEnvSettings(token, [
        { key: setting.key, value: value.trim(), isSecret: setting.isSecret, category: setting.category },
      ]);
      setPayload(res.payload);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[setting.key];
        return next;
      });
      onNotify?.(`Saved ${setting.key} (encrypted & live).`, 'success');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveAll = async () => {
    if (dirtyKeys.length === 0) return;
    setSavingAll(true);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Admin sign-in required.');
      const entries = dirtyKeys.map((k) => {
        const meta = payload?.settings.find((s) => s.key === k);
        return {
          key: k,
          value: (drafts[k] ?? '').trim(),
          isSecret: meta?.isSecret ?? true,
          category: meta?.category ?? 'custom',
        };
      });
      const res = await saveAdminEnvSettings(token, entries);
      setPayload(res.payload);
      setDrafts({});
      onNotify?.(`Saved ${res.updatedKeys.length} setting(s) encrypted at rest.`, 'success');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Batch save failed.', 'error');
    } finally {
      setSavingAll(false);
    }
  };

  const handleReset = async (key: string) => {
    setSavingKey(key);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Admin sign-in required.');
      const res = await resetAdminEnvSetting(token, key);
      setPayload(res.payload);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      onNotify?.(`Reset ${key} back to server environment / default.`, 'info');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Reset failed.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const normKey = customKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!/^[A-Z][A-Z0-9_]{1,79}$/.test(normKey)) {
      onNotify?.('Use UPPER_SNAKE_CASE for the variable name (e.g. OPENAI_API_KEY).', 'error');
      return;
    }
    setSavingKey(normKey);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Admin sign-in required.');
      const res = await saveAdminEnvSettings(token, [
        { key: normKey, value: customValue.trim(), isSecret: customSecret, category: customCategory },
      ]);
      setPayload(res.payload);
      setCustomKey('');
      setCustomValue('');
      setShowAddCustom(false);
      onNotify?.(`Added ${normKey} securely to Admin Panel.`, 'success');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to add key.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-[#271215] via-[#4A101D] to-[#620F15] text-[#FCF3E8] border border-[#DFB892]/40 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-[#DFB892]/40 text-[10px] font-bold uppercase tracking-widest text-[#FCE7CA]">
              <Lock className="w-3 h-3" />
              AES-256-GCM Encrypted Vault
            </div>
            <h2 className="mt-2.5 text-xl font-bold tracking-tight flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#DFB892]" />
              API Keys &amp; Environment Variables
            </h2>
            <p className="mt-1 text-xs text-[#F2DFC7] max-w-2xl leading-relaxed">
              Manage affiliate tags, Razorpay, Google OAuth, Maps, Resend email, courier tokens, and custom environment variables directly from the Admin Panel. Values are encrypted at rest, masked on read, and hot-applied without redeploying.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddCustom((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFB892] text-[#271215] text-xs font-bold hover:brightness-105 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Key
            </button>
            {dirtyKeys.length > 0 && (
              <button
                type="button"
                disabled={savingAll}
                onClick={handleSaveAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingAll ? 'Saving...' : `Save All (${dirtyKeys.length})`}
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-[#FCF3E8] text-xs font-semibold hover:bg-white/20 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {payload && (
          <div className="mt-4 grid grid-cols-3 gap-3 max-w-md">
            <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-[#DFB892]">Configured</p>
              <p className="text-lg font-extrabold">{payload.configuredCount} / {payload.totalCount}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-[#DFB892]">Admin Set</p>
              <p className="text-lg font-extrabold">{payload.adminOverrideCount}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-[#DFB892]">Pending Save</p>
              <p className="text-lg font-extrabold">{dirtyKeys.length}</p>
            </div>
          </div>
        )}
      </div>

      {/* Add Custom Env Var Form */}
      {showAddCustom && (
        <form
          onSubmit={handleAddCustom}
          className="bg-[#FFF8F1] border border-[#DFB892] rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#271215]">Add Custom API Key / Environment Variable</h3>
            <button
              type="button"
              onClick={() => setShowAddCustom(false)}
              className="text-xs font-semibold text-[#6E5552] hover:text-[#271215]"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={customKey}
              onChange={(e) => setCustomKey(e.target.value.toUpperCase())}
              placeholder="ENV_KEY_NAME"
              required
              className="px-3 py-2 text-xs font-mono border border-[#DFB892] rounded-lg bg-white focus:outline-none focus:border-[#A6153A]"
            />
            <input
              type={customSecret ? 'password' : 'text'}
              value={customValue}
              onChange={(e) => setCustomValue(e.target.value)}
              placeholder="Value / API key"
              required
              className="px-3 py-2 text-xs font-mono border border-[#DFB892] rounded-lg bg-white focus:outline-none focus:border-[#A6153A]"
            />
            <select
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              className="px-3 py-2 text-xs border border-[#DFB892] rounded-lg bg-white focus:outline-none focus:border-[#A6153A]"
            >
              {(payload?.categories || [{ id: 'custom', label: 'Custom Keys' }]).map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#271215] cursor-pointer">
                <input
                  type="checkbox"
                  checked={customSecret}
                  onChange={(e) => setCustomSecret(e.target.checked)}
                />
                Secret
              </label>
              <button
                type="submit"
                disabled={savingKey !== null}
                className="ml-auto px-3.5 py-2 rounded-lg bg-[#A6153A] text-white text-xs font-bold hover:bg-[#840F2D] disabled:opacity-50"
              >
                Save Key
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Category Tabs */}
      <div className="bg-white border border-[#E7E3DC] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#8C7A72] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search key name (e.g. RAZORPAY, AMAZON, CUELINKS, RESEND)..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-[#DED8CE] rounded-lg focus:outline-none focus:border-[#A6153A]"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
              activeCategory === 'all'
                ? 'bg-[#271215] text-[#FCF3E8] border-[#271215]'
                : 'bg-[#FAF9F7] text-[#575049] border-[#E7E3DC] hover:border-[#A6153A]'
            }`}
          >
            All ({payload?.totalCount ?? 0})
          </button>
          {(payload?.categories || []).map((c) => {
            const count = (payload?.settings || []).filter((s) => s.category === c.id).length;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCategory(c.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  activeCategory === c.id
                    ? 'bg-[#A6153A] text-white border-[#A6153A]'
                    : 'bg-[#FAF9F7] text-[#575049] border-[#E7E3DC] hover:border-[#A6153A]'
                }`}
              >
                {c.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Error or Loading */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#E7E3DC] rounded-xl p-10 text-center text-xs text-[#6A625A]">
          Loading encrypted environment configuration...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {filtered.map((s) => {
            const badge = SOURCE_BADGE[s.source] || SOURCE_BADGE.UNSET;
            const draftVal = drafts[s.key];
            const isDirty = draftVal !== undefined;
            const isBusy = savingKey === s.key;
            const showPlain = revealed[s.key] === true;
            const displayInputVal = isDirty ? draftVal : (s.isSecret ? '' : s.maskedValue);

            return (
              <div
                key={s.key}
                className={`bg-white border rounded-xl p-4 flex flex-col gap-2.5 transition-colors ${
                  isDirty
                    ? 'border-[#A6153A] ring-1 ring-[#A6153A]/20'
                    : s.configured
                      ? 'border-[#E7E3DC]'
                      : 'border-amber-200 bg-amber-50/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#271215]">{s.label}</span>
                      {s.isSecret && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#271215] text-[#FCE7CA]">
                          <Lock className="w-2.5 h-2.5" /> Secret
                        </span>
                      )}
                      {s.requiresRestart && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-200">
                          Restart
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-[#6E5552] mt-0.5 break-all">{s.key}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border ${badge.cls}`}
                  >
                    {s.configured && <CheckCircle2 className="w-2.5 h-2.5" />}
                    {badge.label}
                  </span>
                </div>

                <p className="text-[11.5px] text-[#575049] leading-snug">{s.description}</p>

                <div className="flex items-center gap-2 pt-1">
                  {s.valueType === 'boolean' ? (
                    <select
                      value={isDirty ? draftVal : (s.maskedValue || 'false')}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))}
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-[#DED8CE] rounded-lg bg-[#FAF9F7] focus:outline-none focus:border-[#A6153A]"
                    >
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  ) : (
                    <div className="relative flex-1">
                      <input
                        type={s.isSecret && !showPlain ? 'password' : 'text'}
                        value={displayInputVal}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))}
                        placeholder={
                          s.isSecret
                            ? (s.configured ? `Saved (${s.maskedValue}) — type to replace` : 'Enter secret API key...')
                            : 'Enter value...'
                        }
                        className="w-full px-2.5 pr-8 py-1.5 text-xs font-mono border border-[#DED8CE] rounded-lg bg-[#FAF9F7] focus:outline-none focus:bg-white focus:border-[#A6153A]"
                      />
                      {s.isSecret && (
                        <button
                          type="button"
                          onClick={() => setRevealed((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                          title={showPlain ? 'Hide draft' : 'Show draft'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6A625A] hover:text-[#271215]"
                        >
                          {showPlain ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!isDirty || isBusy}
                    onClick={() => handleSaveOne(s)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#A6153A] text-white text-[11px] font-bold hover:bg-[#840F2D] disabled:opacity-40 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    {isBusy ? '...' : 'Save'}
                  </button>

                  {s.overridden && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReset(s.key)}
                      title="Remove Admin override and revert to server env / default"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DED8CE] text-[11px] font-semibold text-[#575049] hover:bg-[#FAF9F7] disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  )}
                </div>

                {s.overridden && s.updatedByEmail && (
                  <p className="text-[10px] text-[#8C7A72]">
                    Overridden by {s.updatedByEmail}{s.updatedAt ? ` · ${s.updatedAt.slice(0, 16).replace('T', ' ')}` : ''}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Protected Bootstrap Keys Info */}
      {payload && payload.protectedKeys.length > 0 && (
        <div className="bg-[#FAF9F7] border border-[#E7E3DC] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#271215]">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Protected Bootstrap Keys (Server / Render Environment Only)
          </div>
          <p className="text-[11px] text-[#6A625A]">
            These core infrastructure keys are read before the database starts or used to encrypt this vault, so they stay read-only here for safety.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {payload.protectedKeys.map((pk) => (
              <span
                key={pk.key}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-mono border ${
                  pk.configured
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-stone-100 text-stone-600 border-stone-200'
                }`}
              >
                <Lock className="w-2.5 h-2.5" />
                {pk.key}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
