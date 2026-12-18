import { Fuel, MapPin, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  deleteAdminAreaDeliveryPricing,
  fetchAllAreaDeliveryPricing,
  fetchDeliveryPricingQuote,
  saveAdminAreaDeliveryPricing,
  type AreaDeliveryPricingRecord,
  type DeliveryPricingQuote,
  type SuggestedFuelBaseline,
} from '../lib/deliveryPricingClient';
import { formatINR } from '../lib/format';

interface AdminDeliveryPricingPanelProps {
  onNotify: (msg: string) => void;
}

export function AdminDeliveryPricingPanel({ onNotify }: AdminDeliveryPricingPanelProps) {
  const [adminOverrides, setAdminOverrides] = useState<AreaDeliveryPricingRecord[]>([]);
  const [suggestedBaselines, setSuggestedBaselines] = useState<SuggestedFuelBaseline[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [city, setCity] = useState('Bengaluru');
  const [postalCode, setPostalCode] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [petrolPrice, setPetrolPrice] = useState('102.92');
  const [mileage, setMileage] = useState('45');
  const [baseFee, setBaseFee] = useState('14');
  const [perKmMargin, setPerKmMargin] = useState('2');
  const [surgeFee, setSurgeFee] = useState('0');
  const [hyperlocalFree, setHyperlocalFree] = useState('299');
  const [marketplaceFree, setMarketplaceFree] = useState('1999');
  const [notes, setNotes] = useState('');
  const [previewQuote, setPreviewQuote] = useState<DeliveryPricingQuote | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAllAreaDeliveryPricing();
      setAdminOverrides(data.adminOverrides || []);
      setSuggestedBaselines(data.suggestedBaselines || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load area delivery pricing.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    let active = true;
    void fetchDeliveryPricingQuote({
      city: city.trim(),
      postalCode: postalCode.trim(),
      vertical: 'kirana',
      subtotal: 0,
    })
      .then((q) => {
        if (active) setPreviewQuote(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [city, postalCode, adminOverrides]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminAreaDeliveryPricing({
        city: city.trim(),
        postalCode: postalCode.trim(),
        stateName: stateName.trim(),
        petrolPricePerLitre: Number(petrolPrice) || 104.5,
        bikeMileageKmPerLitre: Number(mileage) || 45,
        baseFee: Number(baseFee) || 14,
        perKmMarginFee: Number(perKmMargin) || 2,
        surgeFee: Number(surgeFee) || 0,
        hyperlocalFreeThreshold: Number(hyperlocalFree) || 299,
        marketplaceFreeThreshold: Number(marketplaceFree) || 1999,
        notes: notes.trim(),
      });
      await loadData();
      onNotify(
        `Saved Admin Petrol & Delivery pricing for ${postalCode.trim() || city.trim() || 'Global Default'}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save pricing rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (pricingId: string) => {
    try {
      await deleteAdminAreaDeliveryPricing(pricingId);
      await loadData();
      onNotify('Reset rule back to System Default Suggestion.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete pricing override.');
    }
  };

  const loadBaselineIntoEditor = (b: SuggestedFuelBaseline) => {
    setCity(b.city);
    setPostalCode('');
    setStateName(b.stateName);
    setPetrolPrice(String(b.petrolPricePerLitre));
    setMileage('45');
    setBaseFee('14');
    setPerKmMargin('2');
    setSurgeFee('0');
  };

  const parsedPetrol = Math.max(50, Number(petrolPrice) || 104.5);
  const parsedMileage = Math.max(15, Number(mileage) || 45);
  const liveFuelPerKm = parsedPetrol / parsedMileage;
  const estHyperlocal = Math.max(
    10,
    Math.round(4.5 * liveFuelPerKm + (Number(baseFee) || 14) + 4.5 * (Number(perKmMargin) || 2) + (Number(surgeFee) || 0))
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EFECE6]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9E1B32] mb-1">
              Area Fuel Index &amp; Dynamic Delivery Tariff
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#171514] flex items-center gap-2">
              <Fuel className="w-5 h-5 text-[#9E1B32]" />
              <span>Area Petrol Price &amp; Delivery Cost Engine</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#6A625A] mt-1">
              Automatically applies smart regional <strong>Suggested Petrol &amp; Delivery Rates</strong> until Admin saves an override for any City, PIN Code, or Global Default.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="min-h-[38px] px-3.5 border border-[#DCD5CA] hover:border-[#171514] text-xs font-medium text-[#171514] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Admin Override Form + Real-Time Cost Calculator */}
        <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 md:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              City / Area (blank = Global Default)
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Kakinada or Bengaluru"
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              PIN Code (optional exact override)
            </label>
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="e.g. 533001"
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Petrol Price (₹ / Litre)
            </label>
            <input
              type="number"
              step="0.01"
              min="50"
              value={petrolPrice}
              onChange={(e) => setPetrolPrice(e.target.value)}
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs font-mono focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Bike Mileage (km / Litre)
            </label>
            <input
              type="number"
              step="0.5"
              min="15"
              value={mileage}
              onChange={(e) => setMileage(e.target.value)}
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs font-mono focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Base Rider Fee (₹)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={baseFee}
              onChange={(e) => setBaseFee(e.target.value)}
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs font-mono focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Handling Margin (₹ / km)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={perKmMargin}
              onChange={(e) => setPerKmMargin(e.target.value)}
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs font-mono focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Rain / Peak Surge (₹)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={surgeFee}
              onChange={(e) => setSurgeFee(e.target.value)}
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs font-mono focus:border-[#171514] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Free Delivery Min (Kirana/Food/Meds ₹)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={hyperlocalFree}
              onChange={(e) => setHyperlocalFree(e.target.value)}
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs font-mono focus:border-[#171514] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Updated petrol price for East Godavari district"
              className="w-full min-h-[40px] px-3 border border-[#DCD5CA] text-xs focus:border-[#171514] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex flex-wrap items-end justify-between gap-3 p-3 bg-[#FAF9F7] border border-[#E7E3DC]">
            <div className="text-xs">
              <p className="text-[#5C564E] font-mono">
                Fuel/km: <strong className="text-[#171514]">{formatINR(liveFuelPerKm)}/km</strong> · 4.5km Delivery:{' '}
                <strong className="text-[#9E1B32]">{formatINR(estHyperlocal)}</strong>
              </p>
              {previewQuote && (
                <p className="text-[11px] text-[#6A625A] mt-0.5">
                  Active DB Quote for {previewQuote.areaLabel}:{' '}
                  <strong>{formatINR(previewQuote.rawDeliveryFee)}</strong> ({previewQuote.configuredByAdmin ? 'Admin Override' : 'Suggested Default'})
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Admin Rate'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Admin Active Overrides Table */}
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
        <h3 className="text-base font-semibold text-[#171514] mb-3">
          Active Admin Area Overrides ({adminOverrides.length})
        </h3>
        {adminOverrides.length === 0 ? (
          <p className="text-xs text-[#6A625A] py-3">
            No custom Admin overrides yet — buyers currently receive the smart System Suggested Petrol &amp; Delivery rates below.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E7E3DC] text-[#6A625A]">
                  <th className="py-2 pr-3">Area Key</th>
                  <th className="py-2 pr-3">Petrol ₹/L</th>
                  <th className="py-2 pr-3">Mileage</th>
                  <th className="py-2 pr-3">Base + Margin</th>
                  <th className="py-2 pr-3">Surge</th>
                  <th className="py-2 pr-3">Free Delivery ≥</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {adminOverrides.map((ov) => (
                  <tr key={ov.pricingId} className="border-b border-[#F2EFE9]">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#171514]">
                      {ov.postalCode ? `PIN ${ov.postalCode}` : ov.city || 'Global Default'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{formatINR(ov.petrolPricePerLitre)}/L</td>
                    <td className="py-2.5 pr-3 font-mono">{ov.bikeMileageKmPerLitre} km/L</td>
                    <td className="py-2.5 pr-3 font-mono">
                      {formatINR(ov.baseFee)} + {formatINR(ov.perKmMarginFee)}/km
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{formatINR(ov.surgeFee)}</td>
                    <td className="py-2.5 pr-3 font-mono">
                      {formatINR(ov.hyperlocalFreeThreshold)} / {formatINR(ov.marketplaceFreeThreshold)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleReset(ov.pricingId)}
                        className="px-2.5 py-1 border border-[#FECDD3] text-[#9E1B32] hover:bg-[#FFF1F2] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset to Suggested</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* System Default Suggested Baselines */}
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
        <h3 className="text-base font-semibold text-[#171514] mb-1">
          Suggested Area Petrol &amp; Delivery Baselines (Active Until Admin Configures)
        </h3>
        <p className="text-xs text-[#6A625A] mb-4">
          Click any city below to customize its petrol rate, rider fee, or free-delivery minimum.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {suggestedBaselines.map((b) => (
            <div
              key={b.city}
              className="p-3.5 border border-[#E7E3DC] bg-[#FAF9F7] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#171514] flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#9E1B32]" />
                  <span>{b.city}</span>
                  <span className="text-[10px] font-normal text-[#6A625A]">({b.stateName})</span>
                </p>
                <p className="text-[11px] font-mono text-[#5C564E] mt-0.5">
                  ⛽ {formatINR(b.petrolPricePerLitre)}/L ({formatINR(b.fuelCostPerKm)}/km) · Delivery{' '}
                  <strong>{formatINR(b.sampleHyperlocalFee)}</strong>
                </p>
                <span
                  className={`inline-block mt-1 px-1.5 py-0.5 text-[10px] font-semibold border ${
                    b.hasAdminOverride
                      ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                      : 'bg-white text-[#9A3412] border-[#FED7AA]'
                  }`}
                >
                  {b.hasAdminOverride ? 'Admin Override Active' : 'System Suggestion'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => loadBaselineIntoEditor(b)}
                className="px-2.5 py-1.5 bg-white border border-[#DCD5CA] hover:border-[#171514] text-[11px] font-semibold text-[#171514] shrink-0 cursor-pointer"
              >
                Override
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
