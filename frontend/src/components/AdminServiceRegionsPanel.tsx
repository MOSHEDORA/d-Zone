import { Globe, MapPin, Plus, RefreshCw, Save, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  fetchAdminServiceRegions,
  updateAdminServiceRegions,
  type DetectedSellerCityZone,
} from '../lib/serviceRegionClient';

interface AdminServiceRegionsPanelProps {
  onNotify: (msg: string) => void;
}

const DEFAULT_SUGGESTED = [
  'Bengaluru',
  'Kakinada',
  'Hyderabad',
  'Vijayawada',
  'Visakhapatnam',
  'Chennai',
  'Mumbai',
  'Delhi',
  'Pune',
  'Kolkata',
];

export function AdminServiceRegionsPanel({ onNotify }: AdminServiceRegionsPanelProps) {
  const [restrictToConfigured, setRestrictToConfigured] = useState(true);
  const [activeCities, setActiveCities] = useState<string[]>(['Bengaluru']);
  const [cityInput, setCityInput] = useState('');
  const [pinPrefixesText, setPinPrefixesText] = useState('');
  const [outOfAreaMessage, setOutOfAreaMessage] = useState('');
  const [suggestedCities, setSuggestedCities] = useState<string[]>(DEFAULT_SUGGESTED);
  const [detectedSellerCities, setDetectedSellerCities] = useState<DetectedSellerCityZone[]>([]);
  const [updatedByEmail, setUpdatedByEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const cfg = await fetchAdminServiceRegions();
      setRestrictToConfigured(cfg.restrictToConfiguredRegions);
      setActiveCities(cfg.activeCities);
      setPinPrefixesText(cfg.activePincodePrefixes.join(', '));
      setOutOfAreaMessage(cfg.outOfAreaMessage);
      if (cfg.suggestedCities.length > 0) setSuggestedCities(cfg.suggestedCities);
      setDetectedSellerCities(cfg.detectedSellerCities || []);
      setUpdatedByEmail(cfg.updatedByEmail || '');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load service regions.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const addCity = (raw: string) => {
    const clean = raw.trim();
    if (clean.length < 2) return;
    if (activeCities.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCityInput('');
      return;
    }
    setActiveCities((prev) => [...prev, clean]);
    setCityInput('');
  };

  const removeCity = (city: string) => {
    setActiveCities((prev) => prev.filter((c) => c !== city));
  };

  const handleSave = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (restrictToConfigured && activeCities.length === 0) {
      onNotify('Add at least one active city or disable regional booking restriction.');
      return;
    }
    setSaving(true);
    try {
      const pins = pinPrefixesText
        .split(/[\s,;]+/)
        .map((p) => p.replace(/[^0-9]/g, ''))
        .filter(Boolean);
      const saved = await updateAdminServiceRegions({
        restrictToConfiguredRegions: restrictToConfigured,
        activeCities,
        activePincodePrefixes: pins,
        outOfAreaMessage: outOfAreaMessage.trim(),
      });
      setRestrictToConfigured(saved.restrictToConfiguredRegions);
      setActiveCities(saved.activeCities);
      setPinPrefixesText(saved.activePincodePrefixes.join(', '));
      setOutOfAreaMessage(saved.outOfAreaMessage);
      setUpdatedByEmail(saved.updatedByEmail || '');
      onNotify(
        saved.restrictToConfiguredRegions
          ? `Booking & Order regions saved: ${saved.activeCities.join(', ')}`
          : 'Pan-India bookings enabled across all cities.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update serviceable regions.');
    } finally {
      setSaving(false);
    }
  };

  const previewText = outOfAreaMessage.trim()
    ? outOfAreaMessage
        .trim()
        .replace(/\{city\}/g, 'Hyderabad')
        .replace(/\{cities\}/g, activeCities.join(', ') || 'Bengaluru')
    : `We have not expanded to Hyderabad yet. Bookings & orders are currently available only in: ${
        activeCities.join(', ') || 'Bengaluru'
      }.`;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFECE6]">
          <div>
            <p className="text-xs font-medium text-[#9E1B32] inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>City-by-City Rollout Control</span>
            </p>
            <h2 className="font-editorial text-2xl font-semibold text-[#171514] mt-1">
              Active Booking &amp; Order Regions
            </h2>
            <p className="text-xs sm:text-sm text-[#57524C] mt-1 max-w-2xl">
              Customers can open and browse D-Zone from anywhere, but product checkout, Kirana /
              Medicine assisted orders, and home service bookings are allowed{' '}
              <strong>only in the cities configured below</strong>. Out-of-region customers see an
              expansion notice.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={loading}
            className="min-h-[38px] px-3.5 border border-[#DCD5CA] hover:border-[#171514] bg-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="pt-5 space-y-5">
          {/* Restriction Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#FAF9F7] border border-[#E7E3DC]">
            <div>
              <p className="text-sm font-semibold text-[#171514] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#047857]" />
                <span>Restrict Orders &amp; Service Bookings to Configured Cities</span>
              </p>
              <p className="text-xs text-[#6A625A] mt-0.5">
                {restrictToConfigured
                  ? `Active now: Only ${activeCities.join(', ') || 'configured cities'} can place orders or book services.`
                  : 'Open to All Cities: Any customer anywhere can place orders and book services.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={restrictToConfigured}
              onClick={() => setRestrictToConfigured((v) => !v)}
              className={`min-h-[38px] px-4 text-xs font-semibold border transition-colors cursor-pointer ${
                restrictToConfigured
                  ? 'bg-[#047857] text-white border-[#047857]'
                  : 'bg-white text-[#57524C] border-[#DCD5CA]'
              }`}
            >
              {restrictToConfigured ? 'Locked to Active Cities' : 'Pan-India (Unrestricted)'}
            </button>
          </div>

          {/* Active City Chips */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#171514] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#9E1B32]" />
                <span>Currently Operating Cities ({activeCities.length})</span>
              </label>
              {updatedByEmail && (
                <span className="text-[11px] text-[#6A625A]">Last updated by {updatedByEmail}</span>
              )}
            </div>

            <div className="flex flex-wrap gap-2 p-3.5 bg-white border border-[#DCD5CA] min-h-[54px] items-center">
              {activeCities.length === 0 ? (
                <span className="text-xs text-[#8A8178]">
                  No cities added yet — add at least one city below.
                </span>
              ) : (
                activeCities.map((city) => (
                  <span
                    key={city}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-xs font-semibold"
                  >
                    <span>{city}</span>
                    <button
                      type="button"
                      onClick={() => removeCity(city)}
                      aria-label={`Remove ${city}`}
                      className="text-[#065F46] hover:text-[#9E1B32] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>

            {/* Add City Input */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCity(cityInput);
                  }
                }}
                placeholder="Type city name to launch next (e.g. Kakinada, Hyderabad, Vijayawada)..."
                className="flex-1 min-h-[40px] px-3.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addCity(cityInput)}
                className="min-h-[40px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add City</span>
              </button>
            </div>

            {/* Detected Seller Cities in DB (1-click Switch / Add) */}
            {detectedSellerCities.length > 0 && (
              <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] space-y-2 text-xs">
                <p className="font-semibold text-[#92400E]">
                  Seller Store Locations Detected in Database (1-Click City Switch)
                </p>
                <div className="flex flex-wrap gap-2">
                  {detectedSellerCities.map((zone) => {
                    const isActive = activeCities.some(
                      (c) => c.toLowerCase() === zone.city.toLowerCase()
                    );
                    return (
                      <div
                        key={zone.city}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#FCD34D]"
                      >
                        <span className="font-medium text-[#171514]">
                          {zone.city} ({zone.storeCount} {zone.storeCount === 1 ? 'store' : 'stores'}
                          {zone.postalCodes.length > 0 ? ` · PIN ${zone.postalCodes.join(', ')}` : ''})
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveCities([zone.city])}
                          className="px-2 py-0.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-[10px] font-semibold cursor-pointer"
                        >
                          Use Only {zone.city}
                        </button>
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => addCity(zone.city)}
                            className="px-2 py-0.5 border border-[#171514] text-[#171514] text-[10px] font-semibold cursor-pointer"
                          >
                            + Add
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Expand Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[#6A625A] mr-1">Quick Add:</span>
              {suggestedCities
                .filter((s) => !activeCities.some((a) => a.toLowerCase() === s.toLowerCase()))
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addCity(s)}
                    className="px-2.5 py-1 border border-[#DCD5CA] hover:border-[#171514] bg-[#FAF9F7] text-[11px] font-medium text-[#171514] cursor-pointer"
                  >
                    + {s}
                  </button>
                ))}
            </div>
          </div>

          {/* Optional PIN prefixes & Out-of-Area Message */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">
                Optional PIN Code Prefixes (Leave blank for whole city)
              </label>
              <input
                type="text"
                value={pinPrefixesText}
                onChange={(e) => setPinPrefixesText(e.target.value)}
                placeholder="e.g. 560, 533001 (blank = full city)"
                className="w-full min-h-[40px] px-3 text-xs border border-[#DCD5CA] focus:border-[#171514] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">
                Custom Expansion Message (Optional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={outOfAreaMessage}
                onChange={(e) => setOutOfAreaMessage(e.target.value)}
                placeholder="Supports {city} and {cities}"
                className="w-full min-h-[40px] px-3 text-xs border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
              />
            </div>
          </div>

          <div className="bg-[#FFF7ED] border border-[#FDBA74] px-3.5 py-2.5 text-xs text-[#9A3412]">
            <strong>Customer Out-of-Region Message Preview:</strong> {previewText}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="gloss-btn min-h-[42px] px-5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving Regions...' : 'Save Active Regions'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
