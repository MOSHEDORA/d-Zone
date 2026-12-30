import type { User } from '../lib/firebase';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bike,
  Check,
  HeartPulse,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  MessageSquare,
  Navigation,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBasket,
  Star,
  Truck,
  User as UserIcon,
  UtensilsCrossed,
  Wallet,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchDeliveryDispatches,
  fetchOrderCancellations,
  fetchReturnRequests,
  fetchReviews,
  recordOrderCancellation,
} from '../lib/commerceOpsClient';
import { formatINR, formatTimestamp } from '../lib/format';
import { formatAuthError, subscribeRealtimeTopic } from '../lib/firebase';
import { detectBrowserGps, fetchGeoBroadcasts } from '../lib/geoDispatchClient';
import { cancelOrderByBuyer, saveUserProfile } from '../lib/storeService';
import { fetchAssistedOrders } from '../lib/supportClient';
import type {
  AssistedOrderRecord,
  AssistedOrderStatus,
  CustomerReview,
  DeliveryDispatchRecord,
  GeoVendorBroadcast,
  Order,
  OrderCancellationRecord,
  OrderStatus,
  ReturnReplacementRequest,
  ReturnRequestStatus,
  ServiceBooking,
  StorefrontSection,
  UserProfile,
} from '../types';
import { CancelOrderModal } from './CancelOrderModal';
import { GeoBroadcastRadarCard } from './GeoBroadcastRadarCard';
import { GlossySurface, GlossyViewTransition } from './GlossySurface';
import { LiveOrderTrackModal } from './LiveOrderTrackModal';
import { ReturnReplaceModal } from './ReturnReplaceModal';
import { SavedAddressesAndCardsPanel } from './SavedAddressesAndCardsPanel';
import { SmartImage } from './SmartImage';
import { WriteReviewModal } from './WriteReviewModal';
import {
  AnimatedDeliveryTimeline,
  AnimatedRiderBanner,
  AnimatedStatusBadge,
} from './DeliveryStatusMotion';
import {
  readPersistedWorkspaceTab,
  writePersistedWorkspaceTab,
} from '../lib/sessionState';

interface BuyerAccountViewProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  orders: Order[];
  serviceBookings?: ServiceBooking[];
  activeSection?: StorefrontSection;
  requestedTab?: 'orders' | 'returns' | 'profile';
  requestedTabNonce?: number;
  onBackToShop?: () => void;
  onOpenServices?: () => void;
  onOpenAuth: () => void;
  onOpenRolePicker: () => void;
  onSwitchAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (message: string) => void;
  onReorderOrder?: (order: Order) => Promise<void>;
  onReviewPosted?: () => void;
}

const TIMELINE_STEPS: OrderStatus[] = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];

const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Pending with Seller — Waiting to Confirm',
  confirmed: 'Seller is Packing Your Order',
  packed: 'Packed · Delivery Boy Needs to Pick Up',
  shipped: 'With Delivery Boy · Out for Delivery',
  delivered: 'Delivered to You',
  returning_to_seller: 'Cancelled · Delivery Boy Returning to Seller',
  returned_to_seller: 'Returned to Seller · Closing Soon',
  cancelled: 'Cancelled & Closed',
};

const ASSISTED_TIMELINE_STEPS: AssistedOrderStatus[] = [
  'placed',
  'confirmed',
  'packed',
  'out_for_delivery',
  'delivered',
];

const ASSISTED_STATUS_LABELS: Record<AssistedOrderStatus, string> = {
  placed: 'Placed by Support',
  confirmed: 'Confirmed',
  packed: 'Packed',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const RETURN_STATUS_LABELS: Record<ReturnRequestStatus, string> = {
  requested: 'Requested · Awaiting Seller Review',
  approved: 'Approved by Seller',
  pickup_scheduled: 'Pickup Scheduled with Delivery Boy',
  picked_up: 'Picked Up by Delivery Boy',
  returning_to_seller: 'Delivery Boy Returning Item to Seller',
  returned_to_seller: 'Returned to Seller · Awaiting Seller Refund Close',
  replacement_packed: 'Replacement Packed · With Delivery Boy',
  replacement_out_for_delivery: 'Replacement Out for Delivery',
  completed: 'Closed & Refunded / Completed',
  rejected: 'Declined',
};

function formatIsoDate(iso?: string | null): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Just now';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function resolveEffectiveOrderStatus(
  order: Order,
  dispatch?: DeliveryDispatchRecord
): OrderStatus {
  if (order.status === 'cancelled' || order.status === 'delivered') return order.status;
  if (!dispatch) return order.status;
  if (dispatch.stage === 'closed_cancelled') return 'cancelled';
  if (dispatch.stage === 'returned_to_seller') return 'returned_to_seller';
  if (dispatch.stage === 'returning_to_seller') return 'returning_to_seller';
  if (dispatch.stage === 'delivered') return 'delivered';
  if (
    dispatch.stage === 'taken' ||
    dispatch.stage === 'handed_to_hub' ||
    dispatch.stage === 'in_transit_hub' ||
    dispatch.stage === 'at_dest_hub' ||
    dispatch.stage === 'hub_out_for_delivery'
  ) {
    return 'shipped';
  }
  return order.status;
}

function resolveOrderVerticalKey(orderNumber?: string): 'kirana' | 'food' | 'medicines' | 'others' {
  const num = (orderNumber || '').trim().toUpperCase();
  if (num.startsWith('KRN-')) return 'kirana';
  if (num.startsWith('FOD-')) return 'food';
  if (num.startsWith('MED-')) return 'medicines';
  return 'others';
}

type OrderVerticalFilter = 'all' | 'kirana' | 'food' | 'medicines' | 'services' | 'others';

function sectionToOrderVerticalFilter(section?: StorefrontSection): OrderVerticalFilter {
  if (section === 'groceries') return 'kirana';
  if (section === 'food') return 'food';
  if (section === 'pharmacy') return 'medicines';
  if (section === 'marketplace') return 'others';
  return 'all';
}

