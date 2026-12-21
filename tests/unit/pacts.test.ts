// Strategies and Pacts: what you see, what you pay, what breaks.
import { describe, expect, it } from 'vitest';
import { choosePlan, newBrain, runBots, SKILL } from '../../src/core/bot';
import { availablePacts, pactAllowed, pactHolds, pactImpact, pactTierX, pactX, popcount, rates, usedMask } from '../../src/core/econ';
import { apply, step } from '../../src/core/sim';
import { dealPacts, newMatch, type MatchState } from '../../src/core/state';
import { cleanIntent } from '../../src/game/session';
import { BAL } from '../../src/data/balance';
import { LAWS } from '../../src/data/modifiers';
import { NPT, PACT_TIERS, pactCombo } from '../../src/data/pacts';
import { NS, STRATEGIES } from '../../src/data/strategies';
import { UPGRADES, UPGRADE_INDEX } from '../../src/data/upgrades';

const TAP = 0;
const fresh = (): MatchState => {
  const m = newMatch({ seed: 42, names: ['A', 'B'], bots: [null, null], laws: ['peace-accord'] });
  m.laws = [];
  while (m.phase === 'countdown') step(m);
  return m;
};
/** a Pact with Tap Army in it and one without, for a hand-made deal */
const deal = (m: MatchState): void => {
  m.pacts = [0b0001111, 0b1111000, 0b0110011];
};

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

describe('dealing Pacts', () => {
  it('deals distinct four-strategy Pacts, and Laws change the count and size', () => {
    for (let s = 1; s < 40; s++) {
      const ps = dealPacts({ rng: s }, []);
      expect(ps.length).toBe(BAL.pactCombos);
      expect(new Set(ps).size).toBe(ps.length);
      for (const c of ps) expect(popcount(c)).toBe(BAL.pactSize);
    }
    expect(dealPacts({ rng: 5 }, ['grand-coalition']).every((c) => popcount(c) === 5)).toBe(true);
    const tight = dealPacts({ rng: 5 }, ['tight-knit']);
    expect(tight.length).toBe(BAL.pactCombos + 2);
    expect(tight.every((c) => popcount(c) === 3)).toBe(true);
    expect(dealPacts({ rng: 5 }, ['cold-war']).length).toBe(BAL.pactCombos - 2);
  });
});

