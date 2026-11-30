import { useEffect, useState } from 'react';
import { Bike, Bookmark, Check, Bus, X } from 'lucide-react';
import type { BusEta, BusStopItem, FavoriteGroup, TdxCityScope } from '../types/tdx';
import { fetchStopOtherRoutes } from '../lib/tdxClient';
import { formatBusEta } from '../lib/etaFormatter';

interface StopActionSheetProps {
  city: TdxCityScope;
  routeUID: string;
  routeName: string;
  direction: number;
  directionLabel: string;
  stop: BusStopItem;
  groups: FavoriteGroup[];
  onToggleFavorite: (groupId: string) => void;
  onSelectOtherRoute: (city: TdxCityScope, routeUID: string, routeName: string) => void;
  onJumpToNearby?: (lat: number, lon: number, stopName: string) => void;
  onClose: () => void;
}

export function StopActionSheet({
  city,
  routeUID,
  routeName,
  direction,
  directionLabel,
  stop,
  groups,
  onToggleFavorite,
  onSelectOtherRoute,
  onJumpToNearby,
  onClose,
}: StopActionSheetProps) {
  const [showOtherRoutes, setShowOtherRoutes] = useState(false);
  const [otherRoutes, setOtherRoutes] = useState<BusEta[]>([]);
  const [loadingOther, setLoadingOther] = useState(false);

  const itemId = `${city}:${routeUID}:${direction}:${stop.StopUID}`;

  useEffect(() => {
    if (!showOtherRoutes) return;
    setLoadingOther(true);
    void fetchStopOtherRoutes(city, stop.StopUID)
      .then((list) => {
        const sorted = [...list].sort((a, b) => {
          const ae = a.EstimateTime ?? Number.MAX_SAFE_INTEGER;
          const be = b.EstimateTime ?? Number.MAX_SAFE_INTEGER;
          return ae - be;
        });
        setOtherRoutes(sorted);
      })
      .catch(() => setOtherRoutes([]))
      .finally(() => setLoadingOther(false));
  }, [showOtherRoutes, city, stop.StopUID]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#17161a]/30 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#ffffff] rounded-t-2xl p-5 pb-safe shadow-2xl border-t border-[#e3e1dd]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-[#8a2233]">
              {routeName} · {directionLabel}
            </span>
            <h3 className="font-serif-display text-[22px] font-medium text-[#17161a] mt-0.5">
              {stop.StopName.Zh_tw}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6b6a72] active:bg-[#f5f4f2]"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 收藏至分群 */}
        <div className="mb-4">
          <div className="flex items-center gap-1.5 text-[12px] text-[#6b6a72] mb-2">
            <Bookmark className="w-3.5 h-3.5" />
            <span>收藏此站牌至分群</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {groups.map((group) => {
              const saved = group.items.some((item) => item.id === itemId);
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => onToggleFavorite(group.id)}
                  className={`px-3 py-1.5 rounded-lg text-[13px] font-medium flex items-center gap-1.5 transition-colors ${
                    saved
                      ? 'bg-[#8a2233] text-[#ffffff]'
                      : 'bg-[#f5f4f2] text-[#17161a] border border-[#e3e1dd]'
                  }`}
                >
                  {saved && <Check className="w-3.5 h-3.5" />}
                  <span>{group.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 站牌功能按鈕 */}
        <div className="space-y-2 border-t border-[#e3e1dd] pt-3">
          <button
            type="button"
            onClick={() => setShowOtherRoutes((prev) => !prev)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#f5f4f2] flex items-center justify-between text-[14px] font-medium text-[#17161a] active:bg-[#ededeb]"
          >
            <span className="flex items-center gap-2">
              <Bus className="w-4 h-4 text-[#8a2233]" />
              <span>本站牌其他公車路線</span>
            </span>
            <span className="font-mono-label text-[11px] text-[#6b6a72]">
              {showOtherRoutes ? '收合' : '查詢'}
            </span>
          </button>

          {showOtherRoutes && (
            <div className="max-h-52 overflow-y-auto rounded-lg border border-[#e3e1dd] divide-y divide-[#e3e1dd]">
              {loadingOther ? (
                <p className="font-mono-label text-[11px] text-[#6b6a72] p-3 text-center">
                  LOADING STOP ROUTES...
                </p>
              ) : otherRoutes.length === 0 ? (
                <p className="text-[12px] text-[#6b6a72] p-3 text-center">
                  目前查無其他公車動態
                </p>
              ) : (
                otherRoutes.map((r) => {
                  const formatted = formatBusEta({
                    eta: r,
                    direction: r.Direction,
                    stopUID: r.StopUID,
                  });
                  return (
                    <button
                      key={`${r.RouteUID}-${r.Direction}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectOtherRoute(city, r.RouteUID, r.RouteName.Zh_tw);
                      }}
                      className="w-full px-3 py-2 flex items-center justify-between text-left active:bg-[#f5f4f2]"
                    >
                      <span className="font-mono-label text-[14px] font-bold text-[#17161a]">
                        {r.RouteName.Zh_tw}
                      </span>
                      <span
                        className={`font-mono-label text-[12px] px-2 py-0.5 rounded ${
                          formatted.isUrgent
                            ? 'bg-[#8a2233] text-[#ffffff]'
                            : 'bg-[#ededeb] text-[#17161a]'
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

          {onJumpToNearby && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpToNearby(
                  stop.StopPosition.PositionLat,
                  stop.StopPosition.PositionLon,
                  stop.StopName.Zh_tw
                );
              }}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#f5f4f2] flex items-center gap-2 text-[14px] font-medium text-[#17161a] active:bg-[#ededeb]"
            >
              <Bike className="w-4 h-4 text-[#6b6a72]" />
              <span>查看站牌附近 YouBike</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
