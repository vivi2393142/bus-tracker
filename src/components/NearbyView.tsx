import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Bike, Bus, LocateFixed, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import type {
  BusEta,
  NearbyBikeStation,
  NearbyBusStop,
  TdxCityScope,
} from '../types/tdx';
import {
  fetchNearbyBusStops,
  fetchNearbyYouBike,
  fetchStopOtherRoutes,
} from '../lib/tdxClient';
import { formatBusEta } from '../lib/etaFormatter';
import { createAdaptiveTileLayer } from '../lib/mapTiles';

interface NearbyViewProps {
  initialCenter?: { lat: number; lon: number; label?: string; mode?: 'bus' | 'bike' } | null;
  onSelectRoute: (city: TdxCityScope, routeUID: string, routeName: string) => void;
}

const DEFAULT_TAIPEI_CENTER = { lat: 25.0478, lon: 121.517 }; // 台北車站預設中心

export function NearbyView({ initialCenter, onSelectRoute }: NearbyViewProps) {
  const [mode, setMode] = useState<'bus' | 'bike'>(initialCenter?.mode ?? 'bus');
  const [center, setCenter] = useState<{ lat: number; lon: number; label?: string }>(
    initialCenter ?? DEFAULT_TAIPEI_CENTER
  );
  const [busStops, setBusStops] = useState<NearbyBusStop[]>([]);
  const [bikeStations, setBikeStations] = useState<NearbyBikeStation[]>([]);
  const [loading, setLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const [expandedStopUid, setExpandedStopUid] = useState<string | null>(null);
  const [stopEtas, setStopEtas] = useState<Record<string, BusEta[]>>({});
  const [loadingStopUid, setLoadingStopUid] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const loadNearbyData = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setLocError(null);
    try {
      const [stops, bikes] = await Promise.all([
        fetchNearbyBusStops(lat, lon, 500),
        fetchNearbyYouBike(lat, lon, 600),
      ]);
      setBusStops(stops);
      setBikeStations(bikes);
    } catch (err) {
      setLocError(err instanceof Error ? err.message : '無法載入附近資料');
    } finally {
      setLoading(false);
    }
  }, []);

  const requestGpsLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocError('瀏覽器不支援定位，顯示預設位置');
      void loadNearbyData(center.lat, center.lon);
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCenter(next);
        void loadNearbyData(next.lat, next.lon);
      },
      () => {
        setLocError('尚未取得定位權限，顯示預設位置附近站牌');
        void loadNearbyData(center.lat, center.lon);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [center.lat, center.lon, loadNearbyData]);

  useEffect(() => {
    if (initialCenter) {
      setCenter(initialCenter);
      if (initialCenter.mode) setMode(initialCenter.mode);
      void loadNearbyData(initialCenter.lat, initialCenter.lon);
    } else {
      requestGpsLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCenter]);

  // 初始化 Leaflet 地圖
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.lat, center.lon],
      zoom: 16,
      zoomControl: false,
      attributionControl: false,
    });

    createAdaptiveTileLayer().addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 更新地圖中心與標記點
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    map.setView([center.lat, center.lon], 16, { animate: true });
    layer.clearLayers();

    // 使用者目前位置（亮藍色光環＋藍點，與站牌/YouBike明顯區隔）
    L.circleMarker([center.lat, center.lon], {
      radius: 18,
      color: '#3b82f6',
      weight: 1,
      opacity: 0.4,
      fillColor: '#3b82f6',
      fillOpacity: 0.16,
    }).addTo(layer);

    L.circleMarker([center.lat, center.lon], {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#3b82f6',
      fillOpacity: 1,
    })
      .bindPopup(center.label ?? '你的位置')
      .addTo(layer);

    if (mode === 'bus') {
      for (const s of busStops) {
        L.circleMarker([s.StopPosition.PositionLat, s.StopPosition.PositionLon], {
          radius: 6,
          color: '#ffffff',
          weight: 2,
          fillColor: '#17161a',
          fillOpacity: 0.9,
        })
          .bindPopup(`${s.StopName.Zh_tw} (${s.distanceMeters}m)`)
          .addTo(layer);
      }
    } else {
      for (const b of bikeStations) {
        L.circleMarker([b.StationPosition.PositionLat, b.StationPosition.PositionLon], {
          radius: 7,
          color: '#ffffff',
          weight: 2,
          fillColor: b.AvailableRentBikes > 0 ? '#8a2233' : '#6b6a72',
          fillOpacity: 0.9,
        })
          .bindPopup(
            `${b.StationName.Zh_tw.replace('YouBike2.0_', '')}<br/>可借 ${b.AvailableRentBikes} · 可還 ${b.AvailableReturnBikes}`
          )
          .addTo(layer);
      }
    }
  }, [center, mode, busStops, bikeStations]);

  const handleToggleStop = async (stop: NearbyBusStop) => {
    if (expandedStopUid === stop.StopUID) {
      setExpandedStopUid(null);
      return;
    }
    setExpandedStopUid(stop.StopUID);

    if (!stop.City) return;
    setLoadingStopUid(stop.StopUID);
    try {
      const etas = await fetchStopOtherRoutes(stop.City, stop.StopUID);
      etas.sort(
        (a, b) =>
          (a.EstimateTime ?? Number.MAX_SAFE_INTEGER) -
          (b.EstimateTime ?? Number.MAX_SAFE_INTEGER)
      );
      setStopEtas((prev) => ({ ...prev, [stop.StopUID]: etas }));
    } catch {
      setStopEtas((prev) => ({ ...prev, [stop.StopUID]: [] }));
    } finally {
      setLoadingStopUid(null);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 地圖容器 */}
      <div className="card-embedded rounded-xl overflow-hidden relative">
        <div
          ref={mapContainerRef}
          className={`w-full z-0 transition-[height] duration-200 ${
            isMapExpanded ? 'h-[62dvh]' : 'h-64'
          }`}
        />
        <div className="absolute top-2.5 left-2.5 z-10">
          <button
            type="button"
            onClick={() => {
              setIsMapExpanded((prev) => !prev);
              setTimeout(() => mapRef.current?.invalidateSize(), 220);
            }}
            className="card-embedded px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-ink flex items-center gap-1 active:bg-neutral-pill"
            aria-label={isMapExpanded ? '縮小地圖' : '放大地圖'}
          >
            {isMapExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-oxblood" />
                <span>縮小</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-oxblood" />
                <span>放大</span>
              </>
            )}
          </button>
        </div>
        <div className="absolute top-2.5 right-2.5 z-10 flex gap-1.5">
          <button
            type="button"
            onClick={requestGpsLocation}
            className="card-embedded px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-ink flex items-center gap-1 active:bg-neutral-pill"
          >
            <LocateFixed className="w-3.5 h-3.5 text-oxblood" />
            <span>定位</span>
          </button>
          <button
            type="button"
            onClick={() => void loadNearbyData(center.lat, center.lon)}
            disabled={loading}
            className="card-embedded p-1.5 rounded-lg text-ink active:bg-neutral-pill"
            aria-label="重新整理"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {locError && (
        <p className="font-mono-label text-[11px] text-muted">{locError}</p>
      )}

      {/* 切換公車站牌 / YouBike 2.0 */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode('bus')}
          className={`flex-1 py-2 rounded-lg text-[13px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            mode === 'bus'
              ? 'bg-ink text-ground'
              : 'card-embedded text-muted'
          }`}
        >
          <Bus className="w-4 h-4" />
          <span>附近站牌 ({busStops.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('bike')}
          className={`flex-1 py-2 rounded-lg text-[13px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            mode === 'bike'
              ? 'bg-oxblood text-white'
              : 'card-embedded text-muted'
          }`}
        >
          <Bike className="w-4 h-4" />
          <span>YouBike 2.0 ({bikeStations.length})</span>
        </button>
      </div>

      {/* 列表內容 */}
      {mode === 'bus' ? (
        <div className="space-y-2">
          {busStops.length === 0 && !loading ? (
            <p className="text-[13px] text-muted py-6 text-center">
              附近 500m 內查無公車站牌
            </p>
          ) : (
            busStops.map((stop) => {
              const isExpanded = expandedStopUid === stop.StopUID;
              const etas = stopEtas[stop.StopUID] ?? [];
              return (
                <div key={stop.StopUID} className="card-embedded rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => void handleToggleStop(stop)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left active:bg-ground"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-[15px] font-medium text-ink truncate">
                        {stop.StopName.Zh_tw}
                      </p>
                      {stop.StopAddress && (
                        <p className="text-[12px] text-muted truncate mt-0.5">
                          {stop.StopAddress}
                        </p>
                      )}
                    </div>
                    <span className="font-mono-label text-[12px] text-oxblood shrink-0">
                      {stop.distanceMeters}m
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-hairline bg-ground/50 divide-y divide-hairline">
                      {loadingStopUid === stop.StopUID ? (
                        <p className="font-mono-label text-[11px] text-muted p-3 text-center">
                          LOADING LIVE BUSES...
                        </p>
                      ) : etas.length === 0 ? (
                        <p className="text-[12px] text-muted p-3 text-center">
                          目前無即時動態資料
                        </p>
                      ) : (
                        etas.map((eta) => {
                          const formatted = formatBusEta({
                            eta,
                            direction: eta.Direction,
                            stopUID: eta.StopUID,
                          });
                          return (
                            <button
                              key={`${eta.RouteUID}-${eta.Direction}`}
                              type="button"
                              onClick={() =>
                                stop.City &&
                                onSelectRoute(stop.City, eta.RouteUID, eta.RouteName.Zh_tw)
                              }
                              className="w-full px-4 py-2.5 flex items-center justify-between text-left active:bg-neutral-pill"
                            >
                              <span className="font-mono-label text-[14px] font-bold text-ink">
                                {eta.RouteName.Zh_tw}
                              </span>
                              <span
                                className={`font-mono-label text-[12px] px-2 py-0.5 rounded ${
                                  formatted.isUrgent
                                    ? 'bg-oxblood text-white'
                                    : 'bg-neutral-pill text-ink'
                                }`}
                              >
                                {formatted.label}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {bikeStations.length === 0 && !loading ? (
            <p className="text-[13px] text-muted py-6 text-center">
              附近 600m 內查無 YouBike 2.0 站點
            </p>
          ) : (
            bikeStations.map((st) => (
              <div
                key={st.StationUID}
                className="card-embedded rounded-xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-[15px] font-medium text-ink truncate">
                      {st.StationName.Zh_tw.replace(/^YouBike2\.0_/, '')}
                    </p>
                    <span className="font-mono-label text-[11px] text-muted shrink-0">
                      {st.distanceMeters}m
                    </span>
                  </div>
                  {st.StationAddress?.Zh_tw && (
                    <p className="text-[12px] text-muted truncate mt-0.5">
                      {st.StationAddress.Zh_tw}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-center px-2.5 py-1 rounded-lg bg-ground border border-hairline">
                    <span className="block text-[10px] text-muted">可借</span>
                    <span
                      className={`font-mono-label text-[15px] font-bold ${
                        st.AvailableRentBikes > 0 ? 'text-oxblood' : 'text-muted'
                      }`}
                    >
                      {st.AvailableRentBikes}
                    </span>
                  </div>
                  <div className="text-center px-2.5 py-1 rounded-lg bg-ground border border-hairline">
                    <span className="block text-[10px] text-muted">可還</span>
                    <span className="font-mono-label text-[15px] font-bold text-ink">
                      {st.AvailableReturnBikes}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
