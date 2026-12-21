// One effect language for upgrades, Laws, Shifts and golden-egg buffs. Systems read effects, never ids.
import { BAL } from './balance';
import { BUILDINGS } from './buildings';
import { STRATEGIES } from './strategies';

export type Effect =
  /** building b output ×x */
  | { k: 'bMul'; b: number; x: number }
  /** every building's output ×x */
  | { k: 'allMul'; x: number }
  /** eggs per click ×x */
  | { k: 'clickMul'; x: number }
  /** +n eggs per click */
  | { k: 'clickAdd'; n: number }
  /** each click also lays pct (0.01 = 1%) of your eggs per second */
  | { k: 'clickEps'; pct: number }
  /** flippers and clicks gain +n eggs for every non-flipper building you own */
  | { k: 'fingers'; n: number }
  /** the fingers bonus ×x */
  | { k: 'fingersMul'; x: number }
  /** building b output +pct (0.01 = 1%) for every `from` building you own */
  | { k: 'syn'; b: number; from: number; pct: number }
  /** every syn bonus ×x */
  | { k: 'synMul'; x: number }
  /** time between golden eggs ×x */
  | { k: 'goldFreq'; x: number }
  /** golden buffs last ×x */
  | { k: 'goldDur'; x: number }
  /** golden payouts ×x */
  | { k: 'goldPow'; x: number }
  /** golden eggs stay on screen ×x */
  | { k: 'goldStay'; x: number }
  /** building prices ×x (all, or only building b) */
  | { k: 'costMul'; x: number; b?: number }
  /** upgrade prices ×x */
  | { k: 'upCostMul'; x: number }
  /** price growth per building owned is this (the lowest one wins) */
  | { k: 'growth'; v: number }
  /** bank interest: a meter of eggs/s that builds by rate × your bank each second, up to cap × your eggs/s */
  | { k: 'interest'; rate: number; cap: number }
  /** your powers cost ×x */
  | { k: 'powCost'; x: number }
  /** your power cooldown ×x */
  | { k: 'powCd'; x: number }
  /** your powers last ×x on your rival */
  | { k: 'powDur'; x: number }
  /** powers used on you last ×x */
  | { k: 'armor'; x: number }
  /** nobody can use powers */
  | { k: 'noPowers' }
  /** no golden eggs */
  | { k: 'noGold' }
  /** a Pact's bonus: every building lays ×x (scaled by pactPow) */
  | { k: 'pact'; x: number }
  /** Pact bonuses ×x (the part above 1) */
  | { k: 'pactPow'; x: number }
  /** Pact prices ×x */
  | { k: 'pactCost'; x: number }
  /** Pacts never break */
  | { k: 'pactKeep' }
  /** upgrades of strategy s cost ×x */
  | { k: 'stratCost'; s: number; x: number }
  /** every building lays ×x while you use at most max strategies */
  | { k: 'focus'; max: number; x: number }
  /** every building lays ×x for each strategy you use */
  | { k: 'wide'; x: number };

const B = (b: number): string => BUILDINGS[b]?.plural ?? '?';
const pct = (x: number): string => `${Math.round(x * 1000) / 10}%`;
const mul = (x: number): string => (x >= 1 ? `×${Math.round(x * 100) / 100}` : `−${Math.round((1 - x) * 100)}%`);

/** plain words for one effect, as a player reads it */
export function describeEffect(e: Effect): string {
  switch (e.k) {
    case 'bMul':
      return e.x >= 1 ? `${B(e.b)} lay ${mul(e.x)}` : `${B(e.b)} lay ${mul(e.x)}`;
    case 'allMul':
      return e.x >= 1 ? `All buildings lay +${Math.round((e.x - 1) * 100)}%` : `All buildings lay ${mul(e.x)}`;
    case 'clickMul':
      return e.x >= 1 ? `Clicks lay ${mul(e.x)}` : `Clicks lay ${mul(e.x)}`;
    case 'clickAdd':
      return `+${e.n} eggs per click`;
    case 'clickEps':
      return `Each click also lays ${pct(e.pct)} of your eggs/s`;
    case 'fingers':
      return `Flippers and clicks +${e.n} for every non-flipper building`;
    case 'fingersMul':
      return `Flipper building bonus ${mul(e.x)}`;
    case 'syn':
      return `${B(e.b)} +${pct(e.pct)} for each of your ${B(e.from)}`;
    case 'synMul':
      return `Synergy bonuses ${mul(e.x)}`;
    case 'goldFreq':
      return e.x < 1 ? `Golden eggs ${Math.round((1 / e.x - 1) * 100)}% more often` : `Golden eggs ${Math.round((1 - 1 / e.x) * 100)}% rarer`;
    case 'goldDur':
      return `Golden buffs last ${mul(e.x)}`;
    case 'goldPow':
      return `Golden payouts ${mul(e.x)}`;
    case 'goldStay':
      return `Golden eggs linger ${mul(e.x)}`;
    case 'costMul':
      return `${e.b === undefined ? 'Buildings' : B(e.b)} cost ${e.x < 1 ? `${Math.round((1 - e.x) * 100)}% less` : `${Math.round((e.x - 1) * 100)}% more`}`;
    case 'upCostMul':
      return `Upgrades cost ${e.x < 1 ? `${Math.round((1 - e.x) * 100)}% less` : `${Math.round((e.x - 1) * 100)}% more`}`;
    case 'growth':
      return `Each building bought raises its price ${Math.round((e.v - 1) * 100)}% (normally ${Math.round((BAL.costGrowth - 1) * 100)}%)`;
    case 'interest':
      return `Bank interest: builds by ${pct(e.rate)} of your bank every second, up to +${e.cap}× your eggs/s. The bigger your bank, the faster it fills; spending drains it by the share you spend`;
    case 'powCost':
      return `Your powers cost ${mul(e.x)}`;
    case 'powCd':
      return `Power cooldown ${mul(e.x)}`;
    case 'powDur':
      return `Your powers last ${mul(e.x)} on your rival`;
    case 'armor':
      return `Powers used on you last ${mul(e.x)}`;
    case 'noPowers':
      return 'Nobody can use powers';
    case 'noGold':
      return 'No golden eggs appear';
    case 'pact':
      return `All buildings lay ×${Math.round(e.x * 100) / 100} while the Pact holds`;
    case 'pactPow':
      return `Pact bonuses ${mul(e.x)}`;
    case 'pactCost':
      return `Pacts cost ${e.x < 1 ? `${Math.round((1 - e.x) * 100)}% less` : `${Math.round((e.x - 1) * 100)}% more`}`;
    case 'pactKeep':
      return 'Pacts never break';
    case 'stratCost':
      return `${STRATEGIES[e.s]?.name ?? '?'} upgrades cost ${e.x < 1 ? `${Math.round((1 - e.x) * 100)}% less` : `${Math.round((e.x - 1) * 100)}% more`}`;
    case 'focus':
      return `Using at most ${e.max} strateg${e.max === 1 ? 'y' : 'ies'}: all buildings lay ${mul(e.x)}`;
    case 'wide':
      return `All buildings lay +${Math.round((e.x - 1) * 100)}% for every strategy you use`;
  }
}

export function describe(fx: Effect[]): string {
  return fx.map(describeEffect).join('. ');
}
