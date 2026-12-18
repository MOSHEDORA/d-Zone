import { AnimatePresence, motion } from 'motion/react';
import {
  Bike,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  RefreshCw,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchRealtimeOrderTrack, type RealtimeOrderTrackData } from '../lib/commerceOpsClient';
import { subscribeRealtimeTopic } from '../lib/firebase';
import { GeoapifyMap } from './GeoapifyMap';

interface LiveOrderTrackModalProps {
  orderRef: string | null;
  onClose: () => void;
}

const TRACK_STAGES = [
  { id: 'placed', label: 'Order Placed' },
  { id: 'ready_for_pickup', label: 'Packed' },
  { id: 'picked', label: 'Picked Up' },
  { id: 'taken', label: 'On the Way' },
  { id: 'delivered', label: 'Delivered' },
];

export function LiveOrderTrackModal({ orderRef, onClose }: LiveOrderTrackModalProps) {
  const [data, setData] = useState<RealtimeOrderTrackData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pulsePhase, setPulsePhase] = useState(0);

  const loadTrack = useCallback(async () => {
    if (!orderRef) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchRealtimeOrderTrack(orderRef);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch real-time route.');
    } finally {
      setLoading(false);
    }
  }, [orderRef]);

  useEffect(() => {
    // Clear previous order immediately so switching e.g. from Food -> Handloom Saree never shows stale Food data
    setData(null);
    setError('');
    setPulsePhase(0);
    if (!orderRef) return;

    void loadTrack();
    const unsubRealtime = subscribeRealtimeTopic(['delivery', 'orders'], () => void loadTrack());
    const poll = window.setInterval(() => {
      void loadTrack();
    }, 5000);
    return () => {
      unsubRealtime();
      window.clearInterval(poll);
    };
  }, [orderRef, loadTrack]);

  // Smooth live progress animation along active route while in transit
  useEffect(() => {
    if (!orderRef || !data) return;
    if (data.stage === 'delivered' || data.stage === 'placed') return;
    const t = window.setInterval(() => {
      setPulsePhase((p) => (p + 1) % 6);
    }, 2500);
    return () => window.clearInterval(t);
  }, [orderRef, data]);

  const isHyperlocal = useMemo(() => {
    if (!data) return true;
    if (data.vertical === 'kirana' || data.vertical === 'food' || data.vertical === 'medicines') {
      return true;
    }
    if (data.vertical === 'others') return false;
    return Boolean(data.sameDayDelivery);
  }, [data]);

  const verticalBadge = useMemo(() => {
    const v = data?.vertical || 'others';
    if (v === 'kirana') return 'KIRANA EXPRESS';
    if (v === 'food') return 'FOOD DELIVERY';
    if (v === 'medicines') return 'PHARMACY URGENT';
    return 'MARKETPLACE COURIER';
  }, [data?.vertical]);

  const etaDisplayText = useMemo(() => {
    if (!data) return '';
    if (data.stage === 'delivered') return 'Delivered';
    if (isHyperlocal) {
      return `~${data.etaMinutes} mins (${data.remainingDistanceKm.toFixed(1)} km left)`;
    }
    if (data.remainingDistanceKm > 60) {
      const estDays = Math.max(2, Math.min(6, Math.ceil(data.remainingDistanceKm / 350)));
      return `${data.deliverySla || `Delivery in ${estDays} Days`} · ${Math.round(data.remainingDistanceKm)} km route`;
    }
    return `~${data.etaMinutes} mins (${data.remainingDistanceKm.toFixed(1)} km left)`;
  }, [data, isHyperlocal]);

  const effectiveRiderPos = useMemo(() => {
    if (!data) return null;
    const fallbackLabel = isHyperlocal ? 'Delivery Rider' : 'Courier Hub';
    const etaChip = isHyperlocal ? data.etaMinutes : undefined;
    if (data.lastLocationUpdatedAt || !data.waypoints || data.waypoints.length < 3) {
      return {
        lat: data.riderLat,
        lng: data.riderLng,
        label: data.deliveryBoyName || fallbackLabel,
        etaMinutes: etaChip,
      };
    }
    if (data.stage === 'taken' || data.stage === 'picked') {
      const baseRatio = data.stage === 'taken' ? 0.62 : 0.28;
      const offsetRatio = Math.min(0.94, baseRatio + pulsePhase * 0.025);
      const idx = Math.min(
        data.waypoints.length - 1,
        Math.max(0, Math.floor(offsetRatio * (data.waypoints.length - 1)))
      );
      const pt = data.waypoints[idx];
      return {
        lat: pt.lat,
        lng: pt.lng,
        label: data.deliveryBoyName || (isHyperlocal ? 'Rider En Route' : 'Transit En Route'),
        etaMinutes: etaChip,
      };
    }
    return {
      lat: data.riderLat,
      lng: data.riderLng,
      label: data.stage === 'delivered' ? 'Delivered' : data.deliveryBoyName || `At ${data.storeName}`,
      etaMinutes: etaChip,
    };
  }, [data, pulsePhase, isHyperlocal]);

  const stageIdx = useMemo(() => {
    if (!data) return 0;
    const idx = TRACK_STAGES.findIndex((s) => s.id === data.stage);
    if (idx >= 0) return idx;
    if (data.stage === 'shipped' || data.stage === 'out_for_delivery') return 3;
    return 0;
  }, [data]);

  const headlineText = useMemo(() => {
    if (!data) return 'Fetching Real-Time Route...';
    if (data.stage === 'delivered') return 'Delivered at Your Doorstep';
    if (data.stage === 'taken' || data.stage === 'out_for_delivery' || data.stage === 'shipped') {
      return isHyperlocal
        ? `On the way · Arriving in ${data.etaMinutes} mins`
        : `In Transit · ${etaDisplayText}`;
    }
    if (data.stage === 'picked') {
      return isHyperlocal ? `Rider Picked Up · ${data.etaMinutes} mins away` : 'Picked Up by Courier Partner';
    }
    if (data.stage === 'ready_for_pickup') {
      return isHyperlocal ? `Order Packed · Rider arriving (${data.etaMinutes} mins)` : 'Packed · Awaiting Dispatch Pickup';
    }
    return `Preparing "${data.productTitle}" at ${data.storeName}`;
  }, [data, isHyperlocal, etaDisplayText]);

  return (
    <AnimatePresence>
      {orderRef && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#171514]/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-3xl bg-white border border-[#E7E3DC] shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#171514] via-[#2C1419] to-[#9E1B32] text-white px-4 sm:px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#E8D5B0]">
                  <span className="inline-flex items-center gap-1">
                    <Navigation className="w-3.5 h-3.5" />
                    {verticalBadge}
                  </span>
                  {data && (
                    <>
                      <span>·</span>
                      <span className="px-1.5 py-0.5 bg-white/15 text-white font-semibold">
                        {data.orderNumber}
                      </span>
                      {data.trackingCode && <span>Ref: {data.trackingCode}</span>}
                    </>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-semibold mt-1 line-clamp-2">{headlineText}</h2>
                {data && (
                  <p className="text-xs text-white/80 mt-0.5 truncate">
                    {data.productTitle} · Distance: {Number(data.remainingDistanceKm || 0).toFixed(1)} km
                    {data.deliverySla ? ` · ${data.deliverySla}` : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadTrack()}
                  disabled={loading}
                  aria-label="Refresh route"
                  className="w-9 h-9 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close live tracker"
                  className="w-9 h-9 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {error && (
              <div className="px-5 py-3 bg-[#FFF1F2] border-b border-[#FECDD3] text-xs text-[#9E1B32]">
                {error}
              </div>
            )}

            {/* Geoapify Real-Time Route Map */}
            {data ? (
              <div className="p-4 sm:p-5 space-y-4">
                <div className="border border-[#E7E3DC] overflow-hidden relative">
                  <GeoapifyMap
                    centerLat={data.dropLat}
                    centerLng={data.dropLng}
                    hasBuyerCoords={true}
                    buyerLabel={data.shippingCity || 'Drop'}
                    routePath={data.waypoints}
                    riderPosition={effectiveRiderPos}
                    isCourierRoute={!isHyperlocal}
                    initialZoom={13}
                    heightClassName="h-[min(42dvh,360px)] min-h-[240px]"
                    markers={[
                      {
                        id: 'pickup-store',
                        label: data.storeName || 'Store Pickup',
                        subtitle: 'Pickup Origin',
                        lat: data.pickupLat,
                        lng: data.pickupLng,
                        accentColor: '#047857',
                      },
                    ]}
                  />
                  <div className="px-3 py-2 bg-[#FAF9F7] border-t border-[#E7E3DC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#57524C]">
                    <span className="inline-flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#047857] inline-block" />
                        Seller Pickup
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C] inline-block" />
                        {isHyperlocal ? 'Rider Live' : 'Courier Transit'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#9E1B32] inline-block" />
                        Your Location
                      </span>
                    </span>
                    <span className="font-mono">
                      Total Route: {Number(data.distanceKm || 0).toFixed(1)} km ·{' '}
                      {data.routeSource === 'geoapify_routing' ? 'Geoapify Road Path' : 'Live Path'}
                    </span>
                  </div>
                </div>

                {/* Live Rider & Milestone Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
                  {TRACK_STAGES.map((st, idx) => {
                    const done = idx <= stageIdx;
                    const active = idx === stageIdx;
                    return (
                      <div
                        key={st.id}
                        className={`p-2 border text-center transition-colors ${
                          done
                            ? active
                              ? 'border-[#9E1B32] bg-[#FFF1F2] text-[#9E1B32] font-semibold'
                              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-medium'
                            : 'border-[#E7E3DC] bg-[#FAF9F7] text-[#8A8178]'
                        }`}
                      >
                        <p className="text-[10px] sm:text-xs truncate">{st.label}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-1">
                    <p className="font-semibold text-[#171514] inline-flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#047857]" />
                      {isHyperlocal ? 'Pickup & Delivery Rider' : 'Seller & Dispatch Partner'}
                    </p>
                    <p className="text-[#4A453F]">From: {data.storeName}</p>
                    <p className="text-[#4A453F] inline-flex items-center gap-1">
                      {isHyperlocal ? (
                        <Bike className="w-3.5 h-3.5 text-[#EA580C]" />
                      ) : (
                        <Truck className="w-3.5 h-3.5 text-[#EA580C]" />
                      )}
                      {isHyperlocal ? 'Rider: ' : 'Carrier: '}
                      <strong>
                        {data.deliveryBoyName ||
                          (isHyperlocal
                            ? 'Assigning nearest rider partner...'
                            : 'Awaiting seller pack & carrier pickup')}
                      </strong>
                    </p>
                    {data.deliveryNote && (
                      <p className="text-[11px] text-[#6A625A]">Note: {data.deliveryNote}</p>
                    )}
                  </div>

                  <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-1">
                    <p className="font-semibold text-[#171514] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#9E1B32]" />
                      Drop Location &amp; ETA
                    </p>
                    <p className="text-[#4A453F]">
                      {data.shippingAddress}, {data.shippingCity} {data.shippingPostalCode}
                    </p>
                    <p className="font-mono font-semibold text-[#171514] inline-flex items-center gap-1">
                      {data.stage === 'delivered' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span>Order Delivered</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 text-[#9E1B32]" />
                          <span>{etaDisplayText}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center text-xs text-[#6A625A]">
                {loading ? 'Loading real-time route map from Geoapify...' : 'Select an order to track.'}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
