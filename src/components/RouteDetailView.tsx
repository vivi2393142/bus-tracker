import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, RefreshCw } from 'lucide-react';
import {
  CITY_LABELS,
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
  fetchRouteLiveStatus,
  fetchRouteSchedule,
  fetchRouteStops,
} from '../lib/tdxClient';
import { formatBusEta } from '../lib/etaFormatter';
import { StopActionSheet } from './StopActionSheet';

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
  onSelectOtherRoute: (city: TdxCityScope, routeUID: string, routeName: string) => void;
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
  const [directions, setDirections] = useState<BusStopOfRoute[]>([]);
  const [selectedDir, setSelectedDir] = useState<number>(initialDirection);
  const [etas, setEtas] = useState<BusEta[]>([]);
  const [nearStops, setNearStops] = useState<BusNearStop[]>([]);
  const [schedules, setSchedules] = useState<BusSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [activeStop, setActiveStop] = useState<BusStopItem | null>(null);

  const loadStaticAndLive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stopDirs, scheds, live] = await Promise.all([
        fetchRouteStops(route.City, route.RouteUID, route.RouteName.Zh_tw),
        fetchRouteSchedule(route.City, route.RouteUID, route.RouteName.Zh_tw),
        fetchRouteLiveStatus(route.City, route.RouteUID, route.RouteName.Zh_tw),
      ]);

      setDirections(stopDirs);
      setSchedules(scheds);
      setEtas(live.etas);
      setNearStops(live.nearStops);

      if (stopDirs.length > 0 && !stopDirs.some((d) => d.Direction === selectedDir)) {
        setSelectedDir(stopDirs[0].Direction);
      }

      const now = new Date();
      setLastUpdated(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法載入路線動態');
    } finally {
      setLoading(false);
    }
  }, [route.City, route.RouteUID, route.RouteName.Zh_tw, selectedDir]);

  const refreshLiveOnly = useCallback(async () => {
    setRefreshing(true);
    try {
      const live = await fetchRouteLiveStatus(route.City, route.RouteUID, route.RouteName.Zh_tw);
      setEtas(live.etas);
      setNearStops(live.nearStops);
      const now = new Date();
      setLastUpdated(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
    } catch {
      // 背景自動刷新失敗時保留舊資料，不打斷閱讀
    } finally {
      setRefreshing(false);
    }
  }, [route.City, route.RouteUID, route.RouteName.Zh_tw]);

  useEffect(() => {
    void loadStaticAndLive();
  }, [loadStaticAndLive]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshLiveOnly();
      }
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [refreshLiveOnly]);

  const currentDirectionObj = useMemo(
    () => directions.find((d) => d.Direction === selectedDir) ?? directions[0],
    [directions, selectedDir]
  );

  const stops = currentDirectionObj?.Stops ?? [];
  const firstStop = stops[0];
  const lastStop = stops[stops.length - 1];
  const isCircularRoute =
    Boolean(route.isCircular) ||
    currentDirectionObj?.Direction === 2 ||
    (Boolean(firstStop && lastStop) &&
      firstStop.StopName.Zh_tw === lastStop.StopName.Zh_tw &&
      stops.length > 2);

  const getDirectionLabel = (dirObj: BusStopOfRoute): string => {
    const last = dirObj.Stops[dirObj.Stops.length - 1];
    if (dirObj.Direction === 2) return '循環線';
    if (last?.StopName.Zh_tw) return `往 ${last.StopName.Zh_tw}`;
    return dirObj.Direction === 0 ? '去程' : '返程';
  };

  const etaByStopUid = useMemo(() => {
    const map = new Map<string, BusEta>();
    for (const e of etas) {
      if (e.Direction === (currentDirectionObj?.Direction ?? selectedDir)) {
        map.set(e.StopUID, e);
      }
    }
    return map;
  }, [etas, currentDirectionObj?.Direction, selectedDir]);

  const nearByStopUid = useMemo(() => {
    const map = new Map<string, BusNearStop>();
    for (const n of nearStops) {
      if (n.Direction === (currentDirectionObj?.Direction ?? selectedDir)) {
        map.set(n.StopUID, n);
      }
    }
    return map;
  }, [nearStops, currentDirectionObj?.Direction, selectedDir]);

  // 收集目前所有已收藏在此路線上的站牌 ID，方便顯示書籤小圖示
  const savedStopUids = useMemo(() => {
    const set = new Set<string>();
    const dir = currentDirectionObj?.Direction ?? selectedDir;
    const prefix = `${route.City}:${route.RouteUID}:${dir}:`;
    for (const g of groups) {
      for (const item of g.items) {
        if (item.id.startsWith(prefix)) {
          set.add(item.stopUID);
        }
      }
    }
    return set;
  }, [groups, route.City, route.RouteUID, currentDirectionObj?.Direction, selectedDir]);

  return (
    <div className="fixed inset-0 z-40 bg-[#f5f4f2] flex flex-col">
      {/* Header */}
      <header className="pt-safe px-5 pb-3 bg-[#f5f4f2]/95 backdrop-blur-sm border-b border-[#e3e1dd] sticky top-0 z-20">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1 text-[13px] text-[#6b6a72] -ml-1.5 px-1.5 py-1 rounded-lg active:bg-[#ededeb]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>返回</span>
            </button>

            <div className="flex items-center gap-2">
              {lastUpdated && (
                <span className="font-mono-label text-[11px] text-[#6b6a72]">
                  {lastUpdated}
                </span>
              )}
              <button
                type="button"
                onClick={() => void refreshLiveOnly()}
                disabled={refreshing}
                className="p-1.5 rounded-lg text-[#17161a] active:bg-[#ededeb] disabled:opacity-40"
                aria-label="重新整理"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex items-baseline gap-2.5">
            <h1 className="font-serif-display text-[30px] font-medium text-[#17161a] leading-none">
              {route.RouteName.Zh_tw}
            </h1>
            <span className="font-mono-label text-[11px] text-[#6b6a72] uppercase">
              {CITY_LABELS[route.City]}
            </span>
            {isCircularRoute && (
              <span className="font-mono-label text-[10px] uppercase tracking-[0.08em] text-[#8a2233] border border-[#8a2233]/30 px-1.5 py-0.5 rounded">
                環狀線修正
              </span>
            )}
          </div>

          {/* Direction Tabs */}
          {directions.length > 0 && (
            <div className="flex gap-4 mt-3 border-b border-transparent">
              {directions.map((dirObj) => {
                const isSelected = dirObj.Direction === (currentDirectionObj?.Direction ?? selectedDir);
                return (
                  <button
                    key={dirObj.Direction}
                    type="button"
                    onClick={() => setSelectedDir(dirObj.Direction)}
                    className={`pb-2 text-[14px] font-medium border-b-2 transition-colors truncate max-w-[48%] ${
                      isSelected
                        ? 'border-[#8a2233] text-[#17161a]'
                        : 'border-transparent text-[#6b6a72]'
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

      {/* Stop Timeline List */}
      <main className="flex-1 overflow-y-auto px-5 py-4 pb-12">
        <div className="max-w-md mx-auto">
          {error && (
            <div className="card-embedded rounded-xl p-4 mb-4 text-[13px] text-[#8a2233]">
              {error}
            </div>
          )}

          {loading ? (
            <p className="font-mono-label text-[12px] text-[#6b6a72] py-12 text-center">
              LOADING ROUTE TIMELINE...
            </p>
          ) : stops.length === 0 ? (
            <p className="text-[14px] text-[#6b6a72] py-12 text-center">
              查無此路線站序資料
            </p>
          ) : (
            <div className="card-embedded rounded-xl divide-y divide-[#e3e1dd]">
              {stops.map((stop, idx) => {
                const eta = etaByStopUid.get(stop.StopUID);
                const nearBus = nearByStopUid.get(stop.StopUID);
                const isCircularTerminal =
                  isCircularRoute && (idx === 0 || idx === stops.length - 1);

                const formatted = formatBusEta({
                  eta,
                  schedules,
                  nearBus,
                  direction: currentDirectionObj?.Direction ?? selectedDir,
                  stopUID: stop.StopUID,
                  firstStopUID: firstStop?.StopUID,
                  isCircularTerminal,
                });

                const isSaved = savedStopUids.has(stop.StopUID);

                return (
                  <button
                    key={`${stop.StopUID}-${stop.StopSequence}`}
                    type="button"
                    onClick={() => setActiveStop(stop)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#f5f4f2] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* ETA Pill */}
                      <span
                        className={`font-mono-label w-20 shrink-0 text-center py-1 rounded-lg text-[12px] font-bold ${
                          formatted.isUrgent
                            ? 'bg-[#8a2233] text-[#ffffff]'
                            : formatted.isDepartingSoon
                              ? 'bg-[#ffffff] text-[#8a2233] border border-[#8a2233]/30'
                              : 'bg-[#ededeb] text-[#17161a]'
                        }`}
                      >
                        {formatted.label}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[15px] font-medium text-[#17161a] truncate">
                            {stop.StopName.Zh_tw}
                          </span>
                          {isSaved && (
                            <Bookmark className="w-3.5 h-3.5 text-[#8a2233] fill-[#8a2233] shrink-0" />
                          )}
                        </div>
                        {formatted.plateNumb && (
                          <span className="font-mono-label text-[11px] text-[#6b6a72] block mt-0.5">
                            {formatted.plateNumb}
                            {nearBus ? (nearBus.A2EventType === 1 ? ' · 進站中' : ' · 離站') : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="font-mono-label text-[11px] text-[#6b6a72] shrink-0">
                      {String(stop.StopSequence).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {activeStop && currentDirectionObj && (
        <StopActionSheet
          city={route.City}
          routeUID={route.RouteUID}
          routeName={route.RouteName.Zh_tw}
          direction={currentDirectionObj.Direction}
          directionLabel={getDirectionLabel(currentDirectionObj)}
          stop={activeStop}
          groups={groups}
          onToggleFavorite={(groupId) =>
            onToggleFavorite(
              groupId,
              route.City,
              route.RouteUID,
              route.RouteName.Zh_tw,
              currentDirectionObj.Direction,
              getDirectionLabel(currentDirectionObj),
              activeStop
            )
          }
          onSelectOtherRoute={onSelectOtherRoute}
          onJumpToNearby={onJumpToNearby}
          onClose={() => setActiveStop(null)}
        />
      )}
    </div>
  );
}
