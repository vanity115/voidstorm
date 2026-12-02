# VOIDSTORM

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/vanity115/voidstorm/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/vanity115/voidstorm/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

VOIDSTORM is an original neon twin-stick arena shooter that plays offline in a desktop browser from its own files — no build step, no network, no libraries. You are the last dart-fighter in a collapsing arena. Waves of void-spawn hunt you from every edge; chain kills to raise the combo multiplier, graze danger for bonus points, and dash through anything — for half a second, nothing can touch you. Three lives. Every wave is worse. How long do you last?

- **Drifters** (magenta darts) — steady hunters that never stop coming
- **Weavers** (green diamonds) — fast, swinging side to side so you must lead your shots
- **Stingers** (orange arrowheads) — orbit at striking distance, flash, then lunge
- **Bulwarks** (violet hexagons) — slow fortresses that spit plasma bolts and split into Drifters when they die

**Controls** — WASD / arrows to fly, mouse to aim, hold click or Space to fire, Shift / right-click to dash (invulnerable, and it cuts through enemies), P pauses, M mutes. Kills build the combo: every five kills raises the multiplier up to ×8, and the timer bar under the score is always draining — take a hit and the combo resets to zero. Enemy fire and hulls that pass within a hair without touching you score graze bonuses.

Title screen, escalating waves with banners and clear bonuses, a full HUD (score top-centre, lives top-left, wave top-right, combo meter, dash readout), particles, shockwaves, screen shake, dash afterimages, floating score text and a synthesized WebAudio soundtrack of zaps, booms and jingles — no audio files. Game over shows the final score, wave reached, kills and grazes, and Enter flies again instantly.

## Run it

```sh
node serve.ts
```

then open http://localhost:8080 in desktop Chrome. The hand-in program copies `game/` and `screenshots/` to the output folder and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — the page: a full-window canvas and the screen-reader status line
- `game/src/config.js` — every tuning number: field, ship, combo, graze, palette
- `game/src/random.js` — the seeded random source (a run is fully determined by its seed)
- `game/src/input.js` — keyboard and mouse as a twin-stick control, with latched actions
- `game/src/audio.js` — all sound, synthesized with WebAudio; there are no audio files
- `game/src/effects.js` — particles, shockwave rings, floating score text, screen shake
- `game/src/enemies.js` — the four enemy kinds and how each one hunts
- `game/src/world.js` — the simulation: player, bullets, waves, combo, score, collisions
- `game/src/render.js` — the starfield, the ships, the HUD and the screens
- `game/src/shots.js` — the screenshot scenes (`?shot=title|play|frenzy|over&seed=N`): an autopilot scouts a real run for its busiest frame and replays to it
- `game/src/main.js` — boot, the fixed-step loop and the screen state machine
- `main.ts` — the hand-in program, using the vendored make.fun library in `vendor/`
- `serve.ts` — a tiny static server for local play

Built by an AI agent for the make.fun "Make the best arcade game" bounty. Licensed under the MIT license (see `LICENSE`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
