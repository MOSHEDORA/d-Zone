import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  BookOpen,
  Car,
  Check,
  CheckCircle2,
  Eye,
  Heart,
  Home,
  Laptop,
  MapPin,
  MessageCircle,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Sofa,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { subscribeRealtimeTopic, type User } from '../lib/firebase';
import {
  bumpClassifiedAd,
  CLASSIFIED_CATEGORIES,
  CLASSIFIED_CONDITIONS,
  deleteClassifiedAd,
  fetchClassifiedDetail,
  fetchClassifiedFavorites,
  fetchClassifiedListings,
  fetchClassifiedStats,
  fetchClassifiedThreads,
  fetchMyAds,
  fetchMyPurchases,
  fetchThreadMessages,
  formatRelativeTime,
  respondClassifiedOffer,
  sendClassifiedMessage,
  toggleClassifiedFavorite,
  updateClassifiedStatus,
  type ClassifiedListing,
  type ClassifiedMessage,
  type ClassifiedStats,
  type ClassifiedThread,
} from '../lib/classifiedsClient';
import { formatINR } from '../lib/format';
import type { UserProfile } from '../types';
import { ClassifiedDetailModal } from './ClassifiedDetailModal';
import { ClassifiedImage } from './ClassifiedImage';
import { ClassifiedPostWizard } from './ClassifiedPostWizard';

type ClassifiedTab = 'browse' | 'post' | 'chats' | 'my_ads' | 'saved';

interface ClassifiedsViewProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
  onUnreadCountChange?: (count: number) => void;
}

const CATEGORY_ICON_MAP: Record<string, typeof Smartphone> = {
  'Cars & Bikes': Car,
  'Mobiles & Tablets': Smartphone,
  'Electronics & Appliances': Laptop,
  'Furniture & Home': Sofa,
  'Fashion & Accessories': Shirt,
  'Books & Sports': BookOpen,
  'Rentals & Property': Home,
  Others: Package,
};

const QUICK_REPLIES = [
  'Is this still available?',
  'What is your best final price?',
  'Can I inspect it today?',
  'Where exactly is the pickup location?',
];

