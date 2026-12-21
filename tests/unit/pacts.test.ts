// Strategies and Pacts: what you see, what you pay, what breaks.
import { describe, expect, it } from 'vitest';
import { choosePlan, newBrain, runBots, SKILL } from '../../src/core/bot';
import { availablePacts, openPacts, pactAllowed, pactCost, pactHolds, pactImpact, pactTierX, popcount, rates, usedMask } from '../../src/core/econ';
import { apply, step } from '../../src/core/sim';
import { allPacts, newMatch, type MatchState } from '../../src/core/state';
import { cleanIntent } from '../../src/game/session';
import { BAL } from '../../src/data/balance';
import { LAWS } from '../../src/data/modifiers';
import { NPT, PACT_TIERS, pactCombo } from '../../src/data/pacts';
import { NS, STRATEGIES } from '../../src/data/strategies';
import { UPGRADES, UPGRADE_INDEX } from '../../src/data/upgrades';

const fresh = (): MatchState => {
  const m = newMatch({ seed: 42, names: ['A', 'B'], bots: [null, null], laws: ['peace-accord'] });
  m.laws = [];
  while (m.phase === 'countdown') step(m);
  return m;
};
const ofStrat = (st: number): number => UPGRADES.findIndex((u) => u.strat === st);
const TAP = UPGRADE_INDEX['c-0']!;
const NANA = UPGRADE_INDEX['n-needles']!;

describe('strategies', () => {
  it('every specialty upgrade has one of seven strategies; building tiers are shared', () => {
    expect(NS).toBe(7);
    for (const u of UPGRADES) {
      if (u.path === 'tier') expect(u.strat).toBe(-1);
      else expect(u.strat >= 0 && u.strat < NS, u.id).toBe(true);
    }
    for (let st = 0; st < NS; st++) expect(UPGRADES.filter((u) => u.strat === st).length, STRATEGIES[st]!.name).toBeGreaterThanOrEqual(7);
  });
  it('every Law names real strategies', () => {
    for (const l of LAWS) {
      for (const st of [...(l.favors ?? []), ...(l.avoid ?? [])]) expect(st >= 0 && st < NS, l.id).toBe(true);
      for (const e of l.fx) if (e.k === 'stratCost') expect(e.s >= 0 && e.s < NS, l.id).toBe(true);
    }
  });
});

describe('every Pact, every match', () => {
  it('all 35 sets of four strategies, the same every match; size Laws change the size', () => {
    const ps = allPacts([]);
    expect(ps.length).toBe(35);
    expect(new Set(ps).size).toBe(35);
    for (const c of ps) expect(popcount(c)).toBe(BAL.pactSize);
    for (let s = 1; s < 10; s++) expect(newMatch({ seed: s, names: ['A', 'B'], bots: [null, null], laws: ['peace-accord'] }).pacts).toEqual(ps);
    const big = allPacts(['grand-coalition']);
    expect(big.length).toBe(21);
    expect(big.every((c) => popcount(c) === 5)).toBe(true);
    const tight = allPacts(['tight-knit']);
    expect(tight.length).toBe(35);
    expect(tight.every((c) => popcount(c) === 3)).toBe(true);
  });
  it('any two to four strategies always share Pacts: 10, 4 or 1 of them', () => {
    expect(openPacts(fresh(), 0b0010001)).toBe(10); // Tap Army + Saboteur
    expect(openPacts(fresh(), 0b0010011)).toBe(4);
    expect(openPacts(fresh(), 0b0110011)).toBe(1);
    expect(openPacts(fresh(), 0b0111011)).toBe(0);
  });
});

