import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { BusA1Position, BusStopItem } from '../types/tdx';
import { createAdaptiveTileLayer } from '../lib/mapTiles';

interface RouteMapPanelProps {
  stops: BusStopItem[];
  buses: BusA1Position[];
  userLocation?: { lat: number; lon: number } | null;
  focusedStopUid?: string | null;
  onCollapseMap: () => void;
}

export function RouteMapPanel({
  stops,
  buses,
  userLocation,
  focusedStopUid,
  onCollapseMap,
}: RouteMapPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const didFitBoundsRef = useRef(false);
  const dragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const first = stops[0]?.StopPosition;
    const map = L.map(containerRef.current, {
      center: [first?.PositionLat ?? 25.0478, first?.PositionLon ?? 121.517],
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    });

    createAdaptiveTileLayer().addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 120);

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

    const latLngs: L.LatLngExpression[] = stops.map((s) => [
      s.StopPosition.PositionLat,
      s.StopPosition.PositionLon,
    ]);
    if (latLngs.length > 1) {
      L.polyline(latLngs, {
        color: '#8e8d96',
        weight: 3,
        opacity: 0.75,
      }).addTo(layer);
    }

    for (const s of stops) {
      const isFocused = s.StopUID === focusedStopUid;
      L.circleMarker([s.StopPosition.PositionLat, s.StopPosition.PositionLon], {
        radius: isFocused ? 7 : 4,
        color: '#ffffff',
        weight: isFocused ? 2 : 1.5,
        fillColor: isFocused ? '#c94156' : '#17161a',
        fillOpacity: isFocused ? 1 : 0.85,
      })
        .bindPopup(`${String(s.StopSequence).padStart(2, '0')} · ${s.StopName.Zh_tw}`)
        .addTo(layer);
    }

    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 16,
        color: '#3b82f6',
        weight: 1,
        opacity: 0.4,
        fillColor: '#3b82f6',
        fillOpacity: 0.16,
      }).addTo(layer);

      L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: '#3b82f6',
        fillOpacity: 1,
      })
        .bindPopup('你的位置')
        .addTo(layer);
    }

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
    <div className="relative border-b border-hairline bg-surface shrink-0">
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

      {/* 可往上拖曳或點擊收合地圖的手把 */}
      <div
        onTouchStart={(e) => {
          dragStartYRef.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (dragStartYRef.current === null) return;
          const deltaY = e.changedTouches[0].clientY - dragStartYRef.current;
          dragStartYRef.current = null;
          if (deltaY < -35) {
            if (expanded) {
              setExpanded(false);
              setTimeout(() => mapRef.current?.invalidateSize(), 220);
            } else {
              onCollapseMap();
            }
          } else if (deltaY > 35 && !expanded) {
            setExpanded(true);
            setTimeout(() => mapRef.current?.invalidateSize(), 220);
          }
        }}
        onClick={onCollapseMap}
        className="w-full py-2 bg-surface flex items-center justify-center cursor-pointer active:bg-ground border-t border-hairline/60"
        title="往上拖曳或點擊收合地圖"
      >
        <span className="w-10 h-1 rounded-full bg-muted/40" />
      </div>
    </div>
  );
}
