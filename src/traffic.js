// WALKER DROP — traffic.js: the cars on the town's roads.
// Each car is one of the engine's own vehicles: a hull on four sprung wheels,
// steered toward a point by the engine's driving code. This file only picks
// the point: a spot ahead in the car's lane, and a new road at each crossing.
import { addBody, mulberry32 } from "../engine/core.js";
import { ROADS } from "./site.js";

// hull, springs, and gearing follow COLDSNAP's jeep (its specs.js, JEEP), with a car's longer body and a town's speed
export const CAR = {
  mass: 1100, hx: 0.9, hy: 0.6, hz: 2.1, hp: 60,
  speed: 9, accCap: 3.5,
  susp: { kx: 0.85, kz: 1.3, rest: 0.48, travel: 0.4, rate: 66000, damp: 6000 },
  count: 16, carrot: 9, turnAt: 7, gap: 9, clear: 34,
};
export const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// the lane from crossing a toward crossing b: its start, its end, its direction
export function lane(a, b) {
  const dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z), rx = -dz, rz = dx; // right of travel
  const inset = ROADS.half + 1;
  return { a, b, dx, dz, x0: a.x + dx * inset + rx * ROADS.lane, z0: a.z + dz * inset + rz * ROADS.lane, x1: b.x - dx * inset + rx * ROADS.lane, z1: b.z - dz * inset + rz * ROADS.lane };
}
export function nextLane(roads, ln, rnd) {
  const here = ln.b, outs = [];
  for (const [di, dj] of DIRS) {
    const n = roads.node(here.i + di, here.j + dj);
    if (!n || n === ln.a) continue;
    outs.push({ n, straight: di === ln.dx && dj === ln.dz });
  }
  if (!outs.length) return lane(here, ln.a); // a dead end: back the way it came
  const st = outs.find((o) => o.straight);
  const pick = st && rnd() < 0.6 ? st : outs[Math.floor(rnd() * outs.length)];
  return lane(here, pick.n);
}

export function raiseTraffic(game) {
  const { world, field, seed, site } = game, roads = site.roads;
  const rnd = mulberry32((seed ^ 0x7ca55e11) >>> 0);
  const cars = [], T = { cars, rnd };
  let tries = 0;
  while (cars.length < CAR.count && tries++ < 400) {
    const a = roads.nodes[Math.floor(rnd() * roads.nodes.length)], d = DIRS[Math.floor(rnd() * 4)], b = roads.node(a.i + d[0], a.j + d[1]);
    if (!b) continue;
    const ln = lane(a, b), t = 0.15 + rnd() * 0.7, x = ln.x0 + (ln.x1 - ln.x0) * t, z = ln.z0 + (ln.z1 - ln.z0) * t;
    if (Math.hypot(x - roads.mark.x, z - roads.mark.z) < CAR.clear) continue;
    if (cars.some((c) => Math.hypot(c.b.pos.x - x, c.b.pos.z - z) < 12)) continue;
    const yaw = Math.atan2(ln.dx, ln.dz);
    const body = addBody(world, { kind: "vehicle", group: "car", team: 0, mass: CAR.mass, hx: CAR.hx, hy: CAR.hy, hz: CAR.hz, x, y: field.heightAt(x, z) + CAR.hy + CAR.susp.rest, z, hp: CAR.hp, friction: 0.6, restitution: 0.02, q: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) } });
    body.squad = true; // hands the hull to the engine's own driving code
    body.susp = { ...CAR.susp }; body.spdF = CAR.speed; body.spdR = 3; body.accCap = CAR.accCap;
    cars.push({ b: body, ln, paint: Math.floor(rnd() * 6), wreck: false, held: false });
  }
  game.traffic = T;
  return T;
}

// one tick of the traffic, run before the world steps
export function stepTraffic(game) {
  const T = game.traffic, roads = game.site.roads, W = game.mech.hull.pos;
  for (const c of T.cars) {
    const b = c.b;
    if (c.wreck) continue;
    if (!b.alive || b.R[4] < 0.3) { c.wreck = true; b.goal = null; b.squad = false; continue; }
    let ln = c.ln;
    // where the car is along its lane; at the lane's end it takes a road out of the crossing
    let along = (b.pos.x - ln.x0) * ln.dx + (b.pos.z - ln.z0) * ln.dz, len = (ln.x1 - ln.x0) * ln.dx + (ln.z1 - ln.z0) * ln.dz;
    if (along > len - CAR.turnAt) { ln = c.ln = nextLane(roads, ln, T.rnd); along = (b.pos.x - ln.x0) * ln.dx + (b.pos.z - ln.z0) * ln.dz; len = (ln.x1 - ln.x0) * ln.dx + (ln.z1 - ln.z0) * ln.dz; }
    // hold for anything in the road ahead: the walker, or another car
    const fx = b.R[6], fz = b.R[8];
    let held = false;
    const ahead = (px, pz, reach, width) => { const ox = px - b.pos.x, oz = pz - b.pos.z, f = ox * fx + oz * fz, s = Math.abs(ox * fz - oz * fx); return f > 0 && f < reach && s < width; };
    if (ahead(W.x, W.z, CAR.clear, 7) || Math.hypot(W.x - b.pos.x, W.z - b.pos.z) < 9) held = true;
    else for (const o of T.cars) if (o !== c && !o.flat && ahead(o.b.pos.x, o.b.pos.z, CAR.gap, 1.8)) { held = true; break; }
    if (!held && game.foe && !game.foe.unit.lost) { const V = game.foe.mech.hull.pos; if (ahead(V.x, V.z, CAR.clear, 7) || Math.hypot(V.x - b.pos.x, V.z - b.pos.z) < 9) held = true; } // and for the enemy's walker the same // drivers stop well short of the walker and stay stopped beside it: its feet span both lanes
    c.held = held;
    if (held) { b.goal = null; continue; }
    const s = Math.max(0, Math.min(len, along + CAR.carrot));
    b.goal = { x: ln.x0 + ln.dx * s, z: ln.z0 + ln.dz * s };
  }
}

export function readTraffic(game) { let moving = 0, wrecks = 0; for (const c of game.traffic.cars) { if (c.wreck) wrecks++; else moving++; } return { moving, wrecks }; }
