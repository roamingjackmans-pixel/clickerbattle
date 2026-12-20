// The computer rival (and the sim's players). It clicks at a human pace, reacts to golden eggs after a human
// delay, and buys whatever pays back fastest. Its randomness is its own seeded stream, kept outside the match state.
import { BAL } from '../data/balance';
import { NB } from '../data/buildings';
import type { Effect } from '../data/effects';
import { POWERS } from '../data/powers';
import { UPGRADES, type Path } from '../data/upgrades';
import { availableUpgrades, buildingCost, buildingVisible, powerCost, rates, upgradeCost } from './econ';
import { next } from './rng';
import { apply, powerBlock, step as stepRef, type Event } from './sim';
import type { BotLevel, MatchState } from './state';

export interface BotSkill {
  cps: number;
  thinkMs: number;
  /** chance to notice a golden egg, and the delay range before clicking it */
  goldSee: number;
  goldMs: [number, number];
  /** score noise: 0 = perfect choices */
  noise: number;
  /** chance per think to use a power when one is ready */
  powerChance: number;
  /** most of the bank a power may cost */
  powerBank: number;
}

export const SKILL: Record<BotLevel, BotSkill> = {
  easy: { cps: 4, thinkMs: 3000, goldSee: 0.5, goldMs: [3000, 8000], noise: 0.8, powerChance: 0.02, powerBank: 0.15 },
  normal: { cps: 7, thinkMs: 1200, goldSee: 0.85, goldMs: [1200, 3500], noise: 0.3, powerChance: 0.04, powerBank: 0.3 },
  hard: { cps: 10, thinkMs: 500, goldSee: 0.97, goldMs: [500, 1500], noise: 0.08, powerChance: 0.08, powerBank: 0.4 },
};

export interface Brain {
  level: BotLevel;
  rng: number;
  nextThink: number;
  clickAcc: number;
  goldId: number;
  goldAt: number;
  /** a favoured path (sims use it to test that every path reaches the finish) */
  style: Path | null;
  /** sims: only buy upgrades from these paths (null = any) */
  only?: Path[] | null;
  /** sims: a custom player profile instead of the level's */
  skill?: BotSkill;
  /** turn powers off (path sims) */
  peaceful: boolean;
}

export function newBrain(level: BotLevel, seed: number, style: Path | null = null, peaceful = false): Brain {
  return { level, rng: seed >>> 0 || 7, nextThink: 0, clickAcc: 0, goldId: 0, goldAt: 0, style, peaceful };
}

function rnd(b: Brain): number {
  const [v, s] = next(b.rng);
  b.rng = s;
  return v;
}

/** value per second of an effect that does not show up directly in eggs/s */
function indirectValue(fx: Effect[], income: number, style: Path | null): number {
  let v = 0;
  for (const e of fx) {
    if (e.k === 'goldFreq' && e.x < 1) v += income * 0.25 * (1 / e.x - 1);
    else if (e.k === 'goldPow' || e.k === 'goldDur') v += income * 0.15 * (e.x - 1);
    else if (e.k === 'goldStay') v += income * 0.03;
    else if (e.k === 'costMul' && e.x < 1) v += income * (1 - e.x) * 0.9;
    else if (e.k === 'upCostMul' && e.x < 1) v += income * (1 - e.x) * 0.3;
    else if (e.k === 'interest') v += 0; // counted through rates
    else if (e.k === 'armor' || e.k === 'powCd' || e.k === 'powCost' || e.k === 'powDur') v += income * (style === 'spur' ? 0.08 : 0.02);
  }
  return v;
}

/** every step: click, chase golden eggs, and now and then buy something or use a power */
export function botStep(m: MatchState, pi: number, brain: Brain, dt: number, events?: Event[]): void {
  if (m.phase !== 'play') return;
  const sk = brain.skill ?? SKILL[brain.level];
  const p = m.players[pi]!;
  // clicking
  brain.clickAcc += (sk.cps * dt) / 1000;
  if (brain.clickAcc >= 1) {
    const n = Math.floor(brain.clickAcc);
    brain.clickAcc -= n;
    apply(m, pi, { k: 'click', n }, events);
  }
  // golden eggs
  if (p.gold && p.gold.id !== brain.goldId) {
    brain.goldId = p.gold.id;
    brain.goldAt = rnd(brain) < sk.goldSee ? m.t + sk.goldMs[0] + rnd(brain) * (sk.goldMs[1] - sk.goldMs[0]) : Infinity;
  }
  if (p.gold && p.gold.id === brain.goldId && m.t >= brain.goldAt) apply(m, pi, { k: 'gold', id: p.gold.id }, events);
  if (m.t < brain.nextThink) return;
  brain.nextThink = m.t + sk.thinkMs * (0.8 + rnd(brain) * 0.4);
  // a few purchases per think, like a person clicking down the store
  for (let k = 0; k < 4 && think(m, pi, brain, sk, events); k++);
  if (!brain.peaceful) maybePower(m, pi, brain, sk, events);
}

