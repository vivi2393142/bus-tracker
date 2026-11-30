import { useRef, useState } from 'react';

/**
 * 適用於 iOS Standalone PWA 的輕量下拉更新 Hook。
 */
export function usePullToRefresh(onRefresh: () => Promise<void> | void) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);
  const THRESHOLD = 60;

  const getScrollTop = (target: EventTarget | null): number => {
    if (target instanceof HTMLElement && target.scrollHeight > target.clientHeight) {
      return target.scrollTop;
    }
    return window.scrollY || document.documentElement.scrollTop || 0;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (isRefreshing) return;
    if (getScrollTop(e.currentTarget) <= 2) {
      startYRef.current = e.touches[0].clientY;
    } else {
      startYRef.current = null;
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || isRefreshing) return;
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0 && getScrollTop(e.currentTarget) <= 2) {
      setPullDistance(Math.min(delta * 0.45, 84));
    } else {
      setPullDistance(0);
    }
  };

  const onTouchEnd = async () => {
    if (startYRef.current === null) return;
    const pulled = pullDistance;
    startYRef.current = null;
    setPullDistance(0);

    if (pulled >= THRESHOLD && !isRefreshing) {
      setIsRefreshing(true);
      try {
        await onRefresh();
      } finally {
        setIsRefreshing(false);
      }
    }
  };

  return {
    pullDistance,
    isRefreshing,
    threshold: THRESHOLD,
    bind: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
    },
  };
}
