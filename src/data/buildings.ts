// The 12 buildings, cheapest first. `eps` is eggs per second each, before upgrades and BAL.speed.
// Systems never special-case an id: index 0 is the "flipper" slot only through the `fingers` effect.

export interface BuildingDef {
  id: string;
  name: string;
  plural: string;
  cost: number;
  eps: number;
  desc: string;
  /** body / accent colours for the art */
  body: string;
  accent: string;
}

export const BUILDINGS: BuildingDef[] = [
  { id: 'flipper', name: 'Webbed Flipper', plural: 'Flippers', cost: 15, eps: 0.1, desc: 'A spare flipper that pats the egg for you.', body: '#b0763f', accent: '#e8a04a' },
  { id: 'nana', name: 'Nana Platypus', plural: 'Nanas', cost: 100, eps: 1, desc: 'Knits egg cosies. Lays a lot, for her age.', body: '#b0763f', accent: '#d9d4cc' },
  { id: 'burrow', name: 'Riverbank Burrow', plural: 'Burrows', cost: 1_000, eps: 8, desc: 'A cosy hole in the bank where eggs simply appear.', body: '#8a5a2b', accent: '#6fbf4a' },
  { id: 'dam', name: 'Creek Dam', plural: 'Dams', cost: 8_000, eps: 53, desc: 'Turns a whole creek into egg pressure.', body: '#9b6b3b', accent: '#4aa3d8' },
  { id: 'hatchery', name: 'Egg Hatchery', plural: 'Hatcheries', cost: 65_000, eps: 370, desc: 'Conveyor belts, hard hats, tiny goggles.', body: '#b0763f', accent: '#ffcc33' },
  { id: 'bank', name: 'Billabong Bank', plural: 'Banks', cost: 500_000, eps: 2_500, desc: 'Eggs saved are eggs earned. Its upgrades pay interest.', body: '#7c5a3a', accent: '#2e8b57' },
  { id: 'lab', name: 'Electro-Bill Lab', plural: 'Labs', cost: 4_000_000, eps: 17_400, desc: 'Platypuses sense electricity with their bills. Now they make it.', body: '#b0763f', accent: '#5ad1ff' },
  { id: 'dojo', name: 'Venom Spur Dojo', plural: 'Dojos', cost: 32_000_000, eps: 123_000, desc: 'Masters of the ankle spur. Its upgrades sharpen your sabotage.', body: '#a0522d', accent: '#e63946' },
  { id: 'parliament', name: 'Platypus Parliament', plural: 'Parliaments', cost: 250_000_000, eps: 860_000, desc: 'The uprising has a constitution now. Motion carried.', body: '#b0763f', accent: '#7b2cbf' },
  { id: 'mecha', name: 'Mecha-Platypus', plural: 'Mechas', cost: 2_000_000_000, eps: 6_250_000, desc: 'Forty feet of brass, rivets and attitude.', body: '#8d99ae', accent: '#ef8354' },
  { id: 'omniscient', name: 'Omniscient Platypus', plural: 'Omniscients', cost: 16_000_000_000, eps: 45_700_000, desc: 'Sees every egg that ever was, or will be.', body: '#5f4bb6', accent: '#ffd23f' },
  { id: 'omnipotent', name: 'Omnipotent Platypus', plural: 'Omnipotents', cost: 125_000_000_000, eps: 329_000_000, desc: 'Wills eggs into being. The uprising is complete.', body: '#8e44ad', accent: '#ffd23f' },
];

export const NB = BUILDINGS.length;
