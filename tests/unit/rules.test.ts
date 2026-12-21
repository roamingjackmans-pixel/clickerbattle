import { describe, expect, it } from 'vitest';
import { newBrain, runBots } from '../../src/core/bot';
import { buildingCost, maxAffordable, meets, rates } from '../../src/core/econ';
import { apply, step } from '../../src/core/sim';
import { newMatch, type MatchState } from '../../src/core/state';
import { BAL } from '../../src/data/balance';
import { BUILDINGS } from '../../src/data/buildings';
import { describe as describeFx } from '../../src/data/effects';
import { LAWS, SHIFTS } from '../../src/data/modifiers';
import { POWERS } from '../../src/data/powers';
import { UPGRADES, UPGRADE_INDEX } from '../../src/data/upgrades';

const fresh = (laws: string[] = ['peace-accord']): MatchState => {
  const m = newMatch({ seed: 42, names: ['A', 'B'], bots: [null, null], laws });
  m.laws = laws.filter((l) => l !== 'none');
  while (m.phase === 'countdown') step(m);
  return m;
};

describe('data', () => {
  it('ids are unique and requirements point at real buildings', () => {
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    for (const u of UPGRADES) {
      if (u.req.b !== undefined) expect(BUILDINGS[u.req.b]).toBeTruthy();
      if (u.req.b2 !== undefined) expect(BUILDINGS[u.req.b2]).toBeTruthy();
      expect(describeFx(u.fx).length).toBeGreaterThan(3);
      expect(u.cost).toBeGreaterThan(0);
    }
    expect(new Set([...LAWS, ...SHIFTS].map((m) => m.id)).size).toBe(LAWS.length + SHIFTS.length);
    expect(new Set(POWERS.map((p) => p.key)).size).toBe(POWERS.length);
  });
  it('has lots of upgrades across every path', () => {
    expect(UPGRADES.length).toBeGreaterThan(100);
    expect(new Set(UPGRADES.map((u) => u.path)).size).toBe(10);
  });
  it('a match draws three of fifty Laws from different groups and queues every Shift', () => {
    expect(LAWS.length).toBe(50);
    for (let s = 1; s < 80; s++) {
      const m = newMatch({ seed: s, names: ['A', 'B'], bots: [null, null] });
      expect(m.laws.length).toBe(BAL.laws);
      const g = m.laws.map((id) => LAWS.find((l) => l.id === id)!.group);
      expect(new Set(g).size).toBe(g.length);
      expect(new Set(m.shiftQueue).size).toBe(SHIFTS.length);
    }
  });
});

