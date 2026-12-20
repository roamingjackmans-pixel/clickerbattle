// The player's own save: settings and lifetime stats. Plain JSON on the device first (localStorage), synced to the
// Shoallhell account when signed in. Matches themselves are never saved (each one is a fresh race).
import type { BotLevel } from './state';

export const PROFILE_VERSION = 1;

export interface Settings {
  /** 0..1 */
  sound: number;
  reducedMotion: boolean;
  particles: boolean;
  numbers: 'short' | 'long';
  botLevel: BotLevel;
  /** buy 1 / 10 / 100 at a time, or 0 = as many as you can afford */
  buyStep: 0 | 1 | 10 | 100;
}

export interface Stats {
  played: number;
  wins: number;
  losses: number;
  botWins: Record<BotLevel, number>;
  onlineWins: number;
  onlineLosses: number;
  /** fastest win, ms */
  fastestWin: number | null;
  eggs: number;
  clicks: number;
  golds: number;
  powers: number;
}

export interface Profile {
  v: number;
  name: string;
  settings: Settings;
  stats: Stats;
  /** last change, ms since epoch */
  updated: number;
}

export function freshProfile(): Profile {
  return {
    v: PROFILE_VERSION,
    name: '',
    settings: { sound: 0.6, reducedMotion: false, particles: true, numbers: 'long', botLevel: 'normal', buyStep: 1 },
    stats: { played: 0, wins: 0, losses: 0, botWins: { easy: 0, normal: 0, hard: 0 }, onlineWins: 0, onlineLosses: 0, fastestWin: null, eggs: 0, clicks: 0, golds: 0, powers: 0 },
    updated: 0,
  };
}

/** brings any older save up to date; fills anything missing from a fresh profile */
export function migrate(raw: unknown): Profile {
  const base = freshProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Profile>;
  return {
    v: PROFILE_VERSION,
    name: typeof r.name === 'string' ? r.name.slice(0, 24) : '',
    settings: { ...base.settings, ...(r.settings ?? {}) },
    stats: { ...base.stats, ...(r.stats ?? {}), botWins: { ...base.stats.botWins, ...(r.stats?.botWins ?? {}) } },
    updated: typeof r.updated === 'number' ? r.updated : 0,
  };
}

/** two copies of the stats (this device and the cloud): counters only ever grow, so take the larger of each */
export function mergeStats(a: Stats, b: Stats): Stats {
  const fw = [a.fastestWin, b.fastestWin].filter((x): x is number => typeof x === 'number');
  return {
    played: Math.max(a.played, b.played),
    wins: Math.max(a.wins, b.wins),
    losses: Math.max(a.losses, b.losses),
    botWins: { easy: Math.max(a.botWins.easy, b.botWins.easy), normal: Math.max(a.botWins.normal, b.botWins.normal), hard: Math.max(a.botWins.hard, b.botWins.hard) },
    onlineWins: Math.max(a.onlineWins, b.onlineWins),
    onlineLosses: Math.max(a.onlineLosses, b.onlineLosses),
    fastestWin: fw.length ? Math.min(...fw) : null,
    eggs: Math.max(a.eggs, b.eggs),
    clicks: Math.max(a.clicks, b.clicks),
    golds: Math.max(a.golds, b.golds),
    powers: Math.max(a.powers, b.powers),
  };
}

export function mergeProfiles(local: Profile, cloud: Profile): Profile {
  const newer = cloud.updated > local.updated ? cloud : local;
  return { ...newer, v: PROFILE_VERSION, stats: mergeStats(local.stats, cloud.stats), updated: Math.max(local.updated, cloud.updated) };
}

// ---- device storage

const slot = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('slot') : null;
const KEY = slot ? `clickerbattle.profile.slot${slot}` : 'clickerbattle.profile';

export function loadProfile(): Profile {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return freshProfile();
  }
  if (!text) return freshProfile();
  try {
    return migrate(JSON.parse(text));
  } catch {
    // never wipe a save that failed to load: keep the broken copy beside it
    try {
      localStorage.setItem(`${KEY}.broken-${Date.now()}`, text);
    } catch {
      /* full */
    }
    return freshProfile();
  }
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked or full: play on */
  }
}
