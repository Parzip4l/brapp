import maplibregl from 'maplibre-gl';
import { kindLabel } from './routing';
import type { Theme } from './theme';
import type { Stop } from './types';

/** Siang: "positron" pucat supaya marker menonjol. Malam: gaya gelap supaya tidak menyilaukan. */
export function mapStyle(theme: Theme): string {
  return `https://tiles.openfreemap.org/styles/${theme === 'dark' ? 'dark' : 'positron'}`;
}

const ROUTE_COLORS = {
  light: { casing: '#ffffff', road: '#23272c', marking: '#f5c400' },
  dark: { casing: '#0c0e10', road: '#59626c', marking: '#d4a800' },
};

/** Garis rute digambar seperti jalan: aspal dengan marka kuning putus-putus di tengah. */
export function setRouteLine(map: maplibregl.Map, coords: [number, number][] | null, theme: Theme = 'light') {
  const c = ROUTE_COLORS[theme];
  const data: GeoJSON.Feature = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: coords ?? [] },
  };
  const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
  if (src) {
    src.setData(data);
    map.setPaintProperty('route-casing', 'line-color', c.casing);
    map.setPaintProperty('route-road', 'line-color', c.road);
    map.setPaintProperty('route-marking', 'line-color', c.marking);
    return;
  }
  map.addSource('route', { type: 'geojson', data });
  const layout = { 'line-join': 'round', 'line-cap': 'round' } as const;
  map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout, paint: { 'line-color': c.casing, 'line-width': 10 } });
  map.addLayer({ id: 'route-road', type: 'line', source: 'route', layout, paint: { 'line-color': c.road, 'line-width': 6 } });
  map.addLayer({
    id: 'route-marking',
    type: 'line',
    source: 'route',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': c.marking, 'line-width': 1.6, 'line-dasharray': [3, 3] },
  });
}

/** Jalankan fungsi setelah style peta siap. */
export function whenReady(map: maplibregl.Map, fn: () => void) {
  if (map.isStyleLoaded()) fn();
  else map.once('style.load', fn);
}

/** Ganti gaya peta saat tema berubah, lalu gambar ulang garis rute (setStyle menghapus layer tambahan). */
export function switchMapTheme(map: maplibregl.Map, theme: Theme, coords: () => [number, number][] | null) {
  map.setStyle(mapStyle(theme), { diff: false });
  map.once('style.load', () => setRouteLine(map, coords(), theme));
}

export function stopMarkerEl(stop: Stop, index: number): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `stop-pin stop-${stop.kind}`;
  el.dataset.label = `${index + 1}. ${stop.name} (${kindLabel(stop.kind)})`;
  el.textContent = String(index + 1);
  el.title = `${stop.name}, ${kindLabel(stop.kind)}`;
  return el;
}
