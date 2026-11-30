// WALKER DROP — sim.js: the game's world, with no screen in it.
// Boots a site from a seed, hangs the walker over its mark, and steps the
// world one tick at a time. The page and the gate both run this file.
import { bite, crush, fallen } from "./breaks.js";
import { makeWorld, makeField, stepWorld, explode, mulberry32 } from "../engine/core.js";
import { raiseSite, standing, wakeBroken } from "./site.js";
import { raiseTraffic, stepTraffic } from "./traffic.js";
import { raiseEnemy, stepEnemy, forceOf } from "./enemy.js";
import { stepContract } from "./contract.js";
import { stepArms, AIM } from "./arms.js";
import { fitParts } from "./parts.js";
import { raiseFoe, stepFoe, plateFoe } from "./foe.js";
import { buildMech, mechCommand, mechDrop, mechLeap, mechLeapRange, mechPivot, respawnMech } from "../engine/mech.js";

export const SITE = { n: 161, cell: 2.0 };          // 320 m square of ground
export const DROP = {
  height: 40,                                       // meters over the mark
  blast: { r: 5.0, kv: 3, dmg: 0, crater: 0 },      // the strike's shove; it wounds nothing
  dish: { r: 9, depth: 0.7 },                       // the strike's dish: wide and shallow, so the walker can walk out of it
};
export const PLATE = 0.1;                            // the walker's plate: a burst wounds a joint a tenth as much as on the bare machine
export const ARM_HOLD = 2.5;                          // the arm joints hold this many times the carried file's rating, so a fall does not tear an arm off. A listed difference.
export const FALL = { down: 2.0 };                    // a fallen walker lies this long, then stands up where it lies by the engine's own stand-up. Its wounds stay and its leap gas is spent.
export const WALK = { fwd: 0.6, back: -0.42, turn: 0.7, trim: 0.2, turnAt: 0.33, torsoIn: 0.15 };
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }; // the walker's own command band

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
// The carried file's own set is kept for the leap and its landing, which were proven on it; the walk set goes on once the walker has settled.
export function setWalk(mech, on) {
  if (!mech._own) { mech._own = { k: {}, tune: {}, cap: mech._govCap }; for (const n in WALK_SET.k) mech._own.k[n] = mech.k[n]; for (const n in WALK_SET.tune) mech._own.tune[n] = mech.tune[n]; }
  if (mech._walkOn === on) return;
  mech._walkOn = on;
  Object.assign(mech.k, on ? WALK_SET.k : mech._own.k);
  Object.assign(mech.tune, on ? WALK_SET.tune : mech._own.tune);
  if (on) delete mech._govCap; else mech._govCap = mech._own.cap;
}

