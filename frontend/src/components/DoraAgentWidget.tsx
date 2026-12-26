import {
  Bot,
  Heart,
  HeartPulse,
  LayoutGrid,
  LifeBuoy,
  Loader2,
  Package,
  Send,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Store,
  UtensilsCrossed,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { formatINR } from '../lib/format';
import {
  askDoraUniversalAssistant,
  logUserTrainingSignal,
  runPythonServiceApplyAgent,
  runPythonSmartSearch,
} from '../lib/pyModelClient';
import {
  getFirstInStockSize,
  type GarmentSize,
  type Product,
  type StorefrontSection,
  type UserRole,
} from '../types';

interface DoraAgentWidgetProps {
  userRole: UserRole;
  storefrontSection: StorefrontSection;
  isSignedIn: boolean;
  products: Product[];
  bagCount: number;
  ordersCount: number;
  serviceBookingsCount: number;
  onSelectStorefrontSection: (section: StorefrontSection) => void;
  onSelectRole: (role: UserRole) => void;
  onOpenView: (view: 'orders' | 'support') => void;
  onOpenAttachmentOrder: (desk: 'medicines' | 'kirana') => void;
  onOpenBag: () => void;
  onOpenWishlist: () => void;
  onOpenAuth: () => void;
  onSelectProduct: (product: Product) => void;
  onQuickAddProduct: (product: Product, size: GarmentSize) => Promise<void>;
  onNotify: (msg: string) => void;
}

interface DoraActionButton {
  label: string;
  run: () => void;
}

interface DoraMessage {
  id: string;
  sender: 'dora' | 'user';
  text: string;
  badgeText?: string;
  matchedProducts?: Product[];
  bundleTotal?: number;
  bundleSavings?: number;
  actions?: DoraActionButton[];
}

export function DoraAgentWidget({
  userRole,
  storefrontSection,
  isSignedIn,
  products,
  bagCount,
  ordersCount,
  serviceBookingsCount,
  onSelectStorefrontSection,
  onSelectRole,
  onOpenView,
  onOpenAttachmentOrder,
  onOpenBag,
  onOpenWishlist,
  onOpenAuth,
  onSelectProduct,
  onQuickAddProduct,
  onNotify,
}: DoraAgentWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [inputMode, setInputMode] = useState<'ask' | 'suggestion' | 'feedback'>('ask');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<DoraMessage[]>([
    {
      id: 'dora-welcome',
      sender: 'dora',
      text: 'Hi, I am DORA — your Agentic Helper across D-Zone. Ask me to switch screens, search live DB products, upload a Kirana list or prescription, book local services, track orders, or open Seller/Service Partner tools.',
    },
  ]);

  const activeDbProducts = products.filter((p) => p.status === 'active' && p.stock > 0);

  const pushDoraMessage = (msg: Omit<DoraMessage, 'id' | 'sender'>) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `dora-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'dora',
        ...msg,
      },
    ]);
  };

  const handleRunCommand = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || busy) return;

    setMessages((prev) => [
      ...prev,
      { id: `usr-${Date.now()}`, sender: 'user', text: clean },
    ]);
    setInput('');
    setBusy(true);

    try {
      const lower = clean.toLowerCase();

      // 0. Direct Suggestion / Feedback -> trains Python ML immediately
      if (
        inputMode === 'suggestion' ||
        inputMode === 'feedback' ||
        lower.startsWith('suggestion:') ||
        lower.startsWith('feedback:')
      ) {
        const sigType =
          inputMode === 'feedback' || lower.startsWith('feedback:') ? 'feedback' : 'suggestion';
        await logUserTrainingSignal({
          eventType: sigType,
          text: clean,
          featureKey: 'dora_widget',
        });
        const aiRes = await askDoraUniversalAssistant(clean, {
          userRole,
          storefrontSection,
          signalType: sigType,
        }).catch(() => null);
        pushDoraMessage({
          text:
            aiRes?.reply ||
            `Thank you! DORA trained its Python ML engine on your ${sigType} and saved it for our team.`,
          badgeText: `${sigType === 'suggestion' ? 'Suggestion' : 'Feedback'} · Trained Python ML`,
        });
        setInputMode('ask');
        onNotify(`DORA Python ML trained on your ${sigType}.`);
        return;
      }

      // 1. Prescription / Medicine upload
      if (
        (lower.includes('upload') || lower.includes('attach') || lower.includes('order')) &&
        (lower.includes('prescription') || lower.includes('rx'))
      ) {
        onOpenAttachmentOrder('medicines');
        pushDoraMessage({
          text: 'Opened the Medicine Prescription Upload desk for you.',
          actions: [
            { label: 'Go to Health & Pharmacy', run: () => onSelectStorefrontSection('pharmacy') },
          ],
        });
        return;
      }

      // 2. Kirana List upload
      if (
        (lower.includes('upload') || lower.includes('attach') || lower.includes('list')) &&
        lower.includes('kirana')
      ) {
        onOpenAttachmentOrder('kirana');
        pushDoraMessage({
          text: 'Opened the Kirana Item List Upload desk for you.',
          actions: [
            { label: 'Go to Groceries & Kirana', run: () => onSelectStorefrontSection('groceries') },
          ],
        });
        return;
      }

      // 3. Direct navigation intents
      if (lower.includes('grocer') || lower.includes('kirana')) {
        onSelectStorefrontSection('groceries');
        const count = activeDbProducts.filter(
          (p) => p.category === 'Groceries & Essentials'
        ).length;
        pushDoraMessage({
          text: `Switched to the Groceries & Kirana screen (${count} stocked item${count === 1 ? '' : 's'} currently in DB).`,
          actions: [
            { label: 'Upload Kirana List', run: () => onOpenAttachmentOrder('kirana') },
          ],
        });
        return;
      }

      if (lower.includes('pharmac') || lower.includes('health') || lower.includes('medicine')) {
        onSelectStorefrontSection('pharmacy');
        const count = activeDbProducts.filter((p) => p.category === 'Health & Wellness').length;
        pushDoraMessage({
          text: `Switched to the Health & Pharmacy screen (${count} stocked item${count === 1 ? '' : 's'} currently in DB).`,
          actions: [
            { label: 'Upload Prescription', run: () => onOpenAttachmentOrder('medicines') },
          ],
        });
        return;
      }

      if (
        lower.includes('food') ||
        lower.includes('biryani') ||
        lower.includes('pizza') ||
        lower.includes('dosa') ||
        lower.includes('swiggy') ||
        lower.includes('zomato') ||
        lower.includes('restaurant') ||
        lower.includes('dining') ||
        lower.includes('hungry')
      ) {
        onSelectStorefrontSection('food');
        const count = activeDbProducts.filter((p) => p.category === 'Food & Restaurants').length;
        pushDoraMessage({
          text: `Switched to the Food & Dining screen (${count} hot kitchen dish${count === 1 ? '' : 'es'} ready in 25 mins).`,
        });
        return;
      }

      if (
        lower.includes('marketplace') ||
        lower.includes('all products') ||
        lower.includes('home page')
      ) {
        onSelectStorefrontSection('marketplace');
        pushDoraMessage({
          text: 'Opened Marketplace (All Others) showing all live stocked items from the database.',
        });
        return;
      }

      if (lower.includes('bag') || lower.includes('cart') || lower.includes('checkout')) {
        onOpenBag();
        pushDoraMessage({
          text: `Opened your Shopping Bag (${bagCount} item${bagCount === 1 ? '' : 's'}).`,
        });
        return;
      }

      if (lower.includes('wishlist') || lower.includes('saved')) {
        if (!isSignedIn) {
          onOpenAuth();
          pushDoraMessage({ text: 'Please sign in first to view your synced wishlist.' });
        } else {
          onOpenWishlist();
          pushDoraMessage({ text: 'Opened your Wishlist drawer.' });
        }
        return;
      }

      if (lower.includes('track') || lower.includes('my order') || lower.includes('delivery status')) {
        onOpenView('orders');
        pushDoraMessage({
          text: `Opened My Orders & Profile (${ordersCount} order${ordersCount === 1 ? '' : 's'} recorded) with live animated delivery timelines.`,
        });
        return;
      }

      if (lower.includes('support') || lower.includes('ticket') || lower.includes('help desk')) {
        onOpenView('support');
        pushDoraMessage({ text: 'Opened Customer Support & SLA Desk.' });
        return;
      }

      if (lower.includes('sale product') || lower.includes('sell product') || lower.includes('seller hub')) {
        onSelectRole('seller');
        pushDoraMessage({
          text: 'Switched to Sale Products (Seller Hub) to manage your inventory, payouts, and packed orders.',
        });
        return;
      }

      if (
        lower.includes('sale service') ||
        lower.includes('sell service') ||
        lower.includes('delivery boy') ||
        lower.includes('apply as ')
      ) {
        onSelectRole('service_supplier');
        if (lower.includes('apply as ') || lower.length > 26) {
          try {
            const applyRes = await runPythonServiceApplyAgent({ prompt: clean });
            pushDoraMessage({
              text: `Opened Sale Services. DORA pre-analyzed your request: ${applyRes.reply}`,
            });
            return;
          } catch {
            // fallback summary below
          }
        }
        pushDoraMessage({
          text: 'Opened Sale Services (Service Supplier Hub & Delivery Boy Dispatch Desk).',
        });
        return;
      }

      if (
        lower.includes('service') ||
        lower.includes('plumber') ||
        lower.includes('electrician') ||
        lower.includes('ac ') ||
        lower.includes('salon') ||
        lower.includes('mechanic') ||
        lower.includes('cleaning')
      ) {
        onSelectRole('service_buyer');
        pushDoraMessage({
          text: `Switched to Services (${serviceBookingsCount} active/past booking${serviceBookingsCount === 1 ? '' : 's'}). Follow the guided search to find verified nearby specialists.`,
        });
        return;
      }

      if (lower.includes('sign in') || lower.includes('login')) {
        onOpenAuth();
        pushDoraMessage({ text: 'Opened Sign In with Gmail & account options.' });
        return;
      }

      // 4. Route through Python ML + Java AI Universal Assistant (bundles, symptoms, services, BM25 ranking)
      try {
        const aiRes = await askDoraUniversalAssistant(clean, {
          userRole,
          storefrontSection,
          availableProductsCount: activeDbProducts.length,
          bagCount,
          ordersCount,
        });
        const aiProducts: Product[] = Array.isArray(aiRes.recommendedProducts) && aiRes.recommendedProducts.length > 0
          ? aiRes.recommendedProducts
          : (() => {
              const tokens = lower.split(/\s+/).filter((t) => t.length >= 2 && !['find', 'search', 'show', 'buy', 'want', 'need', 'under', 'below'].includes(t));
              return activeDbProducts.filter((p) => {
                const hay = `${p.title} ${p.brand} ${p.category} ${p.subCategory} ${p.description} ${p.storeName}`.toLowerCase();
                return tokens.length > 0 && tokens.some((tok) => hay.includes(tok));
              }).slice(0, 4);
            })();

        const actionBtns: DoraActionButton[] = [];
        if (aiProducts.length > 1) {
          actionBtns.push({
            label: `Add All ${aiProducts.length} to Bag & Checkout`,
            run: () => {
              void (async () => {
                for (const p of aiProducts) {
                  await onQuickAddProduct(p, getFirstInStockSize(p));
                }
                if (aiRes.targetSection) {
                  onSelectStorefrontSection(aiRes.targetSection as StorefrontSection);
                }
                onOpenBag();
                onNotify(`DORA added ${aiProducts.length} items to your bag!`);
              })();
            },
          });
        }
        if (aiRes.intent === 'open_service' || aiRes.targetRole === 'service_buyer') {
          onSelectRole('service_buyer');
          actionBtns.push({
            label: `Find ${aiRes.serviceCategory || 'Nearby Service'} Pros`,
            run: () => onSelectRole('service_buyer'),
          });
        } else if (
          aiRes.targetSection &&
          ['marketplace', 'groceries', 'pharmacy', 'food'].includes(aiRes.targetSection)
        ) {
          actionBtns.push({
            label: `Open ${
              aiRes.targetSection === 'groceries'
                ? 'Groceries & Kirana'
                : aiRes.targetSection === 'pharmacy'
                  ? 'Health & Pharmacy'
                  : aiRes.targetSection === 'food'
                    ? 'Food & Dining'
                    : 'Marketplace'
            }`,
            run: () => onSelectStorefrontSection(aiRes.targetSection as StorefrontSection),
          });
        }
        if (aiRes.classification?.category === 'Health & Wellness') {
          actionBtns.push({
            label: 'Upload Prescription',
            run: () => onOpenAttachmentOrder('medicines'),
          });
        } else if (aiRes.classification?.category === 'Groceries & Essentials') {
          actionBtns.push({
            label: 'Upload Kirana List',
            run: () => onOpenAttachmentOrder('kirana'),
          });
        }

        const badge = aiRes.classification
          ? `${aiRes.classification.category} · ${Math.round(aiRes.classification.confidence * 100)}% match${aiRes.trainedByPython ? ' · Python ML' : ''}`
          : undefined;

        pushDoraMessage({
          text: aiRes.reply,
          badgeText: badge,
          matchedProducts: aiProducts.slice(0, 4),
          bundleTotal: aiRes.bundleTotal,
          bundleSavings: aiRes.bundleSavings,
          actions: actionBtns.length > 0 ? actionBtns : [
            { label: 'Browse Marketplace', run: () => onSelectStorefrontSection('marketplace') },
            { label: 'Find Services', run: () => onSelectRole('service_buyer') },
          ],
        });
        return;
      } catch {
        // Offline / fallback smart search below
      }

      const fallbackTokens = lower.split(/\s+/).filter((t) => t.length >= 2 && !['find', 'search', 'show', 'buy', 'want', 'need', 'under', 'below'].includes(t));
      const matched = activeDbProducts.filter((p) => {
        const hay = `${p.title} ${p.brand} ${p.category} ${p.subCategory} ${p.description} ${p.storeName}`.toLowerCase();
        return fallbackTokens.length > 0 && fallbackTokens.some((tok) => hay.includes(tok));
      });
      const budgetMatch = lower.match(/\b(?:under|below|max|within|rs\.?|₹)\s*(\d{2,6})\b/);
      const maxPrice = budgetMatch ? Number(budgetMatch[1]) : null;
      const budgetFiltered =
        maxPrice !== null ? matched.filter((p) => p.price <= maxPrice) : matched;

      if (budgetFiltered.length > 0) {
        pushDoraMessage({
          text: `DORA found ${budgetFiltered.length} available database item${budgetFiltered.length === 1 ? '' : 's'} matching "${clean}":`,
          matchedProducts: budgetFiltered.slice(0, 4),
        });
        return;
      }

      let replyText = '';
      try {
        const smartRes = await runPythonSmartSearch({ query: clean, mode: 'product' });
        replyText = `${smartRes.summary}. Currently ${activeDbProducts.length} stocked item${activeDbProducts.length === 1 ? '' : 's'} live in DB.`;
      } catch {
        replyText = `I checked the live database (${activeDbProducts.length} stocked products available right now). Use any quick task below or ask me to open Groceries & Kirana, Health & Pharmacy, Services, Orders, Seller Hub, or Service Supplier tools.`;
      }

      pushDoraMessage({
        text: replyText,
        actions: [
          { label: 'Browse Marketplace', run: () => onSelectStorefrontSection('marketplace') },
          { label: 'Find Services', run: () => onSelectRole('service_buyer') },
          { label: 'Upload Prescription', run: () => onOpenAttachmentOrder('medicines') },
        ],
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleRunCommand(input);
  };

  const quickTasks: { label: string; icon: typeof Sparkles; onClick: () => void }[] = [
    {
      label: 'Marketplace',
      icon: LayoutGrid,
      onClick: () => onSelectStorefrontSection('marketplace'),
    },
    {
      label: 'Groceries & Kirana',
      icon: ShoppingBasket,
      onClick: () => onSelectStorefrontSection('groceries'),
    },
    {
      label: 'Health & Pharmacy',
      icon: HeartPulse,
      onClick: () => onSelectStorefrontSection('pharmacy'),
    },
    {
      label: 'Food & Dining',
      icon: UtensilsCrossed,
      onClick: () => onSelectStorefrontSection('food'),
    },
    {
      label: 'Upload Kirana List',
      icon: ShoppingBasket,
      onClick: () => onOpenAttachmentOrder('kirana'),
    },
    {
      label: 'Upload Prescription',
      icon: HeartPulse,
      onClick: () => onOpenAttachmentOrder('medicines'),
    },
    {
      label: 'Services',
      icon: Sparkles,
      onClick: () => onSelectRole('service_buyer'),
    },
    {
      label: 'Sale Products',
      icon: Store,
      onClick: () => onSelectRole('seller'),
    },
    {
      label: 'Sale Services',
      icon: Wrench,
      onClick: () => onSelectRole('service_supplier'),
    },
    {
      label: 'Track Orders',
      icon: Package,
      onClick: () => onOpenView('orders'),
    },
    {
      label: `Bag (${bagCount})`,
      icon: ShoppingBag,
      onClick: onOpenBag,
    },
    {
      label: 'Wishlist',
      icon: Heart,
      onClick: () => (isSignedIn ? onOpenWishlist() : onOpenAuth()),
    },
    {
      label: 'Support Desk',
      icon: LifeBuoy,
      onClick: () => onOpenView('support'),
    },
  ];

  return (
    <>
      {/* Floating DORA Launcher Button */}
      <motion.button
        type="button"
        onClick={() => setOpen((v) => !v)}
        whileHover={{ y: -2, scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        aria-label="Open DORA Agentic Helper"
        className="fixed bottom-[calc(4.4rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-3 sm:right-5 z-30 h-10 sm:h-12 px-3 sm:px-4 rounded-full bg-[#171514] hover:bg-[#9E1B32] text-white shadow-xl border border-white/15 inline-flex items-center gap-2 transition-colors cursor-pointer"
      >
        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E8D5B0] opacity-75" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E8D5B0]" />
        </span>
        <Bot className="w-4 h-4 text-[#E8D5B0]" />
        <div className="text-left leading-none">
          <span className="block text-xs font-bold tracking-wider">DORA</span>
          <span className="block text-[9px] text-white/75 tracking-wide">Agentic Helper</span>
        </div>
      </motion.button>

      {/* DORA Interactive Work Panel */}
      <AnimatePresence>
        {open && (
          <motion.section
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            aria-label="DORA Agentic Helper Panel"
            className="fixed bottom-[calc(7.6rem+env(safe-area-inset-bottom,0px))] md:bottom-20 right-3 sm:right-5 left-3 sm:left-auto z-50 sm:w-[min(410px,calc(100vw-2.5rem))] max-h-[64dvh] sm:max-h-[78dvh] flex flex-col bg-white border border-[#DCD5CA] rounded-2xl shadow-2xl overflow-hidden overscroll-contain"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-[#171514] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9E1B32] to-[#C92A49] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#E8D5B0]">
                    DORA · Agentic Helper
                  </p>
                  <p className="text-[11px] text-white/80 truncate">
                    One assistant for shopping, services, selling &amp; tracking
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close DORA Helper"
                className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1-Tap Quick Work Buttons */}
            <div className="px-3.5 py-2.5 bg-[#FAF9F7] border-b border-[#EFECE6]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#787168] mb-2">
                Quick App Actions
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto no-scrollbar">
                {quickTasks.map((task) => {
                  const Icon = task.icon;
                  return (
                    <button
                      key={task.label}
                      type="button"
                      onClick={() => {
                        task.onClick();
                        onNotify(`DORA opened ${task.label}.`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#E4DDD2] hover:border-[#9E1B32] hover:text-[#9E1B32] text-[11px] font-medium text-[#171514] inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{task.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Conversation & Action Feed */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAF9F7]/60 min-h-[200px]">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-[#171514] text-white'
                        : 'bg-white border border-[#E7E3DC] text-[#171514] shadow-2xs'
                    }`}
                  >
                    {m.sender === 'dora' && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#9E1B32]">
                          DORA · Agentic Helper
                        </p>
                        {m.badgeText && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FAF6F0] border border-[#E7E3DC] text-[9px] font-mono text-[#5C564E]">
                            {m.badgeText}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>

                    {typeof m.bundleTotal === 'number' && m.bundleTotal > 0 && (
                      <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-medium text-[#047857] flex items-center justify-between">
                        <span>AI Basket Total: {formatINR(m.bundleTotal)}</span>
                        {typeof m.bundleSavings === 'number' && m.bundleSavings > 0 && (
                          <span>Save {formatINR(m.bundleSavings)}</span>
                        )}
                      </div>
                    )}

                    {m.matchedProducts && m.matchedProducts.length > 0 && (
                      <div className="mt-2.5 space-y-2 border-t border-[#F2EFE9] pt-2">
                        {m.matchedProducts.map((prod) => {
                          const defaultSize = getFirstInStockSize(prod);
                          return (
                            <div
                              key={prod.productId}
                              className="p-2 rounded-lg bg-[#FAF9F7] border border-[#E7E3DC] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onSelectProduct(prod)}
                                  className="text-left font-semibold text-[#171514] hover:text-[#9E1B32] truncate block w-full cursor-pointer"
                                >
                                  {prod.title}
                                </button>
                                <p className="text-[10px] text-[#6A625A]">
                                  {formatINR(prod.price)} · {prod.stock} in DB
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void onQuickAddProduct(prod, defaultSize)}
                                className="px-2.5 py-1 rounded-md bg-[#171514] hover:bg-[#9E1B32] text-white text-[10px] font-semibold shrink-0 cursor-pointer"
                              >
                                + Bag
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {m.actions && m.actions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.actions.map((act) => (
                          <button
                            key={act.label}
                            type="button"
                            onClick={act.run}
                            className="px-2.5 py-1 rounded-md bg-[#FAF9F7] border border-[#DCD5CA] hover:border-[#9E1B32] text-[11px] font-semibold text-[#171514] cursor-pointer"
                          >
                            {act.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {busy && (
                <div className="flex items-start">
                  <div className="bg-white border border-[#E7E3DC] rounded-xl px-3 py-2 text-xs text-[#57524C] inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9E1B32]" />
                    <span>DORA is working on it...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Command Input Bar + Q&A / Suggestion / Feedback Mode + Smart AI Prompts */}
            <div className="bg-white border-t border-[#E7E3DC]">
              <div className="px-3 pt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'ask', label: 'Ask Question' },
                      { id: 'suggestion', label: '+ Suggestion' },
                      { id: 'feedback', label: '★ Feedback' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setInputMode(m.id)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                        inputMode === m.id
                          ? 'bg-[#9E1B32] text-white'
                          : 'bg-[#FAF6F0] text-[#57524C] hover:text-[#171514]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <span className="text-[9px] text-[#6A625A] font-mono">Trains DORA Python ML</span>
              </div>
              <div className="px-3 pt-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  'Plan veg meal under 500',
                  'I have fever & headache',
                  'Best kurta under 2000',
                  'Fix AC not cooling today',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRunCommand(sample)}
                    className="px-2 py-0.5 rounded-full bg-[#FAF6F0] border border-[#E4DDD2] hover:border-[#9E1B32] text-[10px] font-medium text-[#4A453F] hover:text-[#9E1B32] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    ✨ {sample}
                  </button>
                ))}
              </div>
              <form
                onSubmit={handleSubmit}
                className="p-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    inputMode === 'suggestion'
                      ? 'Share a feature or product suggestion (trains Python ML)...'
                      : inputMode === 'feedback'
                        ? 'Share feedback about delivery, quality, or app...'
                        : 'Ask DORA anything: plan meals, find meds, build cart, book pros...'
                  }
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#DCD5CA] text-xs text-[#171514] focus:outline-none focus:border-[#171514]"
                />
                <button
                  type="submit"
                  disabled={busy || !input.trim()}
                  aria-label="Send task to DORA"
                  className="h-10 px-3.5 rounded-xl bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{inputMode === 'ask' ? 'Ask' : 'Train'}</span>
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
