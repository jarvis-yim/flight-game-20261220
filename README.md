[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/jarvis-yim/flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/jarvis-yim/flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Ember Coast — Canyon Rescue Run

A side-scrolling rescue flight game set over a sunset canyon coast. You pilot a
red-cross rescue plane that never stops moving forward: climb, dive and work
the throttle to thread golden rings, scoop up waving survivors, and keep an
eye on the fuel gauge — fast flying and hard climbs burn more. Skimming the
canyon floor doubles every point (DECK ×2), but the floor, the cliff shelves,
flak turrets, balloon mines and hostile scouts all punish greed. Every third
sector an armored airship blocks the coast, lobbing flak volleys and launching
escorts; bring it down to fly on.

## Features

- Endless escalating sectors with procedural canyon terrain and cliff shelves
- Ring slaloms with a combo multiplier, survivor rescues, deck-skimming bonus
- Fuel management: throttle and climb rate trade directly against range
- Four hazard types (scouts, aces that shoot back, flak turrets, mines) plus
  an armored-airship boss every 3rd sector
- Powerups: fuel, hull repair, shield, twin guns, bonus stars
- Three difficulties (Easy / Normal / Hard) with different score multipliers
- Fully synthesized WebAudio engine hum, gunfire, flak and a dusk-cruise
  bassline — no audio files; all art is procedural canvas drawing
- Seeded runs via `?seed=` and screenshot scenes via `?shot=cover|play|boss|end`

## Controls

- **↑ / ↓** or **W / S** — climb and dive
- **← / →** or **A / D** — throttle down / up (faster burns more fuel)
- **SPACE** (or J / X) — fire
- **Mouse / touch** — hold to steer toward your pointer and fire; hold near
  the right edge for full throttle, near the left edge to slow down
- **P / ESC** — pause · **M** — mute · **R** — instant restart
- **1 / 2 / 3** on the title screen — pick Easy / Normal / Hard

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Or just open `game/index.html` in a desktop browser — the game is fully
static, makes no network requests, and needs no build step.

To produce the make.fun submission output locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell; `game/src/` holds the modules:
  `main.js` (screens, HUD, input), `world.js` (simulation), `art.js`
  (procedural drawing), `audio.js` (synthesized sound), `rng.js` (seeded RNG)
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via the vendored library in `vendor/`
- `serve.ts` — tiny local static server for `game/`
- `shots.json` — the screenshot scenes used for `screenshots/`

MIT licensed; see `LICENSE`.