export function BuyerAccountView({
  firebaseUser,
  userProfile,
  orders,
  serviceBookings = [],
  activeSection = 'marketplace',
  requestedTab,
  requestedTabNonce,
  onBackToShop,
  onOpenServices,
  onOpenAuth,
  onOpenRolePicker,
  onSwitchAccount,
  onSignOut,
  onNotify,
  onReorderOrder,
  onReviewPosted,
}: BuyerAccountViewProps) {
  const [activeTab, setActiveTab] = useState<'orders' | 'returns' | 'profile'>(() => {
    if (requestedTab) return requestedTab;
    const saved = readPersistedWorkspaceTab('buyerAccountTab');
    if (saved === 'orders' || saved === 'returns' || saved === 'profile') {
      return saved;
    }
    return 'orders';
  });
  const [orderVerticalFilter, setOrderVerticalFilter] = useState<OrderVerticalFilter>(() =>
    sectionToOrderVerticalFilter(activeSection)
  );

  useEffect(() => {
    if (requestedTab && requestedTabNonce) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, requestedTabNonce]);

  useEffect(() => {
    setOrderVerticalFilter(sectionToOrderVerticalFilter(activeSection));
  }, [activeSection]);
  useEffect(() => {
    writePersistedWorkspaceTab('buyerAccountTab', activeTab);
  }, [activeTab]);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [locatingProfileGps, setLocatingProfileGps] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);

  // Synced backend operational records
  const [assistedOrders, setAssistedOrders] = useState<AssistedOrderRecord[]>([]);
  const [dispatches, setDispatches] = useState<DeliveryDispatchRecord[]>([]);
  const [cancellations, setCancellations] = useState<OrderCancellationRecord[]>([]);
  const [myReviews, setMyReviews] = useState<CustomerReview[]>([]);
  const [returnRequests, setReturnRequests] = useState<ReturnReplacementRequest[]>([]);
  const [orderBroadcasts, setOrderBroadcasts] = useState<GeoVendorBroadcast[]>([]);
  const [loadingSynced, setLoadingSynced] = useState(false);

  // Active Modals
  const [trackingOrderRef, setTrackingOrderRef] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    orderNumber: string;
    productId: string;
    productTitle: string;
    sellerId: string;
    storeName: string;
    orderOutcome: 'delivered' | 'cancelled';
    recordedCancelReason?: string;
  } | null>(null);
  const [returnTarget, setReturnTarget] = useState<{
    orderSource: 'marketplace' | 'assisted';
    orderId: string;
    orderNumber: string;
    productId: string;
    productTitle: string;
    productImage: string;
    size: string;
    quantity: number;
    refundAmount: number;
    sellerId: string;
    storeName: string;
    buyerName: string;
    buyerPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingPostalCode: string;
  } | null>(null);

  const loadSyncedData = useCallback(async () => {
    if (!firebaseUser) {
      setAssistedOrders([]);
      setDispatches([]);
      setCancellations([]);
      setMyReviews([]);
      setReturnRequests([]);
      return;
    }
    setLoadingSynced(true);
    try {
      const [assisted, disp, cancels, revs, rets, geoBcasts] = await Promise.all([
        fetchAssistedOrders('mine').catch(() => [] as AssistedOrderRecord[]),
        fetchDeliveryDispatches('buyer').catch(() => [] as DeliveryDispatchRecord[]),
        fetchOrderCancellations('buyer').catch(() => [] as OrderCancellationRecord[]),
        fetchReviews({ buyerId: firebaseUser.uid }).catch(() => [] as CustomerReview[]),
        fetchReturnRequests('buyer').catch(() => [] as ReturnReplacementRequest[]),
        fetchGeoBroadcasts('buyer', 'order').catch(() => [] as GeoVendorBroadcast[]),
      ]);
      setAssistedOrders(assisted);
      setDispatches(disp);
      setCancellations(cancels);
      setMyReviews(revs);
      setReturnRequests(rets);
      setOrderBroadcasts(geoBcasts);
    } finally {
      setLoadingSynced(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadSyncedData();
    if (!firebaseUser) return;
    return subscribeRealtimeTopic(['orders', 'delivery', 'returns'], () => {
      void loadSyncedData();
    }, 10000);
  }, [firebaseUser, loadSyncedData]);

  // Poll live expanding-radius order broadcasts every 6s while any order is still searching nearby vendors
  const hasSearchingOrderBroadcast = orderBroadcasts.some((b) => b.status === 'searching');
  useEffect(() => {
    if (!firebaseUser || !hasSearchingOrderBroadcast) return;
    const timer = window.setInterval(() => {
      void fetchGeoBroadcasts('buyer', 'order')
        .then((list) => setOrderBroadcasts(list))
        .catch(() => {});
    }, 6000);
    return () => window.clearInterval(timer);
  }, [firebaseUser, hasSearchingOrderBroadcast]);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName);
      setPhone(userProfile.phone);
      setAddressLine(userProfile.addressLine);
      setCity(userProfile.city);
      setPostalCode(userProfile.postalCode);
    } else if (firebaseUser) {
      setDisplayName(firebaseUser.displayName || '');
    }
  }, [userProfile, firebaseUser]);

  const dispatchByOrderId = useMemo(() => {
    const map: Record<string, DeliveryDispatchRecord> = {};
    for (const d of dispatches) {
      if (d.sourceType === 'marketplace') {
        map[d.orderId] = d;
      }
    }
    return map;
  }, [dispatches]);

  const cancellationByOrderId = useMemo(() => {
    const map: Record<string, OrderCancellationRecord> = {};
    for (const c of cancellations) {
      map[c.orderId] = c;
    }
    return map;
  }, [cancellations]);

  const reviewByOrderId = useMemo(() => {
    const map: Record<string, CustomerReview> = {};
    for (const r of myReviews) {
      map[r.orderId] = r;
    }
    return map;
  }, [myReviews]);

  const returnByOrderId = useMemo(() => {
    const map: Record<string, ReturnReplacementRequest> = {};
    for (const r of returnRequests) {
      if (!map[r.orderId]) {
        map[r.orderId] = r;
      }
    }
    return map;
  }, [returnRequests]);

  const broadcastByOrderId = useMemo(() => {
    const map: Record<string, GeoVendorBroadcast> = {};
    for (const b of orderBroadcasts) {
      map[b.referenceId] = b;
    }
    return map;
  }, [orderBroadcasts]);

  if (!firebaseUser) {
    return (
      <main className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 text-center">
        <GlossySurface className="max-w-md mx-auto bg-white border border-[#E7E3DC] p-7 sm:p-10">
          <Package className="w-10 h-10 text-[#9E1B32] mx-auto mb-4 stroke-[1.4]" />
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#171514] mb-3">
            Track orders across every device
          </h1>
          <p className="text-sm text-[#57524C] leading-relaxed mb-6">
            Sign in with Google to view live Delivery Boy updates, write verified reviews, request
            refunds or replacements, and sync your shopping history.
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={onOpenAuth}
            className="gloss-btn w-full sm:w-auto px-7 min-h-[46px] bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium cursor-pointer"
          >
            Sign In / Register
          </motion.button>
        </GlossySurface>
      </main>
    );
  }

  const handleSwitchBuyerAccount = async () => {
    setSwitchingAccount(true);
    try {
      await onSwitchAccount();
    } finally {
      setSwitchingAccount(false);
    }
  };

  const handleConfirmBuyerCancel = async (reasonCategory: string, reasonDetail: string) => {
    if (!cancelTarget) return;
    setSubmittingCancel(true);
    try {
      const savedCancel = await recordOrderCancellation({
        orderId: cancelTarget.orderId,
        orderNumber: cancelTarget.orderNumber,
        productId: cancelTarget.productId,
        productTitle: cancelTarget.productTitle,
        sellerId: cancelTarget.sellerId,
        storeName: cancelTarget.storeName,
        buyerId: cancelTarget.buyerId,
        buyerName: cancelTarget.buyerName,
        cancelledBy: 'buyer',
        reasonCategory,
        reasonDetail,
      });
      await cancelOrderByBuyer(cancelTarget.orderId);
      setCancellations((prev) => [savedCancel, ...prev.filter((c) => c.orderId !== cancelTarget.orderId)]);
      const wasWithRider = cancelTarget.status === 'packed' || cancelTarget.status === 'shipped';
      onNotify(
        wasWithRider
          ? `Order ${cancelTarget.orderNumber} cancelled. Delivery Boy will take the parcel back to Seller to close.`
          : `Order ${cancelTarget.orderNumber} cancelled. Reason recorded.`
      );
      setCancelTarget(null);
      void loadSyncedData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveUserProfile({
        uid: firebaseUser.uid,
        displayName,
        email:
          firebaseUser.email ||
          firebaseUser.providerData?.find((p) => p?.email)?.email ||
          userProfile?.email ||
          `member-${firebaseUser.uid.slice(0, 8)}@dzone.in`,
        phone,
        addressLine,
        city,
        postalCode,
        accountMode: userProfile?.accountMode || 'buyer',
        isNew: !userProfile,
      });
      onNotify('Profile & delivery address saved.');
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDetectProfileGps = async () => {
    setLocatingProfileGps(true);
    try {
      const loc = await detectBrowserGps();
      if (loc.city) setCity(loc.city);
      if (loc.postalCode) setPostalCode(loc.postalCode);
      if (loc.areaName && !addressLine.trim()) setAddressLine(loc.areaName);
      onNotify(
        `Detected location: ${[loc.city, loc.postalCode].filter(Boolean).join(' · ') || 'GPS pinned'}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to detect GPS location.');
    } finally {
      setLocatingProfileGps(false);
    }
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 sm:pb-6 mb-7 sm:mb-8 border-b border-[#E7E3DC]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#6A625A] mb-1 truncate">
            Buyer Account · {firebaseUser.email}
          </p>
          <h1 className="text-2xl sm:text-4xl font-semibold text-[#171514] truncate">
            {userProfile?.displayName || firebaseUser.displayName || 'Your Account'}
          </h1>
          <p className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FFFBEB] border border-[#FDE68A] text-xs font-medium text-[#92400E]">
            <Wallet className="w-3.5 h-3.5 text-[#D97706]" />
            <span>
              D-Zone Rewards Balance:{' '}
              <strong className="font-mono">{userProfile?.loyaltyPoints ?? 50} pts</strong> (Worth{' '}
              {formatINR(userProfile?.loyaltyPoints ?? 50)})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onOpenRolePicker}
            className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 text-xs sm:text-sm font-medium bg-[#171514] text-white hover:bg-[#9E1B32] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
            <span>Switch Role</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={switchingAccount}
            onClick={() => void handleSwitchBuyerAccount()}
            className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 text-xs sm:text-sm font-medium bg-white border border-[#DCD5CA] text-[#171514] hover:border-[#171514] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>{switchingAccount ? 'Switching...' : 'Switch Account'}</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void onSignOut()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-[#57524C] hover:text-[#9E1B32] border border-[#E7E3DC] bg-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </motion.button>
        </div>
      </div>

      {/* Glossy Spring Tabs */}
      <div className="flex items-center justify-between gap-3 mb-7 sm:mb-8">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            {
              id: 'orders' as const,
              label: `My Orders (${orders.length + assistedOrders.length + serviceBookings.length})`,
              icon: Package,
            },
            {
              id: 'returns' as const,
              label: `Refunds & Replacements (${returnRequests.length})`,
              icon: RotateCcw,
            },
            { id: 'profile' as const, label: 'Profile & Delivery Address', icon: UserIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'bg-[#F2EFE9] text-[#4A453F] hover:text-[#171514]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="buyer-tab-gloss"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[#171514]"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10 tabular-nums">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>

        {activeTab !== 'profile' && (
          <div className="flex items-center gap-2 shrink-0">
            {onBackToShop && (
              <button
                type="button"
                onClick={onBackToShop}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium cursor-pointer"
              >
                <span>Back to Store</span>
              </button>
            )}
            <button
              type="button"
              disabled={loadingSynced}
              onClick={() => void loadSyncedData()}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 border border-[#DCD5CA] bg-white text-xs font-medium text-[#57524C] hover:text-[#171514] hover:border-[#171514] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSynced ? 'animate-spin' : ''}`} />
              <span>Sync Live Status</span>
            </button>
          </div>
        )}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'orders' ? (
          <GlossyViewTransition key="buyer-orders-tab" sweep={false}>
            {orders.length === 0 && assistedOrders.length === 0 && serviceBookings.length === 0 ? (
              <div className="bg-white border border-[#E7E3DC] py-14 sm:py-16 px-6 text-center">
                <Package className="w-10 h-10 text-[#C5BCB0] mx-auto mb-3 stroke-[1.4]" />
                <h2 className="text-2xl font-semibold text-[#171514] mb-2">No orders placed yet</h2>
                <p className="text-sm text-[#6A625A]">
                  Kirana, Food, Medicines, Services, and Marketplace orders appear here with live
                  route tracking, reviews, and refund/replacement actions.
                </p>
              </div>
            ) : (() => {
              const verticalCounts = {
                all: orders.length + assistedOrders.length + serviceBookings.length,
                kirana:
                  orders.filter((o) => resolveOrderVerticalKey(o.orderNumber) === 'kirana').length +
                  assistedOrders.filter((a) => a.desk === 'kirana').length,
                food: orders.filter((o) => resolveOrderVerticalKey(o.orderNumber) === 'food').length,
                medicines:
                  orders.filter((o) => resolveOrderVerticalKey(o.orderNumber) === 'medicines').length +
                  assistedOrders.filter((a) => a.desk === 'medicines').length,
                services: serviceBookings.length,
                others: orders.filter((o) => resolveOrderVerticalKey(o.orderNumber) === 'others').length,
              };

              const visibleAssistedOrders = assistedOrders.filter((a) => {
                if (orderVerticalFilter === 'all') return true;
                return orderVerticalFilter === a.desk;
              });

              const visibleStoreOrders = orders.filter((o) => {
                if (orderVerticalFilter === 'all') return true;
                return resolveOrderVerticalKey(o.orderNumber) === orderVerticalFilter;
              });

              const visibleServiceBookings =
                orderVerticalFilter === 'all' || orderVerticalFilter === 'services'
                  ? serviceBookings
                  : [];

              return (
              <div className="space-y-4 sm:space-y-5">
                {/* Separate Medicine, Food, Kirana, Service & Marketplace Order Tabs */}
                <div className="bg-white border border-[#E7E3DC] p-3 flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Orders', count: verticalCounts.all, icon: Package },
                      { id: 'kirana', label: 'Kirana (KRN-)', count: verticalCounts.kirana, icon: ShoppingBasket },
                      { id: 'food', label: 'Food (FOD-)', count: verticalCounts.food, icon: UtensilsCrossed },
                      { id: 'medicines', label: 'Medicines (MED-)', count: verticalCounts.medicines, icon: HeartPulse },
                      { id: 'services', label: 'Services (SRV-)', count: verticalCounts.services, icon: Wrench },
                      { id: 'others', label: 'Marketplace (MKT-)', count: verticalCounts.others, icon: Package },
                    ] as const
                  ).map((vTab) => {
                    const VIcon = vTab.icon;
                    const isActive = orderVerticalFilter === vTab.id;
                    return (
                      <button
                        key={vTab.id}
                        type="button"
                        onClick={() => setOrderVerticalFilter(vTab.id)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#171514] border-[#171514] text-white'
                            : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                        }`}
                      >
                        <VIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{vTab.label}</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono ${
                            isActive ? 'bg-white/20 text-white' : 'bg-white border border-[#E7E3DC]'
                          }`}
                        >
                          {vTab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {visibleAssistedOrders.length === 0 &&
                  visibleStoreOrders.length === 0 &&
                  visibleServiceBookings.length === 0 && (
                    <div className="bg-white border border-[#E7E3DC] p-8 text-center text-xs text-[#6A625A]">
                      No orders in this category yet.
                    </div>
                  )}

                {visibleServiceBookings.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#1D4ED8]">
                      Home &amp; Local Service Bookings ({visibleServiceBookings.length})
                    </p>
                    {visibleServiceBookings.map((sb) => (
                      <GlossySurface key={sb.bookingId} className="bg-white border border-[#E7E3DC] p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#F2EFE9] text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#1D4ED8]">
                              {sb.bookingNumber || sb.bookingId}
                            </span>
                            <span>·</span>
                            <span className="font-medium text-[#171514]">{sb.category}</span>
                            <span>·</span>
                            <span className="text-[#6A625A]">{sb.scheduledDate} · {sb.scheduledSlot}</span>
                          </div>
                          <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] uppercase">
                            {sb.status}
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="text-sm font-semibold text-[#171514]">{sb.serviceTitle}</p>
                            <p className="text-[#6A625A] mt-0.5 inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#9E1B32]" />
                              {sb.serviceAddress}, {sb.city} {sb.postalCode}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-base font-semibold font-mono text-[#171514]">
                              {formatINR(sb.price)}
                            </span>
                            {onOpenServices && (
                              <button
                                type="button"
                                onClick={onOpenServices}
                                className="min-h-[36px] px-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium cursor-pointer"
                              >
                                Track in Services Hub
                              </button>
                            )}
                          </div>
                        </div>
                      </GlossySurface>
                    ))}
                  </div>
                )}

                {visibleAssistedOrders.length > 0 && (
                  <div className="space-y-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9E1B32]">
                      Medicine &amp; Kirana Desk Orders ({visibleAssistedOrders.length})
                    </p>

                    {visibleAssistedOrders.map((aOrder, index) => {
                      const stepIdx = ASSISTED_TIMELINE_STEPS.indexOf(aOrder.status);
                      const isCancelled = aOrder.status === 'cancelled';
                      const isMedicine = aOrder.desk === 'medicines';
                      const activeReturn = returnByOrderId[aOrder.orderId];

                      return (
                        <motion.div
                          key={aOrder.orderId}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.2) }}
                        >
                          <GlossySurface className="bg-white border border-[#E7E3DC] p-4 sm:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 pb-4 mb-4 border-b border-[#F2EFE9] text-xs text-[#6A625A]">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="font-mono font-semibold text-[#171514]">
                                  {aOrder.orderNumber}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-[#9E1B32] font-medium">
                                  {isMedicine ? (
                                    <HeartPulse className="w-3.5 h-3.5" />
                                  ) : (
                                    <ShoppingBasket className="w-3.5 h-3.5" />
                                  )}
                                  {isMedicine
                                    ? 'Pharmacy & Medicines Desk'
                                    : 'Kirana & Groceries Desk'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>Placed {formatIsoDate(aOrder.createdAt)}</span>
                                <span aria-hidden="true">·</span>
                                <span>Payment: {aOrder.paymentMethod}</span>
                                {aOrder.trackingCode && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-mono text-[#171514]">
                                      <Truck className="w-3.5 h-3.5 text-[#9E1B32]" />
                                      Ref: {aOrder.trackingCode}
                                    </span>
                                  </>
                                )}
                              </div>
                              <AnimatedStatusBadge
                                status={aOrder.status}
                                label={ASSISTED_STATUS_LABELS[aOrder.status]}
                                iconMode={aOrder.status === 'out_for_delivery' ? 'truck' : 'package'}
                              />
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                              <div className="flex-1 min-w-0 space-y-2.5">
                                <div className="divide-y divide-[#F2EFE9] border border-[#EFECE6] bg-[#FAF9F7]">
                                  {aOrder.items.map((item, i) => (
                                    <div
                                      key={item.itemId || `${aOrder.orderId}-item-${i}`}
                                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <span className="font-medium text-[#171514]">
                                          {item.title}
                                        </span>
                                        {item.brandOrPack && (
                                          <span className="text-[#6A625A]">
                                            {' '}
                                            · {item.brandOrPack}
                                          </span>
                                        )}
                                        <span className="text-[#6A625A]">
                                          {' '}
                                          × {item.quantity}
                                        </span>
                                      </div>
                                      <span className="font-mono tabular-nums text-[#171514] shrink-0">
                                        {formatINR(item.lineTotal)}
                                      </span>
                                    </div>
                                  ))}
                                </div>

                                <p className="text-xs text-[#6A625A] leading-relaxed">
                                  Deliver to: {aOrder.customerName} ({aOrder.customerPhone}),{' '}
                                  {aOrder.shippingAddress}, {aOrder.shippingCity}{' '}
                                  {aOrder.shippingPostalCode}
                                </p>
                                <p className="text-[11px] text-[#8A8178]">
                                  Confirmed &amp; placed by {aOrder.placedByName} · Ticket{' '}
                                  <span className="font-mono">{aOrder.ticketNumber}</span>
                                  {aOrder.fulfillmentNotes ? ` · ${aOrder.fulfillmentNotes}` : ''}
                                </p>

                                {!isCancelled &&
                                  (broadcastByOrderId[aOrder.orderId] ||
                                    broadcastByOrderId[aOrder.ticketId]) && (
                                    <div className="pt-2">
                                      <GeoBroadcastRadarCard
                                        broadcast={
                                          broadcastByOrderId[aOrder.orderId] ||
                                          broadcastByOrderId[aOrder.ticketId]
                                        }
                                        onUpdated={(updated) =>
                                          setOrderBroadcasts((prev) =>
                                            prev.map((b) =>
                                              b.broadcastId === updated.broadcastId ? updated : b
                                            )
                                          )
                                        }
                                        onNotify={onNotify}
                                      />
                                    </div>
                                  )}
                              </div>

                              <div className="sm:text-right shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F4F0EA] space-y-2">
                                <div>
                                  <p className="text-[11px] text-[#6A625A]">
                                    Subtotal {formatINR(aOrder.subtotal)}
                                    {aOrder.deliveryFee > 0
                                      ? ` + Delivery ${formatINR(aOrder.deliveryFee)}`
                                      : ' · Free Delivery'}
                                  </p>
                                  <p className="text-base font-semibold font-mono tabular-nums text-[#171514] mt-0.5">
                                    {formatINR(aOrder.totalAmount)}
                                  </p>
                                </div>

                                {aOrder.status === 'delivered' && !activeReturn && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReturnTarget({
                                        orderSource: 'assisted',
                                        orderId: aOrder.orderId,
                                        orderNumber: aOrder.orderNumber,
                                        productId: aOrder.items[0]?.productId || aOrder.orderId,
                                        productTitle:
                                          aOrder.items.length === 1
                                            ? aOrder.items[0].title
                                            : `${aOrder.items[0]?.title || 'Order'} + ${aOrder.items.length - 1} items`,
                                        productImage: '',
                                        size: 'Standard',
                                        quantity: aOrder.items.reduce((s, it) => s + it.quantity, 0),
                                        refundAmount: aOrder.totalAmount,
                                        sellerId: `desk_${aOrder.desk}`,
                                        storeName: isMedicine
                                          ? 'D-Zone Pharmacy Desk'
                                          : 'D-Zone Kirana & Groceries Desk',
                                        buyerName: aOrder.customerName,
                                        buyerPhone: aOrder.customerPhone,
                                        shippingAddress: aOrder.shippingAddress,
                                        shippingCity: aOrder.shippingCity,
                                        shippingPostalCode: aOrder.shippingPostalCode,
                                      })
                                    }
                                    className="min-h-[36px] px-3 border border-[#DCD5CA] hover:border-[#171514] text-xs font-medium text-[#171514] inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Refund / Replace</span>
                                  </button>
                                )}

                                {!isCancelled && (
                                  <button
                                    type="button"
                                    onClick={() => setTrackingOrderRef(aOrder.orderId)}
                                    className="min-h-[36px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Navigation className="w-3.5 h-3.5" />
                                    <span>Track Live Path</span>
                                  </button>
                                )}

                                {activeReturn && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('returns')}
                                    className="text-xs font-medium text-[#9E1B32] hover:underline cursor-pointer"
                                  >
                                    {activeReturn.requestNumber} ·{' '}
                                    {RETURN_STATUS_LABELS[activeReturn.status]}
                                  </button>
                                )}
                              </div>
                            </div>

                            {!isCancelled && (
                              <AnimatedDeliveryTimeline
                                steps={ASSISTED_TIMELINE_STEPS.map((st) => ({
                                  key: st,
                                  label: ASSISTED_STATUS_LABELS[st],
                                }))}
                                activeIndex={stepIdx}
                                completed={aOrder.status === 'delivered'}
                                className="mt-5 pt-4 border-t border-[#F4F0EA]"
                              />
                            )}
                          </GlossySurface>
                        </motion.div>
                      );
                    })}
                  </div>
                )}

                {visibleStoreOrders.length > 0 && (visibleAssistedOrders.length > 0 || visibleServiceBookings.length > 0) && (
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6A625A] pt-2">
                    Storefront &amp; Hyperlocal Orders ({visibleStoreOrders.length})
                  </p>
                )}

                {visibleStoreOrders.map((order, index) => {
                  const dispatch = dispatchByOrderId[order.orderId];
                  const effectiveStatus = resolveEffectiveOrderStatus(order, dispatch);
                  const stepIdx = TIMELINE_STEPS.indexOf(effectiveStatus);
                  const isCancelled = effectiveStatus === 'cancelled';
                  const isDelivered = effectiveStatus === 'delivered';
                  const cancelRecord = cancellationByOrderId[order.orderId];
                  const existingReview = reviewByOrderId[order.orderId];
                  const activeReturn = returnByOrderId[order.orderId];
                  const effectiveTracking = dispatch?.trackingCode || order.trackingCode;

                  return (
                    <motion.div
                      key={order.orderId}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.2) }}
                    >
                      <GlossySurface className="bg-white border border-[#E7E3DC] p-4 sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 pb-4 mb-4 sm:mb-5 border-b border-[#F2EFE9] text-xs text-[#6A625A]">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-mono font-semibold text-[#171514]">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Placed {formatTimestamp(order.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>Payment: {order.paymentMethod}</span>
                            {effectiveTracking && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-mono text-[#171514]">
                                  <Truck className="w-3.5 h-3.5 text-[#9E1B32]" />
                                  Ref: {effectiveTracking}
                                </span>
                              </>
                            )}
                          </div>
                          <AnimatedStatusBadge
                            status={effectiveStatus}
                            label={STATUS_LABELS[effectiveStatus]}
                            iconMode={
                              effectiveStatus === 'shipped'
                                ? 'truck'
                                : effectiveStatus === 'packed'
                                  ? 'package'
                                  : 'clock'
                            }
                          />
                        </div>

                        {!isCancelled && !isDelivered && broadcastByOrderId[order.orderId] && (
                          <div className="mb-4">
                            <GeoBroadcastRadarCard
                              broadcast={broadcastByOrderId[order.orderId]}
                              onUpdated={(updated) =>
                                setOrderBroadcasts((prev) =>
                                  prev.map((b) =>
                                    b.broadcastId === updated.broadcastId ? updated : b
                                  )
                                )
                              }
                              onNotify={onNotify}
                            />
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
                          <div className="w-20 h-26 bg-[#F4F0EA] shrink-0 overflow-hidden">
                            <SmartImage
                              src={order.productImage}
                              alt={order.productTitle}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="text-base font-semibold text-[#171514]">
                                  {order.productTitle}
                                </h3>
                                <p className="text-xs text-[#6A625A] mt-1">
                                  Sold by {order.storeName} · Option {order.size} · Qty{' '}
                                  {order.quantity}
                                </p>
                                <p className="text-xs text-[#6A625A] mt-1 leading-relaxed">
                                  Deliver to: {order.buyerName}, {order.shippingAddress},{' '}
                                  {order.shippingCity} {order.shippingPostalCode}
                                </p>
                                {(order.deliverySla || dispatch?.deliverySla || order.deliverySlot) && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    {(order.deliverySla || dispatch?.deliverySla) && (
                                      <span
                                        className={`inline-block px-2 py-0.5 text-[11px] font-semibold border ${
                                          order.sameDayDelivery || dispatch?.sameDayDelivery
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                            : 'bg-[#F5F2EC] text-[#4A453F] border-[#E4DDD2]'
                                        }`}
                                      >
                                        {dispatch?.deliverySla || order.deliverySla}
                                      </span>
                                    )}
                                    {order.deliverySlot && (
                                      <span className="inline-block px-2 py-0.5 text-[11px] font-medium bg-[#FAF9F7] text-[#171514] border border-[#E7E3DC]">
                                        Slot: {order.deliverySlot}
                                      </span>
                                    )}
                                    {order.couponCode && (
                                      <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] font-mono">
                                        {order.couponCode} (-{formatINR(order.couponDiscount || 0)})
                                      </span>
                                    )}
                                    {(order.loyaltyPointsEarned ?? 0) > 0 && (
                                      <span className="inline-block px-2 py-0.5 text-[11px] font-medium bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                                        +{order.loyaltyPointsEarned} Rewards pts
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Explicit Status / Pending-With Banner on every order card */}
                                {!isCancelled && !dispatch && (
                                  <div
                                    className={`mt-2 px-3 py-2 text-xs border ${
                                      effectiveStatus === 'delivered'
                                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                                        : effectiveStatus === 'confirmed'
                                          ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
                                          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                    }`}
                                  >
                                    <p className="font-semibold">
                                      {effectiveStatus === 'placed'
                                        ? `Pending with Seller (${order.storeName}) — waiting to confirm`
                                        : effectiveStatus === 'confirmed'
                                          ? `Seller (${order.storeName}) is packing your order`
                                          : effectiveStatus === 'packed'
                                            ? `Packed at ${order.storeName} · Delivery boy needs to pick up`
                                            : effectiveStatus === 'shipped'
                                              ? 'With delivery boy · Out for delivery'
                                              : effectiveStatus === 'delivered'
                                                ? 'Delivered to you'
                                                : STATUS_LABELS[effectiveStatus]}
                                    </p>
                                  </div>
                                )}

                                {/* Live Animated Delivery Boy & Courier Hub Handover Updates */}
                                {dispatch && (
                                  <AnimatedRiderBanner
                                    stage={dispatch.stage}
                                    riderName={
                                      dispatch.courierPartner
                                        ? `${dispatch.courierPartner} Hub (${dispatch.courierTrackingId || dispatch.trackingCode})`
                                        : dispatch.deliveryBoyName
                                    }
                                    note={dispatch.deliveryNote}
                                    stageText={
                                      dispatch.stage === 'ready_for_pickup'
                                        ? dispatch.deliveryMode === 'intercity_hub'
                                          ? `Packed · Intercity (${dispatch.pickupCity} → ${dispatch.shippingCity}) awaiting rider → hub handover`
                                          : 'Packed & awaiting rider pickup'
                                        : dispatch.stage === 'picked'
                                          ? dispatch.deliveryMode === 'intercity_hub'
                                            ? `Picked by rider (${dispatch.pickupCity}) · Going to Courier Hub`
                                            : `Picked from seller (${formatIsoDate(dispatch.pickedAt)})`
                                          : dispatch.stage === 'handed_to_hub'
                                            ? `At ${dispatch.courierPartner || 'Courier'} Origin Hub (${dispatch.hubName || dispatch.pickupCity})`
                                            : dispatch.stage === 'in_transit_hub'
                                              ? `In Intercity Transit via ${dispatch.courierPartner || 'Courier'} (${dispatch.pickupCity} → ${dispatch.shippingCity})`
                                              : dispatch.stage === 'at_dest_hub'
                                                ? `Arrived at ${dispatch.shippingCity} Destination Hub (${dispatch.courierPartner || 'Courier'})`
                                                : dispatch.stage === 'hub_out_for_delivery'
                                                  ? `${dispatch.courierPartner || 'Hub'} agent out for delivery in ${dispatch.shippingCity}`
                                                  : dispatch.stage === 'taken'
                                                    ? `Taken for delivery (${formatIsoDate(dispatch.takenAt)})`
                                                    : dispatch.stage === 'returning_to_seller'
                                                      ? 'Cancelled · Returning parcel back to Seller'
                                                      : dispatch.stage === 'returned_to_seller'
                                                        ? 'Returned to Seller · Seller verifying & closing'
                                                        : dispatch.stage === 'closed_cancelled'
                                                          ? 'Cancelled & Closed by Seller'
                                                          : dispatch.courierPartner
                                                            ? `Delivered by ${dispatch.courierPartner} Hub (${formatIsoDate(dispatch.deliveredAt)})`
                                                            : `Delivered by Delivery Boy (${formatIsoDate(dispatch.deliveredAt)})`
                                    }
                                  />
                                )}

                                {/* Recorded Cancellation Reason */}
                                {isCancelled && cancelRecord && (
                                  <div className="mt-2.5 bg-[#FAF6F0] border border-[#E7E3DC] px-3 py-2 text-xs text-[#4A453F]">
                                    <span className="font-semibold text-[#DC2626]">
                                      Cancelled by{' '}
                                      {cancelRecord.cancelledBy === 'seller' ? 'Seller' : 'Buyer'}:
                                    </span>{' '}
                                    {cancelRecord.reasonCategory} — {cancelRecord.reasonDetail}
                                  </div>
                                )}
                              </div>

                              <div className="flex sm:flex-col items-start sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F4F0EA] shrink-0">
                                <p className="text-base font-semibold font-mono tabular-nums text-[#171514]">
                                  {formatINR(order.totalAmount)}
                                </p>

                                <div className="flex flex-wrap items-center sm:justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setDetailOrder(order)}
                                    className="min-h-[36px] px-3 border border-[#DCD5CA] hover:border-[#171514] text-[#171514] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Package className="w-3.5 h-3.5" />
                                    <span>View Details</span>
                                  </button>
                                  {!isCancelled && (
                                    <button
                                      type="button"
                                      onClick={() => setTrackingOrderRef(order.orderId)}
                                      className="min-h-[36px] px-3 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <Navigation className="w-3.5 h-3.5" />
                                      <span>Track Live Path</span>
                                    </button>
                                  )}

                                  {onReorderOrder && (
                                    <button
                                      type="button"
                                      onClick={() => void onReorderOrder(order)}
                                      className="min-h-[36px] px-3 border border-[#171514] text-[#171514] hover:bg-[#171514] hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                      <span>Reorder</span>
                                    </button>
                                  )}

                                  {(effectiveStatus === 'placed' ||
                                    effectiveStatus === 'confirmed' ||
                                    effectiveStatus === 'packed' ||
                                    effectiveStatus === 'shipped') && (
                                    <button
                                      type="button"
                                      onClick={() => setCancelTarget(order)}
                                      className="min-h-[36px] px-3 border border-[#DCD5CA] hover:border-[#DC2626] inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] cursor-pointer"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Cancel Order</span>
                                    </button>
                                  )}

                                  {(isDelivered || isCancelled) && !existingReview && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReviewTarget({
                                          orderId: order.orderId,
                                          orderNumber: order.orderNumber,
                                          productId: order.productId,
                                          productTitle: order.productTitle,
                                          sellerId: order.sellerId,
                                          storeName: order.storeName,
                                          orderOutcome: isCancelled ? 'cancelled' : 'delivered',
                                          recordedCancelReason: cancelRecord
                                            ? `${cancelRecord.reasonCategory}: ${cancelRecord.reasonDetail}`
                                            : undefined,
                                        })
                                      }
                                      className="min-h-[36px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <Star className="w-3.5 h-3.5" />
                                      <span>Write Review</span>
                                    </button>
                                  )}

                                  {isDelivered && !activeReturn && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReturnTarget({
                                          orderSource: 'marketplace',
                                          orderId: order.orderId,
                                          orderNumber: order.orderNumber,
                                          productId: order.productId,
                                          productTitle: order.productTitle,
                                          productImage: order.productImage,
                                          size: order.size,
                                          quantity: order.quantity,
                                          refundAmount: order.totalAmount,
                                          sellerId: order.sellerId,
                                          storeName: order.storeName,
                                          buyerName: order.buyerName,
                                          buyerPhone: order.buyerPhone,
                                          shippingAddress: order.shippingAddress,
                                          shippingCity: order.shippingCity,
                                          shippingPostalCode: order.shippingPostalCode,
                                        })
                                      }
                                      className="min-h-[36px] px-3 border border-[#171514] text-[#171514] hover:bg-[#171514] hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                      <span>Refund / Replace</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Active Refund/Replacement Summary */}
                            {activeReturn && (
                              <div className="mt-3 bg-[#FAF9F7] border border-[#E7E3DC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div>
                                  <span className="font-mono font-semibold text-[#171514]">
                                    {activeReturn.requestNumber}
                                  </span>{' '}
                                  ·{' '}
                                  <span className="capitalize font-medium text-[#9E1B32]">
                                    {activeReturn.type} Order
                                  </span>{' '}
                                  · {RETURN_STATUS_LABELS[activeReturn.status]}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('returns')}
                                  className="text-[#9E1B32] font-medium hover:underline cursor-pointer"
                                >
                                  Track Request →
                                </button>
                              </div>
                            )}

                            {/* Submitted Review + Auto-Reply Comment Preview */}
                            {existingReview && (
                              <div className="mt-3 bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-2 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#171514]">
                                    <MessageSquare className="w-3.5 h-3.5 text-[#9E1B32]" />
                                    Your Review ·{' '}
                                    <span className="text-[#D97706] font-mono tabular-nums">
                                      {'★'.repeat(existingReview.rating)}
                                      {'☆'.repeat(5 - existingReview.rating)} ({existingReview.rating}
                                      /5)
                                    </span>
                                  </span>
                                  <span className="text-[11px] text-[#6A625A]">
                                    {formatIsoDate(existingReview.createdAt)}
                                  </span>
                                </div>
                                <p className="text-[#4A453F] leading-relaxed">
                                  <strong className="text-[#171514]">{existingReview.title}:</strong>{' '}
                                  {existingReview.comment}
                                </p>
                                {existingReview.comments.length > 0 && (
                                  <div className="pt-2 border-t border-[#EFECE6] space-y-1.5">
                                    {existingReview.comments.map((cmt) => (
                                      <div
                                        key={cmt.commentId}
                                        className="bg-white border border-[#EAE5DD] px-3 py-2 text-xs"
                                      >
                                        <p className="font-semibold text-[#171514]">
                                          {cmt.authorName}
                                          {cmt.isAutoReply && (
                                            <span className="text-[#9E1B32] font-medium">
                                              {' '}
                                              · Auto-Reply from Cancellation Reason
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-[#4A453F] mt-0.5 leading-relaxed">
                                          {cmt.body}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Real-time Animated Fulfillment Progress Bar */}
                            {!isCancelled && (
                              <AnimatedDeliveryTimeline
                                steps={TIMELINE_STEPS.map((st) => ({
                                  key: st,
                                  label: st === 'shipped' ? 'Taken / Out' : st,
                                }))}
                                activeIndex={stepIdx}
                                completed={isDelivered}
                                className="mt-5 pt-4 border-t border-[#F4F0EA]"
                              />
                            )}
                          </div>
                        </div>
                      </GlossySurface>
                    </motion.div>
                  );
                })}
              </div>
              );
            })()}
          </GlossyViewTransition>
        ) : activeTab === 'returns' ? (
          <GlossyViewTransition key="buyer-returns-tab" sweep={false}>
            {returnRequests.length === 0 ? (
              <div className="bg-white border border-[#E7E3DC] py-14 sm:py-16 px-6 text-center">
                <RotateCcw className="w-10 h-10 text-[#C5BCB0] mx-auto mb-3 stroke-[1.4]" />
                <h2 className="text-2xl font-semibold text-[#171514] mb-2">
                  No refund or replacement orders yet
                </h2>
                <p className="text-sm text-[#6A625A]">
                  You can request a Refund or Replacement on any delivered order from the My Orders
                  tab.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {returnRequests.map((req) => (
                  <div
                    key={req.requestId}
                    className="bg-white border border-[#E7E3DC] p-4 sm:p-6 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2EFE9] text-xs text-[#6A625A]">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono font-semibold text-[#171514]">
                          {req.requestNumber}
                        </span>
                        <span>·</span>
                        <span className="uppercase font-semibold text-[#9E1B32]">{req.type}</span>
                        <span>·</span>
                        <span>Original Order {req.orderNumber}</span>
                        <span>·</span>
                        <span>Raised {formatIsoDate(req.createdAt)}</span>
                      </div>
                      <AnimatedStatusBadge
                        status={req.status}
                        label={RETURN_STATUS_LABELS[req.status]}
                        iconMode={req.status.includes('replacement') ? 'truck' : 'package'}
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1 text-xs">
                        <h3 className="text-sm sm:text-base font-semibold text-[#171514]">
                          {req.productTitle}
                        </h3>
                        <p className="text-[#57524C]">
                          Seller: {req.storeName} · Option {req.size}
                          {req.type === 'replacement' && req.replacementSize
                            ? ` → Replacement: ${req.replacementSize}`
                            : ''}{' '}
                          · Qty {req.quantity}
                        </p>
                        <p className="text-[#4A453F]">
                          <strong>Reason:</strong> {req.reasonCategory} — {req.reasonDetail}
                        </p>
                        {req.resolutionNote && (
                          <p className="text-[#171514] pt-1">
                            <strong>Update:</strong> {req.resolutionNote}
                          </p>
                        )}
                      </div>

                      <div className="sm:text-right shrink-0 text-xs">
                        <p className="text-[#6A625A]">
                          {req.type === 'refund' ? 'Refund Amount' : 'Replacement Value'}
                        </p>
                        <p className="text-base font-mono font-semibold tabular-nums text-[#171514]">
                          {formatINR(req.refundAmount)}
                        </p>
                        <p className="text-[11px] text-[#6A625A] mt-0.5">{req.refundMethod}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlossyViewTransition>
        ) : (
          <GlossyViewTransition key="buyer-profile-tab" sweep={false}>
            <form
              onSubmit={handleSaveProfile}
              className="max-w-2xl bg-white border border-[#E7E3DC] p-5 sm:p-8 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-semibold text-[#171514]">
                    Edit User Profile &amp; Delivery Address
                  </h2>
                  <p className="text-xs text-[#6A625A] mt-1">
                    Changes saved here update Quick vs Normal delivery matching and pre-fill Express
                    Checkout on all your devices.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={locatingProfileGps}
                  onClick={() => void handleDetectProfileGps()}
                  className="min-h-[36px] px-3 border border-[#DCD5CA] bg-[#FAF9F7] hover:border-[#171514] text-xs font-medium text-[#171514] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {locatingProfileGps ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5 text-[#9E1B32]" />
                  )}
                  <span>{locatingProfileGps ? 'Detecting...' : 'Use My GPS'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    maxLength={24}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                  Shipping Address
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">City</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    PIN Code
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                  />
                </div>
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={saving}
                className="gloss-btn w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Syncing...' : 'Save Changes'}</span>
              </motion.button>
            </form>
            <SavedAddressesAndCardsPanel
              defaultName={displayName}
              defaultPhone={phone}
              onNotify={onNotify}
            />
          </GlossyViewTransition>
        )}
      </AnimatePresence>

      {/* Modals: Full Order Details, Buyer Cancel Reason, Write Review, and Refund/Replacement */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171514]/60 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-white border border-[#E7E3DC] shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#EFECE6] pb-3">
              <div>
                <p className="text-[11px] font-mono text-[#6A625A]">{detailOrder.orderNumber}</p>
                <h3 className="text-base sm:text-lg font-semibold text-[#171514]">Order Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="px-2.5 py-1 text-xs border border-[#DCD5CA] hover:border-[#171514] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex gap-3">
              <div className="w-16 h-16 bg-[#F4F0EA] shrink-0 overflow-hidden">
                <SmartImage src={detailOrder.productImage} alt={detailOrder.productTitle} className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#171514]">{detailOrder.productTitle}</p>
                <p className="text-xs text-[#6A625A] mt-0.5">
                  Size/Variant: {detailOrder.size} · Qty: {detailOrder.quantity}
                </p>
                <p className="text-xs text-[#6A625A]">Seller: {detailOrder.storeName}</p>
              </div>
            </div>

            <div
              className={`p-3 border text-xs ${
                detailOrder.status === 'delivered'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : detailOrder.status === 'cancelled'
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9E1B32]'
                    : detailOrder.status === 'confirmed'
                      ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              }`}
            >
              <p className="font-semibold uppercase tracking-wider text-[10px]">
                Current Order Status
              </p>
              <p className="font-semibold text-sm mt-0.5">
                {STATUS_LABELS[detailOrder.status] || detailOrder.status}
              </p>
              {detailOrder.status === 'placed' && (
                <p className="mt-0.5">Pending with Seller ({detailOrder.storeName}) — waiting to confirm.</p>
              )}
              {detailOrder.status === 'confirmed' && (
                <p className="mt-0.5">Pending with Seller ({detailOrder.storeName}) — packing your order.</p>
              )}
              {detailOrder.status === 'packed' && (
                <p className="mt-0.5">Packed at {detailOrder.storeName} — delivery boy needs to pick up.</p>
              )}
              {detailOrder.status === 'shipped' && (
                <p className="mt-0.5">Pending with Delivery Boy — out for delivery to you.</p>
              )}
            </div>

            <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-1 text-xs">
              <p className="font-semibold uppercase tracking-wider text-[10px] text-[#6A625A]">Delivery Address</p>
              <p className="font-medium text-[#171514]">
                {detailOrder.buyerName}{detailOrder.buyerPhone ? ` · ${detailOrder.buyerPhone}` : ''}
              </p>
              <p className="text-[#4A453F]">
                {detailOrder.shippingAddress}, {detailOrder.shippingCity} - {detailOrder.shippingPostalCode}
              </p>
              {detailOrder.trackingCode && (
                <p className="font-mono text-[11px] text-[#9E1B32] pt-1">Tracking Code: {detailOrder.trackingCode}</p>
              )}
            </div>

            <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-1.5 text-xs">
              <p className="font-semibold uppercase tracking-wider text-[10px] text-[#6A625A]">Payment &amp; Billing Summary</p>
              <div className="flex justify-between">
                <span className="text-[#6A625A]">Payment Method</span>
                <span className="font-semibold text-[#171514]">{detailOrder.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6A625A]">Order Status</span>
                <span className="font-semibold text-[#171514]">{STATUS_LABELS[detailOrder.status] || detailOrder.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6A625A]">Placed On</span>
                <span className="text-[#171514]">{formatTimestamp(detailOrder.createdAt)}</span>
              </div>
              {detailOrder.deliverySla && (
                <div className="flex justify-between">
                  <span className="text-[#6A625A]">Delivery SLA</span>
                  <span className="text-[#047857] font-medium">{detailOrder.deliverySla}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E7E3DC] text-sm font-semibold">
                <span>Total Payable</span>
                <span className="font-mono">{formatINR(detailOrder.totalAmount)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 justify-end">
              {detailOrder.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => {
                    const id = detailOrder.orderId;
                    setDetailOrder(null);
                    setTrackingOrderRef(id);
                  }}
                  className="px-4 py-2 bg-[#9E1B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Track Live Map &amp; Pending With</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <CancelOrderModal
        isOpen={Boolean(cancelTarget)}
        actor="buyer"
        orderNumber={cancelTarget?.orderNumber || ''}
        productTitle={cancelTarget?.productTitle || ''}
        submitting={submittingCancel}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmBuyerCancel}
      />

      {reviewTarget && (
        <WriteReviewModal
          isOpen={Boolean(reviewTarget)}
          orderId={reviewTarget.orderId}
          orderNumber={reviewTarget.orderNumber}
          productId={reviewTarget.productId}
          productTitle={reviewTarget.productTitle}
          sellerId={reviewTarget.sellerId}
          storeName={reviewTarget.storeName}
          orderOutcome={reviewTarget.orderOutcome}
          recordedCancelReason={reviewTarget.recordedCancelReason}
          onClose={() => setReviewTarget(null)}
          onSubmitted={(review) => {
            setMyReviews((prev) => [review, ...prev.filter((r) => r.orderId !== review.orderId)]);
            onReviewPosted?.();
          }}
          onNotify={onNotify}
        />
      )}

      {returnTarget && (
        <ReturnReplaceModal
          isOpen={Boolean(returnTarget)}
          orderSource={returnTarget.orderSource}
          orderId={returnTarget.orderId}
          orderNumber={returnTarget.orderNumber}
          productId={returnTarget.productId}
          productTitle={returnTarget.productTitle}
          productImage={returnTarget.productImage}
          size={returnTarget.size}
          quantity={returnTarget.quantity}
          refundAmount={returnTarget.refundAmount}
          sellerId={returnTarget.sellerId}
          storeName={returnTarget.storeName}
          buyerName={returnTarget.buyerName}
          buyerPhone={returnTarget.buyerPhone}
          shippingAddress={returnTarget.shippingAddress}
          shippingCity={returnTarget.shippingCity}
          shippingPostalCode={returnTarget.shippingPostalCode}
          onClose={() => setReturnTarget(null)}
          onCreated={(created) => {
            setReturnRequests((prev) => [created, ...prev]);
          }}
          onNotify={onNotify}
        />
      )}

      <LiveOrderTrackModal
        orderRef={trackingOrderRef}
        onClose={() => setTrackingOrderRef(null)}
      />
    </main>
  );
}
