import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, RefreshCw, Search, Trash2, X } from 'lucide-react';
import {
  CITY_LABELS,
  type BusRouteStatic,
  type SearchHistoryEntry,
  type SearchRegionFilter,
} from '../types/tdx';
import { addSearchHistory, clearSearchHistory, getSearchHistory } from '../lib/db';
import { fetchCityRoutes, getCitiesForFilter } from '../lib/tdxClient';
import { BusKeyboard } from './BusKeyboard';

interface SearchOverlayProps {
  onClose: () => void;
  onSelectRoute: (route: BusRouteStatic) => void;
}

const REGION_STORAGE_KEY = 'bus_tracker_search_region';

const PRIMARY_REGIONS: Array<{ id: SearchRegionFilter; label: string }> = [
  { id: 'greaterTaipei', label: '雙北' },
  { id: 'interCity', label: '公路客運' },
  { id: 'taoyuan', label: '桃園' },
  { id: 'taichung', label: '台中' },
  { id: 'tainan', label: '台南' },
  { id: 'kaohsiung', label: '高雄' },
];

const OTHER_REGIONS: Array<{ id: SearchRegionFilter; label: string }> = [
  { id: 'keelung', label: '基隆' },
  { id: 'hsinchu', label: '新竹' },
  { id: 'miaoli', label: '苗栗' },
  { id: 'changhua', label: '彰化' },
  { id: 'nantou', label: '南投' },
  { id: 'yunlin', label: '雲林' },
  { id: 'chiayi', label: '嘉義' },
  { id: 'pingtung', label: '屏東' },
  { id: 'yilan', label: '宜蘭' },
  { id: 'hualien', label: '花蓮' },
  { id: 'taitung', label: '台東' },
  { id: 'penghu', label: '澎湖' },
  { id: 'kinmen', label: '金門' },
  { id: 'lienchiang', label: '連江' },
];

