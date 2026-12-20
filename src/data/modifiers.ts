// Laws last the whole match (two per match). Shifts arrive every five minutes and replace the last Shift.
// `group` keeps two Laws from cancelling each other out (never two from the same group).
import type { Effect } from './effects';

export interface ModDef {
  id: string;
  name: string;
  flavor: string;
  group: string;
  fx: Effect[];
}

const range = (from: number, to: number, x: number): Effect[] => Array.from({ length: to - from + 1 }, (_, i) => ({ k: 'bMul', b: from + i, x }) as Effect);

export const LAWS: ModDef[] = [
  { id: 'click-revolution', name: 'Click Revolution', group: 'click', flavor: 'The uprising runs on bills, not buildings.', fx: [{ k: 'clickMul', x: 4 }, { k: 'clickEps', pct: 0.01 }, { k: 'allMul', x: 0.7 }] },
  { id: 'tap-tax', name: 'Tap Tax', group: 'click', flavor: 'Clicks lay a quarter. Buildings lay +40%.', fx: [{ k: 'clickMul', x: 0.25 }, { k: 'allMul', x: 1.4 }] },
  { id: 'nana-rules', name: 'Nanas Rule', group: 'nana', flavor: 'The elders are in charge now.', fx: [{ k: 'bMul', b: 1, x: 6 }, { k: 'syn', b: 1, from: 1, pct: 0.01 }] },
  { id: 'gold-rush', name: 'Gold Rush', group: 'gold', flavor: 'The creek is sparkling.', fx: [{ k: 'goldFreq', x: 0.6 }, { k: 'goldStay', x: 1.5 }] },
  { id: 'gold-embargo', name: 'Gold Embargo', group: 'gold', flavor: 'No golden eggs. Every building lays +80%.', fx: [{ k: 'noGold' }, { k: 'allMul', x: 1.8 }] },
  { id: 'golden-touch', name: 'Golden Touch', group: 'gold', flavor: 'Fewer golden eggs, but what eggs.', fx: [{ k: 'goldPow', x: 1.6 }, { k: 'goldDur', x: 1.3 }, { k: 'goldFreq', x: 1.35 }] },
  { id: 'flipper-fever', name: 'Flipper Fever', group: 'flipper', flavor: 'Flippers are the new black.', fx: [{ k: 'fingersMul', x: 1.3 }, { k: 'bMul', b: 0, x: 1.5 }] },
  { id: 'inflation', name: 'Inflation', group: 'growth', flavor: 'Buildings get pricey fast. Upgrades are 60% off.', fx: [{ k: 'growth', v: 1.18 }, { k: 'upCostMul', x: 0.4 }] },
  { id: 'mass-production', name: 'Mass Production', group: 'growth', flavor: 'Prices barely rise, but each building lays less.', fx: [{ k: 'growth', v: 1.1 }, { k: 'allMul', x: 0.75 }] },
  { id: 'hoarders', name: "Hoarders' Law", group: 'bank', flavor: 'Every bank pays interest from the start.', fx: [{ k: 'interest', rate: 0.004, cap: 2 }] },
  { id: 'cheap-shots', name: 'Cheap Shots', group: 'power', flavor: 'Sabotage is cheap and quick. Chaos follows.', fx: [{ k: 'powCost', x: 0.4 }, { k: 'powCd', x: 0.5 }] },
  { id: 'peace-accord', name: 'Peace Accord', group: 'power', flavor: 'Powers cost three times as much and hit half as hard.', fx: [{ k: 'powCost', x: 3 }, { k: 'armor', x: 0.5 }] },
  { id: 'big-beautiful', name: 'Big Is Beautiful', group: 'tier', flavor: 'The top four buildings lay ×4; the bottom four half as much.', fx: [...range(8, 11, 4), ...range(0, 3, 0.5)] },
  { id: 'small-beautiful', name: 'Small Is Beautiful', group: 'tier', flavor: 'The five humblest buildings lay ×2; the giants slack off.', fx: [...range(0, 4, 2), ...range(8, 11, 0.6)] },
  { id: 'middle-class', name: 'Middle Class Boom', group: 'tier', flavor: 'Hatcheries to Dojos lay ×2.5.', fx: range(4, 7, 2.5) },
  { id: 'synergy-season', name: 'Synergy Season', group: 'syn', flavor: 'Every synergy and nana bonus is doubled.', fx: [{ k: 'synMul', x: 2 }] },
  { id: 'upgrade-famine', name: 'Upgrade Famine', group: 'upgrade', flavor: 'Upgrades cost double; buildings are 35% off.', fx: [{ k: 'upCostMul', x: 2 }, { k: 'costMul', x: 0.65 }] },
  { id: 'upgrade-fair', name: 'Upgrade Fair', group: 'upgrade', flavor: 'Upgrades are half price; buildings cost 30% more.', fx: [{ k: 'upCostMul', x: 0.5 }, { k: 'costMul', x: 1.3 }] },
];

