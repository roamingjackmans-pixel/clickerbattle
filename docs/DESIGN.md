# Clicker Battle: design as built

## The race
- Two players, each with their own giant egg and store. Both start from nothing. After a 3 s countdown, eggs flow.
- **Goal:** lay 1,000,000,000,000 eggs in all (`BAL.target`). Spending never lowers eggs laid; only your bank shrinks.
- The match is decided by whoever crosses first (ties go to whoever laid more that step). Giving up or leaving hands
  the win to the rival.
- Pace target: about 30 minutes. Bot races (Normal vs Normal, three Laws, `npm run balance`): median ~31 min.

## Eggs
- **Click** the egg: `(1 + flipper bonus × speed) × click multipliers + share of eggs/s` eggs. At most 16 clicks a second
  count (`BAL.maxCps`). Space clicks once per press; holding it does nothing.
- **Buildings** (12): Webbed Flipper 15, Nana Platypus 100, Riverbank Burrow 1K, Creek Dam 8K, Egg Hatchery 65K,
  Billabong Bank 500K, Electro-Bill Lab 4M, Venom Spur Dojo 32M, Platypus Parliament 250M, Mecha-Platypus 2B,
  Omniscient Platypus 16B, Omnipotent Platypus 125B. Price grows 17% per one owned (`BAL.costGrowth`). Base output
  gives a payback of 100–380 s before upgrades, × `BAL.speed` (0.27).
- **Golden eggs** pop up every 45–100 s (× golden frequency) and stay 12 s. Click: Lucky (45%: min(10% of bank,
  45 s of eggs/s) + 13), Egg Rush (30%: buildings ×3 for 30 s), Click Frenzy (15%: clicks ×15 for 10 s), Building Boom
  (10%: your most numerous building +5% per one owned for 30 s). Golden power/duration upgrades scale these.
- **Underdog bonus:** while you have laid 10% or less of your rival's eggs (once they have laid 10K), everything you lay
  (buildings and clicks) is ×1.3 (`BAL.underdog*`). It shows as a pill on your egg and ends once you pass 10%.

