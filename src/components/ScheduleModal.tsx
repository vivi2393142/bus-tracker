import { Clock, ExternalLink, X } from 'lucide-react';
import type { BusSchedule, BusServiceDay } from '../types/tdx';

interface ScheduleModalProps {
  routeName: string;
  directionLabel: string;
  direction: number;
  schedules: BusSchedule[];
  onClose: () => void;
}

const WEEKDAY_KEYS: Array<keyof BusServiceDay> = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function matchesToday(serviceDay?: BusServiceDay): boolean {
  if (!serviceDay) return true;
  const key = WEEKDAY_KEYS[new Date().getDay()];
  return serviceDay[key] === 1;
}

export function ScheduleModal({
  routeName,
  directionLabel,
  direction,
  schedules,
  onClose,
}: ScheduleModalProps) {
  const dirSchedules = schedules.filter(
    (s) => s.Direction === direction || s.Direction === 2
  );

  // 收集今日班表時刻
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const rawTimes: string[] = [];
  for (const sched of dirSchedules) {
    for (const trip of sched.Timetables ?? []) {
      if (!matchesToday(trip.ServiceDay)) continue;
      const firstStop = trip.StopTimes[0];
      const t = firstStop?.DepartureTime ?? firstStop?.ArrivalTime;
      if (t) rawTimes.push(t.slice(0, 5));
    }
  }

  // 若今日篩選為空，退回顯示全部班次
  if (rawTimes.length === 0) {
    for (const sched of dirSchedules) {
      for (const trip of sched.Timetables ?? []) {
        const firstStop = trip.StopTimes[0];
        const t = firstStop?.DepartureTime ?? firstStop?.ArrivalTime;
        if (t) rawTimes.push(t.slice(0, 5));
      }
    }
  }

  const uniqueTimes = Array.from(new Set(rawTimes)).sort();
  const nextUpcoming = uniqueTimes.find((t) => {
    const [h, m] = t.split(':').map(Number);
    return !Number.isNaN(h) && h * 60 + m >= nowMins;
  });

  const frequencys = dirSchedules.flatMap((s) =>
    (s.Frequencys ?? []).filter((f) => matchesToday(f.ServiceDay))
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface rounded-t-2xl p-5 pb-safe shadow-2xl border-t border-hairline max-h-[80dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4 shrink-0">
          <div>
            <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-oxblood">
              {routeName} · {directionLabel}
            </span>
            <h3 className="font-serif-display text-[22px] font-medium text-ink mt-0.5">
              發車時刻詳細資訊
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

        <div className="overflow-y-auto space-y-4 pr-1">
          {frequencys.length > 0 && (
            <div>
              <span className="font-mono-label text-[11px] uppercase tracking-[0.08em] text-muted block mb-2">
                班距時段
              </span>
              <div className="rounded-xl border border-hairline divide-y divide-hairline">
                {frequencys.map((f, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 flex items-center justify-between text-[13px]"
                  >
                    <span className="font-mono-label text-ink">
                      {f.StartTime.slice(0, 5)} – {f.EndTime.slice(0, 5)}
                    </span>
                    <span className="text-muted">
                      每 {f.MinHeadwayMins ?? '?'}
                      {f.MaxHeadwayMins && f.MaxHeadwayMins !== f.MinHeadwayMins
                        ? `–${f.MaxHeadwayMins}`
                        : ''}{' '}
                      分一班
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono-label text-[11px] uppercase tracking-[0.08em] text-muted flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>今日總站發車時刻表 ({uniqueTimes.length} 班)</span>
              </span>
            </div>

            {uniqueTimes.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-[13px] text-muted">
                  TDX 未提供此路線固定時刻表
                </p>
                <a
                  href={`https://busplus.app/search?q=${encodeURIComponent(routeName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ground border border-hairline text-[13px] font-medium text-ink"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-oxblood" />
                  <span>至 Bus+ 查看官方時刻表</span>
                </a>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {uniqueTimes.map((t) => {
                  const [h, m] = t.split(':').map(Number);
                  const isPast = !Number.isNaN(h) && h * 60 + m < nowMins;
                  const isNext = t === nextUpcoming;

                  return (
                    <div
                      key={t}
                      className={`font-mono-label text-[13px] py-1.5 rounded-lg text-center border ${
                        isNext
                          ? 'bg-oxblood text-white border-oxblood font-bold'
                          : isPast
                            ? 'bg-ground text-muted/60 border-hairline/60'
                            : 'bg-ground text-ink border-hairline'
                      }`}
                    >
                      {t}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
