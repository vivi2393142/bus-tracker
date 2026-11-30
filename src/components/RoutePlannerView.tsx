import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bus,
  ClipboardPaste,
  Footprints,
  LocateFixed,
  Navigation,
  TrainFront,
} from 'lucide-react';
import type { MaaSRoutePlan, MaaSSection } from '../types/tdx';
import {
  fetchMaaSRouting,
  resolveLocationInput,
  searchPlacesAndStops,
} from '../lib/tdxClient';

interface RoutePlannerViewProps {
  initialGmapUrl?: string | null;
}

interface PointState {
  lat: number;
  lng: number;
  label: string;
}

function formatHHMM(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function renderSectionBadge(section: MaaSSection, idx: number) {
  const mode = section.transport?.mode?.toLowerCase() ?? section.type;
  const mins = Math.max(1, Math.round((section.travelSummary?.duration ?? 60) / 60));

  if (mode === 'pedestrian' || section.type === 'pedestrian') {
    return (
      <span
        key={idx}
        className="inline-flex items-center gap-1 text-[12px] text-muted"
      >
        <Footprints className="w-3.5 h-3.5" />
        <span>{mins}分</span>
      </span>
    );
  }

  if (mode === 'cycle' || section.type === 'cycle') {
    return (
      <span
        key={idx}
        className="inline-flex items-center gap-1 text-[12px] text-muted"
      >
        <span>騎車 {mins}分</span>
      </span>
    );
  }

  const isBus = mode === 'bus';
  const name = section.transport?.shortName || section.transport?.name || '轉乘';
  return (
    <span
      key={idx}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-bold font-mono-label ${
        isBus
          ? 'bg-oxblood text-white'
          : 'bg-ink text-ground'
      }`}
    >
      {isBus ? <Bus className="w-3 h-3" /> : <TrainFront className="w-3 h-3" />}
      <span>{name}</span>
    </span>
  );
}

export function RoutePlannerView({ initialGmapUrl }: RoutePlannerViewProps) {
  const [origin, setOrigin] = useState<PointState | null>(null);
  const [originInput, setOriginInput] = useState('');
  const [editingOrigin, setEditingOrigin] = useState(false);
  const [destInput, setDestInput] = useState(initialGmapUrl ?? '');
  const [destPoint, setDestPoint] = useState<PointState | null>(null);
  const [busOnly, setBusOnly] = useState(false);

  const [suggestions, setSuggestions] = useState<
    Array<{ name: string; subtitle: string; lat: number; lng: number }>
  >([]);
  const [suggestTarget, setSuggestTarget] = useState<'origin' | 'dest'>('dest');

  const [plans, setPlans] = useState<MaaSRoutePlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);

  // 取得目前 GPS 位置作為預設起點
  const detectOrigin = useCallback((): Promise<PointState> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        const fallback = { lat: 25.0478, lng: 121.517, label: '台北車站 (預設)' };
        setOrigin(fallback);
        resolve(fallback);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const pt = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: '目前位置 (GPS)',
          };
          setOrigin(pt);
          resolve(pt);
        },
        () => {
          const fallback = { lat: 25.0478, lng: 121.517, label: '台北車站 (未授權定位)' };
          setOrigin(fallback);
          resolve(fallback);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }, []);

  useEffect(() => {
    void detectOrigin();
  }, [detectOrigin]);

  const runPlanningWithPoints = useCallback(
    async (orig: PointState, dest: PointState, onlyBus = busOnly) => {
      setLoading(true);
      setError(null);
      setSuggestions([]);
      try {
        const result = await fetchMaaSRouting({
          originLat: orig.lat,
          originLng: orig.lng,
          destLat: dest.lat,
          destLng: dest.lng,
          busOnly: onlyBus,
        });
        setPlans(result);
        setExpandedIdx(0);
      } catch (err) {
        setError(err instanceof Error ? err.message : '路線規劃失敗');
        setPlans([]);
      } finally {
        setLoading(false);
      }
    },
    [busOnly]
  );

  const runPlanning = useCallback(
    async (rawDest: string, onlyBus = busOnly) => {
      const trimmed = rawDest.trim();
      if (!trimmed) return;
      setLoading(true);
      setError(null);
      setSuggestions([]);

      const isLinkOrCoord =
        /https?:\/\//i.test(trimmed) ||
        /^-?\d+(?:\.\d+)?\s*[,，\s]\s*-?\d+(?:\.\d+)?$/.test(trimmed);

      try {
        if (!isLinkOrCoord) {
          // 直接輸入站名或地標關鍵字時，搜尋候選站牌與地點
          const found = await searchPlacesAndStops(trimmed);
          if (found.length === 0) {
            throw new Error(`找不到「${trimmed}」，可改貼 Google Maps 連結或完整站名`);
          }
          if (found.length === 1) {
            const destPt = { lat: found[0].lat, lng: found[0].lng, label: found[0].name };
            setDestPoint(destPt);
            const activeOrigin = origin ?? (await detectOrigin());
            await runPlanningWithPoints(activeOrigin, destPt, onlyBus);
            return;
          }
          setSuggestTarget('dest');
          setSuggestions(found);
          setLoading(false);
          return;
        }

        const resolvedDest = await resolveLocationInput(trimmed);
        let activeOrigin: PointState;
        if (resolvedDest.origin) {
          activeOrigin = {
            lat: resolvedDest.origin.lat,
            lng: resolvedDest.origin.lng,
            label: resolvedDest.origin.name,
          };
          setOrigin(activeOrigin);
        } else {
          activeOrigin = origin ?? (await detectOrigin());
        }

        const destPt = {
          lat: resolvedDest.lat,
          lng: resolvedDest.lng,
          label: resolvedDest.name,
        };
        setDestPoint(destPt);
        await runPlanningWithPoints(activeOrigin, destPt, onlyBus);
      } catch (err) {
        setError(err instanceof Error ? err.message : '路線規劃失敗');
        setPlans([]);
        setLoading(false);
      }
    },
    [busOnly, detectOrigin, origin, runPlanningWithPoints]
  );

  // 若透過 /?gmap=<url> 或 /route?gmap=<url> 帶入，自動執行規劃
  useEffect(() => {
    if (initialGmapUrl) {
      void runPlanning(initialGmapUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGmapUrl]);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDestInput(text);
        void runPlanning(text);
      }
    } catch {
      setError('無法讀取剪貼簿，請長按輸入框手動貼上 Google Maps 分享連結。');
    }
  };

  return (
    <div className="space-y-4">
      {/* 起訖點卡片 */}
      <div className="card-embedded rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-oxblood font-bold">
            ROUTE PLANNER
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void detectOrigin()}
              className="text-[12px] text-muted flex items-center gap-1 active:text-ink"
            >
              <LocateFixed className="w-3.5 h-3.5 text-oxblood" />
              <span className="truncate max-w-[140px]">
                {origin ? origin.label : '定位中...'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setEditingOrigin((p) => !p)}
              className="text-[11px] text-oxblood underline underline-offset-2"
            >
              {editingOrigin ? '用GPS' : '改起點'}
            </button>
          </div>
        </div>

        {editingOrigin && (
          <div className="flex gap-2">
            <input
              type="text"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && originInput.trim()) {
                  void searchPlacesAndStops(originInput).then((list) => {
                    setSuggestTarget('origin');
                    setSuggestions(list);
                  });
                }
              }}
              placeholder="輸入起點站名或地標（如：台北車站）"
              className="flex-1 rounded-lg border border-hairline bg-ground px-3 py-2 text-[13px] text-ink placeholder:text-muted focus:outline-none focus:border-oxblood"
            />
            <button
              type="button"
              onClick={() => {
                if (!originInput.trim()) return;
                void searchPlacesAndStops(originInput).then((list) => {
                  setSuggestTarget('origin');
                  setSuggestions(list);
                });
              }}
              className="px-3 py-2 rounded-lg bg-ground border border-hairline text-[12px] font-medium text-ink shrink-0"
            >
              搜尋
            </button>
          </div>
        )}

        <div className="space-y-2">
          <input
            type="text"
            value={destInput}
            onChange={(e) => setDestInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void runPlanning(destInput)}
            placeholder="輸入站名、地標或貼上 Google Maps 連結"
            className="w-full rounded-lg border border-hairline bg-ground px-3.5 py-2.5 text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-oxblood"
          />

          {suggestions.length > 0 && (
            <div className="rounded-lg border border-hairline bg-ground divide-y divide-hairline max-h-48 overflow-y-auto">
              {suggestions.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    const pt = { lat: s.lat, lng: s.lng, label: s.name };
                    setSuggestions([]);
                    if (suggestTarget === 'origin') {
                      setOrigin(pt);
                      setOriginInput(s.name);
                      setEditingOrigin(false);
                      if (destPoint) void runPlanningWithPoints(pt, destPoint);
                    } else {
                      setDestPoint(pt);
                      setDestInput(s.name);
                      if (origin) void runPlanningWithPoints(origin, pt);
                    }
                  }}
                  className="w-full px-3 py-2 text-left active:bg-neutral-pill"
                >
                  <p className="text-[13px] font-medium text-ink truncate">{s.name}</p>
                  <p className="text-[11px] text-muted truncate">{s.subtitle}</p>
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handlePasteClipboard()}
              className="flex-1 py-2 rounded-lg bg-ground border border-hairline text-[13px] font-medium text-ink flex items-center justify-center gap-1.5 active:bg-neutral-pill"
            >
              <ClipboardPaste className="w-4 h-4 text-oxblood" />
              <span>貼上連結</span>
            </button>

            <button
              type="button"
              onClick={() => void runPlanning(destInput)}
              disabled={loading || !destInput.trim()}
              className="flex-1 py-2 rounded-lg bg-oxblood text-white text-[13px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 active:opacity-90"
            >
              <Navigation className="w-4 h-4" />
              <span>{loading ? '規劃中...' : '查詢最快路線'}</span>
            </button>
          </div>
        </div>

        {/* 運具模式切換 */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-hairline">
          <span className="text-[12px] text-muted leading-snug flex-1">
            {destPoint
              ? `${origin ? origin.label : '目前位置'} → ${destPoint.label}`
              : '支援站名搜尋或 Google Maps 連結'}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !busOnly;
              setBusOnly(next);
              if (destInput.trim()) void runPlanning(destInput, next);
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              busOnly
                ? 'bg-ink text-ground border-ink'
                : 'bg-surface text-muted border-hairline'
            }`}
          >
            {busOnly ? '僅搭公車' : '公車 + 捷運'}
          </button>
        </div>
      </div>

      {error && (
        <div className="card-embedded rounded-xl p-4 text-[13px] text-oxblood">
          {error}
        </div>
      )}

      {/* 規劃結果列表 */}
      {plans.length > 0 && (
        <div className="space-y-2.5">
          {plans.map((plan, idx) => {
            const totalMins = Math.max(1, Math.round(plan.travel_time / 60));
            const totalFare = plan.sections.reduce(
              (sum, s) => sum + (s.transport?.fare ?? 0),
              0
            );
            const isExpanded = expandedIdx === idx;

            return (
              <div key={idx} className="card-embedded rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedIdx(isExpanded ? null : idx)}
                  className="w-full p-4 text-left active:bg-ground"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-label text-[15px] font-bold text-ink">
                        {formatHHMM(plan.start_time)} – {formatHHMM(plan.end_time)}
                      </span>
                      {idx === 0 && (
                        <span className="font-mono-label text-[10px] uppercase px-1.5 py-0.5 rounded bg-oxblood text-white">
                          最快抵達
                        </span>
                      )}
                    </div>

                    <div className="font-mono-label text-[12px] text-muted">
                      {totalFare > 0 && <span className="mr-2">NT${totalFare}</span>}
                      <span className="text-ink font-bold">約 {totalMins} 分</span>
                    </div>
                  </div>

                  {/* 轉乘鏈 */}
                  <div className="flex items-center flex-wrap gap-1.5">
                    {plan.sections.map((sec, sIdx) => (
                      <div key={sIdx} className="flex items-center gap-1.5">
                        {renderSectionBadge(sec, sIdx)}
                        {sIdx < plan.sections.length - 1 && (
                          <ArrowRight className="w-3 h-3 text-muted" />
                        )}
                      </div>
                    ))}
                  </div>
                </button>

                {/* 詳細分段步驟 */}
                {isExpanded && (
                  <div className="border-t border-hairline bg-ground/50 px-4 py-3 space-y-2.5">
                    {plan.sections.map((sec, sIdx) => {
                      const mins = Math.max(
                        1,
                        Math.round((sec.travelSummary?.duration ?? 60) / 60)
                      );
                      const fromName = sec.departure?.place?.name;
                      const toName = sec.arrival?.place?.name;
                      const isTransit = sec.type === 'transit';

                      return (
                        <div key={sIdx} className="text-[13px] flex items-start gap-2.5">
                          <span className="font-mono-label text-[11px] text-muted mt-0.5 shrink-0">
                            {formatHHMM(sec.departure?.time ?? '')}
                          </span>
                          <div className="min-w-0">
                            {isTransit ? (
                              <>
                                <p className="font-medium text-ink">
                                  搭乘 {sec.transport?.shortName || sec.transport?.name}
                                  {sec.transport?.headsign && (
                                    <span className="text-muted font-normal">
                                      {' '}
                                      (往 {sec.transport.headsign})
                                    </span>
                                  )}
                                </p>
                                <p className="text-[12px] text-muted">
                                  {fromName} 上車 → {toName} 下車（{mins} 分鐘）
                                </p>
                              </>
                            ) : (
                              <p className="text-muted">
                                {sec.type === 'cycle' ? '騎乘自行車' : '步行'}至{' '}
                                {toName || '目的地'}（約 {mins} 分鐘）
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
