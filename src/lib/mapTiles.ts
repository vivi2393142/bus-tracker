import L from 'leaflet';

/**
 * 使用免金鑰的 OpenStreetMap 標準圖磚，確保穩定顯示不出現 API KEY 浮水印。
 */
export function createAdaptiveTileLayer(): L.TileLayer {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
  });
}
