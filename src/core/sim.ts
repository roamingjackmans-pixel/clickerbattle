// The rules: one fixed step at a time, and every player action as an intent. Only the host (or the local game
// against a bot) runs these; a guest only sends intents.
import { BAL } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { LAW_INDEX, SHIFT_INDEX } from '../data/modifiers';
import { HEIST_EPS_SECS, HEIST_PCT, POWER_INDEX } from '../data/powers';
import { PACT_TIERS, pactTier } from '../data/pacts';
import { UPGRADES } from '../data/upgrades';
import { availablePacts, buildingCost, maxAffordable, meets, openPacts, pactCost, pactImpact, powerCost, rates, upgradeCost, usedMask } from './econ';
import { fmt } from './format';
import { rand } from './rng';
import type { MatchState, PlayerState } from './state';

export type Intent =
  | { k: 'click'; n: number }
  | { k: 'buy'; b: number; n: number }
  | { k: 'up'; i: number }
  /** buy a Pact tier (index into PlayerState.pacts space: combo * NPT + tier) */
  | { k: 'pact'; i: number }
  | { k: 'gold'; id: number }
  | { k: 'power'; id: string }
  | { k: 'forfeit' };

/** what happened, for sounds, floaters and banners on whichever screen shows it */
export interface Event {
  p: number;
  kind: 'click' | 'buy' | 'up' | 'pact' | 'broke' | 'gold' | 'power' | 'hit' | 'blocked' | 'shift' | 'finish' | 'denied' | 'underdog';
  text?: string;
  n?: number;
  id?: string;
}

const LOG_MAX = 30;

export function log(m: MatchState, p: number, msg: string): void {
  m.log.push({ t: m.t, p, msg });
  if (m.log.length > LOG_MAX) m.log.splice(0, m.log.length - LOG_MAX);
}

export function playing(m: MatchState): boolean {
  return m.phase === 'play';
}

export function powersOpenAt(): number {
  return BAL.countdownMs + BAL.powersLockMs;
}

function gain(p: PlayerState, n: number): void {
  p.bank += n;
  p.made += n;
}

/** advance the match by one fixed step */
export function step(m: MatchState, dt = BAL.stepMs, events?: Event[]): void {
  if (m.phase === 'over') return;
  m.t += dt;
  if (m.phase === 'countdown') {
    if (m.t >= BAL.countdownMs) m.phase = 'play';
    else return;
  }
  // Shifts
  if (m.t >= m.nextShiftAt) {
    const id = m.shiftQueue.shift() ?? null;
    if (id) {
      m.shift = id;
      log(m, -1, `New Shift: ${SHIFT_INDEX[id]?.name}`);
      events?.push({ p: -1, kind: 'shift', id });
    }
    m.nextShiftAt += BAL.shiftEveryMs;
  }
  // Underdog bonus: on at or below underdogPct of the rival's eggs laid, off once past it
  for (let i = 0; i < 2; i++) {
    const p = m.players[i]!;
    const o = m.players[1 - i]!;
    const ud = o.made >= BAL.underdogMin && p.made <= o.made * BAL.underdogPct;
    if (ud !== !!p.underdog) {
      p.underdog = ud;
      if (ud) log(m, i, `${p.name} gets the underdog bonus.`);
      events?.push({ p: i, kind: 'underdog', n: ud ? 1 : 0 });
    }
  }
  const sec = dt / 1000;
  for (let i = 0; i < 2; i++) {
    const p = m.players[i]!;
    const r = rates(m, p);
    // bank interest: spending a share of the bank since last step drains interestDrain × that share of the meter; then it builds
    // by rate × bank per second, up to cap × eps
    let interest = 0;
    if (r.interestRate > 0) {
      const before = p.iBank ?? 0;
      let meter = p.interest ?? 0;
      if (before > 0 && p.bank < before) meter *= 1 - BAL.interestDrain * (1 - Math.max(0, p.bank) / before);
      meter = Math.min(meter + r.interestRate * Math.max(0, p.bank) * sec, r.eps * r.interestCap);
      p.interest = meter;
      interest = meter;
    }
    gain(p, (r.eps + interest) * sec);
    p.iBank = p.bank;
    p.eps = r.eps + interest;
    p.perClick = r.perClick;
    // golden eggs
    // Fog Bank hides golden eggs on screen; they still come and can still be caught
    if (p.gold && (m.t > p.gold.until || r.noGold)) p.gold = null;
    if (!p.gold && m.t >= p.nextGold) {
      if (!r.noGold) {
        p.gold = { id: m.goldSeq++, x: 0.15 + rand(p) * 0.7, y: 0.15 + rand(p) * 0.6, until: m.t + BAL.goldStayMs * r.goldStay };
      }
      p.nextGold = m.t + (BAL.goldMinMs + rand(p) * (BAL.goldMaxMs - BAL.goldMinMs)) * r.goldFreq;
    }
    if (p.buffs.length) p.buffs = p.buffs.filter((b) => b.until > m.t);
    if (p.hits.length) p.hits = p.hits.filter((h) => h.until > m.t);
  }
  checkFinish(m, events);
}

