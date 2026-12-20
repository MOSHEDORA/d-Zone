import {
  AlertTriangle,
  Bike,
  Building2,
  CheckCircle2,
  Link2,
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
  fetchCourierPartners,
  handoverDispatchToHub,
  pushRiderLiveLocation,
  sendHubPartnerEvent,
  syncHubPartnerTracking,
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
  CourierPartnerMeta,
  CourierPartnerScanEvent,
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

type StageFilter = 'all' | DeliveryDispatchStage | 'hub' | 'returning' | 'returns';

const STAGE_STEPS: { id: DeliveryDispatchStage; label: string }[] = [
  { id: 'ready_for_pickup', label: 'Packed' },
  { id: 'picked', label: 'Picked' },
  { id: 'taken', label: 'Taken' },
  { id: 'delivered', label: 'Delivered' },
];

const INTERCITY_STEPS: { id: DeliveryDispatchStage; label: string }[] = [
  { id: 'ready_for_pickup', label: 'Packed' },
  { id: 'picked', label: 'Local Pickup' },
  { id: 'handed_to_hub', label: 'Origin Hub' },
  { id: 'in_transit_hub', label: 'Hub Transit' },
  { id: 'at_dest_hub', label: 'Dest Hub' },
  { id: 'hub_out_for_delivery', label: 'Hub Out' },
  { id: 'delivered', label: 'Hub Delivered' },
];

const DEFAULT_PARTNERS: CourierPartnerMeta[] = [
  { code: 'delhivery', name: 'Delhivery', awbPrefix: 'DLV', trackBaseUrl: '', webhookEndpoint: '/api/logistics/webhook/delhivery', liveApiConfigured: false, connectionMethod: 'Webhook Push + Hub Bridge' },
  { code: 'bluedart', name: 'Blue Dart', awbPrefix: 'BDX', trackBaseUrl: '', webhookEndpoint: '/api/logistics/webhook/bluedart', liveApiConfigured: false, connectionMethod: 'Webhook Push + Hub Bridge' },
  { code: 'dtdc', name: 'DTDC', awbPrefix: 'DTD', trackBaseUrl: '', webhookEndpoint: '/api/logistics/webhook/dtdc', liveApiConfigured: false, connectionMethod: 'Webhook Push + Hub Bridge' },
  { code: 'xpressbees', name: 'XpressBees', awbPrefix: 'XPB', trackBaseUrl: '', webhookEndpoint: '/api/logistics/webhook/xpressbees', liveApiConfigured: false, connectionMethod: 'Webhook Push + Hub Bridge' },
  { code: 'ecom', name: 'Ecom Express', awbPrefix: 'ECM', trackBaseUrl: '', webhookEndpoint: '/api/logistics/webhook/ecom', liveApiConfigured: false, connectionMethod: 'Webhook Push + Hub Bridge' },
  { code: 'indiapost', name: 'India Post', awbPrefix: 'INP', trackBaseUrl: '', webhookEndpoint: '/api/logistics/webhook/indiapost', liveApiConfigured: false, connectionMethod: 'Webhook Push + Hub Bridge' },
];

function isIntercityDispatch(d: DeliveryDispatchRecord): boolean {
  if (d.deliveryMode === 'intercity_hub') return true;
  if (d.courierTrackingId && d.courierTrackingId.trim().length > 0) return true;
  if (typeof d.routeDistanceKm === 'number' && d.routeDistanceKm > 35) return true;
  const p = (d.pickupCity || '').trim().toLowerCase();
  const s = (d.shippingCity || '').trim().toLowerCase();
  return Boolean(p && s && p !== s && (d.routeDistanceKm ?? 0) <= 0);
}

function isHubTransitStage(stage: DeliveryDispatchStage): boolean {
  return (
    stage === 'handed_to_hub' ||
    stage === 'in_transit_hub' ||
    stage === 'at_dest_hub' ||
    stage === 'hub_out_for_delivery'
  );
}

function parsePartnerScanEvents(json?: string): CourierPartnerScanEvent[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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
  const [courierPartners, setCourierPartners] = useState<CourierPartnerMeta[]>(DEFAULT_PARTNERS);
  const [hubDrafts, setHubDrafts] = useState<
    Record<string, { partner: string; trackingId: string; hubName: string }>
  >({});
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

  useEffect(() => {
    void fetchCourierPartners()
      .then((list) => {
        if (list.length > 0) setCourierPartners(list);
      })
      .catch(() => {
        // Fallback to DEFAULT_PARTNERS
      });
  }, []);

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
    let hub = 0;
    let delivered = 0;
    let returning = 0;
    let returns = 0;
    let localAlerts = 0;
    let intercityAlerts = 0;
    for (const d of dispatches) {
      if (d.stage === 'ready_for_pickup') ready += 1;
      else if (d.stage === 'picked') picked += 1;
      else if (d.stage === 'taken') taken += 1;
      else if (isHubTransitStage(d.stage)) hub += 1;
      else if (d.stage === 'delivered' || d.stage === 'closed_returned') delivered += 1;
      else if (d.stage === 'returning_to_seller' || d.stage === 'returned_to_seller') returning += 1;
      if (d.sourceType === 'replacement' || d.sourceType === 'return_pickup') {
        returns += 1;
      }
      const open =
        d.stage !== 'delivered' &&
        d.stage !== 'closed_cancelled' &&
        d.stage !== 'closed_returned' &&
        d.stage !== 'returned_to_seller';
      if (open) {
        if (isIntercityDispatch(d)) intercityAlerts += 1;
        else localAlerts += 1;
      }
    }
    return {
      ready,
      picked,
      taken,
      hub,
      delivered,
      returning,
      returns,
      localAlerts,
      intercityAlerts,
      total: dispatches.length,
    };
  }, [dispatches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dispatches.filter((d) => {
      if (stageFilter === 'returns') {
        if (d.sourceType !== 'replacement' && d.sourceType !== 'return_pickup') return false;
      } else if (stageFilter === 'hub') {
        if (!isHubTransitStage(d.stage) && !isIntercityDispatch(d)) return false;
      } else if (stageFilter === 'returning') {
        if (d.stage !== 'returning_to_seller' && d.stage !== 'returned_to_seller') return false;
      } else if (stageFilter !== 'all' && d.stage !== stageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.orderNumber.toLowerCase().includes(q) ||
        d.trackingCode.toLowerCase().includes(q) ||
        (d.courierTrackingId || '').toLowerCase().includes(q) ||
        (d.courierPartner || '').toLowerCase().includes(q) ||
        d.buyerName.toLowerCase().includes(q) ||
        d.storeName.toLowerCase().includes(q) ||
        d.pickupCity.toLowerCase().includes(q) ||
        d.shippingCity.toLowerCase().includes(q) ||
        d.productTitle.toLowerCase().includes(q)
      );
    });
  }, [dispatches, stageFilter, search]);

  const handleHubHandover = async (dispatch: DeliveryDispatchRecord) => {
    const draft = hubDrafts[dispatch.dispatchId] || {
      partner: courierPartners[0]?.name || 'Delhivery',
      trackingId: '',
      hubName: '',
    };
    const awb = draft.trackingId.trim();
    if (!awb) {
      onNotify(`Please enter the ${draft.partner} Tracking / AWB ID before handing over to Hub.`);
      return;
    }
    setBusyId(dispatch.dispatchId);
    try {
      const note = (noteDrafts[dispatch.dispatchId] ?? dispatch.deliveryNote ?? '').trim();
      const updated = await handoverDispatchToHub(dispatch.dispatchId, {
        courierPartner: draft.partner,
        courierTrackingId: awb,
        hubName: draft.hubName.trim() || undefined,
        deliveryNote: note || undefined,
      });
      onDispatchUpdated(updated);
      setLiveGpsDispatchIds((prev) => prev.filter((id) => id !== dispatch.dispatchId));
      onNotify(
        `Parcel ${dispatch.orderNumber} handed over to ${updated.courierPartner || draft.partner} Hub (AWB: ${updated.courierTrackingId || awb}). Hub Partner will update transit until Delivered.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to hand over parcel to Courier Hub.');
    } finally {
      setBusyId(null);
    }
  };

  const handleHubStatusScan = async (
    dispatch: DeliveryDispatchRecord,
    status: string,
    label: string
  ) => {
    setBusyId(dispatch.dispatchId);
    try {
      const updated = await sendHubPartnerEvent(dispatch.dispatchId, {
        courierPartner: dispatch.courierPartner || 'Delhivery',
        status,
        hubName:
          status === 'AT_DEST_HUB' || status === 'OUT_FOR_DELIVERY'
            ? `${dispatch.courierPartner || 'Courier'} ${dispatch.shippingCity || 'Destination'} Hub`
            : dispatch.hubName,
        city:
          status === 'AT_DEST_HUB' || status === 'OUT_FOR_DELIVERY' || status === 'DELIVERED'
            ? dispatch.shippingCity
            : dispatch.pickupCity,
      });
      onDispatchUpdated(updated);
      onNotify(`${dispatch.orderNumber}: ${label}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update Courier Hub scan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncPartnerApi = async (dispatch: DeliveryDispatchRecord) => {
    setBusyId(dispatch.dispatchId);
    try {
      const res = await syncHubPartnerTracking(dispatch.dispatchId);
      onDispatchUpdated(res.dispatch);
      onNotify(
        res.liveApiUsed
          ? `Live ${dispatch.courierPartner} API synced!`
          : `Synced (${res.connectionMode}). Webhook ready: ${res.webhookUrl}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to sync partner tracking.');
    } finally {
      setBusyId(null);
    }
  };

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

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-5">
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
            <p className="text-xs text-[#6A625A]">Local Out / Taken</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#171514] mt-1">
              {counts.taken}
            </p>
          </div>
          <div className="border-r border-[#EFECE6] pr-3">
            <p className="text-xs text-[#6A625A]">At Courier Hub</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#1D4ED8] mt-1">
              {counts.hub}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6A625A]">Delivered</p>
            <p className="text-2xl font-mono font-semibold tabular-nums text-[#16A34A] mt-1">
              {counts.delivered}
            </p>
          </div>
        </div>

        {(counts.localAlerts > 0 || counts.intercityAlerts > 0) && (
          <div className="mt-4 pt-4 border-t border-[#EFECE6] grid grid-cols-1 md:grid-cols-2 gap-3">
            {counts.localAlerts > 0 && (
              <div className="bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#065F46]">
                <Bike className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Local Same-City Delivery Alert ({counts.localAlerts})
                  </p>
                  <p className="text-[11px] mt-0.5">
                    Buyer is in the same city (&le; 35 km). Local Delivery Boy delivers directly to the customer.
                  </p>
                </div>
              </div>
            )}
            {counts.intercityAlerts > 0 && (
              <div className="bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#1E40AF]">
                <AlertTriangle className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Intercity Courier Hub Alert ({counts.intercityAlerts})
                  </p>
                  <p className="text-[11px] mt-0.5">
                    Cross-city orders (e.g. Kakinada &rarr; Bengaluru) go to a Courier Hub (Delhivery / Blue Dart / DTDC). Pick up from Seller, enter AWB Tracking ID &amp; hand over to Hub; Hub handles transit &amp; final delivery.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter Tabs & Search */}
      <div className="bg-white border border-[#E7E3DC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'ready_for_pickup', label: `Ready (${counts.ready})` },
              { id: 'picked', label: `Picked (${counts.picked})` },
              { id: 'taken', label: `Local Out (${counts.taken})` },
              { id: 'hub', label: `Intercity Hub (${counts.hub})` },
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
            const isIntercity = !isReturnPickup && isIntercityDispatch(item);
            const isHubStage = isHubTransitStage(item.stage);
            const partnerEvents = parsePartnerScanEvents(item.partnerSyncJson);
            const draftHub = hubDrafts[item.dispatchId] || {
              partner: item.courierPartner || courierPartners[0]?.name || 'Delhivery',
              trackingId: item.courierTrackingId || '',
              hubName: item.hubName || '',
            };
            const isCancelReturnFlow =
              !isReturnPickup &&
              (item.stage === 'returning_to_seller' ||
                item.stage === 'returned_to_seller' ||
                item.stage === 'closed_cancelled');
            const stepsForItem = isReturnPickup
              ? RETURN_PICKUP_STEPS
              : isCancelReturnFlow
                ? CANCEL_RETURN_STEPS
                : isIntercity
                  ? INTERCITY_STEPS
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
                    {!isReturnPickup && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-semibold border inline-flex items-center gap-1 ${
                            isIntercity
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                              : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                          }`}
                        >
                          {isIntercity ? <Building2 className="w-3 h-3" /> : <Bike className="w-3 h-3" />}
                          <span>
                            {isIntercity
                              ? `Intercity Hub (${item.pickupCity || 'Origin'} → ${item.shippingCity || 'Dest'}${item.routeDistanceKm ? `, ~${Math.round(item.routeDistanceKm)} km` : ''})`
                              : `Local Rider Delivery${item.routeDistanceKm ? ` (~${Math.round(item.routeDistanceKm)} km)` : ''}`}
                          </span>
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
                            : isIntercity
                              ? 'Picked · Hand Over to Hub'
                              : 'Picked from Seller'
                          : item.stage === 'handed_to_hub'
                            ? `At ${item.courierPartner || 'Courier'} Origin Hub`
                            : item.stage === 'in_transit_hub'
                              ? `Hub Line-Haul (${item.courierPartner || 'Courier'})`
                              : item.stage === 'at_dest_hub'
                                ? `At ${item.shippingCity || 'Dest'} Courier Hub`
                                : item.stage === 'hub_out_for_delivery'
                                  ? `${item.courierPartner || 'Hub'} Out for Delivery`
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
                                            : isIntercity && item.courierPartner
                                              ? `Delivered by ${item.courierPartner} Hub`
                                              : 'Delivered & Closed'
                    }
                    iconMode={
                      item.stage === 'taken' || item.stage === 'hub_out_for_delivery'
                        ? 'bike'
                        : item.stage === 'picked'
                          ? 'package'
                          : 'truck'
                    }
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
                              className="gloss-btn w-full min-h-[42px] px-3.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-60"
                            >
                              <PackageCheck className="w-4 h-4 shrink-0" />
                              <span>{busyId === item.dispatchId ? 'Updating...' : '1. Mark Picked'}</span>
                            </motion.button>
                          )}

                          {item.stage === 'picked' && !isIntercity && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'taken')}
                              className="gloss-btn w-full min-h-[42px] px-3.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-60"
                            >
                              <Truck className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId ? 'Updating...' : '2. Mark Taken (Local Delivery)'}
                              </span>
                            </motion.button>
                          )}

                          {item.stage === 'picked' && isIntercity && (
                            <div className="w-full bg-[#EFF6FF] border border-[#BFDBFE] p-3 space-y-2.5 text-xs">
                              <p className="font-semibold text-[#1E3A8A] flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Hand Over to Courier Hub (Intercity)</span>
                              </p>
                              <p className="text-[11px] text-[#1E40AF] leading-snug">
                                Seller ({item.pickupCity}) &rarr; Buyer ({item.shippingCity}) is too far for local rider. Drop at Logistics Hub &amp; enter partner AWB ID:
                              </p>
                              <div className="space-y-1.5">
                                <label className="block text-[11px] font-medium text-[#1E3A8A]">
                                  Logistics Partner
                                  <select
                                    value={draftHub.partner}
                                    onChange={(e) =>
                                      setHubDrafts((prev) => ({
                                        ...prev,
                                        [item.dispatchId]: { ...draftHub, partner: e.target.value },
                                      }))
                                    }
                                    className="mt-1 w-full min-h-[34px] px-2 bg-white border border-[#93C5FD] text-xs text-[#171514]"
                                  >
                                    {courierPartners.map((cp) => (
                                      <option key={cp.code} value={cp.name}>
                                        {cp.name} ({cp.connectionMethod})
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={draftHub.trackingId}
                                    onChange={(e) =>
                                      setHubDrafts((prev) => ({
                                        ...prev,
                                        [item.dispatchId]: { ...draftHub, trackingId: e.target.value },
                                      }))
                                    }
                                    placeholder="Courier Tracking / AWB ID"
                                    className="flex-1 min-h-[34px] px-2.5 bg-white border border-[#93C5FD] text-xs font-mono text-[#171514]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const meta = courierPartners.find((p) => p.name === draftHub.partner);
                                      const prefix = meta?.awbPrefix || 'HUB';
                                      const suffix = item.orderNumber.replace(/[^A-Z0-9]/gi, '').slice(-6).toUpperCase();
                                      setHubDrafts((prev) => ({
                                        ...prev,
                                        [item.dispatchId]: {
                                          ...draftHub,
                                          trackingId: `${prefix}${suffix}${Math.floor(100 + Math.random() * 899)}`,
                                        },
                                      }));
                                    }}
                                    className="px-2 min-h-[34px] border border-[#93C5FD] bg-white text-[11px] font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer shrink-0"
                                  >
                                    Gen AWB
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={draftHub.hubName}
                                  onChange={(e) =>
                                    setHubDrafts((prev) => ({
                                      ...prev,
                                      [item.dispatchId]: { ...draftHub, hubName: e.target.value },
                                    }))
                                  }
                                  placeholder={`Origin Hub (e.g. ${draftHub.partner} ${item.pickupCity || 'City'} Hub)`}
                                  className="w-full min-h-[34px] px-2.5 bg-white border border-[#93C5FD] text-xs text-[#171514]"
                                />
                              </div>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                disabled={busyId === item.dispatchId}
                                onClick={() => void handleHubHandover(item)}
                                className="gloss-btn w-full min-h-[40px] px-3 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                              >
                                <Link2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {busyId === item.dispatchId
                                    ? 'Connecting Hub...'
                                    : '2. Hand Over to Courier Hub'}
                                </span>
                              </motion.button>
                            </div>
                          )}

                          {isHubStage && (
                            <div className="w-full bg-[#EFF6FF] border border-[#BFDBFE] p-3 space-y-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#1E3A8A] inline-flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>{item.courierPartner || 'Courier Hub'} Connected</span>
                                </span>
                                <span className="font-mono text-[11px] px-1.5 py-0.5 bg-white border border-[#93C5FD] text-[#1D4ED8]">
                                  AWB: {item.courierTrackingId}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#1E40AF]">
                                Hub: <strong>{item.hubName || 'Origin Hub'}</strong> · Connection:{' '}
                                <span className="font-mono">{item.hubConnectionMode || 'webhook_push'}</span>
                              </p>
                              <p className="text-[10px] font-mono text-[#3B82F6] break-all bg-white/80 px-2 py-1 border border-[#DBEAFE]">
                                Webhook: POST /api/logistics/webhook/{(item.courierPartner || 'delhivery').toLowerCase().replace(/[^a-z]/g, '')}
                              </p>

                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === item.dispatchId}
                                  onClick={() => void handleSyncPartnerApi(item)}
                                  className="flex-1 min-h-[34px] px-2.5 bg-white border border-[#93C5FD] hover:border-[#1D4ED8] text-[#1E3A8A] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Sync Partner API</span>
                                </button>
                                {item.stage === 'handed_to_hub' && (
                                  <button
                                    type="button"
                                    disabled={busyId === item.dispatchId}
                                    onClick={() =>
                                      void handleHubStatusScan(
                                        item,
                                        'IN_TRANSIT_TO_DEST_HUB',
                                        'Line-haul transit toward destination city'
                                      )
                                    }
                                    className="flex-1 min-h-[34px] px-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    Hub: In Transit &rarr;
                                  </button>
                                )}
                                {item.stage === 'in_transit_hub' && (
                                  <button
                                    type="button"
                                    disabled={busyId === item.dispatchId}
                                    onClick={() =>
                                      void handleHubStatusScan(
                                        item,
                                        'AT_DEST_HUB',
                                        `Reached ${item.shippingCity} Destination Hub`
                                      )
                                    }
                                    className="flex-1 min-h-[34px] px-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    Hub: Reached {item.shippingCity || 'Dest'}
                                  </button>
                                )}
                                {item.stage === 'at_dest_hub' && (
                                  <button
                                    type="button"
                                    disabled={busyId === item.dispatchId}
                                    onClick={() =>
                                      void handleHubStatusScan(
                                        item,
                                        'OUT_FOR_DELIVERY',
                                        `${item.courierPartner || 'Hub'} agent out for delivery`
                                      )
                                    }
                                    className="flex-1 min-h-[34px] px-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    Hub: Out for Delivery
                                  </button>
                                )}
                                {item.stage === 'hub_out_for_delivery' && (
                                  <button
                                    type="button"
                                    disabled={busyId === item.dispatchId}
                                    onClick={() =>
                                      void handleHubStatusScan(
                                        item,
                                        'DELIVERED',
                                        `Delivered in ${item.shippingCity} by ${item.courierPartner || 'Hub'}`
                                      )
                                    }
                                    className="flex-1 min-h-[34px] px-2.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    Hub: Mark Delivered
                                  </button>
                                )}
                              </div>

                              {partnerEvents.length > 0 && (
                                <div className="bg-white border border-[#DBEAFE] p-2 space-y-1 max-h-28 overflow-y-auto">
                                  {partnerEvents.slice(-3).reverse().map((ev, eIdx) => (
                                    <p key={`${ev.at}-${eIdx}`} className="text-[10px] text-[#334155]">
                                      <strong className="font-mono text-[#1D4ED8]">{ev.status}</strong> · {ev.hubName} ({ev.city}) — {ev.note}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {item.stage === 'taken' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'delivered')}
                              className="gloss-btn w-full min-h-[42px] px-3.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>
                                {busyId === item.dispatchId ? 'Closing...' : '3. Mark Delivered & Close'}
                              </span>
                            </motion.button>
                          )}

                          {(item.stage === 'ready_for_pickup' ||
                            item.stage === 'picked' ||
                            item.stage === 'taken' ||
                            isHubStage) && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.97 }}
                              disabled={busyId === item.dispatchId}
                              onClick={() => void handleAdvance(item, 'returning_to_seller')}
                              className="w-full min-h-[38px] px-3 border border-[#FCA5A5] bg-white hover:bg-[#FEF2F2] text-[#DC2626] text-xs font-medium inline-flex items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-60"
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
                              className="gloss-btn w-full min-h-[42px] px-3.5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-60"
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
