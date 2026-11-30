import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bus, MapPin, Navigation, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import type {
  BusEta,
  BusRouteStatic,
  BusStopItem,
  FavoriteGroup,
  FavoriteStopItem,
  TdxCityScope,
} from './types/tdx';
import { getFavoriteGroups, saveFavoriteGroups } from './lib/db';
import { fetchRouteLiveStatus } from './lib/tdxClient';
import { formatBusEta } from './lib/etaFormatter';
import { SearchOverlay } from './components/SearchOverlay';
import { RouteDetailView } from './components/RouteDetailView';
import { GroupManagerModal } from './components/GroupManagerModal';
import { NearbyView } from './components/NearbyView';

type Tab = 'favorites' | 'nearby' | 'route';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('favorites');
  const [groups, setGroups] = useState<FavoriteGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>('fav');
  const [searchOpen, setSearchOpen] = useState(false);
  const [groupManagerOpen, setGroupManagerOpen] = useState(false);
  const [nearbyFocus, setNearbyFocus] = useState<{
    lat: number;
    lon: number;
    label?: string;
    mode?: 'bus' | 'bike';
  } | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<{
    route: BusRouteStatic;
    direction?: number;
  } | null>(null);

  const [groupEtas, setGroupEtas] = useState<Record<string, BusEta | undefined>>({});
  const [refreshingGroup, setRefreshingGroup] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  // 載入 IndexedDB 中的自訂分群，並支援 /?group=<id> URL 參數直達特定分群
  useEffect(() => {
    void getFavoriteGroups().then((loaded) => {
      setGroups(loaded);
      const urlGroup = new URLSearchParams(window.location.search).get('group');
      if (urlGroup && loaded.some((g) => g.id === urlGroup)) {
        setActiveGroupId(urlGroup);
      } else if (loaded.length > 0) {
        setActiveGroupId(loaded[0].id);
      }
    });
  }, []);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? groups[0],
    [groups, activeGroupId]
  );

  const refreshActiveGroupEtas = useCallback(async () => {
    if (!activeGroup || activeGroup.items.length === 0) return;
    setRefreshingGroup(true);
    try {
      // 依 (city, routeUID, routeName) 去重查詢，節省 TDX 配額
      const uniqueRoutes = new Map<
        string,
        { city: TdxCityScope; routeUID: string; routeName: string }
      >();
      for (const item of activeGroup.items) {
        const key = `${item.city}:${item.routeUID}`;
        if (!uniqueRoutes.has(key)) {
          uniqueRoutes.set(key, {
            city: item.city,
            routeUID: item.routeUID,
            routeName: item.routeName,
          });
        }
      }

      const results = await Promise.all(
        Array.from(uniqueRoutes.values()).map(async (r) => {
          const live = await fetchRouteLiveStatus(r.city, r.routeUID, r.routeName);
          return { key: `${r.city}:${r.routeUID}`, etas: live.etas };
        })
      );

      const nextMap: Record<string, BusEta | undefined> = {};
      for (const item of activeGroup.items) {
        const routeRes = results.find((r) => r.key === `${item.city}:${item.routeUID}`);
        const match = routeRes?.etas.find(
          (e) => e.StopUID === item.stopUID && e.Direction === item.direction
        );
        nextMap[item.id] = match;
      }
      setGroupEtas(nextMap);

      const now = new Date();
      setLastUpdated(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
    } catch {
      // 保持既有顯示，避免背景更新失敗閃爍
    } finally {
      setRefreshingGroup(false);
    }
  }, [activeGroup]);

  useEffect(() => {
    void refreshActiveGroupEtas();
  }, [refreshActiveGroupEtas]);

  const handleToggleFavorite = (
    groupId: string,
    city: TdxCityScope,
    routeUID: string,
    routeName: string,
    direction: number,
    directionLabel: string,
    stop: BusStopItem
  ) => {
    const itemId = `${city}:${routeUID}:${direction}:${stop.StopUID}`;
    const newItem: FavoriteStopItem = {
      id: itemId,
      city,
      routeUID,
      routeName,
      direction,
      directionLabel,
      stopUID: stop.StopUID,
      stopName: stop.StopName.Zh_tw,
    };

    setGroups((prev) => {
      const next = prev.map((g) => {
        if (g.id !== groupId) return g;
        const exists = g.items.some((i) => i.id === itemId);
        return {
          ...g,
          items: exists ? g.items.filter((i) => i.id !== itemId) : [...g.items, newItem],
        };
      });
      void saveFavoriteGroups(next);
      return next;
    });
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#f5f4f2] text-[#17161a]">
      {/* Top Floating Chrome */}
      <header className="pt-safe px-5 pb-0 bg-[#f5f4f2]/95 backdrop-blur-sm sticky top-0 z-20 border-b border-[#e3e1dd]/80">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#8a2233] font-bold">
              LIVE · TAIWAN BUS
            </span>
            <div className="flex items-center gap-2">
              {lastUpdated && (
                <span className="font-mono-label text-[11px] text-[#6b6a72]">
                  {lastUpdated} 更新
                </span>
              )}
              {activeGroup && activeGroup.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => void refreshActiveGroupEtas()}
                  disabled={refreshingGroup}
                  className="p-1 text-[#6b6a72] active:text-[#17161a]"
                  aria-label="重新整理"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingGroup ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>

          <h1 className="font-serif-display text-[32px] leading-[1.1] font-medium text-[#17161a] mb-3">
            我的乘車
          </h1>

          {/* Search Bar Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full card-embedded rounded-lg px-3.5 py-2.5 flex items-center gap-2.5 text-left active:scale-[0.99] transition-transform mb-3"
          >
            <Search className="w-4 h-4 text-[#6b6a72] shrink-0" />
            <span className="text-[14px] text-[#6b6a72]">
              搜尋公車路線、站牌或起訖點
            </span>
          </button>

          {/* Group Tabs */}
          {activeTab === 'favorites' && groups.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-5 overflow-x-auto no-scrollbar flex-1">
                {groups.map((g) => {
                  const isSelected = g.id === activeGroup?.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setActiveGroupId(g.id)}
                      className={`pb-2.5 text-[14px] font-medium whitespace-nowrap border-b-2 transition-colors ${
                        isSelected
                          ? 'border-[#8a2233] text-[#17161a]'
                          : 'border-transparent text-[#6b6a72]'
                      }`}
                    >
                      {g.name}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setGroupManagerOpen(true)}
                className="pb-2.5 pl-2 text-[12px] text-[#6b6a72] hover:text-[#17161a] flex items-center gap-1 shrink-0"
                aria-label="管理分群"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>編輯</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-5 py-4 pb-28 max-w-md w-full mx-auto">
        {activeTab === 'favorites' && (
          <>
            {!activeGroup || activeGroup.items.length === 0 ? (
              <div className="card-embedded rounded-xl p-6 text-center">
                <p className="font-mono-label text-[11px] uppercase tracking-[0.1em] text-[#8a2233] mb-1.5">
                  EMPTY GROUP
                </p>
                <h2 className="font-serif-display text-[22px] font-medium mb-2">
                  「{activeGroup?.name ?? '最愛'}」尚未加入站牌
                </h2>
                <p className="text-[14px] text-[#6b6a72] leading-relaxed mb-4">
                  點擊上方搜尋列使用公車鍵盤查找路線，點選任一站牌即可收藏到此分群。
                </p>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="px-4 py-2 rounded-lg bg-[#8a2233] text-[#ffffff] text-[13px] font-medium active:opacity-90"
                >
                  立即搜尋公車
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeGroup.items.map((item) => {
                  const eta = groupEtas[item.id];
                  const formatted = formatBusEta({
                    eta,
                    direction: item.direction,
                    stopUID: item.stopUID,
                  });

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setSelectedRoute({
                          route: {
                            RouteUID: item.routeUID,
                            RouteID: item.routeUID,
                            RouteName: { Zh_tw: item.routeName },
                            City: item.city,
                            DepartureStopNameZh: '',
                            DestinationStopNameZh: '',
                          },
                          direction: item.direction,
                        })
                      }
                      className="w-full card-embedded rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          className={`font-mono-label w-20 shrink-0 text-center py-1.5 rounded-lg text-[13px] font-bold ${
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
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono-label text-[16px] font-bold text-[#17161a]">
                              {item.routeName}
                            </span>
                            <span className="text-[12px] text-[#6b6a72] truncate">
                              {item.directionLabel}
                            </span>
                          </div>
                          <p className="text-[15px] font-medium text-[#17161a] truncate mt-0.5">
                            {item.stopName}
                          </p>
                        </div>
                      </div>

                      {formatted.plateNumb && (
                        <span className="font-mono-label text-[11px] text-[#6b6a72] shrink-0">
                          {formatted.plateNumb}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeTab === 'nearby' && (
          <NearbyView
            initialCenter={nearbyFocus}
            onSelectRoute={(city, routeUID, routeName) =>
              setSelectedRoute({
                route: {
                  RouteUID: routeUID,
                  RouteID: routeUID,
                  RouteName: { Zh_tw: routeName },
                  City: city,
                  DepartureStopNameZh: '',
                  DestinationStopNameZh: '',
                },
              })
            }
          />
        )}

        {activeTab === 'route' && (
          <div className="card-embedded rounded-xl p-5">
            <p className="font-mono-label text-[11px] uppercase tracking-[0.1em] text-[#8a2233] mb-1">
              PHASE 3 UPCOMING
            </p>
            <h2 className="font-serif-display text-[22px] font-medium mb-1.5">
              智慧路線規劃
            </h2>
            <p className="text-[14px] text-[#6b6a72]">
              將於 Phase 3 串接 TDX 旅運規劃與 Google Maps 分享連結座標匯入。
            </p>
          </div>
        )}
      </main>

      {/* Bottom Floating Navigation Pill */}
      <nav className="fixed bottom-0 inset-x-0 pb-safe px-5 pointer-events-none z-30">
        <div className="max-w-md mx-auto card-embedded rounded-xl p-1.5 flex items-center justify-around pointer-events-auto">
          <button
            type="button"
            onClick={() => setActiveTab('favorites')}
            className={`flex-1 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'favorites'
                ? 'text-[#8a2233] bg-[#f5f4f2]'
                : 'text-[#6b6a72]'
            }`}
          >
            <Bus className="w-4 h-4" />
            <span>收藏</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('nearby')}
            className={`flex-1 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'nearby'
                ? 'text-[#8a2233] bg-[#f5f4f2]'
                : 'text-[#6b6a72]'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>附近 / YouBike</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('route')}
            className={`flex-1 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'route'
                ? 'text-[#8a2233] bg-[#f5f4f2]'
                : 'text-[#6b6a72]'
            }`}
          >
            <Navigation className="w-4 h-4" />
            <span>路線規劃</span>
          </button>
        </div>
      </nav>

      {/* Search Overlay */}
      {searchOpen && (
        <SearchOverlay
          onClose={() => setSearchOpen(false)}
          onSelectRoute={(route) => {
            setSearchOpen(false);
            setSelectedRoute({ route });
          }}
        />
      )}

      {/* Route Detail View */}
      {selectedRoute && (
        <RouteDetailView
          route={selectedRoute.route}
          initialDirection={selectedRoute.direction}
          groups={groups}
          onToggleFavorite={handleToggleFavorite}
          onSelectOtherRoute={(city, routeUID, routeName) =>
            setSelectedRoute({
              route: {
                RouteUID: routeUID,
                RouteID: routeUID,
                RouteName: { Zh_tw: routeName },
                City: city,
                DepartureStopNameZh: '',
                DestinationStopNameZh: '',
              },
            })
          }
          onJumpToNearby={(lat, lon, stopName) => {
            setSelectedRoute(null);
            setNearbyFocus({ lat, lon, label: stopName, mode: 'bike' });
            setActiveTab('nearby');
          }}
          onBack={() => {
            setSelectedRoute(null);
            void refreshActiveGroupEtas();
          }}
        />
      )}

      {/* Group Manager Modal */}
      {groupManagerOpen && (
        <GroupManagerModal
          groups={groups}
          onSaveGroups={(next) => {
            setGroups(next);
            void saveFavoriteGroups(next);
            if (!next.some((g) => g.id === activeGroupId) && next[0]) {
              setActiveGroupId(next[0].id);
            }
          }}
          onClose={() => setGroupManagerOpen(false)}
        />
      )}
    </div>
  );
}
