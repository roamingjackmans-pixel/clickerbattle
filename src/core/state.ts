// Match state: plain JSON only (no Maps, Sets or classes). The host owns it and sends it to the guest whole.
import { BAL } from '../data/balance';
import { NB } from '../data/buildings';
import { LAW_INDEX, LAWS, SHIFTS } from '../data/modifiers';
import { NS } from '../data/strategies';
import { rand, shuffle } from './rng';

export type BotLevel = 'easy' | 'normal' | 'hard';

export interface Gold {
  id: number;
  /** position on the egg panel, 0..1 */
  x: number;
  y: number;
  until: number;
}

export interface Buff {
  kind: 'rush' | 'frenzy' | 'boom';
  until: number;
  x: number;
  /** boom: which building */
  b?: number;
}

/** a power working against this player */
export interface Hit {
  power: string;
  until: number;
  from: number;
}

export interface PlayerState {
  name: string;
  /** null = a person; otherwise the bot's level */
  bot: BotLevel | null;
  bank: number;
  made: number;
  clicks: number;
  clickMade: number;
  owned: number[];
  /** bought upgrades, as indexes into UPGRADES */
  ups: number[];
  /** Pact tiers bought (index = combo * NPT + tier, see pacts.ts) */
  pacts: number[];
  golds: number;
  gold: Gold | null;
  nextGold: number;
  buffs: Buff[];
  hits: Hit[];
  /** Burrow Down: blocks the next power until this time */
  shieldUntil: number;
  /** Underdog bonus: at or under BAL.underdogPct of the rival's eggs laid */
  underdog: boolean;
  /** bank interest meter, eggs/s: builds from the bank each step, capped by eps (econ.ts rates) */
  interest: number;
  /** the bank at the end of the last step: spending below it drains the meter by the same share */
  iBank: number;
  powerReadyAt: number;
  powersUsed: number;
  /** anti-autoclicker window */
  cpsT: number;
  cpsN: number;
  /** golden-egg randomness */
  rng: number;
  /** finish time (ms) once this player reached the target */
  doneAt: number | null;
  /** last few seconds of eggs/s, for the HUD and the rival panel */
  eps: number;
  perClick: number;
}

export interface LogLine {
  t: number;
  p: number;
  msg: string;
}

export interface MatchState {
  v: 1;
  seed: number;
  /** ms since the countdown started */
  t: number;
  phase: 'countdown' | 'play' | 'over';
  laws: string[];
  /** the Pacts dealt this match: each a bit mask of the strategies it spans */
  pacts: number[];
  shift: string | null;
  /** shifts still to come, in order */
  shiftQueue: string[];
  nextShiftAt: number;
  players: [PlayerState, PlayerState];
  winner: number | null;
  target: number;
  log: LogLine[];
  rng: number;
  goldSeq: number;
  /** why it ended early (rival left, forfeit) */
  endNote: string | null;
}

export function newPlayer(name: string, bot: BotLevel | null, rng: number): PlayerState {
  const p: PlayerState = {
    name,
    bot,
    bank: 0,
    made: 0,
    clicks: 0,
    clickMade: 0,
    owned: new Array(NB).fill(0),
    ups: [],
    pacts: [],
    golds: 0,
    gold: null,
    nextGold: 0,
    buffs: [],
    hits: [],
    shieldUntil: 0,
    underdog: false,
    interest: 0,
    iBank: 0,
    powerReadyAt: 0,
    powersUsed: 0,
    cpsT: 0,
    cpsN: 0,
    rng,
    doneAt: null,
    eps: 0,
    perClick: 1,
  };
  return p;
}

export interface MatchOptions {
  seed: number;
  names: [string, string];
  bots: [BotLevel | null, BotLevel | null];
  /** force these Laws (tests, ?laws=) */
  laws?: string[];
  target?: number;
}

export function newMatch(o: MatchOptions): MatchState {
  const h = { rng: o.seed >>> 0 || 1 };
  // Laws from different groups
  let laws = o.laws?.filter((id) => LAWS.some((l) => l.id === id)) ?? [];
  if (!laws.length) {
    const pool = shuffle(h, LAWS.slice());
    const groups = new Set<string>();
    for (const l of pool) {
      if (laws.length >= BAL.laws) break;
      if (groups.has(l.group)) continue;
      groups.add(l.group);
      laws.push(l.id);
    }
  }
  laws = laws.slice(0, BAL.laws);
  const pacts = dealPacts(h, laws);
  const shiftQueue = shuffle(h, SHIFTS.map((s) => s.id));
  const s1 = Math.floor(rand(h) * 2 ** 31) + 1;
  const s2 = Math.floor(rand(h) * 2 ** 31) + 1;
  const m: MatchState = {
    v: 1,
    seed: o.seed,
    t: 0,
    phase: 'countdown',
    laws,
    pacts,
    shift: null,
    shiftQueue,
    nextShiftAt: BAL.countdownMs + BAL.shiftEveryMs,
    players: [newPlayer(o.names[0], o.bots[0], s1), newPlayer(o.names[1], o.bots[1], s2)],
    winner: null,
    target: o.target ?? BAL.target,
    log: [],
    rng: h.rng,
    goldSeq: 1,
    endNote: null,
  };
  // both players' first golden egg comes at the same moment (fair start)
  const first = BAL.countdownMs + BAL.goldMinMs + rand(m) * (BAL.goldMaxMs - BAL.goldMinMs);
  m.players[0].nextGold = first;
  m.players[1].nextGold = first;
  return m;
}

/** deals this match's Pacts: distinct random sets of strategies, sized and counted by BAL and the Laws */
export function dealPacts(h: { rng: number }, laws: string[]): number[] {
  let combos = BAL.pactCombos;
  let size = BAL.pactSize;
  for (const id of laws) {
    const d = LAW_INDEX[id]?.deal;
    if (d?.combos) combos += d.combos;
    if (d?.size) size = d.size;
  }
  combos = Math.max(1, combos);
  size = Math.max(1, Math.min(NS, size));
  const out: number[] = [];
  for (let tries = 0; out.length < combos && tries < 500; tries++) {
    const picks = shuffle(h, Array.from({ length: NS }, (_, i) => i)).slice(0, size);
    const mask = picks.reduce((a, s) => a | (1 << s), 0);
    if (!out.includes(mask)) out.push(mask);
  }
  return out;
}
