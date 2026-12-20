// Path matrix: how long one player takes to lay a trillion eggs when they only buy upgrades from one path or a
// pair of paths (buildings are always allowed), as an average person and as a skilled one. No Laws, Shifts on, no
// powers, no rival interference. `npm run paths` runs it across 8 workers and writes docs/balance/paths.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { newBrain, runBots, type BotSkill } from '../../src/core/bot';
import { step } from '../../src/core/sim';
import { newMatch } from '../../src/core/state';
import { BAL } from '../../src/data/balance';
import { PATH_NAMES, type Path } from '../../src/data/upgrades';

export const PROFILES: Record<'average' | 'skilled', BotSkill> = {
  // ~5 clicks a second, buys every couple of seconds, catches most golden eggs after a few seconds, so-so choices
  average: { cps: 5, thinkMs: 2500, goldSee: 0.7, goldMs: [2000, 5000], noise: 0.5, powerChance: 0, powerBank: 0 },
  // ~9 clicks a second, buys constantly, grabs nearly every golden egg within a second or so, sharp choices
  skilled: { cps: 9, thinkMs: 700, goldSee: 0.95, goldMs: [600, 1500], noise: 0.1, powerChance: 0, powerBank: 0 },
};

export const PATHS = Object.keys(PATH_NAMES) as Path[];
export interface Strategy {
  key: string;
  paths: Path[] | null;
}
export function strategies(): Strategy[] {
  const out: Strategy[] = [{ key: 'all', paths: null }];
  for (const p of PATHS) out.push({ key: p, paths: [p] });
  for (let i = 0; i < PATHS.length; i++) for (let j = i + 1; j < PATHS.length; j++) out.push({ key: `${PATHS[i]}+${PATHS[j]}`, paths: [PATHS[i]!, PATHS[j]!] });
  return out;
}

const SEEDS = [11, 23, 37, 41, 59, 67];
const CAP_MS = 150 * 60_000;

export interface Result {
  key: string;
  profile: 'average' | 'skilled';
  minutes: number[];
  clickShare: number;
  ups: number;
  capped: number;
}

export function runSlice(slice: number, of: number, outDir: string): void {
  const res: Result[] = [];
  strategies().forEach((s, idx) => {
    if (idx % of !== slice) return;
    for (const profile of ['average', 'skilled'] as const) {
      const minutes: number[] = [];
      let click = 0;
      let ups = 0;
      let capped = 0;
      for (const seed of SEEDS) {
        const m = newMatch({ seed, names: ['P', 'Idle'], bots: [null, null] });
        m.laws = [];
        const brain = newBrain('normal', seed * 3 + 1, null, true);
        brain.only = s.paths;
        brain.skill = PROFILES[profile];
        while (m.phase !== 'over' && m.t < CAP_MS) {
          runOne(m, brain);
        }
        const p = m.players[0];
        const t = p.doneAt ?? m.t;
        if (!p.doneAt) capped++;
        minutes.push((t - BAL.countdownMs) / 60000);
        click += p.clickMade / Math.max(1, p.made);
        ups += p.ups.length;
      }
      res.push({ key: s.key, profile, minutes, clickShare: click / SEEDS.length, ups: ups / SEEDS.length, capped });
    }
  });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/slice-${slice}.json`, JSON.stringify(res));
}

import { botStep, type Brain } from '../../src/core/bot';
import type { MatchState } from '../../src/core/state';
function runOne(m: MatchState, brain: Brain): void {
  botStep(m, 0, brain, BAL.stepMs);
  step(m, BAL.stepMs);
}
void runBots;
