// Every upgrade, grouped into paths. The order of UPGRADES is stable: matches store bought upgrades by index.
// Append new upgrades at the end of their generator's output only if no match in progress depends on the order
// (matches are short and never saved across versions, so reordering is safe between deploys).
import { TIER_AT, TIER_COST, TIER_NAMES } from './balance';
import { BUILDINGS } from './buildings';
import type { Effect } from './effects';

export type Path = 'tier' | 'click' | 'flipper' | 'nana' | 'gold' | 'bank' | 'synergy' | 'global' | 'spur' | 'thrift';

export const PATH_NAMES: Record<Path, string> = {
  tier: 'Building',
  click: 'Clicking',
  flipper: 'Flipper',
  nana: 'Nana',
  gold: 'Golden egg',
  bank: 'Interest',
  synergy: 'Synergy',
  global: 'Egg variety',
  spur: 'Sabotage',
  thrift: 'Thrift',
};

export interface Req {
  /** own at least n of building b */
  b?: number;
  n?: number;
  /** and at least n2 of building b2 */
  b2?: number;
  n2?: number;
  /** eggs laid this match */
  made?: number;
  clicks?: number;
  golds?: number;
  powers?: number;
  /** buildings owned in all */
  total?: number;
}

export interface UpgradeDef {
  id: string;
  name: string;
  flavor: string;
  path: Path;
  /** the strategy (strategies.ts) this upgrade counts toward; -1 = a shared building tier upgrade */
  strat: number;
  cost: number;
  req: Req;
  fx: Effect[];
  /** the building whose art the icon uses (or -1 for the path's own icon) */
  icon: number;
}

const U: UpgradeDef[] = [];
/** which strategy each non-tier path belongs to */
const PATH_STRAT: Record<Exclude<Path, 'tier'>, number> = { click: 0, flipper: 0, nana: 1, gold: 2, bank: 3, thrift: 3, spur: 4, synergy: 5, global: 6 };
const add = (u: Omit<UpgradeDef, 'strat'>): void => void U.push({ ...u, strat: u.path === 'tier' ? -1 : PATH_STRAT[u.path] });

// ---- building tiers: each doubles that building (the first three flipper tiers double clicks too)
const TIER_X = [2, 2, 2, 2, 3];
BUILDINGS.forEach((bd, b) => {
  TIER_AT.forEach((at, t) => {
    const fx: Effect[] = [{ k: 'bMul', b, x: TIER_X[t]! }];
    if (b === 0 && t < 3) fx.push({ k: 'clickMul', x: 2 });
    add({ id: `t-${bd.id}-${t}`, name: `${TIER_NAMES[t]} ${bd.plural}`, flavor: bd.desc, path: 'tier', cost: bd.cost * TIER_COST[t]!, req: { b, n: at }, fx, icon: b });
  });
});

// ---- clicking: multipliers early, then a share of eggs/s per click
const CLICK: [string, number, number, Effect[], string][] = [
  ['Callused Bill', 100, 30, [{ k: 'clickMul', x: 1.5 }], 'Tough enough to tap all day.'],
  ['Electric Bill', 2_500, 200, [{ k: 'clickMul', x: 1.3 }], 'Every tap gives the egg a little zap.'],
  ['Tap Dance', 25_000, 400, [{ k: 'clickEps', pct: 0.003 }], 'Shuffle-ball-change, egg.'],
  ['Bill of Rights', 400_000, 700, [{ k: 'clickMul', x: 2 }, { k: 'clickEps', pct: 0.003 }], 'The right to tap shall not be infringed.'],
  ['Tap Opera', 6_000_000, 1_000, [{ k: 'clickEps', pct: 0.006 }], 'It is not over until the platypus sings.'],
  ['Tap Symphony', 150_000_000, 1_500, [{ k: 'clickEps', pct: 0.006 }], 'Four movements, all of them taps.'],
  ['Tap Revolution', 5_000_000_000, 2_200, [{ k: 'clickEps', pct: 0.01 }], 'Seize the means of egg production.'],
  ['Tap Godhood', 150_000_000_000, 3_000, [{ k: 'clickEps', pct: 0.012 }], 'One tap. One universe of eggs.'],
];
CLICK.forEach(([name, cost, clicks, fx, flavor], i) => add({ id: `c-${i}`, name, flavor, path: 'click', cost, req: { clicks }, fx, icon: -1 }));

