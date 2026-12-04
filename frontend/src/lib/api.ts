import type { Alert, HistoryDetail, HistoryPageResult, Member, ProfileStats, Signal, SosReason, Tour, TourDue, TourId, TourRoute, User } from './types';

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
  forgotPassword: (email: string) =>
    request<{ ok: true; message: string; dev_code?: string }>('POST', '/auth/forgot', { email }),
  resetPassword: (email: string, code: string, password: string) =>
    request<{ user: User }>('POST', '/auth/reset', { email, code, password }),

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
  position: (id: TourId, p: { lat: number; lng: number; heading: number | null; speed: number | null }) =>
    request<{ ok: true }>('POST', `/tours/${id}/position`, p),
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
  ice: () => request<{ iceServers: RTCIceServer[] }>('GET', '/ice'),
};