function checkFinish(m: MatchState, events?: Event[]): void {
  if (m.phase === 'over') return;
  const done = [0, 1].filter((i) => m.players[i]!.made >= m.target);
  if (!done.length) return;
  for (const i of done) m.players[i]!.doneAt ??= m.t;
  const w = done.length === 2 ? (m.players[0].made >= m.players[1].made ? 0 : 1) : done[0]!;
  m.winner = w;
  m.phase = 'over';
  log(m, w, `${m.players[w]!.name} laid one trillion eggs!`);
  events?.push({ p: w, kind: 'finish' });
}

const deny = (events: Event[] | undefined, p: number, text: string): false => {
  events?.push({ p, kind: 'denied', text });
  return false;
};

/** apply one player's action; returns whether it did anything */
export function apply(m: MatchState, pi: number, it: Intent, events?: Event[]): boolean {
  const p = m.players[pi];
  if (!p) return false;
  if (it.k === 'forfeit') {
    if (m.phase === 'over') return false;
    m.winner = 1 - pi;
    m.phase = 'over';
    m.endNote = `${p.name} gave up.`;
    log(m, pi, `${p.name} gave up.`);
    return true;
  }
  if (m.phase !== 'play') return false;
  const r = rates(m, p);
  switch (it.k) {
    case 'click': {
      if (r.noClick) return deny(events, pi, 'Your bill is clamped!');
      if (m.t - p.cpsT >= 1000) {
        p.cpsT = m.t;
        p.cpsN = 0;
      }
      const n = Math.max(0, Math.min(Math.floor(it.n), BAL.maxCps - p.cpsN));
      if (!n) return false;
      p.cpsN += n;
      p.clicks += n;
      const got = r.perClick * n;
      p.clickMade += got;
      gain(p, got);
      events?.push({ p: pi, kind: 'click', n: got });
      checkFinish(m, events);
      return true;
    }
    case 'buy': {
      const b = it.b | 0;
      if (b < 0 || b >= BUILDINGS.length) return false;
      if (r.noBuy) return deny(events, pi, 'Shutters are down!');
      const n = it.n < 0 ? maxAffordable(r, b, p.owned[b]!, p.bank) : Math.max(1, Math.min(1000, it.n | 0));
      if (n <= 0) return false;
      const cost = buildingCost(r, b, p.owned[b]!, n);
      if (cost > p.bank) return false;
      p.bank -= cost;
      p.owned[b] = p.owned[b]! + n;
      events?.push({ p: pi, kind: 'buy', n, id: BUILDINGS[b]!.id });
      return true;
    }
    case 'up': {
      const i = it.i | 0;
      const u = UPGRADES[i];
      if (!u || p.ups.includes(i)) return false;
      if (r.noBuy) return deny(events, pi, 'Shutters are down!');
      if (!meets(p, u.req)) return false;
      const cost = upgradeCost(r, i);
      if (cost > p.bank) return false;
      const hit = pactImpact(m, p, i);
      p.bank -= cost;
      p.ups.push(i);
      events?.push({ p: pi, kind: 'up', id: u.id, text: u.name });
      if (hit.breaks) {
        log(m, pi, `${p.name} broke ${hit.breaks} Pact${hit.breaks > 1 ? 's' : ''}`);
        events?.push({ p: pi, kind: 'broke', n: hit.breaks, text: u.name });
      }
      return true;
    }
    case 'pact': {
      const k = it.i | 0;
      const d = PACT_TIERS[pactTier(k)];
      if (!d || k < 0 || p.pacts.includes(k)) return false;
      if (r.noBuy) return deny(events, pi, 'Shutters are down!');
      if (!availablePacts(m, p).includes(k)) return false;
      const used = usedMask(p.ups);
      const cost = pactCost(m, r, k, used);
      if (cost > p.bank) return false;
      p.bank -= cost;
      p.pacts.push(k);
      // its price and pay are fixed by how many Pacts were open when it was bought
      (p.pactOpen ??= []).push(openPacts(m, used));
      log(m, pi, `${p.name} sealed ${d.name}`);
      events?.push({ p: pi, kind: 'pact', n: k, text: d.name });
      return true;
    }
    case 'gold': {
      const g = p.gold;
      if (!g || g.id !== it.id || m.t > g.until) return false;
      p.gold = null;
      p.golds++;
      claimGold(m, pi, events);
      return true;
    }
    case 'power':
      return usePower(m, pi, it.id, events);
  }
}