// ---- flippers: the more other buildings you own, the more every flipper (and click) lays
const FLIP: [string, number, number, Effect, string][] = [
  ['Many Flippers', 10_000, 15, { k: 'fingers', n: 0.05 }, 'Flippers learn from everything else you own.'],
  ['Lots of Flippers', 200_000, 25, { k: 'fingersMul', x: 2 }, 'A flapping, slapping crowd.'],
  ['Flipper Forest', 5_000_000, 40, { k: 'fingersMul', x: 2 }, 'You cannot see the egg for the flippers.'],
  ['Flipper Ocean', 200_000_000, 60, { k: 'fingersMul', x: 3 }, 'Tides of webbed feet.'],
  ['Flipper Multiverse', 10_000_000_000, 80, { k: 'fingersMul', x: 3 }, 'Flippers from other timelines join in.'],
  ['Flipper Infinity', 400_000_000_000, 100, { k: 'fingersMul', x: 4 }, 'There is no last flipper.'],
];
FLIP.forEach(([name, cost, n, e, flavor], i) => add({ id: `f-${i}`, name, flavor, path: 'flipper', cost, req: { b: 0, n }, fx: [e], icon: 0 }));

// ---- nanas: each building type gets its own nana, doubling nanas and boosting that building per nana
const NANA_KIND = ['Burrowing', 'Dam-Building', 'Hard-Hat', 'Banker', 'Lab-Coat', 'Spur-Fighting', 'Senator', 'Mecha', 'Seer', 'Divine'];
for (let b = 2; b < BUILDINGS.length; b++) {
  const bd = BUILDINGS[b]!;
  add({
    id: `n-${bd.id}`,
    name: `${NANA_KIND[b - 2]} Nanas`,
    flavor: `Nana has opinions about ${bd.plural.toLowerCase()}.`,
    path: 'nana',
    cost: bd.cost * 40,
    req: { b: 1, n: 1, b2: b, n2: 10 },
    fx: [{ k: 'bMul', b: 1, x: 2 }, { k: 'syn', b, from: 1, pct: 0.01 }],
    icon: 1,
  });
}
add({ id: 'n-needles', name: 'Knitting Needles', flavor: 'Nana knits faster. Do not ask what.', path: 'nana', cost: 1_000, req: { b: 1, n: 3 }, fx: [{ k: 'bMul', b: 1, x: 2 }], icon: 1 });
add({ id: 'n-union', name: 'Nana Union', flavor: 'Solidarity, sisters. And knitting.', path: 'nana', cost: 60_000, req: { b: 1, n: 30 }, fx: [{ k: 'syn', b: 1, from: 1, pct: 0.01 }], icon: 1 });
add({ id: 'n-congress', name: 'Nana Congress', flavor: 'Motion to lay more eggs: carried.', path: 'nana', cost: 60_000_000, req: { b: 1, n: 60 }, fx: [{ k: 'syn', b: 1, from: 1, pct: 0.02 }], icon: 1 });
add({ id: 'n-ascend', name: 'Grand-Nana Ascension', flavor: 'She has seen things. Eggy things.', path: 'nana', cost: 20_000_000_000, req: { b: 1, n: 100 }, fx: [{ k: 'bMul', b: 1, x: 5 }], icon: 1 });

