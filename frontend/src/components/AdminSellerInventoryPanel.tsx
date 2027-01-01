import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  Package,
  RotateCcw,
  Save,
  Search,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { formatINR } from '../lib/format';
import { softDeleteProductByAdmin, updateProductByAdmin } from '../lib/storeService';
import {
  VALID_CATEGORIES,
  type Order,
  type Product,
  type ProductCategory,
  type SellerStore,
  type UserProfile,
} from '../types';
import { SmartImage } from './SmartImage';

interface AdminSellerInventoryPanelProps {
  sellers: SellerStore[];
  products: Product[];
  orders?: Order[];
  usersById: Record<string, UserProfile>;
  onNotify?: (msg: string) => void;
  pageTitle?: string;
  pageSubtitle?: string;
  pageBadge?: string;
  accentColor?: string;
  allowedCategories?: readonly string[];
  showSubCategoryChips?: boolean;
}

export function resolveOutOfStockDays(product: Product): number {
  if (product.stock > 0) return 0;
  if (typeof product.outOfStockDays === 'number' && Number.isFinite(product.outOfStockDays)) {
    return Math.max(0, Math.floor(product.outOfStockDays));
  }
  const rawSince = product.outOfStockSince ?? product.updatedAt ?? product.createdAt;
  const ms =
    typeof rawSince === 'string'
      ? Date.parse(rawSince)
      : rawSince && typeof rawSince === 'object' && 'toMillis' in rawSince
        ? Number((rawSince as { toMillis: () => number }).toMillis())
        : 0;
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
}

export function isProductOverOneMonthOos(product: Product): boolean {
  if (product.stock > 0) return false;
  if (product.outOfStockAlertOver30Days) return true;
  return resolveOutOfStockDays(product) >= 30;
}

type StockFilter = 'all' | 'in_stock' | 'out_of_stock' | 'alert_30d' | 'inactive';

