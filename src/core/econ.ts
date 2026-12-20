// The economy: what a player's buildings and clicks lay, and what things cost, from every effect in play.
import { BAL } from '../data/balance';
import { BUILDINGS, NB } from '../data/buildings';
import type { Effect } from '../data/effects';
import { LAW_INDEX, SHIFT_INDEX } from '../data/modifiers';
import { HIKE_X, POWER_INDEX, SLOW_X } from '../data/powers';
import { UPGRADES, type Req } from '../data/upgrades';
import type { MatchState, PlayerState } from './state';

export interface Rates {
  /** eggs per second from buildings (with buffs), not counting interest */
  eps: number;
  /** interest per second at the current bank */
  interest: number;
  perClick: number;
  /** eggs per second each building of a type lays */
  each: number[];
  costMul: number[];
  growth: number;
  upCostMul: number;
  goldFreq: number;
  goldDur: number;
  goldPow: number;
  goldStay: number;
  noGold: boolean;
  noPowers: boolean;
  interestRate: number;
  interestCap: number;
  powCost: number;
  powCd: number;
  powDur: number;
  armor: number;
  /** hit flags */
  noClick: boolean;
  noBuy: boolean;
  jammed: boolean;
  fog: boolean;
}

/** every effect working on this player right now (upgrades, Laws, the Shift) */
export function effectsOf(m: MatchState, p: PlayerState, extra?: Effect[]): Effect[] {
  const fx: Effect[] = [];
  for (const i of p.ups) fx.push(...(UPGRADES[i]?.fx ?? []));
  for (const id of m.laws) fx.push(...(LAW_INDEX[id]?.fx ?? []));
  if (m.shift) fx.push(...(SHIFT_INDEX[m.shift]?.fx ?? []));
  if (extra) fx.push(...extra);
  return fx;
}

export function rates(m: MatchState, p: PlayerState, extra?: Effect[], owned: number[] = p.owned): Rates {
  const fx = effectsOf(m, p, extra);
  const bMul = new Array<number>(NB).fill(1);
  const syn = new Array<number>(NB).fill(0);
  const costMul = new Array<number>(NB).fill(1);
  let allMul = BAL.speed;
  let clickMul = 1;
  let clickAdd = 0;
  let clickEps = 0;
  let fingers = 0;
  let fingersMul = 1;
  let synMul = 1;
  let growth = BAL.costGrowth;
  let upCostMul = 1;
  let goldFreq = 1;
  let goldDur = 1;
  let goldPow = 1;
  let goldStay = 1;
  let noGold = false;
  let noPowers = false;
  let interestRate = BAL.interestRate;
  let interestCap = BAL.interestCap;
  let powCost = 1;
  let powCd = 1;
  let powDur = 1;
  let armor = 1;
  for (const e of fx) {
    switch (e.k) {
      case 'bMul':
        bMul[e.b] = bMul[e.b]! * e.x;
        break;
      case 'allMul':
        allMul *= e.x;
        break;
      case 'clickMul':
        clickMul *= e.x;
        break;
      case 'clickAdd':
        clickAdd += e.n;
        break;
      case 'clickEps':
        clickEps += e.pct;
        break;
      case 'fingers':
        fingers += e.n;
        break;
      case 'fingersMul':
        fingersMul *= e.x;
        break;
      case 'syn':
        syn[e.b] = syn[e.b]! + e.pct * (owned[e.from] ?? 0);
        break;
      case 'synMul':
        synMul *= e.x;
        break;
      case 'goldFreq':
        goldFreq *= e.x;
        break;
      case 'goldDur':
        goldDur *= e.x;
        break;
      case 'goldPow':
        goldPow *= e.x;
        break;
      case 'goldStay':
        goldStay *= e.x;
        break;
      case 'costMul':
        if (e.b === undefined) for (let b = 0; b < NB; b++) costMul[b] = costMul[b]! * e.x;
        else costMul[e.b] = costMul[e.b]! * e.x;
        break;
      case 'upCostMul':
        upCostMul *= e.x;
        break;
      case 'growth':
        growth = Math.min(growth === BAL.costGrowth ? e.v : growth, e.v);
        break;
      case 'interest':
        interestRate += e.rate;
        interestCap += e.cap;
        break;
      case 'powCost':
        powCost *= e.x;
        break;
      case 'powCd':
        powCd *= e.x;
        break;
      case 'powDur':
        powDur *= e.x;
        break;
      case 'armor':
        armor *= e.x;
        break;
      case 'noPowers':
        noPowers = true;
        break;
      case 'noGold':
        noGold = true;
        break;
    }
  }
  // buffs and hits
  let rush = 1;
  let frenzy = 1;
  let slow = 1;
  let noClick = false;
  let noBuy = false;
  let jammed = false;
  let fog = false;
  for (const b of p.buffs) {
    if (b.until <= m.t) continue;
    if (b.kind === 'rush') rush *= b.x;
    else if (b.kind === 'frenzy') frenzy *= b.x;
    else if (b.kind === 'boom' && b.b !== undefined) bMul[b.b] = bMul[b.b]! * b.x;
  }
  for (const h of p.hits) {
    if (h.until <= m.t) continue;
    const k = POWER_INDEX[h.power]?.kind;
    if (k === 'noClick') noClick = true;
    else if (k === 'noBuy') noBuy = true;
    else if (k === 'noPowers') jammed = true;
    else if (k === 'fog') fog = true;
    else if (k === 'slow') slow *= SLOW_X;
    else if (k === 'hike') for (let b = 0; b < NB; b++) costMul[b] = costMul[b]! * HIKE_X;
  }
  let nonFlipper = 0;
  for (let b = 1; b < NB; b++) nonFlipper += owned[b]!;
  const fingerBonus = fingers * fingersMul * nonFlipper;
  const each = new Array<number>(NB).fill(0);
  let eps = 0;
  for (let b = 0; b < NB; b++) {
    const base = BUILDINGS[b]!.eps + (b === 0 ? fingerBonus : 0);
    each[b] = base * bMul[b]! * (1 + syn[b]! * synMul) * allMul * rush * slow;
    eps += each[b]! * owned[b]!;
  }
  const interest = interestRate > 0 ? Math.min(p.bank * interestRate, eps * interestCap) : 0;
  const perClick = ((BAL.clickBase + clickAdd + fingerBonus) * clickMul + clickEps * eps) * frenzy;
  return {
    eps,
    interest,
    perClick,
    each,
    costMul,
    growth,
    upCostMul,
    goldFreq,
    goldDur,
    goldPow,
    goldStay,
    noGold,
    noPowers,
    interestRate,
    interestCap,
    powCost,
    powCd,
    powDur,
    armor,
    noClick,
    noBuy,
    jammed,
    fog,
  };
}