// ---- golden eggs: more of them, longer buffs, bigger payouts
const GOLD: [string, number, Req, Effect[], string][] = [
  ['Lucky Pebble', 1_500, { made: 2_000 }, [{ k: 'goldFreq', x: 0.85 }], 'Found in the creek. Definitely lucky.'],
  ['Sun-Kissed Shells', 7_777, { golds: 1 }, [{ k: 'goldStay', x: 2 }], 'Golden eggs hang around twice as long.'],
  ['Shiny Shells', 50_000, { made: 100_000 }, [{ k: 'goldFreq', x: 0.75 }], 'Something glints in the reeds.'],
  ['Glitter Yolk', 2_000_000, { golds: 3 }, [{ k: 'goldFreq', x: 0.8 }], 'It is gold all the way through.'],
  ['Midas Bill', 60_000_000, { golds: 5 }, [{ k: 'goldPow', x: 1.6 }, { k: 'goldDur', x: 1.25 }], 'Everything it taps turns to treasure.'],
  ['Gilded Platypus', 2_000_000_000, { golds: 8 }, [{ k: 'goldFreq', x: 0.75 }], 'A statue in the town square. It winks.'],
  ['Eggstra Lucky', 80_000_000_000, { golds: 12 }, [{ k: 'goldDur', x: 1.4 }, { k: 'goldPow', x: 1.5 }], 'Seven-leaf clover, platypus-shaped.'],
];
GOLD.forEach(([name, cost, req, fx, flavor], i) => add({ id: `g-${i}`, name, flavor, path: 'gold', cost, req, fx, icon: -1 }));

// ---- interest: Billabong Bank pays you for keeping a bank
const BANK: [string, number, number, number, number, string][] = [
  ['Savings Account', 1_000_000, 1, 0.001, 0.5, 'Your eggs, earning eggs.'],
  ['Compound Interest', 30_000_000, 10, 0.001, 0.5, 'Interest on the interest on the eggs.'],
  ['Platypus Reserve', 1_500_000_000, 25, 0.001, 0.75, 'Sets the egg rate for the whole creek.'],
  ['Egg Bonds', 60_000_000_000, 40, 0.001, 0.75, 'Backed by the full faith of the uprising.'],
];
BANK.forEach(([name, cost, n, rate, cap, flavor], i) => add({ id: `i-${i}`, name, flavor, path: 'bank', cost, req: { b: 5, n }, fx: [{ k: 'interest', rate, cap }], icon: 5 }));

// ---- synergies: two buildings that help each other
const SYN: [string, number, number, number, number, string][] = [
  ['Nana Treadmill', 0, 1, 5, 1_500, 'Nanas walk, flippers spin. Everyone wins.'],
  ['Burrow Pumps', 1, 2, 5, 8_000, 'Nanas pump the burrows dry. Burrows dig nanas a basement.'],
  ['Flipper Gears', 0, 3, 5, 60_000, 'Every dam turns a flipper-powered wheel.'],
  ['Hatchery Plumbing', 3, 4, 10, 400_000, 'Warm dam water for every incubator.'],
  ['Irrigation', 2, 3, 15, 3_000_000, 'Dams water the burrows. Burrows thank the dams.'],
  ['Electric Incubators', 4, 6, 15, 500_000_000, 'Hatcheries run on lab power.'],
  ['Creek Parliament', 3, 8, 10, 10_000_000_000, 'Every dam gets a seat.'],
  ['Lobbying', 5, 8, 15, 25_000_000_000, 'Banks have the ear of Parliament.'],
  ['Spur Rockets', 7, 9, 10, 120_000_000_000, 'Mechas learn the spur. It goes badly for everyone else.'],
  ['Hydraulic Flippers', 0, 9, 5, 60_000_000_000, 'Brass flippers on every mecha.'],
  ['Big Data', 6, 10, 5, 300_000_000_000, 'The Omniscient Platypus reads the lab notes.'],
  ['Nana Ascendant', 1, 11, 1, 400_000_000_000, 'Nana knits a cosy for a god.'],
];
SYN.forEach(([name, a, b, n, cost, flavor], i) =>
  add({
    id: `s-${i}`,
    name,
    flavor,
    path: 'synergy',
    cost,
    req: { b: a, n: Math.max(n, a <= 1 ? 15 : n), b2: b, n2: n },
    fx: [{ k: 'syn', b: a, from: b, pct: 0.05 }, { k: 'syn', b, from: a, pct: 0.01 }],
    icon: b,
  }),
);

