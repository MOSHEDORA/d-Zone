import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  Search,
  Store,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatINR } from '../lib/format';
import type { Order, Product, SellerStore, UserProfile } from '../types';
import { SmartImage } from './SmartImage';

interface AdminSellerInventoryPanelProps {
  sellers: SellerStore[];
  products: Product[];
  orders?: Order[];
  usersById: Record<string, UserProfile>;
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

type StockFilter = 'all' | 'in_stock' | 'out_of_stock' | 'alert_30d';

export function AdminSellerInventoryPanel({
  sellers,
  products,
  orders = [],
  usersById,
}: AdminSellerInventoryPanelProps) {
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [selectedSellerId, setSelectedSellerId] = useState<string>('all');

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

  const stats = useMemo(() => {
    let oosCount = 0;
    let over30Count = 0;
    const activeSellerIds = new Set<string>();
    for (const p of products) {
      activeSellerIds.add(p.sellerId);
      if (p.stock <= 0) {
        oosCount += 1;
        if (isProductOverOneMonthOos(p)) {
          over30Count += 1;
        }
      }
    }
    return {
      totalSellers: Math.max(sellers.length, activeSellerIds.size),
      totalProducts: products.length,
      oosCount,
      over30Count,
    };
  }, [sellers.length, products]);

  const sellerGroups = useMemo(() => {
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

    for (const p of products) {
      if (!bySellerId[p.sellerId]) {
        const owner = usersById[p.sellerId];
        bySellerId[p.sellerId] = {
          sellerId: p.sellerId,
          storeName: p.storeName || owner?.displayName || 'Marketplace Seller',
          city: owner?.city || '',
          ownerEmail: owner?.email || '',
          kycStatus: 'verified',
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
          if (stockFilter === 'in_stock' && product.stock <= 0) return false;
          if (stockFilter === 'out_of_stock' && product.stock > 0) return false;
          if (stockFilter === 'alert_30d' && !isAlert30d) return false;
          if (!q) return true;
          const hay =
            `${g.storeName} ${g.ownerEmail} ${g.city} ${product.title} ${product.brand} ${product.category} ${product.subCategory} ${product.verticalCode || ''}`.toLowerCase();
          return hay.includes(q);
        });
        const totalOos = g.items.filter((i) => i.product.stock <= 0).length;
        const alert30Count = g.items.filter((i) => i.isAlert30d).length;
        return { ...g, visibleItems, totalOos, alert30Count };
      })
      .filter((g) => {
        if (stockFilter !== 'all' || q) {
          return g.visibleItems.length > 0;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.alert30Count !== b.alert30Count) return b.alert30Count - a.alert30Count;
        if (a.totalOos !== b.totalOos) return b.totalOos - a.totalOos;
        return b.items.length - a.items.length;
      });
  }, [sellers, products, usersById, search, stockFilter, selectedSellerId]);

  return (
    <div className="space-y-5">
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
                label: `In Stock (${stats.totalProducts - stats.oosCount})`,
              },
              { id: 'out_of_stock', label: `Out of Stock (${stats.oosCount})` },
              { id: 'alert_30d', label: `> 30 Days OOS Alert (${stats.over30Count})` },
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
                        <th className="py-2.5 px-4">Out-of-Stock Duration &amp; Alert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6]">
                      {group.visibleItems.map(({ product, oosDays, isAlert30d }) => {
                        const isOos = product.stock <= 0;
                        return (
                          <tr
                            key={product.productId}
                            className={isAlert30d ? 'bg-[#FFF1F2]/50' : 'hover:bg-[#FAF9F7]'}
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
                              {!isOos ? (
                                <span className="text-[11px] text-[#6A625A]">Active Stock</span>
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
    </div>
  );
}
