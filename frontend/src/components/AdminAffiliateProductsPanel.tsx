import {
  CheckCircle2,
  Edit3,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  fetchAdminAffiliateProducts,
  softDeleteAffiliateProductByAdmin,
  updateAffiliatePricesByAdmin,
  updateAffiliateStatusByAdmin,
  type AdminAffiliateProduct,
} from '../lib/adminCategoriesClient';
import { formatINR } from '../lib/format';
import { SmartImage } from './SmartImage';

interface AdminAffiliateProductsPanelProps {
  onNotify?: (msg: string) => void;
}

type StatusFilter = 'all' | 'active' | 'inactive';

export function AdminAffiliateProductsPanel({ onNotify }: AdminAffiliateProductsPanelProps) {
  const [items, setItems] = useState<AdminAffiliateProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editing, setEditing] = useState<AdminAffiliateProduct | null>(null);
  const [editAmazonPrice, setEditAmazonPrice] = useState('');
  const [editFlipkartPrice, setEditFlipkartPrice] = useState('');
  const [editEvent, setEditEvent] = useState('');

  const loadItems = useCallback(
    async (announce = false) => {
      setLoading(true);
      setError('');
      try {
        const data = await fetchAdminAffiliateProducts();
        setItems(Array.isArray(data) ? data : []);
        if (announce) onNotify?.('Refreshed Affiliate / Price Compare catalog from DB.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load affiliate products.');
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadItems(false);
  }, [loadItems]);

  const isItemActive = (item: AdminAffiliateProduct) =>
    item.active !== false && (item.status || 'active').toLowerCase() !== 'inactive';

  const stats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    const byCat: Record<string, number> = {};
    for (const it of items) {
      byCat[it.category] = (byCat[it.category] || 0) + 1;
      if (isItemActive(it)) active += 1;
      else inactive += 1;
    }
    return { total: items.length, active, inactive, byCat };
  }, [items]);

  const categories = useMemo(
    () => ['All', ...Object.keys(stats.byCat).filter(Boolean).sort()],
    [stats.byCat]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const act = isItemActive(it);
      if (statusFilter === 'active' && !act) return false;
      if (statusFilter === 'inactive' && act) return false;
      if (categoryFilter !== 'All' && it.category !== categoryFilter) return false;
      if (!q) return true;
      const hay =
        `${it.title} ${it.brand} ${it.category} ${it.subCategory} ${it.id} ${it.amazonAsin || ''} ${it.flipkartPid || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, categoryFilter, statusFilter, search]);

  const openEdit = (it: AdminAffiliateProduct) => {
    setEditing(it);
    setEditAmazonPrice(String(it.amazonPrice || 0));
    setEditFlipkartPrice(String(it.flipkartPrice || 0));
    setEditEvent('');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || busyId) return;
    setBusyId(editing.id);
    try {
      await updateAffiliatePricesByAdmin(editing.id, {
        amazonPrice: Number(editAmazonPrice) > 0 ? Number(editAmazonPrice) : undefined,
        flipkartPrice: Number(editFlipkartPrice) > 0 ? Number(editFlipkartPrice) : undefined,
        event: editEvent.trim() || undefined,
      });
      onNotify?.(`Updated prices for "${editing.title}".`);
      setEditing(null);
      await loadItems(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to update affiliate product.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSoftDelete = async (it: AdminAffiliateProduct) => {
    setBusyId(it.id);
    try {
      await softDeleteAffiliateProductByAdmin(it.id);
      setConfirmDeleteId(null);
      onNotify?.(`"${it.title}" hidden from Price Compare and kept in DB as inactive.`);
      await loadItems(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to deactivate affiliate product.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivate = async (it: AdminAffiliateProduct) => {
    setBusyId(it.id);
    try {
      await updateAffiliateStatusByAdmin(it.id, true);
      onNotify?.(`"${it.title}" reactivated and visible in Price Compare.`);
      await loadItems(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to reactivate affiliate product.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E7E3DC] p-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45309] mb-1">
            Category Page · affiliate_products
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-[#171514] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#B45309]" />
            Affiliate &amp; Price-Compare Products
          </h2>
          <p className="text-xs sm:text-sm text-[#6A625A] mt-1">
            Manage Amazon, Flipkart &amp; partner comparison listings. Deleting an item marks it{' '}
            <code className="font-mono font-semibold text-[#171514]">inactive</code> in the database
            while preserving price history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadItems(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#D8D1C7] text-xs font-semibold text-[#171514] hover:border-[#171514] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Total in Database</p>
          <p className="text-2xl font-semibold font-mono text-[#171514] mt-1">{stats.total}</p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Active Deals</p>
          <p className="text-2xl font-semibold font-mono text-[#047857] mt-1">{stats.active}</p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Inactive in DB</p>
          <p className="text-2xl font-semibold font-mono text-[#9E1B32] mt-1">{stats.inactive}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E7E3DC] p-4 space-y-3">
        {categories.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              const count = cat === 'All' ? stats.total : stats.byCat[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#B45309] border-[#B45309] text-white'
                      : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-[#EFECE6]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'active', label: `Active (${stats.active})` },
                { id: 'inactive', label: `Inactive in DB (${stats.inactive})` },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={`px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                  statusFilter === chip.id
                    ? 'bg-[#171514] border-[#171514] text-white'
                    : 'bg-white border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[#8A8178] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, brand, ASIN, PID..."
              className="w-full sm:w-64 min-h-[38px] pl-9 pr-3 text-xs bg-[#FAF9F7] border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-[#FFF1F2] border border-[#FECDD3] px-4 py-3 text-xs text-[#9E1B32]">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-[#E7E3DC] overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6A625A]">Loading affiliate products…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Sparkles className="w-8 h-8 text-[#C5BCB0] mx-auto" />
            <p className="text-sm font-semibold text-[#171514]">
              No affiliate products match this filter
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E3DC] bg-[#FCFAF7] text-[11px] uppercase tracking-wider text-[#6A625A]">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Amazon / Flipkart</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">DB Status</th>
                  <th className="py-2.5 px-4 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {filtered.map((item) => {
                  const active = isItemActive(item);
                  return (
                    <tr
                      key={item.id}
                      className={!active ? 'bg-[#F5F2EC]/75 opacity-85' : 'hover:bg-[#FAF9F7]'}
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 bg-[#F4F0EA] shrink-0 overflow-hidden">
                            <SmartImage
                              src={item.imageUrl}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 max-w-[240px]">
                            <p className="font-medium text-[#171514] truncate">{item.title}</p>
                            <p className="text-[11px] text-[#6A625A] truncate">
                              {item.brand} · <span className="font-mono">{item.id}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[#171514]">{item.category}</p>
                        <p className="text-[11px] text-[#6A625A]">{item.subCategory}</p>
                      </td>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                        <p className="text-[#171514]">Amz: {formatINR(item.amazonPrice)}</p>
                        <p className="text-[11px] text-[#57524C]">
                          Fkt: {formatINR(item.flipkartPrice)}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#57524C]">
                        {item.source || 'seeded_reference'}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {active ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#171514]/10 text-[#4A453F] border border-[#DCD5CA] text-[11px] font-semibold">
                            INACTIVE · Kept in DB
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => openEdit(item)}
                            className="px-2.5 py-1.5 border border-[#DCD5CA] hover:border-[#171514] bg-white text-[#171514] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Prices</span>
                          </button>
                          {!active ? (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => void handleReactivate(item)}
                              className="px-2.5 py-1.5 border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reactivate</span>
                            </button>
                          ) : confirmDeleteId === item.id ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleSoftDelete(item)}
                                className="px-2.5 py-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {busyId === item.id ? 'Saving...' : 'Confirm Inactive'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 text-[11px] text-[#6A625A] hover:text-[#171514] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Soft-delete affiliate product (keeps row in DB marked inactive)"
                              className="px-2.5 py-1.5 border border-[#FECACA] bg-[#FFF1F2] hover:bg-[#FEE2E2] text-[#9E1B32] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Price Override Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#171514]/55 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-[#DCD5CA] shadow-2xl">
            <div className="px-5 py-4 bg-[#171514] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-[#E8D5B0]">
                  AFFILIATE PRICE OVERRIDE · {editing.id}
                </p>
                <h3 className="text-base font-semibold truncate">{editing.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close editor"
                className="p-1.5 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Amazon Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={editAmazonPrice}
                    onChange={(e) => setEditAmazonPrice(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Flipkart Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={editFlipkartPrice}
                    onChange={(e) => setEditFlipkartPrice(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#4A453F] mb-1">Event / Note (optional)</label>
                <input
                  type="text"
                  maxLength={80}
                  value={editEvent}
                  onChange={(e) => setEditEvent(e.target.value)}
                  placeholder="e.g., Festive Drop, Manual Correction"
                  className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-[38px] px-4 border border-[#DCD5CA] text-[#4A453F] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === editing.id}
                  className="min-h-[38px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{busyId === editing.id ? 'Saving...' : 'Save Prices'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
