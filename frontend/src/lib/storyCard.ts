import { formatClock, formatDay, formatDuration, formatKm } from './routing';
import type { AchievementItem, AchievementTier, HistoryDetail, Tour, TourRoute, User } from './types';

export type ShareAspect = '9:16' | '1:1';
export type ShareStyle = 'dark' | 'light' | 'sticker';

export interface StoryStopPoint {
  name: string;
  lat?: number;
  lng?: number;
}

export interface TourSharePayload {
  kind: 'tour';
  title: string;
  kicker: string;
  dateLabel: string;
  timeRange?: string;
  chipText: string;
  verified?: boolean;
  distanceM: number;
  durationS: number;
  avgKmh?: number | null;
  maxKmh?: number | null;
  ridersCount: number;
  stops?: StoryStopPoint[];
  trackCoords?: [number, number][]; // [lng, lat]
  placesLine?: string;
  highlightBadge?: string;
  highlightSub?: string;
  riderName: string;
  bikeName?: string;
  plate?: string;
  riderSub?: string;
  shareText: string;
  filename: string;
}

export interface AchievementSharePayload {
  kind: 'achievement';
  achievement: AchievementItem;
  riderName: string;
  bikeName?: string;
  plate?: string;
  riderSub?: string;
  dateLabel: string;
  stats?: { label: string; value: string; gold?: boolean }[];
  shareText: string;
  filename: string;
}

export type SharePayload = TourSharePayload | AchievementSharePayload;

const numFmt = new Intl.NumberFormat('id-ID');

// Cache logo agar hanya diunduh sekali per sesi
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  const cached = imgCache.get(src);
  if (cached) return cached;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imgCache.set(src, p);
  return p;
}

/** Bangun payload Story dari detail riwayat touring. */
export function buildTourShareFromHistory(detail: HistoryDetail, me: User): TourSharePayload {
  const { tour, route, riders } = detail;
  const myRider = riders.find((r) => r.id === me.id) ?? null;
  const leadRider = myRider ?? riders.reduce((best, r) => (!best || r.distance > best.distance ? r : best), riders[0] ?? null);

  const starts = riders.map((r) => r.first_at).filter((v): v is number => v != null);
  const ends = riders.map((r) => r.last_at).filter((v): v is number => v != null);
  const start = starts.length ? Math.min(...starts) : route.depart_at ?? tour.created_at;
  const end = ends.length ? Math.max(...ends) : tour.ended_at ?? start;

  const distM = myRider?.distance || riders.reduce((m, r) => Math.max(m, r.distance), 0) || route.route?.distance || 0;
  const durS = myRider?.moving || Math.max(0, end - start) || route.route?.duration || 0;
  const avgKmh = leadRider?.avg_kmh ?? (durS > 0 && distM > 0 ? Math.round((distM / durS) * 3.6) : null);
  const maxKmh = leadRider?.max_kmh ?? null;

  // Prioritaskan jejak GPS asli milik rider, fallback ke rider terpanjang, lalu garis rencana rute.
  let trackCoords: [number, number][] | undefined;
  if (leadRider && leadRider.track.length >= 2) {
    trackCoords = leadRider.track;
  } else if (route.route?.coords && route.route.coords.length >= 2) {
    trackCoords = route.route.coords;
  }

  const stops: StoryStopPoint[] = route.stops.map((s) => ({ name: s.name, lat: s.lat, lng: s.lng }));
  const middleStops = stops.length > 2 ? stops.slice(1, -1).map((s) => s.name) : [];
  const placesLine = middleStops.length > 0 ? middleStops.join(' · ') : undefined;

  const dateLabel = formatDay(start);
  const timeRange = end > start ? `${formatClock(start)} – ${formatClock(end)}` : formatClock(start);
  const isGroup = riders.length > 1;
  const verified = myRider ? myRider.verification_status === 'verified' : riders.some((r) => r.verification_status === 'verified');
  const distText = distM > 0 ? formatKm(distM) : 'Touring selesai';

  const shareText = `Baru selesai touring "${tour.name}" (${distText}, ${riders.length} rider) di Brendy App! 🏍️💨\nhttps://brapp.gm-tekno.com`;

  return {
    kind: 'tour',
    title: tour.name,
    kicker: 'TOURING LOG · STORY',
    dateLabel,
    timeRange,
    chipText: isGroup ? `★ GROUP RIDE · ${riders.length} RIDER` : '★ SOLO RIDE',
    verified,
    distanceM: distM,
    durationS: durS,
    avgKmh,
    maxKmh,
    ridersCount: Math.max(1, riders.length),
    stops,
    trackCoords,
    placesLine,
    highlightBadge: verified ? 'GPS TERVERIFIKASI' : 'JEJAK TERSIMPAN',
    highlightSub: stops.length >= 2 ? `${stops.length} Titik Rute` : `${Math.max(1, riders.length)} Rider`,
    riderName: me.name,
    bikeName: me.bike_name || undefined,
    plate: me.plate || undefined,
    shareText,
    filename: `brendy-tour-${slugify(tour.name)}`,
  };
}

/** Bangun payload Story dari tour aktif di Lobi. */
export function buildTourShareFromLobby(
  tour: Tour,
  route: TourRoute | null,
  membersCount: number,
  me: User,
): TourSharePayload {
  const stops: StoryStopPoint[] = (route?.stops ?? []).map((s) => ({ name: s.name, lat: s.lat, lng: s.lng }));
  const middleStops = stops.length > 2 ? stops.slice(1, -1).map((s) => s.name) : [];
  const distM = route?.route?.distance ?? 0;
  const durS = route?.route?.duration ?? 0;
  const depart = route?.depart_at ?? tour.created_at;
  const dateLabel = formatDay(depart);
  const timeRange = route?.depart_at ? `Berangkat ${formatClock(route.depart_at)}` : `Kode ${tour.invite_code}`;

  const shareUrl = `${location.origin}${location.pathname}#/gabung/${tour.invite_code}`;
  const shareText = `Yuk gas touring "${tour.name}" bareng di Brendy App! 🏍️\nKode undangan: ${tour.invite_code}\n${shareUrl}`;

  return {
    kind: 'tour',
    title: tour.name,
    kicker: 'AJAKAN TOURING · STORY',
    dateLabel,
    timeRange,
    chipText: `★ KODE ${tour.invite_code} · ${membersCount} RIDER`,
    verified: false,
    distanceM: distM,
    durationS: durS,
    avgKmh: null,
    maxKmh: null,
    ridersCount: Math.max(1, membersCount),
    stops,
    trackCoords: route?.route?.coords,
    placesLine: middleStops.length > 0 ? middleStops.join(' · ') : `Gabung pakai kode ${tour.invite_code} di Brendy App`,
    highlightBadge: `KODE ${tour.invite_code}`,
    highlightSub: route?.route ? 'Estimasi rute motor' : 'Siap berangkat',
    riderName: me.name,
    bikeName: me.bike_name || undefined,
    plate: me.plate || undefined,
    shareText,
    filename: `brendy-invite-${tour.invite_code.toLowerCase()}`,
  };
}

