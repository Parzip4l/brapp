import maplibregl from 'maplibre-gl';
import { kindLabel } from './routing';
import type { Stop } from './types';

export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';

/** Garis rute digambar seperti jalan: aspal dengan marka kuning putus-putus di tengah. */
export function setRouteLine(map: maplibregl.Map, coords: [number, number][] | null) {
  const data: GeoJSON.Feature = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: coords ?? [] },
  };
  const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
  if (src) {
    src.setData(data);
    return;
  }
  map.addSource('route', { type: 'geojson', data });
  const layout = { 'line-join': 'round', 'line-cap': 'round' } as const;
  map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout, paint: { 'line-color': '#ffffff', 'line-width': 10 } });
  map.addLayer({ id: 'route-road', type: 'line', source: 'route', layout, paint: { 'line-color': '#23272c', 'line-width': 6 } });
  map.addLayer({
    id: 'route-marking',
    type: 'line',
    source: 'route',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#f5c400', 'line-width': 1.6, 'line-dasharray': [3, 3] },
  });
}

/** Jalankan fungsi setelah style peta siap. */
export function whenReady(map: maplibregl.Map, fn: () => void) {
  if (map.isStyleLoaded()) fn();
  else map.once('load', fn);
}

export function stopMarkerEl(stop: Stop, index: number): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `stop-pin stop-${stop.kind}`;
  el.dataset.label = `${index + 1}. ${stop.name} (${kindLabel(stop.kind)})`;
  el.textContent = String(index + 1);
  el.title = `${stop.name}, ${kindLabel(stop.kind)}`;
  return el;
}
