import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Clock,
  LocateFixed,
  Map as MapIcon,
  RefreshCw,
} from 'lucide-react';
import {
  CITY_LABELS,
  type BusA1Position,
  type BusEta,
  type BusNearStop,
  type BusRouteStatic,
  type BusSchedule,
  type BusStopItem,
  type BusStopOfRoute,
  type FavoriteGroup,
  type TdxCityScope,
} from '../types/tdx';
import {
  ensureRouteMeta,
  fetchRouteBusPositions,
  fetchRouteLiveStatus,
  fetchRouteSchedule,
  fetchRouteStops,
  getInstantRouteFromCache,
  haversineMeters,
} from '../lib/tdxClient';
import { formatBusEta } from '../lib/etaFormatter';
import { usePullToRefresh } from '../lib/usePullToRefresh';
import { useHorizontalSwipe } from '../lib/useHorizontalSwipe';
import { StopActionSheet } from './StopActionSheet';
import { StopRoutesView } from './StopRoutesView';
import { ScheduleModal } from './ScheduleModal';
import { RouteMapPanel } from './RouteMapPanel';

interface RouteDetailViewProps {
  route: BusRouteStatic;
  initialDirection?: number;
  groups: FavoriteGroup[];
  onToggleFavorite: (
    groupId: string,
    city: TdxCityScope,
    routeUID: string,
    routeName: string,
    direction: number,
    directionLabel: string,
    stop: BusStopItem
  ) => void;
  onSelectOtherRoute: (
    city: TdxCityScope,
    routeUID: string,
    routeName: string,
    direction?: number
  ) => void;
  onJumpToNearby?: (lat: number, lon: number, stopName: string) => void;
  onBack: () => void;
}

