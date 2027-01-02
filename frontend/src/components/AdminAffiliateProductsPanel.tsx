import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Link2,
  Plus,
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
  createAffiliateProductByAdmin,
  fetchAdminAffiliateProducts,
  runAffiliateDiscoveryByAdmin,
  softDeleteAffiliateProductByAdmin,
  updateAffiliatePricesByAdmin,
  updateAffiliateStatusByAdmin,
  type AdminAffiliateExtraStore,
  type AdminAffiliateProduct,
} from '../lib/adminCategoriesClient';
import { openPartnerStoreWindow } from '../lib/affiliateClient';
import { formatINR } from '../lib/format';
import { SmartImage } from './SmartImage';

interface AdminAffiliateProductsPanelProps {
  onNotify?: (msg: string) => void;
}

type StatusFilter = 'all' | 'active' | 'inactive';

const AFFILIATE_CATEGORIES = [
  'Mobiles & Tablets',
  'Electronics & Audio',
  'Apparel & Fashion',
  'Home & Kitchen',
  'Groceries & Essentials',
  'Beauty & Personal Care',
  'TVs & Appliances',
  'Furniture & Decor',
  'Sports & Mobility',
  'Health & Wellness',
  'Books, Stationery & Auto',
  'Toys & Baby Care',
];

function getExtraStore(item: AdminAffiliateProduct | null, store: string): AdminAffiliateExtraStore | undefined {
  return item?.extraStores?.find((s) => (s.store || '').toLowerCase() === store.toLowerCase());
}