/** Bangun payload Story dari AchievementItem. */
export function buildAchievementShare(
  achievement: AchievementItem,
  me: User,
  extra?: { rankLabel?: string; unlockedRatio?: string },
): AchievementSharePayload {
  const dateLabel = achievement.unlocked_at ? formatDay(achievement.unlocked_at) : 'Brendy Achievement';
  const rawProgress =
    achievement.unit_divisor > 1
      ? `${(achievement.current_value / achievement.unit_divisor).toFixed(1).replace('.', ',')} ${achievement.unit}`.trim()
      : `${numFmt.format(Math.round(achievement.current_value))} ${achievement.unit}`.trim();
  const progressStr =
    achievement.unit === '' && achievement.target <= 1
      ? 'TERCAPAI ✓'
      : rawProgress || 'TERCAPAI ✓';

  const stats: { label: string; value: string; gold?: boolean }[] = [
    { label: 'CAPAIAN', value: progressStr, gold: true },
    { label: 'KELANGKAAN', value: achievement.rarity.toUpperCase() },
    { label: 'DIBUKA', value: achievement.unlocked_at ? formatShortDate(achievement.unlocked_at) : 'Aktif' },
  ];

  const shareText = `Badge baru terbuka di Brendy App: "${achievement.name}" (${achievement.rarity}, +${numFmt.format(achievement.xp)} XP)! 🏆🏍️\nhttps://brapp.gm-tekno.com`;

  return {
    kind: 'achievement',
    achievement,
    riderName: me.name,
    bikeName: me.bike_name || undefined,
    plate: me.plate || undefined,
    riderSub: extra?.unlockedRatio || extra?.rankLabel,
    dateLabel,
    stats,
    shareText,
    filename: `brendy-badge-${achievement.code.replace(/\./g, '-')}`,
  };
}

/** Render kartu Share (Story 9:16 atau Post 1:1) ke elemen canvas dengan kualitas cetak tinggi. */
export async function renderShareCard(
  canvas: HTMLCanvasElement,
  payload: SharePayload,
  aspect: ShareAspect,
  style: ShareStyle,
): Promise<void> {
  // Tunggu font web siap jika tersedia
  try {
    await document.fonts?.ready;
  } catch {
    /* abaikan */
  }

  const [iconImg, badgeImg] = await Promise.all([
    loadImage('/icon-512.png'),
    loadImage('/logo-badge.png'),
  ]);

  const W = 1080;
  const H = aspect === '9:16' ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, W, H);

  const isDark = style !== 'light';
  const isSticker = style === 'sticker';
  const isTall = aspect === '9:16';

  // 1. Background (kotak-kotak agak transparan) — kecuali mode Stiker yang background luarnya bening
  if (!isSticker) {
    drawStoryBackground(ctx, W, H, isDark, payload.kind === 'achievement' ? payload.achievement.color : '#F5C400');
  }

  // Padding safe-area: Story 9:16 memberi ruang ekstra atas & bawah agar aman dari UI WA/IG
  const padX = isTall ? 64 : 52;
  const padTop = isTall ? (isSticker ? 160 : 108) : 48;
  const padBot = isTall ? (isSticker ? 160 : 112) : 48;

  // Bingkai & marka kuning atas (bukan di mode sticker)
  if (!isSticker) {
    drawOuterFrame(ctx, W, H, isDark);
  }

  // 2. Header: Logo Brendy App + Judul + Pill kanan
  const headerH = isTall ? 98 : 74;
  drawHeader(ctx, {
    x: padX,
    y: padTop,
    w: W - padX * 2,
    h: headerH,
    isDark,
    isSticker,
    isTall,
    iconImg,
    kicker: payload.kind === 'tour' ? payload.kicker : 'RIDER ACHIEVEMENT',
    rightTop: payload.kind === 'tour' ? payload.dateLabel.toUpperCase() : '★ BADGE TERBUKA',
    rightBottom: payload.kind === 'tour' && payload.verified ? 'GPS VERIFIED' : null,
    isAchPill: payload.kind === 'achievement',
  });

  // 3. Footer: Identitas Rider + Emblem Logo Brendy + URL
  const footerH = isTall ? 156 : 114;
  const footerY = H - padBot - footerH;
  drawFooter(ctx, {
    x: padX,
    y: footerY,
    w: W - padX * 2,
    h: footerH,
    isDark,
    isSticker,
    isTall,
    badgeImg,
    riderName: payload.riderName,
    bikeName: payload.bikeName,
    plate: payload.plate,
    riderSub: payload.riderSub,
  });

  // 4. Area Main Card di tengah
  const gap = isTall ? 34 : 24;
  const cardX = padX;
  const cardY = padTop + headerH + gap;
  const cardW = W - padX * 2;
  const cardH = footerY - gap - cardY;

  if (payload.kind === 'tour') {
    drawTourMainCard(ctx, payload, { x: cardX, y: cardY, w: cardW, h: cardH, isDark, isSticker, isTall });
  } else {
    drawAchievementMainCard(ctx, payload, { x: cardX, y: cardY, w: cardW, h: cardH, isDark, isSticker, isTall });
  }
}

/* ==================== BACKGROUND & FRAME ==================== */

function drawStoryBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  isDark: boolean,
  accentHex: string,
) {
  // Base gradient aspal / beton
  const bgGrad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  if (isDark) {
    bgGrad.addColorStop(0, '#101317');
    bgGrad.addColorStop(0.5, '#171B20');
    bgGrad.addColorStop(1, '#0D1013');
  } else {
    bgGrad.addColorStop(0, '#F3F5F7');
    bgGrad.addColorStop(0.52, '#E7EAEE');
    bgGrad.addColorStop(1, '#EEF0F3');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Radial glow halus (kuning marka di kiri atas + aksen di tengah/bawah)
  const g1 = ctx.createRadialGradient(W * 0.18, H * 0.08, 20, W * 0.18, H * 0.08, W * 0.78);
  g1.addColorStop(0, isDark ? 'rgba(245, 196, 0, 0.17)' : 'rgba(245, 196, 0, 0.25)');
  g1.addColorStop(1, 'rgba(245, 196, 0, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.55, H * 0.48, 40, W * 0.55, H * 0.48, W * 0.72);
  g2.addColorStop(0, hexAlpha(accentHex, isDark ? 0.16 : 0.12));
  g2.addColorStop(1, hexAlpha(accentHex, 0));
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Pola KOTAK-KOTAK agak transparan (checkerboard + grid tipis)
  const cell = 48;
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.036)' : 'rgba(21, 24, 27, 0.048)';
  for (let y = 0; y < H; y += cell) {
    const row = Math.floor(y / cell);
    for (let x = (row % 2) * cell; x < W; x += cell * 2) {
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // Garis grid tipis
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.048)' : 'rgba(21, 24, 27, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = cell; x < W; x += cell) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
  }
  for (let y = cell; y < H; y += cell) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
  }
  ctx.stroke();

  // Vignette lembut di tepi agar kotak-kotak terasa tembus & berdimensi
  const vig = ctx.createRadialGradient(W / 2, H * 0.48, W * 0.25, W / 2, H * 0.48, Math.max(W, H) * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, isDark ? 'rgba(8, 10, 13, 0.52)' : 'rgba(20, 24, 28, 0.09)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

function drawOuterFrame(ctx: CanvasRenderingContext2D, W: number, H: number, isDark: boolean) {
  const m = 40;
  roundRect(ctx, m, m, W - m * 2, H - m * 2, 34);
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(21, 24, 27, 0.13)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Garis marka jalan putus-putus di tepi atas
  const startX = m + 64;
  const endX = W - m - 64;
  let cx = startX;
  let idx = 0;
  while (cx + 42 <= endX) {
    ctx.fillStyle = isDark ? '#F5C400' : idx % 2 === 0 ? '#23272C' : '#F5C400';
    roundRect(ctx, cx, m - 3, 44, 6, 3);
    ctx.fill();
    cx += 66;
    idx++;
  }
}

/* ==================== HEADER & FOOTER ==================== */

function drawHeader(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    w: number;
    h: number;
    isDark: boolean;
    isSticker: boolean;
    isTall: boolean;
    iconImg: HTMLImageElement | null;
    kicker: string;
    rightTop: string;
    rightBottom: string | null;
    isAchPill: boolean;
  },
) {
  const { x, y, w, h, isDark, isSticker, isTall, iconImg, kicker, rightTop, rightBottom, isAchPill } = o;

  if (isSticker) {
    // Di mode stiker, beri kapsul latar kaca gelap di belakang header agar terbaca di atas foto apapun
    ctx.save();
    roundRect(ctx, x, y - 10, w, h + 20, 24);
    ctx.fillStyle = 'rgba(18, 22, 26, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  const inset = isSticker ? 18 : 0;
  const iconSize = isTall ? 88 : 68;
  const iconX = x + inset;
  const iconY = y + (h - iconSize) / 2;

  // Ikon Brendy App
  ctx.save();
  roundRect(ctx, iconX, iconY, iconSize, iconSize, 20);
  ctx.clip();
  if (iconImg) {
    ctx.drawImage(iconImg, iconX, iconY, iconSize, iconSize);
  } else {
    ctx.fillStyle = '#23272C';
    ctx.fillRect(iconX, iconY, iconSize, iconSize);
  }
  ctx.restore();
  roundRect(ctx, iconX, iconY, iconSize, iconSize, 20);
  ctx.strokeStyle = isDark || isSticker ? '#F5C400' : '#23272C';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Teks BRENDY APP + kicker
  const tx = iconX + iconSize + 20;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isDark || isSticker ? '#FFFFFF' : '#15181B';
  ctx.font = `800 ${isTall ? 42 : 34}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillText('BRENDY APP', tx, iconY + (isTall ? 44 : 35));

  ctx.fillStyle = isDark || isSticker ? '#F5C400' : '#4B535C';
  ctx.font = `700 ${isTall ? 21 : 17}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillText(kicker, tx, iconY + (isTall ? 75 : 59));

  // Pill kanan (tanggal + GPS Verified / Badge Terbuka)
  const rx = x + w - inset;
  const pillH = isTall ? 40 : 34;
  ctx.font = `700 ${isTall ? 20 : 17}px "Barlow Semi Condensed", system-ui, sans-serif`;

  const topW = Math.max(150, ctx.measureText(rightTop).width + 38);
  const topY = rightBottom ? iconY + 2 : iconY + (iconSize - pillH) / 2;
  roundRect(ctx, rx - topW, topY, topW, pillH, pillH / 2);
  if (isAchPill) {
    ctx.fillStyle = isDark || isSticker ? 'rgba(245, 196, 0, 0.16)' : '#FFF4C4';
    ctx.fill();
    ctx.strokeStyle = isDark || isSticker ? 'rgba(245, 196, 0, 0.5)' : '#E2B400';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = isDark || isSticker ? '#F5C400' : '#1C2024';
  } else {
    ctx.fillStyle = isDark || isSticker ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
    ctx.strokeStyle = isDark || isSticker ? 'rgba(255, 255, 255, 0.16)' : '#C9CED4';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = isDark || isSticker ? '#D7DCE2' : '#23272C';
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rightTop, rx - topW / 2, topY + pillH / 2 + 1);

  if (rightBottom) {
    const botW = Math.max(150, ctx.measureText(rightBottom).width + 52);
    const botY = topY + pillH + 10;
    roundRect(ctx, rx - botW, botY, botW, pillH, pillH / 2);
    ctx.fillStyle = isDark || isSticker ? 'rgba(70, 180, 122, 0.16)' : 'rgba(21, 131, 74, 0.12)';
    ctx.fill();
    ctx.strokeStyle = isDark || isSticker ? 'rgba(70, 180, 122, 0.48)' : 'rgba(21, 131, 74, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Titik hijau
    ctx.beginPath();
    ctx.arc(rx - botW + 22, botY + pillH / 2, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark || isSticker ? '#46B47A' : '#15834A';
    ctx.fill();

    ctx.fillStyle = isDark || isSticker ? '#6CE0A2' : '#15834A';
    ctx.textAlign = 'left';
    ctx.fillText(rightBottom, rx - botW + 35, botY + pillH / 2 + 1);
  }
  ctx.textBaseline = 'alphabetic';
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    w: number;
    h: number;
    isDark: boolean;
    isSticker: boolean;
    isTall: boolean;
    badgeImg: HTMLImageElement | null;
    riderName: string;
    bikeName?: string;
    plate?: string;
    riderSub?: string;
  },
) {
  const { x, y, w, h, isDark, isSticker, isTall, badgeImg, riderName, bikeName, plate, riderSub } = o;

  roundRect(ctx, x, y, w, h, 26);
  ctx.fillStyle = isSticker
    ? 'rgba(18, 22, 26, 0.84)'
    : isDark
      ? 'rgba(24, 28, 33, 0.74)'
      : 'rgba(255, 255, 255, 0.8)';
  ctx.fill();
  ctx.strokeStyle = isDark || isSticker ? 'rgba(255, 255, 255, 0.12)' : 'rgba(21, 24, 27, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const padX = isTall ? 32 : 26;
  const textX = x + padX;

  // Nama Rider + Plat Nomor
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const nameSize = isTall ? 38 : 30;
  ctx.font = `800 ${nameSize}px "Barlow Semi Condensed", system-ui, sans-serif`;
  const displayName = truncateText(ctx, riderName, plate ? w * 0.34 : w * 0.5);
  const nameY = y + h * 0.45;
  ctx.fillStyle = isDark || isSticker ? '#FFFFFF' : '#15181B';
  ctx.fillText(displayName, textX, nameY);

  if (plate) {
    const nw = ctx.measureText(displayName).width;
    const pFont = isTall ? 21 : 17;
    ctx.font = `800 ${pFont}px "Barlow Semi Condensed", system-ui, sans-serif`;
    const pw = ctx.measureText(plate).width + 24;
    const ph = isTall ? 34 : 28;
    const px = textX + nw + 14;
    const py = nameY - ph + 6;
    roundRect(ctx, px, py, pw, ph, 7);
    ctx.fillStyle = isDark || isSticker ? '#FFFFFF' : '#23272C';
    ctx.fill();
    ctx.strokeStyle = isDark || isSticker ? '#15181B' : '#23272C';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = isDark || isSticker ? '#15181B' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plate, px + pw / 2, py + ph / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  // Baris motor & sub
  const subParts = [bikeName || 'Rider Brendy App', riderSub].filter(Boolean).join(' · ');
  ctx.textAlign = 'left';
  ctx.font = `600 ${isTall ? 23 : 19}px "Barlow", system-ui, sans-serif`;
  ctx.fillStyle = isDark || isSticker ? '#9BA5B0' : '#4B535C';
  ctx.fillText(truncateText(ctx, subParts, w * 0.54), textX, y + h * 0.76);

  // Kanan: Emblem logo-badge.png + NGENG! NGENG! + domain
  let badgeW = 0;
  if (badgeImg) {
    const bh = isTall ? h - 38 : h - 26;
    const bw = (badgeImg.naturalWidth / Math.max(1, badgeImg.naturalHeight)) * bh;
    badgeW = bw;
    ctx.drawImage(badgeImg, x + w - padX - bw, y + (h - bh) / 2, bw, bh);
  }

  const rx = x + w - padX - badgeW - (badgeW > 0 ? 16 : 0);
  ctx.textAlign = 'right';
  ctx.font = `800 ${isTall ? 23 : 19}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillStyle = isDark || isSticker ? '#F5C400' : '#15181B';
  ctx.fillText('NGENG! NGENG!', rx, y + h * 0.48);

  ctx.font = `600 ${isTall ? 19 : 16}px "Barlow", system-ui, sans-serif`;
  ctx.fillStyle = isDark || isSticker ? '#8F99A3' : '#4B535C';
  ctx.fillText('brapp.gm-tekno.com', rx, y + h * 0.72);
}

/* ==================== MAIN CARD: TOURING ==================== */

function drawTourMainCard(
  ctx: CanvasRenderingContext2D,
  p: TourSharePayload,
  box: { x: number; y: number; w: number; h: number; isDark: boolean; isSticker: boolean; isTall: boolean },
) {
  const { x, y, w, h, isDark, isSticker, isTall } = box;
  const darkSurface = isDark || isSticker;

  // Kartu utama semi-transparan dengan tekstur kotak-kotak sangat halus
  drawGlassCard(ctx, x, y, w, h, darkSurface, isSticker ? 0.86 : 0.76, darkSurface ? 'rgba(255,255,255,0.13)' : 'rgba(21,24,27,0.14)');

  const pad = isTall ? 42 : 30;
  const ix = x + pad;
  const iw = w - pad * 2;
  let cy = y + pad;

  // Baris chip + jam
  const chipH = isTall ? 40 : 32;
  ctx.font = `800 ${isTall ? 21 : 17}px "Barlow Semi Condensed", system-ui, sans-serif`;
  const chipW = ctx.measureText(p.chipText).width + 32;
  roundRect(ctx, ix, cy, chipW, chipH, 10);
  ctx.fillStyle = darkSurface ? 'rgba(245, 196, 0, 0.16)' : '#FFF4C4';
  ctx.fill();
  ctx.strokeStyle = darkSurface ? 'rgba(245, 196, 0, 0.5)' : '#E2B400';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = darkSurface ? '#F5C400' : '#1C2024';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.chipText, ix + 16, cy + chipH / 2 + 1);

  if (p.timeRange) {
    ctx.textAlign = 'right';
    ctx.fillStyle = darkSurface ? '#9BA5B0' : '#4B535C';
    ctx.font = `600 ${isTall ? 23 : 18}px "Barlow", system-ui, sans-serif`;
    ctx.fillText(p.timeRange, ix + iw, cy + chipH / 2 + 1);
  }
  ctx.textBaseline = 'alphabetic';
  cy += chipH + (isTall ? 28 : 18);

  // Judul Tour
  const titleSize = isTall ? 62 : 46;
  ctx.textAlign = 'left';
  ctx.fillStyle = darkSurface ? '#FFFFFF' : '#15181B';
  ctx.font = `800 ${titleSize}px "Barlow Semi Condensed", system-ui, sans-serif`;
  const titleLines = wrapLines(ctx, p.title, iw, isTall ? 2 : 1);
  for (const line of titleLines) {
    cy += titleSize * 1.02;
    ctx.fillText(line, ix, cy);
  }
  cy += isTall ? 22 : 14;

  // Rute Start → Tujuan jika ada stops
  if (p.stops && p.stops.length >= 2) {
    const first = p.stops[0].name;
    const last = p.stops[p.stops.length - 1].name;
    const mid = p.stops.length > 2 ? p.stops[Math.floor(p.stops.length / 2)].name : null;
    const parts = mid ? [first, mid, last] : [first, last];
    ctx.font = `700 ${isTall ? 27 : 21}px "Barlow Semi Condensed", system-ui, sans-serif`;
    ctx.fillStyle = darkSurface ? '#D7DCE2' : '#23272C';
    const routeLine = truncateText(ctx, parts.join('  ⇢  '), iw);
    cy += isTall ? 24 : 18;
    ctx.fillText(routeLine, ix, cy);
    cy += isTall ? 26 : 16;
  } else {
    cy += isTall ? 12 : 8;
  }

  // Hitung tinggi sisa agar peta mini + hero stat + grid 4 stat + places pas sempurna
  const placesH = p.placesLine && isTall ? 64 : 0;
  const gridH = isTall ? 132 : 98;
  const heroH = isTall ? 174 : 122;
  const vGap = isTall ? 22 : 14;
  const bottomReserved = heroH + vGap + gridH + (placesH ? vGap + placesH : 0) + pad;
  const mapH = Math.max(isTall ? 260 : 175, y + h - bottomReserved - cy - vGap);

  // Mini Map Track Box
  drawMiniTrackMap(ctx, {
    x: ix,
    y: cy,
    w: iw,
    h: mapH,
    coords: p.trackCoords,
    stops: p.stops,
  });
  cy += mapH + vGap;

  // Hero Stat: Total Jarak Tempuh
  roundRect(ctx, ix, cy, iw, heroH, 24);
  if (darkSurface) {
    const hg = ctx.createLinearGradient(ix, cy, ix + iw, cy + heroH);
    hg.addColorStop(0, 'rgba(245, 196, 0, 0.17)');
    hg.addColorStop(1, 'rgba(245, 196, 0, 0.04)');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 196, 0, 0.48)';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    ctx.fillStyle = '#23272C';
    ctx.fill();
  }

  const distKm = p.distanceM > 0 ? (p.distanceM / 1000).toFixed(1).replace('.', ',') : '—';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F5C400';
  ctx.font = `700 ${isTall ? 21 : 17}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillText('TOTAL JARAK TEMPUH', ix + 28, cy + (isTall ? 46 : 34));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isTall ? 88 : 62}px "Barlow Semi Condensed", system-ui, sans-serif`;
  const valY = cy + (isTall ? 136 : 96);
  ctx.fillText(distKm, ix + 28, valY);
  if (p.distanceM > 0) {
    const dw = ctx.measureText(distKm).width;
    ctx.fillStyle = '#F5C400';
    ctx.font = `800 ${isTall ? 40 : 28}px "Barlow Semi Condensed", system-ui, sans-serif`;
    ctx.fillText('km', ix + 28 + dw + 10, valY - 2);
  }

  if (p.highlightBadge) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6CE0A2';
    ctx.font = `800 ${isTall ? 30 : 24}px "Barlow Semi Condensed", system-ui, sans-serif`;
    ctx.fillText(p.highlightBadge, ix + iw - 28, cy + (isTall ? 104 : 74));
  }
  if (p.highlightSub) {
    ctx.textAlign = 'right';
    ctx.fillStyle = darkSurface ? '#9BA5B0' : '#C5CCD4';
    ctx.font = `600 ${isTall ? 20 : 16}px "Barlow", system-ui, sans-serif`;
    ctx.fillText(p.highlightSub, ix + iw - 28, cy + (isTall ? 136 : 98));
  }
  cy += heroH + vGap;

  // Grid 4 statistik
  const cells = [
    { label: 'DURASI', val: p.durationS > 0 ? formatDuration(p.durationS) : '—', unit: '' },
    { label: 'RATA-RATA', val: p.avgKmh ? String(Math.round(p.avgKmh)) : '—', unit: p.avgKmh ? 'km/j' : '' },
    { label: 'KEC. MAKS', val: p.maxKmh ? String(Math.round(p.maxKmh)) : '—', unit: p.maxKmh ? 'km/j' : '' },
    { label: 'ROMBONGAN', val: String(p.ridersCount), unit: 'Rider' },
  ];
  const cellGap = 14;
  const cellW = (iw - cellGap * 3) / 4;
  cells.forEach((c, i) => {
    const cx = ix + i * (cellW + cellGap);
    roundRect(ctx, cx, cy, cellW, gridH, 18);
    ctx.fillStyle = darkSurface ? 'rgba(255,255,255,0.05)' : 'rgba(241, 243, 245, 0.88)';
    ctx.fill();
    ctx.strokeStyle = darkSurface ? 'rgba(255,255,255,0.1)' : '#C9CED4';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = darkSurface ? '#8F99A3' : '#4B535C';
    ctx.font = `700 ${isTall ? 17 : 14}px "Barlow Semi Condensed", system-ui, sans-serif`;
    ctx.fillText(c.label, cx + 16, cy + (isTall ? 38 : 30));

    ctx.fillStyle = darkSurface ? '#FFFFFF' : '#15181B';
    ctx.font = `800 ${isTall ? 38 : 29}px "Barlow Semi Condensed", system-ui, sans-serif`;
    const vy = cy + (isTall ? 94 : 72);
    ctx.fillText(c.val, cx + 16, vy);
    if (c.unit) {
      const vw = ctx.measureText(c.val).width;
      ctx.fillStyle = darkSurface ? '#9BA5B0' : '#4B535C';
      ctx.font = `600 ${isTall ? 19 : 15}px "Barlow", system-ui, sans-serif`;
      ctx.fillText(c.unit, cx + 16 + vw + 6, vy - 2);
    }
  });
  cy += gridH + vGap;

  // Strip singgah / catatan
  if (placesH > 0 && p.placesLine) {
    roundRect(ctx, ix, cy, iw, placesH, 16);
    ctx.fillStyle = darkSurface ? 'rgba(255,255,255,0.04)' : 'rgba(255, 244, 196, 0.72)';
    ctx.fill();
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = darkSurface ? 'rgba(255,255,255,0.18)' : '#D4A800';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = darkSurface ? '#F5C400' : '#15181B';
    ctx.font = `800 20px "Barlow Semi Condensed", system-ui, sans-serif`;
    const tag = 'SINGGAH:';
    ctx.fillText(tag, ix + 20, cy + placesH / 2 + 1);
    const tw = ctx.measureText(tag).width;
    ctx.fillStyle = darkSurface ? '#C5CCD4' : '#23272C';
    ctx.font = `600 21px "Barlow", system-ui, sans-serif`;
    ctx.fillText(truncateText(ctx, p.placesLine, iw - tw - 52), ix + 30 + tw, cy + placesH / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

function drawMiniTrackMap(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    w: number;
    h: number;
    coords?: [number, number][];
    stops?: StoryStopPoint[];
  },
) {
  const { x, y, w, h, coords, stops } = o;

  ctx.save();
  roundRect(ctx, x, y, w, h, 24);
  ctx.clip();

  // Peta mini selalu aspal gelap agar garis kuning marka kontras menyala
  ctx.fillStyle = '#15191E';
  ctx.fillRect(x, y, w, h);

  // Glow halus tengah
  const mg = ctx.createRadialGradient(x + w * 0.55, y + h * 0.45, 20, x + w * 0.55, y + h * 0.45, w * 0.55);
  mg.addColorStop(0, 'rgba(245, 196, 0, 0.11)');
  mg.addColorStop(1, 'rgba(245, 196, 0, 0)');
  ctx.fillStyle = mg;
  ctx.fillRect(x, y, w, h);

  // Grid koordinat peta
  const step = 44;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = x + step; gx < x + w; gx += step) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let gy = y + step; gy < y + h; gy += step) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();

  // Kumpulkan titik polyline (dari coords atau stops)
  let rawPts: [number, number][] = [];
  if (coords && coords.length >= 2) {
    // Downsample ringan maks 180 titik supaya halus & cepat
    const stride = Math.max(1, Math.floor(coords.length / 180));
    for (let i = 0; i < coords.length; i += stride) rawPts.push(coords[i]);
    const last = coords[coords.length - 1];
    if (rawPts[rawPts.length - 1] !== last) rawPts.push(last);
  } else if (stops && stops.length >= 2) {
    rawPts = stops
      .filter((s): s is Required<StoryStopPoint> => s.lat != null && s.lng != null)
      .map((s) => [s.lng, s.lat]);
  }

  let screenPts: [number, number][] = [];
  let startCoordLabel = '';
  let endCoordLabel = '';

  if (rawPts.length >= 2) {
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of rawPts) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    const padX = Math.max(82, w * 0.13);
    const padY = Math.max(66, h * 0.22);
    const spanLng = Math.max(0.002, maxLng - minLng);
    const spanLat = Math.max(0.002, maxLat - minLat);
    const scale = Math.min((w - padX * 2) / spanLng, (h - padY * 2) / spanLat);
    const drawnW = spanLng * scale;
    const drawnH = spanLat * scale;
    const ox = x + (w - drawnW) / 2;
    const oy = y + (h - drawnH) / 2;

    screenPts = rawPts.map(([lng, lat]) => [
      ox + (lng - minLng) * scale,
      oy + (maxLat - lat) * scale,
    ]);

    const s0 = rawPts[0];
    const s1 = rawPts[rawPts.length - 1];
    startCoordLabel = `${s0[1].toFixed(4)}°, ${s0[0].toFixed(4)}°`;
    endCoordLabel = `${s1[1].toFixed(4)}°, ${s1[0].toFixed(4)}°`;
  } else {
    // Fallback kurva estetis jika belum ada koordinat GPS
    const samples = 40;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const sx = x + w * (0.14 + t * 0.72);
      const sy = y + h * (0.52 + Math.sin(t * Math.PI * 2.1) * 0.2);
      screenPts.push([sx, sy]);
    }
    startCoordLabel = 'BRENDY GPS TRACK';
    endCoordLabel = 'TOURING ROUTE';
  }

  // Label koordinat sudut
  ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.textAlign = 'left';
  ctx.fillText(startCoordLabel, x + 20, y + 30);
  ctx.textAlign = 'right';
  ctx.fillText(endCoordLabel, x + w - 20, y + h - 18);

  // Gambar polyline: glow + garis kuning + marka putus tengah
  const tracePath = () => {
    ctx.beginPath();
    screenPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  };

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  tracePath();
  ctx.strokeStyle = 'rgba(245, 196, 0, 0.28)';
  ctx.lineWidth = 22;
  ctx.stroke();

  tracePath();
  ctx.strokeStyle = '#F5C400';
  ctx.lineWidth = 8.5;
  ctx.stroke();

  ctx.save();
  tracePath();
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = '#15181B';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // Titik Start & Finish
  const [sx, sy] = screenPts[0];
  const [ex, ey] = screenPts[screenPts.length - 1];

  // Marker Start (lingkaran)
  ctx.beginPath();
  ctx.arc(sx, sy, 20, 0, Math.PI * 2);
  ctx.fillStyle = '#23272C';
  ctx.fill();
  ctx.strokeStyle = '#F5C400';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#F5C400';
  ctx.font = '800 20px "Barlow Semi Condensed", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', sx, sy + 1);

  // Marker Finish (kotak rounded)
  roundRect(ctx, ex - 19, ey - 19, 38, 38, 10);
  ctx.fillStyle = '#23272C';
  ctx.fill();
  ctx.strokeStyle = '#F5C400';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#F5C400';
  ctx.fillText('F', ex, ey + 1);

  // Label nama Start & Finish jika ada
  const startName = stops?.[0]?.name;
  const endName = stops && stops.length >= 2 ? stops[stops.length - 1].name : undefined;
  if (startName) {
    drawMapLabel(ctx, startName.toUpperCase(), sx, sy - 34, x + 14, x + w - 14);
  }
  if (endName) {
    const labelY = ey + 36 > y + h - 30 ? ey - 34 : ey + 36;
    drawMapLabel(ctx, endName.toUpperCase(), ex, labelY, x + 14, x + w - 14);
  }
  ctx.textBaseline = 'alphabetic';
  ctx.restore();

  // Border kotak peta
  roundRect(ctx, x, y, w, h, 24);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawMapLabel(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, minX: number, maxX: number) {
  ctx.font = '700 16px "Barlow Semi Condensed", system-ui, sans-serif';
  const short = truncateText(ctx, text, 170);
  const bw = ctx.measureText(short).width + 20;
  const bh = 28;
  const bx = Math.max(minX, Math.min(maxX - bw, cx - bw / 2));
  const by = cy - bh / 2;
  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.fillStyle = 'rgba(15, 18, 22, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(short, bx + bw / 2, by + bh / 2 + 1);
}

/* ==================== MAIN CARD: ACHIEVEMENT ==================== */

function drawAchievementMainCard(
  ctx: CanvasRenderingContext2D,
  p: AchievementSharePayload,
  box: { x: number; y: number; w: number; h: number; isDark: boolean; isSticker: boolean; isTall: boolean },
) {
  const { x, y, w, h, isDark, isSticker, isTall } = box;
  const darkSurface = isDark || isSticker;
  const a = p.achievement;

  // Kartu utama semi-transparan dengan border tegas
  drawGlassCard(
    ctx,
    x,
    y,
    w,
    h,
    darkSurface,
    isSticker ? 0.88 : 0.82,
    hexAlpha(a.color, darkSurface ? 0.48 : 0.6),
  );

  const pad = isTall ? 38 : 26;
  const ix = x + pad;
  const iw = w - pad * 2;
  const cx = x + w / 2;

  // Hitung proporsi vertikal agar 100% tinggi kartu terisi padat, modern, TANPA white space kosong
  const sealH = isTall ? 56 : 0;
  const statsH = isTall ? 136 : 86;
  const xpBandH = isTall ? 170 : 106;
  const gap = isTall ? 24 : 14;
  const textBlockH = isTall ? 228 : 136;
  const reservedBottom = textBlockH + gap + xpBandH + gap + statsH + (sealH > 0 ? gap + sealH : 0) + pad * 2;
  const stageH = Math.max(isTall ? 490 : 250, h - reservedBottom);

  // ---------- 1. HERO EMBLEM STAGE (aspal gelap bertekstur radar & glow tier) ----------
  const stageY = y + pad;
  ctx.save();
  roundRect(ctx, ix, stageY, iw, stageH, 28);
  ctx.clip();

  // Gradien aspal gelap + glow warna tier
  const stGrad = ctx.createLinearGradient(ix, stageY, ix + iw, stageY + stageH);
  stGrad.addColorStop(0, '#13171C');
  stGrad.addColorStop(0.5, '#1B2027');
  stGrad.addColorStop(1, '#101318');
  ctx.fillStyle = stGrad;
  ctx.fillRect(ix, stageY, iw, stageH);

  // Grid kotak-kotak halus di dalam stage
  const gStep = 40;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = ix + gStep; gx < ix + iw; gx += gStep) {
    ctx.moveTo(gx, stageY);
    ctx.lineTo(gx, stageY + stageH);
  }
  for (let gy = stageY + gStep; gy < stageY + stageH; gy += gStep) {
    ctx.moveTo(ix, gy);
    ctx.lineTo(ix + iw, gy);
  }
  ctx.stroke();

  // Garis aksen warna tier di tepi atas stage
  ctx.fillStyle = a.color;
  ctx.fillRect(ix, stageY, iw, 8);

  const badgeCy = stageY + stageH * 0.52;
  const stageR = Math.min(iw * 0.34, stageH * (isTall ? 0.37 : 0.36));

  // Cahaya radial besar + sinar sunburst halus di belakang emblem
  const halo = ctx.createRadialGradient(cx, badgeCy, 16, cx, badgeCy, stageR * 1.45);
  halo.addColorStop(0, hexAlpha(a.color, 0.36));
  halo.addColorStop(0.55, hexAlpha(a.color, 0.1));
  halo.addColorStop(1, hexAlpha(a.color, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(ix, stageY, iw, stageH);

  // Sinar radial halus (16 garis) khas rambu/kompas
  ctx.save();
  ctx.translate(cx, badgeCy);
  ctx.strokeStyle = hexAlpha(a.color, 0.12);
  ctx.lineWidth = 2;
  for (let r = 0; r < 16; r++) {
    const ang = (r * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * (stageR * 0.72), Math.sin(ang) * (stageR * 0.72));
    ctx.lineTo(Math.cos(ang) * (stageR * 1.38), Math.sin(ang) * (stageR * 1.38));
    ctx.stroke();
  }
  // Tick marks kompas 360° (36 garis)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  for (let t = 0; t < 36; t++) {
    const ang = (t * Math.PI) / 18;
    const major = t % 3 === 0;
    const r0 = stageR * (major ? 0.94 : 0.98);
    const r1 = stageR * 1.05;
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();

  // Cincin putus-putus warna tier + dasar gelap emblem
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(cx, badgeCy, stageR * 0.88, 0, Math.PI * 2);
  ctx.strokeStyle = hexAlpha(a.color, 0.65);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, badgeCy, stageR * 0.76, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 16, 20, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Gambar BadgeIcon vektor besar
  drawBadgeEmblem(ctx, cx, badgeCy, stageR * 1.36, a.tier, a.color, a.symbol);

  // Header kiri & kanan di dalam stage (Kode badge + Tier pill)
  const topPillY = stageY + (isTall ? 26 : 18);
  ctx.font = `700 ${isTall ? 18 : 14}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`#${a.code.toUpperCase()}`, ix + 24, topPillY + 18);

  const tierText = a.tier === 'special' ? '★ SPECIAL EDITION' : `${a.tier.toUpperCase()} TIER · ${a.rarity.toUpperCase()}`;
  ctx.font = `800 ${isTall ? 19 : 15}px "Barlow Semi Condensed", system-ui, sans-serif`;
  const tPillW = ctx.measureText(tierText).width + 32;
  const tPillH = isTall ? 36 : 28;
  roundRect(ctx, ix + iw - 24 - tPillW, topPillY, tPillW, tPillH, tPillH / 2);
  ctx.fillStyle = hexAlpha(a.color, 0.22);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(a.color, 0.75);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(tierText, ix + iw - 24 - tPillW / 2, topPillY + tPillH / 2 + 1);

  // Label bawah di dalam stage
  ctx.font = `700 ${isTall ? 19 : 14}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillStyle = '#6CE0A2';
  ctx.textAlign = 'center';
  ctx.fillText('● TERVERIFIKASI GPS · BRENDY GARAGE', cx, stageY + stageH - (isTall ? 26 : 16));
  ctx.textBaseline = 'alphabetic';
  ctx.restore();

  roundRect(ctx, ix, stageY, iw, stageH, 28);
  ctx.strokeStyle = hexAlpha(a.color, 0.45);
  ctx.lineWidth = 2;
  ctx.stroke();

  // ---------- 2. JUDUL & DESKRIPSI (Dipusatkan vertikal di antara Stage & XP Band) ----------
  const xpY = y + h - pad - (sealH > 0 ? sealH + gap : 0) - statsH - gap - xpBandH;
  const titleSize = isTall ? 78 : 48;
  const descSize = isTall ? 31 : 21;
  ctx.font = `800 ${titleSize}px "Barlow Semi Condensed", system-ui, sans-serif`;
  const titleLines = wrapLines(ctx, a.name, iw - 20, 2);
  ctx.font = `500 ${descSize}px "Barlow", system-ui, sans-serif`;
  const descLines = wrapLines(ctx, a.description, iw - 36, 2);

  const barGapTop = isTall ? 26 : 16;
  const barGapBot = isTall ? 40 : 26;
  const totalTextH =
    titleLines.length * (titleSize * 0.96) +
    barGapTop +
    6 +
    barGapBot +
    (descLines.length - 1) * (descSize * 1.34);

  const slotTop = stageY + stageH;
  const slotH = Math.max(0, xpY - slotTop);
  let cy = slotTop + Math.max(isTall ? 26 : 14, (slotH - totalTextH) / 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = darkSurface ? '#FFFFFF' : '#15181B';
  ctx.font = `800 ${titleSize}px "Barlow Semi Condensed", system-ui, sans-serif`;
  for (const line of titleLines) {
    cy += titleSize * 0.92;
    ctx.fillText(line, cx, cy);
  }

  // Garis aksen kuning marka di bawah judul (cukup ruang untuk descender g/y/p)
  cy += barGapTop;
  roundRect(ctx, cx - 44, cy, 88, 6, 3);
  ctx.fillStyle = '#F5C400';
  ctx.fill();
  cy += 6 + barGapBot;

  // Deskripsi
  ctx.fillStyle = darkSurface ? '#C0C8D2' : '#4B535C';
  ctx.font = `500 ${descSize}px "Barlow", system-ui, sans-serif`;
  for (const line of descLines) {
    ctx.fillText(line, cx, cy);
    cy += descSize * 1.34;
  }

  // ---------- 3. FULL-WIDTH XP & PROGRESS BANNER ----------
  roundRect(ctx, ix, xpY, iw, xpBandH, 24);
  if (darkSurface) {
    const xg = ctx.createLinearGradient(ix, xpY, ix + iw, xpY + xpBandH);
    xg.addColorStop(0, 'rgba(245, 196, 0, 0.2)');
    xg.addColorStop(1, 'rgba(245, 196, 0, 0.05)');
    ctx.fillStyle = xg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 196, 0, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    ctx.fillStyle = '#23272C';
    ctx.fill();
  }

  // Kiri: Reward XP besar
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F5C400';
  ctx.font = `700 ${isTall ? 20 : 15}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillText('REWARD PENCAPAIAN', ix + 28, xpY + (isTall ? 44 : 30));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isTall ? 72 : 48}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillText(`+${numFmt.format(a.xp)} XP`, ix + 28, xpY + (isTall ? 124 : 82));

  // Kanan: 100% Tercapai + Progress Bar Penuh
  const barW = iw * 0.42;
  const barX = ix + iw - 28 - barW;
  const barY = xpY + (isTall ? 94 : 62);
  const barH = isTall ? 18 : 13;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6CE0A2';
  ctx.font = `800 ${isTall ? 26 : 18}px "Barlow Semi Condensed", system-ui, sans-serif`;
  ctx.fillText('100% TERCAPAI ✓', ix + iw - 28, barY - (isTall ? 18 : 12));

  roundRect(ctx, barX, barY, barW, barH, barH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  roundRect(ctx, barX, barY, barW, barH, barH / 2);
  ctx.fillStyle = a.color;
  ctx.fill();

  ctx.fillStyle = '#9BA5B0';
  ctx.font = `600 ${isTall ? 18 : 13}px "Barlow", system-ui, sans-serif`;
  ctx.fillText(p.riderSub || 'Tercatat di Digital Touring Passport', ix + iw - 28, barY + barH + (isTall ? 28 : 18));

  // ---------- 4. 3 KOTAK STATISTIK PENUH ----------
  const stats = p.stats ?? [];
  const statsY = xpY + xpBandH + gap;
  if (stats.length > 0) {
    const sGap = 16;
    const cw = (iw - sGap * (stats.length - 1)) / stats.length;
    stats.forEach((s, i) => {
      const sx = ix + i * (cw + sGap);
      roundRect(ctx, sx, statsY, cw, statsH, 20);
      ctx.fillStyle = darkSurface ? 'rgba(255, 255, 255, 0.055)' : 'rgba(241, 243, 245, 0.92)';
      ctx.fill();
      ctx.strokeStyle = darkSurface ? 'rgba(255, 255, 255, 0.12)' : '#C9CED4';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = darkSurface ? '#8F99A3' : '#4B535C';
      ctx.font = `700 ${isTall ? 18 : 14}px "Barlow Semi Condensed", system-ui, sans-serif`;
      ctx.fillText(s.label, sx + cw / 2, statsY + (isTall ? 44 : 29));

      ctx.fillStyle = s.gold ? (darkSurface ? '#F5C400' : '#B88900') : darkSurface ? '#FFFFFF' : '#15181B';
      ctx.font = `800 ${isTall ? 35 : 24}px "Barlow Semi Condensed", system-ui, sans-serif`;
      ctx.fillText(truncateText(ctx, s.value, cw - 20), sx + cw / 2, statsY + (isTall ? 98 : 64));
    });
  }

  // ---------- 5. STRIP SEGEL BAWAH (khusus 9:16) ----------
  if (sealH > 0) {
    const sealY = statsY + statsH + gap;
    roundRect(ctx, ix, sealY, iw, sealH, 16);
    ctx.fillStyle = darkSurface ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 244, 196, 0.78)';
    ctx.fill();
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = darkSurface ? 'rgba(245, 196, 0, 0.35)' : '#D4A800';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = darkSurface ? '#D7DCE2' : '#1C2024';
    ctx.font = '700 20px "Barlow Semi Condensed", system-ui, sans-serif';
    ctx.fillText('OFFICIAL RIDER ACHIEVEMENT · BRENDY TOURING NETWORK', cx, sealY + sealH / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

/* ==================== BADGE ICON CANVAS RENDERER ==================== */

const TIER_META: Record<AchievementTier, { stroke: string; stars: number; shape: number }> = {
  bronze:    { stroke: '#D7A474', stars: 1, shape: 0 },
  silver:    { stroke: '#DCE3EC', stars: 2, shape: 1 },
  gold:      { stroke: '#FFE580', stars: 3, shape: 2 },
  platinum:  { stroke: '#9CE4F5', stars: 4, shape: 3 },
  legendary: { stroke: '#D5B8FF', stars: 5, shape: 4 },
  special:   { stroke: '#F5C400', stars: 0, shape: 4 },
};

function drawBadgeEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  tier: AchievementTier,
  color: string,
  symbol: string,
) {
  const meta = TIER_META[tier] ?? TIER_META.bronze;
  const s = size / 80;

  ctx.save();
  ctx.translate(cx - 40 * s, cy - 40 * s);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;

  // Bentuk tier (identik dengan BadgeIcon.tsx)
  ctx.beginPath();
  if (meta.shape === 0) {
    ctx.arc(40, 40, 31, 0, Math.PI * 2);
  } else if (meta.shape === 1) {
    poly(ctx, [[40, 7], [69, 23], [69, 57], [40, 73], [11, 57], [11, 23]]);
  } else if (meta.shape === 2) {
    ctx.moveTo(40, 6);
    ctx.lineTo(68, 16);
    ctx.lineTo(68, 40);
    ctx.bezierCurveTo(68, 57, 56, 68, 40, 74);
    ctx.bezierCurveTo(24, 68, 12, 57, 12, 40);
    ctx.lineTo(12, 16);
    ctx.closePath();
  } else if (meta.shape === 3) {
    poly(ctx, [[24, 9], [56, 9], [71, 24], [71, 56], [56, 71], [24, 71], [9, 56], [9, 24]]);
  } else {
    poly(ctx, [
      [40, 3], [50, 14], [66, 14], [66, 30], [77, 40], [66, 50], [66, 66], [50, 66],
      [40, 77], [30, 66], [14, 66], [14, 50], [3, 40], [14, 30], [14, 14], [30, 14],
    ]);
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = meta.stroke;
  ctx.stroke();

  // Inner accent line
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.6;
  if (meta.shape === 2) {
    ctx.beginPath();
    ctx.moveTo(40, 12);
    ctx.lineTo(62, 20);
    ctx.lineTo(62, 39);
    ctx.bezierCurveTo(62, 52, 53, 61, 40, 66);
    ctx.bezierCurveTo(27, 61, 18, 52, 18, 39);
    ctx.lineTo(18, 20);
    ctx.closePath();
    ctx.stroke();
  } else if (meta.shape === 4) {
    ctx.beginPath();
    ctx.arc(40, 40, 26, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Simbol tengah
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (symbol) {
    case 'speedo':
      ctx.beginPath();
      ctx.arc(40, 42, 18, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(40, 42);
      ctx.lineTo(50, 32);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(40, 42, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'compass':
      ctx.beginPath();
      ctx.arc(40, 39, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      poly(ctx, [[40, 28], [44, 39], [40, 50], [36, 39]]);
      ctx.fill();
      break;
    case 'pin':
      ctx.beginPath();
      ctx.arc(40, 36, 12, Math.PI, 0, false);
      ctx.bezierCurveTo(52, 45, 40, 55, 40, 55);
      ctx.bezierCurveTo(40, 55, 28, 45, 28, 36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(40, 36, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'group':
      ctx.beginPath();
      ctx.arc(40, 33, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(30, 49);
      ctx.quadraticCurveTo(40, 38, 50, 49);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(27, 36, 3.5, 0, Math.PI * 2);
      ctx.arc(53, 36, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'flag':
      ctx.beginPath();
      ctx.moveTo(31, 53);
      ctx.lineTo(31, 25);
      ctx.moveTo(31, 27);
      ctx.lineTo(49, 27);
      ctx.lineTo(45, 34);
      ctx.lineTo(49, 41);
      ctx.lineTo(31, 41);
      ctx.stroke();
      break;
    case 'mountain':
      ctx.beginPath();
      poly(ctx, [[22, 50], [33, 32], [40, 42], [45, 35], [58, 50]]);
      ctx.stroke();
      break;
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(40, 24);
      ctx.lineTo(53, 29);
      ctx.lineTo(53, 39);
      ctx.quadraticCurveTo(53, 50, 40, 55);
      ctx.quadraticCurveTo(27, 50, 27, 39);
      ctx.lineTo(27, 29);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(35, 39);
      ctx.lineTo(38.5, 42.5);
      ctx.lineTo(45.5, 35.5);
      ctx.stroke();
      break;
    case 'wheel':
      ctx.beginPath();
      ctx.arc(40, 39, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(40, 39, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(40, 26); ctx.lineTo(40, 35);
      ctx.moveTo(40, 43); ctx.lineTo(40, 52);
      ctx.moveTo(27, 39); ctx.lineTo(36, 39);
      ctx.moveTo(44, 39); ctx.lineTo(53, 39);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.arc(40, 39, 10, 0, Math.PI * 2);
      ctx.stroke();
  }

  // Titik bintang tier
  if (meta.stars > 0) {
    for (let i = 0; i < meta.stars; i++) {
      const sx = 40 + (i - (meta.stars - 1) / 2) * 8;
      ctx.beginPath();
      ctx.arc(sx, 63, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/* ==================== SHARE HELPERS (WA / IG STORY / DOWNLOAD) ==================== */

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function canNativeShareFile(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return false;
  try {
    const dummy = new File([new Uint8Array(1)], 'test.png', { type: 'image/png' });
    return navigator.canShare({ files: [dummy] });
  } catch {
    return false;
  }
}

export async function shareCanvasNative(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
  text: string,
): Promise<'shared' | 'fallback' | 'cancelled'> {
  const blob = await canvasToBlob(canvas);
  if (!blob) return 'fallback';
  if (typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], `${filename}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title, text, files: [file] });
        return 'shared';
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return 'cancelled';
        return 'fallback';
      }
    }
  }
  return 'fallback';
}

export function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = `${filename}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function whatsappTextUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/* ==================== UTILITAS CANVAS ==================== */

function drawGlassCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dark: boolean,
  alpha: number,
  borderColor: string,
) {
  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(20, 24, 28, 0.12)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, x, y, w, h, 34);
  ctx.fillStyle = dark ? `rgba(22, 26, 31, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
  ctx.fill();
  ctx.restore();

  // Tekstur kotak-kotak halus di dalam kartu
  ctx.save();
  roundRect(ctx, x, y, w, h, 34);
  ctx.clip();
  const c = 36;
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.018)' : 'rgba(21,24,27,0.018)';
  for (let gy = y; gy < y + h; gy += c) {
    const r = Math.floor((gy - y) / c);
    for (let gx = x + (r % 2) * c; gx < x + w; gx += c * 2) {
      ctx.fillRect(gx, gy, c, c);
    }
  }
  ctx.restore();

  roundRect(ctx, x, y, w, h, 34);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function poly(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
      if (lines.length === maxLines - 1) break;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  // Jika masih ada kata tersisa, potong dengan elipsis di baris terakhir
  if (lines.length === maxLines) {
    const usedWords = lines.join(' ').split(/\s+/).length;
    if (usedWords < words.length) {
      lines[maxLines - 1] = truncateText(ctx, `${lines[maxLines - 1]} ${words.slice(usedWords).join(' ')}`, maxW);
    }
  }
  return lines;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) {
    s = s.slice(0, -1);
  }
  return `${s.trimEnd()}…`;
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(245, 196, 0, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatShortDate(unix: number): string {
  return new Date(unix * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' });
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'tour';
}