// ---- egg varieties: everything lays more
const EGGS: [string, number, number, string][] = [
  ['Painted Eggs', 1_000, 1.05, 'A little paint never hurt an egg.'],
  ['Speckled Eggs', 60_000, 1.05, 'Freckles, but for eggs.'],
  ['Blue Eggs', 1_500_000, 1.05, 'Robin is furious about the copyright.'],
  ['Chocolate Eggs', 30_000_000, 1.1, 'The platypus is not sure how this happened either.'],
  ['Scotch Eggs', 600_000_000, 1.1, 'Wrapped in something. Do not ask.'],
  ['Century Eggs', 12_000_000_000, 1.15, 'Aged to perfection, smells like it.'],
  ['Fabergé Eggs', 150_000_000_000, 1.2, 'Jewelled, priceless, still laying.'],
  ['Cosmic Eggs', 500_000_000_000, 1.25, 'Contains a small universe. And a yolk.'],
];
EGGS.forEach(([name, cost, x, flavor], i) => add({ id: `e-${i}`, name, flavor, path: 'global', cost, req: { made: cost * 2 }, fx: [{ k: 'allMul', x }], icon: -1 }));

// ---- sabotage: cheaper, faster, longer powers, and armour against your rival's
const SPUR: [string, number, Req, Effect[], string][] = [
  ['Pocket Spurs', 1_500, { made: 2_000 }, [{ k: 'powCost', x: 0.85 }, { k: 'armor', x: 0.9 }], 'Small, sharp, and always on hand.'],
  ['Fluffy Coat', 50_000, { made: 100_000 }, [{ k: 'armor', x: 0.8 }, { k: 'bMul', b: 7, x: 2 }], 'Spurs slide right off.'],
  ['Cheap Tricks', 200_000, { powers: 2 }, [{ k: 'powCost', x: 0.75 }], 'Sabotage on a budget.'],
  ['Spur Training', 40_000_000, { b: 7, n: 1 }, [{ k: 'powCd', x: 0.75 }], 'Kick, recover, kick again.'],
  ['Venom Refinement', 150_000_000, { b: 7, n: 5 }, [{ k: 'powDur', x: 1.5 }], 'Stronger venom, longer naps.'],
  ['Thick Fur', 300_000_000, { b: 7, n: 10 }, [{ k: 'armor', x: 0.5 }, { k: 'bMul', b: 7, x: 3 }], 'Waterproof, spur-proof, rival-proof.'],
  ['Ninja Discount', 1_000_000_000, { b: 7, n: 15 }, [{ k: 'powCost', x: 0.5 }], 'The dojo knows a guy.'],
  ['Double Spur', 5_000_000_000, { b: 7, n: 25 }, [{ k: 'powCd', x: 0.6 }, { k: 'allMul', x: 1.15 }], 'Two ankles, two spurs, twice the chaos.'],
];
SPUR.forEach(([name, cost, req, fx, flavor], i) => add({ id: `p-${i}`, name, flavor, path: 'spur', cost, req, fx, icon: 7 }));

// ---- thrift: cheaper buildings and upgrades for wide builds
const THRIFT: [string, number, number, Effect[], string][] = [
  ['Haggling', 1_500, 10, [{ k: 'costMul', x: 0.95 }], 'The platypus drives a hard bargain.'],
  ['Bulk Burrowing', 25_000, 25, [{ k: 'costMul', x: 0.92 }], 'Buy in bulk, dig in bulk.'],
  ['Coupon Clipping', 120_000, 40, [{ k: 'upCostMul', x: 0.85 }], 'Ten percent off with this coupon.'],
  ['Union Labour', 2_500_000, 75, [{ k: 'costMul', x: 0.9 }], 'Fair wages, faster builds.'],
  ['Eggonomies of Scale', 300_000_000, 150, [{ k: 'costMul', x: 0.88 }, { k: 'growth', v: 1.16 }], 'The more you build, the less it costs.'],
  ['Platypus Pension Fund', 50_000_000_000, 250, [{ k: 'costMul', x: 0.85 }, { k: 'upCostMul', x: 0.9 }, { k: 'growth', v: 1.155 }], 'Retirement plans for everyone.'],
];
THRIFT.forEach(([name, cost, total, fx, flavor], i) => add({ id: `h-${i}`, name, flavor, path: 'thrift', cost, req: { total }, fx, icon: -1 }));

export const UPGRADES: readonly UpgradeDef[] = U;
export const UPGRADE_INDEX: Record<string, number> = Object.fromEntries(U.map((u, i) => [u.id, i]));
