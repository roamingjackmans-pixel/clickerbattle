// The seven strategies. Every specialty upgrade belongs to exactly one (upgrades.ts sets `strat`); building tier
// upgrades are shared by all of them (strat -1) and never count. The strategies you have bought upgrades from decide
// which Pacts (pacts.ts) you can see and keep.
export interface StrategyDef {
  id: string;
  name: string;
  /** one line a player reads before committing */
  desc: string;
  /** chip and tile colour */
  color: string;
  /** a path icon key, or a building index for that building's art */
  icon: string | number;
}

export const STRATEGIES: readonly StrategyDef[] = [
  { id: 'tap', name: 'Tap Army', desc: 'Clicking and flipper upgrades: your bill and your flippers do the work.', color: '#ffd0d0', icon: 'click' },
  { id: 'nana', name: 'Nana Network', desc: 'Nanas who make every other building lay more.', color: '#e6e6e6', icon: 'nana' },
  { id: 'gold', name: 'Gold Rush', desc: 'More golden eggs, longer buffs, bigger payouts.', color: '#fff0a0', icon: 'gold' },
  { id: 'tycoon', name: 'Tycoon', desc: 'Bank interest and cheaper buildings.', color: '#cdf2d6', icon: 'bank' },
  { id: 'sab', name: 'Saboteur', desc: 'Cheaper, longer, faster powers, and armour against your rival.', color: '#ffc9cf', icon: 'spur' },
  { id: 'eng', name: 'Engineers', desc: 'Buildings that power each other.', color: '#ddd5ff', icon: 'synergy' },
  { id: 'fancy', name: 'Fancy Eggs', desc: 'Egg varieties that make every building lay more.', color: '#d3ecff', icon: 'global' },
];

export const NS = STRATEGIES.length;

/** a set of strategies as a bit mask (bit s = strategy s) */
export const bit = (s: number): number => 1 << s;
export const bitsOf = (mask: number): number[] => {
  const out: number[] = [];
  for (let s = 0; s < NS; s++) if (mask & (1 << s)) out.push(s);
  return out;
};
export const countBits = (mask: number): number => bitsOf(mask).length;
export const stratNames = (mask: number): string => bitsOf(mask).map((s) => STRATEGIES[s]!.name).join(', ');
