#!/usr/bin/env node
// WALKER DROP — gate.mjs: the checks that must hold before anything lands.
// Each check is one call or one tick. The seed is rolled here and printed.
// A rerun takes the seed back on the command line: node scripts/gate.mjs 12345
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { bootDrop, tick, readWalker, readTower, DROP, WALK_SET, PLATE } from "../src/sim.js";
import { TOWN, STONE, ROADS, standing } from "../src/site.js";
import { CAR, stepTraffic, readTraffic } from "../src/traffic.js";
import { ENEMY, stepEnemy, readEnemy } from "../src/enemy.js";
import { explode } from "../engine/core.js";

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
ok("the walker carries the walking numbers that climb, with no walking speed cap", mech._govCap === undefined && mech.k.raibert === WALK_SET.k.raibert && mech.k.kDCM === WALK_SET.k.kDCM && mech.k.kCapture === WALK_SET.k.kCapture && mech.tune.windCap === WALK_SET.tune.windCap);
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
  ok("a dead unit is lost and counted once", e3 === "lost" && c0.lost && readEnemy(a).lost === 1 && (stepEnemy(a), readEnemy(a).lost === 1));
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

console.log(`\n${fail ? "GATE FAIL" : "GATE PASS"} — ${pass} PASS / ${fail} FAIL — seed ${SEED}`);
process.exit(fail ? 1 : 0);
