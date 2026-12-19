import { Bike, Compass, LocateFixed, MapPin, Minus, Navigation, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appConfig } from '../config/appConfig';

export interface GeoapifyMarkerPin {
  id: string;
  label: string;
  subtitle?: string;
  lat: number;
  lng: number;
  badge?: string;
  distanceKm?: number;
  accentColor?: string;
}

export interface GeoapifyRoutePoint {
  lat: number;
  lng: number;
}

interface GeoapifyMapProps {
  centerLat: number;
  centerLng: number;
  buyerLabel?: string;
  hasBuyerCoords?: boolean;
  markers: GeoapifyMarkerPin[];
  selectedMarkerId?: string | null;
  onSelectMarker?: (marker: GeoapifyMarkerPin) => void;
  routePath?: GeoapifyRoutePoint[];
  remainingRoutePath?: GeoapifyRoutePoint[];
  gpsTrailPath?: GeoapifyRoutePoint[];
  riderPosition?: {
    lat: number;
    lng: number;
    label?: string;
    etaMinutes?: number;
    accuracyMeters?: number;
    speedKmh?: number;
    headingDeg?: number;
    isLiveGps?: boolean;
  } | null;
  initialZoom?: number;
  isCourierRoute?: boolean;
  heightClassName?: string;
}

function computeFitZoom(
  points: Array<{ lat: number; lng: number }>,
  width: number,
  height: number,
  fallbackZoom: number
): number {
  const valid = points.filter((p) => isValidCoord(p.lat, p.lng));
  if (valid.length < 2) return fallbackZoom;
  let minLat = valid[0].lat;
  let maxLat = valid[0].lat;
  let minLng = valid[0].lng;
  let maxLng = valid[0].lng;
  for (const p of valid) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;
  if (latSpan < 0.002 && lngSpan < 0.002) return Math.max(fallbackZoom, 13);

  for (let z = 15; z >= 4; z -= 1) {
    const pMin = latLngToWorldPx(maxLat, minLng, z);
    const pMax = latLngToWorldPx(minLat, maxLng, z);
    const pxW = Math.abs(pMax.x - pMin.x);
    const pxH = Math.abs(pMax.y - pMin.y);
    if (pxW <= Math.max(120, width * 0.68) && pxH <= Math.max(120, height * 0.64)) {
      return z;
    }
  }
  return 4;
}

const TILE_SIZE = 256;

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Zero-dependency interactive Geoapify slippy map (osm-bright tiles + interactive clickable pins).
 * Used across Kirana, Food, Medicines, and Service dispatch maps.
 */
