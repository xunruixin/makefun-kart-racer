# Turbo Tumble GP — 3 tracks, 8 racers, 12 items, 4 modes, 15 achievements

[![Competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![Rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/xunruixin/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![Reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/xunruixin/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Built for the make.fun bounty [Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

An original cartoon kart racer in plain HTML/CSS/JavaScript — no build step, no
network requests, fully offline. Open `game/index.html` through any static file
server and race.

![Starting grid on Sunset Pier](screenshots/1-cover.jpg)
![Purple drift boost in the Neon Market](screenshots/2-drift.jpg)
![Item chaos on the final lap](screenshots/3-items.jpg)
![Podium, classification and achievements](screenshots/4-podium.jpg)

## What's in the game

- **3 tracks**, each with its own look and a surface that really bites:
  - **Sunset Pier** — seaside boardwalk at golden hour; sand drifts slow you, a pier jump launches you.
  - **Neon Market** — lantern-lit night bazaar; oil slicks send you sliding through S-bends.
  - **Frostpeak Pass** — snowy switchbacks; ice patches cut your grip, snow banks drag you down.
  - Every track has item-box rows, coin trails, checkpoint arches, a chequered finish gantry and a minimap outline.
- **8 racers** — you plus 7 rivals with personalities: Peppa Volt barges, Old Bram is metronome-steady,
  Miso hoards items, Drift King Dex lives sideways, Nana Turbo, Captain Kelp and Pudding each drive their own way.
  Three difficulties (Cruise / Race / Madness) tune their speed and mistake rate.
- **12 items** from glowing pick-up boxes, weighted by position so leaders get shields and
  last place gets fireworks: Turbo Pepper, Soap Bubble, Homing Lantern, Firecracker, Bubble Shield,
  Coin Magnet, Giant Tonic, Shrink Ray, Storm Bell, Comet Star, Spring Boots and Ink Squid.
  Two item slots, projectiles, traps and screen-splattering ink included.
- **4 modes**: Grand Prix (all 3 tracks, points table, champion), Single Race (track / laps / difficulty),
  Time Trial (ghost of your best lap plus checkpoint splits), Battle Arena (90 seconds, 3 balloons each,
  pop rivals with items to score).
- **15 achievements**, from Purple Haze (full-charge drift boost) to Last to First, saved between visits.
- **Driving feel**: drift through bends to charge a blue mini-turbo or a purple rocket, burn a nitro
  gauge filled by drifting, coins and air tricks, catch jumps and hold drift mid-air to flip for a boost,
  collect coins to raise your top speed, get spun out and drop them.

## Controls

| Action | Keys | Mouse |
| --- | --- | --- |
| Accelerate / brake | `W`/`S` or `↑`/`↓` | Hold button to accelerate |
| Steer | `A`/`D` or `←`/`→` | Move mouse left/right while holding |
| Drift (charge boost) | `Shift` or `Space` | — |
| Use item | `E` or `F` | — |
| Nitro | `Q` or `N` | — |
| Pause / restart / mute | `P` or `Esc` / `R` / `M` | Click menus and buttons |

Menus, mode/track/difficulty/lap pickers and the start button are all clickable.

## How it is built

`game/js/` is split by responsibility: `data.js` (tracks, racers, items, modes, achievements),
`track.js` (segment geometry and projection), `kart.js` (physics, drift, nitro, surfaces),
`ai.js` (rival personalities), `items.js` (pick-ups, projectiles, traps), `render.js`
(pseudo-3D chase camera, parallax scenery, kart sprites), `hud.js` (position/lap/times,
ranking tower, minimap, menu, podium), `audio.js` (synthesised engine, effects and music — no audio files),
`game.js` (main loop, modes, collisions, achievements).

Deterministic screenshot scenes live at `?shot=cover|drift|items|podium&seed=7`,
and `?autotest=1` runs the built-in checks (content counts, drift boost, item hits,
a full simulated race, Battle and Time Trial) and prints the result on the page.

All names, art, sounds and track layouts are original to this game.
