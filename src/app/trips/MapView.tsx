import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

export interface Pin { lat: number; lon: number; label: string }

const TUNIS: [number, number] = [36.82, 10.17];

const icon = (label: string) => L.divIcon({ className: "map-pin", html: label, iconSize: [24, 24] });

/** Map with numbered pins and lines. With `onPick`, a tap returns the position. */
export function MapView({ pins, lines = [], onPick, center, label }: {
  pins: Pin[]; lines?: [number, number][][]; onPick?: (lat: number, lon: number) => void; center?: { lat: number; lon: number } | null; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    const m = L.map(box.current!).setView(center ? [center.lat, center.lon] : TUNIS, 12);
    // Tiles go through our server, which holds the maps key.
    L.tileLayer("/api/trips/tiles/{z}/{x}/{y}", { maxZoom: 19, attribution: "© TomTom" }).addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => pick.current?.(e.latlng.lat, e.latlng.wrap().lng));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    // Inside a sheet the box gets its size after opening.
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => { resize.disconnect(); m.remove(); };
  }, []);

  const shape = JSON.stringify([pins, lines]);
  useEffect(() => {
    const m = map.current!, group = layer.current!;
    group.clearLayers();
    for (const line of lines) L.polyline(line, { color: "#0e6b62", weight: 4 }).addTo(group);
    // Pin labels are numbers or letters chosen by the app, never user text.
    for (const p of pins) L.marker([p.lat, p.lon], { icon: icon(p.label), keyboard: false }).addTo(group);
    const points: [number, number][] = [...pins.map((p): [number, number] => [p.lat, p.lon]), ...lines.flat()];
    if (!pick.current && points.length) m.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 14 });
  }, [shape]);

  return <div ref={box} className="map" role="application" aria-label={label} />;
}