/** price of the next `n` of building b */
export function buildingCost(r: Rates, b: number, owned: number, n = 1): number {
  const base = BUILDINGS[b]!.cost * r.costMul[b]!;
  const g = r.growth;
  // sum of base*g^owned .. base*g^(owned+n-1)
  return Math.ceil(base * g ** owned * (n === 1 ? 1 : (g ** n - 1) / (g - 1)));
}

/** how many of building b the bank can buy (capped) */
export function maxAffordable(r: Rates, b: number, owned: number, bank: number, cap = 1000): number {
  const base = BUILDINGS[b]!.cost * r.costMul[b]!;
  const g = r.growth;
  const first = base * g ** owned;
  if (bank < first) return 0;
  const n = Math.floor(Math.log((bank * (g - 1)) / first + 1) / Math.log(g));
  let k = Math.min(cap, Math.max(0, n));
  while (k > 0 && buildingCost(r, b, owned, k) > bank) k--;
  return k;
}

export function upgradeCost(r: Rates, i: number): number {
  return Math.ceil(UPGRADES[i]!.cost * r.upCostMul);
}

export function totalOwned(p: PlayerState): number {
  let t = 0;
  for (const n of p.owned) t += n;
  return t;
}

export function meets(p: PlayerState, q: Req): boolean {
  if (q.b !== undefined && (p.owned[q.b] ?? 0) < (q.n ?? 1)) return false;
  if (q.b2 !== undefined && (p.owned[q.b2] ?? 0) < (q.n2 ?? 1)) return false;
  if (q.made !== undefined && p.made < q.made) return false;
  if (q.clicks !== undefined && p.clicks < q.clicks) return false;
  if (q.golds !== undefined && p.golds < q.golds) return false;
  if (q.powers !== undefined && p.powersUsed < q.powers) return false;
  if (q.total !== undefined && totalOwned(p) < q.total) return false;
  return true;
}

/** upgrades this player can see in the store (requirements met, not bought), cheapest first */
export function availableUpgrades(p: PlayerState): number[] {
  const out: number[] = [];
  for (let i = 0; i < UPGRADES.length; i++) if (!p.ups.includes(i) && meets(p, UPGRADES[i]!.req)) out.push(i);
  out.sort((a, b) => UPGRADES[a]!.cost - UPGRADES[b]!.cost);
  return out;
}

/** a building shows in the store once you could nearly afford it, or own the one before it */
export function buildingVisible(p: PlayerState, b: number): boolean {
  if (b === 0 || p.owned[b]! > 0 || p.owned[b - 1]! > 0) return true;
  return p.made >= BUILDINGS[b]!.cost * 0.5;
}

export function powerCost(m: MatchState, p: PlayerState, r: Rates, id: string): number {
  const d = POWER_INDEX[id];
  if (!d) return Infinity;
  const c = Math.ceil(Math.max(100, p.made * d.costPct * r.powCost));
  return Number.isFinite(c) ? c : Infinity;
}
