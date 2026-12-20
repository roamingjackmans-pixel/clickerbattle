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
