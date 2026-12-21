// Laws last the whole match (three per match, from these fifty). Shifts arrive every five minutes and replace the
// last Shift. `group` keeps two Laws from cancelling each other out (never two from the same group). `favors` and
// `avoid` name the strategies (strategies.ts) a Law helps or hurts: the store shows it and bots plan around it.
// `deal.size` changes how many strategies each Pact spans (pacts.ts).
import type { Effect } from './effects';

export interface ModDef {
  id: string;
  name: string;
  flavor: string;
  group: string;
  fx: Effect[];
  favors?: number[];
  avoid?: number[];
  /** how many strategies each Pact spans this match */
  deal?: { size?: number };
}

const range = (from: number, to: number, x: number): Effect[] => Array.from({ length: to - from + 1 }, (_, i) => ({ k: 'bMul', b: from + i, x }) as Effect);

export const LAWS: ModDef[] = [
  { id: 'click-revolution', name: 'Click Revolution', group: 'click', flavor: 'The uprising runs on bills, not buildings.', fx: [{ k: 'clickMul', x: 4 }, { k: 'clickEps', pct: 0.01 }, { k: 'allMul', x: 0.7 }], favors: [0] },
  { id: 'tap-tax', name: 'Tap Tax', group: 'click', flavor: 'Clicks lay a quarter. Buildings lay +40%.', fx: [{ k: 'clickMul', x: 0.25 }, { k: 'allMul', x: 1.4 }], avoid: [0] },
  { id: 'nana-rules', name: 'Nanas Rule', group: 'nana', flavor: 'The elders are in charge now.', fx: [{ k: 'bMul', b: 1, x: 6 }, { k: 'syn', b: 1, from: 1, pct: 0.01 }], favors: [1] },
  { id: 'gold-rush', name: 'Gold Rush', group: 'gold', flavor: 'The creek is sparkling.', fx: [{ k: 'goldFreq', x: 0.6 }, { k: 'goldStay', x: 1.5 }], favors: [2] },
  { id: 'gold-embargo', name: 'Gold Embargo', group: 'gold', flavor: 'No golden eggs. Every building lays +80%.', fx: [{ k: 'noGold' }, { k: 'allMul', x: 1.8 }], avoid: [2] },
  { id: 'golden-touch', name: 'Golden Touch', group: 'gold', flavor: 'Fewer golden eggs, but what eggs.', fx: [{ k: 'goldPow', x: 1.6 }, { k: 'goldDur', x: 1.3 }, { k: 'goldFreq', x: 1.35 }], favors: [2] },
  { id: 'flipper-fever', name: 'Flipper Fever', group: 'flipper', flavor: 'Flippers are the new black.', fx: [{ k: 'fingersMul', x: 1.3 }, { k: 'bMul', b: 0, x: 1.5 }], favors: [0] },
  { id: 'inflation', name: 'Inflation', group: 'growth', flavor: 'Buildings get pricey fast. Upgrades are 60% off.', fx: [{ k: 'growth', v: 1.2 }, { k: 'upCostMul', x: 0.4 }] },
  { id: 'mass-production', name: 'Mass Production', group: 'growth', flavor: 'Prices barely rise, but each building lays less.', fx: [{ k: 'growth', v: 1.12 }, { k: 'allMul', x: 0.75 }] },
  { id: 'hoarders', name: "Hoarders' Law", group: 'bank', flavor: 'Every bank pays interest from the start.', fx: [{ k: 'interest', rate: 0.004, cap: 2 }], favors: [3] },
  { id: 'cheap-shots', name: 'Cheap Shots', group: 'power', flavor: 'Sabotage is cheap and quick. Chaos follows.', fx: [{ k: 'powCost', x: 0.4 }, { k: 'powCd', x: 0.5 }], favors: [4] },
  { id: 'peace-accord', name: 'Peace Accord', group: 'power', flavor: 'Powers cost three times as much and hit half as hard.', fx: [{ k: 'powCost', x: 3 }, { k: 'armor', x: 0.5 }], avoid: [4] },
  { id: 'big-beautiful', name: 'Big Is Beautiful', group: 'tier', flavor: 'The top four buildings lay ×4; the bottom four lay 30% less.', fx: [...range(8, 11, 4), ...range(0, 3, 0.7)], avoid: [0, 1] },
  { id: 'small-beautiful', name: 'Small Is Beautiful', group: 'tier', flavor: 'The five humblest buildings lay ×2; the giants slack off.', fx: [...range(0, 4, 2), ...range(8, 11, 0.6)], favors: [0, 1] },
  { id: 'middle-class', name: 'Middle Class Boom', group: 'tier', flavor: 'Hatcheries to Dojos lay ×2.5.', fx: range(4, 7, 2.5), favors: [4] },
  { id: 'synergy-season', name: 'Synergy Season', group: 'syn', flavor: 'Every synergy and nana bonus is doubled.', fx: [{ k: 'synMul', x: 2 }], favors: [1, 5] },
  { id: 'upgrade-famine', name: 'Upgrade Famine', group: 'upgrade', flavor: 'Upgrades cost double; buildings are 35% off.', fx: [{ k: 'upCostMul', x: 2 }, { k: 'costMul', x: 0.65 }] },
  { id: 'upgrade-fair', name: 'Upgrade Fair', group: 'upgrade', flavor: 'Upgrades are half price; buildings cost 30% more.', fx: [{ k: 'upCostMul', x: 0.5 }, { k: 'costMul', x: 1.3 }] },
  // ---- strategy Laws: one strategy's upgrades at half price, plus a nudge
  { id: 'army-day', name: 'Army Day', group: 'click', flavor: 'Tap Army upgrades are half price and clicks lay ×1.5.', fx: [{ k: 'stratCost', s: 0, x: 0.5 }, { k: 'clickMul', x: 1.5 }], favors: [0] },
  { id: 'knitting-circle', name: 'Knitting Circle', group: 'nana', flavor: 'Nana Network upgrades are half price and Nanas lay ×2.', fx: [{ k: 'stratCost', s: 1, x: 0.5 }, { k: 'bMul', b: 1, x: 2 }], favors: [1] },
  { id: 'gold-standard', name: 'Gold Standard', group: 'gold', flavor: 'Gold Rush upgrades are half price; golden payouts ×1.3.', fx: [{ k: 'stratCost', s: 2, x: 0.5 }, { k: 'goldPow', x: 1.3 }], favors: [2] },
  { id: 'tax-break', name: 'Tax Break', group: 'bank', flavor: 'Tycoon upgrades are half price; Banks lay ×2.', fx: [{ k: 'stratCost', s: 3, x: 0.5 }, { k: 'bMul', b: 5, x: 2 }], favors: [3] },
  { id: 'saboteurs-guild', name: "Saboteurs' Guild", group: 'power', flavor: 'Saboteur upgrades are half price; Dojos and Parliaments lay ×2.', fx: [{ k: 'stratCost', s: 4, x: 0.5 }, { k: 'bMul', b: 7, x: 2 }, { k: 'bMul', b: 8, x: 2 }, { k: 'powCost', x: 0.75 }], favors: [4] },
  { id: 'engineering-expo', name: 'Engineering Expo', group: 'syn', flavor: 'Engineers upgrades are half price; synergies ×1.5.', fx: [{ k: 'stratCost', s: 5, x: 0.5 }, { k: 'synMul', x: 1.5 }], favors: [5] },
  { id: 'egg-fair', name: 'Egg Fair', group: 'tier', flavor: 'Fancy Eggs upgrades are half price; Hatcheries lay ×2.', fx: [{ k: 'stratCost', s: 6, x: 0.5 }, { k: 'bMul', b: 4, x: 2 }], favors: [6] },
  // ---- how many strategies pay
  { id: 'specialists', name: "Specialists' Charter", group: 'focus', flavor: 'Stick to two strategies and every building lays ×1.8.', fx: [{ k: 'focus', max: 2, x: 1.8 }] },
  { id: 'rule-of-three', name: 'Rule of Three', group: 'focus', flavor: 'Stick to three strategies and every building lays ×1.4.', fx: [{ k: 'focus', max: 3, x: 1.4 }] },
  { id: 'jack-of-all', name: 'Jack of All Trades', group: 'focus', flavor: 'Every strategy you dabble in adds +8% to every building.', fx: [{ k: 'wide', x: 1.08 }] },
  // ---- Pact Laws
  { id: 'grand-coalition', name: 'Grand Coalition', group: 'pact-deal', flavor: 'Every Pact spans five strategies.', fx: [], deal: { size: 5 } },
  { id: 'tight-knit', name: 'Tight-Knit Pacts', group: 'pact-deal', flavor: 'Pacts span only three strategies.', fx: [], deal: { size: 3 } },
  { id: 'treaty-season', name: 'Treaty Season', group: 'pact-count', flavor: 'Pacts are 25% off and pay 25% more; upgrades cost 25% more.', fx: [{ k: 'pactCost', x: 0.75 }, { k: 'pactPow', x: 1.25 }, { k: 'upCostMul', x: 1.25 }] },
  { id: 'cold-war', name: 'Cold War', group: 'pact-count', flavor: 'Pacts pay 50% more, and sabotage is half price.', fx: [{ k: 'pactPow', x: 1.5 }, { k: 'powCost', x: 0.5 }], favors: [4] },
  { id: 'blood-oath', name: 'Blood Oath', group: 'pact-pow', flavor: 'Pact bonuses are 25% stronger.', fx: [{ k: 'pactPow', x: 1.25 }] },
  { id: 'ironclad', name: 'Ironclad Contracts', group: 'pact-keep', flavor: 'Pacts you own never break, whatever you buy later.', fx: [{ k: 'pactKeep' }] },
  { id: 'diplomatic-discount', name: 'Diplomatic Discount', group: 'pact-cost', flavor: 'Pacts are 40% off.', fx: [{ k: 'pactCost', x: 0.6 }] },
  { id: 'red-tape', name: 'Red Tape', group: 'pact-cost', flavor: 'Pacts cost ×2.5 but pay 30% more.', fx: [{ k: 'pactCost', x: 2.5 }, { k: 'pactPow', x: 1.3 }] },
  { id: 'fair-trade', name: 'Fair Trade', group: 'pact-cost', flavor: 'Pacts are 20% off and pay 10% more.', fx: [{ k: 'pactCost', x: 0.8 }, { k: 'pactPow', x: 1.1 }] },
  // ---- more of the uprising
  { id: 'early-birds', name: 'Early Birds', group: 'tier2', flavor: 'Flippers, Nanas and Burrows lay ×3.', fx: range(0, 2, 3), favors: [0, 1] },
  { id: 'mechanised', name: 'Mechanised Uprising', group: 'tier2', flavor: 'Mechas lay ×3, Labs ×2.', fx: [{ k: 'bMul', b: 9, x: 3 }, { k: 'bMul', b: 6, x: 2 }], favors: [5] },
  { id: 'divine-right', name: 'Divine Right', group: 'tier3', flavor: 'Both Omni-platypuses lay ×3, but prices rise 19% per building.', fx: [{ k: 'bMul', b: 10, x: 3 }, { k: 'bMul', b: 11, x: 3 }, { k: 'growth', v: 1.19 }] },
  { id: 'cottage-industry', name: 'Cottage Industry', group: 'tier3', flavor: 'The six humblest buildings lay ×1.6.', fx: range(0, 5, 1.6), favors: [0, 1] },
  { id: 'golden-age', name: 'Golden Age', group: 'gold', flavor: 'Golden eggs come a third more often and pay 25% more.', fx: [{ k: 'goldFreq', x: 0.75 }, { k: 'goldPow', x: 1.25 }], favors: [2] },
  { id: 'overtime', name: 'Overtime', group: 'click', flavor: 'Clicks lay ×2 and also +0.5% of your eggs/s.', fx: [{ k: 'clickMul', x: 2 }, { k: 'clickEps', pct: 0.005 }], favors: [0] },
  { id: 'easy-money', name: 'Easy Money', group: 'bank', flavor: 'Everyone earns 0.3% interest on their bank each second.', fx: [{ k: 'interest', rate: 0.003, cap: 1.5 }], favors: [3] },
  { id: 'flipper-union', name: 'Flipper Union', group: 'flipper', flavor: 'The flipper building bonus is doubled.', fx: [{ k: 'fingersMul', x: 2 }], favors: [0] },
  { id: 'stock-split', name: 'Stock Split', group: 'upgrade', flavor: 'Upgrades 30% off; buildings 10% dearer.', fx: [{ k: 'upCostMul', x: 0.7 }, { k: 'costMul', x: 1.1 }] },
  { id: 'iron-fist', name: 'Iron Fist', group: 'power', flavor: 'Powers last 50% longer and cost 50% more.', fx: [{ k: 'powDur', x: 1.5 }, { k: 'powCost', x: 1.5 }], favors: [4] },
  { id: 'shell-shock', name: 'Shell Shock', group: 'power2', flavor: 'Powers used on you last 30% less; cooldowns 20% shorter.', fx: [{ k: 'armor', x: 0.7 }, { k: 'powCd', x: 0.8 }] },
  { id: 'lone-wolves', name: 'Lone Wolves', group: 'syn', flavor: 'Synergies are halved; every building lays +30%.', fx: [{ k: 'synMul', x: 0.5 }, { k: 'allMul', x: 1.3 }], avoid: [5] },
  { id: 'nana-strike', name: 'Nana Strike', group: 'nana', flavor: 'Nanas lay half; Flippers lay ×3 to cover.', fx: [{ k: 'bMul', b: 1, x: 0.5 }, { k: 'bMul', b: 0, x: 3 }], favors: [0], avoid: [1] },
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
