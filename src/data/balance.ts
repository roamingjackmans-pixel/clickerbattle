// Every tuned number in Clicker Battle. Pace target: two Normal bots reach the finish in ~30 minutes on average
// (tests/sim/pace.test.ts checks it, `npm run balance` prints the report).

export const BAL = {
  /** the finish line: total eggs laid this match */
  target: 1e12,
  /** global speed knob: every building's output is multiplied by this (calibrated by the pace sim) */
  speed: 0.64,
  /** fixed simulation step */
  stepMs: 100,
  /** countdown before eggs can be clicked */
  countdownMs: 3000,

  /** building price growth per one owned */
  costGrowth: 1.15,
  /** eggs per click before upgrades */
  clickBase: 1,
  /** most clicks a player can land in one second (stops autoclickers deciding matches) */
  maxCps: 16,

  /** a new Shift every this often */
  shiftEveryMs: 5 * 60_000,
  /** the next Shift is shown this long before it arrives */
  shiftWarnMs: 30_000,
  /** Laws (whole-match modifiers) per match */
  laws: 2,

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
  /** Bill Frenzy: clicks x for ms */
  frenzyX: 15,
  frenzyMs: 10_000,
  /** Building Boom: +pct per building of the type you own most of, for ms */
  boomPctPer: 0.05,
  boomMs: 30_000,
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
