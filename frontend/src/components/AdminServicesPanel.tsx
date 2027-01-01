import {
  CheckCircle2,
  Edit3,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  fetchAdminServiceOfferings,
  softDeleteServiceByAdmin,
  updateServiceOfferingByAdmin,
  updateServiceStatusByAdmin,
  type AdminServiceOffering,
} from '../lib/adminCategoriesClient';
import { subscribeRealtimeTopic } from '../lib/firebase';
import { formatINR } from '../lib/format';
import { VALID_SERVICE_CATEGORIES } from '../types';

interface AdminServicesPanelProps {
  onNotify?: (msg: string) => void;
}

type StatusFilter = 'all' | 'active' | 'paused' | 'inactive';

export function AdminServicesPanel({ onNotify }: AdminServicesPanelProps) {
  const [offerings, setOfferings] = useState<AdminServiceOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editing, setEditing] = useState<AdminServiceOffering | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(VALID_SERVICE_CATEGORIES[0]);
  const [editCity, setEditCity] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editMrp, setEditMrp] = useState('');
  const [editWarranty, setEditWarranty] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'paused' | 'inactive'>('active');
  const [editDescription, setEditDescription] = useState('');

  const loadOfferings = useCallback(
    async (announce = false) => {
      setLoading(true);
      setError('');
      try {
        const data = await fetchAdminServiceOfferings();
        setOfferings(Array.isArray(data) ? data : []);
        if (announce) onNotify?.('Refreshed Home & Local Services offerings from DB.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load service offerings.');
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadOfferings(false);
    return subscribeRealtimeTopic(['services', 'admin'], () => {
      void loadOfferings(false);
    });
  }, [loadOfferings]);

  const stats = useMemo(() => {
    let active = 0;
    let paused = 0;
    let inactive = 0;
    const byCat: Record<string, number> = {};
    for (const o of offerings) {
      byCat[o.category] = (byCat[o.category] || 0) + 1;
      if (o.status === 'inactive') inactive += 1;
      else if (o.status === 'paused') paused += 1;
      else active += 1;
    }
    return { total: offerings.length, active, paused, inactive, byCat };
  }, [offerings]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(offerings.map((o) => o.category).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [offerings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offerings.filter((o) => {
      if (categoryFilter !== 'All' && o.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const hay =
        `${o.title} ${o.businessName} ${o.category} ${o.city} ${o.serviceCode || ''} ${o.offeringId} ${o.status}`.toLowerCase();
      return hay.includes(q);
    });
  }, [offerings, categoryFilter, statusFilter, search]);

  const openEdit = (o: AdminServiceOffering) => {
    setEditing(o);
    setEditTitle(o.title);
    setEditCategory(o.category || VALID_SERVICE_CATEGORIES[0]);
    setEditCity(o.city || '');
    setEditPrice(String(o.price ?? 0));
    setEditMrp(String(o.mrp ?? o.price ?? 0));
    setEditWarranty(String(o.warrantyDays ?? 0));
    setEditStatus(o.status);
    setEditDescription(o.description || '');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || busyId) return;
    setBusyId(editing.offeringId);
    try {
      await updateServiceOfferingByAdmin(editing.offeringId, {
        title: editTitle.trim() || editing.title,
        category: editCategory,
        city: editCity.trim() || editing.city,
        price: Math.max(0, Number(editPrice) || 0),
        mrp: Math.max(0, Number(editMrp) || 0),
        warrantyDays: Math.max(0, Math.round(Number(editWarranty) || 0)),
        description: editDescription.trim(),
        status: editStatus,
      });
      onNotify?.(`Updated "${editTitle.trim() || editing.title}" (status: ${editStatus}).`);
      setEditing(null);
      await loadOfferings(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to update service offering.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSoftDelete = async (o: AdminServiceOffering) => {
    setBusyId(o.offeringId);
    try {
      await softDeleteServiceByAdmin(o.offeringId);
      setConfirmDeleteId(null);
      onNotify?.(`"${o.title}" removed from service bookings and kept in DB as inactive.`);
      await loadOfferings(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to deactivate service.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivate = async (o: AdminServiceOffering) => {
    setBusyId(o.offeringId);
    try {
      await updateServiceStatusByAdmin(o.offeringId, 'active');
      onNotify?.(`"${o.title}" reactivated and visible in Home & Local Services.`);
      await loadOfferings(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to reactivate service.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E7E3DC] p-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1D4ED8] mb-1">
            Category Page · service_offerings (SRV-)
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-[#171514] flex items-center gap-2">
            <Wrench className="w-5 h-5 text-[#1D4ED8]" />
            Home &amp; Local Services
          </h2>
          <p className="text-xs sm:text-sm text-[#6A625A] mt-1">
            Manage electrician, plumber, AC repair, salon, mechanics, drivers &amp; all service
            offerings. Deleted services stay in the database marked{' '}
            <code className="font-mono font-semibold text-[#171514]">inactive</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOfferings(true)}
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
          <p className="text-xs text-[#6A625A]">Active Services</p>
          <p className="text-2xl font-semibold font-mono text-[#047857] mt-1">{stats.active}</p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Paused</p>
          <p className="text-2xl font-semibold font-mono text-[#D97706] mt-1">{stats.paused}</p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Inactive in DB</p>
          <p className="text-2xl font-semibold font-mono text-[#9E1B32] mt-1">{stats.inactive}</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-[#E7E3DC] p-4 space-y-3">
        {availableCategories.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {availableCategories.map((cat) => {
              const active = categoryFilter === cat;
              const count = cat === 'All' ? stats.total : stats.byCat[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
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
              placeholder="Search service, provider, city, code..."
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

      {/* Services Table */}
      <div className="bg-white border border-[#E7E3DC] overflow-hidden">
        {loading && offerings.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6A625A]">Loading service offerings…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Wrench className="w-8 h-8 text-[#C5BCB0] mx-auto" />
            <p className="text-sm font-semibold text-[#171514]">
              No service offerings match this filter
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E7E3DC] bg-[#FCFAF7] text-[11px] uppercase tracking-wider text-[#6A625A]">
                  <th className="py-2.5 px-4">Service</th>
                  <th className="py-2.5 px-4">Code &amp; Category</th>
                  <th className="py-2.5 px-4">Provider &amp; City</th>
                  <th className="py-2.5 px-4">Price / Warranty</th>
                  <th className="py-2.5 px-4">DB Status</th>
                  <th className="py-2.5 px-4 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {filtered.map((item) => {
                  const inactive = item.status === 'inactive';
                  return (
                    <tr
                      key={item.offeringId}
                      className={inactive ? 'bg-[#F5F2EC]/75 opacity-85' : 'hover:bg-[#FAF9F7]'}
                    >
                      <td className="py-2.5 px-4 max-w-[260px]">
                        <p className="font-medium text-[#171514] truncate">{item.title}</p>
                        <p className="text-[11px] text-[#6A625A] truncate">
                          {item.durationMins} mins · {item.pricingUnit || 'Per Visit'}
                        </p>
                      </td>
                      <td className="py-2.5 px-4">
                        {item.serviceCode && (
                          <span className="inline-block px-1.5 py-0.5 font-mono font-bold text-[10px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] mb-0.5">
                            {item.serviceCode}
                          </span>
                        )}
                        <p className="text-[#4A453F]">{item.category}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[#171514]">{item.businessName}</p>
                        <p className="text-[11px] text-[#6A625A] inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>{item.city || '—'}</span>
                        </p>
                      </td>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                        <span className="font-semibold text-[#171514]">
                          {formatINR(item.price)}
                        </span>
                        <p className="text-[10px] text-[#6A625A]">
                          {item.warrantyDays}d warranty · {item.stock} slots
                        </p>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {inactive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#171514]/10 text-[#4A453F] border border-[#DCD5CA] text-[11px] font-semibold">
                            INACTIVE · Kept in DB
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
                            disabled={busyId === item.offeringId}
                            onClick={() => openEdit(item)}
                            className="px-2.5 py-1.5 border border-[#DCD5CA] hover:border-[#171514] bg-white text-[#171514] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {inactive ? (
                            <button
                              type="button"
                              disabled={busyId === item.offeringId}
                              onClick={() => void handleReactivate(item)}
                              className="px-2.5 py-1.5 border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reactivate</span>
                            </button>
                          ) : confirmDeleteId === item.offeringId ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.offeringId}
                                onClick={() => void handleSoftDelete(item)}
                                className="px-2.5 py-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {busyId === item.offeringId ? 'Saving...' : 'Confirm Inactive'}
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
                              disabled={busyId === item.offeringId}
                              onClick={() => setConfirmDeleteId(item.offeringId)}
                              title="Soft-delete service (keeps row in DB marked inactive)"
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
                  ADMIN SERVICE EDITOR · {editing.serviceCode || editing.offeringId}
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
                  <label className="block font-medium text-[#4A453F] mb-1">Service Title</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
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
                    {VALID_SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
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
                  <label className="block font-medium text-[#4A453F] mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editMrp}
                    onChange={(e) => setEditMrp(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Warranty (days)</label>
                  <input
                    type="number"
                    min={0}
                    value={editWarranty}
                    onChange={(e) => setEditWarranty(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">DB Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as 'active' | 'paused' | 'inactive')
                    }
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] bg-white text-[#171514]"
                  >
                    <option value="active">Active (Visible to Customers)</option>
                    <option value="paused">Paused (Hidden from Customers)</option>
                    <option value="inactive">Inactive (Soft-Deleted in DB)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#4A453F] mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={500}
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
                  disabled={busyId === editing.offeringId}
                  className="min-h-[38px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{busyId === editing.offeringId ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