export function RouteDetailView({
  route,
  initialDirection = 0,
  groups,
  onToggleFavorite,
  onSelectOtherRoute,
  onJumpToNearby,
  onBack,
}: RouteDetailViewProps) {
  const [routeMeta, setRouteMeta] = useState<BusRouteStatic>(route);
  const [directions, setDirections] = useState<BusStopOfRoute[]>([]);
  const [selectedDir, setSelectedDir] = useState<number>(initialDirection);
  const [etas, setEtas] = useState<BusEta[]>([]);
  const [nearStops, setNearStops] = useState<BusNearStop[]>([]);
  const [busPositions, setBusPositions] = useState<BusA1Position[]>([]);
  const [schedules, setSchedules] = useState<BusSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [activeStop, setActiveStop] = useState<BusStopItem | null>(null);
  const [stopRoutesTarget, setStopRoutesTarget] = useState<BusStopItem | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [focusedStopUid, setFocusedStopUid] = useState<string | null>(null);

  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [showJumpNearest, setShowJumpNearest] = useState(false);
  const [slideDir, setSlideDir] = useState<'left' | 'right' | null>(null);

  const scrollContainerRef = useRef<HTMLElement>(null);
  const nearestRowRef = useRef<HTMLButtonElement | null>(null);
  const didAutoScrollRef = useRef(false);

  // 優先讀取 5 分鐘內的快取定位，讓「離你最近」站牌立刻定位，再背景更新精準 GPS
  useEffect(() => {
    try {
      const saved = localStorage.getItem('bus_tracker_last_gps');
      if (saved) {
        const parsed = JSON.parse(saved) as { lat: number; lon: number; ts: number };
        if (Date.now() - parsed.ts < 5 * 60_000) {
          setUserLocation({ lat: parsed.lat, lon: parsed.lon });
        }
      }
    } catch {
      // ignore
    }

    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setUserLocation(loc);
        try {
          localStorage.setItem(
            'bus_tracker_last_gps',
            JSON.stringify({ ...loc, ts: Date.now() })
          );
        } catch {
          // ignore
        }
      },
      () => {},
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60_000 }
    );
  }, []);

  const loadStaticAndLive = useCallback(async () => {
    setError(null);
    let hasInstantStops = false;

    // 1. 先從 IndexedDB 秒開已快取的路線站序（不等待網路）
    try {
      const instant = await getInstantRouteFromCache(route);
      setRouteMeta(instant.meta);
      if (instant.directions && instant.directions.length > 0) {
        hasInstantStops = true;
        setDirections(instant.directions);
        if (!instant.directions.some((d) => d.Direction === selectedDir)) {
          setSelectedDir(instant.directions[0].Direction);
        }
        setLoading(false);
      }
    } catch {
      // ignore cache read error
    }

    if (!hasInstantStops) {
      setLoading(true);
    }

    // 2. 若本地尚未有站序或起訖點，補抓靜態資料
    let currentMeta = routeMeta;
    try {
      const [meta, stopDirs] = await Promise.all([
        ensureRouteMeta(route),
        fetchRouteStops(route.City, route.RouteUID, route.RouteName.Zh_tw),
      ]);
      currentMeta = meta;
      setRouteMeta(meta);
      setDirections(stopDirs);
      if (stopDirs.length > 0 && !stopDirs.some((d) => d.Direction === selectedDir)) {
        setSelectedDir(stopDirs[0].Direction);
      }
      setLoading(false);
    } catch (err) {
      setLoading(false);
      if (!hasInstantStops) {
        setError(err instanceof Error ? err.message : '無法載入路線站序');
        return;
      }
    }

    // 3. 背景更新即時到站秒數（即使 429 也不會蓋掉已顯示的站牌清單）
    setRefreshing(true);
    try {
      const live = await fetchRouteLiveStatus(
        route.City,
        route.RouteUID,
        route.RouteName.Zh_tw
      );
      setEtas(live.etas);
      setNearStops(live.nearStops);

      if (currentMeta.isCircular) {
        void fetchRouteSchedule(route.City, route.RouteUID, route.RouteName.Zh_tw).then(
          setSchedules
        );
      }

      const now = new Date();
      setLastUpdated(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('429')
          ? 'TDX 暫時限流 (429)，已保留站序，請稍後下拉重試'
          : err instanceof Error
            ? err.message
            : '即時動態暫時無法更新'
      );
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.City, route.RouteUID, route.RouteName.Zh_tw]);

  const refreshLiveOnly = useCallback(
    async (force = false) => {
      setRefreshing(true);
      setError(null);
      try {
        const [live, positions] = await Promise.all([
          fetchRouteLiveStatus(route.City, route.RouteUID, route.RouteName.Zh_tw, force),
          mapOpen
            ? fetchRouteBusPositions(route.City, route.RouteUID, route.RouteName.Zh_tw)
            : Promise.resolve(null),
        ]);
        setEtas(live.etas);
        setNearStops(live.nearStops);
        if (positions) setBusPositions(positions);

        const now = new Date();
        setLastUpdated(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
        );
      } catch (err) {
        if (err instanceof Error && err.message.includes('429')) {
          setError('TDX 暫時限流 (429)，請稍候再試');
        }
      } finally {
        setRefreshing(false);
      }
    },
    [route.City, route.RouteUID, route.RouteName.Zh_tw, mapOpen]
  );

  useEffect(() => {
    void loadStaticAndLive();
  }, [loadStaticAndLive]);

  // 開啟路線地圖時抓取即時車輛 GPS (A1)
  useEffect(() => {
    if (!mapOpen) return;
    void fetchRouteBusPositions(route.City, route.RouteUID, route.RouteName.Zh_tw).then(
      setBusPositions
    );
  }, [mapOpen, route.City, route.RouteUID, route.RouteName.Zh_tw]);

  // 每 45 秒自動更新即時動態（配合 TDX 免費會員每分鐘 5 次上限）
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshLiveOnly(true);
      }
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [refreshLiveOnly]);

  const { pullDistance, isRefreshing: ptrRefreshing, bind: ptrBind } =
    usePullToRefresh(() => refreshLiveOnly(true));

  const switchDirectionBy = (delta: 1 | -1) => {
    if (directions.length < 2) return;
    const curIdx = directions.findIndex(
      (d) => d.Direction === (currentDirectionObj?.Direction ?? selectedDir)
    );
    if (curIdx === -1) return;
    const nextIdx = (curIdx + delta + directions.length) % directions.length;
    setSlideDir(delta > 0 ? 'right' : 'left');
    didAutoScrollRef.current = false;
    setSelectedDir(directions[nextIdx].Direction);
  };

  const swipeBind = useHorizontalSwipe(
    () => switchDirectionBy(1),
    () => switchDirectionBy(-1)
  );

  const currentDirectionObj = useMemo(
    () => directions.find((d) => d.Direction === selectedDir) ?? directions[0],
    [directions, selectedDir]
  );

  const stops = currentDirectionObj?.Stops ?? [];
  const firstStop = stops[0];
  const lastStop = stops[stops.length - 1];
  const isCircularRoute =
    Boolean(routeMeta.isCircular) ||
    currentDirectionObj?.Direction === 2 ||
    (Boolean(firstStop && lastStop) &&
      firstStop.StopName.Zh_tw === lastStop.StopName.Zh_tw &&
      stops.length > 2);

  // 優先使用 TDX 路線官方起訖站名（如「往 衡陽路」/「往 東湖」）
  const getDirectionLabel = (dirObj: BusStopOfRoute): string => {
    if (dirObj.Direction === 2) return '循環線';
    if (dirObj.Direction === 0 && routeMeta.DestinationStopNameZh) {
      return `往 ${routeMeta.DestinationStopNameZh}`;
    }
    if (dirObj.Direction === 1 && routeMeta.DepartureStopNameZh) {
      return `往 ${routeMeta.DepartureStopNameZh}`;
    }
    const last = dirObj.Stops[dirObj.Stops.length - 1];
    if (last?.StopName.Zh_tw) return `往 ${last.StopName.Zh_tw}`;
    return dirObj.Direction === 0 ? '去程' : '返程';
  };

  // 計算離使用者最近的站牌
  const nearestStopInfo = useMemo(() => {
    if (!userLocation || stops.length === 0) return null;
    let bestStop: BusStopItem | null = null;
    let bestDist = Infinity;
    for (const s of stops) {
      const d = haversineMeters(
        userLocation.lat,
        userLocation.lon,
        s.StopPosition.PositionLat,
        s.StopPosition.PositionLon
      );
      if (d < bestDist) {
        bestDist = d;
        bestStop = s;
      }
    }
    return bestStop ? { stopUID: bestStop.StopUID, distanceMeters: bestDist } : null;
  }, [userLocation, stops]);

  // 首次載入完成後自動捲動到離使用者最近的站牌
  useEffect(() => {
    if (!loading && nearestStopInfo && nearestRowRef.current && !didAutoScrollRef.current) {
      didAutoScrollRef.current = true;
      setTimeout(() => {
        nearestRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }, [loading, nearestStopInfo]);

  // 監測「離你最近」站牌是否在可視範圍內，若滑走就顯示跳轉按鈕
  useEffect(() => {
    const el = nearestRowRef.current;
    const root = scrollContainerRef.current;
    if (!el || !root || !nearestStopInfo) {
      setShowJumpNearest(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowJumpNearest(!entry.isIntersecting);
      },
      { root, threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [nearestStopInfo, stops]);

  const etaByStopUid = useMemo(() => {
    const map = new Map<string, BusEta>();
    for (const e of etas) {
      if (e.Direction === (currentDirectionObj?.Direction ?? selectedDir)) {
        map.set(e.StopUID, e);
      }
    }
    return map;
  }, [etas, currentDirectionObj?.Direction, selectedDir]);

  const nearBusesByStopUid = useMemo(() => {
    const map = new Map<string, BusNearStop[]>();
    for (const n of nearStops) {
      if (n.Direction === (currentDirectionObj?.Direction ?? selectedDir)) {
        const list = map.get(n.StopUID) ?? [];
        list.push(n);
        map.set(n.StopUID, list);
      }
    }
    return map;
  }, [nearStops, currentDirectionObj?.Direction, selectedDir]);

  const savedStopUids = useMemo(() => {
    const set = new Set<string>();
    const dir = currentDirectionObj?.Direction ?? selectedDir;
    const prefix = `${route.City}:${route.RouteUID}:${dir}:`;
    for (const g of groups) {
      for (const item of g.items) {
        if (item.id.startsWith(prefix)) set.add(item.stopUID);
      }
    }
    return set;
  }, [groups, route.City, route.RouteUID, currentDirectionObj?.Direction, selectedDir]);

  const dirBuses = useMemo(
    () =>
      busPositions.filter(
        (b) => b.Direction === (currentDirectionObj?.Direction ?? selectedDir)
      ),
    [busPositions, currentDirectionObj?.Direction, selectedDir]
  );

  return (
    <div className="fixed inset-0 z-40 bg-ground flex flex-col">
      {/* Header */}
      <header className="pt-safe px-5 pb-0 bg-ground/95 backdrop-blur-sm border-b border-hairline sticky top-0 z-20">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-1.5">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1 text-[13px] text-muted -ml-1.5 px-1.5 py-1 rounded-lg active:bg-neutral-pill"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>返回</span>
            </button>

            <div className="flex items-center gap-1.5">
              {lastUpdated && (
                <span className="font-mono-label text-[11px] text-muted mr-1">
                  {lastUpdated}
                </span>
              )}
              <button
                type="button"
                onClick={() => setMapOpen((p) => !p)}
                className={`p-1.5 rounded-lg transition-colors ${
                  mapOpen ? 'bg-oxblood text-white' : 'text-ink active:bg-neutral-pill'
                }`}
                aria-label="路線地圖"
                title="開啟路線動態地圖"
              >
                <MapIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setScheduleOpen(true);
                  if (schedules.length === 0) {
                    void fetchRouteSchedule(
                      route.City,
                      route.RouteUID,
                      route.RouteName.Zh_tw
                    ).then(setSchedules);
                  }
                }}
                className="p-1.5 rounded-lg text-ink active:bg-neutral-pill"
                aria-label="時刻表"
                title="時刻詳細資訊"
              >
                <Clock className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void refreshLiveOnly(true)}
                disabled={refreshing}
                className="p-1.5 rounded-lg text-ink active:bg-neutral-pill disabled:opacity-40"
                aria-label="重新整理"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex items-baseline gap-2.5">
            <h1 className="font-serif-display text-[30px] font-medium text-ink leading-none">
              {routeMeta.RouteName.Zh_tw}
            </h1>
            <span className="font-mono-label text-[11px] text-muted uppercase">
              {CITY_LABELS[routeMeta.City]}
            </span>
            {isCircularRoute && (
              <span className="font-mono-label text-[10px] uppercase tracking-[0.08em] text-oxblood border border-oxblood/30 px-1.5 py-0.5 rounded">
                環狀線
              </span>
            )}
          </div>

          {/* Direction Tabs */}
          {directions.length > 0 && (
            <div className="flex gap-5 mt-3">
              {directions.map((dirObj) => {
                const isSelected =
                  dirObj.Direction === (currentDirectionObj?.Direction ?? selectedDir);
                return (
                  <button
                    key={dirObj.Direction}
                    type="button"
                    onClick={() => {
                      didAutoScrollRef.current = false;
                      setSelectedDir(dirObj.Direction);
                    }}
                    className={`pb-2.5 text-[14px] font-medium border-b-2 transition-colors truncate max-w-[48%] ${
                      isSelected
                        ? 'border-oxblood text-ink'
                        : 'border-transparent text-muted'
                    }`}
                  >
                    {getDirectionLabel(dirObj)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Collapsible Live Route Map */}
      {mapOpen && stops.length > 0 && (
        <RouteMapPanel
          stops={stops}
          buses={dirBuses}
          userLocation={userLocation}
          focusedStopUid={focusedStopUid}
          onCollapseMap={() => setMapOpen(false)}
        />
      )}

      {/* Stop Timeline List (with Pull-to-Refresh + Horizontal Direction Swipe) */}
      <main
        ref={scrollContainerRef}
        onTouchStart={(e) => {
          ptrBind.onTouchStart(e);
          swipeBind.onTouchStart(e);
        }}
        onTouchMove={ptrBind.onTouchMove}
        onTouchEnd={(e) => {
          void ptrBind.onTouchEnd();
          swipeBind.onTouchEnd(e);
        }}
        className="flex-1 overflow-y-auto px-4 py-3 pb-16 relative"
      >
        {(pullDistance > 10 || ptrRefreshing) && (
          <div
            className="flex items-center justify-center py-2 text-[11px] font-mono-label text-oxblood"
            style={{ height: ptrRefreshing ? 32 : pullDistance * 0.5 }}
          >
            {ptrRefreshing
              ? 'REFRESHING...'
              : pullDistance >= 60
                ? '放開以更新動態'
                : '下拉更新'}
          </div>
        )}

        <div className="max-w-md mx-auto">
          {error && (
            <div className="card-embedded rounded-xl p-4 mb-4 text-[13px] text-oxblood">
              {error}
            </div>
          )}

          {loading ? (
            <p className="font-mono-label text-[12px] text-muted py-12 text-center">
              LOADING ROUTE TIMELINE...
            </p>
          ) : stops.length === 0 ? (
            <p className="text-[14px] text-muted py-12 text-center">
              查無此路線站序資料
            </p>
          ) : (
            <div
              key={currentDirectionObj?.Direction ?? selectedDir}
              className={`card-embedded rounded-xl overflow-hidden ${
                slideDir === 'right'
                  ? 'animate-slide-from-right'
                  : slideDir === 'left'
                    ? 'animate-slide-from-left'
                    : ''
              }`}
            >
              {stops.map((stop, idx) => {
                const eta = etaByStopUid.get(stop.StopUID);
                const nearBuses = nearBusesByStopUid.get(stop.StopUID) ?? [];
                const arrivingBus = nearBuses.find((b) => b.A2EventType === 1);
                const departingBus = nearBuses.find((b) => b.A2EventType === 0);

                const isCircularTerminal =
                  isCircularRoute && (idx === 0 || idx === stops.length - 1);

                const formatted = formatBusEta({
                  eta,
                  schedules,
                  nearBus: arrivingBus ?? departingBus,
                  direction: currentDirectionObj?.Direction ?? selectedDir,
                  stopUID: stop.StopUID,
                  firstStopUID: firstStop?.StopUID,
                  isCircularTerminal,
                });

                const isSaved = savedStopUids.has(stop.StopUID);
                const isNearest = nearestStopInfo?.stopUID === stop.StopUID;
                const hasBusAtStop = Boolean(arrivingBus);
                const hasBusBetween = Boolean(departingBus);
                const isLast = idx === stops.length - 1;

                return (
                  <button
                    key={`${stop.StopUID}-${stop.StopSequence}`}
                    ref={isNearest ? nearestRowRef : undefined}
                    type="button"
                    onClick={() => setActiveStop(stop)}
                    className={`w-full pl-3.5 pr-2 flex items-stretch justify-between text-left active:bg-ground/60 transition-colors relative ${
                      isNearest ? 'bg-oxblood/[0.05]' : ''
                    }`}
                  >
                    {/* Left: ETA Pill + Stop Name (分隔線縮短不靠近右側線軸) */}
                    <div
                      className={`flex items-center gap-3 min-w-0 flex-1 py-3 mr-3 ${
                        !isLast ? 'border-b border-hairline' : ''
                      }`}
                    >
                      <span
                        className={`font-mono-label w-[74px] shrink-0 text-center py-1 rounded-lg text-[12px] font-bold ${
                          formatted.isUrgent
                            ? 'bg-oxblood text-white'
                            : formatted.isDepartingSoon
                              ? 'bg-surface text-oxblood border border-oxblood/40'
                              : 'bg-neutral-pill text-ink'
                        }`}
                      >
                        {formatted.label}
                      </span>

                      <div className="min-w-0 flex-1 pr-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[15px] font-medium text-ink truncate">
                            {stop.StopName.Zh_tw}
                          </span>
                          {isSaved && (
                            <Bookmark className="w-3.5 h-3.5 text-oxblood fill-oxblood shrink-0" />
                          )}
                        </div>
                        {isNearest && nearestStopInfo && (
                          <span className="inline-flex items-center gap-1 font-mono-label text-[10px] text-oxblood mt-0.5">
                            <LocateFixed className="w-3 h-3" />
                            <span>離你最近 · {nearestStopInfo.distanceMeters}m</span>
                          </span>
                        )}
                      </div>

                      {/* 在站上的公車車號（放在線軸左側，不壓到圓點） */}
                      {arrivingBus && (
                        <span className="px-1.5 py-0.5 rounded bg-oxblood text-white font-mono-label text-[10px] font-bold shadow-sm shrink-0 whitespace-nowrap">
                          {arrivingBus.PlateNumb}
                        </span>
                      )}
                    </div>

                    {/* Right: 連續置中垂直線軸 */}
                    <div className="w-8 shrink-0 relative flex items-center justify-center">
                      {/* 垂直軌道線（精準置中） */}
                      <div
                        className="w-[2px] bg-hairline absolute left-1/2 -translate-x-1/2"
                        style={{
                          top: idx === 0 ? '50%' : 0,
                          bottom: isLast ? '50%' : 0,
                        }}
                      />

                      {/* 站點圓點（精準置中於軌道線上） */}
                      <span
                        className={`w-2.5 h-2.5 rounded-full z-10 border-2 ${
                          hasBusAtStop
                            ? 'bg-oxblood border-oxblood ring-4 ring-oxblood/20'
                            : isNearest
                              ? 'bg-surface border-oxblood'
                              : 'bg-surface border-muted/60'
                        }`}
                      />

                      {/* 離站往下一站路上的公車標記（圓點精準置中於線軸） */}
                      {hasBusBetween && departingBus && (
                        <>
                          <span className="absolute right-9 -bottom-2.5 z-20 px-1.5 py-0.5 rounded bg-ink text-ground font-mono-label text-[9px] font-bold shadow-sm whitespace-nowrap">
                            {departingBus.PlateNumb}
                          </span>
                          <span className="w-2.5 h-2.5 rounded-full bg-oxblood ring-2 ring-surface absolute left-1/2 -translate-x-1/2 -bottom-1.5 z-20" />
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* 滑離「離你最近」站牌時顯示的快速跳回按鈕 */}
      {showJumpNearest && nearestStopInfo && (
        <button
          type="button"
          onClick={() =>
            nearestRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
          className="fixed bottom-6 right-5 z-30 card-embedded px-3.5 py-2 rounded-full bg-oxblood text-white text-[12px] font-medium flex items-center gap-1.5 shadow-lg active:opacity-90"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span>跳回離你最近</span>
        </button>
      )}

      {activeStop && currentDirectionObj && (
        <StopActionSheet
          city={routeMeta.City}
          routeUID={routeMeta.RouteUID}
          routeName={routeMeta.RouteName.Zh_tw}
          direction={currentDirectionObj.Direction}
          directionLabel={getDirectionLabel(currentDirectionObj)}
          stop={activeStop}
          groups={groups}
          onToggleFavorite={(groupId) =>
            onToggleFavorite(
              groupId,
              routeMeta.City,
              routeMeta.RouteUID,
              routeMeta.RouteName.Zh_tw,
              currentDirectionObj.Direction,
              getDirectionLabel(currentDirectionObj),
              activeStop
            )
          }
          onOpenStopRoutes={() => setStopRoutesTarget(activeStop)}
          onJumpToNearby={onJumpToNearby}
          onFocusOnRouteMap={(stopUID) => {
            setMapOpen(true);
            setFocusedStopUid(stopUID);
          }}
          onClose={() => setActiveStop(null)}
        />
      )}

      {stopRoutesTarget && (
        <StopRoutesView
          city={routeMeta.City}
          stopUID={stopRoutesTarget.StopUID}
          stopName={stopRoutesTarget.StopName.Zh_tw}
          onSelectRoute={(c, rUid, rName, dir) => {
            setStopRoutesTarget(null);
            onSelectOtherRoute(c, rUid, rName, dir);
          }}
          onBack={() => setStopRoutesTarget(null)}
        />
      )}

      {scheduleOpen && currentDirectionObj && (
        <ScheduleModal
          routeName={routeMeta.RouteName.Zh_tw}
          directionLabel={getDirectionLabel(currentDirectionObj)}
          direction={currentDirectionObj.Direction}
          schedules={schedules}
          onClose={() => setScheduleOpen(false)}
        />
      )}
    </div>
  );
}
