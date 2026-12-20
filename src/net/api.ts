// Shoallhell accounts (shared by the owner's games): sign in, friends, and Clicker Battle's own cloud save (game id
// `cb`). The server URL comes from config.json (written at deploy; empty = this site, which the dev server proxies).
// The session token lives under the same key every game uses, so one sign-in covers them all.

export class ApiError extends Error {
  status: number;
  body: Record<string, unknown>;
  constructor(status: number, body: Record<string, unknown>) {
    super(String(body.error ?? (status === 0 ? 'No connection.' : `Error ${status}`)));
    this.status = status;
    this.body = body;
  }
}

let serverPromise: Promise<string> | null = null;

export function serverBase(): Promise<string> {
  serverPromise ??= fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .then((c: { server?: string }) => (c.server ?? '').replace(/\/$/, ''))
    .catch(() => '');
  return serverPromise;
}

const slot = new URLSearchParams(location.search).get('slot');
const TOKEN_KEY = slot ? `shoallhell.token.slot${slot}` : 'shoallhell.token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(t: string | null): void {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked */
  }
}

export async function api<T = Record<string, unknown>>(path: string, body?: unknown, method?: string, opts: { keepalive?: boolean } = {}): Promise<T> {
  const base = await serverBase();
  const token = getToken();
  let res: Response;
  const text = body === undefined ? undefined : JSON.stringify(body);
  try {
    res = await fetch(`${base}/games/shoallhell/api${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: text,
      cache: 'no-store',
      // a save sent as the game closes still arrives (browsers allow up to 64 KB for this)
      keepalive: !!opts.keepalive && (text?.length ?? 0) < 60000,
    });
  } catch {
    throw new ApiError(0, { error: 'No connection.' });
  }
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export interface User {
  id: string;
  email?: string;
  name: string;
}

export interface Friend {
  id: string;
  name: string;
  code: string;
  online?: boolean;
  game?: string;
}

export interface FriendsView {
  code: string;
  friends: Friend[];
  incoming: Friend[];
  outgoing: Friend[];
}

export const Api = {
  signup: (email: string, password: string, name?: string) => api<{ token: string; user: User }>('/signup', { email, password, name }),
  login: (email: string, password: string) => api<{ token: string; user: User }>('/login', { email, password }),
  logout: () => api('/logout', {}),
  rename: (name: string) => api<{ user: User }>('/name', { name }),
  forgot: (email: string) => api<{ ok: boolean; sent: boolean }>('/password/forgot', { email }),
  reset: (email: string, code: string, password: string) => api<{ token: string; user: User }>('/password/reset', { email, code, password }),
  friends: () => api<FriendsView>('/friends'),
  addFriend: (code: string) => api<{ ok: boolean; friends: boolean; view: FriendsView }>('/friends/add', { code }),
  acceptFriend: (id: string) => api<{ ok: boolean; view: FriendsView }>('/friends/accept', { id }),
  removeFriend: (id: string) => api<{ ok: boolean; view: FriendsView }>('/friends/remove', { id }),
  cbMe: () => api<{ user: User; profile: CloudProfile | null; rev: number; savedAt?: number }>('/cb/me'),
  cbSave: (profile: CloudProfile, rev: number, keepalive = false) => api<{ rev: number; savedAt?: number }>('/cb/profile', { profile, rev }, 'PUT', { keepalive }),
};

/** what goes to the cloud: the whole (small) profile */
export interface CloudProfile {
  v: 1;
  json: string;
  updated: number;
}

export const GAME_NAMES: Record<string, string> = {
  shoallhell: 'Shoallhell', syb: 'Smash Your Bros', bd: "Baker's Dozen", sak: "She's A Keeper", rt: 'Relentless Tear', sl: 'Scaredy Loafs', nx: 'Nixies', sx: 'Ski Snowboard Xtreme', wl: 'Wander Lands', its: 'Increment That Soul', cb: 'Clicker Battle',
};
