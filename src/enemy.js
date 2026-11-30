// WALKER DROP — enemy.js: the army that holds the site.
// A garrison of guns stands at the foot of the tower. Armored cars patrol the
// roads. A unit that sees the walker shoots at it and raises the alarm; the
// alarm brings more armored cars in from the edge of town on a clock. Every
// unit is one of the engine's vehicles: it can be shelled, kicked, stepped
// on, and rolled over.
import { addBody, fireProjectile, aimSolve, mulberry32 } from "../engine/core.js";
import { ROADS } from "./site.js";
import { lane, DIRS } from "./traffic.js";

export const ENEMY = {
  gun: { hx: 1.1, hy: 0.7, hz: 1.4, mass: 1800, hp: 60, sight: 75, period: 7.0, speed: 0 },
  car: { hx: 1.2, hy: 0.75, hz: 2.3, mass: 2600, hp: 90, sight: 65, period: 8.0, speed: 7, accCap: 3, standoff: 30,
    susp: { kx: 0.85, kz: 1.3, rest: 0.48, travel: 0.4, rate: 150000, damp: 13000 } },
  shell: { kind: "shell", r: 2.6, kv: 2, dmg: 6, crater: 0.25, attacker: "enemy" },
  shellSpeed: 46, spread: 0.09,
  garrison: 4, patrols: 3,
  wave: { size: 2, every: 40, max: 3 },
  tipped: 2.0, // seconds on its side or back before a unit counts as lost
  carrot: 9, turnAt: 7,
};

function addUnit(game, type, x, z, yaw) {
  const T = ENEMY[type], { world, field } = game;
  const b = addBody(world, { kind: "vehicle", group: "enemy", team: 2, mass: T.mass, hx: T.hx, hy: T.hy, hz: T.hz, x, y: field.heightAt(x, z) + T.hy + (T.susp ? T.susp.rest : 0.05), z, hp: T.hp, friction: 0.8, restitution: 0.02, q: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) } });
  if (T.speed > 0) { b.squad = true; b.susp = { ...T.susp }; b.spdF = T.speed; b.spdR = 3; b.accCap = T.accCap; } // driven by the engine's own driving code
  const u = { type, b, alert: false, lost: false, tipT: 0, aimYaw: yaw, nextFire: 0, ln: null, flash: 0 };
  game.enemy.units.push(u);
  return u;
}

// how strong the army is on this drop. A contract may set it; with none it is the standing numbers above.
export const forceOf = (f = {}) => ({ garrison: f.garrison ?? ENEMY.garrison, patrols: f.patrols ?? ENEMY.patrols, waveSize: f.waveSize ?? ENEMY.wave.size, waves: f.waves ?? ENEMY.wave.max, walker: f.walker ?? 0 });

export function raiseEnemy(game) {
  if (!game.force) game.force = forceOf();
  const { site, seed } = game, roads = site.roads;
  const rnd = mulberry32((seed ^ 0x0e4e3a11) >>> 0);
  const E = game.enemy = { units: [], rnd, alarmAt: null, waves: 0, nextWaveT: null, lostN: 0 };
  // the garrison: guns on the tower's forecourt, one facing each road
  const tw = site.tower, r = (tw.half.x + site.room / 2) / 2 + 1;
  for (let k = 0; k < game.force.garrison; k++) { const a = (k * Math.PI * 2) / game.force.garrison; addUnit(game, "gun", tw.x + Math.sin(a) * r, tw.z + Math.cos(a) * r, a); }
  // the patrols: armored cars on the roads, out of sight of the mark
  let tries = 0, n = 0;
  while (n < game.force.patrols && tries++ < 200) {
    const a = roads.nodes[Math.floor(rnd() * roads.nodes.length)], d = DIRS[Math.floor(rnd() * 4)], b = roads.node(a.i + d[0], a.j + d[1]);
    if (!b) continue;
    const ln = lane(a, b), x = (ln.x0 + ln.x1) / 2, z = (ln.z0 + ln.z1) / 2;
    if (Math.hypot(x - roads.mark.x, z - roads.mark.z) < 70) continue;
    if (E.units.some((u) => Math.hypot(u.b.pos.x - x, u.b.pos.z - z) < 14) || game.traffic.cars.some((c) => Math.hypot(c.b.pos.x - x, c.b.pos.z - z) < 10)) continue;
    addUnit(game, "car", x, z, Math.atan2(ln.dx, ln.dz)).ln = ln; n++;
  }
  return E;
}

// a wave of armored cars enters on the roads at the edge of town nearest the walker, not closer than 70 m
function sendWave(game) {
  const E = game.enemy, roads = game.site.roads, P = game.mech.hull.pos, n = ROADS.n;
  const edge = roads.nodes.filter((c) => Math.max(Math.abs(c.i), Math.abs(c.j)) === n && Math.hypot(c.x - P.x, c.z - P.z) > 70);
  edge.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z) || a.i - b.i || a.j - b.j);
  let sent = 0;
  for (const c of edge) {
    if (sent >= game.force.waveSize) break;
    const ln = pickLane(roads, c, null, P);
    if (!ln) continue;
    if (E.units.some((u) => !u.lost && Math.hypot(u.b.pos.x - ln.x0, u.b.pos.z - ln.z0) < 8)) continue;
    const u = addUnit(game, "car", ln.x0, ln.z0, Math.atan2(ln.dx, ln.dz)); u.ln = ln; u.alert = true; u.wave = true; sent++;
  }
  if (sent) E.waves++;
  return sent;
}

