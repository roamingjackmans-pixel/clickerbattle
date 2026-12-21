// Strategy matrix: how long one player takes to lay a trillion eggs when they only buy upgrades from some of the
// seven strategies (buildings and Pacts always allowed), as an average person and as a skilled one. No Laws, Shifts
// on, no powers, no rival interference; each seed deals different Pacts. `npm run paths` runs it on 12 workers and
// writes docs/balance/paths.md. PATHS_MODE=tune instead races every plan that fits a dealt Pact (calibration).
import { mkdirSync, writeFileSync } from 'node:fs';
import { botStep, choosePlan, newBrain, planScore, type Brain, type BotSkill } from '../../src/core/bot';
import { step } from '../../src/core/sim';
import { dealPacts, newMatch, type MatchState } from '../../src/core/state';
import { BAL } from '../../src/data/balance';
import { NS, STRATEGIES } from '../../src/data/strategies';

export const PROFILES: Record<'average' | 'skilled', BotSkill> = {
  // ~5 clicks a second, buys every couple of seconds, catches most golden eggs after a few seconds, so-so choices
  average: { cps: 5, thinkMs: 2500, goldSee: 0.7, goldMs: [2000, 5000], noise: 0.5, powerChance: 0, powerBank: 0 },
  // ~9 clicks a second, buys constantly, grabs nearly every golden egg within a second or so, sharp choices
  skilled: { cps: 9, thinkMs: 700, goldSee: 0.95, goldMs: [600, 1500], noise: 0.1, powerChance: 0, powerBank: 0 },
};

export interface Plan {
  key: string;
  /** a fixed set of strategies (bit mask), null = buy everything, or 'smartN' = the best-looking N for the deal */
  mask: number | null;
  smart?: number;
}

export function plans(): Plan[] {
  const out: Plan[] = [{ key: 'all', mask: null }];
  for (let a = 0; a < NS; a++) out.push({ key: STRATEGIES[a]!.id, mask: 1 << a });
  for (let a = 0; a < NS; a++) for (let b = a + 1; b < NS; b++) out.push({ key: `${STRATEGIES[a]!.id}+${STRATEGIES[b]!.id}`, mask: (1 << a) | (1 << b) });
  for (let k = 1; k <= 4; k++) out.push({ key: `smart${k}`, mask: null, smart: k });
  out.push({ key: 'smart', mask: null, smart: 0 });
  return out;
}

export const SEEDS = [11, 23, 37, 41, 59, 67, 71, 83];
const CAP_MS = 150 * 60_000;

/** a fresh race with no Laws (and Pacts dealt as if there were none) */
export function bareMatch(seed: number): MatchState {
  const m = newMatch({ seed, names: ['P', 'Idle'], bots: [null, null] });
  m.laws = [];
  m.pacts = dealPacts({ rng: seed * 7919 + 1 }, []);
  if (process.env.PATHS_NOPACTS) m.pacts = [];
  return m;
}

/** races one player alone; returns minutes to the finish (CAP if never) and a few stats */
export function race(m: MatchState, brain: Brain): { min: number; capped: boolean; click: number; ups: number; pacts: number; plan: number | null } {
  while (m.phase !== 'over' && m.t < CAP_MS) {
    botStep(m, 0, brain, BAL.stepMs);
    step(m, BAL.stepMs);
  }
  const p = m.players[0];
  const t = p.doneAt ?? m.t;
  return { min: (t - BAL.countdownMs) / 60000, capped: !p.doneAt, click: p.clickMade / Math.max(1, p.made), ups: p.ups.length, pacts: p.pacts.length, plan: brain.plan ?? null };
}

export interface Result {
  key: string;
  profile: 'average' | 'skilled';
  minutes: number[];
  clickShare: number;
  ups: number;
  pacts: number;
  capped: number;
  /** smart plans: the strategies chosen per seed */
  chosen?: (number | null)[];
}

function brainFor(seed: number, profile: 'average' | 'skilled', pl: Plan, m: MatchState): Brain {
  const brain = newBrain('normal', seed * 3 + 1, null, true);
  brain.skill = PROFILES[profile];
  if (pl.smart === undefined) brain.plan = pl.mask;
  else {
    brain.planSize = pl.smart || undefined;
    brain.plan = choosePlan(m, brain, brain.skill);
  }
  return brain;
}

function runReport(slice: number, of: number): Result[] {
  const res: Result[] = [];
  plans().forEach((pl, idx) => {
    if (idx % of !== slice) return;
    for (const profile of ['average', 'skilled'] as const) {
      const r: Result = { key: pl.key, profile, minutes: [], clickShare: 0, ups: 0, pacts: 0, capped: 0, chosen: pl.smart !== undefined ? [] : undefined };
      for (const seed of SEEDS) {
        const m = bareMatch(seed);
        const brain = brainFor(seed, profile, pl, m);
        const o = race(m, brain);
        r.minutes.push(o.min);
        if (o.capped) r.capped++;
        r.clickShare += o.click / SEEDS.length;
        r.ups += o.ups / SEEDS.length;
        r.pacts += o.pacts / SEEDS.length;
        r.chosen?.push(o.plan);
      }
      res.push(r);
    }
  });
  return res;
}

export interface TuneRow {
  seed: number;
  mask: number | null;
  size: number;
  score: number;
  min: number;
  pacts: number;
  ups: number;
  deal: number[];
}

/** every plan of 1-4 strategies that fits a dealt Pact, plus everything, for the skilled player */
function runTune(slice: number, of: number): TuneRow[] {
  const jobs: { seed: number; mask: number | null }[] = [];
  for (const seed of SEEDS) {
    const m = bareMatch(seed);
    jobs.push({ seed, mask: null });
    const seen = new Set<number>();
    for (const combo of process.env.PATHS_NOPACTS ? [(1 << NS) - 1] : m.pacts) for (let sub = combo; sub > 0; sub = (sub - 1) & combo) if (!process.env.PATHS_NOPACTS || [...Array(NS).keys()].filter((x) => sub & (1 << x)).length <= 2) seen.add(sub);
    for (const mask of [...seen].sort((a, b) => a - b)) jobs.push({ seed, mask });
  }
  const out: TuneRow[] = [];
  jobs.forEach((j, idx) => {
    if (idx % of !== slice) return;
    const m = bareMatch(j.seed);
    const brain = newBrain('normal', j.seed * 3 + 1, null, true);
    brain.skill = PROFILES[(process.env.PATHS_PROFILE as 'average' | 'skilled') || 'skilled'];
    brain.plan = j.mask;
    const size = j.mask === null ? NS : [...Array(NS).keys()].filter((s) => j.mask! & (1 << s)).length;
    const score = planScore(m, j.mask ?? (1 << NS) - 1);
    const o = race(m, brain);
    out.push({ seed: j.seed, mask: j.mask, size, score, min: o.min, pacts: o.pacts, ups: o.ups, deal: m.pacts });
  });
  return out;
}

export function runSlice(slice: number, of: number, outDir: string): void {
  const res = process.env.PATHS_MODE === 'tune' ? runTune(slice, of) : runReport(slice, of);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/slice-${slice}.json`, JSON.stringify(res));
}
