// The economy: what a player's buildings and clicks lay, and what things cost, from every effect in play.
import { BAL } from '../data/balance';
import { BUILDINGS, NB } from '../data/buildings';
import type { Effect } from '../data/effects';
import { LAW_INDEX, SHIFT_INDEX } from '../data/modifiers';
import { HIKE_X, POWER_INDEX, SLOW_X } from '../data/powers';
import { NPT, PACT_TIERS, pactCombo, pactTier } from '../data/pacts';
import { NS } from '../data/strategies';
import { UPGRADES, type Req } from '../data/upgrades';
import type { MatchState, PlayerState } from './state';

export interface Rates {
  /** eggs per second from buildings (with buffs), not counting interest */
  eps: number;
  /** interest per second now: the player's interest meter, at most interestCap × eps */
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
  /** upgrade price multiplier per strategy */
  stratCost: number[];
  pactCost: number;
  pactPow: number;
  pactKeep: boolean;
  /** the strategies this player has bought upgrades from (bit mask) */
  used: number;
  powCd: number;
  powDur: number;
  armor: number;
  /** hit flags */
  noClick: boolean;
  noBuy: boolean;
  jammed: boolean;
  fog: boolean;
}

/** the strategies a player has bought upgrades from, as a bit mask (strategies.ts) */
export function usedMask(ups: readonly number[]): number {
  let mask = 0;
  for (const i of ups) {
    const u = UPGRADES[i];
    if (u && u.strat >= 0) mask |= 1 << u.strat;
  }
  return mask;
}

/** do the Laws or the Shift keep Pacts from breaking? */
export function pactsKept(m: MatchState): boolean {
  const has = (fx: Effect[] | undefined): boolean => !!fx?.some((e) => e.k === 'pactKeep');
  return m.laws.some((id) => has(LAW_INDEX[id]?.fx)) || (!!m.shift && has(SHIFT_INDEX[m.shift]?.fx));
}

/** does Pact tier k (owned) work for a player who has bought from these strategies? */
export function pactHolds(m: MatchState, k: number, used: number, kept = pactsKept(m)): boolean {
  const combo = m.pacts[pactCombo(k)];
  if (combo === undefined) return false;
  return kept || (used & ~combo) === 0;
}

/** bits set in a mask */
export function popcount(mask: number): number {
  let n = 0;
  for (let v = mask; v; v &= v - 1) n++;
  return n;
}

/** what one tier-t Pact pays (all buildings ×this, before Pact Laws) when `open` Pacts were open to its buyer: the
 *  full bonus with one open, otherwise a 1/open slice of x ^ pactTaper[t], so all of them together multiply to that */
export function pactTierX(t: number, open: number): number {
  const x = PACT_TIERS[t]?.x ?? 1;
  if (open <= 1) return x;
  return x ** ((BAL.pactTaper[t] ?? 1) / open);
}

/** what Pact tier k pays (all buildings ×this): its bonus × the share set by how many Pacts were open when it was
 *  bought (`open`; for one not bought yet, how many are open now), nothing once it breaks */
export function pactX(m: MatchState, k: number, used: number, kept = pactsKept(m), open = openPacts(m, used)): number {
  if (!pactHolds(m, k, used, kept)) return 1;
  const d = PACT_TIERS[pactTier(k)];
  if (!d) return 1;
  return pactTierX(pactTier(k), open);
}

/** every effect working on this player right now (upgrades, Pacts that hold, Laws, the Shift) */
export function effectsOf(m: MatchState, p: PlayerState, extra?: Effect[], used = usedMask(p.ups)): Effect[] {
  const fx: Effect[] = [];
  for (const i of p.ups) fx.push(...(UPGRADES[i]?.fx ?? []));
  if (p.pacts.length) {
    const kept = pactsKept(m);
    for (let j = 0; j < p.pacts.length; j++) {
      const x = pactX(m, p.pacts[j]!, used, kept, p.pactOpen?.[j] ?? openPacts(m, used));
      if (x > 1) fx.push({ k: 'pact', x });
    }
  }
  for (const id of m.laws) fx.push(...(LAW_INDEX[id]?.fx ?? []));
  if (m.shift) fx.push(...(SHIFT_INDEX[m.shift]?.fx ?? []));
  if (extra) fx.push(...extra);
  return fx;
}

