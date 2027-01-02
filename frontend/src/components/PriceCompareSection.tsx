import {
  ArrowDownRight,
  BellRing,
  Calculator,
  Check,
  Copy,
  ExternalLink,
  Gauge,
  Link2,
  LineChart,
  Search,
  Sparkles,
  Tag,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  affiliateProductToProduct,
  buildPartnerSearchUrl,
  compareAffiliatePrices,
  compareInternalProductWithPartners,
  findMatchingInternalProduct,
  generatePriceHistory,
  getAvailableCouponsForPrice,
  parseQueryFromPastedUrl,
  readPriceAlerts,
  removePriceAlert,
  type AffiliateProduct,
  type PriceDropAlert,
} from '../lib/affiliateClient';
import { formatINR, getDiscountPercent } from '../lib/format';
import { isApparelProduct } from '../lib/outfitAdvisor';
import { normalizeCategory, type Product, type ProductCategory, type StorefrontSection } from '../types';
import { BuyhatkeIntelligenceModal } from './BuyhatkeIntelligenceModal';
import { SmartImage } from './SmartImage';

interface PriceCompareSectionProps {
  affiliateCatalog: AffiliateProduct[];
  internalProducts: Product[];
  storefrontSection: StorefrontSection;
  activeCategory: 'All' | ProductCategory;
  searchQuery?: string;
  onSelectInternalProduct?: (product: Product) => void;
  onTryOnProduct?: (product: Product) => void;
}

type HubView = 'deals' | 'alerts' | 'spend_lens' | 'coupons';
type WinnerFilter = 'all' | 'amazon' | 'flipkart' | 'other' | 'internal';

