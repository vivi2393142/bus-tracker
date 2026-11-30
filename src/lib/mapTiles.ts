import L from 'leaflet';

/**
 * 依系統深淺模式回傳對應的 CartoDB 圖磚層，避免深色模式反轉濾鏡或圖磚載入空白。
 */
export function createAdaptiveTileLayer(): L.TileLayer {
  const isDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  const url = isDark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

  return L.tileLayer(url, {
    subdomains: 'abcd',
    maxZoom: 19,
  });
}