describe('Pacts in play', () => {
  it('only show once you use two strategies they span, and have laid enough', () => {
    const m = fresh();
    const p = m.players[0];
    p.made = 1e6;
    expect(availablePacts(m, p)).toEqual([]);
    p.ups.push(TAP);
    expect(availablePacts(m, p)).toEqual([]);
    p.ups.push(NANA);
    const ks = availablePacts(m, p);
    expect(ks.length).toBe(10);
    for (const k of ks) expect(m.pacts[pactCombo(k)]! & 0b11).toBe(0b11);
    p.made = 0;
    expect(availablePacts(m, p)).toEqual([]);
  });
  it('a shared building upgrade never closes or breaks a Pact', () => {
    const m = fresh();
    const p = m.players[0];
    p.ups.push(TAP, NANA);
    p.pacts.push(0);
    p.pactOpen.push(10);
    expect(pactImpact(m, p, UPGRADE_INDEX['t-flipper-0']!)).toEqual({ breaks: 0, closes: 0 });
  });
  it('price and pay split by how many are open, fixed when bought; buying outside breaks it', () => {
    const m = fresh();
    const p = m.players[0];
    p.ups.push(TAP, NANA); // 10 Pacts open
    p.made = p.bank = 1e7;
    p.owned[1] = 10;
    const used = usedMask(p.ups);
    const r = rates(m, p);
    expect(pactCost(m, r, 0, used)).toBe(Math.ceil(PACT_TIERS[0]!.cost / 10));
    const eps0 = r.eps;
    const bank0 = p.bank;
    expect(apply(m, 0, { k: 'pact', i: 0 })).toBe(true);
    expect(bank0 - p.bank).toBe(Math.ceil(PACT_TIERS[0]!.cost / 10));
    expect(p.pacts).toEqual([0]);
    expect(p.pactOpen).toEqual([10]);
    const x1 = pactTierX(0, 10);
    expect(rates(m, p).eps).toBeCloseTo(eps0 * x1);
    // a third strategy inside it (Gold Rush): it keeps paying what it was bought at; new ones cost a quarter
    p.ups.push(ofStrat(2));
    expect(openPacts(m, usedMask(p.ups))).toBe(4);
    expect(rates(m, p).eps).toBeCloseTo(eps0 * x1);
    expect(pactCost(m, rates(m, p), 1, usedMask(p.ups))).toBe(Math.ceil(PACT_TIERS[1]!.cost / 4));
    // buying outside it (Saboteur) breaks it, and says so
    const sab = ofStrat(4);
    expect(pactImpact(m, p, sab).breaks).toBe(1);
    p.ups.push(sab);
    expect(pactHolds(m, 0, usedMask(p.ups))).toBe(false);
    expect(rates(m, p).eps).toBeCloseTo(eps0);
  });
  it('fewer strategies: all the open Pacts of a tier together pay at most one full Pact, less at the top tiers', () => {
    const total = (t: number, open: number): number => pactTierX(t, open) ** open;
    for (const open of [4, 10]) {
      expect(total(0, open)).toBeCloseTo(PACT_TIERS[0]!.x); // tier I: the same as one full Pact
      for (let t = 1; t < PACT_TIERS.length; t++) {
        expect(total(t, open)).toBeLessThan(PACT_TIERS[t]!.x);
        // the share of the full bonus shrinks tier by tier
        expect(Math.log(total(t, open)) / Math.log(PACT_TIERS[t]!.x)).toBeLessThan(Math.log(total(t - 1, open)) / Math.log(PACT_TIERS[t - 1]!.x) + 1e-9);
      }
    }
    // tier VI: about +60% against +80%
    expect(total(5, 10)).toBeGreaterThan(1.55);
    expect(total(5, 10)).toBeLessThan(1.65);
    expect(pactTierX(5, 1)).toBeCloseTo(1.8);
  });
  it('the strategies you can still use are the ones every Pact you hold spans', () => {
    const m = fresh();
    const p = m.players[0];
    p.ups.push(TAP, NANA);
    expect(pactAllowed(m, p)).toBeNull();
    const a = m.pacts.findIndex((c) => c === 0b0001111);
    const b = m.pacts.findIndex((c) => c === 0b0110011);
    p.pacts.push(a * NPT);
    p.pactOpen.push(10);
    expect(pactAllowed(m, p)).toBe(0b0001111);
    p.pacts.push(b * NPT);
    p.pactOpen.push(10);
    expect(pactAllowed(m, p)).toBe(0b0000011); // only Tap Army and Nana Network are in both
    m.laws = ['ironclad'];
    expect(pactAllowed(m, p)).toBeNull();
  });
  it('Ironclad Contracts keep broken Pacts working', () => {
    const m = fresh();
    m.laws = ['ironclad'];
    const p = m.players[0];
    p.ups.push(TAP, NANA, ofStrat(4), ofStrat(5), ofStrat(6));
    p.pacts.push(0);
    p.pactOpen.push(10);
    expect(pactHolds(m, 0, usedMask(p.ups))).toBe(true);
  });
  it('a hidden or bogus Pact cannot be bought', () => {
    const m = fresh();
    const p = m.players[0];
    p.made = p.bank = 1e12;
    expect(apply(m, 0, { k: 'pact', i: 0 })).toBe(false); // no strategy yet
    p.ups.push(TAP);
    expect(apply(m, 0, { k: 'pact', i: 0 })).toBe(false); // one strategy: none open yet
    p.ups.push(NANA);
    const noTap = m.pacts.findIndex((c) => !(c & 1));
    expect(apply(m, 0, { k: 'pact', i: noTap * NPT })).toBe(false); // has no Tap Army
    expect(apply(m, 0, { k: 'pact', i: 1 })).toBe(false); // tier II before tier I
    expect(apply(m, 0, { k: 'pact', i: -1 })).toBe(false);
    expect(apply(m, 0, { k: 'pact', i: 9999 })).toBe(false);
    expect(apply(m, 0, { k: 'pact', i: 0 })).toBe(true);
    expect(cleanIntent({ k: 'pact', i: '3' })).toEqual({ k: 'pact', i: 0 });
    expect(cleanIntent({ k: 'pact', i: 3 })).toEqual({ k: 'pact', i: 3 });
  });
});

describe('bots and Pacts', () => {
  it('plan 2-4 strategies, stick to them, and buy only Pacts their whole plan fits in', () => {
    let pactsBought = 0;
    for (let s = 1; s <= 6; s++) {
      const m = newMatch({ seed: s * 13, names: ['A', 'B'], bots: ['hard', 'hard'] });
      const b = newBrain('hard', s);
      const plan = choosePlan(m, b, SKILL.hard);
      expect(plan).not.toBeNull();
      expect(popcount(plan!)).toBeGreaterThanOrEqual(2);
      expect(popcount(plan!)).toBeLessThanOrEqual(4);
      const brains: [typeof b, typeof b] = [newBrain('hard', s), newBrain('hard', s + 1)];
      runBots(m, brains, 12 * 60_000);
      const p = m.players[0];
      expect((usedMask(p.ups) & ~brains[0].plan!) === 0).toBe(true);
      pactsBought += p.pacts.length;
      for (const k of p.pacts) expect((brains[0].plan! & ~m.pacts[pactCombo(k)]!) === 0).toBe(true);
    }
    expect(pactsBought).toBeGreaterThan(0);
  });
});
