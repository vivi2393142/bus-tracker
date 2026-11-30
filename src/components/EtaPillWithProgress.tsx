import { Loader2 } from 'lucide-react';
import type { FormattedEta } from '../lib/etaFormatter';

interface EtaPillWithProgressProps {
  formatted: FormattedEta;
  isLoading: boolean;
  /** 每次重新抓取成功後遞增，用來重設 20 秒倒數外框進度條 */
  cycleKey: number;
}

/**
 * 帶有 20 秒自動更新進度外框的 ETA 膠囊，於初次載入中顯示轉圈而非「無資料」。
 */
export function EtaPillWithProgress({
  formatted,
  isLoading,
  cycleKey,
}: EtaPillWithProgressProps) {
  if (isLoading) {
    return (
      <span className="font-mono-label w-20 h-8 shrink-0 rounded-lg bg-neutral-pill text-muted flex items-center justify-center">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      </span>
    );
  }

  return (
    <span
      className={`relative font-mono-label w-20 h-8 shrink-0 rounded-lg text-[13px] font-bold flex items-center justify-center overflow-hidden ${
        formatted.isUrgent
          ? 'bg-oxblood text-white'
          : formatted.isDepartingSoon
            ? 'bg-surface text-oxblood'
            : 'bg-neutral-pill text-ink'
      }`}
    >
      <svg
        key={cycleKey}
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox="0 0 80 32"
        preserveAspectRatio="none"
      >
        {/* 底框 */}
        <rect
          x="1"
          y="1"
          width="78"
          height="30"
          rx="7"
          fill="none"
          stroke={formatted.isUrgent ? 'rgba(255,255,255,0.22)' : 'rgba(142,141,150,0.25)'}
          strokeWidth="1.5"
        />
        {/* 20 秒跑動進度外框 */}
        <rect
          x="1"
          y="1"
          width="78"
          height="30"
          rx="7"
          fill="none"
          stroke={formatted.isUrgent ? 'rgba(255,255,255,0.85)' : 'var(--accent-oxblood)'}
          strokeWidth="1.5"
          pathLength={100}
          strokeDasharray="100"
          strokeLinecap="round"
          className="animate-eta-ring"
        />
      </svg>
      <span className="relative z-10">{formatted.label}</span>
    </span>
  );
}