export function GeoapifyMap({
  centerLat,
  centerLng,
  buyerLabel = 'Your Location',
  hasBuyerCoords = false,
  markers,
  selectedMarkerId,
  onSelectMarker,
  routePath,
  remainingRoutePath,
  gpsTrailPath,
  riderPosition = null,
  initialZoom = 12,
  isCourierRoute = false,
  heightClassName = 'h-[360px] sm:h-[430px]',
}: GeoapifyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 400 });
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [followRider, setFollowRider] = useState(false);
  const [tileErrors, setTileErrors] = useState(0);

  const selectedPin = useMemo(
    () => markers.find((m) => m.id === selectedMarkerId && isValidCoord(m.lat, m.lng)) || null,
    [markers, selectedMarkerId]
  );

  const allBoundsPoints = useMemo(() => {
    const pts: Array<{ lat: number; lng: number }> = [];
    if (hasBuyerCoords && isValidCoord(centerLat, centerLng)) {
      pts.push({ lat: centerLat, lng: centerLng });
    }
    if (routePath) {
      for (const p of routePath) {
        if (isValidCoord(p.lat, p.lng)) pts.push(p);
      }
    }
    if (riderPosition && isValidCoord(riderPosition.lat, riderPosition.lng)) {
      pts.push({ lat: riderPosition.lat, lng: riderPosition.lng });
    }
    if (gpsTrailPath) {
      for (const p of gpsTrailPath) {
        if (isValidCoord(p.lat, p.lng)) pts.push(p);
      }
    }
    for (const m of markers) {
      if (isValidCoord(m.lat, m.lng)) pts.push({ lat: m.lat, lng: m.lng });
    }
    return pts;
  }, [hasBuyerCoords, centerLat, centerLng, routePath, riderPosition, gpsTrailPath, markers]);

  const effectiveCenter = useMemo(() => {
    if (followRider && riderPosition && isValidCoord(riderPosition.lat, riderPosition.lng)) {
      return { lat: riderPosition.lat, lng: riderPosition.lng };
    }
    if (routePath && routePath.length >= 2 && hasBuyerCoords && isValidCoord(centerLat, centerLng)) {
      let minLat = centerLat;
      let maxLat = centerLat;
      let minLng = centerLng;
      let maxLng = centerLng;
      for (const p of routePath) {
        if (!isValidCoord(p.lat, p.lng)) continue;
        if (p.lat < minLat) minLat = p.lat;
        if (p.lat > maxLat) maxLat = p.lat;
        if (p.lng < minLng) minLng = p.lng;
        if (p.lng > maxLng) maxLng = p.lng;
      }
      return {
        lat: (minLat + maxLat) / 2,
        lng: (minLng + maxLng) / 2,
      };
    }
    if (selectedPin) return { lat: selectedPin.lat, lng: selectedPin.lng };
    if (hasBuyerCoords && isValidCoord(centerLat, centerLng)) {
      return { lat: centerLat, lng: centerLng };
    }
    const firstValid = markers.find((m) => isValidCoord(m.lat, m.lng));
    if (firstValid) return { lat: firstValid.lat, lng: firstValid.lng };
    return appConfig.maps.defaultCenter;
  }, [followRider, riderPosition, routePath, selectedPin, hasBuyerCoords, centerLat, centerLng, markers]);

  const fitZoom = useMemo(
    () => computeFitZoom(allBoundsPoints, size.width, size.height, initialZoom),
    [allBoundsPoints, size.width, size.height, initialZoom]
  );

  const boundsKey = `${routePath?.length || 0}-${hasBuyerCoords ? centerLat.toFixed(2) : 'x'}-${markers.length}`;
  useEffect(() => {
    setManualZoom(null);
  }, [boundsKey]);

  const zoom = manualZoom ?? fitZoom;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const apiKey = appConfig.maps.geoapifyApiKey;
  const centerWorld = latLngToWorldPx(effectiveCenter.lat, effectiveCenter.lng, zoom);
  const maxTiles = Math.pow(2, zoom);

  const tiles = useMemo(() => {
    const cols = Math.ceil(size.width / TILE_SIZE) + 2;
    const rows = Math.ceil(size.height / TILE_SIZE) + 2;
    const centerTileX = Math.floor(centerWorld.x / TILE_SIZE);
    const centerTileY = Math.floor(centerWorld.y / TILE_SIZE);
    const offsetX = centerTileX * TILE_SIZE - centerWorld.x + size.width / 2;
    const offsetY = centerTileY * TILE_SIZE - centerWorld.y + size.height / 2;

    const list: { key: string; url: string; left: number; top: number }[] = [];
    const halfCols = Math.ceil(cols / 2);
    const halfRows = Math.ceil(rows / 2);

    for (let dx = -halfCols; dx <= halfCols; dx += 1) {
      for (let dy = -halfRows; dy <= halfRows; dy += 1) {
        const tx = ((centerTileX + dx) % maxTiles + maxTiles) % maxTiles;
        const ty = centerTileY + dy;
        if (ty < 0 || ty >= maxTiles) continue;
        const left = offsetX + dx * TILE_SIZE;
        const top = offsetY + dy * TILE_SIZE;
        const url = `https://maps.geoapify.com/v1/tile/osm-bright/${zoom}/${tx}/${ty}.png?apiKey=${encodeURIComponent(
          apiKey
        )}`;
        list.push({ key: `${zoom}-${tx}-${ty}-${dx}-${dy}`, url, left, top });
      }
    }
    return list;
  }, [size.width, size.height, centerWorld.x, centerWorld.y, zoom, maxTiles, apiKey]);

  const projectPoint = (lat: number, lng: number) => {
    const world = latLngToWorldPx(lat, lng, zoom);
    return {
      x: world.x - centerWorld.x + size.width / 2,
      y: world.y - centerWorld.y + size.height / 2,
    };
  };

  const buyerPos =
    hasBuyerCoords && isValidCoord(centerLat, centerLng) ? projectPoint(centerLat, centerLng) : null;

  const projectedRoutePoints = useMemo(() => {
    if (!routePath || routePath.length < 2) return [];
    return routePath
      .filter((pt) => isValidCoord(pt.lat, pt.lng))
      .map((pt) => projectPoint(pt.lat, pt.lng));
  }, [routePath, centerWorld.x, centerWorld.y, zoom, size.width, size.height]);

  const projectedRemainingPoints = useMemo(() => {
    if (!remainingRoutePath || remainingRoutePath.length < 2) return [];
    return remainingRoutePath
      .filter((pt) => isValidCoord(pt.lat, pt.lng))
      .map((pt) => projectPoint(pt.lat, pt.lng));
  }, [remainingRoutePath, centerWorld.x, centerWorld.y, zoom, size.width, size.height]);

  const projectedTrailPoints = useMemo(() => {
    if (!gpsTrailPath || gpsTrailPath.length < 2) return [];
    return gpsTrailPath
      .filter((pt) => isValidCoord(pt.lat, pt.lng))
      .map((pt) => projectPoint(pt.lat, pt.lng));
  }, [gpsTrailPath, centerWorld.x, centerWorld.y, zoom, size.width, size.height]);

  const riderAccuracyRadiusPx = useMemo(() => {
    const acc = riderPosition?.accuracyMeters;
    if (!acc || acc <= 0 || !riderPosition || !isValidCoord(riderPosition.lat, riderPosition.lng)) {
      return 0;
    }
    const metersPerPixel =
      (156543.03392 * Math.cos((riderPosition.lat * Math.PI) / 180)) / Math.pow(2, zoom);
    if (!Number.isFinite(metersPerPixel) || metersPerPixel <= 0) return 0;
    return Math.min(72, Math.max(18, Math.round(acc / metersPerPixel)));
  }, [riderPosition, zoom]);

  const riderPos =
    riderPosition && isValidCoord(riderPosition.lat, riderPosition.lng)
      ? projectPoint(riderPosition.lat, riderPosition.lng)
      : null;

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${heightClassName} bg-[#EFECE6] overflow-hidden select-none`}
    >
      {/* Geoapify Slippy Map Tile Layer */}
      {tiles.map((t) => (
        <img
          key={t.key}
          src={t.url}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setTileErrors((c) => c + 1)}
          style={{
            position: 'absolute',
            left: `${Math.round(t.left)}px`,
            top: `${Math.round(t.top)}px`,
            width: `${TILE_SIZE}px`,
            height: `${TILE_SIZE}px`,
          }}
          className="pointer-events-none max-w-none"
        />
      ))}

      {/* Subtle fallback grid if browser blocks external tiles offline */}
      {tileErrors > tiles.length / 2 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(#D5CEC3_1px,transparent_1px)] [background-size:20px_20px] opacity-65"
        />
      )}

      {/* Geo Maps Route & GPS Breadcrumb Polylines */}
      {(projectedRoutePoints.length >= 2 || projectedRemainingPoints.length >= 2 || projectedTrailPoints.length >= 2) && (
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          viewBox={`0 0 ${Math.max(1, size.width)} ${Math.max(1, size.height)}`}
        >
          {projectedRoutePoints.length >= 2 && (
            <>
              <polyline
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={projectedRemainingPoints.length >= 2 ? 0.5 : 0.9}
                points={projectedRoutePoints.map((p) => `${p.x},${p.y}`).join(' ')}
              />
              <polyline
                fill="none"
                stroke={projectedRemainingPoints.length >= 2 ? '#CBD5E1' : '#9E1B32'}
                strokeWidth={projectedRemainingPoints.length >= 2 ? '3.5' : '4'}
                strokeDasharray="8 6"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={projectedRoutePoints.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            </>
          )}

          {projectedTrailPoints.length >= 2 && (
            <polyline
              fill="none"
              stroke="#16A34A"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.92"
              points={projectedTrailPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            />
          )}

          {projectedRemainingPoints.length >= 2 && (
            <>
              <polyline
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.9"
                points={projectedRemainingPoints.map((p) => `${p.x},${p.y}`).join(' ')}
              />
              <polyline
                fill="none"
                stroke="#9E1B32"
                strokeWidth="4"
                strokeDasharray="8 6"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={projectedRemainingPoints.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            </>
          )}
        </svg>
      )}

      {/* Live Animated GPS Rider Pin */}
      {riderPos && (
        <div
          style={{ left: `${riderPos.x}px`, top: `${riderPos.y}px` }}
          className="absolute -translate-x-1/2 -translate-y-full z-30 pointer-events-none transition-all duration-700 ease-out"
        >
          <div className="flex flex-col items-center">
            <span className="px-2 py-0.5 bg-[#171514] text-[#FDE68A] text-[10px] font-semibold shadow-lg whitespace-nowrap mb-1 border border-[#FDE68A]/50 inline-flex items-center gap-1">
              {riderPosition?.isLiveGps && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse inline-block" />
              )}
              <span>{riderPosition?.label || 'Rider Live'}</span>
              {typeof riderPosition?.speedKmh === 'number' && riderPosition.speedKmh >= 2
                ? ` · ${Math.round(riderPosition.speedKmh)} km/h`
                : ''}
              {typeof riderPosition?.etaMinutes === 'number' && riderPosition.etaMinutes > 0
                ? ` · ${riderPosition.etaMinutes} min`
                : ''}
            </span>
            <div className="relative flex items-center justify-center">
              {riderAccuracyRadiusPx > 0 && (
                <span
                  style={{
                    width: `${riderAccuracyRadiusPx * 2}px`,
                    height: `${riderAccuracyRadiusPx * 2}px`,
                  }}
                  className="absolute rounded-full bg-[#2563EB]/15 border border-[#2563EB]/35 pointer-events-none"
                />
              )}
              <span className="absolute w-10 h-10 rounded-full bg-[#EA580C]/30 animate-ping" />
              <span
                style={
                  typeof riderPosition?.headingDeg === 'number' && riderPosition.headingDeg > 0
                    ? { transform: `rotate(${Math.round(riderPosition.headingDeg)}deg)` }
                    : undefined
                }
                className="w-8 h-8 rounded-full bg-[#EA580C] text-white border-2 border-white shadow-lg flex items-center justify-center"
              >
                <Bike className={`w-4 h-4 ${isCourierRoute ? 'hidden' : ''}`} />
                {isCourierRoute && <Navigation className="w-4 h-4" />}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Buyer / Customer Pin */}
      {buyerPos && (
        <div
          style={{ left: `${buyerPos.x}px`, top: `${buyerPos.y}px` }}
          className="absolute -translate-x-1/2 -translate-y-full z-20 pointer-events-none"
        >
          <div className="flex flex-col items-center">
            <span className="px-2 py-0.5 bg-[#9E1B32] text-white text-[10px] font-semibold shadow-md whitespace-nowrap mb-1">
              You · {buyerLabel}
            </span>
            <div className="relative flex items-center justify-center">
              <span className="absolute w-9 h-9 rounded-full bg-[#9E1B32]/25 animate-ping" />
              <span className="w-4 h-4 rounded-full bg-[#9E1B32] border-2 border-white shadow-md" />
            </div>
          </div>
        </div>
      )}

      {/* Vendor / Kitchen / Kirana / Pharmacy / Service Partner Pins */}
      {markers
        .filter((m) => isValidCoord(m.lat, m.lng))
        .map((marker) => {
          const pos = projectPoint(marker.lat, marker.lng);
          const isSelected = selectedMarkerId === marker.id;
          return (
            <button
              key={marker.id}
              type="button"
              onClick={() => onSelectMarker?.(marker)}
              style={{
                left: `${pos.x}px`,
                top: `${pos.y}px`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-full cursor-pointer transition-transform ${
                isSelected ? 'z-30 scale-110' : 'z-10 hover:z-25 hover:scale-105'
              }`}
              title={`${marker.label}${marker.subtitle ? ` — ${marker.subtitle}` : ''}`}
            >
              <div className="flex flex-col items-center">
                <span
                  style={{
                    backgroundColor: isSelected ? '#171514' : marker.accentColor || '#047857',
                  }}
                  className="px-2 py-0.5 text-[10px] font-semibold text-white shadow-md whitespace-nowrap border border-white/80"
                >
                  {marker.label}
                  {typeof marker.distanceKm === 'number' && marker.distanceKm >= 0
                    ? ` · ${marker.distanceKm.toFixed(1)} km`
                    : ''}
                </span>
                <MapPin
                  style={{ color: isSelected ? '#171514' : marker.accentColor || '#047857' }}
                  className="w-5 h-5 fill-white drop-shadow"
                />
              </div>
            </button>
          );
        })}

      {/* Zoom & Follow Rider Controls */}
      <div className="absolute top-3 right-3 z-30 flex flex-col bg-white border border-[#DCD5CA] shadow-md">
        <button
          type="button"
          onClick={() => setManualZoom((z) => Math.min(16, (z ?? fitZoom) + 1))}
          aria-label="Zoom in map"
          className="w-8 h-8 flex items-center justify-center text-[#171514] hover:bg-[#FAF9F7] border-b border-[#EFECE6] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setManualZoom((z) => Math.max(3, (z ?? fitZoom) - 1))}
          aria-label="Zoom out map"
          className="w-8 h-8 flex items-center justify-center text-[#171514] hover:bg-[#FAF9F7] border-b border-[#EFECE6] cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        {riderPosition && isValidCoord(riderPosition.lat, riderPosition.lng) && (
          <button
            type="button"
            onClick={() => {
              setFollowRider((prev) => !prev);
              if (!followRider) setManualZoom((z) => Math.max(14, z ?? fitZoom));
            }}
            aria-label="Follow live rider GPS"
            title={followRider ? 'Stop following rider' : 'Center & follow live rider GPS'}
            className={`w-8 h-8 flex items-center justify-center border-b border-[#EFECE6] cursor-pointer ${
              followRider ? 'bg-[#EA580C] text-white' : 'text-[#EA580C] hover:bg-[#FAF9F7]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setFollowRider(false);
            setManualZoom(null);
          }}
          aria-label="Reset map zoom"
          className="w-8 h-8 flex items-center justify-center text-[#9E1B32] hover:bg-[#FAF9F7] cursor-pointer"
        >
          <LocateFixed className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Powered by Geoapify Tag */}
      <div className="absolute bottom-2.5 right-2.5 z-20 px-2 py-0.5 bg-white/90 border border-[#E7E3DC] text-[10px] font-mono text-[#57524C] pointer-events-none">
        Geoapify Live Map · Zoom {zoom}x
      </div>
    </div>
  );
}