function claimGold(m: MatchState, pi: number, events?: Event[]): void {
  const p = m.players[pi]!;
  const r = rates(m, p);
  const w = BAL.goldWeights;
  let roll = rand(p) * (w[0] + w[1] + w[2] + w[3]);
  let kind = 0;
  while (kind < 3 && roll >= w[kind]!) roll -= w[kind++]!;
  let text = '';
  if (kind === 0) {
    const got = Math.min(p.bank * BAL.luckyBankPct, r.eps * BAL.luckyEpsSecs) * r.goldPow + 13;
    gain(p, got);
    text = `Lucky! +${fmt(got, 'short')}`;
    events?.push({ p: pi, kind: 'gold', text: 'Lucky!', n: got });
  } else if (kind === 1) {
    p.buffs.push({ kind: 'rush', until: m.t + BAL.rushMs * r.goldDur, x: BAL.rushX * r.goldPow });
    text = 'Egg Rush!';
    events?.push({ p: pi, kind: 'gold', text: `Egg Rush! Buildings ×${Math.round(BAL.rushX * r.goldPow * 10) / 10}` });
  } else if (kind === 2) {
    p.buffs.push({ kind: 'frenzy', until: m.t + BAL.frenzyMs * r.goldDur, x: BAL.frenzyX * r.goldPow });
    text = 'Click Frenzy!';
    events?.push({ p: pi, kind: 'gold', text: `Click Frenzy! Clicks ×${Math.round(BAL.frenzyX * r.goldPow)}` });
  } else {
    let b = 0;
    for (let i = 1; i < p.owned.length; i++) if (p.owned[i]! >= p.owned[b]!) b = i;
    const x = 1 + BAL.boomPctPer * p.owned[b]! * r.goldPow;
    p.buffs.push({ kind: 'boom', until: m.t + BAL.boomMs * r.goldDur, x, b });
    text = `${BUILDINGS[b]!.plural} Boom!`;
    events?.push({ p: pi, kind: 'gold', text: `${BUILDINGS[b]!.plural} Boom! ×${Math.round(x * 10) / 10}` });
  }
  log(m, pi, `${p.name}: golden egg, ${text}`);
}

/** why this player cannot use a power right now ('' = they can) */
export function powerBlock(m: MatchState, pi: number, id: string, rr?: ReturnType<typeof rates>): string {
  const p = m.players[pi]!;
  const d = POWER_INDEX[id];
  if (!d) return 'Unknown power';
  if (m.phase !== 'play') return 'Not now';
  if (m.t < powersOpenAt()) return 'Powers unlock soon';
  const r = rr ?? rates(m, p);
  if (r.noPowers) return 'Truce: no powers';
  if (r.jammed) return 'Jammed';
  if (m.t < p.powerReadyAt) return 'Cooling down';
  if (powerCost(m, p, r, id) > p.bank) return 'Not enough eggs';
  return '';
}

function usePower(m: MatchState, pi: number, id: string, events?: Event[]): boolean {
  const why = powerBlock(m, pi, id);
  if (why) return deny(events, pi, why);
  const d = POWER_INDEX[id]!;
  const p = m.players[pi]!;
  const r = rates(m, p);
  p.bank -= powerCost(m, p, r, id);
  p.powerReadyAt = m.t + BAL.powerCooldownMs * r.powCd;
  p.powersUsed++;
  const ti = 1 - pi;
  const tp = m.players[ti]!;
  if (d.kind === 'shield') {
    p.shieldUntil = m.t + d.ms * r.powDur;
    log(m, pi, `${p.name} burrowed down (shield up).`);
    events?.push({ p: pi, kind: 'power', id });
    return true;
  }
  if (tp.shieldUntil > m.t) {
    tp.shieldUntil = 0;
    log(m, pi, `${p.name}'s ${d.name} bounced off ${tp.name}'s burrow!`);
    events?.push({ p: ti, kind: 'blocked', id });
    events?.push({ p: pi, kind: 'power', id, text: 'Blocked!' });
    return true;
  }
  const tr = rates(m, tp);
  if (d.kind === 'heist') {
    const amt = Math.max(0, Math.min(tp.bank * HEIST_PCT, tp.eps * HEIST_EPS_SECS) * tr.armor);
    tp.bank -= amt;
    gain(p, amt);
    log(m, pi, `${p.name} stole ${fmt(amt, 'short')} eggs from ${tp.name}!`);
    events?.push({ p: ti, kind: 'hit', id, n: amt });
    events?.push({ p: pi, kind: 'power', id, n: amt });
    checkFinish(m, events);
    return true;
  }
  tp.hits.push({ power: id, until: m.t + d.ms * r.powDur * tr.armor, from: pi });
  log(m, pi, `${p.name} used ${d.name} on ${tp.name}.`);
  events?.push({ p: ti, kind: 'hit', id });
  events?.push({ p: pi, kind: 'power', id });
  return true;
}

/** names of the Laws and the Shift, for logs and tests */
export function modNames(m: MatchState): string[] {
  return [...m.laws.map((id) => LAW_INDEX[id]?.name ?? id), ...(m.shift ? [SHIFT_INDEX[m.shift]?.name ?? m.shift] : [])];
}
