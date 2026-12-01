import { bikeSvg } from '../lib/bikes';
import type { User } from '../lib/types';

type BikeLike = Pick<User, 'bike_type' | 'bike_color' | 'icon_url' | 'name'>;

/** Ikon motor milik rider: gambar upload sendiri kalau ada, kalau tidak glyph tampak atas. */
export function Bike({ user, size = 28, glyphOnly = false }: { user: BikeLike; size?: number; glyphOnly?: boolean }) {
  if (user.icon_url && !glyphOnly) {
    return <img className="bike-photo" src={user.icon_url} alt="" width={size} height={size} />;
  }
  return (
    <span
      className="bike-glyph"
      style={{ width: size, height: Math.round((size * 88) / 48) }}
      dangerouslySetInnerHTML={{ __html: bikeSvg(user.bike_type, user.bike_color, size) }}
    />
  );
}

export function Plate({ text }: { text: string }) {
  if (!text) return null;
  return <span className="plate">{text}</span>;
}
