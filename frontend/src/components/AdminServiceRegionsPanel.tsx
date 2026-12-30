import { Database, Globe, MapPin, Plus, RefreshCw, Save, Search, ShieldCheck, Truck, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchInfraStatus, reindexSolr, type InfraStatusResponse } from '../lib/infraClient';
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
  const [allowIntercityOrders, setAllowIntercityOrders] = useState(false);
  const [activeCities, setActiveCities] = useState<string[]>(['Bengaluru']);
  const [cityInput, setCityInput] = useState('');
  const [pinPrefixesText, setPinPrefixesText] = useState('');
  const [outOfAreaMessage, setOutOfAreaMessage] = useState('');
  const [suggestedCities, setSuggestedCities] = useState<string[]>(DEFAULT_SUGGESTED);
  const [detectedSellerCities, setDetectedSellerCities] = useState<DetectedSellerCityZone[]>([]);
  const [updatedByEmail, setUpdatedByEmail] = useState('');
  const [infraStatus, setInfraStatus] = useState<InfraStatusResponse | null>(null);
  const [reindexing, setReindexing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, infra] = await Promise.all([
        fetchAdminServiceRegions(),
        fetchInfraStatus().catch(() => null),
      ]);
      setRestrictToConfigured(cfg.restrictToConfiguredRegions);
      setAllowIntercityOrders(Boolean(cfg.allowIntercityOrders));
      setActiveCities(cfg.activeCities);
      setPinPrefixesText(cfg.activePincodePrefixes.join(', '));
      setOutOfAreaMessage(cfg.outOfAreaMessage);
      if (cfg.suggestedCities.length > 0) setSuggestedCities(cfg.suggestedCities);
      setDetectedSellerCities(cfg.detectedSellerCities || []);
      setUpdatedByEmail(cfg.updatedByEmail || '');
      if (infra) setInfraStatus(infra);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load service regions.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  const handleReindexSolr = async () => {
    setReindexing(true);
    try {
      const res = await reindexSolr();
      setInfraStatus((prev) => ({
        kafka: prev?.kafka || { enabled: false },
        solr: res.solr,
      }));
      onNotify(`Apache Solr reindex complete (${res.indexedDocs} active products indexed).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to reindex Apache Solr.');
    } finally {
      setReindexing(false);
    }
  };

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
        allowIntercityOrders,
        activeCities,
        activePincodePrefixes: pins,
        outOfAreaMessage: outOfAreaMessage.trim(),
      });
      setRestrictToConfigured(saved.restrictToConfiguredRegions);
      setAllowIntercityOrders(Boolean(saved.allowIntercityOrders));
      setActiveCities(saved.activeCities);
      setPinPrefixesText(saved.activePincodePrefixes.join(', '));
      setOutOfAreaMessage(saved.outOfAreaMessage);
      setUpdatedByEmail(saved.updatedByEmail || '');
      const modeLabel = saved.allowIntercityOrders ? 'Intercity ENABLED' : 'In-City ONLY';
      onNotify(
        saved.restrictToConfiguredRegions
          ? `Saved (${modeLabel}): ${saved.activeCities.join(', ')}`
          : `Pan-India saved (${modeLabel}).`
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

          {/* Intercity Orders Flag Toggle */}
          <div className={`flex flex-wrap items-center justify-between gap-3 p-4 border ${allowIntercityOrders ? 'bg-[#EFF6FF] border-[#93C5FD]' : 'bg-[#FFFBEB] border-[#FCD34D]'}`}>
            <div>
              <p className="text-sm font-semibold text-[#171514] flex items-center gap-1.5">
                <Truck className={`w-4 h-4 ${allowIntercityOrders ? 'text-[#1D4ED8]' : 'text-[#D97706]'}`} />
                <span>Intercity Orders (Cross-City Hub Delivery)</span>
              </p>
              <p className="text-xs text-[#6A625A] mt-0.5">
                {allowIntercityOrders
                  ? 'Enabled: Customers can order from sellers in other cities (routed via Courier Hub).'
                  : 'Blocked (In-City Only): Orders are allowed only when seller and customer are in the same city/PIN zone.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowIntercityOrders}
              onClick={() => setAllowIntercityOrders((v) => !v)}
              className={`min-h-[38px] px-4 text-xs font-semibold border transition-colors cursor-pointer ${
                allowIntercityOrders
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-[#D97706] text-white border-[#D97706]'
              }`}
            >
              {allowIntercityOrders ? 'Intercity Enabled' : 'Blocked · In-City Only'}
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

      {/* Apache Solr Search & Apache Kafka Event Bus Status */}
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EFECE6]">
          <div>
            <p className="text-xs font-medium text-[#1D4ED8] inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" />
              <span>Search &amp; Data Transfer Infrastructure</span>
            </p>
            <h3 className="font-editorial text-xl font-semibold text-[#171514] mt-0.5">
              Apache Solr Search &amp; Apache Kafka Data Bus
            </h3>
          </div>
          <button
            type="button"
            disabled={reindexing}
            onClick={() => void handleReindexSolr()}
            className="min-h-[38px] px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{reindexing ? 'Reindexing Solr...' : 'Reindex Solr'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 border border-[#E7E3DC] bg-[#FAF9F7] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#171514]">Apache Solr (Full-Text Search)</span>
              <span className={`px-2 py-0.5 text-[10px] font-bold uppercase ${infraStatus?.solr?.enabled ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FFFBEB] text-[#B45309]'}`}>
                {infraStatus?.solr?.enabled ? 'Enabled' : 'SQL Fallback'}
              </span>
            </div>
            <p className="text-[#57524C]">
              Core: <strong className="font-mono">{infraStatus?.solr?.core || 'dzone_products'}</strong> · Indexed: <strong>{infraStatus?.solr?.indexedCount ?? 0}</strong> docs
            </p>
            <p className="text-[11px] text-[#6A625A] font-mono break-all">
              {infraStatus?.solr?.url || 'http://localhost:8983/solr'}
            </p>
            {infraStatus?.solr?.lastError && (
              <p className="text-[11px] text-[#B91C1C]">Last error: {infraStatus.solr.lastError}</p>
            )}
          </div>

          <div className="p-4 border border-[#E7E3DC] bg-[#FAF9F7] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#171514]">Apache Kafka (Data Transfer Bus)</span>
              <span className={`px-2 py-0.5 text-[10px] font-bold uppercase ${infraStatus?.kafka?.enabled ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FFFBEB] text-[#B45309]'}`}>
                {infraStatus?.kafka?.enabled ? 'Enabled' : 'Local Fallback'}
              </span>
            </div>
            <p className="text-[#57524C]">
              Published: <strong>{infraStatus?.kafka?.publishedCount ?? 0}</strong> · Consumed: <strong>{infraStatus?.kafka?.consumedCount ?? 0}</strong> · Fallback: <strong>{infraStatus?.kafka?.fallbackCount ?? 0}</strong>
            </p>
            <p className="text-[11px] text-[#6A625A] font-mono break-all">
              Broker: {infraStatus?.kafka?.bootstrapServers || 'localhost:9092'}
            </p>
            {infraStatus?.kafka?.lastError && (
              <p className="text-[11px] text-[#B91C1C]">Last error: {infraStatus.kafka.lastError}</p>
            )}
          </div>
        </div>
        <p className="text-[11px] text-[#6A625A]">
          Search queries route through <code>GET /api/search/products</code> (Apache Solr <code>edismax</code> with automatic SQL fallback) and domain updates stream through Apache Kafka topics (<code>dzone.events.*</code>) when enabled via <code>DZONE_SOLR_ENABLED=true</code> and <code>DZONE_KAFKA_ENABLED=true</code> (or <code>./start-with-infra.sh</code>).
        </p>
      </div>
    </div>
  );
}