export function PriceCompareSection({
  affiliateCatalog,
  internalProducts,
  storefrontSection,
  activeCategory,
  searchQuery = '',
  onSelectInternalProduct,
  onTryOnProduct,
}: PriceCompareSectionProps) {
  const [hubView, setHubView] = useState<HubView>('deals');
  const [winnerFilter, setWinnerFilter] = useState<WinnerFilter>('all');
  const [localQuery, setLocalQuery] = useState('');
  const [showAllCats, setShowAllCats] = useState(true);

  const [pasteInput, setPasteInput] = useState('');
  const [quickCompareQuery, setQuickCompareQuery] = useState<string | null>(null);
  const [detectedSource, setDetectedSource] = useState<string | undefined>(undefined);

  const [alerts, setAlerts] = useState<PriceDropAlert[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [activeHistoryItem, setActiveHistoryItem] = useState<{
    aff: AffiliateProduct;
    internalMatch: Product | null;
  } | null>(null);

  // Spend Lens monthly budget sliders
  const [spendFashion, setSpendFashion] = useState(3500);
  const [spendGroceries, setSpendGroceries] = useState(8000);
  const [spendTech, setSpendTech] = useState(4000);
  const [spendHome, setSpendHome] = useState(2500);

  useEffect(() => {
    setAlerts(readPriceAlerts());
  }, []);

  const enrichedItems = useMemo(() => {
    return affiliateCatalog.map((aff) => {
      const internalMatch = findMatchingInternalProduct(aff, internalProducts);
      const comparison = compareAffiliatePrices(aff, internalMatch);
      const history = generatePriceHistory(
        aff.id,
        aff.mrp,
        aff.amazonPrice,
        aff.flipkartPrice,
        90
      );
      return { aff, internalMatch, comparison, deal: history.analysis };
    });
  }, [affiliateCatalog, internalProducts]);

  const effectiveQuery = (localQuery.trim() || searchQuery.trim()).toLowerCase();

  const filteredItems = useMemo(() => {
    return enrichedItems.filter(({ aff, internalMatch, comparison }) => {
      if (!showAllCats && !effectiveQuery) {
        const cat = normalizeCategory(aff.category);
        if (storefrontSection === 'groceries' && cat !== 'Groceries & Essentials') return false;
        if (storefrontSection === 'pharmacy' && cat !== 'Health & Wellness') return false;
        if (storefrontSection === 'food' && cat !== 'Food & Restaurants') return false;
        if (storefrontSection === 'marketplace') {
          if (activeCategory !== 'All' && cat !== activeCategory) return false;
          if (cat === 'Groceries & Essentials' || cat === 'Health & Wellness' || cat === 'Food & Restaurants') {
            return false;
          }
        }
      }
      if (winnerFilter === 'amazon' && comparison.lowestStore !== 'amazon') return false;
      if (winnerFilter === 'flipkart' && comparison.lowestStore !== 'flipkart') return false;
      if (
        winnerFilter === 'other' &&
        !['myntra', 'croma', 'ajio', 'bigbasket'].includes(comparison.lowestStore)
      ) {
        return false;
      }
      if (winnerFilter === 'internal' && !internalMatch) return false;

      if (effectiveQuery) {
        const hay = `${aff.title} ${aff.brand} ${aff.category} ${aff.subCategory} ${aff.description} ${aff.highlights.join(' ')}`.toLowerCase();
        return hay.includes(effectiveQuery);
      }
      return true;
    }).sort((a, b) => (a.internalMatch ? 0 : 1) - (b.internalMatch ? 0 : 1));
  }, [enrichedItems, showAllCats, effectiveQuery, storefrontSection, activeCategory, winnerFilter]);

  const fallbackAllWhenEmpty =
    filteredItems.length === 0 && !effectiveQuery && winnerFilter === 'all' && !showAllCats;
  const displayedItems = fallbackAllWhenEmpty
    ? [...enrichedItems]
        .sort((a, b) => (a.internalMatch ? 0 : 1) - (b.internalMatch ? 0 : 1))
        .slice(0, 8)
    : filteredItems;
  const internalDisplayedItems = displayedItems.filter((x) => Boolean(x.internalMatch));
  const affiliateOnlyDisplayedItems = displayedItems.filter((x) => !x.internalMatch);

  const amazonBestCount = enrichedItems.filter((x) => x.comparison.lowestStore === 'amazon').length;
  const flipkartBestCount = enrichedItems.filter((x) => x.comparison.lowestStore === 'flipkart').length;
  const otherBestCount = enrichedItems.filter((x) =>
    ['myntra', 'croma', 'ajio', 'bigbasket'].includes(x.comparison.lowestStore)
  ).length;
  const internalMatchCount = enrichedItems.filter((x) => Boolean(x.internalMatch)).length;

  const handlePasteCompare = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseQueryFromPastedUrl(pasteInput);
    if (!parsed.query) return;
    setQuickCompareQuery(parsed.query);
    setDetectedSource(parsed.detectedStore);
    setLocalQuery(parsed.query);
    setShowAllCats(true);
    setHubView('deals');
  };

  const handleCopyCoupon = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // Optional
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  const monthlyTotalSpend = spendFashion + spendGroceries + spendTech + spendHome;
  const estSwitchingSavings = Math.round(monthlyTotalSpend * 0.085);
  const estCouponSavings = Math.round(spendFashion * 0.08 + spendTech * 0.05 + spendHome * 0.06);
  const estDzoneRewards = Math.round(monthlyTotalSpend * 0.02);
  const annualTotalSavings = (estSwitchingSavings + estCouponSavings + estDzoneRewards) * 12;

  const allStoreCoupons = useMemo(() => getAvailableCouponsForPrice(12000), []);

  return (
    <section
      id="dzone-affiliate-compare"
      className="scroll-mt-20 border-t border-[#E0D8CC] bg-[#F2ECE2]/65"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 space-y-6">
        {/* Header + Buyhatke Hub Mode Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#DCD3C6]">
          <div className="space-y-1.5">
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.2em] text-[#9E1B32] flex items-center gap-1.5">
              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
              <span>Shopping Intelligence · Price History, Alerts &amp; Multi-Store Compare</span>
            </p>
            <h2 className="font-editorial text-3xl sm:text-[2.2rem] font-semibold text-[#161311] leading-tight">
              Compare D-Zone, Amazon, Flipkart, Myntra &amp; Croma
            </h2>
            <p className="text-xs sm:text-sm text-[#5C544B] max-w-2xl leading-relaxed">
              Full Buyhatke-style toolkit: track 90-day price history charts, check Deal Meter buy
              timing, set target price drop alerts, apply auto-coupons, and jump straight to the
              cheapest store app.
            </p>
          </div>

          {/* Hub View Switcher */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-white border border-[#D4CBBF] shrink-0">
            {(
              [
                { id: 'deals', label: 'Compare', icon: TrendingDown },
                { id: 'alerts', label: `Alerts (${alerts.length})`, icon: BellRing },
                { id: 'spend_lens', label: 'Spend Lens', icon: Calculator },
                { id: 'coupons', label: 'Coupons', icon: Tag },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = hubView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHubView(tab.id)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#161311] text-[#F8F5EF]'
                      : 'text-[#5C544B] hover:text-[#161311]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Universal Paste URL / Any-Product Quick Compare Bar */}
        <form
          onSubmit={handlePasteCompare}
          className="rounded-2xl bg-white border border-[#DCD3C6] p-2.5 sm:p-3 flex flex-col md:flex-row md:items-center gap-2.5"
        >
          <div className="flex items-center gap-2 flex-1 min-w-0 px-1.5">
            <Link2 className="w-4 h-4 text-[#9E1B32] shrink-0" />
            <input
              type="text"
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="Paste any Amazon, Flipkart, Myntra, Croma URL or product name to compare across all apps..."
              className="flex-1 min-w-0 py-1.5 text-xs sm:text-sm bg-transparent text-[#161311] placeholder:text-[#7A7167] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {quickCompareQuery && (
              <button
                type="button"
                onClick={() => {
                  setPasteInput('');
                  setQuickCompareQuery(null);
                  setDetectedSource(undefined);
                  setLocalQuery('');
                }}
                className="min-h-[36px] px-3 rounded-full border border-[#DCD3C6] text-xs font-medium text-[#5C544B] cursor-pointer"
              >
                Reset
              </button>
            )}
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-full bg-[#161311] hover:bg-[#9E1B32] text-[#F8F5EF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Compare All Apps</span>
            </button>
          </div>
        </form>

        {/* Instant Multi-App Comparison Launcher when user pastes a URL/name */}
        {quickCompareQuery && (
          <div className="rounded-2xl bg-[#161311] text-[#F8F5EF] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D4AF6A]">
                Instant Multi-App Links {detectedSource ? `· Parsed from ${detectedSource}` : ''}
              </p>
              <p className="text-sm font-semibold truncate mt-0.5">“{quickCompareQuery}”</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(['amazon', 'flipkart', 'myntra', 'croma', 'ajio', 'bigbasket'] as const).map((st) => (
                <a
                  key={st}
                  href={buildPartnerSearchUrl(st, quickCompareQuery)}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="px-3 py-1.5 rounded-full bg-white/12 hover:bg-[#9E1B32] border border-white/18 text-[11px] font-semibold capitalize inline-flex items-center gap-1 transition-colors"
                >
                  <span>{st}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 1: Multi-Store Compare Deals Grid */}
        {hubView === 'deals' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: `All Deals (${enrichedItems.length})` },
                    { id: 'internal', label: `In D-Zone (${internalMatchCount})` },
                    { id: 'amazon', label: `Amazon (${amazonBestCount})` },
                    { id: 'flipkart', label: `Flipkart (${flipkartBestCount})` },
                    { id: 'other', label: `Myntra/Croma/BB (${otherBestCount})` },
                  ] as Array<{ id: WinnerFilter; label: string }>
                ).map((pill) => {
                  const active = winnerFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setWinnerFilter(pill.id)}
                      className={`min-h-[34px] px-3.5 rounded-full border font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#161311] border-[#161311] text-[#F8F5EF]'
                          : 'bg-white border-[#DCD3C6] text-[#4A433C] hover:border-[#161311]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowAllCats((v) => !v)}
                className={`min-h-[34px] px-3 rounded-full border font-semibold transition-colors cursor-pointer ${
                  showAllCats
                    ? 'bg-[#9E1B32] border-[#9E1B32] text-white'
                    : 'bg-white border-[#DCD3C6] text-[#161311]'
                }`}
              >
                {showAllCats ? 'All Categories ✓' : 'Show All Categories'}
              </button>
            </div>

            {fallbackAllWhenEmpty && (
              <p className="text-[11px] font-mono text-[#7A5928]">
                No exact items in this aisle — showing top multi-store deals across D-Zone.
              </p>
            )}

            {(() => {
              const renderDealCard = ({ aff, internalMatch, comparison, deal }: (typeof displayedItems)[number]) => {
                const bestDiscount = getDiscountPercent(comparison.lowestPrice, aff.mrp);
                const apparel = isApparelProduct({
                  category: aff.category,
                  title: aff.title,
                  subCategory: aff.subCategory,
                });
                const isAlerted = alerts.some((a) => a.productId === aff.id);

                return (
                  <article
                    key={aff.id}
                    className="group rounded-2xl bg-white border border-[#E0D8CC] hover:border-[#161311] transition-all overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {/* Image */}
                      <div className="relative aspect-[4/3] bg-[#F4EFE7] overflow-hidden border-b border-[#EAE3D8]">
                        <SmartImage
                          src={aff.imageUrl}
                          alt={aff.title}
                          fallbackLabel={aff.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <span
                          className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full font-mono text-[9.5px] font-bold uppercase tracking-wider text-white shadow-xs inline-flex items-center gap-1 ${
                            deal.tone === 'emerald'
                              ? 'bg-[#047857]'
                              : deal.tone === 'brass'
                                ? 'bg-[#A8824A]'
                                : 'bg-[#9E1B32]'
                          }`}
                        >
                          <Gauge className="w-2.5 h-2.5" />
                          {deal.score}/100 · {deal.label}
                        </span>

                        {bestDiscount > 0 && (
                          <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-[#161311]/82 backdrop-blur-md text-[#F8F5EF] font-mono text-[10px] font-semibold">
                            -{bestDiscount}%
                          </span>
                        )}

                        {apparel && onTryOnProduct && (
                          <button
                            type="button"
                            onClick={() => onTryOnProduct(internalMatch || affiliateProductToProduct(aff))}
                            className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#161311]/90 hover:bg-[#9E1B32] text-[#F8F5EF] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Sparkles className="w-3 h-3 text-[#D4AF6A]" />
                            <span>Try On</span>
                          </button>
                        )}
                      </div>

                      {/* Content */}
                      <div className="p-3.5 space-y-2">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#665E55]">
                            <span className="uppercase tracking-[0.08em] truncate">{aff.brand}</span>
                            <span className="truncate">{aff.subCategory}</span>
                          </div>
                          <h3 className="text-[13px] sm:text-sm font-semibold text-[#161311] line-clamp-2 leading-snug mt-0.5">
                            {aff.title}
                          </h3>
                        </div>

                        {/* Multi-Store Price Ladder (up to 4 stores) */}
                        <div className="rounded-xl border border-[#EAE3D8] bg-[#FCFAF6] divide-y divide-[#EAE3D8] overflow-hidden">
                          {comparison.quotes.slice(0, 4).map((q) => (
                            <div
                              key={q.store}
                              className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
                                q.available === false
                                  ? 'bg-[#F1F5F9] text-[#94A3B8]'
                                  : q.isLowest
                                    ? 'bg-[#ECFDF5]'
                                    : ''
                              }`}
                            >
                              <span
                                className={`flex items-center gap-1.5 min-w-0 font-semibold ${
                                  q.available === false ? 'text-[#94A3B8]' : 'text-[#161311]'
                                }`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: q.available === false ? '#94A3B8' : q.accentColor }}
                                />
                                <span className="truncate">{q.label}</span>
                                {q.available === false && (
                                  <span className="text-[9px] font-normal truncate">
                                    · Not available
                                  </span>
                                )}
                              </span>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {q.available === false ? (
                                  <span
                                    title={`Product not available on ${q.label}`}
                                    className="font-mono text-[10px] font-semibold text-[#94A3B8]"
                                  >
                                    N/A
                                  </span>
                                ) : (
                                  <>
                                    {q.isLowest && (
                                      <span className="px-1 py-px rounded bg-[#047857] text-white text-[9px] font-mono font-bold uppercase">
                                        Best
                                      </span>
                                    )}
                                    <span className="font-mono font-bold text-[#161311] tabular-nums">
                                      {formatINR(q.price)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-[10.5px] text-[#665E55] font-mono">
                          <span className="line-through">MRP {formatINR(aff.mrp)}</span>
                          {comparison.maxSavings > 0 && (
                            <span className="text-[#047857] font-semibold inline-flex items-center gap-0.5">
                              <ArrowDownRight className="w-3 h-3" />
                              Save {formatINR(comparison.maxSavings)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Row: Price History & Alert + Affiliate Links */}
                    <div className="px-3.5 pb-3.5 pt-1 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveHistoryItem({ aff, internalMatch })}
                        className="w-full min-h-[36px] px-3 rounded-lg bg-[#161311] hover:bg-[#047857] text-[#F8F5EF] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <LineChart className="w-3.5 h-3.5 text-[#D4AF6A]" />
                        <span>{isAlerted ? 'Price History · Alert On' : 'Price History & Alert'}</span>
                      </button>

                      {internalMatch && onSelectInternalProduct && (
                        <button
                          type="button"
                          onClick={() => onSelectInternalProduct(internalMatch)}
                          className="w-full min-h-[32px] px-3 rounded-lg border border-[#9E1B32] text-[#9E1B32] hover:bg-[#FFF1F2] text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          Buy on D-Zone · {formatINR(internalMatch.price)}
                        </button>
                      )}

                      <div className="grid grid-cols-3 gap-1.5">
                        {comparison.amazonAvailable ? (
                          <a
                            href={comparison.amazonUrl}
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            className="min-h-[34px] px-1.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-0.5 transition-colors border bg-[#FFFBEB] border-[#FDE68A] text-[#92400E] hover:border-[#B45309]"
                          >
                            <span>Amazon</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="Product not available on Amazon"
                            className="min-h-[34px] px-1 rounded-lg text-[9.5px] font-semibold inline-flex items-center justify-center border bg-[#F1F5F9] border-[#CBD5E1] text-[#94A3B8] cursor-not-allowed text-center"
                          >
                            Amz N/A
                          </span>
                        )}
                        {comparison.flipkartAvailable ? (
                          <a
                            href={comparison.flipkartUrl}
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            className="min-h-[34px] px-1.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-0.5 transition-colors border bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF] hover:border-[#1D4ED8]"
                          >
                            <span>Flipkart</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="Product not available on Flipkart"
                            className="min-h-[34px] px-1 rounded-lg text-[9.5px] font-semibold inline-flex items-center justify-center border bg-[#F1F5F9] border-[#CBD5E1] text-[#94A3B8] cursor-not-allowed text-center"
                          >
                            Fk N/A
                          </span>
                        )}
                        {comparison.meeshoAvailable ? (
                          <a
                            href={
                              comparison.quotes.find((q) => q.store === 'meesho')?.url ||
                              buildPartnerSearchUrl(
                                'meesho',
                                aff.amazonSearchQuery || aff.title,
                                aff.extraStores?.find((e) => e.store === 'meesho')?.url,
                                aff.id
                              )
                            }
                            target="_blank"
                            rel="noopener noreferrer sponsored"
                            className="min-h-[34px] px-1.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-0.5 transition-colors border bg-[#FDF2F8] border-[#FBCFE8] text-[#9F2089] hover:border-[#9F2089]"
                          >
                            <span>Meesho</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="Product not available on Meesho"
                            className="min-h-[34px] px-1 rounded-lg text-[9.5px] font-semibold inline-flex items-center justify-center border bg-[#F1F5F9] border-[#CBD5E1] text-[#94A3B8] cursor-not-allowed text-center"
                          >
                            Me N/A
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              };

              return (
                <div className="space-y-8">
                  {internalDisplayedItems.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#9E1B32]">
                          Our D-Zone Products ({internalDisplayedItems.length})
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {internalDisplayedItems.map(renderDealCard)}
                      </div>
                    </div>
                  )}

                  {affiliateOnlyDisplayedItems.length > 0 && (
                    <div className="space-y-3">
                      {internalDisplayedItems.length > 0 && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCD3C6]">
                          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#5C544B]">
                            Affiliate Partner Products ({affiliateOnlyDisplayedItems.length})
                          </p>
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {affiliateOnlyDisplayedItems.map(renderDealCard)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}

        {/* VIEW 2: Active Price Drop Alerts Watchlist */}
        {hubView === 'alerts' && (
          <div className="rounded-2xl bg-white border border-[#E0D8CC] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-editorial text-2xl font-semibold text-[#161311]">
                  Your Price Drop Watchlist
                </h3>
                <p className="text-xs text-[#665E55]">
                  Saved on this device and synced to your account backend when connected.
                </p>
              </div>
            </div>
            {alerts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <BellRing className="w-8 h-8 text-[#9E1B32] mx-auto" />
                <p className="text-sm font-semibold text-[#161311]">No price alerts yet</p>
                <p className="text-xs text-[#665E55]">
                  Click <strong>Price History &amp; Alert</strong> on any product card to track a target price.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {alerts.map((al) => {
                  const pct = Math.min(100, Math.round((al.targetPrice / Math.max(1, al.currentPrice)) * 100));
                  return (
                    <div
                      key={al.id}
                      className="p-3.5 rounded-xl border border-[#EAE3D8] bg-[#FCFAF6] flex items-center gap-3"
                    >
                      <div className="w-16 h-16 rounded-lg bg-[#EFEAE0] overflow-hidden shrink-0">
                        <SmartImage src={al.imageUrl} alt={al.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-[#161311] truncate">{al.title}</p>
                        <div className="flex items-center gap-3 font-mono text-[11px]">
                          <span>Now: <strong>{formatINR(al.currentPrice)}</strong></span>
                          <span className="text-[#047857]">Target: <strong>{formatINR(al.targetPrice)}</strong></span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#E5DDD2] overflow-hidden">
                          <div className="h-full bg-[#047857]" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center gap-3 text-[10px]">
                          <a href={al.amazonUrl} target="_blank" rel="noopener noreferrer sponsored" className="text-[#92400E] hover:underline font-semibold">
                            Amazon ↗
                          </a>
                          <a href={al.flipkartUrl} target="_blank" rel="noopener noreferrer sponsored" className="text-[#1E40AF] hover:underline font-semibold">
                            Flipkart ↗
                          </a>
                          <span className="font-mono text-[#665E55] capitalize">Via {al.channel}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove alert for ${al.title}`}
                        onClick={() => setAlerts(removePriceAlert(al.id))}
                        className="p-2 text-[#9E1B32] hover:bg-[#FFF1F2] rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: Buyhatke Spend Lens Savings Calculator */}
        {hubView === 'spend_lens' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E0D8CC] p-5 space-y-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E1B32]">
                  Spend Lens Analyzer
                </p>
                <h3 className="font-editorial text-2xl font-semibold text-[#161311]">
                  Estimate Your Annual Smart-Shopping Savings
                </h3>
              </div>

              {[
                { label: 'Groceries & Daily Essentials', val: spendGroceries, set: setSpendGroceries, max: 25000 },
                { label: 'Fashion & Apparel', val: spendFashion, set: setSpendFashion, max: 20000 },
                { label: 'Mobiles & Electronics', val: spendTech, set: setSpendTech, max: 30000 },
                { label: 'Home, Kitchen & Appliances', val: spendHome, set: setSpendHome, max: 20000 },
              ].map((s) => (
                <label key={s.label} className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#161311]">{s.label}</span>
                    <span className="font-mono font-bold text-[#161311] tabular-nums">
                      {formatINR(s.val)} / mo
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={s.max}
                    step={500}
                    value={s.val}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="w-full accent-[#9E1B32]"
                  />
                </label>
              ))}
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#161311] text-[#F8F5EF] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF6A]">
                  Projected Yearly Savings
                </p>
                <p className="font-editorial text-5xl font-semibold text-[#F8F5EF] tabular-nums">
                  {formatINR(annualTotalSavings)}
                </p>
                <p className="text-xs text-[#C8BFB3]">
                  Based on {formatINR(monthlyTotalSpend)}/month total online spend across all apps.
                </p>
              </div>

              <div className="space-y-2.5 border-t border-white/12 pt-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#C8BFB3]">Best-Store Switching (~8.5%)</span>
                  <span className="font-mono font-bold text-emerald-300">{formatINR(estSwitchingSavings)} / mo</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C8BFB3]">Auto-Coupons &amp; Bank Cashback</span>
                  <span className="font-mono font-bold text-emerald-300">{formatINR(estCouponSavings)} / mo</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C8BFB3]">D-Zone +2% Rewards Pts</span>
                  <span className="font-mono font-bold text-[#D4AF6A]">{formatINR(estDzoneRewards)} / mo</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: Auto-Coupon Finder */}
        {hubView === 'coupons' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {allStoreCoupons.map((cp) => (
              <button
                key={cp.code}
                type="button"
                onClick={() => handleCopyCoupon(cp.code)}
                className="rounded-2xl bg-white border border-[#E0D8CC] hover:border-[#161311] p-4 text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9E1B32]">
                      {cp.storeLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#161311] text-[#F8F5EF] font-mono text-[11px] font-bold">
                      {cp.code}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#161311]">{cp.title}</p>
                  {cp.bankNote && (
                    <p className="text-[11px] text-[#665E55]">{cp.bankNote}</p>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono pt-2 border-t border-[#EFEAE0]">
                  <span className="text-[#047857] font-semibold">
                    Est. Save {formatINR(cp.estimatedSavings)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#161311]">
                    {copiedCode === cp.code ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#047857]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Code
                      </>
                    )}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        <p className="text-[11px] text-[#665E55] leading-relaxed">
          <strong className="text-[#161311]">Affiliate &amp; Data Notice:</strong> Partner store
          links may earn D-Zone a small commission at no extra cost to you. Reference prices and
          preview price curves are shown until your backend connects live Amazon PA-API, Flipkart
          Affiliate API, or Cuelinks/EarnKaro feeds.
        </p>
      </div>

      <BuyhatkeIntelligenceModal
        open={Boolean(activeHistoryItem)}
        affiliateProduct={activeHistoryItem?.aff || null}
        internalMatch={activeHistoryItem?.internalMatch || null}
        onClose={() => setActiveHistoryItem(null)}
        onAlertSaved={(updated) => setAlerts(updated)}
      />
    </section>
  );
}

/**
 * Compact multi-store comparison card embedded inside ProductDetailModal.
 */
export function ProductPriceCompareCard({
  product,
  affiliateCatalog,
}: {
  product: Product;
  affiliateCatalog: AffiliateProduct[];
}) {
  const [openHistory, setOpenHistory] = useState(false);

  const comparison = useMemo(
    () => compareInternalProductWithPartners(product, affiliateCatalog),
    [product, affiliateCatalog]
  );

  const deal = useMemo(() => {
    if (!comparison.matchedAffiliate) return null;
    return generatePriceHistory(
      comparison.matchedAffiliate.id,
      comparison.matchedAffiliate.mrp,
      comparison.matchedAffiliate.amazonPrice,
      comparison.matchedAffiliate.flipkartPrice,
      90
    ).analysis;
  }, [comparison.matchedAffiliate]);

  return (
    <div className="rounded-xl border border-[#E0D8CC] bg-[#FCFAF6] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9E1B32] flex items-center gap-1.5">
          <TrendingDown className="w-3.5 h-3.5" />
          <span>Compare Across {Math.max(3, comparison.quotes.length)} Stores</span>
        </p>
        {deal && (
          <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[9.5px] font-mono font-bold">
            Deal {deal.score}/100 · {deal.label}
          </span>
        )}
      </div>

      {comparison.matchedAffiliate ? (
        <div className="rounded-lg border border-[#EAE3D8] bg-white divide-y divide-[#EAE3D8] overflow-hidden">
          {comparison.quotes.map((q) => (
            <div
              key={q.store}
              className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                q.available === false
                  ? 'bg-[#F1F5F9] text-[#94A3B8]'
                  : q.isLowest
                    ? 'bg-[#ECFDF5]'
                    : ''
              }`}
            >
              <span
                className={`font-semibold flex items-center gap-1.5 ${
                  q.available === false ? 'text-[#94A3B8]' : 'text-[#161311]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: q.available === false ? '#94A3B8' : q.accentColor }}
                />
                {q.label}
                {q.available === false ? (
                  <span className="text-[10px] font-normal">
                    · Product not available on {q.label}
                  </span>
                ) : (
                  q.isLowest && (
                    <span className="px-1.5 py-px rounded bg-[#047857] text-white text-[9px] font-mono uppercase">
                      Lowest
                    </span>
                  )
                )}
              </span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  q.available === false ? 'text-[#94A3B8] text-[11px]' : 'text-[#161311]'
                }`}
              >
                {q.available === false ? 'N/A' : formatINR(q.price)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[#5C544B]">
          D-Zone price: <strong className="font-mono text-[#161311]">{formatINR(product.price)}</strong>{' '}
          — compare live prices on Amazon, Flipkart, Myntra &amp; Croma below.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {comparison.amazonAvailable ? (
          <a
            href={comparison.amazonUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="min-h-[34px] px-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] hover:border-[#B45309] text-[#92400E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Amazon</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : (
          <span
            aria-disabled="true"
            title="Product not available on Amazon"
            className="min-h-[34px] px-2 rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] text-[#94A3B8] text-[10.5px] font-semibold inline-flex items-center justify-center cursor-not-allowed text-center"
          >
            Not available on Amazon
          </span>
        )}
        {comparison.flipkartAvailable ? (
          <a
            href={comparison.flipkartUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="min-h-[34px] px-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] hover:border-[#1D4ED8] text-[#1E40AF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Flipkart</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : (
          <span
            aria-disabled="true"
            title="Product not available on Flipkart"
            className="min-h-[34px] px-2 rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] text-[#94A3B8] text-[10.5px] font-semibold inline-flex items-center justify-center cursor-not-allowed text-center"
          >
            Not available on Flipkart
          </span>
        )}
      </div>

      {comparison.matchedAffiliate && (
        <button
          type="button"
          onClick={() => setOpenHistory(true)}
          className="w-full min-h-[36px] rounded-lg bg-[#161311] hover:bg-[#047857] text-[#F8F5EF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <LineChart className="w-3.5 h-3.5 text-[#D4AF6A]" />
          <span>View 90-Day Price History &amp; Set Alert</span>
        </button>
      )}

      {comparison.matchedAffiliate && (
        <BuyhatkeIntelligenceModal
          open={openHistory}
          affiliateProduct={comparison.matchedAffiliate}
          internalMatch={product}
          onClose={() => setOpenHistory(false)}
        />
      )}
    </div>
  );
}