export function ClassifiedsView({
  firebaseUser,
  userProfile,
  onOpenAuth,
  onNotify,
  onUnreadCountChange,
}: ClassifiedsViewProps) {
  const [tab, setTab] = useState<ClassifiedTab>('browse');
  const [stats, setStats] = useState<ClassifiedStats | null>(null);
  const [listings, setListings] = useState<ClassifiedListing[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('All');
  const [city, setCity] = useState('All');
  const [condition, setCondition] = useState('All');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [negotiableOnly, setNegotiableOnly] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [showFilters, setShowFilters] = useState(false);

  // Modals / Edit
  const [selectedAd, setSelectedAd] = useState<ClassifiedListing | null>(null);
  const [editingAd, setEditingAd] = useState<ClassifiedListing | null>(null);

  // Auth-scoped data
  const [myAds, setMyAds] = useState<ClassifiedListing[]>([]);
  const [myPurchases, setMyPurchases] = useState<ClassifiedListing[]>([]);
  const [savedAds, setSavedAds] = useState<ClassifiedListing[]>([]);
  const [threads, setThreads] = useState<ClassifiedThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ClassifiedMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [offerInput, setOfferInput] = useState('');
  const [showChatOffer, setShowChatOffer] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);

  // Mark sold modal state
  const [soldTarget, setSoldTarget] = useState<ClassifiedListing | null>(null);
  const [soldPriceInput, setSoldPriceInput] = useState('');
  const [soldBuyerName, setSoldBuyerName] = useState('');
  const [soldBuyerId, setSoldBuyerId] = useState('');

  const uid = firebaseUser?.uid || null;
  const userName = userProfile?.displayName || firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || 'Member';

  const loadBrowse = useCallback(async () => {
    setLoading(true);
    try {
      const [s, ads] = await Promise.all([
        fetchClassifiedStats(),
        fetchClassifiedListings({
          q,
          category,
          city,
          condition,
          minPrice,
          maxPrice,
          negotiable: negotiableOnly,
          freeOnly,
          sort,
        }),
      ]);
      setStats(s);
      setListings(ads);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load pre-owned listings.');
    } finally {
      setLoading(false);
    }
  }, [q, category, city, condition, minPrice, maxPrice, negotiableOnly, freeOnly, sort, onNotify]);

  const loadPrivateData = useCallback(async () => {
    if (!uid) {
      setMyAds([]);
      setMyPurchases([]);
      setSavedAds([]);
      setThreads([]);
      onUnreadCountChange?.(0);
      return;
    }
    try {
      const [mine, buys, favs, thr] = await Promise.all([
        fetchMyAds(),
        fetchMyPurchases(),
        fetchClassifiedFavorites(),
        fetchClassifiedThreads(),
      ]);
      setMyAds(mine);
      setMyPurchases(buys);
      setSavedAds(favs);
      setThreads(thr);
      const unread = thr.reduce((acc, t) => acc + t.unreadCount + t.pendingOffers, 0);
      onUnreadCountChange?.(unread);
    } catch {
      // ignore transient auth refresh
    }
  }, [uid, onUnreadCountChange]);

  const loadMessages = useCallback(async (threadId: string) => {
    try {
      const msgs = await fetchThreadMessages(threadId);
      setMessages(msgs);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadBrowse();
  }, [loadBrowse]);

  useEffect(() => {
    void loadPrivateData();
  }, [loadPrivateData]);

  useEffect(() => {
    if (activeThreadId && uid) {
      void loadMessages(activeThreadId);
    }
  }, [activeThreadId, uid, loadMessages]);

  useEffect(() => {
    return subscribeRealtimeTopic(
      ['classifieds'],
      () => {
        void loadBrowse();
        if (uid) {
          void loadPrivateData();
          if (activeThreadId) void loadMessages(activeThreadId);
        }
      },
      15000
    );
  }, [loadBrowse, loadPrivateData, loadMessages, uid, activeThreadId]);

  const totalUnread = useMemo(
    () => threads.reduce((acc, t) => acc + t.unreadCount + t.pendingOffers, 0),
    [threads]
  );

  const activeThread = useMemo(
    () => threads.find((t) => t.threadId === activeThreadId) || null,
    [threads, activeThreadId]
  );

  const handleOpenListing = async (ad: ClassifiedListing) => {
    setSelectedAd(ad);
    try {
      const fresh = await fetchClassifiedDetail(ad.listingId, true);
      setSelectedAd(fresh);
      setListings((prev) => prev.map((x) => (x.listingId === fresh.listingId ? fresh : x)));
    } catch {
      // keep existing snapshot
    }
  };

  const handleToggleFavorite = async (ad: ClassifiedListing) => {
    if (!uid) {
      onOpenAuth();
      return;
    }
    try {
      const res = await toggleClassifiedFavorite(ad.listingId);
      setListings((prev) =>
        prev.map((x) =>
          x.listingId === ad.listingId
            ? { ...x, isFavorited: res.favorited, favoritesCount: res.favoritesCount }
            : x
        )
      );
      if (selectedAd?.listingId === ad.listingId) {
        setSelectedAd((prev) =>
          prev ? { ...prev, isFavorited: res.favorited, favoritesCount: res.favoritesCount } : null
        );
      }
      onNotify(res.favorited ? 'Saved to your favourites.' : 'Removed from favourites.');
      void loadPrivateData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save listing.');
    }
  };

  const handleOpenChatForListing = async (ad: ClassifiedListing) => {
    if (!uid) {
      onOpenAuth();
      return;
    }
    setSelectedAd(null);
    const tid = `${ad.listingId}__${uid}`;
    setTab('chats');
    await loadPrivateData();
    const existing = threads.find((t) => t.listingId === ad.listingId && t.buyerId === uid);
    if (existing) {
      setActiveThreadId(existing.threadId);
    } else {
      // Send initial greeting or create empty thread preview
      try {
        await sendClassifiedMessage(ad.listingId, {
          senderName: userName,
          messageType: 'text',
          text: `Hi ${ad.sellerName}, is "${ad.title}" still available?`,
        });
        await loadPrivateData();
        setActiveThreadId(tid);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Could not open chat.');
      }
    }
  };

  const handleSendChat = async (textOverride?: string) => {
    if (!activeThread || !uid) return;
    const text = (textOverride ?? chatInput).trim();
    if (!text) return;
    setSendingMsg(true);
    try {
      await sendClassifiedMessage(activeThread.listingId, {
        buyerId: activeThread.buyerId,
        buyerName: activeThread.buyerName,
        senderName: userName,
        messageType: 'text',
        text,
      });
      setChatInput('');
      await Promise.all([loadMessages(activeThread.threadId), loadPrivateData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSendChatOffer = async () => {
    if (!activeThread || !uid) return;
    const amt = Number(offerInput);
    if (!Number.isFinite(amt) || amt < 0) {
      onNotify('Enter a valid offer amount.');
      return;
    }
    setSendingMsg(true);
    try {
      await sendClassifiedMessage(activeThread.listingId, {
        buyerId: activeThread.buyerId,
        buyerName: activeThread.buyerName,
        senderName: userName,
        messageType: 'offer',
        offerAmount: amt,
        text: `I offer ${formatINR(amt)} for this item.`,
      });
      setOfferInput('');
      setShowChatOffer(false);
      await Promise.all([loadMessages(activeThread.threadId), loadPrivateData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not send offer.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleOfferAction = async (
    msg: ClassifiedMessage,
    action: 'accept' | 'decline' | 'counter',
    counterAmount?: number
  ) => {
    try {
      await respondClassifiedOffer(msg.messageId, {
        action,
        counterAmount,
        reserveListing: action === 'accept',
      });
      onNotify(
        action === 'accept'
          ? 'Offer accepted & ad reserved!'
          : action === 'decline'
            ? 'Offer declined.'
            : 'Counter offer sent.'
      );
      if (activeThreadId) await loadMessages(activeThreadId);
      await Promise.all([loadPrivateData(), loadBrowse()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update offer.');
    }
  };

  const handleQuickStatus = async (ad: ClassifiedListing, status: 'active' | 'reserved' | 'sold' | 'paused') => {
    if (status === 'sold') {
      setSoldTarget(ad);
      setSoldPriceInput(String(ad.price));
      setSoldBuyerName(ad.buyerName || '');
      setSoldBuyerId(ad.buyerId || '');
      return;
    }
    try {
      await updateClassifiedStatus(ad.listingId, { status });
      onNotify(`Ad marked as ${status}.`);
      setSelectedAd(null);
      await Promise.all([loadPrivateData(), loadBrowse()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update ad.');
    }
  };

  const confirmMarkSold = async () => {
    if (!soldTarget) return;
    try {
      await updateClassifiedStatus(soldTarget.listingId, {
        status: 'sold',
        soldPrice: Number(soldPriceInput) || soldTarget.price,
        buyerName: soldBuyerName.trim() || undefined,
        buyerId: soldBuyerId.trim() || undefined,
      });
      onNotify('Congratulations! Ad marked as sold.');
      setSoldTarget(null);
      setSelectedAd(null);
      await Promise.all([loadPrivateData(), loadBrowse()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to mark ad as sold.');
    }
  };

  const handleBump = async (ad: ClassifiedListing) => {
    try {
      await bumpClassifiedAd(ad.listingId);
      onNotify('Ad bumped back to the top of Browse!');
      await Promise.all([loadPrivateData(), loadBrowse()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to bump ad.');
    }
  };

  const handleDelete = async (ad: ClassifiedListing) => {
    if (!window.confirm(`Remove "${ad.title}" permanently?`)) return;
    try {
      await deleteClassifiedAd(ad.listingId);
      onNotify('Ad deleted.');
      await Promise.all([loadPrivateData(), loadBrowse()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete ad.');
    }
  };

  const requireAuthTab = (target: ClassifiedTab) => {
    if (!uid) {
      onOpenAuth();
      onNotify('Sign in to post ads, chat with sellers, and manage deals.');
      return;
    }
    setEditingAd(null);
    setTab(target);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 pb-24 md:pb-12">
      {/* Dedicated D-Zone ReUse Hero Tile */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#134E4A] text-white p-5 sm:p-8 shadow-md relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-teal-300/15 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-[11px] font-semibold tracking-wide">
              <Tag className="w-3.5 h-3.5" />
              <span>Pre-Owned Local Market · Separate from Main Store Cart</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight text-white">
              Buy &amp; Sell Pre-Owned Nearby
            </h1>
            <p className="text-sm text-teal-50/90 max-w-xl leading-relaxed">
              Post free ads for mobiles, bikes, laptops, furniture, books &amp; giveaways. Chat directly with buyers, negotiate offers, reserve items, and close deals face-to-face — zero commission.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => requireAuthTab('post')}
              className="h-12 px-6 rounded-xl bg-white text-[#0F766E] hover:bg-teal-50 font-bold text-sm inline-flex items-center gap-2 shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Sell Something Free
            </button>
            <button
              type="button"
              onClick={() => requireAuthTab('chats')}
              className="h-12 px-5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" /> Chats &amp; Offers
              {totalUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#171514] text-[10px] font-bold">
                  {totalUnread}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Live Stats Strip */}
        <div className="relative mt-6 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.activeAds ?? listings.length}</p>
            <p className="text-[11px] text-teal-100">Active Pre-Owned Ads</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.reservedAds ?? 0}</p>
            <p className="text-[11px] text-teal-100">Reserved Deals</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.soldDeals ?? 0}</p>
            <p className="text-[11px] text-teal-100">Completed Local Sales</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.citiesCount ?? 0}</p>
            <p className="text-[11px] text-teal-100">Cities Covered</p>
          </div>
        </div>
      </section>

      {/* Isolated Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'browse' as const, label: 'Browse Ads', icon: Search, count: 0 },
          { id: 'post' as const, label: editingAd ? 'Edit Ad' : 'Post Free Ad', icon: Plus, count: 0 },
          { id: 'chats' as const, label: 'Chats & Offers', icon: MessageCircle, count: totalUnread },
          { id: 'my_ads' as const, label: 'My Ads & Deals', icon: Package, count: myAds.length },
          { id: 'saved' as const, label: 'Saved Ads', icon: Heart, count: savedAds.length },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'browse') {
                  setEditingAd(null);
                  setTab('browse');
                } else {
                  requireAuthTab(item.id);
                }
              }}
              className={`h-10 px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                  : 'bg-white text-[#3F3A34] border-[#E5DED3] hover:border-[#0F766E]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.count > 0 && (
                <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                  active ? 'bg-white text-[#0F766E]' : 'bg-teal-100 text-[#0F766E]'
                }`}>
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* BROWSE TAB */}
      {tab === 'browse' && (
        <div className="space-y-5">
          {/* Category Tiles */}
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
            <button
              type="button"
              onClick={() => setCategory('All')}
              className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                category === 'All'
                  ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                  : 'bg-white text-[#3F3A34] border-[#E5DED3] hover:border-[#0F766E]'
              }`}
            >
              <Sparkles className="w-4 h-4 mx-auto mb-1" />
              <span className="text-[11px] font-semibold block truncate">All Ads</span>
            </button>
            {CLASSIFIED_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICON_MAP[cat] || Package;
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                      : 'bg-white text-[#3F3A34] border-[#E5DED3] hover:border-[#0F766E]'
                  }`}
                >
                  <Icon className="w-4 h-4 mx-auto mb-1" />
                  <span className="text-[11px] font-semibold block truncate">
                    {cat.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#E5DED3] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8B8379] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search used phones, bikes, laptops, sofas, books..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#DDD6CB] bg-[#FAF9F7] text-sm focus:outline-none focus:bg-white focus:border-[#0F766E]"
                />
              </div>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="h-11 px-3 rounded-xl border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold text-[#171514]"
              >
                <option value="All">All Cities</option>
                {(stats?.cities || []).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="h-11 px-3 rounded-xl border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold text-[#171514]"
              >
                <option value="newest">Newest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="popular">Most Viewed</option>
              </select>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`h-11 px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  showFilters ? 'bg-[#171514] text-white border-[#171514]' : 'bg-white text-[#171514] border-[#DDD6CB]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" /> Filters
              </button>
            </div>

            {showFilters && (
              <div className="pt-3 border-t border-[#EFEAE1] grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-[#6A625A] mb-1">Condition</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DDD6CB] bg-white text-xs"
                  >
                    <option value="All">Any Condition</option>
                    {CLASSIFIED_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6A625A] mb-1">Min Price (₹)</label>
                  <input
                    type="number"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DDD6CB] bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6A625A] mb-1">Max Price (₹)</label>
                  <input
                    type="number"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Any"
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DDD6CB] bg-white text-xs font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-3 pb-1">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F3A34] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={negotiableOnly}
                      onChange={(e) => setNegotiableOnly(e.target.checked)}
                      className="accent-[#0F766E]"
                    />
                    Negotiable
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F3A34] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={freeOnly}
                      onChange={(e) => setFreeOnly(e.target.checked)}
                      className="accent-[#0F766E]"
                    />
                    Free Only
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQ('');
                    setCategory('All');
                    setCity('All');
                    setCondition('All');
                    setMinPrice('');
                    setMaxPrice('');
                    setNegotiableOnly(false);
                    setFreeOnly(false);
                    setSort('newest');
                  }}
                  className="h-9 px-3 rounded-lg border border-[#DDD6CB] text-xs font-semibold text-[#6A625A] hover:text-[#171514] cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          {/* Results Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-2xl border border-[#E5DED3] bg-white overflow-hidden animate-pulse">
                  <div className="aspect-[4/3] bg-[#EAE4DA]" />
                  <div className="p-4 space-y-2">
                    <div className="h-5 w-1/2 bg-[#EAE4DA] rounded" />
                    <div className="h-4 w-3/4 bg-[#EFEAE1] rounded" />
                    <div className="h-3 w-2/3 bg-[#EFEAE1] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : listings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D0C3] bg-white p-12 text-center space-y-3">
              <Search className="w-8 h-8 mx-auto text-[#8B8379]" />
              <p className="text-base font-bold text-[#171514]">No matching pre-owned ads found</p>
              <p className="text-xs text-[#6A625A]">Try clearing your filters or be the first to post an ad in this category.</p>
              <button
                type="button"
                onClick={() => requireAuthTab('post')}
                className="h-10 px-5 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Post Free Ad
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {listings.map((ad) => (
                <article
                  key={ad.listingId}
                  onClick={() => void handleOpenListing(ad)}
                  className="group bg-white rounded-2xl border border-[#E5DED3] hover:border-[#0F766E] overflow-hidden shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[#F5F2EC] overflow-hidden">
                    <ClassifiedImage
                      src={ad.imageUrl}
                      alt={ad.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      {ad.isFeatured && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#171514] text-[10px] font-bold uppercase tracking-wide shadow-xs">
                          Featured
                        </span>
                      )}
                      {ad.freeGiveaway && (
                        <span className="px-2 py-0.5 rounded-md bg-[#0F766E] text-white text-[10px] font-bold uppercase shadow-xs">
                          Free Giveaway
                        </span>
                      )}
                      {ad.status === 'reserved' && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-bold uppercase shadow-xs">
                          Reserved
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleFavorite(ad);
                      }}
                      aria-label="Save ad"
                      className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 shadow-sm inline-flex items-center justify-center transition-transform active:scale-90 cursor-pointer ${
                        ad.isFavorited ? 'text-rose-500' : 'text-[#57524C] hover:text-rose-500'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${ad.isFavorited ? 'fill-current' : ''}`} />
                    </button>
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold">
                      {ad.conditionGrade}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-lg font-bold font-mono text-[#171514] tabular-nums">
                          {ad.freeGiveaway ? 'FREE' : formatINR(ad.price)}
                        </p>
                        {ad.negotiable && !ad.freeGiveaway && (
                          <span className="text-[10px] font-semibold text-[#0F766E] bg-teal-50 px-1.5 py-0.5 rounded">
                            Negotiable
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-[#2A2623] line-clamp-2 leading-snug">
                        {ad.title}
                      </h3>
                      {(ad.itemAge || ad.hasBill || ad.hasWarranty) && (
                        <p className="text-[11px] text-[#6A625A] truncate">
                          {[ad.itemAge, ad.hasBill ? 'Bill' : '', ad.hasWarranty ? 'Warranty' : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[#F0EAE0] flex items-center justify-between gap-2 text-[11px] text-[#6A625A]">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-[#0F766E] shrink-0" />
                        <span className="truncate">{ad.area ? `${ad.area}, ` : ''}{ad.city}</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        {formatRelativeTime(ad.bumpedAt || ad.createdAt)}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* POST / EDIT AD TAB */}
      {tab === 'post' && uid && (
        <ClassifiedPostWizard
          initialAd={editingAd}
          defaultName={userName}
          defaultCity={userProfile?.city || 'Hyderabad'}
          defaultPhone={userProfile?.phone || ''}
          onCancel={() => {
            setEditingAd(null);
            setTab('browse');
          }}
          onNotify={onNotify}
          onSuccess={async (ad, isEdit) => {
            onNotify(isEdit ? 'Your ad has been updated.' : `"${ad.title}" is now live!`);
            setEditingAd(null);
            setTab('my_ads');
            await Promise.all([loadBrowse(), loadPrivateData()]);
          }}
        />
      )}

      {/* CHATS & OFFERS TAB */}
      {tab === 'chats' && uid && (
        <div className="grid lg:grid-cols-12 gap-4 bg-white rounded-2xl border border-[#E5DED3] overflow-hidden min-h-[540px]">
          {/* Threads List */}
          <div className="lg:col-span-4 border-r border-[#EFEAE1] flex flex-col">
            <div className="px-4 py-3.5 border-b border-[#EFEAE1] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#171514]">Conversations ({threads.length})</h3>
              <button
                type="button"
                onClick={() => void loadPrivateData()}
                className="p-1.5 rounded-lg hover:bg-[#F5F2EC] text-[#6A625A] cursor-pointer"
                aria-label="Refresh chats"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            {threads.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6A625A] my-auto space-y-2">
                <MessageCircle className="w-7 h-7 mx-auto opacity-50" />
                <p className="font-semibold text-[#3F3A34]">No chats yet</p>
                <p>Open any pre-owned listing to chat with the seller or make an offer.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#F1ECE3] overflow-y-auto max-h-[520px]">
                {threads.map((t) => {
                  const selected = t.threadId === activeThreadId;
                  const counterparty = t.myRole === 'seller' ? t.buyerName : t.sellerName;
                  return (
                    <button
                      key={t.threadId}
                      type="button"
                      onClick={() => setActiveThreadId(t.threadId)}
                      className={`w-full p-3.5 flex gap-3 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#F0FDFA]' : 'hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#ECE7DD] shrink-0">
                        <ClassifiedImage src={t.listingImage} alt={t.listingTitle} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#171514] truncate">{counterparty}</p>
                          <span className="text-[10px] text-[#8B8379] shrink-0">{formatRelativeTime(t.lastMessageAt)}</span>
                        </div>
                        <p className="text-[11px] font-medium text-[#0F766E] truncate">{t.listingTitle}</p>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-[11px] text-[#6A625A] truncate">{t.lastMessage}</p>
                          {(t.unreadCount > 0 || t.pendingOffers > 0) && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#0F766E] text-white text-[9px] font-bold shrink-0">
                              {t.unreadCount + t.pendingOffers}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Chat Pane */}
          <div className="lg:col-span-8 flex flex-col">
            {!activeThread ? (
              <div className="p-10 text-center text-xs text-[#6A625A] my-auto space-y-2">
                <MessageCircle className="w-8 h-8 mx-auto opacity-40" />
                <p className="text-sm font-bold text-[#171514]">Select a conversation</p>
                <p>Negotiate prices, accept/counter offers, and finalize pickups here.</p>
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-[#EFEAE1] bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#ECE7DD] shrink-0">
                      <ClassifiedImage src={activeThread.listingImage} alt={activeThread.listingTitle} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#171514] truncate">
                        {activeThread.myRole === 'seller' ? activeThread.buyerName : activeThread.sellerName}
                        <span className="ml-2 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                          {activeThread.myRole === 'seller' ? 'Buyer' : 'Seller'}
                        </span>
                      </p>
                      <p className="text-xs text-[#6A625A] truncate">
                        {activeThread.listingTitle} · <span className="font-mono font-semibold text-[#171514]">{activeThread.listingPrice > 0 ? formatINR(activeThread.listingPrice) : 'FREE'}</span>
                      </p>
                    </div>
                  </div>
                  {activeThread.myRole === 'seller' && activeThread.listingStatus !== 'sold' && (
                    <button
                      type="button"
                      onClick={() => {
                        const match = myAds.find((a) => a.listingId === activeThread.listingId);
                        if (match) {
                          setSoldTarget(match);
                          setSoldPriceInput(String(match.price));
                          setSoldBuyerName(activeThread.buyerName);
                          setSoldBuyerId(activeThread.buyerId);
                        }
                      }}
                      className="h-8 px-3 rounded-lg bg-[#0F766E] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Close Deal (Mark Sold)
                    </button>
                  )}
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FCFBF9] max-h-[380px]">
                  {messages.map((m) => {
                    const isMine = m.senderId === uid;
                    const isOffer = m.messageType === 'offer';
                    const isSystem = m.messageType === 'deal_closed';
                    if (isSystem) {
                      return (
                        <div key={m.messageId} className="text-center">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {m.text}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div key={m.messageId} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                          isOffer
                            ? 'bg-amber-50 border border-amber-300 text-[#171514]'
                            : isMine
                              ? 'bg-[#0F766E] text-white'
                              : 'bg-white border border-[#E5DED3] text-[#171514]'
                        }`}>
                          {isOffer && (
                            <div className="mb-1.5 pb-1.5 border-b border-amber-200 flex items-center justify-between gap-3">
                              <span className="font-bold text-amber-900 inline-flex items-center gap-1">
                                <Tag className="w-3 h-3" /> Offer: {formatINR(m.offerAmount || 0)}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white text-amber-800 border border-amber-200">
                                {m.offerStatus || 'pending'}
                              </span>
                            </div>
                          )}
                          <p className="leading-relaxed">{m.text}</p>
                          <p className={`text-[10px] mt-1 ${isMine && !isOffer ? 'text-teal-100' : 'text-[#8B8379]'}`}>
                            {m.senderName} · {formatRelativeTime(m.createdAt)}
                          </p>
                          {isOffer && m.offerStatus === 'pending' && !isMine && (
                            <div className="flex flex-wrap gap-1.5 mt-2.5">
                              <button
                                type="button"
                                onClick={() => void handleOfferAction(m, 'accept')}
                                className="px-2.5 py-1 rounded-lg bg-[#0F766E] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Accept &amp; Reserve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const counter = window.prompt('Enter your counter offer price (₹):', String(Math.round((m.offerAmount || 0) * 1.1)));
                                  if (counter && Number(counter) >= 0) {
                                    void handleOfferAction(m, 'counter', Number(counter));
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white border border-amber-400 text-amber-900 text-[11px] font-bold cursor-pointer"
                              >
                                Counter
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleOfferAction(m, 'decline')}
                                className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-[11px] font-bold cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick replies & Composer */}
                <div className="p-3 border-t border-[#EFEAE1] bg-white space-y-2">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {QUICK_REPLIES.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => void handleSendChat(qr)}
                        className="px-2.5 py-1 rounded-full border border-[#E5DED3] bg-[#FAF9F7] hover:border-[#0F766E] text-[11px] text-[#3F3A34] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>

                  {showChatOffer && (
                    <div className="flex gap-2 items-center p-2 rounded-xl bg-amber-50 border border-amber-200">
                      <input
                        type="number"
                        value={offerInput}
                        onChange={(e) => setOfferInput(e.target.value)}
                        placeholder="Offer amount in ₹"
                        className="flex-1 h-9 px-3 rounded-lg border border-amber-300 bg-white text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={sendingMsg}
                        onClick={() => void handleSendChatOffer()}
                        className="h-9 px-3 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Send Offer
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2">
                    {activeThread.myRole === 'buyer' && (
                      <button
                        type="button"
                        onClick={() => setShowChatOffer((v) => !v)}
                        className="h-10 px-3 rounded-xl border border-[#0F766E] text-[#0F766E] text-xs font-bold shrink-0 cursor-pointer"
                      >
                        ₹ Offer
                      </button>
                    )}
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendChat();
                        }
                      }}
                      placeholder="Write a message..."
                      className="flex-1 h-10 px-3.5 rounded-xl border border-[#DDD6CB] bg-[#FAF9F7] text-sm focus:outline-none focus:bg-white focus:border-[#0F766E]"
                    />
                    <button
                      type="button"
                      disabled={sendingMsg || !chatInput.trim()}
                      onClick={() => void handleSendChat()}
                      className="h-10 px-4 rounded-xl bg-[#0F766E] text-white inline-flex items-center gap-1.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MY ADS & DEALS TAB */}
      {tab === 'my_ads' && uid && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#171514]">My Posted Ads ({myAds.length})</h2>
              <p className="text-xs text-[#6A625A]">Edit details, bump active ads to top, pause, reserve, or mark sold.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAd(null);
                setTab('post');
              }}
              className="h-10 px-4 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Ad
            </button>
          </div>

          {myAds.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D0C3] bg-white p-10 text-center space-y-2">
              <Package className="w-8 h-8 mx-auto text-[#8B8379]" />
              <p className="text-sm font-bold text-[#171514]">You haven't posted any ads yet</p>
              <p className="text-xs text-[#6A625A]">Sell unused phones, furniture, bikes, or books locally for free.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {myAds.map((ad) => (
                <div key={ad.listingId} className="bg-white rounded-2xl border border-[#E5DED3] p-4 flex flex-col sm:flex-row gap-4">
                  <div className="w-full sm:w-32 h-32 sm:h-28 rounded-xl overflow-hidden bg-[#F1ECE3] shrink-0">
                    <ClassifiedImage src={ad.imageUrl} alt={ad.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase mb-1 ${
                          ad.status === 'sold'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ad.status === 'reserved'
                              ? 'bg-amber-100 text-amber-800'
                              : ad.status === 'paused'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-teal-100 text-[#0F766E]'
                        }`}>
                          {ad.status}
                        </span>
                        <h3 className="text-sm font-bold text-[#171514] truncate">{ad.title}</h3>
                        <p className="text-sm font-mono font-bold text-[#0F766E]">
                          {ad.freeGiveaway ? 'FREE' : formatINR(ad.soldPrice ?? ad.price)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#6A625A]">
                      <span className="inline-flex items-center gap-1"><Eye className="w-3 h-3" /> {ad.viewsCount}</span>
                      <span className="inline-flex items-center gap-1"><Heart className="w-3 h-3" /> {ad.favoritesCount}</span>
                      {ad.buyerName && ad.status === 'sold' && (
                        <span className="text-emerald-700 font-semibold">Sold to {ad.buyerName}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAd(ad);
                          setTab('post');
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#DDD6CB] text-[11px] font-semibold hover:border-[#171514] cursor-pointer"
                      >
                        Edit
                      </button>
                      {ad.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleBump(ad)}
                            className="h-8 px-2.5 rounded-lg border border-teal-300 bg-teal-50 text-[#0F766E] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" /> Bump
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickStatus(ad, 'paused')}
                            className="h-8 px-2.5 rounded-lg border border-[#DDD6CB] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" /> Pause
                          </button>
                        </>
                      )}
                      {ad.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(ad, 'active')}
                          className="h-8 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" /> Resume
                        </button>
                      )}
                      {ad.status !== 'sold' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(ad, 'sold')}
                          className="h-8 px-2.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Mark Sold
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(ad)}
                        className="h-8 px-2.5 rounded-lg border border-red-200 text-red-600 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Buyer Purchases / Closed Deals */}
          {myPurchases.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-[#E5DED3]">
              <h3 className="font-editorial text-xl font-semibold text-[#171514]">
                My Completed Pre-Owned Purchases ({myPurchases.length})
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {myPurchases.map((ad) => (
                  <div key={ad.listingId} className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 flex gap-3">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-white shrink-0">
                      <ClassifiedImage src={ad.imageUrl} alt={ad.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase text-emerald-700">Deal Closed</p>
                      <p className="text-xs font-bold text-[#171514] truncate">{ad.title}</p>
                      <p className="text-sm font-mono font-bold text-[#171514]">
                        {ad.freeGiveaway ? 'FREE' : formatINR(ad.soldPrice ?? ad.price)}
                      </p>
                      <p className="text-[11px] text-[#6A625A]">Seller: {ad.sellerName}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SAVED ADS TAB */}
      {tab === 'saved' && uid && (
        <div className="space-y-4">
          <h2 className="font-editorial text-2xl font-semibold text-[#171514]">Saved Ads ({savedAds.length})</h2>
          {savedAds.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D0C3] bg-white p-10 text-center space-y-2">
              <Heart className="w-8 h-8 mx-auto text-[#8B8379]" />
              <p className="text-sm font-bold text-[#171514]">No saved ads yet</p>
              <p className="text-xs text-[#6A625A]">Tap the heart icon on any listing to track price drops or compare items.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {savedAds.map((ad) => (
                <article
                  key={ad.listingId}
                  onClick={() => void handleOpenListing(ad)}
                  className="bg-white rounded-2xl border border-[#E5DED3] hover:border-[#0F766E] overflow-hidden cursor-pointer"
                >
                  <div className="relative aspect-[4/3] bg-[#F1ECE3]">
                    <ClassifiedImage src={ad.imageUrl} alt={ad.title} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleFavorite(ad);
                      }}
                      className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white text-rose-500 shadow inline-flex items-center justify-center cursor-pointer"
                    >
                      <Heart className="w-4 h-4 fill-current" />
                    </button>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-base font-bold font-mono">{ad.freeGiveaway ? 'FREE' : formatINR(ad.price)}</p>
                    <h3 className="text-xs font-semibold line-clamp-2">{ad.title}</h3>
                    <p className="text-[11px] text-[#6A625A]">{ad.city}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Detail Modal */}
      {selectedAd && (
        <ClassifiedDetailModal
          listing={selectedAd}
          currentUid={uid}
          currentUserName={userName}
          onClose={() => setSelectedAd(null)}
          onToggleFavorite={(ad) => void handleToggleFavorite(ad)}
          onOpenChat={(ad) => void handleOpenChatForListing(ad)}
          onEdit={(ad) => {
            setSelectedAd(null);
            setEditingAd(ad);
            setTab('post');
          }}
          onMarkStatus={(ad, status) => void handleQuickStatus(ad, status)}
          onRequireAuth={onOpenAuth}
          onNotify={onNotify}
        />
      )}

      {/* Close Deal / Mark Sold Modal */}
      {soldTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5DED3] shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-lg font-bold text-[#171514]">Close Deal — Mark as Sold</h3>
            <p className="text-xs text-[#6A625A]">
              Record the final agreed price for <strong>{soldTarget.title}</strong>.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Final Price (₹)</label>
                <input
                  type="number"
                  value={soldPriceInput}
                  onChange={(e) => setSoldPriceInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#DDD6CB] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Buyer Name (Optional)</label>
                <input
                  type="text"
                  value={soldBuyerName}
                  onChange={(e) => setSoldBuyerName(e.target.value)}
                  placeholder="Who bought this item?"
                  className="w-full h-10 px-3 rounded-lg border border-[#DDD6CB] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSoldTarget(null)}
                className="h-9 px-4 rounded-lg border border-[#DDD6CB] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmMarkSold()}
                className="h-9 px-4 rounded-lg bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
              >
                Confirm Sold
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
