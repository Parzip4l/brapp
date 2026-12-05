import type {
  AchievementCategorySummary,
  AchievementItem,
  AchievementSummary,
  Alert,
  DestinationCheckin,
  HistoryDetail,
  HistoryPageResult,
  Member,
  MonitorTourLiveResponse,
  MonitorToursResponse,
  PassportStamp,
  PassportSummary,
  PassportTimelineItem,
  ProfileStats,
  RiderNotification,
  RiderShowcase,
  SafetyChecklistState,
  Signal,
  SosReason,
  Tour,
  TourDue,
  TourId,
  TourRoute,
  User,
  XpTransaction,
} from './types';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const BASE = '/api';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-Brapp': '1' };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError('Tidak ada koneksi internet.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error ?? `Server membalas ${res.status}.`, res.status);
  }
  return data as T;
}

export const api = {
  register: (name: string, email: string, password: string) =>
    request<{ user: User }>('POST', '/auth/register', { name, email, password }),
  login: (email: string, password: string) => request<{ user: User }>('POST', '/auth/login', { email, password }),
  logout: () => request<{ ok: true }>('POST', '/auth/logout', {}),
  resetPassword: (email: string, password: string) =>
    request<{ user: User }>('POST', '/auth/reset', { email, password }),
  issueToken: (device = 'flutter') =>
    request<{ token: string; expires_at: number }>('POST', '/auth/token', { device }),

  me: () => request<{ user: User }>('GET', '/me'),
  myStats: () => request<{ stats: ProfileStats }>('GET', '/me/stats'),
  updateMe: (patch: Partial<User> & { clear_icon?: boolean }) => request<{ user: User }>('PATCH', '/me', patch),
  uploadIcon: (file: File) => {
    const fd = new FormData();
    fd.append('icon', file);
    return request<{ user: User }>('POST', '/me/icon', fd);
  },

  tours: () => request<{ tours: Tour[] }>('GET', '/tours'),
  createTour: (name: string) => request<{ tour: Tour }>('POST', '/tours', { name }),
  invite: (code: string) => request<{ name: string; member_count: number; full: boolean; ended: boolean }>('GET', `/invite/${encodeURIComponent(code)}`),
  joinTour: (code: string) => request<{ tour: Tour }>('POST', '/tours/join', { code }),
  tour: (id: TourId) => request<{ tour: Tour; members: Member[] }>('GET', `/tours/${id}`),
  leaveTour: (id: TourId) => request<{ ok: true }>('POST', `/tours/${id}/leave`, {}),

  live: (id: TourId, sid: string) =>
    request<{ now: number; members: Member[]; signals: Signal[]; alerts: Alert[]; ended?: boolean }>('GET', `/tours/${id}/live?sid=${encodeURIComponent(sid)}`),
  signal: (id: TourId, to: number, kind: Signal['kind'], payload: object) =>
    request<{ ok: true }>('POST', `/tours/${id}/signal`, { to, kind, payload }),
  position: (
    id: TourId,
    p: {
      lat: number;
      lng: number;
      heading: number | null;
      speed: number | null;
      accuracy?: number | null;
      altitude?: number | null;
      motion?: number | null;
    },
  ) => request<{ ok: true }>('POST', `/tours/${id}/position`, p),
  positionsBatch: (
    id: TourId,
    points: {
      lat: number;
      lng: number;
      heading: number | null;
      speed: number | null;
      accuracy: number | null;
      altitude: number | null;
      motion: number | null;
      recorded_at: number;
    }[],
  ) => request<{ ok: true; saved: number }>('POST', `/tours/${id}/positions/batch`, { points }),
  route: (id: TourId) => request<TourRoute>('GET', `/tours/${id}/route`),
  saveRoute: (id: TourId, data: TourRoute) => request<TourRoute>('POST', `/tours/${id}/route`, data),
  sos: (id: TourId, p: { reason: SosReason; lat?: number; lng?: number }) => request<{ alerts: Alert[] }>('POST', `/tours/${id}/sos`, p),
  sosResolve: (id: TourId) => request<{ alerts: Alert[] }>('POST', `/tours/${id}/sos/resolve`, {}),
  sosAck: (id: TourId, alertId: number) => request<{ alerts: Alert[] }>('POST', `/tours/${id}/sos/${alertId}/ack`, {}),
  dues: (id: TourId) => request<{ dues: TourDue[] }>('GET', `/tours/${id}/dues`),
  createDue: (id: TourId, p: { title: string; amount: number; note: string }) => request<{ dues: TourDue[] }>('POST', `/tours/${id}/dues`, p),
  deleteDue: (id: TourId, dueId: number) => request<{ dues: TourDue[] }>('DELETE', `/tours/${id}/dues/${dueId}`),
  claimDue: (id: TourId, dueId: number, claimed: boolean, amount?: number) =>
    request<{ dues: TourDue[] }>('POST', `/tours/${id}/dues/${dueId}/claim`, amount !== undefined ? { claimed, amount } : { claimed }),
  verifyDue: (id: TourId, dueId: number, user_id: number, paid: boolean, amount?: number) =>
    request<{ dues: TourDue[] }>('POST', `/tours/${id}/dues/${dueId}/verify`, amount !== undefined ? { user_id, paid, amount } : { user_id, paid }),
  finishTour: (id: TourId) => request<{ tour: Tour }>('POST', `/tours/${id}/finish`, {}),
  history: (page = 1, limit = 10) => request<HistoryPageResult>('GET', `/history?page=${page}&limit=${limit}`),
  historyDetail: (id: TourId) => request<HistoryDetail>('GET', `/history/${id}`),
  deleteHistory: (id: TourId) => request<{ ok: true }>('DELETE', `/history/${id}`),
  achievementsSummary: () => request<AchievementSummary>('GET', '/achievements/summary'),
  achievements: (params?: { status?: string; category?: string; tier?: string; type?: string }) => {
    const q = new URLSearchParams();
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.category) q.set('category', params.category);
    if (params?.tier) q.set('tier', params.tier);
    if (params?.type) q.set('type', params.type);
    const qs = q.toString();
    return request<{ achievements: AchievementItem[]; total: number }>('GET', `/achievements${qs ? `?${qs}` : ''}`);
  },
  achievementDetail: (code: string) =>
    request<{ achievement: AchievementItem; related_tour: { id: string; name: string; ended_at: number } | null }>(
      'GET',
      `/achievements/${encodeURIComponent(code)}`,
    ),
  achievementCategory: (code: string) =>
    request<{ category: AchievementCategorySummary; tiers: AchievementItem[] }>(
      'GET',
      `/achievements/categories/${encodeURIComponent(code)}`,
    ),
  updateFeaturedBadges: (codes: string[]) => request<AchievementSummary>('PATCH', '/achievements/featured', { codes }),
  xpHistory: (page = 1, limit = 20) =>
    request<{ transactions: XpTransaction[]; total: number; page: number; total_pages: number }>('GET', `/achievements/xp?page=${page}&limit=${limit}`),
  notifications: (page = 1, limit = 20) =>
    request<{ unread_count: number; total: number; page: number; total_pages: number; notifications: RiderNotification[] }>(
      'GET',
      `/notifications?page=${page}&limit=${limit}`,
    ),
  markNotificationsRead: (ids?: number[]) =>
    request<{ unread_count: number }>('POST', '/notifications/read', ids ? { ids } : {}),
  riderShowcase: (userId: number) => request<RiderShowcase>('GET', `/riders/${userId}/showcase`),
  checklist: (id: TourId) => request<SafetyChecklistState>('GET', `/tours/${id}/checklist`),
  saveChecklist: (id: TourId, checked: string[]) => request<SafetyChecklistState>('POST', `/tours/${id}/checklist`, { checked }),
  checkins: (id: TourId) => request<{ types: Record<string, string>; checkins: DestinationCheckin[] }>('GET', `/tours/${id}/checkins`),
  passport: () => request<PassportSummary>('GET', '/passport'),
  passportStamps: (params?: { province?: string; island?: string; type?: string; year?: string; page?: number }) => {
    const q = new URLSearchParams();
    if (params?.province) q.set('province', params.province);
    if (params?.island) q.set('island', params.island);
    if (params?.type) q.set('type', params.type);
    if (params?.year) q.set('year', params.year);
    if (params?.page) q.set('page', String(params.page));
    const qs = q.toString();
    return request<{ stamps: PassportStamp[]; total: number; page: number; total_pages: number }>('GET', `/passport/stamps${qs ? `?${qs}` : ''}`);
  },
  passportTimeline: (page = 1, limit = 15) =>
    request<{ timeline: PassportTimelineItem[]; total: number; page: number; total_pages: number }>('GET', `/passport/timeline?page=${page}&limit=${limit}`),
  monitorTours: (q?: string) => {
    const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return request<MonitorToursResponse>('GET', `/monitor/tours${qs}`);
  },
  monitorTourLive: (id: TourId) => request<MonitorTourLiveResponse>('GET', `/monitor/tours/${id}`),
  ice: () => request<{ iceServers: RTCIceServer[] }>('GET', '/ice'),
};
