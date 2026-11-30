#!/usr/bin/env node
// WALKER DROP — gate.mjs: the checks that must hold before anything lands.
// Each check is one call or one tick. The seed is rolled here and printed.
// A rerun takes the seed back on the command line: node scripts/gate.mjs 12345
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { bootDrop, tick, readWalker, readTower, DROP, WALK_SET, PLATE, SITE, ARM_HOLD, WALK, FALL } from "../src/sim.js";
import { TOWN, STONE, ROADS, standing, wakeBroken } from "../src/site.js";
import { CAR, stepTraffic, readTraffic } from "../src/traffic.js";
import { ENEMY, stepEnemy, readEnemy } from "../src/enemy.js";
import { explode, makeWorld, makeField } from "../engine/core.js";
import { buildMech } from "../engine/mech.js";
import { stepArms, readArms, ramBlow, waits, AIM, RELOAD } from "../src/arms.js";
import { FOE, raiseFoe, stepFoe, plateFoe, readFoe } from "../src/foe.js";
import { quant, makeTape, record, recordQuit, playTape, packTape, unpackTape } from "../src/tape.js";
import { makeSound, EAR } from "../src/sound.js";
import { stickAim, hookAimStick, STICK } from "../src/aimstick.js";
import { bite, crush, fallen, BITE, CRUSH, FELL } from "../src/breaks.js";
import { PARTS, PRICE, cleanMarks, fitOf, fitParts, nextPrice, buyPart } from "../src/parts.js";
import { dealBoard, GOALS, SIDES, FORCES, PAY, topPay, goalName, stepContract, readContract, settle, abandon } from "../src/contract.js";
import { loadSave, writeSave, bank } from "../src/save.js";

