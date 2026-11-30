# WALKER DROP

One walking machine is dropped from the sky onto a site held by an enemy army. One machine, one contract, no way back up.

This is its own game. Its physics, its walker, and its sound are carried in from COLDSNAP as parts; the game, its look, and its screens are its own.

## What is in the game today (0.1.4)

- The title screen and the DROP button.
- The drop: the walker hangs 40 meters over its mark, falls, burns its bells, strikes the ground, cuts a dish, and stands.
- Walking, turning, and the leap, on keys and on a phone's touch stick. A leap asked for mid-stride halts the walk, then jumps.
- The site: a foundry town to scale, raised from the seed. Roads on a 44 m grid, two lanes with a center line, curbs, walks, and street lamps. About 40 buildings and one 12-story tower. One stone is one story of one bay, 3 m on a side, with a door or two windows; the walker stands a little over two stories. Stones crack loose and fall when struck, and their windows go dark.
- Traffic: 16 cars on the engine's own sprung vehicles. They keep their lane, turn at crossings, and hold for the walker or a car in the road ahead. A car on its side or dead is a wreck.
- The enemy: four guns at the foot of the tower and three armored cars on patrol. A unit that sees the walker shoots and raises the alarm. The alarm brings two more armored cars from the edge of town every 40 seconds, three times. Shell bursts wound the walker's joints; its plate holds each wound to a quarter. A unit dead or on its side is lost.
- The readout shows the tower's range, side, and the share of it still standing.
- The NIGHT RAID picture: a foundry city at night under a furnace glow, the head lamp, footfall dust, the shoulder camera that pulls back on a leap, two readout bars (FRAME and LEAP GAS).

## What is not in the game yet

The walker's weapons, contracts, pay, the hangar and its upgrades, the enemy walker, the debrief, and sound.

## Run it

```bash
npm install
npm run dev      # the page, on this machine
npm run gate     # the checks; the seed is rolled and printed
npm run build    # the page as it ships
```

A site is made from its seed. Add `?seed=12345` to the page's address to drop on the same site again.

## Where things are

- `engine/` holds the carried files, never edited here. `engine/SOURCES.json` names their source and hashes.
- `src/sim.js` is the game's world with no screen in it. The page and the gate both run it.
- `src/site.js` is the site maker: the roads, the town, and the tower.
- `src/traffic.js` is the cars.
- `src/enemy.js` is the army: the garrison, the patrols, the alarm, the waves.
- `src/night.js` is the picture. `src/main.js` is the page: the hands, the readout, the loop.
- `scripts/gate.mjs` is the checks.
