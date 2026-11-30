import { useRef } from 'react';

/**
 * 水平左右滑動切換分頁 Hook（避開垂直捲動誤觸）。
 */
export function useHorizontalSwipe(
  onSwipeLeft: () => void,
  onSwipeRight: () => void
) {
  const startRef = useRef<{ x: number; y: number } | null>(null);

  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) return;
      startRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!startRef.current || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - startRef.current.x;
      const dy = e.changedTouches[0].clientY - startRef.current.y;
      startRef.current = null;

      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) {
          onSwipeLeft();
        } else {
          onSwipeRight();
        }
      }
    },
  };
}
