import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { CITY_LABELS, type BusEta, type TdxCityScope } from '../types/tdx';
import { fetchStopOtherRoutes } from '../lib/tdxClient';
import { formatBusEta } from '../lib/etaFormatter';
import { usePullToRefresh } from '../lib/usePullToRefresh';

interface StopRoutesViewProps {
  city: TdxCityScope;
  stopUID: string;
  stopName: string;
  onSelectRoute: (
    city: TdxCityScope,
    routeUID: string,
    routeName: string,
    direction?: number
  ) => void;
  onBack: () => void;
}

export function StopRoutesView({
  city,
  stopUID,
  stopName,
  onSelectRoute,
  onBack,
}: StopRoutesViewProps) {
  const [routes, setRoutes] = useState<Array<BusEta & { directionLabel?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const list = await fetchStopOtherRoutes(city, stopUID, stopName);
      setRoutes(list);
    } catch {
      setRoutes([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [city, stopUID, stopName]);

  useEffect(() => {
    void load();
  }, [load]);

  const { pullDistance, isRefreshing: ptrRefreshing, bind: ptrBind } =
    usePullToRefresh(load);

  return (
    <div className="fixed inset-0 z-50 bg-ground flex flex-col">
      <header className="pt-safe px-5 pb-3 bg-ground/95 backdrop-blur-sm border-b border-hairline sticky top-0 z-20">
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

            <button
              type="button"
              onClick={() => void load()}
              disabled={refreshing}
              className="p-1.5 rounded-lg text-ink active:bg-neutral-pill disabled:opacity-40"
              aria-label="重新整理"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-oxblood">
            STOP ROUTES · {CITY_LABELS[city]}
          </span>
          <h1 className="font-serif-display text-[28px] font-medium text-ink leading-tight mt-0.5">
            {stopName}
          </h1>
        </div>
      </header>

      <main {...ptrBind} className="flex-1 overflow-y-auto px-5 py-4 pb-12">
        {(pullDistance > 10 || ptrRefreshing) && (
          <div
            className="flex items-center justify-center py-1.5 text-[11px] font-mono-label text-oxblood"
            style={{ height: ptrRefreshing ? 30 : pullDistance * 0.45 }}
          >
            {ptrRefreshing ? 'REFRESHING...' : pullDistance >= 60 ? '放開以更新' : '下拉更新'}
          </div>
        )}

        <div className="max-w-md mx-auto">
          {loading ? (
            <p className="font-mono-label text-[12px] text-muted py-12 text-center">
              LOADING STOP ROUTES...
            </p>
          ) : routes.length === 0 ? (
            <p className="text-[14px] text-muted py-12 text-center">
              目前查無此站牌其他公車動態
            </p>
          ) : (
            <div className="card-embedded rounded-xl divide-y divide-hairline overflow-hidden">
              {routes.map((r) => {
                const formatted = formatBusEta({
                  eta: r,
                  direction: r.Direction,
                  stopUID: r.StopUID,
                });

                return (
                  <button
                    key={`${r.RouteUID}-${r.Direction}`}
                    type="button"
                    onClick={() =>
                      onSelectRoute(city, r.RouteUID, r.RouteName.Zh_tw, r.Direction)
                    }
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-ground/60"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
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

                      <div className="min-w-0">
                        <span className="font-mono-label text-[16px] font-bold text-ink block">
                          {r.RouteName.Zh_tw}
                        </span>
                        {r.directionLabel && (
                          <span className="text-[12px] text-muted block truncate">
                            {r.directionLabel}
                          </span>
                        )}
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
      </main>
    </div>
  );
}
