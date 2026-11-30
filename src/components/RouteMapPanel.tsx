import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { BusA1Position, BusStopItem } from '../types/tdx';

interface RouteMapPanelProps {
  stops: BusStopItem[];
  buses: BusA1Position[];
  userLocation?: { lat: number; lon: number } | null;
  focusedStopUid?: string | null;
}

export function RouteMapPanel({
  stops,
  buses,
  userLocation,
  focusedStopUid,
}: RouteMapPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const didFitBoundsRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const first = stops[0]?.StopPosition;
    const map = L.map(containerRef.current, {
      center: [first?.PositionLat ?? 25.0478, first?.PositionLon ?? 121.517],
      zoom: 14,
      zoomControl: false,
    });

    L.tileLayer(
      'https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}',
      { attribution: '© 國土測繪中心', maxZoom: 19 }
    ).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      didFitBoundsRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    // 路線折線
    const latLngs: L.LatLngExpression[] = stops.map((s) => [
      s.StopPosition.PositionLat,
      s.StopPosition.PositionLon,
    ]);
    if (latLngs.length > 1) {
      L.polyline(latLngs, {
        color: '#6b6a72',
        weight: 3,
        opacity: 0.7,
      }).addTo(layer);
    }

    // 各站牌圓點
    for (const s of stops) {
      const isFocused = s.StopUID === focusedStopUid;
      L.circleMarker([s.StopPosition.PositionLat, s.StopPosition.PositionLon], {
        radius: isFocused ? 7 : 4,
        color: '#ffffff',
        weight: isFocused ? 2 : 1.5,
        fillColor: isFocused ? '#8a2233' : '#17161a',
        fillOpacity: isFocused ? 1 : 0.75,
      })
        .bindPopup(`${String(s.StopSequence).padStart(2, '0')} · ${s.StopName.Zh_tw}`)
        .addTo(layer);
    }

    // 使用者 GPS
    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 1,
      })
        .bindPopup('你的位置')
        .addTo(layer);
    }

    // 即時公車動態座標 (A1)
    for (const b of buses) {
      L.circleMarker([b.BusPosition.PositionLat, b.BusPosition.PositionLon], {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#c94156',
        fillOpacity: 1,
      })
        .bindPopup(`🚌 ${b.PlateNumb}`)
        .bindTooltip(b.PlateNumb, {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
          className: 'bus-plate-tooltip',
        })
        .addTo(layer);
    }

    if (focusedStopUid) {
      const target = stops.find((s) => s.StopUID === focusedStopUid);
      if (target) {
        map.setView(
          [target.StopPosition.PositionLat, target.StopPosition.PositionLon],
          15,
          { animate: true }
        );
        didFitBoundsRef.current = true;
        return;
      }
    }

    if (!didFitBoundsRef.current && latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [24, 24] });
      didFitBoundsRef.current = true;
    }
  }, [stops, buses, userLocation, focusedStopUid]);

  return (
    <div className="relative border-b border-hairline bg-surface">
      <div
        ref={containerRef}
        className={`w-full z-0 transition-[height] duration-200 ${
          expanded ? 'h-[48dvh]' : 'h-56'
        }`}
      />
      <button
        type="button"
        onClick={() => {
          setExpanded((p) => !p);
          setTimeout(() => mapRef.current?.invalidateSize(), 220);
        }}
        className="absolute top-2.5 right-2.5 z-10 card-embedded px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-ink flex items-center gap-1"
      >
        {expanded ? (
          <>
            <Minimize2 className="w-3.5 h-3.5 text-oxblood" />
            <span>縮小地圖</span>
          </>
        ) : (
          <>
            <Maximize2 className="w-3.5 h-3.5 text-oxblood" />
            <span>放大地圖</span>
          </>
        )}
      </button>
    </div>
  );
}
