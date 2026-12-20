# Clicker Battle: design as built

## The race
- Two players, each with their own giant egg and store. Both start from nothing. After a 3 s countdown, eggs flow.
- **Goal:** lay 1,000,000,000,000 eggs in all (`BAL.target`). Spending never lowers eggs laid; only your bank shrinks.
- The match is decided by whoever crosses first (ties go to whoever laid more that step). Giving up or leaving hands
  the win to the rival.
- Pace target: about 30 minutes. Bot races (Normal vs Normal, `npm run balance`): median 29.7 min.

## Eggs
- **Click** the egg: `(1 + flipper bonus) × click multipliers + share of eggs/s` eggs. At most 16 clicks a second
  count (`BAL.maxCps`). Space clicks once per press; holding it does nothing.
- **Buildings** (12): Webbed Flipper 15, Nana Platypus 100, Riverbank Burrow 1K, Creek Dam 8K, Egg Hatchery 65K,
  Billabong Bank 500K, Electro-Bill Lab 4M, Venom Spur Dojo 32M, Platypus Parliament 250M, Mecha-Platypus 2B,
  Omniscient Platypus 16B, Omnipotent Platypus 125B. Price grows 15% per one owned. Base output gives a payback of
  100–380 s before upgrades, × `BAL.speed` (0.64).
- **Golden eggs** pop up every 45–100 s (× golden frequency) and stay 12 s. Click: Lucky (45%: min(10% of bank,
  45 s of eggs/s) + 13), Egg Rush (30%: buildings ×3 for 30 s), Bill Frenzy (15%: clicks ×15 for 10 s), Building Boom
  (10%: your most numerous building +5% per one owned for 30 s). Golden power/duration upgrades scale these.

## The screen
Left: your egg, buffs and hits, and the eight powers. Middle: the race bar (log scale) with each side's estimated
time to finish at its current eggs/s, your rival's buildings, buffs and hits, your platypus field, and the log. Right:
upgrades (hover for exactly what they do) and buildings (×1, ×10, ×100 or Max; Shift+click buys Max). The next Shift
is announced 30 s ahead with a toast and a chip in the top bar.

## Upgrades: ten paths (124 upgrades, all data in `src/data/upgrades.ts`)
| Path | What it does |
| :- | :- |
| Building tiers | Each building ×2 at 1, 5, 20, 40 owned and ×3 at 70 (first three flipper tiers also double clicks) |
| Clicking | Click ×2/×2/×3 early, then clicks also lay 1–4% of eggs/s each (13% in all) |
| Flipper | Flippers and clicks +0.1 for every non-flipper building, then ×2, ×3, ×4, ×4, ×5 |
| Nana | One nana per building type (nanas ×2, that building +0.4% per nana), Nana Union/Congress, Ascension ×5 |
| Golden egg | More golden eggs, longer stays, longer and bigger buffs |
| Interest | Billabong Bank pays +0.2–1% of your bank per second, capped at 0.5–2.5× your eggs/s |
| Synergy | Pairs of buildings boost each other (+5% / +1% per one of the other) |
| Egg variety | All buildings +5% to +25% |
| Sabotage | Cheaper, quicker, longer powers; armour against your rival's |
| Thrift | Buildings up to 31% cheaper, upgrades 19% cheaper |

## Laws (two per match, different groups) and Shifts (every 5 min, shown 30 s early)
18 Laws and 19 Shifts (`src/data/modifiers.ts`), all made of the same effects as upgrades: Click Revolution, Tap Tax,
Nanas Rule, Gold Rush, Gold Embargo, Golden Touch, Flipper Fever, Inflation, Mass Production, Hoarders' Law, Cheap
Shots, Peace Accord, Big/Small Is Beautiful, Middle Class Boom, Synergy Season, Upgrade Famine/Fair. Shifts include
Heatwave, Lazy Sunday, Monsoon, Clearance Sale, Price Gouging, Tax Holiday, Market Crash, Golden Hour, Gold Drought,
Spur Season, Truce, Electric Storm, Night Shift, Assembly Line, Pilgrimage, Flipper Frenzy, Bull Market, Dojo
Tournament, Old Meets New. Each Law alone keeps bot races within 25–35 min (`docs/balance/report.md`).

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
| Fog Bank | 2% | No golden eggs for 60 s |
| Price Hike | 3% | Buildings +50% for 20 s |
| Burrow Down | 3% | (on you) blocks the next power within 30 s |

## Computer rivals
Easy 4 clicks/s, sees half the golden eggs, sloppy buys. Normal 7 clicks/s, 85% of golden eggs, good buys. Hard
10 clicks/s, near-perfect buys, sabotages more. All buy by payback time; they use powers now and then.

## Online
Shoallhell room relay, 2 seats. Host runs the rules at 10 steps/s and sends the whole state every 200 ms; the guest
sends intents (clicks batched every 100 ms) and shows its clicks at once. A guest who drops is played by a Normal bot
until they return; leaving on purpose forfeits. Friends can be invited from the room.

## Profile
Settings and lifetime stats (races, wins by difficulty, online record, fastest win, eggs, clicks, golden eggs,
powers) on the device, synced to the account when signed in (counters merge by taking the larger).
