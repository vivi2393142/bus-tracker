import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bus, Lock, MapPin, Navigation, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import type {
  BusEta,
  BusRouteStatic,
  BusStopItem,
  FavoriteGroup,
  FavoriteStopItem,
  TdxCityScope,
} from './types/tdx';
import { getFavoriteGroups, saveFavoriteGroups } from './lib/db';
import {
  fetchAuthStatus,
  fetchRouteLiveStatus,
  setStoredAccessKey,
} from './lib/tdxClient';
import { formatBusEta } from './lib/etaFormatter';
import { usePullToRefresh } from './lib/usePullToRefresh';
import { useHorizontalSwipe } from './lib/useHorizontalSwipe';
import { SearchOverlay } from './components/SearchOverlay';
import { RouteDetailView } from './components/RouteDetailView';
import { GroupManagerModal } from './components/GroupManagerModal';
import { NearbyView } from './components/NearbyView';
import { RoutePlannerView } from './components/RoutePlannerView';
import { EtaPillWithProgress } from './components/EtaPillWithProgress';

type Tab = 'favorites' | 'nearby' | 'route';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('favorites');
  const [groups, setGroups] = useState<FavoriteGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>('fav');
  const [searchOpen, setSearchOpen] = useState(false);
  const [groupManagerOpen, setGroupManagerOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'none' | 'passcode' | 'google'>('none');
  const [authRequired, setAuthRequired] = useState(false);
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [initialGmapUrl, setInitialGmapUrl] = useState<string | null>(null);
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
  const [refreshCycleKey, setRefreshCycleKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [groupSlideDir, setGroupSlideDir] = useState<'left' | 'right' | null>(null);

  // 載入 IndexedDB 中的自訂分群，並支援 ?group=<id>、?gmap=<url> 與 ?key=<secret>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const keyParam = params.get('key');
    if (keyParam) {
      setStoredAccessKey(keyParam);
      params.delete('key');
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
      );
    }

    const gmapParam = params.get('gmap');
    if (gmapParam || window.location.pathname === '/route') {
      if (gmapParam) setInitialGmapUrl(gmapParam);
      setActiveTab('route');
    }

    const onUnauthorized = () => setAuthRequired(true);
    window.addEventListener('bus-tracker:unauthorized', onUnauthorized);

    void fetchAuthStatus().then((status) => {
      setAuthMode(status.mode);
      if (!status.authenticated) {
        setAuthRequired(true);
      }
    });

    void getFavoriteGroups().then((loaded) => {
      setGroups(loaded);
      const urlGroup = params.get('group');
      if (urlGroup && loaded.some((g) => g.id === urlGroup)) {
        setActiveGroupId(urlGroup);
      } else if (loaded.length > 0) {
        setActiveGroupId(loaded[0].id);
      }
    });

    return () => window.removeEventListener('bus-tracker:unauthorized', onUnauthorized);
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
      setGroupEtas((prev) => ({ ...prev, ...nextMap }));
      setRefreshCycleKey((k) => k + 1);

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

  // 僅在「收藏分頁實際處於最前景且無遮罩／子頁面」時，才每 20 秒自動更新
  useEffect(() => {
    const isHomeActive =
      activeTab === 'favorites' &&
      !selectedRoute &&
      !searchOpen &&
      !groupManagerOpen &&
      !authRequired;

    if (!isHomeActive) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshActiveGroupEtas();
      }
    }, 20_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshActiveGroupEtas();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    activeTab,
    selectedRoute,
    searchOpen,
    groupManagerOpen,
    authRequired,
    refreshActiveGroupEtas,
  ]);

  const { pullDistance, isRefreshing: ptrRefreshing, bind: ptrBind } =
    usePullToRefresh(refreshActiveGroupEtas);

  const switchGroupBy = (delta: 1 | -1) => {
    if (groups.length < 2) return;
    const curIdx = groups.findIndex((g) => g.id === activeGroup?.id);
    if (curIdx === -1) return;
    const nextIdx = (curIdx + delta + groups.length) % groups.length;
    setGroupSlideDir(delta > 0 ? 'right' : 'left');
    setActiveGroupId(groups[nextIdx].id);
  };

  const groupSwipeBind = useHorizontalSwipe(
    () => switchGroupBy(1),
    () => switchGroupBy(-1)
  );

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
    <div className="min-h-dvh flex flex-col bg-ground text-ink">
      {/* Top Floating Chrome */}
      <header className="pt-safe px-5 pb-0 bg-ground/95 backdrop-blur-sm sticky top-0 z-20 border-b border-hairline/80">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <span className="font-mono-label text-[11px] uppercase tracking-[0.12em] text-oxblood font-bold">
                LIVE · TAIWAN BUS
              </span>
              <span className="font-mono-label text-[10px] text-muted/70">
                #{__APP_VERSION__}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {lastUpdated && (
                <span className="font-mono-label text-[11px] text-muted">
                  {lastUpdated} 更新
                </span>
              )}
              {activeGroup && activeGroup.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => void refreshActiveGroupEtas()}
                  disabled={refreshingGroup}
                  className="p-1 text-muted active:text-ink"
                  aria-label="重新整理"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingGroup ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>

          <h1 className="font-serif-display text-[32px] leading-[1.1] font-medium text-ink mb-3">
            我的乘車
          </h1>

          {/* Search Bar Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full card-embedded rounded-lg px-3.5 py-2.5 flex items-center gap-2.5 text-left active:scale-[0.99] transition-transform mb-3"
          >
            <Search className="w-4 h-4 text-muted shrink-0" />
            <span className="text-[14px] text-muted">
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
                          ? 'border-oxblood text-ink'
                          : 'border-transparent text-muted'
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
                className="pb-2.5 pl-2 text-[12px] text-muted hover:text-ink flex items-center gap-1 shrink-0"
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
      <main
        {...(activeTab === 'favorites'
          ? {
              onTouchStart: (e: React.TouchEvent) => {
                ptrBind.onTouchStart(e);
                groupSwipeBind.onTouchStart(e);
              },
              onTouchMove: ptrBind.onTouchMove,
              onTouchEnd: (e: React.TouchEvent) => {
                void ptrBind.onTouchEnd();
                groupSwipeBind.onTouchEnd(e);
              },
            }
          : {})}
        className="flex-1 px-5 py-4 pb-28 max-w-md w-full mx-auto"
      >
        {activeTab === 'favorites' && (pullDistance > 10 || ptrRefreshing) && (
          <div
            className="flex items-center justify-center py-1.5 text-[11px] font-mono-label text-oxblood"
            style={{ height: ptrRefreshing ? 30 : pullDistance * 0.45 }}
          >
            {ptrRefreshing
              ? 'REFRESHING...'
              : pullDistance >= 60
                ? '放開以更新動態'
                : '下拉更新'}
          </div>
        )}
        {activeTab === 'favorites' && (
          <div
            key={activeGroup?.id ?? 'empty'}
            className={
              groupSlideDir === 'right'
                ? 'animate-slide-from-right'
                : groupSlideDir === 'left'
                  ? 'animate-slide-from-left'
                  : ''
            }
          >
            {!activeGroup || activeGroup.items.length === 0 ? (
              <div className="card-embedded rounded-xl p-6 text-center">
                <p className="font-mono-label text-[11px] uppercase tracking-[0.1em] text-oxblood mb-1.5">
                  EMPTY GROUP
                </p>
                <h2 className="font-serif-display text-[22px] font-medium mb-2">
                  「{activeGroup?.name ?? '最愛'}」尚未加入站牌
                </h2>
                <p className="text-[14px] text-muted leading-relaxed mb-4">
                  點擊上方搜尋列使用公車鍵盤查找路線，點選任一站牌即可收藏到此分群。
                </p>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="px-4 py-2 rounded-lg bg-oxblood text-white text-[13px] font-medium active:opacity-90"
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
                        <EtaPillWithProgress
                          formatted={formatted}
                          isLoading={refreshingGroup && !eta}
                          cycleKey={refreshCycleKey}
                        />

                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono-label text-[16px] font-bold text-ink">
                              {item.routeName}
                            </span>
                            <span className="text-[12px] text-muted truncate">
                              {item.directionLabel}
                            </span>
                          </div>
                          <p className="text-[15px] font-medium text-ink truncate mt-0.5">
                            {item.stopName}
                          </p>
                        </div>
                      </div>

                      {formatted.plateNumb && (
                        <span className="font-mono-label text-[11px] text-muted shrink-0">
                          {formatted.plateNumb}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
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
          <RoutePlannerView initialGmapUrl={initialGmapUrl} />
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
                ? 'text-oxblood bg-ground'
                : 'text-muted'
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
                ? 'text-oxblood bg-ground'
                : 'text-muted'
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
                ? 'text-oxblood bg-ground'
                : 'text-muted'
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
          onSelectOtherRoute={(city, routeUID, routeName, direction) =>
            setSelectedRoute({
              route: {
                RouteUID: routeUID,
                RouteID: routeUID,
                RouteName: { Zh_tw: routeName },
                City: city,
                DepartureStopNameZh: '',
                DestinationStopNameZh: '',
              },
              direction,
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

      {/* 存取驗證鎖 (支援 Google 白名單登入或 APP_ACCESS_KEY) */}
      {authRequired && (
        <div className="fixed inset-0 z-50 bg-ground/95 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full max-w-xs card-embedded rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-oxblood">
              <Lock className="w-4 h-4" />
              <span className="font-mono-label text-[11px] uppercase tracking-[0.1em] font-bold">
                PRIVATE ACCESS
              </span>
            </div>

            {authMode === 'google' ? (
              <>
                <h2 className="font-serif-display text-[24px] font-medium text-ink leading-tight">
                  登入個人帳號
                </h2>
                <p className="text-[13px] text-muted leading-relaxed">
                  此公車查詢服務僅限授權的白名單 Google 帳號存取。
                </p>
                <a
                  href="/api/auth/login"
                  className="w-full py-2.5 rounded-lg bg-oxblood text-white text-[14px] font-medium flex items-center justify-center gap-2 active:opacity-90"
                >
                  <span>使用 Google 帳號登入</span>
                </a>
              </>
            ) : (
              <>
                <h2 className="font-serif-display text-[22px] font-medium text-ink">
                  輸入個人存取密碼
                </h2>
                <p className="text-[13px] text-muted">
                  此站點已開啟金鑰保護，輸入一次後將自動記住於本機瀏覽器。
                </p>
                <input
                  type="password"
                  value={accessKeyInput}
                  onChange={(e) => setAccessKeyInput(e.target.value)}
                  placeholder="APP_ACCESS_KEY"
                  className="w-full rounded-lg border border-hairline bg-ground px-3 py-2 text-[14px] text-ink focus:outline-none focus:border-oxblood"
                />
                <button
                  type="button"
                  onClick={() => {
                    setStoredAccessKey(accessKeyInput);
                    setAuthRequired(false);
                    setAccessKeyInput('');
                    void refreshActiveGroupEtas();
                  }}
                  className="w-full py-2.5 rounded-lg bg-oxblood text-white text-[13px] font-medium active:opacity-90"
                >
                  解鎖並載入
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
