export type BikeType = 'matic' | 'sport' | 'naked' | 'trail' | 'touring' | 'cruiser';

export interface User {
  id: number;
  name: string;
  bike_name: string;
  bike_type: BikeType;
  bike_color: string;
  plate: string;
  icon_url: string | null;
}

export interface Position {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null; // m/s
  at: number; // unix detik
}

export interface Member extends User {
  online: boolean;
  last_seen: number;
  sid: string;
  position: Position | null;
}

/** ID acak tour (dipakai di URL), bukan angka urut. */
export type TourId = string;

export interface Tour {
  id: TourId;
  name: string;
  invite_code: string;
  is_owner: boolean;
  member_count: number;
  online_count: number;
  created_at: number;
  depart_at: number | null;
  stop_count: number;
  route_distance: number | null;
  ended_at: number | null;
}

export interface HistoryItem {
  id: TourId;
  name: string;
  ended_at: number;
  started: number;
  finished: number;
  riders: number;
  distance: number; // meter, jarak rider terjauh
}

export interface HistoryPageResult {
  tours: HistoryItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface ProfileStats {
  tours_count: number;
  recorded_tours: number;
  total_distance_m: number;
  total_moving_s: number;
  avg_kmh: number;
  max_kmh: number;
  longest_m: number;
}

export interface RiderResult extends User {
  distance: number;
  moving: number; // detik bergerak
  avg_kmh: number;
  max_kmh: number;
  first_at: number | null;
  last_at: number | null;
  track: [number, number][];
}

export interface HistoryDetail {
  tour: Tour;
  route: TourRoute;
  riders: RiderResult[];
  alerts: { name: string; reason: SosReason; created_at: number; resolved_at: number | null; helpers: string[] }[];
}

export type StopKind = 'start' | 'rest' | 'fuel' | 'food' | 'photo' | 'hotel' | 'other' | 'finish';

export interface Stop {
  id?: number;
  name: string;
  kind: StopKind;
  lat: number;
  lng: number;
  stay_min: number;
  note: string;
  leg_distance: number | null; // meter dari titik sebelumnya
  leg_duration: number | null; // detik dari titik sebelumnya
}

export interface RouteLine {
  coords: [number, number][]; // [lng, lat]
  distance: number;
  duration: number;
}

export interface TourRoute {
  depart_at: number | null;
  stops: Stop[];
  route: RouteLine | null;
}

export type SosReason = 'help' | 'flat' | 'breakdown' | 'crash' | 'fuel' | 'lost' | 'other';

export interface Alert {
  id: number;
  user_id: number;
  reason: SosReason;
  note: string;
  lat: number | null;
  lng: number | null;
  acks: number[]; // rider yang sedang menuju lokasi
  created_at: number;
}

export interface Signal {
  from: number;
  kind: 'offer' | 'answer' | 'restart' | 'bye';
  payload: Record<string, unknown>;
  at: number;
}

export type DueStatus = 'unpaid' | 'claimed' | 'verified';

export interface DuePayment {
  user_id: number;
  status: 'claimed' | 'verified';
  amount: number;
  claimed_at: number | null;
  verified_at: number | null;
}

export interface TourDue {
  id: number;
  title: string;
  amount: number; // 0 = nominal bebas/dinamis per rider
  note: string;
  created_at: number;
  payments: DuePayment[];
}
