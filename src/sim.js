// WALKER DROP — sim.js: the game's world, with no screen in it.
// Boots a site from a seed, hangs the walker over its mark, and steps the
// world one tick at a time. The page and the gate both run this file.
import { makeWorld, makeField, stepWorld, explode, mulberry32 } from "../engine/core.js";
import { raiseSite, standing } from "./site.js";
import { raiseTraffic, stepTraffic } from "./traffic.js";
import { raiseEnemy, stepEnemy } from "./enemy.js";
import { buildMech, mechCommand, mechDrop, mechLeap, mechLeapRange } from "../engine/mech.js";

export const SITE = { n: 161, cell: 2.0 };          // 320 m square of ground
export const DROP = {
  height: 40,                                       // meters over the mark
  blast: { r: 5.0, kv: 3, dmg: 0, crater: 0 },      // the strike's shove; it wounds nothing
  dish: { r: 9, depth: 0.7 },                       // the strike's dish: wide and shallow, so the walker can walk out of it
};
export const PLATE = 0.25;                           // the walker's plate: a burst wounds a joint a quarter as much as on the bare machine
export const WALK = { fwd: 0.6, back: -0.42, turn: 0.7 }; // the walker's own command band

// rolling ground from the seed: four layers of smooth noise, laid flat about the mark.
function shapeGround(field, seed) {
  const rnd = mulberry32(seed);
  const G = 24, g = new Float32Array(G * G);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const at = (i, j) => g[((j % G) + G) % G * G + ((i % G) + G) % G];
  const smooth = (t) => t * t * (3 - 2 * t);
  const noise = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), tx = smooth(x - i), tz = smooth(z - j);
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
  };
  const { n, cs, half, h } = field;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cs - half, z = j * cs - half;
    const hills = (noise(x / 46 + 3, z / 46 + 7) - 0.5) * 2.4 + (noise(x / 19 + 11, z / 19 + 5) - 0.5) * 0.4;
    const flat = Math.min(1, Math.max(0, (Math.hypot(x, z) - 10) / 22)); // the mark's own ground is level
    h[j * n + i] = hills * smooth(flat);
  }
  field.dirty = true;
}

// The walker's walking numbers. The carried engine file holds a set that
// stands well but cannot climb: its walking speed cap of 0.31 stalls on a
// rise of a few centimeters a meter. This game sets the numbers from before
// that set, which climb. A listed difference from the carried file.
export const WALK_SET = {
  k: { kCapture: 1.3, kDCM: 2.0, raibert: 1.3 },
  tune: { yawSS: 1.0, yawSSd: 1.0, turnDS: 0.35, windCap: 0.25, yawLatch: 0.12 },
};
function setWalk(mech) {
  Object.assign(mech.k, WALK_SET.k);
  Object.assign(mech.tune, WALK_SET.tune);
  delete mech._govCap;
}

export function bootDrop({ seed }) {
  const field = makeField(SITE.n, SITE.cell, seed);
  shapeGround(field, seed);
  const world = makeWorld({ field, seed });
  const site = raiseSite(world, field, seed, { x: 0, z: 0 });
  const mech = buildMech(world, { x: 0, z: 0, yaw: 0, team: 1 });
  mech.thrustersOn = true; mech.thrustAssist = true;
  setWalk(mech);
  mechDrop(world, mech, 0, 0, 0, DROP.height);
  const game = { seed, world, field, mech, site, traffic: null, enemy: null, wasJ: [], plate: PLATE, started: false, drop: { phase: "fall", mark: { x: 0, z: 0 }, struck: false, crater: null, landedAt: null }, yawT: 0, leapWant: null };
  raiseTraffic(game);
  raiseEnemy(game);
  return game;
}

