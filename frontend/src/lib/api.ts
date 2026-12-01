import type { Alert, HistoryDetail, HistoryItem, Member, Signal, SosReason, Tour, TourRoute, User } from './types';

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

  me: () => request<{ user: User }>('GET', '/me'),
  updateMe: (patch: Partial<User> & { clear_icon?: boolean }) => request<{ user: User }>('PATCH', '/me', patch),
  uploadIcon: (file: File) => {
    const fd = new FormData();
    fd.append('icon', file);
    return request<{ user: User }>('POST', '/me/icon', fd);
  },

  tours: () => request<{ tours: Tour[] }>('GET', '/tours'),
  createTour: (name: string) => request<{ tour: Tour }>('POST', '/tours', { name }),
  joinTour: (code: string) => request<{ tour: Tour }>('POST', '/tours/join', { code }),
  tour: (id: number) => request<{ tour: Tour; members: Member[] }>('GET', `/tours/${id}`),
  leaveTour: (id: number) => request<{ ok: true }>('POST', `/tours/${id}/leave`, {}),

  live: (id: number, sid: string) =>
    request<{ now: number; members: Member[]; signals: Signal[]; alerts: Alert[]; ended?: boolean }>('GET', `/tours/${id}/live?sid=${encodeURIComponent(sid)}`),
  signal: (id: number, to: number, kind: Signal['kind'], payload: object) =>
    request<{ ok: true }>('POST', `/tours/${id}/signal`, { to, kind, payload }),
  position: (id: number, p: { lat: number; lng: number; heading: number | null; speed: number | null }) =>
    request<{ ok: true }>('POST', `/tours/${id}/position`, p),
  route: (id: number) => request<TourRoute>('GET', `/tours/${id}/route`),
  saveRoute: (id: number, data: TourRoute) => request<TourRoute>('POST', `/tours/${id}/route`, data),
  sos: (id: number, p: { reason: SosReason; lat?: number; lng?: number }) => request<{ alerts: Alert[] }>('POST', `/tours/${id}/sos`, p),
  sosResolve: (id: number) => request<{ alerts: Alert[] }>('POST', `/tours/${id}/sos/resolve`, {}),
  sosAck: (id: number, alertId: number) => request<{ alerts: Alert[] }>('POST', `/tours/${id}/sos/${alertId}/ack`, {}),
  finishTour: (id: number) => request<{ tour: Tour }>('POST', `/tours/${id}/finish`, {}),
  history: () => request<{ tours: HistoryItem[] }>('GET', '/history'),
  historyDetail: (id: number) => request<HistoryDetail>('GET', `/history/${id}`),
  ice: () => request<{ iceServers: RTCIceServer[] }>('GET', '/ice'),
};