export function SearchOverlay({ onClose, onSelectRoute }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<SearchRegionFilter>(() => {
    const saved = localStorage.getItem(REGION_STORAGE_KEY) as SearchRegionFilter | null;
    return saved ?? 'greaterTaipei';
  });
  const [useSystemKeyboard, setUseSystemKeyboard] = useState(false);
  const [routes, setRoutes] = useState<BusRouteStatic[]>([]);
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadRoutes = async (filter: SearchRegionFilter, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const cities = getCitiesForFilter(filter);
      const settled = await Promise.allSettled(cities.map((c) => fetchCityRoutes(c, force)));
      const loaded: BusRouteStatic[] = [];
      let firstErr: string | null = null;
      for (const res of settled) {
        if (res.status === 'fulfilled') {
          loaded.push(...res.value);
        } else if (!firstErr) {
          firstErr = res.reason instanceof Error ? res.reason.message : '部分地區路線載入失敗';
        }
      }
      setRoutes(loaded);
      if (loaded.length === 0 && firstErr) {
        setError(firstErr);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法載入路線清單');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRoutes(region);
  }, [region]);

  useEffect(() => {
    void getSearchHistory().then(setHistory);
  }, []);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const matches = routes.filter((r) => {
      const name = r.RouteName.Zh_tw.toLowerCase();
      const dep = r.DepartureStopNameZh.toLowerCase();
      const dest = r.DestinationStopNameZh.toLowerCase();
      return name.includes(q) || dep.includes(q) || dest.includes(q);
    });

    // 優先將路線名稱「開頭符合」的排在最前面，方便快速找到目標路線
    matches.sort((a, b) => {
      const aName = a.RouteName.Zh_tw.toLowerCase();
      const bName = b.RouteName.Zh_tw.toLowerCase();
      const aExact = aName === q ? 0 : aName.startsWith(q) ? 1 : 2;
      const bExact = bName === q ? 0 : bName.startsWith(q) ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      return aName.localeCompare(bName, 'zh-Hant');
    });

    return matches.slice(0, 60);
  }, [query, routes]);

  const handleSelect = async (route: BusRouteStatic) => {
    const subTitle =
      route.DepartureStopNameZh && route.DestinationStopNameZh
        ? `${route.DepartureStopNameZh} — ${route.DestinationStopNameZh}`
        : CITY_LABELS[route.City];

    const updated = await addSearchHistory({
      city: route.City,
      routeUID: route.RouteUID,
      routeName: route.RouteName.Zh_tw,
      subTitle,
    });
    setHistory(updated);
    onSelectRoute(route);
  };

  const handleSwitchSystemKeyboard = () => {
    setUseSystemKeyboard(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  return (
    <div className="fixed inset-0 z-50 bg-ground flex flex-col">
      {/* Top Search Header */}
      <header className="pt-safe px-4 pb-3 border-b border-hairline bg-ground">
        <div className="max-w-md mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="p-2 -ml-2 rounded-lg text-ink active:bg-neutral-pill"
            aria-label="返回"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 card-embedded rounded-lg px-3 py-2 flex items-center gap-2">
            <Search className="w-4 h-4 text-muted shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClick={() => {
                if (!useSystemKeyboard) {
                  handleSwitchSystemKeyboard();
                }
              }}
              inputMode={useSystemKeyboard ? 'text' : 'none'}
              placeholder="點此打字或用下方公車鍵盤"
              className="w-full bg-transparent text-[15px] text-ink placeholder:text-muted focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setQuery('');
                }}
                className="p-0.5 text-muted hover:text-ink"
                aria-label="清除"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {useSystemKeyboard && (
            <button
              type="button"
              onClick={() => {
                inputRef.current?.blur();
                setUseSystemKeyboard(false);
              }}
              className="px-2.5 py-2 rounded-lg text-[12px] font-medium text-oxblood bg-surface border border-hairline"
            >
              公車鍵盤
            </button>
          )}
        </div>

        {/* Region Filter Pills + All Taiwan Selector */}
        <div className="max-w-md mx-auto flex items-center justify-between gap-2 mt-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {PRIMARY_REGIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRegion(opt.id);
                  localStorage.setItem(REGION_STORAGE_KEY, opt.id);
                }}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium transition-colors shrink-0 ${
                  region === opt.id
                    ? 'bg-ink text-ground'
                    : 'bg-surface text-muted border border-hairline'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <select
              value={OTHER_REGIONS.some((r) => r.id === region) ? region : ''}
              onChange={(e) => {
                const val = e.target.value as SearchRegionFilter;
                if (!val) return;
                setRegion(val);
                localStorage.setItem(REGION_STORAGE_KEY, val);
              }}
              aria-label="其他縣市"
              className={`px-2.5 py-1 rounded-lg text-[12px] font-medium shrink-0 focus:outline-none ${
                OTHER_REGIONS.some((r) => r.id === region)
                  ? 'bg-ink text-ground'
                  : 'bg-surface text-muted border border-hairline'
              }`}
            >
              <option value="" disabled>
                其他縣市 ▾
              </option>
              {OTHER_REGIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void loadRoutes(region, true)}
            disabled={loading}
            className="p-1.5 text-muted hover:text-ink disabled:opacity-40"
            title="強制更新路線靜態快取"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Results / History List */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="max-w-md mx-auto">
          {error && (
            <div className="card-embedded rounded-xl p-4 mb-3 text-[13px] text-oxblood">
              {error}
            </div>
          )}

          {loading && routes.length === 0 ? (
            <p className="font-mono-label text-[12px] text-muted py-8 text-center">
              SYNCING ROUTES TO INDEXEDDB...
            </p>
          ) : !query.trim() ? (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-label text-[11px] uppercase tracking-[0.1em] text-oxblood">
                  RECENT SEARCHES
                </span>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearSearchHistory().then(() => setHistory([]))}
                    className="text-[12px] text-muted flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>清除</span>
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="text-[13px] text-muted py-6">
                  使用下方公車鍵盤輸入路線編號（例如 247、紅31、內科），靜態資料已快取於本地。
                </p>
              ) : (
                <div className="card-embedded rounded-xl divide-y divide-hairline">
                  {history.map((item) => (
                    <button
                      key={`${item.city}:${item.routeUID}`}
                      type="button"
                      onClick={() =>
                        handleSelect({
                          RouteUID: item.routeUID,
                          RouteID: item.routeUID,
                          RouteName: { Zh_tw: item.routeName },
                          City: item.city,
                          DepartureStopNameZh: '',
                          DestinationStopNameZh: '',
                        })
                      }
                      className="w-full px-4 py-3 flex items-center justify-between text-left active:bg-ground"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-label text-[16px] font-bold text-ink">
                            {item.routeName}
                          </span>
                          <span className="text-[11px] text-muted border border-hairline px-1.5 py-0.5 rounded">
                            {CITY_LABELS[item.city]}
                          </span>
                        </div>
                        <p className="text-[12px] text-muted mt-0.5">{item.subTitle}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : filteredRoutes.length === 0 ? (
            <p className="text-[13px] text-muted py-8 text-center">
              找不到符合「{query}」的公車路線，可嘗試切換地區篩選。
            </p>
          ) : (
            <div className="card-embedded rounded-xl divide-y divide-hairline">
              {filteredRoutes.map((route) => (
                <button
                  key={`${route.City}:${route.RouteUID}`}
                  type="button"
                  onClick={() => void handleSelect(route)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left active:bg-ground"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-label text-[16px] font-bold text-ink">
                        {route.RouteName.Zh_tw}
                      </span>
                      <span className="text-[11px] text-muted border border-hairline px-1.5 py-0.5 rounded shrink-0">
                        {CITY_LABELS[route.City]}
                      </span>
                      {route.isCircular && (
                        <span className="font-mono-label text-[10px] text-oxblood border border-oxblood/30 px-1.5 py-0.5 rounded shrink-0">
                          環狀
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-muted mt-0.5 truncate">
                      {route.DepartureStopNameZh} — {route.DestinationStopNameZh}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Custom Bus Keyboard (hidden when system keyboard is active) */}
      {!useSystemKeyboard && (
        <BusKeyboard
          onAppend={(text) => setQuery((prev) => prev + text)}
          onBackspace={() => setQuery((prev) => prev.slice(0, -1))}
          onClear={() => setQuery('')}
          onSwitchToSystemKeyboard={handleSwitchSystemKeyboard}
        />
      )}
    </div>
  );
}
