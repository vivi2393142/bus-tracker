import { Bike, Bookmark, Check, Bus, ExternalLink, MapPin, Navigation, X } from 'lucide-react';
import type { BusStopItem, FavoriteGroup, TdxCityScope } from '../types/tdx';

interface StopActionSheetProps {
  city: TdxCityScope;
  routeUID: string;
  routeName: string;
  direction: number;
  directionLabel: string;
  stop: BusStopItem;
  groups: FavoriteGroup[];
  onToggleFavorite: (groupId: string) => void;
  onOpenStopRoutes: () => void;
  onJumpToNearby?: (lat: number, lon: number, stopName: string) => void;
  onFocusOnRouteMap?: (stopUID: string) => void;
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
  onOpenStopRoutes,
  onJumpToNearby,
  onFocusOnRouteMap,
  onClose,
}: StopActionSheetProps) {
  const itemId = `${city}:${routeUID}:${direction}:${stop.StopUID}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface rounded-t-2xl p-5 pb-safe shadow-2xl border-t border-hairline"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-oxblood">
              {routeName} · {directionLabel}
            </span>
            <h3 className="font-serif-display text-[22px] font-medium text-ink mt-0.5">
              {stop.StopName.Zh_tw}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted active:bg-ground"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 收藏至分群 */}
        <div className="mb-4">
          <div className="flex items-center gap-1.5 text-[12px] text-muted mb-2">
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
                      ? 'bg-oxblood text-white'
                      : 'bg-ground text-ink border border-hairline'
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
        <div className="space-y-2 border-t border-hairline pt-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStopRoutes();
            }}
            className="w-full px-3.5 py-2.5 rounded-lg bg-ground flex items-center justify-between text-[14px] font-medium text-ink active:bg-neutral-pill"
          >
            <span className="flex items-center gap-2">
              <Bus className="w-4 h-4 text-oxblood" />
              <span>本站牌所有公車路線</span>
            </span>
            <span className="font-mono-label text-[11px] text-muted">查看</span>
          </button>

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
              className="w-full px-3.5 py-2.5 rounded-lg bg-ground flex items-center gap-2 text-[14px] font-medium text-ink active:bg-neutral-pill"
            >
              <Bike className="w-4 h-4 text-muted" />
              <span>查看站牌附近 YouBike</span>
            </button>
          )}

          {onFocusOnRouteMap && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onFocusOnRouteMap(stop.StopUID);
              }}
              className="w-full px-3.5 py-2.5 rounded-lg bg-ground flex items-center gap-2 text-[14px] font-medium text-ink active:bg-neutral-pill"
            >
              <MapPin className="w-4 h-4 text-muted" />
              <span>在路線地圖上看站牌位置</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${stop.StopPosition.PositionLat},${stop.StopPosition.PositionLon}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-lg bg-ground border border-hairline flex items-center justify-center gap-1.5 text-[13px] font-medium text-ink active:bg-neutral-pill"
            >
              <ExternalLink className="w-3.5 h-3.5 text-muted" />
              <span>Google 地圖</span>
            </a>

            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${stop.StopPosition.PositionLat},${stop.StopPosition.PositionLon}&travelmode=walking`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-lg bg-oxblood flex items-center justify-center gap-1.5 text-[13px] font-medium text-white active:opacity-90"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>導航至站牌</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
