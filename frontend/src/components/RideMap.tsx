import maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { bikeSvg } from '../lib/bikes';
import { formatSpeed, lerpAngle } from '../lib/geo';
import { mapStyle, setRouteLine, stopMarkerEl, switchMapTheme, whenReady } from '../lib/mapRoute';
import { useTheme } from '../lib/theme';
import type { Member, Position, TourRoute } from '../lib/types';

export interface RiderPin {
  member: Member;
  pos: Position;
  isMe: boolean;
  stale: boolean;
  speaking: boolean;
  sos?: boolean;
}

interface Anim {
  marker: maplibregl.Marker;
  el: HTMLDivElement;
  rotor: HTMLDivElement;
  speed: HTMLSpanElement;
  cur: { lat: number; lng: number; heading: number };
  target: { lat: number; lng: number; heading: number };
  key: string;
}

export type CameraMode = 'follow' | 'fit' | 'free' | 'rider' | 'nav';

interface Props {
  pins: RiderPin[];
  camera: CameraMode;
  focusId: number | null;
  route: TourRoute | null;
  nextStopIndex: number;
  onUserPan(): void;
  onSelect(id: number): void;
}

export function RideMap({ pins, camera, focusId, route, nextStopIndex, onUserPan, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>();
  const anims = useRef(new Map<number, Anim>());
  const stopMarkers = useRef<maplibregl.Marker[]>([]);
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  const routeRef = useRef(route);
  routeRef.current = route;
  const cb = useRef({ onUserPan, onSelect });
  cb.current = { onUserPan, onSelect };

  // Inisialisasi peta + animasi marker (interpolasi halus antar update GPS).
  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current!,
      style: mapStyle(themeRef.current),
      center: [106.8272, -6.1754],
      zoom: 13,
      attributionControl: false,
      pitchWithRotate: false,
    });
    map.current = m;
    // Atribusi di kanan atas supaya tidak tertutup panel bawah.
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    // Atribusi tetap ada (wajib lisensi OSM), tapi dilipat supaya tidak menutupi peta di HP.
    m.on('load', () => box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    m.on('dragstart', (e) => {
      if ((e as { originalEvent?: Event }).originalEvent) cb.current.onUserPan();
    });

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = 1 - Math.exp(-dt * 5); // kejar target dalam ±0,6 detik
      for (const a of anims.current.values()) {
        a.cur.lat += (a.target.lat - a.cur.lat) * t;
        a.cur.lng += (a.target.lng - a.cur.lng) * t;
        a.cur.heading = lerpAngle(a.cur.heading, a.target.heading, t);
        a.marker.setLngLat([a.cur.lng, a.cur.lat]);
        a.rotor.style.transform = `rotate(${a.cur.heading - m.getBearing()}deg)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      anims.current.clear();
      m.remove();
    };
  }, []);

  // Garis rute + penanda titik singgah.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    whenReady(m, () => setRouteLine(m, route?.route?.coords ?? null, themeRef.current));
    stopMarkers.current.forEach((mk) => mk.remove());
    stopMarkers.current = (route?.stops ?? []).map((s, i) => {
      const el = stopMarkerEl(s, i);
      el.classList.add('is-small');
      el.classList.toggle('is-next', i === nextStopIndex);
      el.classList.toggle('is-done', nextStopIndex > -1 && i < nextStopIndex);
      return new maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(m);
    });
    stopMarkers.current.forEach((mk) => mk.getElement().setAttribute('aria-label', mk.getElement().dataset.label ?? ''));
  }, [route, nextStopIndex]);

  // Siang ↔ malam: ganti gaya peta tanpa membuat ulang peta & marker.
  useEffect(() => {
    const m = map.current;
    if (!m || themeRef.current === theme) return;
    themeRef.current = theme;
    switchMapTheme(m, theme, () => routeRef.current?.route?.coords ?? null);
  }, [theme]);

  // Sinkronkan marker rider dengan data terbaru.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const alive = new Set<number>();

    for (const p of pins) {
      const id = p.member.id;
      alive.add(id);
      const key = `${p.member.bike_type}|${p.member.bike_color}|${p.member.icon_url}|${p.member.name}`;
      let a = anims.current.get(id);
      if (a && a.key !== key) {
        a.marker.remove();
        anims.current.delete(id);
        a = undefined;
      }
      const heading = p.pos.heading ?? a?.target.heading ?? 0;
      if (!a) {
        const el = document.createElement('div');
        el.className = 'pin';
        el.setAttribute('role', 'button');
        el.tabIndex = 0;
        el.setAttribute('aria-label', `Detail ${p.isMe ? 'kamu' : p.member.name}`);
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          cb.current.onSelect(id);
        });
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            cb.current.onSelect(id);
          }
        });

        const rotor = document.createElement('div');
        rotor.className = 'pin-rotor';
        if (p.member.icon_url) {
          // Ikon upload diperlakukan seperti ikon motor: tanpa bingkai, ikut berputar sesuai arah.
          const img = document.createElement('img');
          img.src = p.member.icon_url;
          img.alt = '';
          img.className = 'pin-icon';
          rotor.append(img);
        } else {
          rotor.innerHTML = bikeSvg(p.member.bike_type, p.member.bike_color, 36);
        }
        el.prepend(rotor);

        // Kecepatan di atas ikon, nama di bawah ikon.
        const speed = document.createElement('span');
        speed.className = 'pin-speed';
        el.append(speed);
        const label = document.createElement('span');
        label.className = 'pin-label';
        label.textContent = p.isMe ? 'Kamu' : p.member.name;
        el.append(label);

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([p.pos.lng, p.pos.lat]).addTo(m);
        el.setAttribute('aria-label', `Detail ${p.isMe ? 'kamu' : p.member.name}`); // MapLibre menimpa label bawaan
        a = {
          marker,
          el,
          rotor,
          speed,
          key,
          cur: { lat: p.pos.lat, lng: p.pos.lng, heading },
          target: { lat: p.pos.lat, lng: p.pos.lng, heading },
        };
        anims.current.set(id, a);
      }
      a.target = { lat: p.pos.lat, lng: p.pos.lng, heading };
      const kmh = p.stale || p.pos.speed == null ? null : formatSpeed(p.pos.speed);
      a.speed.innerHTML = kmh == null ? '' : `${kmh}<small>km/j</small>`;
      a.speed.hidden = kmh == null;
      a.el.classList.toggle('is-me', p.isMe);
      a.el.classList.toggle('is-stale', p.stale);
      a.el.classList.toggle('is-speaking', p.speaking);
      a.el.classList.toggle('is-sos', !!p.sos);
      a.el.classList.toggle('is-selected', id === focusId);
      // Rider yang dipilih selalu tampil di atas marker lain.
      a.el.style.zIndex = id === focusId ? '3' : p.isMe ? '2' : '1';
    }

    for (const [id, a] of anims.current) {
      if (!alive.has(id)) {
        a.marker.remove();
        anims.current.delete(id);
      }
    }
  }, [pins, focusId]);

  // Kamera: ikuti saya, ikuti rider terpilih, atau tampilkan seluruh rombongan.
  useEffect(() => {
    const m = map.current;
    if (!m || camera === 'free' || camera === 'nav') return;
    const apply = () => {
      const ps = pinsRef.current;
      if (!ps.length) return;
      // Sisakan ruang untuk panel rider: di bawah (HP) atau di kiri (layar lebar).
      const narrow = window.innerWidth < 900;
      const padding = narrow
        ? { top: 84, bottom: Math.round(window.innerHeight * 0.38), left: 40, right: 40 }
        : { top: 84, bottom: 60, left: 420, right: 60 };
      // Ukur panel bawah & kartu detail yang benar-benar tampil, supaya rider tetap di ruang kosong.
      const sheet = document.querySelector('.sheet')?.getBoundingClientRect();
      if (narrow && sheet) padding.bottom = Math.max(60, Math.round(window.innerHeight - sheet.top + 36));
      const card = document.querySelector('.rider-card')?.getBoundingClientRect();
      if (camera === 'rider' && card) padding.top = Math.round(card.bottom + 36);
      if (camera === 'follow' || camera === 'rider') {
        const target = camera === 'rider' ? ps.find((p) => p.member.id === focusId) : ps.find((p) => p.isMe) ?? ps[0];
        if (!target) return;
        m.easeTo({ center: [target.pos.lng, target.pos.lat], zoom: Math.max(m.getZoom(), 15), bearing: 0, pitch: 0, padding, duration: 800 });
      } else {
        const b = new maplibregl.LngLatBounds();
        ps.forEach((p) => b.extend([p.pos.lng, p.pos.lat]));
        // bearing & pitch 0: kembali ke utara-di-atas setelah keluar dari mode navigasi.
        m.fitBounds(b, { padding, maxZoom: 16, bearing: 0, pitch: 0, duration: 800 });
      }
    };
    apply();
    const timer = setInterval(apply, 2500);
    return () => clearInterval(timer);
  }, [camera, focusId, pins.length]);

  // Mode navigasi: peta berputar mengikuti arah motor (heading-up), sedikit miring,
  // posisi saya di bagian bawah layar supaya jalan di depan terlihat lebih jauh.
  const me = pins.find((p) => p.isMe);
  const navZoom = useRef(16.5);
  const applyNavRef = useRef<() => void>(() => {});
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const onZoom = (e: { originalEvent?: Event }) => {
      if (e.originalEvent) navZoom.current = m.getZoom();
    };
    m.on('zoomend', onZoom);
    return () => {
      m.off('zoomend', onZoom);
    };
  }, []);
  useEffect(() => {
    const apply = () => {
      const m = map.current;
      if (!m || camera !== 'nav' || !me) return;
      const side = document.querySelector('.nav-side')?.getBoundingClientRect();
      const bottom = document.querySelector('.nav-bottom')?.getBoundingClientRect();
      const h = window.innerHeight;
      const padding = {
        top: Math.round(h * 0.42),
        bottom: bottom ? Math.max(40, Math.round(h - bottom.top + 16)) : 40,
        left: 16,
        right: side ? Math.round(window.innerWidth - side.left + 8) : 16,
      };
      // Tinggi layar kecil (landscape): kurangi ruang atas supaya titik saya tidak terlalu ke bawah.
      if (padding.top + padding.bottom > h - 80) padding.top = Math.max(0, h - 80 - padding.bottom);
      m.easeTo({
        center: [me.pos.lng, me.pos.lat],
        bearing: me.pos.heading ?? m.getBearing(),
        pitch: 50,
        zoom: navZoom.current,
        padding,
        duration: 1000,
        easing: (t) => t,
      });
    };
    applyNavRef.current = apply;
    apply();
  }, [camera, me?.pos.lat, me?.pos.lng, me?.pos.heading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rotasi layar (portrait ↔ landscape): ukur ulang peta & posisikan ulang kamera.
  useEffect(() => {
    const onResize = () => {
      map.current?.resize();
      requestAnimationFrame(() => applyNavRef.current());
    };
    addEventListener('resize', onResize);
    addEventListener('orientationchange', onResize);
    return () => {
      removeEventListener('resize', onResize);
      removeEventListener('orientationchange', onResize);
    };
  }, []);

  return <div ref={box} className="map" />;
}