// input: { fwd: -1..1, turn: -1..1, leap: bool }. One call is one world tick.
export function tick(game, input) {
  const { world, mech, drop } = game;
  if (!game.started) return null;
  const dt = world.dt;
  let ev = null;
  if (drop.phase === "down") {
    // the leap starts from a stand: asking for one mid-stride halts the walk, then jumps
    if (input.leap && !mech.leap && !game.leapWant) { game.leapWant = world.t + 10; game.stoodAt = null; ev = "arm"; }
    // no walk order rides through a leap or the second and a half after it lands: a held order there tips the landing
    if (mech.leap) game.leapRest = world.t + 1.5;
    const f = game.leapWant || mech.leap || world.t < (game.leapRest || 0) ? 0 : input.fwd || 0;
    game.yawT += (input.turn || 0) * WALK.turn * dt;
    let lead = game.yawT - mech.state.heading;
    while (lead > Math.PI) lead -= 2 * Math.PI;
    while (lead < -Math.PI) lead += 2 * Math.PI;
    game.yawT = mech.state.heading + Math.max(-0.5, Math.min(0.5, lead));
    mechCommand(mech, { travel: f >= 0 ? f * WALK.fwd : -f * WALK.back, lateral: 0, heading: game.yawT });
    if (game.leapWant) {
      if (world.t > game.leapWant || mech.state.mode === "FALLEN") game.leapWant = null;
      else if (mech.state.mode !== "STAND") game.stoodAt = null;
      else if (game.stoodAt == null) game.stoodAt = world.t;
      // the jump waits for a settled stand: 0.8 s standing and the hull near still. A jump off a stand still carrying the stride tumbled in flight.
      else if (world.t - game.stoodAt > 0.8 && Math.hypot(mech.hull.v.x, mech.hull.v.z) < 0.2 && Math.hypot(mech.hull.w.x, mech.hull.w.z) < 0.15) {
        const r = Math.max(6, mechLeapRange(mech) * 0.6), hd = mech.state.heading;
        if (mechLeap(world, mech, mech.hull.pos.x + Math.sin(hd) * r, mech.hull.pos.z + Math.cos(hd) * r)) { game.leapWant = null; ev = "leap"; }
      }
    }
  }
  stepTraffic(game);
  const eEv = stepEnemy(game);
  if (eEv && !ev) ev = eEv;
  // last tick's events stay through this step, so the walker's own code sees the bursts that came after its turn; then they go
  const old = world.events.length;
  for (let i = 0; i < mech.joints.length; i++) game.wasJ[i] = mech.joints[i].jHealth;
  stepWorld(world);
  world.events.splice(0, old);
  // the frame's plate: a burst costs a joint this share of what the bare engine would take
  for (let i = 0; i < mech.joints.length; i++) { const j = mech.joints[i], was = game.wasJ[i]; if (was != null && j.jHealth < was) j.jHealth = was - (was - j.jHealth) * game.plate; }
  if (drop.phase === "fall") {
    if (!drop.struck && mech.legs.L.load + mech.legs.R.load > 0.3 * mech.mass * world.gravity) {
      drop.struck = true;
      const fx = (mech.legs.L.foot.pos.x + mech.legs.R.foot.pos.x) / 2, fz = (mech.legs.L.foot.pos.z + mech.legs.R.foot.pos.z) / 2;
      explode(world, fx, world.field.heightAt(fx, fz), fz, { ...DROP.blast, kind: "shell", attacker: "player" });
      for (const e of world.events) if (e.type === "boom") e._jw = { [mech.id]: 1 }; // the strike's own burst does not wound the machine that made it
      world.field.carve(fx, fz, DROP.dish.r, DROP.dish.depth);
      drop.crater = { x: fx, z: fz };
      ev = "struck";
    } else if (!mech.leap) {
      drop.phase = "down"; drop.landedAt = world.t; game.yawT = mech.state.heading;
      ev = "down";
    }
  }
  return ev;
}

// the readout's numbers, straight off the engine
export function readWalker(mech) {
  let worst = 1, torn = 0;
  for (const j of mech.joints) {
    if (j.env == null) continue;
    if (j.torn) { torn++; worst = 0; } else worst = Math.min(worst, j.jHealth != null ? j.jHealth : 1);
  }
  return {
    frame: worst, torn,
    gas: mech.gasMax ? Math.max(0, Math.min(1, (mech.gasJ || 0) / mech.gasMax)) : 0,
    burn: mech.thrusters.map((th) => th.cur || 0),
    down: mech.state.mode === "FALLEN",
    height: mech.hull.pos.y - mech.geom.hipY - 0, mode: mech.state.mode,
  };
}

// the tower's state: the share of it still standing, and whether it is down
export const TOWER_DOWN = 0.5;
export function readTower(game) { const s = standing(game.site.tower); return { standing: s, down: s < TOWER_DOWN }; }
