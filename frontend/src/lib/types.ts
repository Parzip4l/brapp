export type BikeType = 'matic' | 'sport' | 'naked' | 'trail' | 'touring' | 'cruiser';

export interface User {
  id: number;
  name: string;
  bike_name: string;
  bike_type: BikeType;
  bike_color: string;
  plate: string;
  emergency_phone?: string;
  can_monitor?: boolean;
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
  verification_status?: 'verified' | 'flagged' | 'rejected';
  cheat_score?: number;
  cheat_flags?: string[];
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
  destination_type?: string;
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

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'legendary' | 'special';

export interface RiderLevelInfo {
  level: number;
  rank_code: string;
  rank_name: string;
  total_xp: number;
  level_min_xp: number;
  next_level_xp: number | null;
  xp_to_next: number;
  progress_pct: number;
}

export interface AchievementItem {
  code: string;
  type: 'main' | 'special';
  category: string;
  tier: AchievementTier;
  level: number;
  rarity: string;
  color: string;
  symbol: string;
  name: string;
  description: string;
  metric: string;
  target: number;
  unit: string;
  unit_divisor: number;
  xp: number;
  visibility: string;
  status: 'active' | 'unavailable';
  rule_version: string;
  unlocked: boolean;
  unlocked_at: number | null;
  source_tour_public_id: string | null;
  current_value: number;
  progress_pct: number;
}

export interface AchievementCategorySummary {
  code: string;
  name: string;
  description: string;
  metric: string;
  unit: string;
  unit_divisor: number;
  symbol: string;
  order: number;
  current_value: number;
  current_tier: AchievementTier | null;
  unlocked_count: number;
  total_count: number;
  next: AchievementItem | null;
}

export interface AchievementSummary {
  level: RiderLevelInfo;
  unlocked_count: number;
  total_count: number;
  catalog_total: number;
  completion_pct: number;
  featured_badges: AchievementItem[];
  featured_codes: string[];
  recent_unlocked: AchievementItem[];
  next_milestones: AchievementItem[];
  categories: AchievementCategorySummary[];
}

export interface XpTransaction {
  id: number;
  source_event: string;
  reference_id: string;
  amount: number;
  note: string;
  created_at: number;
}

export interface RiderNotification {
  id: number;
  kind: string;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  deep_link: string;
  read: boolean;
  created_at: number;
}

export interface SafetyChecklistState {
  items: Record<string, string>;
  checked: string[];
  completed_at: number | null;
  counted: boolean;
}

export interface DestinationCheckin {
  destination_uid: string;
  name: string;
  destination_type: string;
  lat: number;
  lng: number;
  visited_at: number;
}

export interface RiderShowcase {
  rider: User & { member_since: number };
  level: RiderLevelInfo;
  unlocked_count: number;
  total_count: number;
  featured_badges: AchievementItem[];
  recent_unlocked: AchievementItem[];
  stats: {
    total_distance_m: number;
    completed_tours: number;
    visited_cities: number;
    visited_destinations: number;
    active_months: number;
  };
}

export interface PassportSummary {
  rider: User & { member_since: number };
  level: RiderLevelInfo;
  stats: {
    total_distance_m: number;
    completed_tours: number;
    visited_cities: number;
    visited_provinces: number;
    visited_islands: number;
    visited_destinations: number;
    unlocked_achievements: number;
    total_stamps: number;
  };
  exploration: {
    provinces_pct: number;
    cities_pct: number;
    islands_pct: number;
    total_provinces: number;
    total_cities: number;
    total_islands: number;
    dataset_version: string;
  };
  islands: Record<string, string>;
  provinces: string[];
  map_points: {
    type: 'region' | 'destination';
    label: string;
    province: string;
    island: string;
    lat: number;
    lng: number;
    visit_count: number;
    last_visit: number;
  }[];
}

export interface PassportStamp {
  id: number;
  stamp_type: 'region' | 'destination';
  label: string;
  province_name: string;
  island_code: string;
  destination_type: string;
  first_visit_at: number;
  last_visit_at: number;
  visit_count: number;
  source_tour_public_id: string | null;
}

export interface PassportTimelineItem {
  tour_id: string;
  name: string;
  ended_at: number;
  distance_m: number;
  moving_s: number;
  avg_kmh: number;
  verification_status: string;
  stamps: { label: string; stamp_type: string }[];
}

export interface MonitorTourItem extends Tour {
  owner_name: string;
  active_sos_count: number;
  tracked_count: number;
  last_activity_at: number;
}

export interface MonitorToursResponse {
  now: number;
  window: number;
  summary: {
    active_tours: number;
    online_riders: number;
    active_sos: number;
  };
  tours: MonitorTourItem[];
}

export interface MonitorTourLiveResponse {
  now: number;
  tour: Tour & { owner_name: string };
  ended: boolean;
  route: TourRoute;
  members: Member[];
  alerts: Alert[];
}
