# WALKER DROP

One walking machine is dropped from the sky onto a site held by an enemy army. One machine, one contract, no way back up.

This is its own game. Its physics, its walker, and its sound are carried in from COLDSNAP as parts; the game, its look, and its screens are its own.

## What is in the game today (0.1.1)

- The title screen and the DROP button.
- The drop: the walker hangs 40 meters over its mark, falls, burns its bells, strikes the ground, cuts a dish, and stands.
- Walking, turning, and the leap, on keys and on a phone's touch stick. A leap asked for mid-stride halts the walk, then jumps.
- The NIGHT RAID picture: a foundry city at night under a furnace glow, the head lamp, footfall dust, the shoulder camera that pulls back on a leap, two readout bars (FRAME and LEAP GAS).

## What is not in the game yet

The site's buildings and objective, the enemy, weapons, contracts, pay, the hangar and its upgrades, the enemy walker, the debrief, and sound.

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
- `src/night.js` is the picture. `src/main.js` is the page: the hands, the readout, the loop.
- `scripts/gate.mjs` is the checks.
