# Fractured Archive Sim

A raid simulator for The Fractured Archive in Old School RuneScape, in the spirit of [degen19's ToB simulator](https://degen19.github.io/verzikSim.JS/).

**Open it:** https://tap903.github.io/TfaLab/

Set up to three gear sets (melee, ranged and magic loadouts each), pick your raid path and team size, and it runs the raid thousands of times to show how long each room and the whole raid take with each set.

## How it works

- **Damage** uses the OSRS DPS formulas against each boss's real stats. In every phase each player uses whichever of their loadouts does the most; melee is skipped while the Archive Guardian is flying.
- **Boss HP** at each team size comes from real fight logs (for example Bork: 1,650 duo, 2,390 trio, 3,780 five-man). Sizes without logs are scaled by about 44% of the duo HP per extra player, which is what the logs show.
- **Downtime** for each simulated kill is copied from a real logged kill of that room, placed at the same point in the boss's HP.
- **Thrall and mechanic damage** seen in the logs (mostly thralls and Ocellus' mechanics) can be added per player.
- **Attack uptime** accounts for attacks lost to moving, eating and switching.

Everything runs in your browser; nothing is uploaded.

## Not modelled yet

- Special attacks, and different gear for each teammate
- The Dagon'hai trio (no completed kills logged yet)

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `sim.js` | Rooms, boss HP by team size, and the Monte Carlo runs |
| `worker.js` | Runs the simulations off the main thread |
| `engine.js` | The DPS engine, bundled from the OSRS DPS Calculator |
| `rooms.json`, `extra.json` | Room times, HP and downtime taken from fight logs |
| `tools/` | The bridge file and build script used to make `engine.js` |

## Credits and licence

The DPS formulas, item stats and boss stats come from the [OSRS DPS Calculator](https://github.com/weirdgloop/osrs-dps-calc) by Weird Gloop, licensed under GPL-3.0. `engine.js` is built from its unmodified `src/lib` with `tools/tfaengine.ts` as the entry point (`node tools/build.mjs` inside a checkout of that repository). This project is released under the same licence; see `LICENSE`.
