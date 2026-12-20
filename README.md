# makefun-flight-20261219

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/realwangyu-maker/makefun-flight-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/realwangyu-maker/makefun-flight-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Skylark Run** — a little chase-view flight game over a green valley: snow-capped
ridges, a winding river, pine woods and a skein of geese. Thread 8 golden rings,
mind your stall speed and fuel, ride out the valley gusts, then line up with the
runway, slow down and land gently for a touchdown bonus. Lit instruments
throughout: altitude, airspeed and heading on the HUD, a compass tape, an
attitude indicator, throttle and fuel bars, and a next-ring guide. Keyboard and
mouse, WebAudio engine hum and chimes, no libraries and no network requests.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. Controls: ↑/W climb, ↓/S dive,
←→/A D bank, Shift/Ctrl throttle, Space boost, mouse steers while held,
P pause, M mute, R restart.

Hand-in (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
