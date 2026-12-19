import {
  Bike,
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  Radio,
  RefreshCw,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  dispatchPackedOrderToDelivery,
  pushRiderLiveLocation,
  updateDeliveryDispatchStage,
} from '../lib/commerceOpsClient';
import { formatINR } from '../lib/format';
import {
  detectBrowserGps,
  getLocationPermissionState,
  watchBrowserGpsPosition,
  type LiveGpsFix,
} from '../lib/geoDispatchClient';
import type {
  DeliveryDispatchRecord,
  DeliveryDispatchStage,
  Order,
} from '../types';
import { SmartImage } from './SmartImage';
import {
  AnimatedDeliveryTimeline,
  AnimatedStatusBadge,
} from './DeliveryStatusMotion';

interface EmployeeDeliveryDeskProps {
  dispatches: DeliveryDispatchRecord[];
  marketplaceOrders: Order[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onDispatchUpdated: (updated: DeliveryDispatchRecord) => void;
  onNotify: (msg: string) => void;
  portalLabel?: string;
  title?: string;
  mode?: 'delivery_boy' | 'seller_monitor';
}

type StageFilter = 'all' | DeliveryDispatchStage | 'returning' | 'returns';

const STAGE_STEPS: { id: DeliveryDispatchStage; label: string }[] = [
  { id: 'ready_for_pickup', label: 'Packed' },
  { id: 'picked', label: 'Picked' },
  { id: 'taken', label: 'Taken' },
  { id: 'delivered', label: 'Delivered' },
];

const RETURN_PICKUP_STEPS: { id: DeliveryDispatchStage; label: string }[] = [
  { id: 'ready_for_pickup', label: 'Pickup Ready' },
  { id: 'picked', label: 'Picked from Buyer' },
  { id: 'returning_to_seller', label: 'To Seller' },
  { id: 'returned_to_seller', label: 'At Seller' },
  { id: 'closed_returned', label: 'Seller Closed' },
];

const CANCEL_RETURN_STEPS: { id: DeliveryDispatchStage; label: string }[] = [
  { id: 'ready_for_pickup', label: 'Packed' },
  { id: 'returning_to_seller', label: 'Cancelled · Returning' },
  { id: 'returned_to_seller', label: 'Back at Seller' },
  { id: 'closed_cancelled', label: 'Seller Closed' },
];

const SOURCE_LABELS: Record<DeliveryDispatchRecord['sourceType'], string> = {
  marketplace: 'Marketplace Order',
  assisted: 'Medicine / Kirana Order',
  replacement: 'Replacement Delivery',
  return_pickup: 'Return / Refund Pickup',
};

function formatTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function EmployeeDeliveryDesk({
  dispatches,
  marketplaceOrders,
  loading,
  onRefresh,
  onDispatchUpdated,
  onNotify,
  portalLabel = 'Employee Last-Mile Delivery Portal',
  title = 'Delivery Boy Dispatch Queue',
  mode = 'delivery_boy',
}: EmployeeDeliveryDeskProps) {
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [liveGpsDispatchIds, setLiveGpsDispatchIds] = useState<string[]>([]);
  const [liveGpsTelemetry, setLiveGpsTelemetry] = useState<
    Record<string, LiveGpsFix & { pingCount: number }>
  >({});
  const [gpsError, setGpsError] = useState('');
  const gpsWatcherStopRef = useRef<(() => void) | null>(null);
  const liveGpsIdsRef = useRef<string[]>([]);
  const noteDraftsRef = useRef<Record<string, string>>({});
  const syncedOrderIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    liveGpsIdsRef.current = liveGpsDispatchIds;
  }, [liveGpsDispatchIds]);

  useEffect(() => {
    noteDraftsRef.current = noteDrafts;
  }, [noteDrafts]);

  // Automatically remove delivered shipments from live GPS broadcast and clean up watcher
  useEffect(() => {
    const activeIds = new Set(dispatches.filter((d) => d.stage !== 'delivered').map((d) => d.dispatchId));
    setLiveGpsDispatchIds((prev) => {
      const next = prev.filter((id) => activeIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [dispatches]);

  useEffect(() => {
    if (liveGpsDispatchIds.length === 0) {
      gpsWatcherStopRef.current?.();
      gpsWatcherStopRef.current = null;
      return;
    }
    if (gpsWatcherStopRef.current) return;

    setGpsError('');
    gpsWatcherStopRef.current = watchBrowserGpsPosition(
      (fix) => {
        setGpsError('');
        const targetIds = liveGpsIdsRef.current;
        for (const id of targetIds) {
          setLiveGpsTelemetry((prev) => ({
            ...prev,
            [id]: { ...fix, pingCount: (prev[id]?.pingCount || 0) + 1 },
          }));
          void pushRiderLiveLocation(id, {
            riderLat: fix.lat,
            riderLng: fix.lng,
            accuracyMeters: fix.accuracyMeters,
            speedKmh: fix.speedKmh,
            headingDeg: fix.headingDeg,
            gpsSource: 'device_gps',
            deliveryNote: (noteDraftsRef.current[id] || '').trim() || undefined,
          })
            .then((updated) => onDispatchUpdated(updated))
            .catch(() => {
              // Transient network hiccup; next GPS interval retries automatically
            });
        }
      },
      (err) => {
        setGpsError(err.message);
        onNotify(err.message);
        setLiveGpsDispatchIds([]);
      },
      { minIntervalMs: 3500 }
    );
  }, [liveGpsDispatchIds.length, onDispatchUpdated, onNotify]);

  useEffect(() => {
    return () => {
      gpsWatcherStopRef.current?.();
      gpsWatcherStopRef.current = null;
    };
  }, []);

  // Automatically sync any Firestore orders already marked 'packed' that are not yet in the Delivery Boy queue
  useEffect(() => {
    const existingIds = new Set(
      dispatches.filter((d) => d.sourceType === 'marketplace').map((d) => d.orderId)
    );
    const missingPacked = marketplaceOrders.filter(
      (o) =>
        o.status === 'packed' &&
        !existingIds.has(o.orderId) &&
        !syncedOrderIdsRef.current.has(o.orderId)
    );
    if (missingPacked.length === 0) return;

    let cancelled = false;
    void (async () => {
      for (const ord of missingPacked) {
        syncedOrderIdsRef.current.add(ord.orderId);
        try {
          await dispatchPackedOrderToDelivery({
            sourceType: 'marketplace',
            orderId: ord.orderId,
            orderNumber: ord.orderNumber,
            sellerId: ord.sellerId,
            storeName: ord.storeName,
            pickupCity: ord.shippingCity,
            buyerId: ord.buyerId,
            buyerName: ord.buyerName,
            buyerPhone: ord.buyerPhone,
            shippingAddress: ord.shippingAddress,
            shippingCity: ord.shippingCity,
            shippingPostalCode: ord.shippingPostalCode,
            productId: ord.productId,
            productTitle: ord.productTitle,
            productImage: ord.productImage,
            itemSummary: `${ord.size} × ${ord.quantity}`,
            paymentMethod: ord.paymentMethod,
            totalAmount: ord.totalAmount,
            trackingCode: ord.trackingCode,
          });
        } catch {
          // Ignore transient failure for individual sync
        }
      }
      if (!cancelled) {
        await onRefresh();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [marketplaceOrders, dispatches, onRefresh]);

  const counts = useMemo(() => {
    let ready = 0;
    let picked = 0;
    let taken = 0;
    let delivered = 0;
    let returning = 0;
    let returns = 0;
    for (const d of dispatches) {
      if (d.stage === 'ready_for_pickup') ready += 1;
      else if (d.stage === 'picked') picked += 1;
      else if (d.stage === 'taken') taken += 1;
      else if (d.stage === 'delivered' || d.stage === 'closed_returned') delivered += 1;
      else if (d.stage === 'returning_to_seller' || d.stage === 'returned_to_seller') returning += 1;
      if (d.sourceType === 'replacement' || d.sourceType === 'return_pickup') {
        returns += 1;
      }
    }
    return { ready, picked, taken, delivered, returning, returns, total: dispatches.length };
  }, [dispatches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dispatches.filter((d) => {
      if (stageFilter === 'returns') {
        if (d.sourceType !== 'replacement' && d.sourceType !== 'return_pickup') return false;
      } else if (stageFilter === 'returning') {
        if (d.stage !== 'returning_to_seller' && d.stage !== 'returned_to_seller') return false;
      } else if (stageFilter !== 'all' && d.stage !== stageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.orderNumber.toLowerCase().includes(q) ||
        d.trackingCode.toLowerCase().includes(q) ||
        d.buyerName.toLowerCase().includes(q) ||
        d.storeName.toLowerCase().includes(q) ||
        d.shippingCity.toLowerCase().includes(q) ||
        d.productTitle.toLowerCase().includes(q)
      );
    });
  }, [dispatches, stageFilter, search]);

  const handleAdvance = async (
    dispatch: DeliveryDispatchRecord,
    nextStage: DeliveryDispatchStage
  ) => {
    setBusyId(dispatch.dispatchId);
    try {
      const note = (noteDrafts[dispatch.dispatchId] ?? dispatch.deliveryNote ?? '').trim();
      const updated = await updateDeliveryDispatchStage(dispatch.dispatchId, nextStage, {
        deliveryNote: note,
      });
      onDispatchUpdated(updated);
      const stageMsg =
        nextStage === 'picked'
          ? dispatch.sourceType === 'return_pickup'
            ? `Return parcel ${dispatch.orderNumber} picked up from customer. Deliver back to ${dispatch.storeName}.`
            : `Order ${dispatch.orderNumber} marked Picked from ${dispatch.storeName}.`
          : nextStage === 'taken'
            ? `Order ${dispatch.orderNumber} marked Taken (Out for Delivery). Buyer & Seller notified.`
            : nextStage === 'delivered'
              ? `Order ${dispatch.orderNumber} Delivered & closed by Delivery Boy!`
              : nextStage === 'returning_to_seller'
                ? `Parcel ${dispatch.orderNumber} is now Returning to Seller (${dispatch.storeName}).`
                : nextStage === 'returned_to_seller'
                  ? `Parcel ${dispatch.orderNumber} handed back to ${dispatch.storeName}. Seller can now verify & close.`
                  : nextStage === 'closed_returned'
                    ? `Returned parcel ${dispatch.orderNumber} verified by Seller — refund closed & restocked.`
                    : `Cancelled parcel ${dispatch.orderNumber} received back & closed by Seller.`;
      onNotify(stageMsg);

      // Snap immediate real GPS fix if browser Location permission is already granted & auto-stream during transit
      if (nextStage === 'picked' || nextStage === 'taken' || nextStage === 'returning_to_seller') {
        const perm = await getLocationPermissionState();
        if (perm === 'granted') {
          setLiveGpsDispatchIds((prev) =>
            prev.includes(dispatch.dispatchId) ? prev : [...prev, dispatch.dispatchId]
          );
        }
      } else if (
        nextStage === 'delivered' ||
        nextStage === 'returned_to_seller' ||
        nextStage === 'closed_cancelled' ||
        nextStage === 'closed_returned'
      ) {
        setLiveGpsDispatchIds((prev) => prev.filter((id) => id !== dispatch.dispatchId));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update delivery stage.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleLiveGps = (dispatch: DeliveryDispatchRecord) => {
    setGpsError('');
    setLiveGpsDispatchIds((prev) => {
      const exists = prev.includes(dispatch.dispatchId);
      if (exists) {
        onNotify(`Paused continuous live GPS stream for ${dispatch.orderNumber}.`);
        return prev.filter((id) => id !== dispatch.dispatchId);
      }
      onNotify(`Starting real-time device GPS broadcast for ${dispatch.orderNumber}...`);
      return [...prev, dispatch.dispatchId];
    });
  };

  const handleShareRiderGps = async (dispatch: DeliveryDispatchRecord) => {
    setBusyId(dispatch.dispatchId);
    setGpsError('');
    try {
      const gps = await detectBrowserGps();
      const updated = await pushRiderLiveLocation(dispatch.dispatchId, {
        riderLat: gps.lat,
        riderLng: gps.lng,
        gpsSource: 'device_gps',
        deliveryNote:
          (noteDrafts[dispatch.dispatchId] ?? dispatch.deliveryNote ?? '').trim() ||
          'Rider GPS checkpoint locked',
      });
      setLiveGpsTelemetry((prev) => ({
        ...prev,
        [dispatch.dispatchId]: {
          lat: gps.lat,
          lng: gps.lng,
          accuracyMeters: updated.riderAccuracyMeters || 15,
          speedKmh: updated.riderSpeedKmh || 0,
          headingDeg: updated.riderHeadingDeg || 0,
          timestamp: Date.now(),
          pingCount: (prev[dispatch.dispatchId]?.pingCount || 0) + 1,
        },
      }));
      onDispatchUpdated(updated);
      onNotify(
        `Real-time GPS checkpoint pushed for ${dispatch.orderNumber} (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)} · ${updated.etaMinutes ?? 8} mins ETA).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to acquire device GPS fix.';
      setGpsError(msg);
      onNotify(msg);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <div className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFECE6]">
          <div>
            <p className="text-xs font-medium text-[#9E1B32] inline-flex items-center gap-1.5">
              <Bike className="w-3.5 h-3.5 shrink-0" />
              <span>{portalLabel}</span>
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#171514] mt-1">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-[#57524C] mt-1 max-w-2xl">
              {mode === 'seller_monitor'
                ? 'Live Delivery Boy view of your packed parcels and refund pickups. Only the Delivery Boy can close Delivered orders; if cancelled or refunded, Delivery Boy returns the parcel to you so you can confirm & close.'
                : 'Every packed seller order and refund pickup lands here once Ready for Pickup. Delivery Boy closes normal deliveries (Delivered); cancelled orders or refunds go back to Seller (Returning → Returned to Seller) so Seller can verify & close.'}
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="min-h-[40px] px-3.5 border border-[#DCD5CA] hover:border-[#171514] bg-white text-xs font-medium text-[#171514] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5">
          <div className="border-r border-[#EFECE6] pr-3">
            <p className="text-xs text-[#6A625A]">Ready for Pickup</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#9E1B32] mt-1">
              {counts.ready}
            </p>
          </div>
          <div className="border-r border-[#EFECE6] pr-3">
            <p className="text-xs text-[#6A625A]">Picked from Seller</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#D97706] mt-1">
              {counts.picked}
            </p>
          </div>
          <div className="border-r border-[#EFECE6] pr-3">
            <p className="text-xs text-[#6A625A]">Taken (Out for Delivery)</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#171514] mt-1">
              {counts.taken}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6A625A]">Delivered</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#16A34A] mt-1">
              {counts.delivered}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white border border-[#E7E3DC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'ready_for_pickup', label: `Ready (${counts.ready})` },
              { id: 'picked', label: `Picked (${counts.picked})` },
              { id: 'taken', label: `Taken (${counts.taken})` },
              { id: 'returning', label: `Return to Seller (${counts.returning})` },
              { id: 'delivered', label: `Delivered (${counts.delivered})` },
              { id: 'returns', label: `Refund / Replace (${counts.returns})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStageFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                stageFilter === f.id
                  ? 'bg-white text-[#171514] shadow-xs'
                  : 'text-[#57524C] hover:text-[#171514]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, rider tracking, customer, city..."
          className="w-full lg:w-72 min-h-[40px] px-3.5 text-xs sm:text-sm border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
        />
      </div>

      {gpsError && (
        <div className="bg-[#FFF1F2] border border-[#FECDD3] px-4 py-3 text-xs text-[#9E1B32] flex items-center justify-between gap-3">
          <span>{gpsError}</span>
          <button
            type="button"
            onClick={() => setGpsError('')}
            className="text-[11px] font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Shipments List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E7E3DC] py-14 px-6 text-center">
          <Package className="w-9 h-9 text-[#C5BCB0] mx-auto mb-3 stroke-[1.4]" />
          <h3 className="text-lg font-semibold text-[#171514]">
            No packed shipments in this queue
          </h3>
          <p className="text-xs sm:text-sm text-[#6A625A] mt-1 max-w-md mx-auto">
            As soon as a seller marks an order as Packed — or a replacement/return pickup is
            scheduled — it appears here immediately for pickup and delivery.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item, idx) => {
            const isReturnPickup = item.sourceType === 'return_pickup';
            const isCancelReturnFlow =
              !isReturnPickup &&
              (item.stage === 'returning_to_seller' ||
                item.stage === 'returned_to_seller' ||
                item.stage === 'closed_cancelled');
            const stepsForItem = isReturnPickup
              ? RETURN_PICKUP_STEPS
              : isCancelReturnFlow
                ? CANCEL_RETURN_STEPS
                : STAGE_STEPS;
            const stepIdx = Math.max(
              0,
              stepsForItem.findIndex((s) => s.id === item.stage)
            );
            const isTerminalClosed =
              item.stage === 'delivered' ||
              item.stage === 'closed_cancelled' ||
              item.stage === 'closed_returned';
            const isReturn =
              item.sourceType === 'return_pickup' || item.sourceType === 'replacement';

            return (
              <motion.div
                key={item.dispatchId}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: Math.min(idx * 0.04, 0.24),
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="bg-white border border-[#E7E3DC] p-4 sm:p-5 space-y-4"
              >
                {/* Top Metadata Line (Zero-Pill discipline) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2EFE9] text-xs text-[#6A625A]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono font-semibold text-[#171514]">
                      {item.orderNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isReturn
                          ? 'text-[#9E1B32] font-medium inline-flex items-center gap-1'
                          : 'text-[#4A453F] font-medium'
                      }
                    >
                      {isReturn && <RotateCcw className="w-3 h-3" />}
                      {SOURCE_LABELS[item.sourceType]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#171514]">Ref: {item.trackingCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>Packed {formatTimeShort(item.packedAt)}</span>
                    {item.deliverySla && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-semibold border ${
                            item.sameDayDelivery
                              ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                              : 'bg-[#F5F2EC] text-[#4A453F] border-[#E4DDD2]'
                          }`}
                        >
                          {item.deliverySla}
                        </span>
                      </>
                    )}
                  </div>

                  <AnimatedStatusBadge
                    status={item.stage}
                    label={
                      item.stage === 'ready_for_pickup'
                        ? 'Ready for Pickup'
                        : item.stage === 'picked'
                          ? isReturnPickup
                            ? 'Return Picked from Customer'
                            : 'Picked from Seller'
                          : item.stage === 'taken'
                            ? 'Taken · Out for Delivery'
                            : item.stage === 'returning_to_seller'
                              ? 'Returning Back to Seller'
                              : item.stage === 'returned_to_seller'
                                ? 'Returned to Seller · Awaiting Seller Close'
                                : item.stage === 'closed_cancelled'
                                  ? 'Cancelled & Closed by Seller'
                                  : item.stage === 'closed_returned'
                                    ? 'Refund Returned & Closed by Seller'
                                    : 'Delivered & Closed'
                    }
                    iconMode={item.stage === 'taken' ? 'bike' : item.stage === 'picked' ? 'package' : 'truck'}
                  />
                </div>

                {/* Package, Pickup & Customer Drop Details */}
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
                  <div className="flex gap-3.5 min-w-0">
                    {item.productImage ? (
                      <div className="w-16 h-20 bg-[#F4F0EA] shrink-0 overflow-hidden">
                        <SmartImage
                          src={item.productImage}
                          alt={item.productTitle}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-14 h-14 bg-[#FAF6F0] border border-[#E7E3DC] shrink-0 flex items-center justify-center text-[#9E1B32]">
                        <Package className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1.5">
                      <h3 className="text-sm sm:text-base font-semibold text-[#171514]">
                        {item.productTitle}
                      </h3>
                      <p className="text-xs text-[#57524C]">
                        {item.itemSummary} ·{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#171514]">
                          {formatINR(item.totalAmount)}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={
                            item.sourceType === 'return_pickup' || item.sourceType === 'replacement'
                              ? 'text-[#9E1B32] font-medium'
                              : item.paymentMethod === 'COD'
                                ? 'text-[#9E1B32] font-semibold'
                                : 'text-[#16A34A] font-medium'
                          }
                        >
                          {item.sourceType === 'return_pickup'
                            ? `Return Pickup (Refund ${formatINR(item.totalAmount)})`
                            : item.sourceType === 'replacement'
                              ? 'Replacement Swap (No Cash Collect)'
                              : item.paymentMethod === 'COD'
                                ? `Collect Cash (COD ${formatINR(item.totalAmount)})`
                                : `Prepaid (${item.paymentMethod})`}
                        </span>
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                        <div className="bg-[#FAF9F7] border border-[#EFECE6] p-2.5">
                          <p className="text-[11px] font-semibold text-[#6A625A]">
                            {item.sourceType === 'return_pickup'
                              ? 'Return Back To Seller'
                              : 'Pickup From Seller'}
                          </p>
                          <p className="font-medium text-[#171514] mt-0.5">{item.storeName}</p>
                          <p className="text-[#6A625A]">{item.pickupCity}</p>
                        </div>

                        <div className="bg-[#FAF9F7] border border-[#EFECE6] p-2.5">
                          <p className="text-[11px] font-semibold text-[#6A625A] inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#9E1B32]" />
                            {item.sourceType === 'return_pickup'
                              ? 'Pickup From Customer'
                              : 'Deliver To Customer'}
                          </p>
                          <p className="font-medium text-[#171514] mt-0.5">{item.buyerName}</p>
                          <p className="text-[#57524C] leading-snug">
                            {item.shippingAddress}, {item.shippingCity} {item.shippingPostalCode}
                          </p>
                          {item.buyerPhone && (
                            <a
                              href={`tel:${item.buyerPhone}`}
                              className="inline-flex items-center gap-1 text-[#9E1B32] font-mono font-medium mt-1 hover:underline"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{item.buyerPhone}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Step Controls: Delivery Boy vs Seller Monitor */}
                  <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-3">
                    <div className="text-xs">
                      <p className="font-semibold text-[#171514]">
                        {mode === 'seller_monitor' ? 'Handover & Return Close' : 'Delivery Boy Actions'}
                      </p>
                      <p className="text-[11px] text-[#6A625A] mt-0.5">
                        {item.deliveryBoyName
                          ? `Handled by ${item.deliveryBoyName}`
                          : 'Unassigned · In Delivery Boy queue'}
                      </p>
                    </div>

                    {!isTerminalClosed && (
                      <input
                        type="text"
                        maxLength={200}
                        value={noteDrafts[item.dispatchId] ?? item.deliveryNote ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [item.dispatchId]: e.target.value,
                          }))
                        }
                        placeholder="Delivery / cancellation / return verification note..."
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-[#DCD5CA] focus:border-[#171514] focus:outline-none"
                      />
                    )}

                    <div className="flex flex-wrap gap-2">
                      {mode === 'seller_monitor' ? (
                        <>
                          {item.stage === 'returned_to_seller' ? (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() =>
                                void handleAdvance(
                                  item,
                                  isReturnPickup ? 'closed_returned' : 'closed_cancelled'
                                )
                              }
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId
                                  ? 'Closing...'
                                  : isReturnPickup
                                    ? 'Confirm Item & Close Refund'
                                    : 'Confirm Parcel & Close Order'}
                              </span>
                            </motion.button>
                          ) : !isTerminalClosed ? (
                            <div className="w-full text-[11px] text-[#57524C] bg-white border border-[#E7E3DC] px-3 py-2 leading-relaxed">
                              With Delivery Boy ({item.stage.replace(/_/g, ' ')}). Only Delivery Boy
                              can mark forward orders Delivered — or return cancelled/refund parcels to
                              you to close.
                            </div>
                          ) : null}
                        </>
                      ) : isReturnPickup ? (
                        <>
                          {item.stage === 'ready_for_pickup' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'picked')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <PackageCheck className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId ? 'Updating...' : '1. Pick Up Return'}
                              </span>
                            </motion.button>
                          )}
                          {item.stage === 'picked' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'returning_to_seller')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <RotateCcw className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId ? 'Updating...' : '2. Take Back to Seller'}
                              </span>
                            </motion.button>
                          )}
                          {item.stage === 'returning_to_seller' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'returned_to_seller')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId
                                  ? 'Syncing...'
                                  : '3. Hand Return to Seller'}
                              </span>
                            </motion.button>
                          )}
                          {item.stage === 'returned_to_seller' && (
                            <div className="w-full text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 leading-relaxed">
                              Delivered back to Seller. Waiting for <strong>Seller</strong> to confirm
                              returned item and close the refund.
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          {item.stage === 'ready_for_pickup' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'picked')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <PackageCheck className="w-4 h-4 shrink-0" />
                              <span>{busyId === item.dispatchId ? 'Updating...' : '1. Mark Picked'}</span>
                            </motion.button>
                          )}

                          {item.stage === 'picked' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'taken')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <Truck className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId ? 'Updating...' : '2. Mark Taken (Out)'}
                              </span>
                            </motion.button>
                          )}

                          {item.stage === 'taken' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'delivered')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId ? 'Closing...' : '3. Mark Delivered & Close'}
                              </span>
                            </motion.button>
                          )}

                          {(item.stage === 'ready_for_pickup' ||
                            item.stage === 'picked' ||
                            item.stage === 'taken') && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'returning_to_seller')}
                              className="min-h-[40px] px-3 border border-[#FCA5A5] bg-white hover:bg-[#FEF2F2] text-[#DC2626] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>Cancelled · Return to Seller</span>
                            </motion.button>
                          )}

                          {item.stage === 'returning_to_seller' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'returned_to_seller')}
                              className="gloss-btn flex-1 min-h-[42px] px-3.5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <RotateCcw className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId
                                  ? 'Syncing...'
                                  : 'Returned to Seller Store'}
                              </span>
                            </motion.button>
                          )}

                          {item.stage === 'returned_to_seller' && (
                            <div className="w-full text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 leading-relaxed">
                              Cancelled parcel delivered back to Seller. Only <strong>Seller</strong>{' '}
                              can now confirm &amp; close this cancelled order.
                            </div>
                          )}
                        </>
                      )}

                      {isTerminalClosed && (
                        <div className="w-full text-xs text-[#16A34A] font-medium flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <p>
                              {item.stage === 'closed_cancelled'
                                ? 'Cancelled Parcel Closed by Seller'
                                : item.stage === 'closed_returned'
                                  ? 'Refund Returned & Closed by Seller'
                                  : `Delivered & Closed ${formatTimeShort(item.deliveredAt)}`}
                            </p>
                            <p className="text-[11px] text-[#57524C] font-normal mt-0.5">
                              Synced automatically to Seller &amp; Buyer.
                              {item.deliveryNote ? ` Note: ${item.deliveryNote}` : ''}
                            </p>
                          </div>
                        </div>
                      )}

                      {mode === 'delivery_boy' &&
                        !isTerminalClosed &&
                        item.stage !== 'returned_to_seller' && (
                        <div className="w-full space-y-2 pt-1 border-t border-[#EAE4DA]">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleLiveGps(item)}
                              className={`flex-1 min-h-[38px] px-3 border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                liveGpsDispatchIds.includes(item.dispatchId)
                                  ? 'bg-[#ECFDF5] border-[#16A34A] text-[#047857]'
                                  : 'bg-[#171514] hover:bg-[#EA580C] border-[#171514] text-white'
                              }`}
                            >
                              <Radio
                                className={`w-3.5 h-3.5 ${
                                  liveGpsDispatchIds.includes(item.dispatchId) ? 'animate-pulse text-[#16A34A]' : ''
                                }`}
                              />
                              <span>
                                {liveGpsDispatchIds.includes(item.dispatchId)
                                  ? 'Stop Live GPS Stream'
                                  : 'Start Live GPS Stream'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleShareRiderGps(item)}
                              title="Send a single high-accuracy GPS fix right now"
                              className="min-h-[38px] px-3 border border-[#DCD5CA] hover:border-[#171514] bg-white text-[#171514] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <Navigation className="w-3.5 h-3.5 text-[#EA580C]" />
                              <span>Ping GPS</span>
                            </button>
                          </div>

                          {(liveGpsDispatchIds.includes(item.dispatchId) || item.lastLocationUpdatedAt) && (
                            <p className="text-[11px] font-mono text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1.5">
                              {liveGpsDispatchIds.includes(item.dispatchId) ? 'LIVE GPS STREAMING · ' : 'LAST GPS FIX · '}
                              {(() => {
                                const t = liveGpsTelemetry[item.dispatchId];
                                if (t) {
                                  return `${t.lat.toFixed(4)}, ${t.lng.toFixed(4)} · ±${Math.round(
                                    t.accuracyMeters || 0
                                  )}m · ${Math.round(t.speedKmh || 0)} km/h · #${t.pingCount}`;
                                }
                                return `${Number(item.riderLat || 0).toFixed(4)}, ${Number(
                                  item.riderLng || 0
                                ).toFixed(4)} · ${formatTimeShort(item.lastLocationUpdatedAt)}`;
                              })()}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Animated Progress Timeline */}
                <AnimatedDeliveryTimeline
                  steps={stepsForItem.map((st) => ({
                    key: st.id,
                    label: st.label,
                    stamp:
                      st.id === 'ready_for_pickup'
                        ? item.packedAt
                          ? formatTimeShort(item.packedAt)
                          : null
                        : st.id === 'picked'
                          ? item.pickedAt
                            ? formatTimeShort(item.pickedAt)
                            : null
                          : st.id === 'taken'
                            ? item.takenAt
                              ? formatTimeShort(item.takenAt)
                              : null
                            : st.id === 'delivered' ||
                                st.id === 'closed_cancelled' ||
                                st.id === 'closed_returned'
                              ? item.deliveredAt
                                ? formatTimeShort(item.deliveredAt)
                                : null
                              : null,
                  }))}
                  activeIndex={stepIdx}
                  completed={isTerminalClosed}
                  className="pt-3 border-t border-[#F4F0EA]"
                />
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