// One tick of a walker's walking and turning. S holds that walker's own steering state: yawT, turnHeld, wasHard, turning.
// The player's walker and the enemy's are both steered here, by the same rules.
export function steer(world, mech, S, fwdIn, turnIn, resting, leapWant) {
  const dt = world.dt;
  // the walker walks or it turns, never both at once: a walk held through a hard turn curves the stride, and long curves fell the machine. A turn over a third of the stick stops the walk and turns on the spot; under that it trims the heading gently as it walks.
  const turning = Math.abs(turnIn) > WALK.turnAt || !!mech.state.aboutFace;
  S.turning = turning && !resting;
  const f = leapWant || resting || turning ? 0 : fwdIn;
  // a turn on the spot waits until the torso has come back to the front
  const torsoOff = Math.abs(wrapA(Math.atan2(mech.torso.R[6], mech.torso.R[8]) - Math.atan2(mech.hull.R[6], mech.hull.R[8])));
  const turnOk = !turning || torsoOff < WALK.torsoIn;
  if (resting) S.yawT = mech.state.heading; // no turn is left pending on a machine that is settling or getting up
  else if (turnOk) S.yawT += turnIn * (f ? WALK.trim : WALK.turn) * dt;
  let lead = S.yawT - mech.state.heading;
  while (lead > Math.PI) lead -= 2 * Math.PI;
  while (lead < -Math.PI) lead += 2 * Math.PI;
  S.yawT = mech.state.heading + Math.max(-0.5, Math.min(0.5, lead));
  mechCommand(mech, { travel: f >= 0 ? f * WALK.fwd : -f * WALK.back, lateral: 0, heading: S.yawT });
  // a turn held hard for 0.6 s while walking becomes the engine's turn on the spot, which turns faster than the stride can; letting go ends it
  const hard = Math.abs(turnIn) > WALK.turnAt && !resting && turnOk, st = mech.state;
  S.turnHeld = hard ? (S.turnHeld || 0) + dt : 0;
  if (S.turnHeld > 0.6 && st.mode === "WALK" && !st.aboutFace && !(st.recoverT > 0)) { mechPivot(world, mech); S.turnHeld = 0; }
  if (!hard && S.wasHard && st.afLive && st.aboutFace) { st.aboutFace = null; st.headingT = st.heading; S.yawT = st.heading; st.recoverT = Math.max(st.recoverT || 0, 0.5); }
  S.wasHard = hard;
}

// contract: the job this drop is for, from contract.js. With none the drop is a free one: no goal, no end.
// parts: the mark of each of the walker's parts, from parts.js. With none every part is at mark I.
export function bootDrop({ seed, contract = null, parts = null }) {
  const field = makeField(SITE.n, SITE.cell, seed);
  shapeGround(field, seed);
  const world = makeWorld({ field, seed });
  const site = raiseSite(world, field, seed, { x: 0, z: 0 });
  const mech = buildMech(world, { x: 0, z: 0, yaw: 0, team: 1 });
  mech.thrustersOn = true; mech.thrustAssist = true;
  setWalk(mech, false);
  for (const j of mech.joints) if (j.name === "LarmSwing" || j.name === "RarmSwing") j.env *= ARM_HOLD;
  mechDrop(world, mech, 0, 0, 0, DROP.height);
  const game = { seed, contract, force: forceOf(contract ? contract.force : undefined), over: null, world, field, mech, site, traffic: null, enemy: null, wasJ: [], plate: PLATE, aim: { yaw: 0, range: AIM.rest, lock: null, unit: null, x: 0, z: AIM.rest, on: false }, started: false, drop: { phase: "fall", mark: { x: 0, z: 0 }, struck: false, crater: null, landedAt: null }, yawT: 0, leapWant: null };
  game.shotAt = {};
  fitParts(game, parts);
  raiseTraffic(game);
  raiseEnemy(game);
  raiseFoe(game);
  return game;
}