export function AdminSellerInventoryPanel({
  sellers,
  products,
  orders = [],
  usersById,
  onNotify,
  pageTitle,
  pageSubtitle,
  pageBadge,
  accentColor = '#9E1B32',
  allowedCategories,
  showSubCategoryChips = false,
}: AdminSellerInventoryPanelProps) {
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [selectedSellerId, setSelectedSellerId] = useState<string>('all');
  const [categoryChip, setCategoryChip] = useState<string>('all');
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('Apparel & Fashion');
  const [editSubCategory, setEditSubCategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editMrp, setEditMrp] = useState('');
  const [editStock, setEditStock] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'paused' | 'inactive'>('active');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setEditTitle(p.title);
    setEditBrand(p.brand);
    const cat = (VALID_CATEGORIES as readonly string[]).includes(p.category)
      ? (p.category as ProductCategory)
      : 'Apparel & Fashion';
    setEditCategory(cat);
    setEditSubCategory(p.subCategory || '');
    setEditPrice(String(p.price));
    setEditMrp(String(p.mrp));
    setEditStock(String(p.stock));
    setEditStatus(p.status);
    setEditImageUrl(p.imageUrl || '');
    setEditDescription(p.description || '');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct || busyProductId) return;
    setBusyProductId(editingProduct.productId);
    try {
      const nextStock = Math.max(0, Math.round(Number(editStock) || 0));
      const nextPrice = Math.max(1, Number(editPrice) || editingProduct.price);
      const nextMrp = Math.max(nextPrice, Number(editMrp) || nextPrice);
      const firstSz = editingProduct.sizes?.[0] || 'Standard';
      await updateProductByAdmin(editingProduct.productId, {
        title: editTitle.trim() || editingProduct.title,
        brand: editBrand.trim() || editingProduct.brand,
        category: editCategory,
        subCategory: editSubCategory.trim() || 'General',
        description: editDescription.trim(),
        price: nextPrice,
        mrp: nextMrp,
        stock: nextStock,
        sizeStock: { [firstSz]: nextStock },
        status: editStatus,
        imageUrl: editImageUrl.trim() || editingProduct.imageUrl,
        imageUrls: editImageUrl.trim() ? [editImageUrl.trim()] : editingProduct.imageUrls,
      });
      onNotify?.(
        `Updated "${editTitle.trim() || editingProduct.title}" (status: ${editStatus}). Changes synced to DB.`
      );
      setEditingProduct(null);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to update product.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleSoftDelete = async (p: Product) => {
    setBusyProductId(p.productId);
    try {
      await softDeleteProductByAdmin(p.productId);
      setConfirmDeleteId(null);
      onNotify?.(
        `"${p.title}" removed from buyer storefronts and kept in the database as inactive.`
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to deactivate product.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleReactivate = async (p: Product) => {
    setBusyProductId(p.productId);
    try {
      await updateProductByAdmin(p.productId, { status: 'active' });
      onNotify?.(`"${p.title}" reactivated and visible on buyer storefronts again.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to reactivate product.');
    } finally {
      setBusyProductId(null);
    }
  };

  const buyersByProductId = useMemo(() => {
    const map: Record<string, Array<{ buyerName: string; qty: number; orderNumber: string; status: string }>> = {};
    for (const o of orders) {
      if (!o.productId) continue;
      if (!map[o.productId]) map[o.productId] = [];
      map[o.productId].push({
        buyerName: o.buyerName || usersById[o.buyerId]?.displayName || 'Buyer',
        qty: o.quantity,
        orderNumber: o.orderNumber,
        status: o.status,
      });
    }
    return map;
  }, [orders, usersById]);

  const categoryPoolProducts = useMemo(() => {
    if (!allowedCategories || allowedCategories.length === 0) return products;
    const allowedSet = new Set(allowedCategories.map((c) => c.toLowerCase()));
    return products.filter((p) => allowedSet.has((p.category || '').toLowerCase()));
  }, [products, allowedCategories]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of categoryPoolProducts) {
      map[p.category] = (map[p.category] || 0) + 1;
    }
    return map;
  }, [categoryPoolProducts]);

  const scopedProducts = useMemo(() => {
    if (!showSubCategoryChips || categoryChip === 'all') return categoryPoolProducts;
    return categoryPoolProducts.filter((p) => p.category === categoryChip);
  }, [categoryPoolProducts, showSubCategoryChips, categoryChip]);

  const stats = useMemo(() => {
    let oosCount = 0;
    let over30Count = 0;
    let inactiveCount = 0;
    const activeSellerIds = new Set<string>();
    for (const p of scopedProducts) {
      activeSellerIds.add(p.sellerId);
      if (p.status === 'inactive') {
        inactiveCount += 1;
        continue;
      }
      if (p.stock <= 0) {
        oosCount += 1;
        if (isProductOverOneMonthOos(p)) {
          over30Count += 1;
        }
      }
    }
    return {
      totalSellers:
        allowedCategories && allowedCategories.length > 0
          ? activeSellerIds.size
          : Math.max(sellers.length, activeSellerIds.size),
      totalProducts: scopedProducts.length,
      oosCount,
      over30Count,
      inactiveCount,
    };
  }, [sellers.length, scopedProducts, allowedCategories]);

  const sellerGroups = useMemo(() => {
    const isScoped = Boolean(allowedCategories && allowedCategories.length > 0);
    const bySellerId: Record<
      string,
      {
        sellerId: string;
        storeName: string;
        city: string;
        ownerEmail: string;
        kycStatus: string;
        items: Array<{ product: Product; oosDays: number; isAlert30d: boolean }>;
      }
    > = {};

    if (!isScoped) {
      for (const s of sellers) {
        const owner = usersById[s.sellerId];
        bySellerId[s.sellerId] = {
          sellerId: s.sellerId,
          storeName: s.storeName || owner?.displayName || 'Registered Seller',
          city: s.city || owner?.city || '',
          ownerEmail: owner?.email || '',
          kycStatus: s.categoryFocus || 'Active Store',
          items: [],
        };
      }
    }

    for (const p of scopedProducts) {
      if (!bySellerId[p.sellerId]) {
        const owner = usersById[p.sellerId];
        const store = sellers.find((s) => s.sellerId === p.sellerId);
        bySellerId[p.sellerId] = {
          sellerId: p.sellerId,
          storeName: store?.storeName || p.storeName || owner?.displayName || 'Marketplace Seller',
          city: store?.city || owner?.city || '',
          ownerEmail: owner?.email || '',
          kycStatus: store?.categoryFocus || 'verified',
          items: [],
        };
      }
      const oosDays = resolveOutOfStockDays(p);
      const isAlert30d = isProductOverOneMonthOos(p);
      bySellerId[p.sellerId].items.push({ product: p, oosDays, isAlert30d });
    }

    const q = search.trim().toLowerCase();
    return Object.values(bySellerId)
      .filter((g) => selectedSellerId === 'all' || g.sellerId === selectedSellerId)
      .map((g) => {
        const visibleItems = g.items.filter(({ product, isAlert30d }) => {
          if (stockFilter === 'inactive' && product.status !== 'inactive') return false;
          if (stockFilter === 'in_stock' && (product.stock <= 0 || product.status === 'inactive'))
            return false;
          if (stockFilter === 'out_of_stock' && (product.stock > 0 || product.status === 'inactive'))
            return false;
          if (stockFilter === 'alert_30d' && (!isAlert30d || product.status === 'inactive'))
            return false;
          if (!q) return true;
          const hay =
            `${g.storeName} ${g.ownerEmail} ${g.city} ${product.title} ${product.brand} ${product.category} ${product.subCategory} ${product.status} ${product.verticalCode || ''}`.toLowerCase();
          return hay.includes(q);
        });
        const totalOos = g.items.filter((i) => i.product.stock <= 0).length;
        const alert30Count = g.items.filter((i) => i.isAlert30d).length;
        return { ...g, visibleItems, totalOos, alert30Count };
      })
      .filter((g) => {
        if (isScoped || stockFilter !== 'all' || q || (showSubCategoryChips && categoryChip !== 'all')) {
          return g.visibleItems.length > 0;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.alert30Count !== b.alert30Count) return b.alert30Count - a.alert30Count;
        if (a.totalOos !== b.totalOos) return b.totalOos - a.totalOos;
        return b.items.length - a.items.length;
      });
  }, [sellers, scopedProducts, allowedCategories, usersById, search, stockFilter, selectedSellerId, showSubCategoryChips, categoryChip]);

  return (
    <div className="space-y-5">
      {/* Optional Category Page Header */}
      {pageTitle && (
        <div className="bg-white border border-[#E7E3DC] p-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            {pageBadge && (
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.14em] mb-1"
                style={{ color: accentColor }}
              >
                {pageBadge}
              </p>
            )}
            <h2 className="text-xl sm:text-2xl font-semibold text-[#171514] flex items-center gap-2">
              <Package className="w-5 h-5" style={{ color: accentColor }} />
              {pageTitle}
            </h2>
            {pageSubtitle && (
              <p className="text-xs sm:text-sm text-[#6A625A] mt-1">{pageSubtitle}</p>
            )}
          </div>
          <div className="text-right font-mono text-xs text-[#57524C]">
            <p className="font-semibold text-[#171514]">{stats.totalProducts} listings</p>
            <p className="text-[#9E1B32]">{stats.inactiveCount} inactive in DB</p>
          </div>
        </div>
      )}

      {/* Optional Sub-Category Filter Chips */}
      {showSubCategoryChips && allowedCategories && allowedCategories.length > 1 && (
        <div className="bg-white border border-[#E7E3DC] p-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryChip('all')}
            className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              categoryChip === 'all'
                ? 'bg-[#171514] border-[#171514] text-white'
                : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
            }`}
          >
            All Categories ({categoryPoolProducts.length})
          </button>
          {allowedCategories.map((cat) => {
            const active = categoryChip === cat;
            const count = categoryCounts[cat] || 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryChip(cat)}
                className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'text-white border-transparent'
                    : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                }`}
                style={active ? { backgroundColor: accentColor } : undefined}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Critical > 30 Days Out-of-Stock Alert Banner */}
      {stats.over30Count > 0 && (
        <div className="bg-[#FFF1F2] border-2 border-[#E11D48] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-[#E11D48] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#9E1B32]">
                Urgent Inventory Alert · Over 1 Month Out of Stock
              </p>
              <h3 className="text-base font-semibold text-[#171514] mt-0.5">
                {stats.over30Count}{' '}
                {stats.over30Count === 1 ? 'product has' : 'products have'} been out of stock
                for more than 30 days
              </h3>
              <p className="text-xs text-[#57524C] mt-0.5">
                Contact the affected sellers to restock or pause stale catalog listings across
                Kirana, Food, Medicines, and Marketplace.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setStockFilter((prev) => (prev === 'alert_30d' ? 'all' : 'alert_30d'))
            }
            className="min-h-[40px] px-4 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
          >
            {stockFilter === 'alert_30d'
              ? 'Show All Products'
              : `View ${stats.over30Count} Alert${stats.over30Count === 1 ? '' : 's'} (>30d OOS)`}
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Registered Sellers</p>
          <p className="text-2xl font-semibold font-mono text-[#171514] mt-1">
            {stats.totalSellers}
          </p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Total Seller Products</p>
          <p className="text-2xl font-semibold font-mono text-[#171514] mt-1">
            {stats.totalProducts}
          </p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Currently Out of Stock</p>
          <p className="text-2xl font-semibold font-mono text-[#D97706] mt-1">
            {stats.oosCount}
          </p>
        </div>
        <div className="bg-white border border-[#E7E3DC] p-4">
          <p className="text-xs text-[#6A625A]">Out of Stock &gt; 1 Month (30d+)</p>
          <p
            className={`text-2xl font-semibold font-mono mt-1 ${
              stats.over30Count > 0 ? 'text-[#E11D48]' : 'text-[#16A34A]'
            }`}
          >
            {stats.over30Count}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#E7E3DC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All Products (${stats.totalProducts})` },
              {
                id: 'in_stock',
                label: `In Stock (${Math.max(0, stats.totalProducts - stats.oosCount - stats.inactiveCount)})`,
              },
              { id: 'out_of_stock', label: `Out of Stock (${stats.oosCount})` },
              { id: 'alert_30d', label: `> 30 Days OOS Alert (${stats.over30Count})` },
              { id: 'inactive', label: `Inactive in DB (${stats.inactiveCount})` },
            ] as const
          ).map((chip) => {
            const active = stockFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStockFilter(chip.id)}
                className={`px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? chip.id === 'alert_30d'
                      ? 'bg-[#E11D48] border-[#E11D48] text-white'
                      : 'bg-[#171514] border-[#171514] text-white'
                    : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <select
            aria-label="Filter by seller"
            value={selectedSellerId}
            onChange={(e) => setSelectedSellerId(e.target.value)}
            className="min-h-[38px] px-3 text-xs bg-[#FAF9F7] border border-[#DCD5CA] text-[#171514] focus:border-[#171514] focus:outline-none"
          >
            <option value="all">All Sellers ({sellers.length})</option>
            {sellers.map((s) => (
              <option key={s.sellerId} value={s.sellerId}>
                {s.storeName} ({s.city})
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-[#8A8178] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search seller, product, code..."
              className="w-full sm:w-60 min-h-[38px] pl-9 pr-3 text-xs bg-[#FAF9F7] border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Seller-by-Seller Products Table */}
      {sellerGroups.length === 0 ? (
        <div className="bg-white border border-[#E7E3DC] p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-[#C5BCB0] mx-auto" />
          <p className="text-sm font-semibold text-[#171514]">
            No seller products match this filter
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sellerGroups.map((group) => (
            <div key={group.sellerId} className="bg-white border border-[#E7E3DC] overflow-hidden">
              <div
                className={`px-4 sm:px-5 py-3.5 border-b border-[#E7E3DC] flex flex-wrap items-center justify-between gap-3 ${
                  group.alert30Count > 0 ? 'bg-[#FFF1F2]/70' : 'bg-[#FAF9F7]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 bg-white border border-[#E7E3DC] flex items-center justify-center text-[#171514] shrink-0">
                    <Store className="w-4 h-4 text-[#9E1B32]" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-semibold text-[#171514]">
                        {group.storeName}
                      </h3>
                      <span className="px-2 py-0.5 text-[10px] font-semibold uppercase bg-white border border-[#E7E3DC] text-[#57524C]">
                        {group.kycStatus}
                      </span>
                      {group.alert30Count > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#E11D48] text-white inline-flex items-center gap-1 animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          {group.alert30Count} Out of Stock &gt; 30 Days
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6A625A] mt-0.5">
                      {[group.ownerEmail, group.city].filter(Boolean).join(' · ') || group.sellerId}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                  <span className="text-[#171514] font-semibold">
                    {group.visibleItems.length} / {group.items.length} products
                  </span>
                  {group.totalOos > 0 && (
                    <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] font-semibold">
                      {group.totalOos} OOS
                    </span>
                  )}
                </div>
              </div>

              {group.visibleItems.length === 0 ? (
                <div className="px-5 py-4 text-xs text-[#6A625A]">
                  Seller store approved/registered, no products added yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E7E3DC] bg-[#FCFAF7] text-[11px] uppercase tracking-wider text-[#6A625A]">
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4">Code &amp; Category</th>
                        <th className="py-2.5 px-4">Price / Sold</th>
                        <th className="py-2.5 px-4">Stock Level</th>
                        <th className="py-2.5 px-4">Status / OOS Duration</th>
                        <th className="py-2.5 px-4 text-right">Admin Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6]">
                      {group.visibleItems.map(({ product, oosDays, isAlert30d }) => {
                        const isOos = product.stock <= 0;
                        const isInactive = product.status === 'inactive';
                        return (
                          <tr
                            key={product.productId}
                            className={
                              isInactive
                                ? 'bg-[#F5F2EC]/70 opacity-85'
                                : isAlert30d
                                  ? 'bg-[#FFF1F2]/50'
                                  : 'hover:bg-[#FAF9F7]'
                            }
                          >
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-9 h-10 bg-[#F4F0EA] shrink-0 overflow-hidden">
                                  <SmartImage
                                    src={product.imageUrl}
                                    alt={product.title}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0 max-w-[240px]">
                                  <p className="font-medium text-[#171514] truncate">
                                    {product.title}
                                  </p>
                                  <p className="text-[11px] text-[#6A625A] truncate">
                                    {product.brand} · {product.status}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-4">
                              {product.verticalCode && (
                                <span className="inline-block px-1.5 py-0.5 font-mono font-bold text-[10px] bg-[#FAF9F7] border border-[#E7E3DC] text-[#171514] mb-0.5">
                                  {product.verticalCode}
                                </span>
                              )}
                              <p className="text-[#4A453F]">{product.category}</p>
                            </td>
                            <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                              <span className="font-semibold text-[#171514]">
                                {formatINR(product.price)}
                              </span>
                              <p className="text-[11px] text-[#6A625A]">
                                {product.soldCount} sold
                              </p>
                              {(buyersByProductId[product.productId]?.length ?? 0) > 0 && (
                                <p className="text-[10px] font-sans text-[#4A453F] mt-0.5 max-w-[180px] truncate">
                                  Bought by:{' '}
                                  {buyersByProductId[product.productId]
                                    .slice(0, 2)
                                    .map((b) => `${b.buyerName} (×${b.qty})`)
                                    .join(', ')}
                                  {buyersByProductId[product.productId].length > 2
                                    ? ` +${buyersByProductId[product.productId].length - 2}`
                                    : ''}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                              {isOos ? (
                                <span className="px-2 py-0.5 text-[11px] font-bold bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]">
                                  0 in stock
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {product.stock} units
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              {isInactive ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#171514]/10 text-[#4A453F] border border-[#DCD5CA] text-[11px] font-semibold">
                                  INACTIVE · Kept in DB
                                </span>
                              ) : !isOos ? (
                                <span className="text-[11px] text-[#6A625A]">
                                  {product.status === 'paused' ? 'Paused Listing' : 'Active Stock'}
                                </span>
                              ) : isAlert30d ? (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#E11D48] text-white text-[11px] font-bold">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    ALERT: Out of stock {oosDays} days (&gt; 1 month)
                                  </span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-semibold">
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    Out of stock {oosDays === 0 ? 'today (0 days)' : `${oosDays} day${oosDays === 1 ? '' : 's'}`}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyProductId === product.productId}
                                  onClick={() => openEditModal(product)}
                                  className="px-2.5 py-1.5 border border-[#DCD5CA] hover:border-[#171514] bg-white text-[#171514] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>

                                {isInactive ? (
                                  <button
                                    type="button"
                                    disabled={busyProductId === product.productId}
                                    onClick={() => void handleReactivate(product)}
                                    className="px-2.5 py-1.5 border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reactivate</span>
                                  </button>
                                ) : confirmDeleteId === product.productId ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyProductId === product.productId}
                                      onClick={() => void handleSoftDelete(product)}
                                      className="px-2.5 py-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                      {busyProductId === product.productId ? 'Saving...' : 'Confirm Inactive'}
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
                                    disabled={busyProductId === product.productId}
                                    onClick={() => setConfirmDeleteId(product.productId)}
                                    title="Soft-delete product (keeps row in DB marked inactive)"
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
          ))}
        </div>
      )}

      {/* Admin Product Edit Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#171514]/55 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white border border-[#DCD5CA] shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="px-5 py-4 bg-[#171514] text-white flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono text-[#E8D5B0]">
                  ADMIN PRODUCT EDITOR · {editingProduct.verticalCode || editingProduct.productId}
                </p>
                <h3 className="text-base font-semibold truncate">{editingProduct.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                aria-label="Close admin product editor"
                className="p-1.5 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Title</label>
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
                  <label className="block font-medium text-[#4A453F] mb-1">Brand</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ProductCategory)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] bg-white text-[#171514]"
                  >
                    {VALID_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Sub-Category</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={editSubCategory}
                    onChange={(e) => setEditSubCategory(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    min={1}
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
                    min={1}
                    required
                    value={editMrp}
                    onChange={(e) => setEditMrp(e.target.value)}
                    className="w-full min-h-[38px] px-3 border border-[#DCD5CA] font-mono text-[#171514]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4A453F] mb-1">Stock Units</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editStock}
                    onChange={(e) => setEditStock(e.target.value)}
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
                    <option value="active">Active (Visible to Buyers)</option>
                    <option value="paused">Paused (Hidden from Buyers)</option>
                    <option value="inactive">Inactive (Soft-Deleted in DB)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#4A453F] mb-1">Image URL</label>
                <input
                  type="url"
                  maxLength={500}
                  value={editImageUrl}
                  onChange={(e) => setEditImageUrl(e.target.value)}
                  className="w-full min-h-[38px] px-3 border border-[#DCD5CA] text-[#171514]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#4A453F] mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-3 border border-[#DCD5CA] text-[#171514]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFECE6]">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="min-h-[38px] px-4 border border-[#DCD5CA] text-[#4A453F] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyProductId === editingProduct.productId}
                  className="min-h-[38px] px-4 bg-[#171514] hover:bg-[#9E1B32] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {busyProductId === editingProduct.productId ? 'Saving...' : 'Save Changes'}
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