describe('economy', () => {
  it('interest builds from the bank, faster with a bigger bank, up to a share of eggs/s; spending drains it', () => {
    const run = (bank: number, secs: number): { m: ReturnType<typeof fresh>; interest: number; cap: number } => {
      const m = fresh([]);
      m.laws = ['hoarders']; // builds by 0.1% of the bank per second, up to 1x eggs/s
      const p = m.players[0];
      p.owned[2] = 10;
      p.bank = p.iBank = bank;
      for (let t = 0; t < secs * 1000; t += BAL.stepMs) {
        step(m, BAL.stepMs);
        p.bank = p.iBank = bank; // hold the bank still
      }
      const r = rates(m, p);
      return { m, interest: r.interest, cap: r.eps * 1 };
    };
    const small = run(1_000, 10);
    expect(small.interest).toBeCloseTo(1_000 * 0.001 * 10, 0); // ~10 eggs/s after 10 s
    const big = run(2_000, 10);
    expect(big.interest).toBeCloseTo(small.interest * 2, 0); // twice the bank, twice as fast
    const capped = run(100_000, 10);
    expect(capped.interest).toBeCloseTo(capped.cap); // never past the cap
    const huge = run(1e9, 2);
    expect(huge.interest).toBeCloseTo(huge.cap); // a huge bank tops it out almost at once
    // spending half the bank drains a quarter of the meter (interestDrain 0.5)
    const { m } = huge;
    const p = m.players[0];
    const before = p.interest;
    p.bank = p.iBank / 2;
    step(m, BAL.stepMs);
    expect(p.interest).toBeLessThan(before * (1 - BAL.interestDrain * 0.5) + 0.001 * p.bank * (BAL.stepMs / 1000) + 1e-6);
  });
  it('prices grow by BAL.costGrowth per building and bulk prices add up', () => {
    const m = fresh([]);
    const r = rates(m, m.players[0]);
    const g = BAL.costGrowth;
    expect(buildingCost(r, 0, 0)).toBe(15);
    expect(buildingCost(r, 0, 1)).toBe(Math.ceil(15 * g));
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += 15 * g ** i;
    expect(Math.abs(buildingCost(r, 0, 0, 10) - sum)).toBeLessThan(2);
    expect(maxAffordable(r, 0, 0, sum + 1)).toBe(10);
  });
  it('tier upgrades double a building; flipper fingers count other buildings', () => {
    const m = fresh([]);
    const p = m.players[0];
    p.owned[1] = 10;
    const before = rates(m, p).each[1]!;
    p.ups.push(UPGRADE_INDEX['t-nana-0']!);
    expect(rates(m, p).each[1]).toBeCloseTo(before * 2);
    p.owned[0] = 5;
    const f0 = rates(m, p).each[0]!;
    p.ups.push(UPGRADE_INDEX['f-0']!);
    expect(rates(m, p).each[0]! - f0).toBeGreaterThan(0);
  });
  it('requirements gate upgrades', () => {
    const m = fresh([]);
    const p = m.players[0];
    expect(meets(p, { b: 0, n: 1 })).toBe(false);
    p.owned[0] = 1;
    expect(meets(p, { b: 0, n: 1 })).toBe(true);
  });
});

