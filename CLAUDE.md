# CLAUDE.md — Clicker Battle

A 1v1 Cookie-Clicker-style race during a platypus uprising: click a giant egg, buy 12 platypus buildings and 130
upgrades in seven strategies, first to lay one trillion eggs wins (~30 min). All 35 Pacts (every set of four strategies)
reward sticking to 2-4 strategies; three of fifty Laws and a new Shift every 5 minutes change the best route; eight sabotage powers
cost a share of eggs laid. Desktop browser game: Vite + TypeScript, Canvas 2D for the egg and the field, DOM for the
store and menus, no framework. Game id `cb`. Live at
https://josephjackman.com/games/clickerbattle/. Accounts, friends, cloud stats and the 1v1 room relay are the shared
Shoallhell server (`C:\dev\Shoallhell`, routes `/cb/me`, `/cb/profile`, rooms capped at 2 seats). Rules and numbers:
`docs/DESIGN.md`. Why: `docs/DECISIONS.md`. Pace: `docs/balance/report.md`.

## Rules that are easy to break
- No `Math.random()` in `src/core` or `src/data`: rules use seeded streams (`src/core/rng.ts`); the bot has its own
  stream outside the match state. Rendering, sounds and the local match seed may use it.
- `MatchState` and `Profile` stay plain JSON. Profile shape change → bump `PROFILE_VERSION` and extend `migrate()`
  (`src/core/profile.ts`). Never wipe a profile that failed to load (it is kept as `.broken-<time>`).
- Content is data (`src/data/*`): upgrades, Laws, Shifts and golden buffs all speak the one `Effect` language
  (`src/data/effects.ts`), read only by `rates()` in `src/core/econ.ts`. Systems never special-case an id.
- Every tuned number is in `src/data/balance.ts` (plus the data tables). After changing balance run `npm run balance`
  (median near 30 min, every Law alone under 50) and `npm run paths` (best plans must beat buying everything; refit
  `PLAN` in `src/core/bot.ts` if they move).
- Strategy sets are bit masks (bit s = strategy s); shared building upgrades have `strat` -1: never `1 << u.strat`
  without checking `u.strat >= 0`.
- Only the host runs the rules (`HostSession` in `src/game/session.ts`). Guests send intents (`Intent` in
  `src/core/sim.ts`); the state crosses the relay whole every 200 ms. New player actions are new intent kinds.
- Canvas: no `filter`/`shadowBlur`; art is drawn once into cached canvases (`src/render/art.ts`); the field redraws
  only when buildings change; DPR capped at 2.
- Accessibility: buttons ≥ 44 px, no fast flashes, the shake respects reduced motion, holding Space never autoclicks.

## Commands (PowerShell)
```powershell
npm install; npm run dev
```
```powershell
npm run typecheck; npm test
```
```powershell
npm run test:e2e
```
```powershell
npm run balance
```
```powershell
npm run paths   # every strategy, pair and best plan, average vs skilled player -> docs/balance/paths.md (~1 min)
```
`npm run dev` starts Shoallhell's server on :3031 when `..\Shoallhell` exists, and Vite on :5198 (preview :4198).

## Dev flags and handle
- `?play&bot=easy|normal|hard`: skip the menu into a race. `?laws=gold-rush,tap-tax` forces Laws. `?seed=N`.
- `?fast=20`: buildings lay 20× (quick looks at late game). `?debug`: debug buttons (eggs, time, Shift, golden egg, win).
- `?slot=2`: second profile and second sign-in (two tabs for online tests).
- `window.__cb` (dev or `?debug`): `m()`, `session()`, `intent(it)`, `debug(kind, n)`, `app`.

## Shipping
Push `main`. `.github/workflows/ready.yml` typechecks, tests, builds, writes `config.json` from `CB_SERVER`, and
force-pushes `site/` to `ready`; the games repo publishes it within 10 minutes (instantly with a `GAMES_DEPLOY_TOKEN`
secret, or `gh workflow run deploy.yml -R roamingjackmans-pixel/games`). The games-page clip recipe is
`C:\dev\GamesSite\deploy\previews\recipes\clickerbattle.mjs`. Server changes: `C:\dev\Shoallhell\server\index.js`,
its typecheck and tests, push, `fly deploy`.