export const SHIFTS: ModDef[] = [
  { id: 'heatwave', name: 'Heatwave', group: 'click', flavor: 'Too hot to build. Tap instead.', fx: [{ k: 'allMul', x: 0.8 }, { k: 'clickMul', x: 2.5 }] },
  { id: 'lazy-sunday', name: 'Lazy Sunday', group: 'click', flavor: 'Buildings lay +25%, clicks lay half.', fx: [{ k: 'allMul', x: 1.25 }, { k: 'clickMul', x: 0.5 }] },
  { id: 'monsoon', name: 'Monsoon', group: 'tier', flavor: 'Burrows and Dams lay ×3.', fx: [{ k: 'bMul', b: 2, x: 3 }, { k: 'bMul', b: 3, x: 3 }] },
  { id: 'clearance', name: 'Clearance Sale', group: 'cost', flavor: 'Every building 25% off.', fx: [{ k: 'costMul', x: 0.75 }] },
  { id: 'price-gouging', name: 'Price Gouging', group: 'cost', flavor: 'Buildings cost 30% more but lay 15% more.', fx: [{ k: 'costMul', x: 1.3 }, { k: 'allMul', x: 1.15 }] },
  { id: 'tax-holiday', name: 'Tax Holiday', group: 'upgrade', flavor: 'Upgrades 40% off.', fx: [{ k: 'upCostMul', x: 0.6 }] },
  { id: 'market-crash', name: 'Market Crash', group: 'upgrade', flavor: 'Upgrades cost 50% more and Banks lay half.', fx: [{ k: 'upCostMul', x: 1.5 }, { k: 'bMul', b: 5, x: 0.5 }] },
  { id: 'golden-hour', name: 'Golden Hour', group: 'gold', flavor: 'Golden eggs twice as often.', fx: [{ k: 'goldFreq', x: 0.5 }] },
  { id: 'gold-drought', name: 'Gold Drought', group: 'gold', flavor: 'No golden eggs. Clicks lay ×1.5.', fx: [{ k: 'noGold' }, { k: 'clickMul', x: 1.5 }] },
  { id: 'spur-season', name: 'Spur Season', group: 'power', flavor: 'Power cooldowns halved, powers 25% cheaper.', fx: [{ k: 'powCd', x: 0.5 }, { k: 'powCost', x: 0.75 }] },
  { id: 'truce', name: 'Truce', group: 'power', flavor: 'Nobody can use powers.', fx: [{ k: 'noPowers' }] },
  { id: 'electric-storm', name: 'Electric Storm', group: 'tier', flavor: 'Labs lay ×3 and clicks crackle (+1% of eggs/s).', fx: [{ k: 'bMul', b: 6, x: 3 }, { k: 'clickEps', pct: 0.01 }] },
  { id: 'night-shift', name: 'Night Shift', group: 'nana', flavor: 'Nanas lay ×3.', fx: [{ k: 'bMul', b: 1, x: 3 }] },
  { id: 'assembly-line', name: 'Assembly Line', group: 'tier', flavor: 'Hatcheries ×3, Mechas ×2.', fx: [{ k: 'bMul', b: 4, x: 3 }, { k: 'bMul', b: 9, x: 2 }] },
  { id: 'pilgrimage', name: 'Pilgrimage', group: 'tier', flavor: 'Parliaments and both Omni-platypuses lay ×2.', fx: [{ k: 'bMul', b: 8, x: 2 }, { k: 'bMul', b: 10, x: 2 }, { k: 'bMul', b: 11, x: 2 }] },
  { id: 'flipper-frenzy', name: 'Flipper Frenzy', group: 'flipper', flavor: 'Flipper building bonus ×3.', fx: [{ k: 'fingersMul', x: 3 }] },
  { id: 'bull-market', name: 'Bull Market', group: 'bank', flavor: 'Banks lay ×2 and everyone earns some interest.', fx: [{ k: 'bMul', b: 5, x: 2 }, { k: 'interest', rate: 0.002, cap: 1 }] },
  { id: 'dojo-tournament', name: 'Dojo Tournament', group: 'power', flavor: 'Dojos lay ×3; powers last 30% longer.', fx: [{ k: 'bMul', b: 7, x: 3 }, { k: 'powDur', x: 1.3 }] },
  { id: 'old-and-new', name: 'Old Meets New', group: 'syn', flavor: 'Synergy and nana bonuses ×1.5; Flippers ×2.', fx: [{ k: 'synMul', x: 1.5 }, { k: 'bMul', b: 0, x: 2 }] },
];

export const LAW_INDEX: Record<string, ModDef | undefined> = Object.assign(Object.create(null) as object, Object.fromEntries(LAWS.map((m) => [m.id, m])));
export const SHIFT_INDEX: Record<string, ModDef | undefined> = Object.assign(Object.create(null) as object, Object.fromEntries(SHIFTS.map((m) => [m.id, m])));