describe('Pacts in play', () => {
  it('only show once you use a strategy they span, and have laid enough', () => {
    const m = fresh();
    deal(m);
    const p = m.players[0];
    p.made = 1e6;
    expect(availablePacts(m, p)).toEqual([]);
    p.ups.push(UPGRADE_INDEX['c-0']!); // Tap Army
    const ks = availablePacts(m, p);
    // Pacts 0 and 2 span Tap Army; Pact 1 does not
    expect(ks.sort()).toEqual([0 * NPT, 2 * NPT]);
    p.made = 0;
    expect(availablePacts(m, p)).toEqual([]);
  });
  it('a shared building upgrade never closes or breaks a Pact', () => {
    const m = fresh();
    deal(m);
    const p = m.players[0];
    p.ups.push(UPGRADE_INDEX['c-0']!);
    p.pacts.push(0);
    expect(pactImpact(m, p, UPGRADE_INDEX['t-flipper-0']!)).toEqual({ breaks: 0, closes: 0 });
  });
  it('can be bought, pay more the more of their strategies you use, and break outside them', () => {
    const m = fresh();
    deal(m);
    const p = m.players[0];
    p.ups.push(UPGRADE_INDEX['c-0']!); // Tap Army only
    p.made = p.bank = 1e7;
    const before = rates(m, p).eps + 1;
    p.owned[1] = 10;
    const eps0 = rates(m, p).eps;
    expect(apply(m, 0, { k: 'pact', i: 0 })).toBe(true);
    expect(p.pacts).toEqual([0]);
    const x1 = pactX(m, 0, usedMask(p.ups));
    expect(x1).toBeGreaterThan(1);
    expect(x1).toBeLessThan(PACT_TIERS[0]!.x);
    expect(rates(m, p).eps).toBeCloseTo(eps0 * x1);
    // a second strategy inside the Pact (Nana Network) raises it
    p.ups.push(UPGRADE_INDEX['n-needles']!);
    expect(pactX(m, 0, usedMask(p.ups))).toBeGreaterThan(x1);
    // buying outside it (Saboteur) breaks it, and says so
    const sab = UPGRADES.findIndex((u) => u.strat === 4);
    expect(pactImpact(m, p, sab).breaks).toBe(1);
    const ev: { kind: string }[] = [];
    p.made = 1e9;
    p.bank = 1e9;
    p.ups.push(sab);
    expect(pactHolds(m, 0, usedMask(p.ups))).toBe(false);
    expect(pactX(m, 0, usedMask(p.ups))).toBe(1);
    void ev;
    void before;
  });
  it('fewer of its strategies: tier I pays about that share, the top tiers much less', () => {
    // all four: the full bonus at every tier
    for (let t = 0; t < PACT_TIERS.length; t++) expect(pactTierX(t, 1)).toBeCloseTo(PACT_TIERS[t]!.x);
    // two of four: tier I about half the bonus, tier VI far below half
    expect(pactTierX(0, 0.5)).toBeCloseTo(Math.sqrt(1.2));
    expect(pactTierX(5, 0.5) - 1).toBeLessThan((PACT_TIERS[5]!.x - 1) * 0.4);
    // the share of the full bonus shrinks tier by tier
    for (const s of [0.25, 0.5, 0.75])
      for (let t = 1; t < PACT_TIERS.length; t++) {
        const ratio = (q: number): number => Math.log(pactTierX(q, s)) / Math.log(PACT_TIERS[q]!.x);
        expect(ratio(t)).toBeLessThanOrEqual(ratio(t - 1) + 1e-9);
      }
  });
  it('the strategies you can still use are the ones every Pact you hold spans', () => {
    const m = fresh();
    deal(m); // Pacts 0b0001111, 0b1111000, 0b0110011
    const p = m.players[0];
    p.ups.push(UPGRADE_INDEX['c-0']!, UPGRADE_INDEX['n-needles']!); // Tap Army + Nana Network
    expect(pactAllowed(m, p)).toBeNull();
    p.pacts.push(0);
    expect(pactAllowed(m, p)).toBe(0b0001111);
    p.pacts.push(2 * NPT);
    expect(pactAllowed(m, p)).toBe(0b0000011); // only Tap Army and Nana Network are in both
    m.laws = ['ironclad'];
    expect(pactAllowed(m, p)).toBeNull();
  });
  it('Ironclad Contracts keep broken Pacts working', () => {
    const m = fresh();
    deal(m);
    m.laws = ['ironclad'];
    const p = m.players[0];
    p.ups.push(UPGRADE_INDEX['c-0']!, UPGRADES.findIndex((u) => u.strat === 4));
    p.pacts.push(0);
    expect(pactHolds(m, 0, usedMask(p.ups))).toBe(true);
  });
  it('a hidden or bogus Pact cannot be bought', () => {
    const m = fresh();
    deal(m);
    const p = m.players[0];
    p.made = p.bank = 1e12;
    expect(apply(m, 0, { k: 'pact', i: 0 })).toBe(false); // no strategy yet
    p.ups.push(UPGRADE_INDEX['c-0']!);
    expect(apply(m, 0, { k: 'pact', i: NPT })).toBe(false); // Pact 1 has no Tap Army
    expect(apply(m, 0, { k: 'pact', i: 1 })).toBe(false); // tier II before tier I
    expect(apply(m, 0, { k: 'pact', i: -1 })).toBe(false);
    expect(apply(m, 0, { k: 'pact', i: 9999 })).toBe(false);
    expect(cleanIntent({ k: 'pact', i: '3' })).toEqual({ k: 'pact', i: 0 });
    expect(cleanIntent({ k: 'pact', i: 3 })).toEqual({ k: 'pact', i: 3 });
  });
});

describe('bots and Pacts', () => {
  it('plan 2-4 strategies inside a dealt Pact, stick to them, and buy only Pacts their whole plan fits in', () => {
    let pactsBought = 0;
    for (let s = 1; s <= 6; s++) {
      const m = newMatch({ seed: s * 13, names: ['A', 'B'], bots: ['hard', 'hard'] });
      const b = newBrain('hard', s);
      const plan = choosePlan(m, b, SKILL.hard);
      expect(plan).not.toBeNull();
      expect(popcount(plan!)).toBeGreaterThanOrEqual(2);
      expect(popcount(plan!)).toBeLessThanOrEqual(4);
      expect(m.pacts.some((c) => (plan! & ~c) === 0)).toBe(true);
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