// the road out of a crossing that ends nearest a point; never straight back unless it is the only road
function pickLane(roads, here, from, P) {
  let best = null, bd = Infinity;
  for (const [di, dj] of DIRS) { const nd = roads.node(here.i + di, here.j + dj); if (!nd || nd === from) continue; const d = Math.hypot(nd.x - P.x, nd.z - P.z); if (d < bd - 0.01) { bd = d; best = nd; } }
  return best ? lane(here, best) : from ? lane(here, from) : null;
}

function shoot(game, u, T) {
  const { world, mech } = game, E = game.enemy, b = u.b, tg = mech.torso.pos;
  const az = Math.atan2(tg.x - b.pos.x, tg.z - b.pos.z) + (E.rnd() - 0.5) * 2 * ENEMY.spread;
  const from = { x: b.pos.x + Math.sin(az) * (T.hz + 0.9), y: b.pos.y + T.hy + 0.7, z: b.pos.z + Math.cos(az) * (T.hz + 0.9) };
  const d = Math.max(2, Math.hypot(tg.x - from.x, tg.z - from.z));
  let pitch = aimSolve(ENEMY.shellSpeed, d, tg.y - from.y, world.gravity);
  if (pitch == null) pitch = 0.6;
  pitch += (E.rnd() - 0.5) * 2 * ENEMY.spread;
  u.aimYaw = az; u.flash = world.t;
  return fireProjectile(world, from, { x: Math.sin(az) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(az) * Math.cos(pitch) }, ENEMY.shellSpeed, { ...ENEMY.shell, owner: b.id });
}

// the alarm: every armored car is alert from now, and the clock for the waves starts
export function raiseAlarm(game) {
  const E = game.enemy, world = game.world;
  if (E.alarmAt != null) return;
  E.alarmAt = world.t; E.nextWaveT = world.t + ENEMY.wave.every; E.alarmNew = true;
  for (const o of E.units) if (o.type === "car" && !o.alert) { o.alert = true; o.nextFire = world.t + 1 + E.rnd() * ENEMY.car.period; }
}

// one tick of the army, run before the world steps. Returns what happened: "alarm", "wave", "kill" when a unit is lost, or null.
export function stepEnemy(game) {
  const { world, mech, site } = game, E = game.enemy, dt = world.dt, P = mech.hull.pos, roads = site.roads;
  const down = game.drop.phase === "down";
  let ev = null;
  for (const u of E.units) {
    if (u.lost || u.type === "walker") continue; // the enemy's walker is run by foe.js
    const b = u.b, T = ENEMY[u.type], up = b.R[4];
    if (!b.alive) u.lost = true;
    else if (up < 0.35) { u.tipT += dt; if (u.tipT > ENEMY.tipped) u.lost = true; } else u.tipT = 0;
    if (u.lost) { E.lostN++; b.goal = null; b.squad = false; ev = "kill"; continue; }
    const dist = Math.hypot(P.x - b.pos.x, P.z - b.pos.z);
    if (!u.alert && down && dist < T.sight) { u.alert = true; u.nextFire = world.t + 1 + E.rnd() * T.period; }
    if (u.alert && E.alarmAt == null) { raiseAlarm(game); ev = "alarm"; }
    // armored cars keep to the roads: on patrol they wander them; on alert they take the road toward the walker and stop at their standoff
    if (T.speed > 0) {
      const ln = u.ln, along = (b.pos.x - ln.x0) * ln.dx + (b.pos.z - ln.z0) * ln.dz, len = (ln.x1 - ln.x0) * ln.dx + (ln.z1 - ln.z0) * ln.dz;
      if (along > len - ENEMY.turnAt) {
        if (u.alert) u.ln = pickLane(roads, ln.b, ln.a, P);
        else { const outs = []; for (const [di, dj] of DIRS) { const nd = roads.node(ln.b.i + di, ln.b.j + dj); if (nd && nd !== ln.a) outs.push(nd); } u.ln = lane(ln.b, outs.length ? outs[Math.floor(E.rnd() * outs.length)] : ln.a); }
      } else if (u.alert && dist < T.standoff) b.goal = null;
      else { const s = Math.max(0, Math.min(len, along + ENEMY.carrot)); b.goal = { x: ln.x0 + ln.dx * s, z: ln.z0 + ln.dz * s }; }
    }
    if (u.alert && down && dist < T.sight && world.t >= u.nextFire && up > 0.7) { shoot(game, u, T); u.nextFire = world.t + T.period * (0.8 + 0.4 * E.rnd()); }
  }
  if (E.alarmNew) { E.alarmNew = false; ev = ev || "alarm"; } // an alarm raised by the enemy's walker is told here too
  if (E.alarmAt != null && E.waves < game.force.waves && world.t >= E.nextWaveT) { if (sendWave(game)) ev = "wave"; E.nextWaveT = world.t + ENEMY.wave.every; }
  return ev;
}

export function readEnemy(game) {
  const E = game.enemy; let live = 0; for (const u of E.units) if (!u.lost) live++;
  return { live, lost: E.lostN, alarm: E.alarmAt != null, nextWave: E.alarmAt != null && E.waves < game.force.waves ? Math.max(0, E.nextWaveT - game.world.t) : null };
}