let pass = 0, fail = 0;
const ok = (name, cond, note = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"} — ${name}${note ? ` (${note})` : ""}`); };
const root = new URL("../", import.meta.url);

console.log("[the carried engine files match their source]");
const src = JSON.parse(readFileSync(new URL("engine/SOURCES.json", root), "utf8"));
for (const [file, s] of Object.entries(src.files)) {
  const sum = createHash("sha256").update(readFileSync(new URL(file, root))).digest("hex");
  ok(`${file} is ${src.from} ${src.commit} ${s.source}`, sum === s.sha256, sum.slice(0, 12));
}

const SEED = process.argv[2] ? +process.argv[2] : (Date.now() % 1000000) + 1;
console.log(`\n[the drop] seed ${SEED}${process.argv[2] ? " (given)" : " (rolled)"}`);
const g = bootDrop({ seed: SEED });
const { world, mech } = g;
const soles = Math.min(mech.legs.L.foot.pos.y - mech.legs.L.foot.hy, mech.legs.R.foot.pos.y - mech.legs.R.foot.hy) - world.field.heightAt(0, 0);
ok("the walker hangs the drop's height over its mark", Math.abs(soles - DROP.height) < 1.5, `${soles.toFixed(2)} of ${DROP.height}`);
ok("it falls by the leap's law with a full store", mech.state.mode === "LEAP" && mech.leap && mech.leap.phase === "fly" && mech.gasJ === mech.gasMax);
ok("the mark's ground is level", Math.abs(world.field.heightAt(3, 0) - world.field.heightAt(-3, 0)) < 0.05 && Math.abs(world.field.heightAt(0, 3) - world.field.heightAt(0, -3)) < 0.05);
ok("the walker falls on the carried file's own walking numbers", mech._govCap === mech._own.cap && mech._own.cap !== undefined && mech.k.raibert === mech._own.k.raibert && mech.tune.windCap === mech._own.tune.windCap);
{ const bare = buildMech(makeWorld({ field: makeField(SITE.n, SITE.cell, SEED), seed: SEED }), { x: 0, z: 0, yaw: 0, team: 1 });
  const arm = (m) => m.joints.find((q) => q.name === "LarmSwing").env, knee = (m) => m.joints.find((q) => q.name === "Lknee").env;
  ok("the arm joints hold more than the carried file's rating, and the leg joints hold exactly it", Math.abs(arm(mech) / arm(bare) - ARM_HOLD) < 1e-9 && knee(mech) === knee(bare), `${arm(bare)} to ${arm(mech)}`); }
const y0 = mech.hull.pos.y;
ok("nothing moves before the drop is started", tick(g, {}) === null && mech.hull.pos.y === y0 && world.t === 0);
g.started = true;
tick(g, {});
ok("one tick of the fall lowers the walker", mech.hull.pos.y < y0 && g.drop.phase === "fall", `${(y0 - mech.hull.pos.y).toExponential(2)}`);
const twin = bootDrop({ seed: SEED }); twin.started = true; tick(twin, {});
ok("the same seed gives the same tick, to the bit", twin.mech.hull.pos.y === mech.hull.pos.y && twin.world.field.heightAt(40, 40) === world.field.heightAt(40, 40));
const other = bootDrop({ seed: SEED + 1 });
ok("another seed gives other ground", other.world.field.heightAt(40, 40) !== world.field.heightAt(40, 40));
const W = mech.mass * world.gravity;
const fx = (mech.legs.L.foot.pos.x + mech.legs.R.foot.pos.x) / 2, fz = (mech.legs.L.foot.pos.z + mech.legs.R.foot.pos.z) / 2;
const g0 = world.field.heightAt(fx, fz);
// the engine rewrites leg loads inside its own step, so the strike is read on a tick with the legs' weight held by hand
const ev1 = (() => { const m = g.mech; const real = Object.getOwnPropertyDescriptor(m.legs.L, "load"); let e = null;
  Object.defineProperty(m.legs.L, "load", { get: () => 0.2 * W, set() {}, configurable: true });
  Object.defineProperty(m.legs.R, "load", { get: () => 0.2 * W, set() {}, configurable: true });
  e = tick(g, {});
  Object.defineProperty(m.legs.L, "load", { value: 0, writable: true, configurable: true });
  Object.defineProperty(m.legs.R, "load", { value: 0, writable: true, configurable: true });
  return e; })();
ok("weight on the legs is the strike, and the ground is cut", ev1 === "struck" && g.drop.struck && world.field.heightAt(fx, fz) < g0 && g0 - world.field.heightAt(fx, fz) <= DROP.dish.depth, `${g0.toFixed(2)} -> ${world.field.heightAt(fx, fz).toFixed(2)}`);
mech.leap = null; mech.state.mode = "STAND";
const ev2 = tick(g, {});
ok("the machine handed back is the landing", ev2 === "down" && g.drop.phase === "down" && g.drop.landedAt === world.t);
const ev3 = tick(g, { leap: true });
ok("a leap asked for is held until the walker stands, and the walk is halted for it", (ev3 === "arm" || ev3 === "leap") && (g.leapWant != null || mech.leap != null) && mech.state.cmdT.f === 0, `${ev3}`);
const r = readWalker(mech);
ok("the readout reads a whole frame and a store between empty and full", r.frame === 1 && r.torn === 0 && r.gas > 0 && r.gas <= 1, `frame ${r.frame} gas ${r.gas.toFixed(2)}`);

console.log(`\n[the site] seed ${SEED}`);
{ const a = bootDrop({ seed: SEED }), b = bootDrop({ seed: SEED }), c = bootDrop({ seed: SEED + 1 });
  const tw = a.site.tower, dT = Math.hypot(tw.x, tw.z);
  ok("the same seed raises the same site", tw.x === b.site.tower.x && tw.z === b.site.tower.z && a.site.blocks.length === b.site.blocks.length && a.world.bodies.length === b.world.bodies.length);
  const shape = (g2) => g2.site.blocks.map((bl) => `${bl.x.toFixed(2)},${bl.z.toFixed(2)},${bl.nx},${bl.ny},${bl.nz}`).join("|");
  ok("another seed raises another site", shape(a) !== shape(c));
  ok("the tower stands inside its band from the mark", dT >= TOWN.tower.min && dT <= TOWN.tower.max, `${dT.toFixed(1)} m`);
  let near = Infinity; for (const bl of [tw, ...a.site.blocks]) for (const st of bl.stones) near = Math.min(near, Math.hypot(st.pos.x, st.pos.z));
  ok("no stone stands on the mark's clear ground", near >= TOWN.clear - STONE.half * 1.5, `nearest ${near.toFixed(1)} m`);
  ok("every stone is asleep and welded at the start", [tw, ...a.site.blocks].every((bl) => bl.stones.every((st) => st.sleeping && a.world.weldsOf.get(st.id).length > 0)));
  ok("a whole tower reads as standing", readTower(a).standing === 1 && !readTower(a).down);
  const half = Math.ceil(tw.stones.length * 0.55); for (let i = 0; i < half; i++) tw.stones[i].pos.y -= 3 * STONE.pitch;
  ok("a tower with over half its stones off their places reads as down", readTower(a).down && Math.abs(readTower(a).standing - (1 - half / tw.stones.length)) < 1e-9, `${readTower(a).standing.toFixed(2)}`);
  ok("a block's standing share counts only its own stones", a.site.blocks.length > 0 && standing(a.site.blocks[0]) === 1, `${a.site.blocks.length} blocks`);
}

console.log(`\n[the roads and the traffic] seed ${SEED}`);
{ const a = bootDrop({ seed: SEED }), b = bootDrop({ seed: SEED }), R = a.site.roads, edge = ROADS.half + ROADS.walk;
  const offRoad = (x, z) => Math.min(Math.abs(x - Math.round(x / ROADS.pitch) * ROADS.pitch), Math.abs(z - Math.round(z / ROADS.pitch) * ROADS.pitch));
  let worst = Infinity; for (const bl of [a.site.tower, ...a.site.blocks]) for (const st of bl.stones) worst = Math.min(worst, offRoad(st.pos.x, st.pos.z) - STONE.half);
  ok("no stone stands on a road or its walk", worst >= edge - 0.01, `nearest ${worst.toFixed(2)} m from a road's center, edge at ${edge}`);
  ok("one stone is one story: three meters", STONE.half * 2 === 3 && a.site.tower.stones.every((st) => st.hy === 1.5));
  ok("the mark is a crossing of two roads", R.node(0, 0).x === 0 && R.node(0, 0).z === 0 && R.nodes.length === (2 * ROADS.n + 1) ** 2);
  const cars = a.traffic.cars;
  ok("the traffic is the count set, the same at the same seed", cars.length === CAR.count && cars.every((c, k) => c.b.pos.x === b.traffic.cars[k].b.pos.x && c.b.pos.z === b.traffic.cars[k].b.pos.z));
  ok("every car starts in a lane, right of the center line, facing along it", cars.every((c) => { const o = offRoad(c.b.pos.x, c.b.pos.z); return Math.abs(o - ROADS.lane) < 0.01 && Math.abs(c.b.R[6] - c.ln.dx) < 1e-6 && Math.abs(c.b.R[8] - c.ln.dz) < 1e-6 && (c.b.pos.x - c.ln.a.x) * -c.ln.dz + (c.b.pos.z - c.ln.a.z) * c.ln.dx > 0; }));
  ok("every car is one of the engine's vehicles on springs", cars.every((c) => c.b.kind === "vehicle" && c.b.squad === true && c.b.susp && c.b.spdF === CAR.speed));
  ok("no car starts near the mark", cars.every((c) => Math.hypot(c.b.pos.x, c.b.pos.z) >= CAR.clear));
  stepTraffic(a);
  const short = (c) => { const ln = c.ln; return (c.b.pos.x - ln.x0) * ln.dx + (c.b.pos.z - ln.z0) * ln.dz < (ln.x1 - ln.x0) * ln.dx + (ln.z1 - ln.z0) * ln.dz - CAR.turnAt; };
  const open = cars.filter((c) => !c.held && short(c));
  ok("every car with a clear road is pointed at a spot ahead in its own lane", open.length > 0 && open.every((c) => { const g1 = c.b.goal; return g1 && (g1.x - c.b.pos.x) * c.ln.dx + (g1.z - c.b.pos.z) * c.ln.dz > 0 && Math.abs(offRoad(g1.x, g1.z) - ROADS.lane) < 0.01; }) && cars.filter((c) => !c.held).every((c) => c.b.goal), `${open.length} of ${cars.length} cars`);
  const c0 = open[0];
  a.mech.hull.pos.x = c0.b.pos.x + c0.ln.dx * 8; a.mech.hull.pos.z = c0.b.pos.z + c0.ln.dz * 8; stepTraffic(a);
  ok("a car with the walker in the road ahead is held", c0.held && c0.b.goal === null);
  c0.b.pos.x = c0.ln.x1; c0.b.pos.z = c0.ln.z1; a.mech.hull.pos.x = 0; a.mech.hull.pos.z = 0; const was = c0.ln; stepTraffic(a);
  ok("a car at the end of its lane takes a road out of that crossing", c0.ln !== was && c0.ln.a === was.b);
  c0.b.alive = false; stepTraffic(a);
  ok("a dead car is a wreck and is driven no more", c0.wreck && readTraffic(a).wrecks === 1 && readTraffic(a).moving === CAR.count - 1);
}

console.log(`\n[the enemy] seed ${SEED}`);
{ const a = bootDrop({ seed: SEED }), b = bootDrop({ seed: SEED }), E = a.enemy, tw = a.site.tower;
  const guns = E.units.filter((u) => u.type === "gun"), cars = E.units.filter((u) => u.type === "car");
  ok("the garrison and the patrols are the counts set, the same at the same seed", guns.length === ENEMY.garrison && cars.length === ENEMY.patrols && E.units.every((u, k) => u.b.pos.x === b.enemy.units[k].b.pos.x && u.b.pos.z === b.enemy.units[k].b.pos.z));
  ok("the guns stand on the tower's own block, clear of its stones", guns.every((u) => { const dx = Math.abs(u.b.pos.x - tw.x), dz = Math.abs(u.b.pos.z - tw.z); return Math.max(dx, dz) < a.site.room / 2 && Math.max(dx, dz) > tw.half.x + ENEMY.gun.hz; }));
  ok("the patrols start on the roads, out of sight of the mark", cars.every((u) => Math.hypot(u.b.pos.x, u.b.pos.z) >= 70 && u.b.squad === true && u.ln));
  ok("nothing is alert and nothing shoots while the walker is in the air", (stepEnemy(a), !readEnemy(a).alarm && a.world.projectiles.length === 0));
  // put the walker down in sight of one gun, and only that gun
  a.drop.phase = "down"; const g0 = guns[0]; a.mech.hull.pos.x = g0.b.pos.x + Math.sin(g0.aimYaw) * 40; a.mech.hull.pos.z = g0.b.pos.z + Math.cos(g0.aimYaw) * 40;
  a.mech.torso.pos.x = a.mech.hull.pos.x; a.mech.torso.pos.z = a.mech.hull.pos.z;
  const e1 = stepEnemy(a);
  ok("a unit that sees the walker raises the alarm, and every patrol hears it", e1 === "alarm" && g0.alert && readEnemy(a).alarm && cars.every((u) => u.alert) && Math.abs(readEnemy(a).nextWave - ENEMY.wave.every) < 1e-9);
  ok("no shell flies before the unit's first shot is due", a.world.projectiles.length === 0 && g0.nextFire > a.world.t);
  for (const u of E.units) u.nextFire = Infinity; g0.nextFire = a.world.t; stepEnemy(a);
  const sh = a.world.projectiles[0];
  ok("a unit whose shot is due fires one shell from outside its own hull toward the walker", a.world.projectiles.length === 1 && sh && Math.hypot(sh.pos.x - g0.b.pos.x, sh.pos.z - g0.b.pos.z) > ENEMY.gun.hz && (sh.v.x * (a.mech.hull.pos.x - g0.b.pos.x) + sh.v.z * (a.mech.hull.pos.z - g0.b.pos.z)) > 0 && Math.abs(Math.hypot(sh.v.x, sh.v.y, sh.v.z) - ENEMY.shellSpeed) < 1e-6 && g0.nextFire > a.world.t);
  const before = E.units.length; E.nextWaveT = a.world.t; const e2 = stepEnemy(a);
  ok("when the clock runs out a wave enters on the roads at the edge of town", e2 === "wave" && E.units.length === before + ENEMY.wave.size && E.waves === 1 && E.units.slice(before).every((u) => u.wave && u.alert && Math.max(Math.abs(u.ln.a.i), Math.abs(u.ln.a.j)) === 3));
  E.waves = ENEMY.wave.max; E.nextWaveT = a.world.t; stepEnemy(a);
  ok("no wave comes after the last", E.units.length === before + ENEMY.wave.size && readEnemy(a).nextWave === null);
  const c0 = cars[0]; c0.b.alive = false; const e3 = stepEnemy(a);
  ok("a dead unit is lost and counted once, and its event is not the drop's own lost event", e3 === "kill" && c0.lost && readEnemy(a).lost === 1 && (stepEnemy(a), readEnemy(a).lost === 1));
  // a burst beside the walker wounds its joints, and the plate takes its share
  const w = bootDrop({ seed: SEED }); w.started = true; w.drop.phase = "down"; w.drop.struck = true; w.mech.leap = null; w.mech.state.mode = "STAND";
  for (const u of w.enemy.units) u.nextFire = Infinity;
  const J = w.mech.joints.filter((j) => j.env != null), jb = J[0].b;
  explode(w.world, jb.pos.x, jb.pos.y, jb.pos.z, { ...ENEMY.shell, dmg: 0, crater: 0 });
  tick(w, {});
  const rW = ENEMY.shell.r + 3, bare = Math.min(...J.map((j) => 1 - 0.22 * Math.max(0, 1 - Math.hypot(j.b.pos.x - jb.pos.x, j.b.pos.y - jb.pos.y, j.b.pos.z - jb.pos.z) / rW)));
  const got = readWalker(w.mech).frame;
  ok("a burst beside the walker wounds its frame", got < 1, `frame ${got.toFixed(4)}`);
  ok("the plate holds the wound to its share of the bare engine's", got > bare && Math.abs((1 - got) - (1 - bare) * PLATE) < 0.01, `bare ${(1 - bare).toFixed(4)}, with plate ${(1 - got).toFixed(4)}`);
}

console.log(`\n[walking, turning, falling] seed ${SEED}`);
// a walker standing settled on its mark, with the enemy told to hold its fire
const settled = () => { const w = bootDrop({ seed: SEED }); w.started = true; w.drop.phase = "down"; w.drop.struck = true; w.mech.leap = null; w.mech.state.mode = "STAND"; w.mech.state.spawnDone = true; w.leapRest = 0; for (const u of w.enemy.units) u.nextFire = Infinity; return w; };
{
  const w = settled(); tick(w, { fwd: 1, turn: 0 });
  ok("a settled walker takes the walking numbers that climb, with no walking speed cap", w.mech._govCap === undefined && w.mech.k.raibert === WALK_SET.k.raibert && w.mech.k.kDCM === WALK_SET.k.kDCM && w.mech.tune.windCap === WALK_SET.tune.windCap);
  ok("a walk order with no turn goes to the engine whole", w.mech.state.cmdT.f === WALK.fwd && !w.turning);
  const y0 = w.yawT; tick(w, { fwd: 1, turn: 0.2 });
  ok("a small turn trims the heading as the walker walks", w.mech.state.cmdT.f === WALK.fwd && Math.abs((w.yawT - y0) - 0.2 * WALK.trim * w.world.dt) < 1e-9);
  tick(w, { fwd: 1, turn: 1 });
  ok("a hard turn stops the walk: the walker walks or turns, never both", w.mech.state.cmdT.f === 0 && w.turning);
  const r = settled(); r.leapRest = r.world.t + 5; tick(r, { fwd: 1, turn: 1 });
  ok("a walker still settling takes no walk and no turn, and keeps the carried file's numbers", r.mech.state.cmdT.f === 0 && r.resting && !r.turning && r.yawT === r.mech.state.heading && r.mech._govCap === r.mech._own.cap);
  const f = settled(); f.mech.state.mode = "FALLEN"; const e0 = tick(f, {});
  ok("a fall is seen and counted", e0 === "fell" && f.falls === 1 && f.downAt != null);
  f.mech.state.mode = "FALLEN"; f.downAt = f.world.t - FALL.down - 0.01; f.mech.gasJ = f.mech.gasMax; const e1 = tick(f, {});
  ok("a fallen walker stands up where it lies when its time is served, with its leap gas spent", e1 === "up" && f.mech.state.mode !== "FALLEN" && readWalker(f.mech).gas < 0.01 && f.resting === true);
  const t = settled(); t.mech.state.mode = "FALLEN"; t.downAt = t.world.t - FALL.down - 0.01; t.mech.joints.find((q) => q.name === "Lknee").torn = true; const e2 = tick(t, {});
  ok("a walker with a torn joint does not stand up", e2 !== "up" && t.mech.state.mode === "FALLEN");
}

console.log(`\n[the weapons] seed ${SEED}`);
{
  const wr = (x) => { while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return x; };
  const a = settled(), m = a.mech, T = a.site.tower, P = m.hull.pos;
  a.world.t = 5; // the engine reads a last shot at time zero as no shot at all, so the clock is set past zero
  const offT = wr(Math.atan2(T.x - P.x, T.z - P.z) - m.state.heading), dT = Math.hypot(T.x - P.x, T.z - P.z);
  for (const u of a.enemy.units) u.lost = true;
  stepArms(a, {});
  const towerIn = dT <= AIM.rangeMax && Math.abs(offT) <= AIM.yawMax;
  ok("with no enemy in reach the walker aims itself at the tower if its torso can turn that far, else straight ahead", a.aim.lock === (towerIn ? "tower" : null) && (towerIn || (a.aim.yaw === 0 && a.aim.range === AIM.rest)), `tower ${dT.toFixed(0)} m, ${offT.toFixed(2)} rad off`);
  ok("the torso is ordered to the aim", Math.abs(wr(m.aimYaw - (m.state.heading + a.aim.yaw))) < 1e-9 && m.aimRange === a.aim.range);
  // one live enemy, ahead and to the left, inside the torso's reach
  const u0 = a.enemy.units[0]; u0.lost = false; u0.b.pos.x = P.x + Math.sin(0.4) * 40; u0.b.pos.z = P.z + Math.cos(0.4) * 40;
  stepArms(a, {});
  ok("the walker aims itself at a live enemy its torso can turn to", a.aim.lock === "enemy" && a.aim.unit === u0 && Math.abs(a.aim.yaw - wr(0.4 - m.state.heading)) < 1e-6 && Math.abs(a.aim.range - 40) < 1e-6);
  stepArms(a, { aim: { yaw: wr(0.4 - m.state.heading) + AIM.cone * 0.8, range: 20 } });
  ok("an aim held near an enemy locks to it", a.aim.lock === "enemy" && a.aim.unit === u0 && Math.abs(a.aim.range - 40) < 1e-6);
  u0.lost = true;
  stepArms(a, { aim: { yaw: -9, range: 5000 } });
  ok("an aim past the torso's reach is held at the reach", (a.aim.lock === "tower" || (a.aim.yaw === -AIM.yawMax && a.aim.range === AIM.rangeMax)));
  a.turning = true; const n0 = a.world.projectiles.length; const s0 = stepArms(a, { fire: true, missiles: true, barrage: true, aim: { yaw: 0.5, range: 40 } });
  ok("while the walker turns on the spot the torso comes to the front and no weapon fires", a.aim.yaw === 0 && !a.aim.on && s0 === null && a.world.projectiles.length === n0 && a.aim.hold);
  a.turning = false;
  // open ground ahead, torso already facing the aim: a due cannon fires one shell, then waits out its reload
  const clear = Math.abs(wr(offT)) > AIM.cone + 0.4 ? 0 : (offT > 0 ? -0.6 : 0.6);
  m.torso.R[6] = Math.sin(m.state.heading + clear); m.torso.R[8] = Math.cos(m.state.heading + clear);
  const s1 = stepArms(a, { fire: true, aim: { yaw: clear, range: 40 } });
  ok("a cannon that is ready fires one shell when the torso is on the aim", s1 === "cannon" && a.world.projectiles.length === n0 + 1 && a.aim.on && a.aim.lock === null);
  ok("the cannon reads empty just after its shot and the others read ready", readArms(a).cannon < 0.01 && readArms(a).missiles === 1 && readArms(a).barrage === 1 && readArms(a).kick === 1);
  const s2 = stepArms(a, { fire: true, aim: { yaw: clear, range: 40 } });
  ok("it does not fire again inside its reload", s2 === null && a.world.projectiles.length === n0 + 1, `${s2} ${a.world.projectiles.length - n0}`);
  a.world.t += RELOAD.cannon / 2;
  ok("the readout's share follows the engine's own wait", Math.abs(readArms(a).cannon - 0.5) < 0.02);
  // face the tower from 30 m: the shot goes at a standing stone the flat cannon can reach
  const b = settled(), bm = b.mech; for (const u of b.enemy.units) u.lost = true;
  bm.hull.pos.x = T.x; bm.hull.pos.z = T.z - 30; bm.torso.pos.x = T.x; bm.torso.pos.z = T.z - 30; bm.state.heading = 0;
  stepArms(b, {});
  const g0 = b.field.heightAt(bm.hull.pos.x, bm.hull.pos.z), my = bm.torso.pos.y - g0;
  const st = b.site.tower.stones.find((q) => q.pos.x === b.aim.x && q.pos.z === b.aim.z && q.pos.y === b.aim.y);
  ok("a shot at the tower goes at one standing stone no higher than the cannon can reach", b.aim.lock === "tower" && !!st && st.pos.y - g0 <= my + 1 && b.aim.range >= Math.hypot(st.pos.x - bm.hull.pos.x, st.pos.z - bm.hull.pos.z) - 1e-9, st ? `story ${st.gpos[1]}, range ${b.aim.range.toFixed(0)} m` : "no stone");
  // a broken weld wakes the whole building, and only that building
  const far = b.site.blocks.reduce((x, y) => (Math.hypot(y.x - T.x, y.z - T.z) > Math.hypot(x.x - T.x, x.z - T.z) ? y : x));
  wakeBroken(b.site, [{ type: "weldbreak", x: T.x, y: 5, z: T.z }]);
  ok("a broken weld wakes every stone of its building and no other building", b.site.tower.stones.every((q) => !q.sleeping) && far.stones.every((q) => q.sleeping));
}

console.log(`\n[contracts, pay, and the save] seed ${SEED}`);
{
  const B = dealBoard(SEED), B2 = dealBoard(SEED), B3 = dealBoard(SEED + 1);
  ok("a board is three contracts, three different main goals of the four, each on its own site", Object.keys(GOALS).length === 4 && B.length === 3 && new Set(B.map((c) => c.goal.kind)).size === 3 && B.every((c) => GOALS[c.goal.kind]) && new Set(B.map((c) => c.site)).size === 3, B.map((c) => c.goal.kind).join(" "));
  ok("the same seed deals the same board, and another seed another", JSON.stringify(B) === JSON.stringify(B2) && JSON.stringify(B) !== JSON.stringify(B3));
  ok("each contract has two different side goals, a strength from the list, and a fee set by its goal and strength", B.every((c) => c.sides.length === 2 && c.sides[0].kind !== c.sides[1].kind && c.sides.every((s) => SIDES[s.kind]) && FORCES.some((F) => F.name === c.strength && F.garrison === c.force.garrison && c.fee === Math.round(GOALS[c.goal.kind].fee * F.mult / 10) * 10)));
  ok("a contract's most pay is its fee, its side goals, and a whole frame", B.every((c) => topPay(c) === c.fee + 2 * PAY.side + PAY.whole));
  const down = (c) => { const w = bootDrop({ seed: c.site, contract: c }); w.started = true; w.drop.phase = "down"; w.drop.struck = true; w.drop.landedAt = 0; w.mech.leap = null; w.mech.state.mode = "STAND"; w.mech.state.spawnDone = true; w.leapRest = 0; for (const u of w.enemy.units) u.nextFire = Infinity; return w; };
  for (const c of B) {
    const w = down(c), guns = w.enemy.units.filter((u) => u.type === "gun"), cars = w.enemy.units.filter((u) => u.type === "car");
    ok(`${c.strength}: the army on the site is the contract's strength`, guns.length === c.force.garrison && cars.length === c.force.patrols && w.force.waves === c.force.waves && w.force.waveSize === c.force.waveSize, `${guns.length} guns, ${cars.length} cars`);
    ok(`${goalName(c)}: not done at the start, and a tick leaves the drop open`, stepContract(w) === null && w.over === null && (tick(w, {}), w.over === null));
    // bring the goal about by hand, one short of it first where it is a count
    if (c.goal.kind === "tower") { const st = w.site.tower.stones; for (let i = 0; i < Math.ceil(st.length * 0.5) - 1; i++) st[i].alive = false; ok("a tower just over half standing is not down", stepContract(w) === null, `${(readTower(w).standing * 100).toFixed(1)}%`); st[st.length - 1].alive = false; st[st.length - 2].alive = false; }
    else if (c.goal.kind === "walker") { ok("an enemy walker with its joints whole is not broken, and the line shows its frame", !!w.foe && stepContract(w) === null && readContract(w).line.includes("FRAME 100%"), readContract(w).line); w.foe.mech.joints.find((j) => j.name === "Lknee").torn = true; stepFoe(w); }
    else { const us = c.goal.kind === "guns" ? guns : cars; while (us.length < c.goal.need) { const u = { type: "car", lost: false, b: us[0].b }; w.enemy.units.push(u); us.push(u); } for (let i = 0; i < c.goal.need - 1; i++) us[i].lost = true; ok("one short of the count is not done", stepContract(w) === null && readContract(w).line.includes(`${c.goal.need - 1} OF ${c.goal.need}`), readContract(w).line); us[c.goal.need - 1].lost = true; }
    w.world.t = 100; w.enemy.lostN = 3;
    ok(`${goalName(c)}: met, the drop is won, once`, stepContract(w) === "won" && w.over.won && w.over.at === 100 && stepContract(w) === null);
    const bill = settle(w), held = c.sides.filter((s) => SIDES[s.kind].held(w, s.need)).length;
    const brk = w.foe && w.foe.unit.lost ? 1 : 0;
    ok("a won drop pays the fee, each side goal held, the kills, and the whole frame, less the repair", bill.won && bill.pay.fee === c.fee && bill.pay.sides === held * PAY.side && bill.pay.kills === (3 - brk) * PAY.kill && bill.pay.walker === brk * PAY.walker && bill.pay.whole === PAY.whole && bill.pay.repair === 0 && bill.net === c.fee + held * PAY.side + (3 - brk) * PAY.kill + brk * PAY.walker + PAY.whole, `net ${bill.net}`);
  }
  { const c = B[0], w = down(c); w.falls = 2; w.world.t = 9999; for (const cr of w.traffic.cars) cr.wreck = true; for (const j of w.mech.joints) if (j.env != null) j.jHealth = 0.4;
    ok("a fall, a late clock, a worn frame, and a wrecked car each lose their side goal", !SIDES.nofall.held(w) && !SIDES.clock.held(w, 300) && !SIDES.frame.held(w) && !SIDES.cars.held(w));
    const J = w.mech.joints.filter((j) => j.env != null); w.mech.joints.find((j) => j.name === "Lknee").torn = true; w.enemy.lostN = 2; w.world.t = 50;
    ok("a torn joint loses the drop", stepContract(w) === "lost" && w.over && !w.over.won);
    const bill = settle(w), wear = (J.length - 1) * 0.6 + 1;
    ok("a lost drop pays no fee and no side goals; the kills pay and the repair is charged", !bill.won && bill.pay.fee === 0 && bill.pay.sides === 0 && bill.pay.whole === 0 && bill.pay.kills === 2 * PAY.kill && bill.pay.repair === Math.round(wear * PAY.repair) && bill.net === 2 * PAY.kill - bill.pay.repair, `repair ${bill.pay.repair}, net ${bill.net}`);
    const mem = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
    const s0 = loadSave(mem); s0.board = SEED; s0.salvage = 100; writeSave(s0, mem);
    const s1 = writeSave(bank(loadSave(mem), bill), mem), s2 = loadSave(mem);
    ok("banking a bill adds its net, never goes under zero, counts the drop, and clears the board", s2.salvage === Math.max(0, 100 + bill.net) && s2.drops === 1 && s2.wins === 0 && s2.board === null && s1.salvage === s2.salvage);
    ok("an empty or broken store reads as a new save", loadSave({ getItem: () => "{nope" }).salvage === 0 && loadSave({ getItem: () => null }).drops === 0);
    const q = down(c); abandon(q);
    ok("abandoning ends the drop as a lost one", q.over && !q.over.won && q.over.abandoned && settle(q).abandoned && settle(q).pay.fee === 0);
  }
  const free = bootDrop({ seed: SEED }); free.started = true; tick(free, {});
  ok("a drop with no contract has no goal and no end", free.contract === null && free.over === null);
}

// ---- the enemy's walker
console.log("\nthe enemy walker");
{
  const wr = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const none = bootDrop({ seed: SEED });
  ok("a force with no walker puts none on the site", none.foe === null && !none.enemy.units.some((u) => u.type === "walker") && none.force.walker === 0);
  ok("a HEAVY enemy has a walker and the lighter ones do not", FORCES.every((F) => F.walker === (F.name === "HEAVY" ? 1 : 0)));
  let wc = null; for (let k = 0; k < 400 && !wc; k++) wc = dealBoard(SEED + k).find((c) => c.goal.kind === "walker" && c.strength !== "HEAVY") || null;
  ok("a contract to break the enemy walker has one at any strength, and its board card can say so", !!wc && wc.force.walker === 1 && wc.goal.need === 1);
  const mk = () => { const g = bootDrop({ seed: SEED, contract: { ...dealBoard(SEED)[0], force: { garrison: 2, patrols: 1, waveSize: 1, waves: 1, walker: 1 } } }); g.started = true; for (const u of g.enemy.units) u.nextFire = Infinity; return g; };
  const g = mk(), F = g.foe, m = F.mech, roads = g.site.roads, tw = g.site.tower;
  const far = roads.nodes.filter((c) => Math.hypot(c.x - roads.mark.x, c.z - roads.mark.z) >= FOE.away), dT = (c) => Math.hypot(c.x - tw.x, c.z - tw.z);
  ok("it is built by the carried walker file, on the enemy's side, and counted in the army", !!F && m.team === 2 && m.joints.length === g.mech.joints.length && g.enemy.units.filter((u) => u.type === "walker").length === 1 && F.unit.b === m.hull && readEnemy(g).live === 2 + 1 + 1);
  ok("it stands at the crossing nearest the tower that is at least 60 m from the mark, facing the mark", far.every((c) => dT(F.node) <= dT(c) + 1e-9) && Math.hypot(m.hull.pos.x - F.node.x, m.hull.pos.z - F.node.z) < 0.5 && Math.abs(wr(F.yawT - Math.atan2(roads.mark.x - F.node.x, roads.mark.z - F.node.z))) < 1e-9);
  const here = (x, z) => { const P = g.mech.hull.pos; P.x = x; P.z = z; };
  const ready = () => { m.state.spawnDone = true; m.state.mode = "STAND"; F.rest = 0; };
  ready(); here(m.hull.pos.x + Math.sin(F.yawT) * 30, m.hull.pos.z + Math.cos(F.yawT) * 30);
  stepFoe(g);
  ok("while the player still falls it is not alert and raises no alarm", !F.unit.alert && g.enemy.alarmAt == null);
  g.drop.phase = "down"; here(m.hull.pos.x + Math.sin(F.yawT) * (FOE.sight + 30), m.hull.pos.z + Math.cos(F.yawT) * (FOE.sight + 30));
  stepFoe(g);
  ok("a player on the ground past its sight does not alert it", !F.unit.alert);
  // the player 30 m ahead of it, torso on the line: it sees, raises the alarm, and after its first wait fires one shell of its own kind
  here(m.hull.pos.x + Math.sin(F.yawT) * 30, m.hull.pos.z + Math.cos(F.yawT) * 30);
  const face = (yaw) => { m.state.heading = yaw; for (const b of [m.hull, m.torso]) { b.R[6] = Math.sin(yaw); b.R[8] = Math.cos(yaw); } };
  face(F.yawT);
  const n0 = g.world.projectiles.length, ev0 = stepFoe(g);
  ok("a player inside its sight alerts it, and it raises the alarm", F.unit.alert && g.enemy.alarmAt === g.world.t && ev0 === null && g.world.projectiles.length === n0);
  ok("inside its standoff it holds its crossing", F.goal === null && FOE.standoff > 30);
  g.world.t = F.nextFire + 0.01; face(F.yawT);
  const ev1 = stepFoe(g), sh = g.world.projectiles[g.world.projectiles.length - 1];
  ok("when its wait is up and its torso is on the player it fires one shell", ev1 === "foeshot" && g.world.projectiles.length === n0 + 1 && sh.spec.attacker === "enemy" && sh.spec.ownerMech === m);
  ok("its shell is its own: lighter than the player's cannon, heavier than a gun's", sh.spec.r === FOE.shell.r && sh.spec.dmg === FOE.shell.dmg && sh.spec.kv === FOE.shell.kv && FOE.shell.dmg < 90 && FOE.shell.dmg > ENEMY.shell.dmg);
  const ev2 = stepFoe(g);
  ok("it does not fire again inside its wait", ev2 === null && g.world.projectiles.length === n0 + 1 && F.nextFire >= g.world.t + FOE.period * 0.8 - 1e-9);
  // the player far off down the road: it picks the next crossing toward the player
  const g2 = mk(), F2 = g2.foe; g2.drop.phase = "down"; F2.mech.state.spawnDone = true; F2.mech.state.mode = "STAND"; g2.enemy.alarmAt = 0;
  g2.mech.hull.pos.x = roads.mark.x; g2.mech.hull.pos.z = roads.mark.z;
  stepFoe(g2);
  const dP = (c) => Math.hypot(c.x - roads.mark.x, c.z - roads.mark.z);
  ok("once the alarm is up it is alert, and with the player past its standoff it heads for the next crossing nearer the player", F2.unit.alert && F2.goal && dP(F2.goal) < dP(F2.node) && Math.abs(F2.goal.i - F2.node.i) + Math.abs(F2.goal.j - F2.node.j) === 1 && dP(F2.node) >= FOE.standoff);
  // wounds and the end of it
  const j0 = m.joints.find((j) => j.name === "Rknee"); F.nextFire = Infinity; stepFoe(g); j0.jHealth -= 0.2; plateFoe(g);
  ok("its plate holds a wound to its share", Math.abs(j0.jHealth - (1 - 0.2 * FOE.plate)) < 1e-9 && Math.abs(readFoe(g).frame - j0.jHealth) < 1e-9 && !readFoe(g).broken);
  const lost0 = g.enemy.lostN; j0.torn = true;
  const ev3 = stepFoe(g), ev4 = stepFoe(g);
  ok("a torn joint breaks it, once, and it is counted lost", ev3 === "foe" && ev4 === null && F.unit.lost && g.enemy.lostN === lost0 + 1 && readFoe(g).broken && readFoe(g).frame === 0);
  const car = g2.traffic.cars[0]; car.wreck = false; car.b.pos.x = F2.mech.hull.pos.x + 3; car.b.pos.z = F2.mech.hull.pos.z;
  stepTraffic(g2);
  ok("a car beside the enemy walker is held", car.held && car.b.goal === null);
}

// ---- the hangar: the seven parts, their marks, and what each mark sets
console.log("\nthe parts");
{
  const flat = (o) => JSON.stringify(o);
  ok("there are seven parts and each has three marks with a name and a line saying what it does", PARTS.length === 7 && PARTS.every((P) => P.marks.length === 3 && P.marks.every((m) => m.name && m.does && m.fit)));
  ok("every mark of every part sets a number the mark before it did not", PARTS.every((P) => flat(P.marks[0].fit) !== flat(P.marks[1].fit) && flat(P.marks[1].fit) !== flat(P.marks[2].fit)));
  const top = Object.fromEntries(PARTS.map((P) => [P.key, 2])), none = cleanMarks();
  ok("a save with no marks, or broken ones, reads every part at mark I", PARTS.every((P) => none[P.key] === 0) && flat(cleanMarks({ legs: 9, arm: -3, eyes: "x" })) === flat({ ...none, legs: 2 }));
  const a = bootDrop({ seed: SEED }), b = bootDrop({ seed: SEED, parts: top }), F = b.fit;
  const leg = (g) => g.mech.joints.find((j) => j.name === "Lknee").env, arm = (g) => g.mech.joints.find((j) => j.name === "LarmSwing").env, waist = (g) => g.mech.joints.find((j) => j.name === "waist").env;
  ok("a machine with no parts bought carries the engine's own numbers", a.plate === PLATE && flat(waits(a)) === flat(RELOAD) && a.fit.rockets === 3 && a.fit.shell === null && a.fit.blow === null && !a.fit.marks && !a.fit.lead && a.fit.cone === AIM.cone);
  ok("LEGS sets the load the leg joints hold, and no other joint's", Math.abs(leg(b) / leg(a) - F.legHold) < 1e-9 && F.legHold > 1 && arm(b) === arm(a) && waist(b) === waist(a));
  ok("FRAME sets the share of a burst that wounds a joint", Math.abs(b.plate - PLATE * F.plate) < 1e-12 && b.plate < a.plate);
  ok("GAS sets how fast the store fills, leaves the store the size the leap was proven on, and the machine hangs with a full store", b.mech.gasMax === a.mech.gasMax && F.store === 1 && Math.abs(b.mech.gasPwr / a.mech.gasPwr - F.fill) < 1e-9 && F.fill > 1 && b.mech.gasJ === b.mech.gasMax);
  fitParts(b, top); fitParts(b, top);
  ok("fitting the same marks again changes nothing", Math.abs(leg(b) / leg(a) - F.legHold) < 1e-9 && Math.abs(b.mech.gasMax / a.mech.gasMax - F.store) < 1e-9 && Math.abs(b.plate - PLATE * F.plate) < 1e-12);
  fitParts(b, none);
  ok("fitting mark I again gives the carried machine back", leg(b) === leg(a) && b.plate === a.plate && b.mech.gasMax === a.mech.gasMax && b.mech.gasPwr === a.mech.gasPwr);
  // the weapons of a top-mark machine: one call each, on open ground with the torso on the aim
  const armed = (parts) => { const g = bootDrop({ seed: SEED, parts }); g.started = true; g.drop.phase = "down"; g.mech.state.mode = "STAND"; g.world.t = 50; for (const u of g.enemy.units) u.lost = true;
    const T = g.site.tower, off = Math.atan2(T.x - g.mech.hull.pos.x, T.z - g.mech.hull.pos.z) + Math.PI; g.mech.state.heading = off; g.mech.torso.R[6] = Math.sin(off); g.mech.torso.R[8] = Math.cos(off); g.mech.hull.R[6] = Math.sin(off); g.mech.hull.R[8] = Math.cos(off); return g; };
  const w0 = armed(none), w2 = armed(top), aim = { yaw: 0, range: 40 };
  stepArms(w0, { fire: true, aim }); stepArms(w2, { fire: true, aim });
  const sh0 = w0.world.projectiles[0].spec, sh2 = w2.world.projectiles[0].spec;
  ok("RIGHT ARM sets the shell: the top cannon's shell bursts wider and harms more than the first's", w0.world.projectiles.length === 1 && w2.world.projectiles.length === 1 && sh2.r === F.shell.r && sh2.kv === F.shell.kv && sh2.dmg === F.shell.dmg && sh2.r > sh0.r && sh2.dmg > sh0.dmg);
  w0.world.t += 0.65; w2.world.t += 0.65; stepArms(w0, { fire: true, aim }); stepArms(w2, { fire: true, aim });
  ok("RIGHT ARM sets the cannon's wait: at 0.65 s the top cannon fires again and the first does not", w0.world.projectiles.length === 1 && w2.world.projectiles.length === 2 && F.cannonWait < 0.65 && RELOAD.cannon > 0.65);
  const m0 = w0.world.projectiles.length, m2 = w2.world.projectiles.length;
  stepArms(w0, { missiles: true, aim }); stepArms(w2, { missiles: true, aim });
  ok("SHOULDERS sets the rockets in a salvo", w0.world.projectiles.length - m0 === 3 && w2.world.projectiles.length - m2 === F.rockets && F.rockets === 7);
  stepArms(w0, { barrage: true, aim }); stepArms(w2, { barrage: true, aim }); const b0 = w0.world.projectiles.length, b2 = w2.world.projectiles.length;
  w0.world.t += 20; w2.world.t += 20; stepArms(w0, { barrage: true, aim }); stepArms(w2, { barrage: true, aim });
  ok("SHOULDERS sets the barrage's wait: at 20 s the top pod fires again and the first does not", w0.world.projectiles.length === b0 && w2.world.projectiles.length === b2 + 9 && F.barrageWait < 20);
  ok("LEFT ARM sets the kick's wait", waits(w2).kick === F.kickWait && F.kickWait < RELOAD.kick);
  // the blow: one swing of the kick a quarter second in
  const e0 = w0.world.events.length, e2 = w2.world.events.length;
  w0.mech.state.kick = { t: 0.3, dur: 1 }; w2.mech.state.kick = { t: 0.3, dur: 1 }; stepArms(w0, { aim }); stepArms(w2, { aim });
  const booms = (g, n) => g.world.events.slice(n).filter((e) => e.type === "boom");
  ok("LEFT ARM sets the blow: a kick of the fist bursts ahead of the walker once, and a bare arm's kick does not", booms(w0, e0).length === 0 && booms(w2, e2).length === 1 && booms(w2, e2)[0]._jw[w2.mech.id] === 1);
  stepArms(w2, { aim });
  ok("one kick gives one blow", booms(w2, e2).length === 1);
  const at = ramBlow(w2, F.blow), hp = w2.mech.hull.pos, ahead = (at.x - hp.x) * Math.sin(w2.mech.state.heading) + (at.z - hp.z) * Math.cos(w2.mech.state.heading);
  ok("the blow lands ahead of the walker, clear of its own hull", ahead > F.blow.r && ahead < F.blow.r + 2);
  // the eyes: a wider lock, and the lead on a moving unit
  const eye = (parts) => { const g = armed(parts), u = g.enemy.units[0], hd = g.mech.state.heading; u.lost = false; u.b.pos.x = g.mech.hull.pos.x + Math.sin(hd) * 60; u.b.pos.z = g.mech.hull.pos.z + Math.cos(hd) * 60; u.b.v.x = Math.cos(hd) * 8; u.b.v.z = -Math.sin(hd) * 8; return g; };
  const y0 = eye(none), y2 = eye(top), wide = { yaw: AIM.cone * 1.5, range: 60 };
  stepArms(y0, { aim: wide }); stepArms(y2, { aim: wide });
  ok("EYES sets how wide the aim locks: an aim one and a half cones off locks with the mast and not without", y0.aim.lock === null && y2.aim.lock === "enemy" && F.cone > AIM.cone * 1.5);
  stepArms(y0, { aim: { yaw: 0, range: 60 } });
  ok("EYES sets the lead: the sensor head aims ahead of a unit crossing the line, the head lamp at the unit", y0.aim.lock === "enemy" && Math.abs(y0.aim.yaw) < 1e-6 && Math.abs(y2.aim.yaw) > 0.03 && Math.abs(Math.abs(Math.tan(y2.aim.yaw)) - 8 * (60 / 120) / 60) < 0.01, `${y2.aim.yaw.toFixed(3)}`);
  // buying
  const s0 = { ...loadSave({ getItem: () => null }), salvage: PRICE[1] + PRICE[2] + 50 };
  const s1 = buyPart(s0, "legs"), s2 = buyPart(s1, "legs");
  ok("buying a mark takes its price from the salvage and raises that part one mark, and no other", s1.salvage === s0.salvage - PRICE[1] && s1.parts.legs === 1 && s2.salvage === 50 && s2.parts.legs === 2 && PARTS.every((P) => P.key === "legs" || s2.parts[P.key] === 0) && s0.parts.legs === 0);
  ok("a part at its top mark cannot be bought again, and has no price", buyPart({ ...s2, salvage: 99999 }, "legs") === null && nextPrice(s2.parts, "legs") === null);
  ok("a buy the salvage cannot cover is refused", buyPart(s2, "frame") === null && buyPart({ ...s2, salvage: PRICE[1] - 1 }, "frame") === null && buyPart(s0, "nothing") === null);
  const mem = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
  writeSave(s2, mem);
  ok("the marks are kept in the save and come back from it", flat(loadSave(mem).parts) === flat(s2.parts) && loadSave(mem).salvage === 50);
  ok("a save from before the hangar reads every part at mark I", flat(loadSave({ getItem: () => JSON.stringify({ salvage: 300, drops: 2, wins: 1, board: null }) }).parts) === flat(none));
}

// ---- the tape and the debrief
console.log("\nthe tape and the debrief");
{
  const flat = (o) => JSON.stringify(o);
  const q = quant({ fwd: 0.123456, turn: -0.98765, leap: 1, fire: 0, missiles: true, aim: { yaw: 0.123456, range: 43.21 } });
  ok("the hands are rounded before the world sees them: walk and turn to a hundredth, the aim to a thousandth of a radian and a tenth of a meter", q.fwd === 0.12 && q.turn === -0.99 && q.leap === true && q.fire === false && q.missiles === true && q.barrage === false && q.kick === false && q.aim.yaw === 0.123 && q.aim.range === 43.2 && quant({}).aim === null && quant({}).fwd === 0);
  ok("rounding hands already rounded changes nothing", flat(quant(q)) === flat(q));
  const t = makeTape({ board: SEED, slot: 1, marks: cleanMarks() }), same = { fwd: 1, turn: 0, fire: true, aim: null };
  const a1 = record(t, same), a2 = record(t, same), a3 = record(t, same);
  ok("the tape takes a row only when the hands change, and counts every tick", t.n === 3 && t.rows.length === 1 && flat(a1) === flat(a3) && flat(a2) === flat(quant(same)));
  // hands drawn from the gate's own seed, then played back
  let sd = (SEED * 2654435761) >>> 0; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const given = [a1, a2, a3];
  for (let i = 0; i < 60; i++) { const hold = rnd() < 0.5; given.push(record(t, hold ? given[given.length - 1] : { fwd: rnd() * 2 - 1, turn: rnd() * 2 - 1, leap: rnd() < 0.1, fire: rnd() < 0.5, missiles: rnd() < 0.3, barrage: rnd() < 0.1, kick: rnd() < 0.1, aim: rnd() < 0.5 ? { yaw: rnd() - 0.5, range: 10 + rnd() * 100 } : null })); }
  const rd = playTape(t), got = []; for (let h = rd.next(); h; h = rd.next()) got.push(h);
  ok("a tape played back gives the world, tick for tick, the hands it was given, then runs out", got.length === given.length && got.length === t.n && got.every((h, i) => flat(h) === flat(given[i])) && rd.done && rd.next() === null, `${t.n} ticks, ${t.rows.length} rows`);
  const text = packTape(t, { bill: { net: 5 } }), t2 = unpackTape(text), rd2 = playTape(t2), got2 = []; for (let h = rd2.next(); h; h = rd2.next()) got2.push(h);
  ok("the tape goes to text and back and plays the same, and carries what it was the tape of", flat(got2) === flat(got) && t2.board === SEED && t2.slot === 1 && flat(t2.marks) === flat(cleanMarks()) && t2.bill.net === 5);
  ok("a text that is not a tape reads as none", unpackTape("{nope") === null && unpackTape(null) === null && unpackTape("{}") === null && unpackTape(JSON.stringify({ v: 2, rows: [], n: 0 })) === null);
  const tq = makeTape({}); record(tq, same); record(tq, same); recordQuit(tq); recordQuit(tq); record(tq, same);
  const rq = playTape(tq), qs = []; while (!rq.done) { qs.push(rq.quit); rq.next(); }
  ok("walking away from the job is on the tape at its tick, once", tq.quitAt === 2 && flat(qs) === flat([false, false, true]));
  // one tick of two worlds of the same site, given the same hands
  const c = dealBoard(SEED)[0], mk = () => { const w = bootDrop({ seed: c.site, contract: c }); w.started = true; return w; }, w1 = mk(), w2 = mk();
  const hands = quant({ fwd: 1, turn: 0.2, fire: true }); tick(w1, hands); tick(w2, hands);
  const spot = (w) => w.world.bodies.map((b) => `${b.pos.x},${b.pos.y},${b.pos.z}`).join(";");
  ok("two worlds of the same site given the same hands for a tick are the same world", spot(w1) === spot(w2) && w1.world.t === w2.world.t && w1.world.bodies.length > 100);
  w1.drop.phase = "down"; w1.drop.landedAt = 0; w1.over = { won: true, at: 10 };
  const J = w1.mech.joints.filter((j) => j.env != null); J[0].jHealth = 0.4; J[1].torn = true;
  const bill = settle(w1);
  ok("the debrief has every joint as it came home: its health, and nothing for a torn one", bill.joints.length === J.length && bill.joints.length === 15 && bill.joints[0].health === 0.4 && bill.joints[1].torn && bill.joints[1].health === 0 && bill.joints.slice(2).every((j) => j.health === 1 && !j.torn) && bill.joints.every((j, i) => j.name === J[i].name));
}

// ---- sound
console.log("\nsound");
{
  const g = bootDrop({ seed: SEED }), snd = makeSound(g);
  ok("the sound's echo faces are the tower and every building of the site", snd.faces.length === 1 + g.site.blocks.length && snd.faces.every((f) => Number.isFinite(f.x) && Number.isFinite(f.z) && f.r > 0) && snd.faces[0].x === g.site.tower.x);
  ok("sound is off until the first press, and is not muted on a new save", snd.on === false && snd.muted === false && loadSave({ getItem: () => null }).muted === false && EAR.range > 0);
  const evs = [{ type: "boom", x: 0, z: 0, r: 2 }, { type: "muzzle", x: 1, z: 1, kind: "shell" }];
  snd.hear(evs); snd.frame(1 / 60);
  ok("an event met while the sound is off is marked heard, so it is not played late", evs.every((e) => e._heard === true));
  snd.setMuted(true); const m1 = snd.muted; snd.setMuted(false);
  ok("the sound can be turned off and on", m1 === true && snd.muted === false);
  const mem = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
  writeSave({ ...loadSave(mem), muted: true }, mem);
  const kept = loadSave(mem), banked = bank(kept, { net: 10, won: true });
  ok("the choice is kept in the save, through a banked drop and a bought part", kept.muted === true && banked.muted === true && buyPart({ ...kept, salvage: 5000 }, "legs").muted === true);
}

console.log(`\n[the right stick] seed ${SEED}`);
{ let sd = (SEED * 2246822519) >>> 0; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const mid = stickAim(0, 0), midR = AIM.rangeMin + Math.pow(0.5, 1.5) * (AIM.rangeMax - AIM.rangeMin);
  ok("the middle of the stick aims straight ahead at the middle of the range", mid.yaw === 0 && Math.abs(mid.range - midR) < 1e-9);
  const L = stickAim(-1, 0), R = stickAim(1, 0), U = stickAim(0, -1), D = stickAim(0, 1);
  ok("full left and full right swing the torso to its stops, left as plus", Math.abs(L.yaw - AIM.yawMax) < 1e-9 && Math.abs(R.yaw + AIM.yawMax) < 1e-9);
  ok("full up reaches the far end of the range and full down the near end", Math.abs(U.range - AIM.rangeMax) < 1e-9 && Math.abs(D.range - AIM.rangeMin) < 1e-9);
  const x = rnd() * 2 - 1, y = rnd() * 2 - 1, a = stickAim(x, y), b = stickAim(x * 5, y * 5), m = Math.hypot(x, y) || 1, c = stickAim(x / m, y / m);
  ok("any stick position gives an aim inside the torso's stops and the range", Math.abs(a.yaw) <= AIM.yawMax && a.range >= AIM.rangeMin && a.range <= AIM.rangeMax, `x ${x.toFixed(3)} y ${y.toFixed(3)}`);
  ok("a pull past the rim counts as the rim", Math.abs(b.yaw - c.yaw) < 1e-9 && Math.abs(b.range - c.range) < 1e-9);
  const sm = (rnd() * 2 - 1) * STICK.dead * 0.99;
  ok("a swing inside the dead middle is no swing", stickAim(sm, y).yaw === 0);
  // the hookup, with stand-ins for the page's pieces: held sets the aim, let go clears it, and another finger's lift does not
  const on = {}, el = { addEventListener(k, f) { on[k] = f; }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 100, top: 200, width: 132 }) }, knob = { style: {} }, hands = { aim: null };
  hookAimStick(el, knob, hands);
  const ev = (id, cx, cy) => ({ pointerId: id, clientX: cx, clientY: cy, preventDefault() {} });
  on.pointerdown(ev(7, 100 + 66 + x * 66, 200 + 66 + y * 66));
  const held = hands.aim, want = stickAim(x, y);
  ok("a thumb on the stick sets the aim the stick position gives", held && Math.abs(held.yaw - want.yaw) < 1e-9 && Math.abs(held.range - want.range) < 1e-9);
  on.pointerup(ev(8, 0, 0)); const still = hands.aim !== null;
  on.pointerup(ev(7, 0, 0));
  ok("another finger's lift leaves the aim; the thumb's lift clears it and the walker aims itself", still && hands.aim === null && knob.style.transform === "");
  const q = quant({ aim: want });
  ok("the tape holds the stick's aim as the world is given it", q.aim && Math.abs(q.aim.yaw - want.yaw) <= 0.0005 + 1e-12 && Math.abs(q.aim.range - want.range) <= 0.05 + 1e-12);
}

