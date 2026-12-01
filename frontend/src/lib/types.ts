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

export interface Tour {
  id: number;
  name: string;
  invite_code: string;
  is_owner: boolean;
  member_count: number;
  online_count: number;
  created_at: number;
  depart_at: number | null;
  stop_count: number;
  route_distance: number | null;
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