describe('intents', () => {
  it('clicks lay eggs and are capped per second', () => {
    const m = fresh([]);
    apply(m, 0, { k: 'click', n: 100 });
    expect(m.players[0].clicks).toBe(BAL.maxCps);
    expect(m.players[0].made).toBe(BAL.maxCps);
    for (let i = 0; i < 10; i++) step(m);
    apply(m, 0, { k: 'click', n: 3 });
    expect(m.players[0].clicks).toBe(BAL.maxCps + 3);
  });
  it('buying spends the bank but never lowers eggs laid', () => {
    const m = fresh([]);
    const p = m.players[0];
    p.bank = p.made = 1000;
    expect(apply(m, 0, { k: 'buy', b: 1, n: 1 })).toBe(true);
    expect(p.bank).toBe(900);
    expect(p.made).toBe(1000);
    expect(apply(m, 0, { k: 'buy', b: 11, n: 1 })).toBe(false);
  });
  it('powers: locked at first, cost a share of eggs laid, share a cooldown', () => {
    const m = fresh([]);
    const [a, b] = m.players;
    a.bank = a.made = 1e6;
    expect(apply(m, 0, { k: 'power', id: 'clamp' })).toBe(false);
    m.t = BAL.countdownMs + BAL.powersLockMs;
    expect(apply(m, 0, { k: 'power', id: 'clamp' })).toBe(true);
    expect(a.bank).toBeCloseTo(1e6 - 1e6 * 0.03);
    expect(apply(m, 0, { k: 'power', id: 'mud' })).toBe(false);
    // the clamp stops the rival clicking
    expect(apply(m, 1, { k: 'click', n: 1 })).toBe(false);
    for (let i = 0; i < 110; i++) step(m);
    expect(apply(m, 1, { k: 'click', n: 1 })).toBe(true);
    void b;
  });
  it('Burrow Down blocks the next power; Egg Heist moves eggs', () => {
    const m = fresh([]);
    m.t = BAL.countdownMs + BAL.powersLockMs;
    const [a, b] = m.players;
    a.bank = a.made = 1e6;
    b.bank = b.made = 1e6;
    b.eps = 1e5;
    expect(apply(m, 1, { k: 'power', id: 'shield' })).toBe(true);
    expect(apply(m, 0, { k: 'power', id: 'shutters' })).toBe(true);
    expect(b.hits.length).toBe(0);
    m.t += BAL.powerCooldownMs;
    const before = b.bank;
    expect(apply(m, 0, { k: 'power', id: 'heist' })).toBe(true);
    expect(b.bank).toBeLessThan(before);
    expect(a.made).toBeGreaterThan(1e6);
  });
  it('Fog Bank hides golden eggs but they still come and can be caught', () => {
    const m = fresh([]);
    m.t = BAL.countdownMs + BAL.powersLockMs;
    const [a, b] = m.players;
    a.bank = a.made = 1e6;
    b.nextGold = m.t + 1;
    expect(apply(m, 0, { k: 'power', id: 'fog' })).toBe(true);
    expect(rates(m, b).fog).toBe(true);
    for (let i = 0; i < 5 && !b.gold; i++) step(m);
    expect(b.gold).toBeTruthy();
    expect(apply(m, 1, { k: 'gold', id: b.gold!.id })).toBe(true);
    expect(b.golds).toBe(1);
  });
  it('the underdog bonus: at or under 10% of the rival, everything x1.3 until past it', () => {
    const m = fresh([]);
    const [a, b] = m.players;
    a.owned[0] = 10;
    b.owned[0] = 10;
    const base = rates(m, b);
    a.made = 1e6;
    b.made = 1e3;
    const ev: { kind: string; p: number; n?: number }[] = [];
    step(m, BAL.stepMs, ev as never);
    expect(b.underdog).toBe(true);
    expect(a.underdog).toBe(false);
    expect(ev.some((e) => e.kind === 'underdog' && e.p === 1 && e.n === 1)).toBe(true);
    const r = rates(m, b);
    expect(r.eps).toBeCloseTo(base.eps * BAL.underdogX);
    expect(r.perClick).toBeCloseTo(base.perClick * BAL.underdogX);
    b.made = a.made * BAL.underdogPct * 0.99;
    step(m);
    expect(b.underdog).toBe(true);
    b.made = a.made * BAL.underdogPct * 1.1;
    step(m);
    expect(b.underdog).toBe(false);
    // not at the very start, before the leader has laid much
    const m2 = fresh([]);
    m2.players[0].made = 500;
    step(m2);
    expect(m2.players[1].underdog).toBe(false);
  });
  it('a Shift arrives every five minutes', () => {
    const m = fresh([]);
    expect(m.shift).toBe(null);
    while (m.t < BAL.countdownMs + BAL.shiftEveryMs) step(m);
    expect(m.shift).toBeTruthy();
  });
  it('the first to the target wins', () => {
    const m = fresh([]);
    m.players[1].made = m.target - 0.01;
    m.players[1].owned[0] = 10;
    step(m);
    expect(m.phase).toBe('over');
    expect(m.winner).toBe(1);
  });
});

describe('whole matches', () => {
  it('are deterministic and stay plain JSON', () => {
    const run = (): MatchState => {
      const m = newMatch({ seed: 9, names: ['A', 'B'], bots: ['normal', 'hard'] });
      return runBots(m, [newBrain('normal', 1), newBrain('hard', 2)], 8 * 60_000);
    };
    const a = run();
    const b = run();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
  it('every Law can be won', () => {
    for (const l of LAWS) {
      const m = newMatch({ seed: 3, names: ['A', 'B'], bots: ['normal', 'normal'], laws: [l.id] });
      runBots(m, [newBrain('normal', 1), newBrain('normal', 2)], 70 * 60_000);
      expect(m.phase, l.id).toBe('over');
    }
  }, 60_000);
});

describe('hostile input', () => {
  it('a power id that names an Object property does nothing', () => {
    const m = fresh([]);
    m.t = BAL.countdownMs + BAL.powersLockMs;
    const p = m.players[1];
    p.bank = p.made = 50;
    for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) expect(apply(m, 1, { k: 'power', id })).toBe(false);
    expect(p.bank).toBe(50);
    expect(apply(m, 1, { k: 'buy', b: 11, n: 100 })).toBe(false);
  });
});