console.log(`\n[what breaks] seed ${SEED}`);
{ let sd = (SEED * 3266489917) >>> 0; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const g = bootDrop({ seed: SEED }), W = g.world, blk = g.site.blocks[Math.floor(rnd() * g.site.blocks.length)];
  // a burst on the outer face of a wall stone one story up
  const s = blk.stones.find((b) => b.gpos[0] === 0 && b.gpos[1] === 1 && b.gpos[2] === 1), r = 2.4, R = r + BITE.reach;
  const ex = s.pos.x - 1.6, ey = s.pos.y, ez = s.pos.z;
  const inside = blk.stones.filter((b) => Math.hypot(b.pos.x - ex, b.pos.y - ey, b.pos.z - ez) <= R), outside = blk.stones.filter((b) => !inside.includes(b));
  const live = (b) => (W.weldsOf.get(b.id) || []).filter((w) => !w.broken).length;
  const before = outside.map(live), ev0 = W.events.length;
  W.events.push({ type: "boom", x: ex, y: ey, z: ez, r, kind: "shell" });
  const cut = bite(g);
  ok("a burst on a wall cuts loose every stone inside its bite, and more than one", inside.length > 1 && inside.every((b) => live(b) === 0 && !b.sleeping), `${inside.length} stones`);
  ok("each cut is told to the world once as a broken weld", cut > 0 && W.events.filter((e, i) => i > ev0 && e.type === "weldbreak").length === cut);
  ok("a cut stone is thrown through the wall, away from the burst", inside.every((b) => b.v.x > 0));
  ok("a stone outside the bite keeps every weld it has to another stone outside it", outside.every((b) => (W.weldsOf.get(b.id) || []).every((w) => w.broken === (inside.includes(w.a) || inside.includes(w.b)))) && outside.some((b, k) => live(b) === before[k]));
  ok("the same burst bites once", bite(g) === 0);
  const far = bootDrop({ seed: SEED }); far.world.events.push({ type: "boom", x: far.site.blocks[0].x, y: far.site.blocks[0].top + R + 4, z: far.site.blocks[0].z, r, kind: "shell" });
  ok("a burst out of reach of any stone cuts nothing", bite(far) === 0);
  // the fall
  const f = bootDrop({ seed: SEED }), fb = f.site.blocks[Math.floor(rnd() * f.site.blocks.length)]; f.fellTick = FELL.every - 1;
  ok("a building no weld broke in is not looked at", fallen(f) === 0 && !fb.fell);
  fb.hit = true; for (const b of fb.stones.slice(0, Math.ceil(fb.stones.length * (1 - FELL.share)) + 1)) b.pos.y -= 3 * STONE.pitch;
  f.fellTick = FELL.every - 1; const n1 = fallen(f), told = f.world.events.filter((e) => e.type === "collapse");
  f.fellTick = FELL.every - 1; const n2 = fallen(f);
  ok("a building with under half its stones in place has come down, told once", n1 === 1 && fb.fell === true && told.length === 1 && told[0].x === fb.x && n2 === 0);
  // the foot
  const c = bootDrop({ seed: SEED }), car = c.traffic.cars[Math.floor(rnd() * c.traffic.cars.length)], other = c.traffic.cars.find((o) => o !== car), foot = c.mech.legs[rnd() < 0.5 ? "L" : "R"].foot;
  const nb = c.world.bodies.length;
  ok("a town car no foot is on is left alone", crush(c) === 0 && !car.flat && c.world.bodies.length === nb);
  car.b.pos.x = foot.pos.x + (rnd() - 0.5); car.b.pos.z = foot.pos.z + (rnd() - 0.5); car.b.pos.y = foot.pos.y;
  const n = crush(c);
  ok("a town car under a foot is flattened: a wreck, out of the world, lying on the ground", n === 1 && car.flat && car.wreck && !car.b.alive && c.world.bodies.length === nb - 1 && !c.world.bodies.includes(car.b) && !c.world.byId.has(car.b.id) && Math.abs(car.b.pos.y - c.field.heightAt(car.b.pos.x, car.b.pos.z) - CRUSH.lie) < 1e-9);
  ok("the flattening is told to the world, and breaks the side goal of no town car wrecked", c.world.events.some((e) => e.type === "crush") && SIDES.cars.held(c) === false && !other.flat);
  ok("a flat car is flattened once", crush(c) === 0);
  car.b.pos.y = -999; c.started = true; let threw = null; try { tick(c, {}); } catch (e) { threw = e; }
  ok("the world steps on with the flat car gone from it", threw === null, threw ? String(threw) : "");
  const hi = bootDrop({ seed: SEED }), hc = hi.traffic.cars[0], hf = hi.mech.legs.L.foot; hc.b.pos.x = hf.pos.x; hc.b.pos.z = hf.pos.z; hc.b.pos.y = hf.pos.y - hf.hy - hc.b.hy - CRUSH.over - 0.5;
  ok("a foot still well over a car's roof does not flatten it", crush(hi) === 0 && !hc.flat);
  const arm = bootDrop({ seed: SEED }), au = arm.enemy.units.find((u) => u.type === "car"), af = arm.mech.legs.L.foot; au.b.pos.x = af.pos.x; au.b.pos.z = af.pos.z; au.b.pos.y = af.pos.y;
  ok("an armored car under a foot is not flattened by this rule", crush(arm) === 0 && au.b.alive && arm.world.bodies.includes(au.b));
}

console.log(`\n${fail ? "GATE FAIL" : "GATE PASS"} — ${pass} PASS / ${fail} FAIL — seed ${SEED}`);
process.exit(fail ? 1 : 0);