/** buys the best thing it can; returns whether it bought anything */
function think(m: MatchState, pi: number, brain: Brain, sk: BotSkill, events?: Event[]): boolean {
  const p = m.players[pi]!;
  const r = rates(m, p);
  if (r.noBuy) return false;
  const clickIncome = sk.cps * r.perClick;
  const income = Math.max(1, r.eps + clickIncome + r.interest);
  // keep a reserve when the bank pays interest
  const reserve = r.interestRate > 0 ? Math.min(p.bank, ((r.interestCap * r.eps) / r.interestRate) * 0.5) : 0;
  type Cand = { cost: number; score: number; act: () => boolean };
  const cands: Cand[] = [];
  const noise = (): number => (sk.noise ? Math.exp((rnd(brain) * 2 - 1) * sk.noise) : 1);
  const incomeWith = (extra?: Effect[], owned?: number[]): number => {
    const r2 = rates(m, p, extra, owned);
    return r2.eps + sk.cps * r2.perClick + (r.interestRate > 0 || extra?.some((e) => e.k === 'interest') ? r2.interestCap * r2.eps * 0.5 : 0);
  };
  const base = incomeWith();
  for (let b = 0; b < NB; b++) {
    if (!buildingVisible(p, b)) continue;
    const cost = buildingCost(r, b, p.owned[b]!);
    const owned = p.owned.slice();
    owned[b] = owned[b]! + 1;
    const d = incomeWith(undefined, owned) - base;
    if (d <= 0) continue;
    cands.push({ cost, score: (cost / d + Math.max(0, cost - p.bank) / income) * noise(), act: () => apply(m, pi, { k: 'buy', b, n: 1 }, events) });
  }
  for (const i of availableUpgrades(p)) {
    const u = UPGRADES[i]!;
    if (brain.only && !brain.only.includes(u.path)) continue;
    const cost = upgradeCost(r, i);
    if (cost > p.bank * 20 + income * 600) continue;
    let d = incomeWith(u.fx) - base + indirectValue(u.fx, income, brain.style);
    if (brain.style && u.path === brain.style) d *= 1.6;
    if (d <= 0) continue;
    cands.push({ cost, score: (cost / d + Math.max(0, cost - p.bank) / income) * noise(), act: () => apply(m, pi, { k: 'up', i }, events) });
  }
  cands.sort((a, b) => a.score - b.score);
  const best = cands[0];
  if (!best) return false;
  if (best.cost <= p.bank - reserve) return best.act();
  // something affordable that is nearly as good
  const alt = cands.find((c) => c.cost <= p.bank - reserve && c.score <= best.score * 1.25);
  return alt ? alt.act() : false;
}

function maybePower(m: MatchState, pi: number, brain: Brain, sk: BotSkill, events?: Event[]): void {
  if (rnd(brain) > sk.powerChance) return;
  const p = m.players[pi]!;
  const o = m.players[1 - pi]!;
  const r = rates(m, p);
  const usable = POWERS.filter((d) => !powerBlock(m, pi, d.id) && powerCost(m, p, r, d.id) <= p.bank * sk.powerBank);
  if (!usable.length) return;
  // ahead: protect; behind or close: attack where it hurts most
  const ahead = p.made > o.made * 1.5;
  let want: string[];
  if (ahead) want = ['shield', 'jam'];
  else {
    const oClickShare = o.perClick * 7 / Math.max(1, o.eps + o.perClick * 7);
    want = oClickShare > 0.4 ? ['clamp', 'mud', 'shutters'] : ['mud', 'shutters', 'heist', 'hike', 'fog', 'clamp'];
  }
  const pickId = want.find((id) => usable.some((d) => d.id === id));
  if (pickId) apply(m, pi, { k: 'power', id: pickId }, events);
}

/** plays a whole bot-vs-bot match headless (sims and tests) */
export function runBots(m: MatchState, brains: [Brain, Brain], maxMs = 90 * 60_000, dt = BAL.stepMs): MatchState {
  while (m.phase !== 'over' && m.t < maxMs) {
    botStep(m, 0, brains[0], dt);
    botStep(m, 1, brains[1], dt);
    stepRef(m, dt);
  }
  return m;
}