// input: { fwd: -1..1, turn: -1..1, leap, fire, missiles, barrage, kick: bool, aim: { yaw, range } or null }. One call is one world tick.
export function tick(game, input) {
  const { world, mech, drop } = game;
  if (!game.started) return null;
  const dt = world.dt;
  let ev = null;
  if (drop.phase === "down") {
    // the fall: two seconds down, then up again on the spot, unless a joint has torn
    if (mech.state.mode !== "FALLEN") game.downAt = null;
    else if (game.downAt == null) { game.downAt = world.t; game.falls = (game.falls || 0) + 1; ev = "fell"; }
    else if (world.t - game.downAt > FALL.down && !mech.joints.some((j) => j.torn)) {
      const yaw = Math.atan2(mech.hull.R[6], mech.hull.R[8]);
      respawnMech(world, mech, mech.hull.pos.x, mech.hull.pos.z, yaw);
      mech.gasJ = 0; game.yawT = yaw; game.downAt = null; game.leapWant = null; game.leapRest = world.t + 9; game.restAt = null; ev = "up";
    }
    // the leap starts from a stand: asking for one mid-stride halts the walk, then jumps
    if (input.leap && !mech.leap && !game.leapWant) { game.leapWant = world.t + 10; game.stoodAt = null; ev = "arm"; }
    // after a leap lands, the walk and the turn wait for a settled stand: 0.8 s standing with the hull near still, or nine seconds at most
    if (mech.leap || mech.state.mode === "FALLEN" || mech.right) { game.leapRest = world.t + 9; game.restAt = null; } // the same wait after the walker has fallen and got itself up
    else if (world.t < (game.leapRest || 0)) {
      const still = mech.state.mode === "STAND" && Math.hypot(mech.hull.v.x, mech.hull.v.z) < 0.2 && Math.hypot(mech.hull.w.x, mech.hull.w.z) < 0.15;
      if (!still) game.restAt = null; else if (game.restAt == null) game.restAt = world.t; else if (world.t - game.restAt > 0.8) game.leapRest = 0;
    }
    const resting = !!mech.leap || world.t < (game.leapRest || 0);
    setWalk(mech, !resting && !game.leapWant);
    game.resting = resting;
    steer(world, mech, game, input.fwd || 0, input.turn || 0, resting, game.leapWant);
    if (game.leapWant) {
      if (world.t > game.leapWant || mech.state.mode === "FALLEN") game.leapWant = null;
      else if (mech.state.mode !== "STAND") game.stoodAt = null;
      else if (game.stoodAt == null) game.stoodAt = world.t;
      // the jump waits for a settled stand: 0.8 s standing and the hull near still. A jump off a stand still carrying the stride tumbled in flight.
      else if (world.t - game.stoodAt > 0.8 && Math.hypot(mech.hull.v.x, mech.hull.v.z) < 0.2 && Math.hypot(mech.hull.w.x, mech.hull.w.z) < 0.15) {
        // with an aim from the hands the jump goes where the aim points, as far as the aim's range or as far as the gas and the legs allow at that bearing; with none it goes ahead
        const full = mechLeapRange(mech), am = input.aim, yaw = am ? Math.max(-AIM.yawMax, Math.min(AIM.yawMax, am.yaw || 0)) : 0, hd = mech.state.heading + yaw;
        let r = am ? Math.min(am.range || full, full) : Math.max(6, full * 0.6);
        for (let k = 0; k < 6 && r >= 5; k++, r *= 0.85) if (mechLeap(world, mech, mech.hull.pos.x + Math.sin(hd) * r, mech.hull.pos.z + Math.cos(hd) * r)) { game.leapWant = null; ev = "leap"; break; }
      }
    }
  }
  // the weapons hold through a leap and the settling after it: a shot or a swing of the torso there tipped the landing
  // and the torso is brought to the front, so a machine getting up is not thrown by a torso left turned to one side
  if (drop.phase === "down" && (game.resting || mech.state.mode === "FALLEN")) mech.aimYaw = Math.atan2(mech.hull.R[6], mech.hull.R[8]);
  if (drop.phase === "down" && mech.state.mode !== "FALLEN" && !game.resting) { const shot = stepArms(game, input); if (shot && !ev) ev = shot; }
  stepTraffic(game);
  const fEv = stepFoe(game);
  const eEv = stepEnemy(game);
  if (eEv && !ev) ev = eEv;
  if (fEv === "foe") ev = fEv;
  // last tick's events stay through this step, so the walker's own code sees the bursts that came after its turn; then they go
  const old = world.events.length;
  for (let i = 0; i < mech.joints.length; i++) game.wasJ[i] = mech.joints[i].jHealth;
  stepWorld(world);
  world.events.splice(0, old);
  bite(game); crush(game); // the game's own rules of breaking: a burst takes a hole out of a wall, and a foot flattens a town car
  wakeBroken(game.site, world.events);
  fallen(game);
  plateFoe(game);
  if (game.contract && !game.over) { const c = stepContract(game); if (c) ev = c; }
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
