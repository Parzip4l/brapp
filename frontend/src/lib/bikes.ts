import type { BikeType } from './types';

// Motor tampak atas, menghadap ke atas (arah utara = arah jalan).
// Dipakai di editor profil dan sebagai marker peta, jadi dibuat sebagai string SVG.

export const BIKE_TYPES: { id: BikeType; label: string }[] = [
  { id: 'matic', label: 'Matic' },
  { id: 'sport', label: 'Sport' },
  { id: 'naked', label: 'Naked' },
  { id: 'trail', label: 'Trail' },
  { id: 'touring', label: 'Touring' },
  { id: 'cruiser', label: 'Cruiser' },
];

export const TANK_COLORS = [
  '#E0452B', // merah
  '#F08A24', // oranye
  '#F5C400', // kuning
  '#2E9E58', // hijau
  '#1F6FEB', // biru
  '#5B4BD6', // ungu
  '#E9ECEF', // putih
  '#3A3F46', // hitam doff
];

const TIRE = '#1B1E22';
const BAR = '#23272C';
const SEAT = '#3A3F46';
const METAL = '#8A929C';
const LAMP = '#FFF4C2';
const EDGE = 'stroke="rgba(0,0,0,.28)" stroke-width="1"';

function parts(type: BikeType, c: string): string {
  const paint = `fill="${c}" ${EDGE}`;
  const shade = 'fill="rgba(0,0,0,.18)"';
  switch (type) {
    case 'matic':
      return `
        <rect x="21" y="3" width="6" height="16" rx="3" fill="${TIRE}"/>
        <rect x="20" y="66" width="8" height="19" rx="4" fill="${TIRE}"/>
        <rect x="9" y="19" width="30" height="4" rx="2" fill="${BAR}"/>
        <circle cx="9" cy="18" r="2.5" fill="${BAR}"/><circle cx="39" cy="18" r="2.5" fill="${BAR}"/>
        <path d="M16 23 Q24 14 32 23 L33 35 H15 Z" ${paint}/>
        <ellipse cx="24" cy="17" rx="3" ry="2" fill="${LAMP}"/>
        <rect x="14" y="34" width="20" height="14" rx="4" fill="#2E3338"/>
        <path d="M14 50 Q14 43 20 43 H28 Q34 43 34 50 V70 Q34 79 24 79 Q14 79 14 70 Z" ${paint}/>
        <rect x="17.5" y="46" width="13" height="24" rx="6" fill="${SEAT}"/>`;
    case 'sport':
      return `
        <rect x="21" y="2" width="6" height="18" rx="3" fill="${TIRE}"/>
        <rect x="19.5" y="64" width="9" height="21" rx="4.5" fill="${TIRE}"/>
        <rect x="13" y="25" width="22" height="3.5" rx="1.75" fill="${BAR}"/>
        <path d="M24 6 C30 10 34 18 34 28 L33 44 Q24 48 15 44 L14 28 C14 18 18 10 24 6 Z" ${paint}/>
        <path d="M24 12 C28 14 30 18 30 22 Q24 24 18 22 C18 18 20 14 24 12 Z" fill="rgba(255,255,255,.38)"/>
        <circle cx="21" cy="10" r="1.6" fill="${LAMP}"/><circle cx="27" cy="10" r="1.6" fill="${LAMP}"/>
        <ellipse cx="24" cy="40" rx="8" ry="7" ${shade}/>
        <path d="M18 47 H30 L28 64 Q24 68 20 64 Z" fill="${SEAT}"/>
        <path d="M19.5 62 H28.5 L26 80 H22 Z" ${paint}/>`;
    case 'naked':
      return `
        <rect x="21" y="3" width="6" height="17" rx="3" fill="${TIRE}"/>
        <rect x="19.5" y="65" width="9" height="20" rx="4.5" fill="${TIRE}"/>
        <rect x="7" y="21" width="34" height="4" rx="2" fill="${BAR}"/>
        <circle cx="8" cy="19" r="2.5" fill="${BAR}"/><circle cx="40" cy="19" r="2.5" fill="${BAR}"/>
        <circle cx="24" cy="16" r="4.5" fill="${LAMP}" stroke="${BAR}" stroke-width="2"/>
        <rect x="12" y="40" width="24" height="9" rx="3" fill="#5B636C"/>
        <path d="M24 25 C33 25 35 32 34 40 C33 46 29 48 24 48 C19 48 15 46 14 40 C13 32 15 25 24 25 Z" ${paint}/>
        <rect x="18" y="48" width="12" height="20" rx="5" fill="${SEAT}"/>
        <path d="M20 66 H28 L26 77 H22 Z" ${paint}/>`;
    case 'trail':
      return `
        <rect x="21.5" y="1" width="5" height="20" rx="2.5" fill="${TIRE}"/>
        <rect x="20.5" y="64" width="7" height="22" rx="3.5" fill="${TIRE}"/>
        <rect x="4" y="22" width="40" height="3.5" rx="1.75" fill="${BAR}"/>
        <rect x="2" y="19.5" width="6" height="8" rx="2" ${paint}/><rect x="40" y="19.5" width="6" height="8" rx="2" ${paint}/>
        <path d="M18 12 H30 L28 22 H20 Z" ${paint}/>
        <path d="M24 25 C30 25 31 31 30 38 L28 46 H20 L18 38 C17 31 18 25 24 25 Z" ${paint}/>
        <rect x="19.5" y="44" width="9" height="28" rx="4" fill="${SEAT}"/>
        <path d="M21 70 H27 L25.5 83 H22.5 Z" ${paint}/>`;
    case 'touring':
      return `
        <rect x="20.5" y="3" width="7" height="17" rx="3.5" fill="${TIRE}"/>
        <rect x="19.5" y="66" width="9" height="19" rx="4.5" fill="${TIRE}"/>
        <rect x="5" y="54" width="9" height="20" rx="3" ${paint}/><rect x="5" y="54" width="9" height="20" rx="3" ${shade}/>
        <rect x="34" y="54" width="9" height="20" rx="3" ${paint}/><rect x="34" y="54" width="9" height="20" rx="3" ${shade}/>
        <rect x="8" y="27" width="32" height="4" rx="2" fill="${BAR}"/>
        <path d="M24 6 C35 8 40 16 40 26 L36 31 H12 L8 26 C8 16 13 8 24 6 Z" ${paint}/>
        <path d="M24 9 C31 10 34 14 34 19 Q24 22 14 19 C14 14 17 10 24 9 Z" fill="rgba(255,255,255,.4)"/>
        <circle cx="19" cy="8.5" r="1.7" fill="${LAMP}"/><circle cx="29" cy="8.5" r="1.7" fill="${LAMP}"/>
        <ellipse cx="24" cy="38" rx="9" ry="8" ${paint}/><ellipse cx="24" cy="38" rx="9" ry="8" ${shade}/>
        <path d="M17 44 H31 V64 Q24 68 17 64 Z" fill="${SEAT}"/>
        <rect x="16" y="68" width="16" height="12" rx="3" ${paint}/>`;
    case 'cruiser':
      return `
        <rect x="20.5" y="1" width="7" height="18" rx="3.5" fill="${TIRE}"/>
        <rect x="19" y="68" width="10" height="18" rx="5" fill="${TIRE}"/>
        <path d="M6 15 Q10 24 24 23 Q38 24 42 15" fill="none" stroke="${BAR}" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="24" cy="18" r="4.5" fill="${LAMP}" stroke="${BAR}" stroke-width="2"/>
        <rect x="7" y="44" width="9" height="5" rx="2" fill="${METAL}"/><rect x="32" y="44" width="9" height="5" rx="2" fill="${METAL}"/>
        <path d="M24 26 C30 26 32 32 32 38 C32 46 28 50 24 50 C20 50 16 46 16 38 C16 32 18 26 24 26 Z" ${paint}/>
        <path d="M18 50 H30 Q31 60 28 66 H20 Q17 60 18 50 Z" fill="${SEAT}"/>
        <path d="M19 64 H29 Q29 80 24 83 Q19 80 19 64 Z" ${paint}/>`;
  }
}

export function safeColor(c: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#E0452B';
}

export function bikeSvg(type: BikeType, color: string, width = 48): string {
  const h = Math.round((width * 88) / 48);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 88" width="${width}" height="${h}" aria-hidden="true">${parts(
    type,
    safeColor(color),
  )}</svg>`;
}