export function AdminAffiliateProductsPanel({ onNotify }: AdminAffiliateProductsPanelProps) {
  const [items, setItems] = useState<AdminAffiliateProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal state: either creating a new manual product or editing an existing one
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<AdminAffiliateProduct | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formCategory, setFormCategory] = useState('Electronics & Audio');
  const [formSubCategory, setFormSubCategory] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formMrp, setFormMrp] = useState('');
  const [formAmazonPrice, setFormAmazonPrice] = useState('');
  const [formAmazonUrl, setFormAmazonUrl] = useState('');
  const [formFlipkartPrice, setFormFlipkartPrice] = useState('');
  const [formFlipkartUrl, setFormFlipkartUrl] = useState('');
  const [formMeeshoPrice, setFormMeeshoPrice] = useState('');
  const [formMeeshoUrl, setFormMeeshoUrl] = useState('');
  const [formMyntraPrice, setFormMyntraPrice] = useState('');
  const [formMyntraUrl, setFormMyntraUrl] = useState('');
  const [formKeywords, setFormKeywords] = useState('');
  const [formEvent, setFormEvent] = useState('');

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

  const openCreate = () => {
    setEditing(null);
    setModalMode('create');
    setFormTitle('');
    setFormBrand('');
    setFormCategory('Electronics & Audio');
    setFormSubCategory('');
    setFormImageUrl('');
    setFormMrp('');
    setFormAmazonPrice('');
    setFormAmazonUrl('');
    setFormFlipkartPrice('');
    setFormFlipkartUrl('');
    setFormMeeshoPrice('');
    setFormMeeshoUrl('');
    setFormMyntraPrice('');
    setFormMyntraUrl('');
    setFormKeywords('');
    setFormEvent('');
  };

  const openEdit = (it: AdminAffiliateProduct) => {
    const meesho = getExtraStore(it, 'meesho');
    const myntra = getExtraStore(it, 'myntra');
    setEditing(it);
    setModalMode('edit');
    setFormTitle(it.title || '');
    setFormBrand(it.brand || '');
    setFormCategory(it.category || 'Electronics & Audio');
    setFormSubCategory(it.subCategory || '');
    setFormImageUrl(it.imageUrl || '');
    setFormMrp(String(it.mrp || 0));
    setFormAmazonPrice(String(it.amazonPrice || 0));
    setFormAmazonUrl(it.amazonDirectUrl || '');
    setFormFlipkartPrice(String(it.flipkartPrice || 0));
    setFormFlipkartUrl(it.flipkartDirectUrl || '');
    setFormMeeshoPrice(meesho?.price ? String(meesho.price) : '');
    setFormMeeshoUrl(meesho?.url || '');
    setFormMyntraPrice(myntra?.price ? String(myntra.price) : '');
    setFormMyntraUrl(myntra?.url || '');
    setFormKeywords((it.matchKeywords || []).join(', '));
    setFormEvent('');
  };

  const closeModal = () => {
    setModalMode(null);
    setEditing(null);
  };

  const handleSaveModal = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalMode || busyId) return;
    if (!formTitle.trim()) {
      onNotify?.('Product title is required.');
      return;
    }

    const extraStores: AdminAffiliateExtraStore[] = [];
    // Preserve any other existing stores besides meesho/myntra
    for (const existing of editing?.extraStores || []) {
      const k = (existing.store || '').toLowerCase();
      if (k !== 'meesho' && k !== 'myntra') {
        extraStores.push(existing);
      }
    }
    if (Number(formMeeshoPrice) > 0 || formMeeshoUrl.trim()) {
      extraStores.push({
        store: 'meesho',
        label: 'Meesho',
        price: Number(formMeeshoPrice) > 0 ? Number(formMeeshoPrice) : 0,
        rating: 4.1,
        url: formMeeshoUrl.trim() || undefined,
      });
    }
    if (Number(formMyntraPrice) > 0 || formMyntraUrl.trim()) {
      extraStores.push({
        store: 'myntra',
        label: 'Myntra',
        price: Number(formMyntraPrice) > 0 ? Number(formMyntraPrice) : 0,
        rating: 4.2,
        url: formMyntraUrl.trim() || undefined,
      });
    }

    const payload = {
      title: formTitle.trim(),
      brand: formBrand.trim() || 'Partner Store',
      category: formCategory,
      subCategory: formSubCategory.trim(),
      imageUrl: formImageUrl.trim(),
      mrp: Number(formMrp) > 0 ? Number(formMrp) : undefined,
      amazonPrice: Number(formAmazonPrice) > 0 ? Number(formAmazonPrice) : undefined,
      amazonDirectUrl: formAmazonUrl.trim(),
      flipkartPrice: Number(formFlipkartPrice) > 0 ? Number(formFlipkartPrice) : undefined,
      flipkartDirectUrl: formFlipkartUrl.trim(),
      extraStores,
      matchKeywords: formKeywords.trim(),
      event: formEvent.trim() || undefined,
    };

    const actionId = editing ? editing.id : '__create__';
    setBusyId(actionId);
    try {
      if (modalMode === 'create') {
        await createAffiliateProductByAdmin(payload);
        onNotify?.(`Added affiliate product "${payload.title}" to catalog.`);
      } else if (editing) {
        await updateAffiliatePricesByAdmin(editing.id, payload);
        onNotify?.(`Updated links & prices for "${payload.title}".`);
      }
      closeModal();
      await loadItems(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to save affiliate product.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoSync = async () => {
    setSyncing(true);
    try {
      const res = await runAffiliateDiscoveryByAdmin();
      onNotify?.(
        `Auto-sync done (${res.batch || 'batch'}): +${res.added || 0} added, ${res.updated || 0} updated.`
      );
      await loadItems(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Auto-sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSoftDelete = async (it: AdminAffiliateProduct) => {
    setBusyId(it.id);
    try {
      await softDeleteAffiliateProductByAdmin(it.id);
      setConfirmDeleteId(null);
      onNotify?.(`"${it.title}" hidden from storefront and kept in DB as inactive.`);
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
      onNotify?.(`"${it.title}" reactivated and visible across search & Price Compare.`);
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
            Mixed right into main search &amp; catalog. Auto-discovery adds fresh deals every 15 min
            and on every boot. Edit any store link or add products manually below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Affiliate Product
          </button>
          <button
            type="button"
            onClick={() => void handleAutoSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className={`w-3.5 h-3.5 ${syncing ? 'animate-pulse' : ''}`} />
            {syncing ? 'Syncing...' : 'Auto-Sync Now'}
          </button>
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
                  <th className="py-2.5 px-4">Prices</th>
                  <th className="py-2.5 px-4">Store Links</th>
                  <th className="py-2.5 px-4">DB Status</th>
                  <th className="py-2.5 px-4 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {filtered.map((item) => {
                  const active = isItemActive(item);
                  const meesho = getExtraStore(item, 'meesho');
                  const myntra = getExtraStore(item, 'myntra');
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
                          <div className="min-w-0 max-w-[230px]">
                            <p className="font-medium text-[#171514] truncate">{item.title}</p>
                            <p className="text-[11px] text-[#6A625A] truncate">
                              {item.brand} · <span className="font-mono">{item.source}</span>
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
                      <td className="py-2.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {item.amazonDirectUrl && (
                            <button
                              type="button"
                              onClick={() => openPartnerStoreWindow(item.amazonDirectUrl!, 'Amazon')}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] text-[10px] font-semibold cursor-pointer"
                            >
                              Amz <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {item.flipkartDirectUrl && (
                            <button
                              type="button"
                              onClick={() => openPartnerStoreWindow(item.flipkartDirectUrl!, 'Flipkart')}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] text-[10px] font-semibold cursor-pointer"
                            >
                              Fkt <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {meesho?.url && (
                            <button
                              type="button"
                              onClick={() => openPartnerStoreWindow(meesho.url!, 'Meesho')}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#FDF2F8] border border-[#FBCFE8] text-[#9F2089] text-[10px] font-semibold cursor-pointer"
                            >
                              Meesho <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {myntra?.url && (
                            <button
                              type="button"
                              onClick={() => openPartnerStoreWindow(myntra.url!, 'Myntra')}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-[10px] font-semibold cursor-pointer"
                            >
                              Myntra <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {!item.amazonDirectUrl &&
                            !item.flipkartDirectUrl &&
                            !meesho?.url &&
                            !myntra?.url && (
                              <span className="text-[10.5px] text-[#8A8178] inline-flex items-center gap-1">
                                <Link2 className="w-3 h-3" /> Search link
                              </span>
                            )}
                        </div>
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
                            <span>Edit Link</span>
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

      {/* Add / Edit Affiliate Product & Links Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#171514]/55 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-[#DCD5CA] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#171514] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-[#E8D5B0]">
                  {modalMode === 'create'
                    ? 'ADD AFFILIATE PRODUCT MANUALLY'
                    : `EDIT AFFILIATE LINKS & PRICES · ${editing?.id}`}
                </p>
                <h3 className="text-base font-semibold truncate">
                  {modalMode === 'create' ? 'New Partner Store Product' : editing?.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close editor"
                className="p-1.5 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => void handleSaveModal(e)}
              className="p-5 space-y-3 text-xs overflow-y-auto flex-1"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#4A453F] mb-1">Product Title *</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g., Sony WH-1000XM5 Wireless Headphones"
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Brand</label>
                  <input
                    type="text"
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value)}
                    placeholder="e.g., Sony"
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514] bg-white"
                  >
                    {AFFILIATE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Image URL</label>
                  <input
                    type="url"
                    value={formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formMrp}
                    onChange={(e) => setFormMrp(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
              </div>

              <div className="border-t border-[#EFECE6] pt-3 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
                  Partner Prices &amp; Editable Affiliate Links (Direct or Shortened https://)
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={formAmazonPrice}
                    onChange={(e) => setFormAmazonPrice(e.target.value)}
                    placeholder="Amazon ₹"
                    className="min-h-[38px] px-3 border border-[#FCD34D] bg-[#FFFBEB]/50 font-mono text-[#171514]"
                  />
                  <input
                    type="url"
                    value={formAmazonUrl}
                    onChange={(e) => setFormAmazonUrl(e.target.value)}
                    placeholder="https://amazon.in/dp/... or amzn.to/..."
                    className="sm:col-span-2 min-h-[38px] px-3 border border-[#FCD34D] bg-[#FFFBEB]/50 text-[#171514]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={formFlipkartPrice}
                    onChange={(e) => setFormFlipkartPrice(e.target.value)}
                    placeholder="Flipkart ₹"
                    className="min-h-[38px] px-3 border border-[#BFDBFE] bg-[#EFF6FF]/50 font-mono text-[#171514]"
                  />
                  <input
                    type="url"
                    value={formFlipkartUrl}
                    onChange={(e) => setFormFlipkartUrl(e.target.value)}
                    placeholder="https://flipkart.com/... or fkrt.it/..."
                    className="sm:col-span-2 min-h-[38px] px-3 border border-[#BFDBFE] bg-[#EFF6FF]/50 text-[#171514]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={formMeeshoPrice}
                    onChange={(e) => setFormMeeshoPrice(e.target.value)}
                    placeholder="Meesho ₹"
                    className="min-h-[38px] px-3 border border-[#FBCFE8] bg-[#FDF2F8]/50 font-mono text-[#171514]"
                  />
                  <input
                    type="url"
                    value={formMeeshoUrl}
                    onChange={(e) => setFormMeeshoUrl(e.target.value)}
                    placeholder="https://meesho.com/.../p/..."
                    className="sm:col-span-2 min-h-[38px] px-3 border border-[#FBCFE8] bg-[#FDF2F8]/50 text-[#171514]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={formMyntraPrice}
                    onChange={(e) => setFormMyntraPrice(e.target.value)}
                    placeholder="Myntra ₹"
                    className="min-h-[38px] px-3 border border-[#FECDD3] bg-[#FFF1F2]/40 font-mono text-[#171514]"
                  />
                  <input
                    type="url"
                    value={formMyntraUrl}
                    onChange={(e) => setFormMyntraUrl(e.target.value)}
                    placeholder="https://myntra.com/..."
                    className="sm:col-span-2 min-h-[38px] px-3 border border-[#FECDD3] bg-[#FFF1F2]/40 text-[#171514]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">
                    Search Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={formKeywords}
                    onChange={(e) => setFormKeywords(e.target.value)}
                    placeholder="e.g., sony headphones, anc, xm5"
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Event / Note</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={formEvent}
                    onChange={(e) => setFormEvent(e.target.value)}
                    placeholder="e.g., Manual link update"
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFECE6]">
                <button
                  type="button"
                  onClick={closeModal}
                  className="min-h-[38px] px-4 border border-[#DCD5CA] text-[#4A453F] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyId)}
                  className="min-h-[38px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {busyId
                      ? 'Saving...'
                      : modalMode === 'create'
                        ? 'Add Product'
                        : 'Save Links & Prices'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
