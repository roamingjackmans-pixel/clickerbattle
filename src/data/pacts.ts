// Pacts: upgrades that only exist for players who stay inside four strategies. Each match deals a few Pacts, each
// a set of strategies (a bit mask over strategies.ts) with the same ladder of tiers. You can see and buy a Pact's
// tiers only while every upgrade you own belongs to its strategies, and an owned Pact stops working ("breaks") the
// moment you buy an upgrade outside them. A Pact pays in full when you use all its strategies, and less the fewer
// you use (half of them: a quarter of the bonus). Numbers live in balance.ts (PACT_*).
import { PACT_COST, PACT_X } from './balance';

export interface PactTier {
  name: string;
  cost: number;
  /** all buildings lay ×x, in full when you use every strategy the Pact spans (a share for each one you use) */
  x: number;
  flavor: string;
}

const NAMES: [string, string][] = [
  ['Pinky Swear', 'Webbed pinkies, solemnly linked.'],
  ['Bill Shake', 'A firm, slightly damp agreement.'],
  ['Burrow Oath', 'Sworn underground, where it counts.'],
  ['Creek Treaty', 'Signed in mud. Binding in mud.'],
  ['River Compact', 'Every tributary agrees.'],
  ['Delta Covenant', 'Older than the dams. Stronger too.'],
  ['Ocean Accord', 'Even the whales signed.'],
  ['Eternal Pact', 'The Omnipotent Platypus is a witness.'],
];

export const PACT_TIERS: readonly PactTier[] = NAMES.map(([name, flavor], t) => ({
  name,
  flavor,
  cost: PACT_COST[t]!,
  x: PACT_X[t]!,
}));

export const NPT = PACT_TIERS.length;

/** pact index k (as stored in PlayerState.pacts) = combo * NPT + tier */
export const pactCombo = (k: number): number => Math.floor(k / NPT);
export const pactTier = (k: number): number => k % NPT;