## The screen
Left: your egg, buffs and hits, and the eight powers. Middle: the race bar (log scale) with each side's estimated
time to finish at its current eggs/s, a you-vs-rival table (laid, eggs/s, egg clicks, upgrades, golden eggs, Pacts holding; the
leader's number in green) with who leads and by how much, your rival's buildings, buffs and hits, your platypus field,
and the log. Building cards show what one of each kind lays per second (two decimals under 1). Everything you can hover
(Laws, Shifts, egg buffs and hits, table heads) opens the game's own hover card, never a browser tooltip. Right:
upgrades (hover for exactly what they do; Shift+click locks one into a Locked zone below so it can't be bought,
Shift+click again brings it back; Pacts too; this screen only, never sent to the host; its header folds it to one line,
remembered on this device) and buildings (×1, ×10, ×100 or Max; Shift+click buys Max). The next Shift
is announced 30 s ahead with a toast and a chip in the top bar.

## Upgrades: shared building tiers + seven strategies (all data in `src/data/upgrades.ts`, `strategies.ts`)
Building tier upgrades (each building ×2 at 1, 5, 20, 40 owned and ×3 at 70; the first three flipper tiers also
double clicks) belong to no strategy: everyone buys them and they never close a Pact. Every other upgrade belongs to
one of seven strategies (the strip above the upgrades shows yours, with a count):

| Strategy | Paths | What it does |
| :- | :- | :- |
| Tap Army | Clicking, Flipper | Clicks ×1.5/×1.3/×2, clicks also lay 0.3–1.2% of eggs/s; flippers and clicks +0.05 per non-flipper building, ×2…×4 |
| Nana Network | Nana | Knitting Needles, one nana per building type (nanas ×2, that building +1% per nana), Union, Congress, Ascension |
| Gold Rush | Golden egg | More golden eggs, longer stays, longer and bigger buffs |
| Tycoon | Interest, Thrift | Bank interest: a meter of eggs/s that builds by 0.1% of your bank every second (each upgrade), up to 0.5–0.75× your eggs/s each; spending a share of the bank drains half that share, cheaper buildings and upgrades, slower price growth |
| Saboteur | Sabotage | Cheaper, quicker, longer powers, armour, and Dojos ×2/×3 |
| Engineers | Synergy | Pairs of buildings boost each other (+5% / +1% per one of the other), from Nana Treadmill up |
| Fancy Eggs | Egg variety | All buildings +5% to +25% each |

## Pacts (`src/data/pacts.ts`, numbers `PACT_*` in balance.ts)
- Every match has every Pact: all 35 sets of four strategies (`BAL.pactSize`; Grand Coalition makes it 21 sets of
  five, Tight-Knit 35 sets of three). No random deal: the Laws and Shifts change the route.
- A Pact is a ladder of eight tiers (Pinky Swear … Eternal Pact, 2K to 150B eggs, all buildings ×1.2 … ×2.2). Tiers
  show in the store, one at a time and in order, once you use at least two strategies (`BAL.pactMinUsed`), only for
  Pacts that span every strategy you use, once you have laid a quarter of the price.
- With N Pacts open to you (2 strategies: 10, 3: 4, 4: 1), each costs 1/N of its price, fixed when you buy it
  (`PlayerState.pactOpen`). Tier t's bonus ×x is split so all N together multiply to x ^ `BAL.pactTaper[t]`:
  the same as one full Pact at tier I, then less and less (tier VI: +60% against +80%, tier VIII: +74% against
  +120%). Four strategies (one Pact, in full) pay off most at the top.
- Buy an upgrade from a strategy a Pact does not span and that Pact breaks (stops paying). Store tiles warn: red !
  breaks a Pact you own, orange − closes Pacts open to you. While you hold Pacts, the strategy row rings (green) the
  strategies every one of them spans: what you can still buy from without breaking any.
- Result (`docs/balance/paths.md`, skilled player alone): best plan of 4 ~35 min, of 3 ~40, of 2 ~44 (the best pair,
  Tap Army + Engineers, ~34), buying everything (no Pacts) ~51. One strategy alone opens no Pacts and does not finish.

## Laws (three of fifty per match, different groups) and Shifts (every 5 min, shown 30 s early)
50 Laws and 19 Shifts (`src/data/modifiers.ts`), all made of the same effects as upgrades: Click Revolution, Tap Tax,
Nanas Rule, Gold Rush, Gold Embargo, Golden Touch, Flipper Fever, Inflation, Mass Production, Hoarders' Law, Cheap
Shots, Peace Accord, Big/Small Is Beautiful, Middle Class Boom, Synergy Season, Upgrade Famine/Fair; one per
strategy at half price (Army Day, Knitting Circle, Gold Standard, Tax Break, Saboteurs' Guild, Engineering Expo, Egg
Fair); focus Laws (Specialists' Charter, Rule of Three, Jack of All Trades); Pact Laws (Grand Coalition: Pacts span
five; Tight-Knit: three; Treaty Season: Pacts 25% off and +25%, upgrades +25%; Cold War: Pacts +50%, powers half price; Blood Oath; Ironclad Contracts: never break;
Diplomatic Discount; Red Tape; Fair Trade); and more (Early Birds, Mechanised Uprising, Divine Right, Cottage
Industry, Golden Age, Overtime, Easy Money, Flipper Union, Stock Split, Iron Fist, Shell Shock, Lone Wolves, Nana
Strike). Each Law says which strategies it helps or hurts. Shifts include
Heatwave, Lazy Sunday, Monsoon, Clearance Sale, Price Gouging, Tax Holiday, Market Crash, Golden Hour, Gold Drought,
Spur Season, Truce, Electric Storm, Night Shift, Assembly Line, Pilgrimage, Flipper Frenzy, Bull Market, Dojo
Tournament, Old Meets New. Each Law alone keeps bot races under 50 min (`docs/balance/report.md`).

## Powers (keys 1–8)
Unlock 90 s into the race. Each costs a share of the eggs **you** have laid (paid from your bank). Using any power
starts a shared 60 s cooldown.
| Power | Cost | Effect on the rival |
| :- | -: | :- |
| Bill Clamp | 3% | No clicking for 10 s |
| Shop Shutters | 4% | No buying for 15 s |
| Signal Jam | 2% | No powers for 45 s |
| Mud Slide | 5% | Buildings lay half for 20 s |
| Egg Heist | 3% | Steal 8% of their bank (at most 90 s of their eggs/s) |
| Fog Bank | 2% | Fog over their egg for 60 s: golden eggs still come but are invisible and silent (bots find 5% as many, by luck) |
| Price Hike | 3% | Buildings +50% for 20 s |
| Burrow Down | 3% | (on you) blocks the next power within 30 s |

## Computer rivals
Easy 4 clicks/s, sees half the golden eggs, sloppy buys. Normal 7 clicks/s, 85% of golden eggs, good buys. Hard
10 clicks/s, near-perfect buys, sabotages more. At their first think they pick a plan of strategies from the
Pacts and the Laws (`planScore` in `src/core/bot.ts`, fitted to `npm run paths`; Easy buys everything half the
time), then buy by payback time inside it, Pacts their whole plan fits in included. They use powers now and then.

## Online
Shoallhell room relay, 2 seats. Host runs the rules at 10 steps/s and sends the whole state every 200 ms; the guest
sends intents (clicks batched every 100 ms) and shows its clicks at once. A guest who drops is played by a Normal bot
until they return; leaving on purpose forfeits. Friends can be invited from the room.

## Profile
Settings and lifetime stats (races, wins by difficulty, online record, fastest win, eggs, clicks, golden eggs,
powers) on the device, synced to the account when signed in (counters merge by taking the larger).
