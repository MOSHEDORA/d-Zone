import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, EyeOff, RefreshCw, ShieldCheck, ToggleLeft } from 'lucide-react';
import {
  DEFAULT_FEATURE_CONFIG,
  fetchPublicFeatures,
  updateAdminFeature,
  type FeatureAvailabilityPayload,
  type FeatureStatus,
} from '../lib/featureClient';
import { getAuthToken } from '../lib/firebase';

interface AdminFeatureFlagsPanelProps {
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onUpdated?: (payload: FeatureAvailabilityPayload) => void;
}

export const AdminFeatureFlagsPanel: React.FC<AdminFeatureFlagsPanelProps> = ({
  onNotify,
  onUpdated,
}) => {
  const [payload, setPayload] = useState<FeatureAvailabilityPayload>(DEFAULT_FEATURE_CONFIG);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [launchCity, setLaunchCity] = useState('Kakinada');

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchPublicFeatures();
      setPayload(data);
      setLaunchCity(data.launchCity || 'Kakinada');
    } catch {
      onNotify?.('Could not load feature availability config.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleStatusChange = async (featureKey: string, nextStatus: FeatureStatus) => {
    setSavingKey(featureKey);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Admin sign-in required.');
      const updated = await updateAdminFeature(token, featureKey, {
        status: nextStatus,
        launchCity: launchCity.trim() || 'Kakinada',
      });
      setPayload(updated);
      onUpdated?.(updated);
      onNotify?.(`Updated "${featureKey}" to ${nextStatus.replace('_', ' ')}.`, 'success');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="bg-white border border-[#E7E3DC] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ToggleLeft className="w-4 h-4 text-[#9E1B32]" />
            <h3 className="text-sm font-bold text-[#171514]">
              Vertical Launch Availability ({payload.launchCity || 'Kakinada'})
            </h3>
          </div>
          <p className="text-xs text-[#6A625A] mt-0.5">
            Control which verticals accept live orders and partner activations. Inactive modules remain visible with a Coming Soon badge and are blocked server-side.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={launchCity}
            onChange={(e) => setLaunchCity(e.target.value)}
            placeholder="Launch city"
            className="w-36 px-2.5 py-1.5 text-xs border border-[#DED8CE] rounded-lg focus:outline-none focus:border-[#9E1B32]"
          />
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7E3DC] text-xs font-semibold text-[#171514] hover:bg-[#FAF9F7] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {payload.features.map((f) => {
          const isBusy = savingKey === f.featureKey;
          return (
            <div
              key={f.featureKey}
              className={`border rounded-xl p-3.5 flex flex-col justify-between gap-3 ${
                f.status === 'ACTIVE'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : f.status === 'HIDDEN'
                    ? 'border-slate-200 bg-slate-50/60'
                    : 'border-amber-200 bg-amber-50/35'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#171514]">{f.displayName}</p>
                    <p className="text-[11px] font-mono text-[#6A625A]">{f.featureKey}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      f.status === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : f.status === 'HIDDEN'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {f.status === 'ACTIVE' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : f.status === 'HIDDEN' ? (
                      <EyeOff className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {f.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#575049] mt-1.5 leading-relaxed">{f.description}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/5">
                <span className="text-[10px] text-[#6A625A] truncate">
                  {f.updatedByEmail ? `Updated by ${f.updatedByEmail}` : `City: ${f.launchCity}`}
                </span>
                <div className="inline-flex rounded-lg border border-[#E2DCD3] bg-white overflow-hidden">
                  {(['ACTIVE', 'COMING_SOON', 'HIDDEN'] as FeatureStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isBusy || f.status === st}
                      onClick={() => handleStatusChange(f.featureKey, st)}
                      className={`px-2 py-1 text-[10px] font-bold transition-colors ${
                        f.status === st
                          ? st === 'ACTIVE'
                            ? 'bg-emerald-600 text-white'
                            : st === 'HIDDEN'
                              ? 'bg-slate-700 text-white'
                              : 'bg-amber-500 text-white'
                          : 'text-[#575049] hover:bg-[#FAF9F7]'
                      } disabled:cursor-default`}
                    >
                      {st === 'ACTIVE' ? 'Live' : st === 'COMING_SOON' ? 'Soon' : 'Hide'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-[#FAF9F7] border border-[#E7E3DC] p-3 text-[11px] text-[#575049]">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <span>
          <strong>Safe Toggle Guarantee:</strong> Setting a module to <em>Coming Soon</em> pauses orders, bookings, and partner online activation on the backend API immediately without deleting any tables, listings, or historical data.
        </span>
      </div>
    </div>
  );
};
