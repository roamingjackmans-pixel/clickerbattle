# Decisions

- **D1 Brief → defaults.** Owner picked: bold-cartoon art (sample A), room code + friends + computer rivals, platypus
  eggs as the currency, no FlashGames mode (it is a 1v1 game). Desktop only, so no PWA or service worker.
- **D2 Borrowed in spirit.** From Cookie Clicker: the big clickable thing, buildings with 15% price growth, tiered
  building upgrades, "thousand fingers" (our Flipper path), grandma-type synergies (our Nanas), golden cookies (our
  golden eggs: Lucky, Rush, Frenzy, Boom). From Bloons TD Battles 2: two players racing side by side, sabotage you pay
  for out of your own economy, a shared cooldown, and a shield to answer it. No names, art or numbers copied.
- **D3 Race to eggs laid, not eggs banked.** Spending never sets you back, so building is always worth it, and powers
  that cost a share of eggs laid scale with the match on their own.
- **D4 Laws + Shifts as effects.** Every modifier is a list of the same effects upgrades use, so new ones are data.
  Laws come from different groups so they never cancel out (e.g. Gold Rush with Gold Embargo).
- **D5 Pace.** `BAL.speed = 0.64` and the per-Law tuning give a 29.7 min median for Normal bots. Gold Embargo gets
  +80% to make up for golden eggs (they are worth ~+80% to a good player).
- **D6 Click cap 16/s.** Stops autoclickers deciding online races; a fast human is 8–12/s.
- **D7 Host advantage.** The host runs the rules, so it has no lag on its own clicks; the guest's clicks show at once
  locally and arrive ~1 round trip later. Accepted for a 30-minute race.
- **D8 Dropped guests.** A Normal bot keeps their seat until they return (no win by a Wi-Fi blip); leaving on purpose
  forfeits. A host refresh ends the match (not saved): matches are not saved anywhere.
- **D9 Bot paths.** Bots buy by payback time with a small bias toward a favoured path in sims; every path stays within
  a minute of the others, so no single route wins every match; the Laws decide.
- **D10 Ports and id.** Game id `cb`, dev 5198 / preview 4198, e2e 5199. URL folder `clickerbattle` (never rename).
- **D11 Seven strategies, shared building tiers.** The 56 single-path and two-path builds grouped into seven
  strategies: Tap Army (clicking + flippers), Nana Network, Gold Rush, Tycoon (interest + thrift), Saboteur, Engineers
  (synergies) and Fancy Eggs. Building tier upgrades stay shared: splitting them by building made any strategy without
  the top buildings unplayable. Each strategy got a cheap opener so all can start in the first minute.
- **D12 Pacts are the only thing that makes focus beat buying everything.** Each match deals six random four-strategy
  Pacts; a Pact is visible and working only while all your upgrades fit inside it. It pays its bonus × the share of
  its strategies you use, so 2 of 4 earn half and all 4 earn in full: pairs see more Pacts, fours get more upgrades.
  The deal is per match (not per Shift) so a plan can be made in the first minute; tiers appear in order so the store
  only ever shows what you could buy now.
- **D13 Pace with Pacts.** Pacts multiply production, so `BAL.speed` dropped to 0.27 and building prices grow 17% per
  one owned; the flipper bonus on clicks runs at `BAL.speed` too so clicking does not dominate. Normal-bot median ~31
  min with three Laws; a single Law alone runs slower (most Laws are buffs).
- **D14 Fifty Laws, three per match.** New Laws favour one strategy (half-price upgrades), reward focus or breadth, or
  change the Pact deal (count, size, strength, price, Ironclad). Each lists the strategies it helps or hurts so the
  store and bots can plan around it.
- **D15 Fog Bank hides, it does not cancel.** Stopping golden eggs for 60 s cost the victim ~a fifth of their golden
  eggs for 2% of the attacker's eggs: too strong. Now the eggs still come under fog but are invisible and silent (first
  tried faint; fully hidden reads clearer). A click on the right spot still catches one; bots find 5% of what they
  normally would. The Shift heads-up has its own sound, so the golden chime only ever means a golden egg.
- **D16 Underdog bonus.** A player at or under 10% of the rival's eggs laid gets everything ×1.3 until they pass 10%
  (first 1%, raised so it helps anyone clearly behind, not only a rout). It only
  starts once the leader has laid 10K, so the first seconds of a race never trigger it. It keeps a lopsided match
  (a beginner against Hard, a long sabotage streak) from feeling over; at 10× behind it rarely changes the winner.
- **D17 Every Pact in every match (undone by D20).** Dealing six random Pacts often left a pair of strategies with no Pact at all
  (Tap Army + Saboteur greyed out), and the owner wants the Laws and Shifts to be what changes each game. So all 35
  four-strategy sets are Pacts, always. With that many, a pair would see 10 ladders and a four just one, so price and
  pay split by how many are open to you (1/N each, fixed at purchase so you cannot buy cheap at two strategies and
  cash in at four). Pacts appear from the second strategy on, so the store is not flooded with 20 tiles after the
  first upgrade. Bots now buy only Pacts their whole plan fits in. Treaty Season and Cold War, which changed the Pact
  count, became Pact-price Laws. A green ring on the strategy row shows what every Pact you hold still allows.
- **D18 Interest builds from the bank.** Interest used to be min(bank × rate, cap × eggs/s): once the bank passed
  the knee it paid the cap whatever the bank, so it only ever tracked eggs/s. Now it is a meter: each second it
  builds by rate × your bank (0.1% per upgrade), up to cap × eggs/s (one upgrade at 100 eggs/s: 50/s), so a big
  bank fills it in seconds and a small one slowly. Spending a share of the bank drains half that share of the meter,
  so Tycoon still means keeping a bank (without that it would be a free, permanent ×1.5 per upgrade).
- **D19 Fewer strategies get less at the top Pact tiers.** A Pact used with only some of its strategies paid that
  share of every tier's bonus, so two strategies kept half the value all the way up. Now a share s pays x ^ (s ×
  taper), the taper falling from 1 at tier I to 0.7 at tier VIII: two of four get about half at tier I but +27%
  against +80% at tier VI, so filling out all four of a Pact's strategies is what the top tiers reward.
- **D20 Back to six dealt Pacts.** All 35 Pacts every match (D17) made the store a wall of small Pact tiles and every
  match the same; the owner asked for a few Pacts per run again. The deal of six (and the Laws that change it) is
  back, with the old price and pay rules plus the D19 taper. Kept from D17: the green rings, and bots buying only
  Pacts their whole plan fits in. Some pairs of strategies share no Pact in a given match; that is part of the deal.
