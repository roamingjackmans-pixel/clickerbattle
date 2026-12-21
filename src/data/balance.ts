// Every tuned number in Clicker Battle. Pace target: two Normal bots reach the finish in ~30 minutes on average
// (tests/sim/pace.test.ts checks it, `npm run balance` prints the report).

export const BAL = {
  /** the finish line: total eggs laid this match */
  target: 1e12,
  /** global speed knob: every building's output is multiplied by this (calibrated by the pace sim) */
  speed: 0.27,
  /** fixed simulation step */
  stepMs: 100,
  /** countdown before eggs can be clicked */
  countdownMs: 3000,

  /** building price growth per one owned */
  costGrowth: 1.17,
  /** eggs per click before upgrades */
  clickBase: 1,
  /** most clicks a player can land in one second (stops autoclickers deciding matches) */
  maxCps: 16,

  /** a new Shift every this often */
  shiftEveryMs: 5 * 60_000,
  /** the next Shift is shown this long before it arrives */
  shiftWarnMs: 30_000,
  /** Laws (whole-match modifiers) per match */
  laws: 3,

  // ---- Pacts (pacts.ts): every set of pactSize strategies is a Pact, in every match
  /** how many strategies each Pact spans */
  pactSize: 4,
  /** Pacts show once you use this many strategies */
  pactMinUsed: 2,
  /** with N Pacts open to you, each costs 1/N of its price and pays (1/N) ^ this of its bonus, fixed when bought:
   *  2, 3 or 4 strategies all add up to about one full Pact (many small bonuses compound a little higher, which
   *  keeps two or three strategies as good as four: npm run paths) */
  pactShareExp: 1,
  /** a Pact tier shows once you have laid this share of its price */
  pactShowAt: 0.25,

  // ---- golden eggs
  goldMinMs: 45_000,
  goldMaxMs: 100_000,
  /** a golden egg stays on screen this long */
  goldStayMs: 12_000,
  /** Lucky: min(bank * pct, eps * secs) + 13 */
  luckyBankPct: 0.1,
  luckyEpsSecs: 45,
  /** Egg Rush: production x for ms */
  rushX: 3,
  rushMs: 30_000,
  /** Click Frenzy: clicks x for ms */
  frenzyX: 15,
  frenzyMs: 10_000,
  /** Building Boom: +pct per building of the type you own most of, for ms */
  boomPctPer: 0.05,
  boomMs: 30_000,
  /** Fog Bank makes golden eggs invisible: bots find this share of the ones they would have seen (a lucky blind click) */
  fogSeeX: 0.05,
  /** Underdog bonus: at or under this share of the rival's eggs laid, all your eggs x (once the rival has laid underdogMin) */
  underdogPct: 0.1,
  underdogX: 1.3,
  underdogMin: 10_000,
  /** weights of the golden outcomes: lucky, rush, frenzy, boom */
  goldWeights: [45, 30, 15, 10] as [number, number, number, number],

  // ---- sabotage powers
  /** no powers in the first this-many ms */
  powersLockMs: 90_000,
  /** shared cooldown after you use any power */
  powerCooldownMs: 60_000,

  // ---- bank interest (Billabong path): eggs/s = min(bank * rate, eps * cap)
  interestRate: 0,
  interestCap: 0,
};

/** how many of each building the tier upgrades need, and their price as a multiple of the building's base cost */
export const TIER_AT = [1, 5, 20, 40, 70] as const;
export const TIER_COST = [10, 50, 600, 8_000, 120_000] as const;
export const TIER_NAMES = ['Polished', 'Turbo', 'Legendary', 'Mythic', 'Cosmic'] as const;

/** Pact ladder: price and the all-buildings multiplier of each tier (in full when you use all its strategies) */
export const PACT_COST = [2_000, 50_000, 1_000_000, 20_000_000, 400_000_000, 5_000_000_000, 40_000_000_000, 150_000_000_000] as const;
export const PACT_X = [1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.2] as const;
