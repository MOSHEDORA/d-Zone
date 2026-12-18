import { Layers, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '../lib/format';

interface VerticalTableBlock {
  key: 'kirana' | 'food' | 'medicines' | 'services' | 'others' | string;
  label: string;
  apiBase?: string;
  tableName: string;
  cartTableName?: string;
  orderTableName?: string;
  codePrefix: string;
  deliverySla: string;
  itemCount: number;
  cartCount?: number;
  ordersCount: number;
  items: Array<Record<string, unknown>>;
}

interface VerticalTablesPanelProps {
  onNotify?: (msg: string) => void;
}

const BADGE_CLASSES: Record<string, string> = {
  kirana: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  food: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
  medicines: 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]',
  services: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  others: 'bg-[#F5F2EC] text-[#4A453F] border-[#E4DDD2]',
};

export function VerticalTablesPanel({ onNotify }: VerticalTablesPanelProps) {
  const [tables, setTables] = useState<VerticalTableBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeKey, setActiveKey] = useState<string>('all');

  const loadTables = useCallback(async (announce = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/verticals/tables');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { tables?: VerticalTableBlock[] };
      setTables(Array.isArray(data.tables) ? data.tables : []);
      if (announce && onNotify) {
        onNotify('Refreshed live Kirana, Food, Medicines, Services & Marketplace SQL tables.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vertical tables.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadTables(false);
  }, [loadTables]);

  const visibleTables =
    activeKey === 'all' ? tables : tables.filter((t) => t.key === activeKey);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9E1B32] mb-1">
              Dedicated SQL Schemas & Prefix Codes
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#171514] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#9E1B32]" />
              Separate Vertical Tables & Codes
            </h2>
            <p className="text-xs sm:text-sm text-[#6A625A] mt-1">
              Kirana (<code className="font-mono font-semibold text-[#047857]">KRN-</code>), Food (
              <code className="font-mono font-semibold text-[#C2410C]">FOD-</code>), Medicines (
              <code className="font-mono font-semibold text-[#9E1B32]">MED-</code>), Services (
              <code className="font-mono font-semibold text-[#1D4ED8]">SRV-</code>), and Marketplace
              Others (<code className="font-mono font-semibold text-[#4A453F]">MKT-</code>) each sync
              into their own database table and order number prefix.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadTables(true)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#D8D1C7] text-xs font-semibold text-[#171514] hover:border-[#171514] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync & Refresh
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 mt-5">
          {tables.map((tbl) => {
            const isSelected = activeKey === tbl.key;
            return (
              <button
                key={tbl.key}
                type="button"
                onClick={() => setActiveKey(isSelected ? 'all' : tbl.key)}
                className={`text-left p-3.5 border transition-colors ${
                  isSelected
                    ? 'border-[#171514] bg-[#FAF9F7] ring-1 ring-[#171514]'
                    : 'border-[#E7E3DC] bg-white hover:border-[#171514]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`px-2 py-0.5 text-[11px] font-mono font-bold border ${
                      BADGE_CLASSES[tbl.key] || BADGE_CLASSES.others
                    }`}
                  >
                    {tbl.codePrefix}*
                  </span>
                  <span className="text-[11px] font-mono text-[#6A625A]">
                    {tbl.ordersCount} orders
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#171514]">{tbl.label}</p>
                <p className="text-[11px] font-mono text-[#6A625A] mt-0.5 truncate">
                  {tbl.apiBase || `/api/${tbl.key}`} · {tbl.tableName}
                </p>
                <p className="text-[10px] font-mono text-[#8A8178] truncate">
                  {tbl.cartTableName || `${tbl.key}_cart_items`} ({tbl.cartCount ?? 0}) ·{' '}
                  {tbl.orderTableName || `${tbl.key}_orders`}
                </p>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#EFECE6] text-xs">
                  <span className="font-mono font-semibold text-[#171514]">
                    {tbl.itemCount} rows
                  </span>
                  <span className="text-[10px] text-[#5C564E] truncate max-w-[120px]">
                    {tbl.deliverySla}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {activeKey !== 'all' && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setActiveKey('all')}
              className="text-xs font-semibold text-[#9E1B32] hover:underline"
            >
              ← Show all 5 vertical tables
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-[#FFF1F2] border border-[#FECDD3] px-4 py-3 text-xs text-[#9E1B32]">
          {error}
        </div>
      )}

      {/* Individual Tables */}
      {visibleTables.map((tbl) => (
        <div key={tbl.key} className="bg-white border border-[#E7E3DC] overflow-hidden">
          <div className="px-5 py-4 bg-[#FAF9F7] border-b border-[#E7E3DC] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`px-2.5 py-0.5 text-xs font-mono font-bold border ${
                  BADGE_CLASSES[tbl.key] || BADGE_CLASSES.others
                }`}
              >
                {tbl.codePrefix}
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#171514]">{tbl.label}</h3>
                <p className="text-[11px] font-mono text-[#6A625A]">
                  API: <strong className="text-[#171514]">{tbl.apiBase || `/api/${tbl.key}`}</strong>{' '}
                  · SQL Tables:{' '}
                  <strong className="text-[#171514]">{tbl.tableName}</strong>,{' '}
                  <strong className="text-[#171514]">{tbl.cartTableName || `${tbl.key}_cart_items`}</strong>,{' '}
                  <strong className="text-[#171514]">{tbl.orderTableName || `${tbl.key}_orders`}</strong> ·{' '}
                  Prefix: <strong className="text-[#171514]">{tbl.codePrefix}xxxxxxxx</strong> ·{' '}
                  {tbl.deliverySla}
                </p>
              </div>
            </div>
            <div className="text-xs font-mono text-[#5C564E]">
              {tbl.itemCount} items · {tbl.ordersCount} orders
            </div>
          </div>

          {tbl.items.length === 0 ? (
            <div className="px-5 py-6 text-xs text-[#6A625A]">
              No rows stored in <code className="font-mono">{tbl.tableName}</code> yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E7E3DC] bg-[#FCFAF7] text-[11px] uppercase tracking-wider text-[#6A625A]">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Title / Partner</th>
                    <th className="py-2.5 px-4">
                      {tbl.key === 'kirana'
                        ? 'Pack / Expiry / FSSAI'
                        : tbl.key === 'food'
                          ? 'Cuisine / Diet / Prep'
                          : tbl.key === 'medicines'
                            ? 'Batch / Expiry / Rx'
                            : tbl.key === 'services'
                              ? 'Category / Estimate / Warranty'
                              : 'Department / Spec'}
                    </th>
                    <th className="py-2.5 px-4">Price</th>
                    <th className="py-2.5 px-4">Stock / Status</th>
                    <th className="py-2.5 px-4">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {tbl.items.map((row, idx) => {
                    const code =
                      String(row.itemCode || row.serviceCode || row.offeringId || row.productId || idx);
                    const title = String(row.title || 'Untitled');
                    const partner = String(row.storeName || row.businessName || '');
                    const price = Number(row.price || 0);
                    const mrp = Number(row.mrp || price);
                    const stock = Number(row.stock ?? 0);
                    const status = String(row.status || 'active');
                    const sla = String(row.deliverySla || tbl.deliverySla);

                    let detail = '';
                    if (tbl.key === 'kirana') {
                      detail = [
                        row.packUnit ? `Unit: ${String(row.packUnit)}` : '',
                        row.expiryDate ? `Exp: ${String(row.expiryDate)}` : 'Fresh Stock',
                        row.fssaiLicense ? `FSSAI: ${String(row.fssaiLicense)}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ');
                    } else if (tbl.key === 'food') {
                      detail = [
                        String(row.dietaryType || 'Veg'),
                        String(row.cuisine || row.subCategory || ''),
                        row.prepTimeMins ? `Prep: ${String(row.prepTimeMins)}` : '',
                        row.spiceLevel ? `Spice: ${String(row.spiceLevel)}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ');
                    } else if (tbl.key === 'medicines') {
                      detail = [
                        row.batchNumber ? `Batch: ${String(row.batchNumber)}` : 'Batch Verified',
                        row.expiryDate ? `Exp: ${String(row.expiryDate)}` : '',
                        String(row.prescriptionType || 'OTC'),
                      ]
                        .filter(Boolean)
                        .join(' · ');
                    } else if (tbl.key === 'services') {
                      const estMin = Number(row.estimateMin || price);
                      const estMax = Number(row.estimateMax || price);
                      detail = `${String(row.category || '')} · Est ${formatINR(estMin)}–${formatINR(estMax)} · ${String(row.warrantyDays ?? 15)}d warranty`;
                    } else {
                      detail = [String(row.department || row.category || ''), String(row.warrantyOrSpec || '')]
                        .filter(Boolean)
                        .join(' · ');
                    }

                    return (
                      <tr key={code + idx} className="hover:bg-[#FAF9F7]">
                        <td className="py-2.5 px-4 font-mono font-bold text-[#171514] whitespace-nowrap">
                          {code}
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-[#171514] line-clamp-1">{title}</p>
                          <p className="text-[11px] text-[#6A625A]">{partner}</p>
                        </td>
                        <td className="py-2.5 px-4 text-[#4A453F]">{detail || 'Standard'}</td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                          <span className="font-semibold text-[#171514]">{formatINR(price)}</span>
                          {mrp > price && (
                            <span className="ml-1.5 text-[10px] line-through text-[#8C847B]">
                              {formatINR(mrp)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                          {stock} · {status}
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-[#4A453F] whitespace-nowrap">
                          {sla}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
