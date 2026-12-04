import type { AchievementTier } from '../lib/types';

const TIER_STYLES: Record<AchievementTier, { stroke: string; stars: number; shape: number }> = {
  bronze:    { stroke: '#8A5A32', stars: 1, shape: 0 },
  silver:    { stroke: '#6E7A8A', stars: 2, shape: 1 },
  gold:      { stroke: '#9B7A12', stars: 3, shape: 2 },
  platinum:  { stroke: '#367E91', stars: 4, shape: 3 },
  legendary: { stroke: '#6D42B3', stars: 5, shape: 4 },
  special:   { stroke: '#1B1F23', stars: 0, shape: 4 },
};

export function BadgeIcon({
  symbol,
  tier,
  color,
  size = 56,
  locked = false,
}: {
  symbol: string;
  tier: AchievementTier;
  color: string;
  size?: number;
  locked?: boolean;
}) {
  const meta = TIER_STYLES[tier] ?? TIER_STYLES.bronze;
  const stroke = meta.stroke;

  return (
    <svg
      className={`badge-svg ${locked ? 'is-locked' : ''}`}
      viewBox="0 0 80 80"
      width={size}
      height={size}
      aria-hidden="true"
    >
      {meta.shape === 0 && <circle cx="40" cy="40" r="31" fill={color} stroke={stroke} strokeWidth="3.5" />}
      {meta.shape === 1 && (
        <polygon points="40,7 69,23 69,57 40,73 11,57 11,23" fill={color} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
      )}
      {meta.shape === 2 && (
        <>
          <path d="M40 6l28 10v24c0 17-12 28-28 34-16-6-28-17-28-34V16z" fill={color} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M40 12l22 8v19c0 13-9 22-22 27-13-5-22-14-22-27V20z" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.6" />
        </>
      )}
      {meta.shape === 3 && (
        <>
          <path d="M24 9h32l15 15v32L56 71H24L9 56V24z" fill={color} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M27 14h26l13 13v26L53 66H27L14 53V27z" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.6" />
        </>
      )}
      {meta.shape === 4 && (
        <>
          <polygon
            points="40,3 50,14 66,14 66,30 77,40 66,50 66,66 50,66 40,77 30,66 14,66 14,50 3,40 14,30 14,14 30,14"
            fill={color}
            stroke={stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="40" r="26" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.8" />
        </>
      )}

      <SymbolGlyph symbol={symbol} />

      {meta.stars > 0 &&
        Array.from({ length: meta.stars }, (_, i) => {
          const cx = 40 + (i - (meta.stars - 1) / 2) * 8;
          return <circle key={i} cx={cx} cy="64" r="2.2" fill="#fff" />;
        })}
    </svg>
  );
}

function SymbolGlyph({ symbol }: { symbol: string }) {
  switch (symbol) {
    case 'speedo':
      return (
        <>
          <path d="M22 42a18 18 0 1 1 36 0" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M40 42l10-10" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="40" cy="42" r="3" fill="#fff" />
        </>
      );
    case 'compass':
      return (
        <>
          <circle cx="40" cy="39" r="14" fill="none" stroke="#fff" strokeWidth="2.6" />
          <polygon points="40,28 44,39 40,50 36,39" fill="#fff" />
        </>
      );
    case 'pin':
      return (
        <>
          <path d="M40 24c-7 0-12 5-12 12 0 9 12 19 12 19s12-10 12-19c0-7-5-12-12-12z" fill="none" stroke="#fff" strokeWidth="3" />
          <circle cx="40" cy="36" r="4" fill="#fff" />
        </>
      );
    case 'group':
      return (
        <>
          <circle cx="40" cy="33" r="5" fill="#fff" />
          <path d="M30 49c0-5 4.5-8 10-8s10 3 10 8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <circle cx="27" cy="36" r="3.5" fill="#fff" opacity="0.85" />
          <circle cx="53" cy="36" r="3.5" fill="#fff" opacity="0.85" />
        </>
      );
    case 'flag':
      return <path d="M31 53V25m0 2h18l-4 7 4 7H31" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />;
    case 'mountain':
      return <path d="M22 50l11-18 7 10 5-7 13 15z" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />;
    case 'shield':
      return (
        <>
          <path d="M40 24l13 5v10c0 8-5.5 13.5-13 16-7.5-2.5-13-8-13-16V29z" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
          <path d="M35 39l3.5 3.5 7-7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'wheel':
      return (
        <>
          <circle cx="40" cy="39" r="13" fill="none" stroke="#fff" strokeWidth="3" />
          <circle cx="40" cy="39" r="4" fill="#fff" />
          <path d="M40 26v9m0 8v9M27 39h9m8 0h9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </>
      );
    default:
      return <circle cx="40" cy="39" r="10" fill="none" stroke="#fff" strokeWidth="3" />;
  }
}

const numFmt = new Intl.NumberFormat('id-ID');

export function formatMetricValue(value: number, divisor: number, unit: string): string {
  const scaled = divisor > 1 ? value / divisor : value;
  const formatted =
    divisor > 1 && scaled < 100
      ? scaled.toFixed(1).replace('.', ',')
      : numFmt.format(Math.round(scaled));
  return unit ? `${formatted} ${unit}` : formatted;
}
