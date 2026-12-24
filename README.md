# Wayfarer Vale

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/helloworld-x3/wayfarer-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/helloworld-x3/wayfarer-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A cozy open-world errand in a hand-drawn valley. The parcels have scattered,
the beacons have gone dark, and Elder Mara is waiting in Emberwick Market.
Explore on foot, take the little red roadster over the river bridge, and bring
the vale home before nightfall.

## The world

- A 3400×2600 explorable vale: meadow, pine forest, a winding river with one
  stone bridge, a lake, eastern hills and a sandy shore — all generated from a
  fixed seed, so the valley is the same every visit.
- Six named landmarks joined by a road network: **Emberwick Market**,
  **Galeheart Windmill** (its sails turn), **Mistfall Shrine**,
  **Starwatch Observatory**, **Saltspire Lighthouse** (its beam sweeps at
  dusk) and **Gullhaven Harbor** with bobbing boats.
- Villages with market stalls, farmsteads, fences, lamps, signposts, flowers
  and wandering neighbours with things to say.

## The quest

Five chapters, tracked in the quest log with a gold objective marker, a
minimap route line and a screen-edge indicator:

1. Speak with Elder Mara in Emberwick Market.
2. Gather the 5 lost parcels scattered along the roads.
3. Drive them east to Gullhaven Harbor in the roadster.
4. Light the 3 vale beacons — windmill, shrine and lighthouse.
5. Return to Elder Mara for the evening bell (win screen with your time,
   coins and distance travelled).

Thirty coins are hidden around the vale for wanderers who detour.

## Playing

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Walk, or drive when in the roadster |
| Shift | Sprint (stamina) |
| E | Talk · enter / leave the roadster · light a beacon |
| Space | Handbrake |
| H | Help overlay |
| P / Esc | Pause |
| M | Mute |
| V | Toggle rain |
| R | Restart |

A full day cycle runs from dawn to night: sky tint, glowing windows and
lamps, lighthouse beam and roadster headlights at dusk. Music and sound
effects are generated with WebAudio — there are no asset files at all.

## Run it

The game is static and offline. Serve the `game/` folder and open it:

```sh
cd game
python3 -m http.server 8000
# then open index.html in your browser (localhost:8000)
```

To build the make.fun dossier (copies `game/` and `screenshots/` to the
output directory and writes `dossier.json`):

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