export function rates(m: MatchState, p: PlayerState, extra?: Effect[], owned: number[] = p.owned, used = usedMask(p.ups)): Rates {
  const fx = effectsOf(m, p, extra, used);
  let nUsed = 0;
  for (let s = 0; s < NS; s++) if (used & (1 << s)) nUsed++;
  const stratCost = new Array<number>(NS).fill(1);
  const pactXs: number[] = [];
  let pactPow = 1;
  let pactCost = 1;
  let pactKeep = false;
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
      case 'pact':
        pactXs.push(e.x);
        break;
      case 'pactPow':
        pactPow *= e.x;
        break;
      case 'pactCost':
        pactCost *= e.x;
        break;
      case 'pactKeep':
        pactKeep = true;
        break;
      case 'stratCost':
        if (e.s >= 0 && e.s < NS) stratCost[e.s] = stratCost[e.s]! * e.x;
        break;
      case 'focus':
        if (nUsed <= e.max) allMul *= e.x;
        break;
      case 'wide':
        allMul *= e.x ** nUsed;
        break;
    }
  }
  for (const x of pactXs) allMul *= 1 + (x - 1) * pactPow;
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
  // Underdog bonus: everything you lay x1.3 while you are far behind
  const ud = p.underdog ? BAL.underdogX : 1;
  const each = new Array<number>(NB).fill(0);
  let eps = 0;
  for (let b = 0; b < NB; b++) {
    const base = BUILDINGS[b]!.eps + (b === 0 ? fingerBonus : 0);
    each[b] = base * bMul[b]! * (1 + syn[b]! * synMul) * allMul * rush * slow * ud;
    eps += each[b]! * owned[b]!;
  }
  // interest is a meter (PlayerState.interest) that builds from the bank in step(); it never pays over the cap
  const interest = interestRate > 0 ? Math.min(p.interest ?? 0, eps * interestCap) : 0;
  // the flipper bonus on clicks is building output, so it runs at the game's speed like the buildings do
  const perClick = ((BAL.clickBase + clickAdd + fingerBonus * BAL.speed) * clickMul * ud + clickEps * eps) * frenzy;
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
    stratCost,
    pactCost,
    pactPow,
    pactKeep,
    used,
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
  const u = UPGRADES[i]!;
  return Math.ceil(u.cost * r.upCostMul * (u.strat >= 0 ? (r.stratCost[u.strat] ?? 1) : 1));
}

/** price of Pact tier k to a player using these strategies: its price / the number of Pacts open to them */
export function pactCost(m: MatchState, r: Rates, k: number, used: number): number {
  return Math.ceil(((PACT_TIERS[pactTier(k)]?.cost ?? Infinity) * r.pactCost) / Math.max(1, openPacts(m, used)));
}

/** Pact tiers this player can see in the store: they use at least pactMinUsed strategies, the Pact spans all of
 *  them, and they have laid a share of its price. One tier of each Pact at a time, in order; cheapest first. */
export function availablePacts(m: MatchState, p: PlayerState, used = usedMask(p.ups)): number[] {
  const out: number[] = [];
  if (popcount(used) < BAL.pactMinUsed) return out;
  const open = Math.max(1, openPacts(m, used));
  for (let c = 0; c < m.pacts.length; c++) {
    const combo = m.pacts[c]!;
    if ((used & ~combo) !== 0) continue;
    for (let t = 0; t < NPT; t++) {
      const k = c * NPT + t;
      if (p.pacts.includes(k)) continue;
      if (p.made >= (PACT_TIERS[t]!.cost / open) * BAL.pactShowAt) out.push(k);
      break;
    }
  }
  out.sort((a, b) => PACT_TIERS[pactTier(a)]!.cost - PACT_TIERS[pactTier(b)]!.cost);
  return out;
}

/** buying upgrade i: how many owned Pacts it breaks, and how many dealt Pacts it closes to you */
export function pactImpact(m: MatchState, p: PlayerState, i: number): { breaks: number; closes: number } {
  const used = usedMask(p.ups);
  const u = UPGRADES[i];
  if (!u || u.strat < 0) return { breaks: 0, closes: 0 };
  const after = used | (1 << u.strat);
  if (after === used) return { breaks: 0, closes: 0 };
  const kept = pactsKept(m);
  let breaks = 0;
  if (!kept) for (const k of p.pacts) if (pactHolds(m, k, used, false) && !pactHolds(m, k, after, false)) breaks++;
  let closes = 0;
  for (const combo of m.pacts) if ((used & ~combo) === 0 && (after & ~combo) !== 0) closes++;
  return { breaks, closes };
}

/** the strategies every Pact this player holds spans (what they can still buy from without breaking one), or
 *  null when they hold none, or Pacts can't break this match */
export function pactAllowed(m: MatchState, p: PlayerState, used = usedMask(p.ups)): number | null {
  if (pactsKept(m)) return null;
  let mask: number | null = null;
  for (const k of p.pacts) {
    if (!pactHolds(m, k, used, false)) continue;
    mask = (mask ?? (1 << NS) - 1) & (m.pacts[pactCombo(k)] ?? 0);
  }
  return mask;
}

/** how many of the dealt Pacts are still open to a player who uses these strategies */
export function openPacts(m: MatchState, used: number): number {
  let n = 0;
  for (const combo of m.pacts) if ((used & ~combo) === 0) n++;
  return n;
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
