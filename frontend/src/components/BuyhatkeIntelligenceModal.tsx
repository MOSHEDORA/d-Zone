import { AnimatePresence, motion } from 'motion/react';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Gauge,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  compareAffiliatePrices,
  fetchPriceHistory,
  getAvailableCouponsForPrice,
  savePriceAlert,
  type AffiliateProduct,
  type DealAnalysis,
  type PriceDropAlert,
  type PriceHistoryPoint,
} from '../lib/affiliateClient';
import { formatINR } from '../lib/format';
import type { Product } from '../types';

export interface BuyhatkeIntelligenceModalProps {
  open: boolean;
  affiliateProduct: AffiliateProduct | null;
  internalMatch?: Product | null;
  onClose: () => void;
  onAlertSaved?: (alerts: PriceDropAlert[]) => void;
}

const RANGE_OPTIONS: Array<{ days: 7 | 30 | 90 | 180; label: string }> = [
  { days: 7, label: '7D' },
  { days: 30, label: '30D' },
  { days: 90, label: '90D' },
  { days: 180, label: '6M' },
];

export function BuyhatkeIntelligenceModal({
  open,
  affiliateProduct,
  internalMatch = null,
  onClose,
  onAlertSaved,
}: BuyhatkeIntelligenceModalProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 180>(90);
  const [historyPoints, setHistoryPoints] = useState<PriceHistoryPoint[]>([]);
  const [analysis, setAnalysis] = useState<DealAnalysis | null>(null);
  const [isLiveFeed, setIsLiveFeed] = useState(false);

  const [targetPrice, setTargetPrice] = useState<number>(0);
  const [alertChannel, setAlertChannel] = useState<'browser' | 'email' | 'whatsapp'>('browser');
  const [alertContact, setAlertContact] = useState('');
  const [alertSavedMsg, setAlertSavedMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const comparison = useMemo(() => {
    if (!affiliateProduct) return null;
    return compareAffiliatePrices(affiliateProduct, internalMatch);
  }, [affiliateProduct, internalMatch]);

  useEffect(() => {
    if (!open || !affiliateProduct) return;
    let active = true;
    void fetchPriceHistory(
      affiliateProduct.id,
      affiliateProduct.mrp,
      affiliateProduct.amazonPrice,
      affiliateProduct.flipkartPrice,
      rangeDays
    ).then((res) => {
      if (!active) return;
      setHistoryPoints(res.points);
      setAnalysis(res.analysis);
      setIsLiveFeed(res.isLiveFeed);
    });
    return () => {
      active = false;
    };
  }, [open, affiliateProduct, rangeDays]);

  useEffect(() => {
    if (!open || !comparison) return;
    setTargetPrice(Math.max(100, Math.round((comparison.lowestPrice * 0.92) / 10) * 10));
    setAlertSavedMsg('');
  }, [open, affiliateProduct?.id]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const coupons = useMemo(() => {
    if (!comparison) return [];
    return getAvailableCouponsForPrice(comparison.lowestPrice);
  }, [comparison]);

  const handleSaveAlert = () => {
    if (!affiliateProduct || !comparison) return;
    const updated = savePriceAlert({
      productId: affiliateProduct.id,
      title: affiliateProduct.title,
      imageUrl: affiliateProduct.imageUrl,
      currentPrice: comparison.lowestPrice,
      targetPrice: Math.max(1, Math.round(targetPrice)),
      amazonUrl: comparison.amazonUrl,
      flipkartUrl: comparison.flipkartUrl,
      channel: alertChannel,
      contact: alertContact.trim() || undefined,
    });
    onAlertSaved?.(updated);
    setAlertSavedMsg(
      `Alert active: we'll track below ${formatINR(targetPrice)} (${alertChannel}).`
    );
  };

  const handleCopyCoupon = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // Clipboard optional
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  const meterColor =
    analysis?.tone === 'emerald'
      ? '#047857'
      : analysis?.tone === 'brass'
        ? '#A8824A'
        : analysis?.tone === 'amber'
          ? '#D97706'
          : '#9E1B32';

  return (
    <AnimatePresence>
      {open && affiliateProduct && comparison && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 lg:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Price History & Multi-Store Tracker"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#161311]/72 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full h-dvh sm:h-auto sm:max-h-[92vh] sm:max-w-[1160px] bg-[#F8F5EF] sm:rounded-3xl border border-[#DCD3C6] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-3.5 bg-[#161311] text-[#F8F5EF] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#047857] text-white inline-flex items-center justify-center shrink-0">
                  <TrendingDown className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#D4AF6A] leading-none">
                    Price Intelligence · History, Alerts &amp; Coupons
                  </p>
                  <h2 className="font-editorial text-lg sm:text-2xl font-semibold truncate mt-0.5 leading-tight">
                    {affiliateProduct.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Price History"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-[#F8F5EF] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left 7 cols: Graph + Stats + Auto-Coupons */}
              <div className="lg:col-span-7 space-y-4">
                {/* Deal Meter + KPI Strip */}
                {analysis && (
                  <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Gauge className="w-5 h-5" style={{ color: meterColor }} />
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55]">
                            Should You Buy Now?
                          </p>
                          <p className="text-sm font-bold text-[#161311]">
                            {analysis.label}{' '}
                            <span className="font-mono text-xs font-semibold" style={{ color: meterColor }}>
                              · Deal Score {analysis.score}/100
                            </span>
                          </p>
                        </div>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase text-white"
                        style={{ backgroundColor: meterColor }}
                      >
                        Best: {formatINR(analysis.currentBest)}
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[#EFEAE0] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${analysis.score}%`, backgroundColor: meterColor }}
                      />
                    </div>

                    <p className="text-xs text-[#5C544B] leading-relaxed">{analysis.advice}</p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {[
                        { label: 'Lowest Ever', value: formatINR(analysis.lowestEver), tone: 'text-[#047857]' },
                        { label: 'Average Price', value: formatINR(analysis.averagePrice), tone: 'text-[#161311]' },
                        { label: 'Highest Ever', value: formatINR(analysis.highestEver), tone: 'text-[#9E1B32]' },
                        { label: 'MRP', value: formatINR(affiliateProduct.mrp), tone: 'text-[#665E55]' },
                      ].map((k) => (
                        <div key={k.label} className="rounded-xl bg-[#FCFAF6] border border-[#EAE3D8] px-3 py-2">
                          <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#665E55]">
                            {k.label}
                          </p>
                          <p className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${k.tone}`}>
                            {k.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recharts Multi-Store Price History Graph */}
                <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55]">
                        Price History Trend · {isLiveFeed ? 'Live Recorded Data' : 'Indicative Curve'}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] font-medium mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
                          Amazon
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                          Flipkart
                        </span>
                      </div>
                    </div>

                    <div className="inline-flex p-0.5 rounded-full bg-[#EFEAE0] border border-[#E0D8CC]">
                      {RANGE_OPTIONS.map((opt) => (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => setRangeDays(opt.days)}
                          className={`px-3 py-1 rounded-full font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                            rangeDays === opt.days
                              ? 'bg-[#161311] text-[#F8F5EF]'
                              : 'text-[#5C544B] hover:text-[#161311]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="h-[220px] sm:h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={historyPoints} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="amzGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#D97706" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#D97706" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="fkGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 10, fill: '#665E55' }}
                          tickLine={false}
                          interval="preserveStartEnd"
                          minTickGap={28}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: '#665E55' }}
                          tickLine={false}
                          axisLine={false}
                          domain={['auto', 'auto']}
                          tickFormatter={(v) => `₹${Math.round(Number(v) / 100) * 100}`}
                        />
                        <Tooltip
                          formatter={(val: unknown, name: unknown) => [
                            formatINR(Number(val)),
                            String(name) === 'amazon' ? 'Amazon' : 'Flipkart',
                          ]}
                          contentStyle={{
                            borderRadius: 12,
                            border: '1px solid #DCD3C6',
                            fontSize: 12,
                            backgroundColor: '#FFFFFF',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="amazon"
                          stroke="#D97706"
                          strokeWidth={2}
                          fill="url(#amzGrad)"
                          dot={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="flipkart"
                          stroke="#2563EB"
                          strokeWidth={2}
                          fill="url(#fkGrad)"
                          dot={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  {!isLiveFeed && (
                    <p className="text-[10.5px] text-[#7A7167]">
                      Preview mode plots an indicative curve anchored to current partner reference prices.
                      Connect PA-API / Flipkart API on the backend to persist daily live snapshots.
                    </p>
                  )}
                </div>

                {/* Auto-Coupon Finder */}
                <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E1B32] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Auto-Coupon Finder Across Stores</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {coupons.slice(0, 4).map((cp) => (
                      <button
                        key={cp.code}
                        type="button"
                        onClick={() => handleCopyCoupon(cp.code)}
                        className="p-2.5 rounded-xl border border-[#EAE3D8] hover:border-[#161311] bg-[#FCFAF6] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold uppercase text-[#161311]">
                              {cp.storeLabel}
                            </span>
                            <span className="px-1.5 py-px rounded bg-[#161311] text-[#F8F5EF] font-mono text-[10px] font-bold">
                              {cp.code}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5C544B] truncate mt-0.5">{cp.title}</p>
                        </div>
                        <div className="text-right shrink-0">
                          {cp.estimatedSavings > 0 && (
                            <p className="font-mono text-[10px] font-bold text-[#047857]">
                              -{formatINR(cp.estimatedSavings)}
                            </p>
                          )}
                          {copiedCode === cp.code ? (
                            <Check className="w-3.5 h-3.5 text-[#047857] ml-auto" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#7A7167] ml-auto" />
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 5 cols: Multi-Store Table + Set Price Drop Alert */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl bg-white border border-[#E0D8CC] p-4 space-y-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55]">
                    Compare Across {comparison.quotes.length} Stores
                  </p>
                  <div className="divide-y divide-[#EAE3D8] rounded-xl border border-[#EAE3D8] overflow-hidden">
                    {comparison.quotes.map((q) => (
                      <div
                        key={q.store}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                          q.isLowest ? 'bg-[#ECFDF5]' : 'bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: q.accentColor }}
                            />
                            <span className="text-xs font-bold text-[#161311]">{q.label}</span>
                            {q.isLowest && (
                              <span className="px-1.5 py-px rounded bg-[#047857] text-white font-mono text-[9px] font-bold uppercase">
                                Lowest
                              </span>
                            )}
                          </div>
                          {q.badgeText && (
                            <p className="text-[10px] font-mono text-[#665E55] mt-0.5 pl-4.5">
                              {q.badgeText}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-sm font-bold text-[#161311] tabular-nums">
                            {formatINR(q.price)}
                          </span>
                          {q.url && (
                            <a
                              href={q.url}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              className="px-2.5 py-1 rounded-lg bg-[#161311] hover:bg-[#9E1B32] text-[#F8F5EF] text-[10px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Set Price Drop Alert */}
                <div className="rounded-2xl bg-[#161311] text-[#F8F5EF] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-[#D4AF6A]" />
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D4AF6A]">
                        Price Drop Alert
                      </p>
                      <p className="text-xs text-[#C8BFB3]">
                        Track this product and get alerted at your target price.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#C8BFB3]">Target Price</span>
                      <span className="font-mono font-bold text-[#D4AF6A] tabular-nums">
                        {formatINR(targetPrice)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Math.max(50, Math.round(comparison.lowestPrice * 0.6))}
                      max={Math.max(100, comparison.lowestPrice)}
                      step={50}
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(Number(e.target.value))}
                      className="w-full accent-[#D4AF6A]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    {(['browser', 'email', 'whatsapp'] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setAlertChannel(ch)}
                        className={`py-1.5 rounded-lg border font-semibold capitalize cursor-pointer transition-colors ${
                          alertChannel === ch
                            ? 'bg-[#F8F5EF] border-[#F8F5EF] text-[#161311]'
                            : 'bg-white/8 border-white/15 text-[#C8BFB3] hover:text-white'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>

                  {alertChannel !== 'browser' && (
                    <input
                      type={alertChannel === 'email' ? 'email' : 'tel'}
                      value={alertContact}
                      onChange={(e) => setAlertContact(e.target.value)}
                      placeholder={
                        alertChannel === 'email' ? 'you@example.com' : '+91 98765 43210'
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg bg-white/10 border border-white/20 text-xs text-white placeholder:text-[#9E9488] focus:outline-none focus:border-[#D4AF6A]"
                    />
                  )}

                  <button
                    type="button"
                    onClick={handleSaveAlert}
                    className="w-full min-h-[40px] rounded-full bg-[#9E1B32] hover:bg-[#B8223D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>Set Price Drop Alert</span>
                  </button>

                  {alertSavedMsg && (
                    <p className="text-[11px] text-emerald-300 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{alertSavedMsg}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
