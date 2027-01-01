import {
  CheckCircle2,
  Edit3,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CLASSIFIED_CATEGORIES,
  CLASSIFIED_CONDITIONS,
  fetchAdminClassifiedListings,
  softDeleteClassifiedByAdmin,
  updateClassifiedByAdmin,
  updateClassifiedStatusByAdmin,
  type ClassifiedListing,
} from '../lib/classifiedsClient';
import { subscribeRealtimeTopic } from '../lib/firebase';
import { formatINR, formatShortDate } from '../lib/format';
import { ClassifiedImage } from './ClassifiedImage';

interface AdminUsedProductsPanelProps {
  onNotify?: (msg: string) => void;
}

type StatusFilter = 'all' | 'active' | 'reserved' | 'sold' | 'paused' | 'inactive';

export function AdminUsedProductsPanel({ onNotify }: AdminUsedProductsPanelProps) {
  const [listings, setListings] = useState<ClassifiedListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit modal state
  const [editing, setEditing] = useState<ClassifiedListing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editCategory, setEditCategory] = useState<string>(CLASSIFIED_CATEGORIES[0]);
  const [editCondition, setEditCondition] = useState<string>(CLASSIFIED_CONDITIONS[1]);
  const [editPrice, setEditPrice] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editStatus, setEditStatus] = useState<ClassifiedListing['status']>('active');
  const [editDescription, setEditDescription] = useState('');

  const loadListings = useCallback(async (announce = false) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminClassifiedListings();
      setListings(Array.isArray(data) ? data : []);
      if (announce) onNotify?.('Refreshed Used Products (Classifieds) listings from DB.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load used product listings.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadListings(false);
    return subscribeRealtimeTopic(['classifieds', 'admin'], () => {
      void loadListings(false);
    });
  }, [loadListings]);

  const isInactiveRecord = (status: string) =>
    status === 'inactive' || status === 'removed';

  const stats = useMemo(() => {
    let active = 0;
    let soldOrReserved = 0;
    let paused = 0;
    let inactive = 0;
    const byCat: Record<string, number> = {};
    for (const l of listings) {
      byCat[l.category] = (byCat[l.category] || 0) + 1;
      if (isInactiveRecord(l.status)) inactive += 1;
      else if (l.status === 'active') active += 1;
      else if (l.status === 'sold' || l.status === 'reserved') soldOrReserved += 1;
      else if (l.status === 'paused') paused += 1;
    }
    return { total: listings.length, active, soldOrReserved, paused, inactive, byCat };
  }, [listings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      if (categoryFilter !== 'All' && l.category !== categoryFilter) return false;
      if (statusFilter === 'inactive' && !isInactiveRecord(l.status)) return false;
      if (statusFilter !== 'all' && statusFilter !== 'inactive' && l.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const hay =
        `${l.title} ${l.brand} ${l.category} ${l.subCategory} ${l.sellerName} ${l.city} ${l.area} ${l.listingId} ${l.status}`.toLowerCase();
      return hay.includes(q);
    });
  }, [listings, categoryFilter, statusFilter, search]);

  const openEdit = (l: ClassifiedListing) => {
    setEditing(l);
    setEditTitle(l.title);
    setEditBrand(l.brand || '');
    setEditCategory(l.category || CLASSIFIED_CATEGORIES[0]);
    setEditCondition(l.conditionGrade || CLASSIFIED_CONDITIONS[1]);
    setEditPrice(String(l.price ?? 0));
    setEditCity(l.city || '');
    setEditArea(l.area || '');
    setEditStatus(l.status === 'removed' ? 'inactive' : l.status);
    setEditDescription(l.description || '');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || busyId) return;
    setBusyId(editing.listingId);
    try {
      await updateClassifiedByAdmin(editing.listingId, {
        title: editTitle.trim() || editing.title,
        brand: editBrand.trim(),
        category: editCategory,
        conditionGrade: editCondition,
        price: Math.max(0, Number(editPrice) || 0),
        city: editCity.trim(),
        area: editArea.trim(),
        description: editDescription.trim(),
        status: editStatus,
      });
      onNotify?.(`Updated "${editTitle.trim() || editing.title}" (status: ${editStatus}).`);
      setEditing(null);
      await loadListings(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to update used listing.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSoftDelete = async (l: ClassifiedListing) => {
    setBusyId(l.listingId);
    try {
      await softDeleteClassifiedByAdmin(l.listingId);
      setConfirmDeleteId(null);
      onNotify?.(
        `"${l.title}" removed from Used Products marketplace and kept in DB as inactive.`
      );
      await loadListings(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to deactivate listing.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivate = async (l: ClassifiedListing) => {
    setBusyId(l.listingId);
    try {
      await updateClassifiedStatusByAdmin(l.listingId, 'active');
      onNotify?.(`"${l.title}" reactivated and visible on Used Products marketplace.`);
      await loadListings(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to reactivate listing.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-[#E7E3DC] p-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7C3AED] mb-1">
            Category Page · classified_listings
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-[#171514] flex items-center gap-2">
            <Tag className="w-5 h-5 text-[#7C3AED]" />
            Used Products &amp; Classifieds
          </h2>
          <p className="text-xs sm:text-sm text-[#6A625A] mt-1">
            Moderate all pre-owned listings across Cars &amp; Bikes, Mobiles, Electronics,
            Furniture, Fashion &amp; more. Deleted ads remain preserved in the database as{' '}
            <code className="font-mono font-semibold text-[#171514]">inactive</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadListings(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#D8D1C7] text-xs font-semibold text-[#171514] hover:border-[#171514] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Total in Database</p>
          <p className="text-2xl font-semibold font-mono text-[#171514] mt-1">{stats.total}</p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Active Ads</p>
          <p className="text-2xl font-semibold font-mono text-[#047857] mt-1">{stats.active}</p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Reserved / Sold</p>
          <p className="text-2xl font-semibold font-mono text-[#1D4ED8] mt-1">
            {stats.soldOrReserved}
          </p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Inactive in DB</p>
          <p className="text-2xl font-semibold font-mono text-[#9E1B32] mt-1">{stats.inactive}</p>
        </div>
      </div>

      {/* Sub-Category Filter Chips */}
      <div className="bg-white border border-[#E7E3DC] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...CLASSIFIED_CATEGORIES] as const).map((cat) => {
            const active = categoryFilter === cat;
            const count = cat === 'All' ? stats.total : stats.byCat[cat] || 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                    : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-[#EFECE6]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'active', label: `Active (${stats.active})` },
                { id: 'reserved', label: 'Reserved' },
                { id: 'sold', label: 'Sold' },
                { id: 'paused', label: `Paused (${stats.paused})` },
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
              placeholder="Search title, seller, city, ID..."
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

      {/* Listings Table */}
      <div className="bg-white border border-[#E7E3DC] overflow-hidden">
        {loading && listings.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6A625A]">Loading used product ads…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Tag className="w-8 h-8 text-[#C5BCB0] mx-auto" />
            <p className="text-sm font-semibold text-[#171514]">
              No used product listings match this filter
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E3DC] bg-[#FCFAF7] text-[11px] uppercase tracking-wider text-[#6A625A]">
                  <th className="py-2.5 px-4">Item</th>
                  <th className="py-2.5 px-4">Category / Condition</th>
                  <th className="py-2.5 px-4">Seller &amp; City</th>
                  <th className="py-2.5 px-4">Price</th>
                  <th className="py-2.5 px-4">DB Status</th>
                  <th className="py-2.5 px-4 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {filtered.map((item) => {
                  const inactive = isInactiveRecord(item.status);
                  return (
                    <tr
                      key={item.listingId}
                      className={inactive ? 'bg-[#F5F2EC]/75 opacity-85' : 'hover:bg-[#FAF9F7]'}
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 bg-[#F4F0EA] shrink-0 overflow-hidden">
                            <ClassifiedImage
                              src={item.imageUrl}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 max-w-[240px]">
                            <p className="font-medium text-[#171514] truncate">{item.title}</p>
                            <p className="text-[11px] font-mono text-[#6A625A] truncate">
                              {item.listingId} · {formatShortDate(item.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[#171514]">{item.category}</p>
                        <p className="text-[11px] text-[#6A625A]">
                          {item.conditionGrade}
                          {item.brand ? ` · ${item.brand}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[#171514]">{item.sellerName}</p>
                        <p className="text-[11px] text-[#6A625A] inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>
                            {[item.area, item.city].filter(Boolean).join(', ') || '—'}
                          </span>
                        </p>
                      </td>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                        <span className="font-semibold text-[#171514]">
                          {item.freeGiveaway ? 'FREE' : formatINR(item.price)}
                        </span>
                        <p className="text-[10px] text-[#6A625A]">
                          {item.viewsCount} views · {item.favoritesCount} saves
                        </p>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {inactive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#171514]/10 text-[#4A453F] border border-[#DCD5CA] text-[11px] font-semibold">
                            {item.status.toUpperCase()} · Kept in DB
                          </span>
                        ) : item.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-semibold capitalize">
                            {item.status}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === item.listingId}
                            onClick={() => openEdit(item)}
                            className="px-2.5 py-1.5 border border-[#DCD5CA] hover:border-[#171514] bg-white text-[#171514] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          {inactive ? (
                            <button
                              type="button"
                              disabled={busyId === item.listingId}
                              onClick={() => void handleReactivate(item)}
                              className="px-2.5 py-1.5 border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reactivate</span>
                            </button>
                          ) : confirmDeleteId === item.listingId ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.listingId}
                                onClick={() => void handleSoftDelete(item)}
                                className="px-2.5 py-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {busyId === item.listingId ? 'Saving...' : 'Confirm Inactive'}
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
                              disabled={busyId === item.listingId}
                              onClick={() => setConfirmDeleteId(item.listingId)}
                              title="Soft-delete listing (keeps row in DB marked inactive)"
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

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#171514]/55 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white border border-[#DCD5CA] shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="px-5 py-4 bg-[#171514] text-white flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono text-[#E8D5B0]">
                  ADMIN USED PRODUCT EDITOR · {editing.listingId}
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
            <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#4A453F] mb-1">Title</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] bg-white text-[#171514]"
                  >
                    {CLASSIFIED_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Condition</label>
                  <select
                    value={editCondition}
                    onChange={(e) => setEditCondition(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] bg-white text-[#171514]"
                  >
                    {CLASSIFIED_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Brand</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">City</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Area / Locality</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editArea}
                    onChange={(e) => setEditArea(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#4A453F] mb-1">DB Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ClassifiedListing['status'])}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] bg-white text-[#171514]"
                  >
                    <option value="active">Active (Visible to Buyers)</option>
                    <option value="reserved">Reserved</option>
                    <option value="sold">Sold</option>
                    <option value="paused">Paused (Hidden from Buyers)</option>
                    <option value="inactive">Inactive (Soft-Deleted in DB)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#4A453F] mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-3 border border-[#DCD5CA] text-[#171514]"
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
                  disabled={busyId === editing.listingId}
                  className="min-h-[38px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{busyId === editing.listingId ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
