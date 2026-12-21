// Sabotage powers. Each costs a share of the eggs YOU have laid this match (paid from your bank), and using any
// power starts a shared cooldown. `ms` is how long it lasts on your rival (before powDur and their armor).

export type PowerKind = 'noClick' | 'noBuy' | 'noPowers' | 'slow' | 'heist' | 'fog' | 'hike' | 'shield';

export interface PowerDef {
  id: string;
  name: string;
  kind: PowerKind;
  /** share of your eggs laid this match */
  costPct: number;
  ms: number;
  desc: string;
  /** what your rival sees */
  hit: string;
  key: string;
}

export const POWERS: PowerDef[] = [
  { id: 'clamp', name: 'Bill Clamp', kind: 'noClick', costPct: 0.03, ms: 10_000, desc: 'Your rival cannot click for 10 s.', hit: 'Your bill is clamped! No clicking.', key: '1' },
  { id: 'shutters', name: 'Shop Shutters', kind: 'noBuy', costPct: 0.04, ms: 15_000, desc: 'Your rival cannot buy buildings or upgrades for 15 s.', hit: 'Shutters down! No buying.', key: '2' },
  { id: 'jam', name: 'Signal Jam', kind: 'noPowers', costPct: 0.02, ms: 45_000, desc: 'Your rival cannot use powers for 45 s.', hit: 'Jammed! No powers.', key: '3' },
  { id: 'mud', name: 'Mud Slide', kind: 'slow', costPct: 0.05, ms: 20_000, desc: "Your rival's buildings lay half for 20 s.", hit: 'Mud slide! Buildings lay half.', key: '4' },
  { id: 'heist', name: 'Egg Heist', kind: 'heist', costPct: 0.03, ms: 0, desc: "Steal 8% of your rival's bank (at most 90 s of their eggs/s).", hit: 'Egg heist! Eggs stolen from your bank.', key: '5' },
  { id: 'fog', name: 'Fog Bank', kind: 'fog', costPct: 0.02, ms: 60_000, desc: "Fog hides your rival's golden eggs for 60 s: they still appear, but are very hard to see.", hit: 'Fog! Your golden eggs are hidden: look closely.', key: '6' },
  { id: 'hike', name: 'Price Hike', kind: 'hike', costPct: 0.03, ms: 20_000, desc: "Your rival's buildings cost 50% more for 20 s.", hit: 'Price hike! Buildings cost +50%.', key: '7' },
  { id: 'shield', name: 'Burrow Down', kind: 'shield', costPct: 0.03, ms: 30_000, desc: 'Blocks the next power used on you in the next 30 s.', hit: '', key: '8' },
];

export const HEIST_PCT = 0.08;
export const HEIST_EPS_SECS = 90;
export const HIKE_X = 1.5;
export const SLOW_X = 0.5;
/** no prototype: an id like "constructor" must never resolve (guests send ids over the relay) */
export const POWER_INDEX: Record<string, PowerDef | undefined> = Object.assign(Object.create(null) as object, Object.fromEntries(POWERS.map((p) => [p.id, p])));
