// WALKER DROP — arms.js: the walker's weapons and its aim.
// The weapons are the engine's own: the cannon on the torso ring, the rocket
// pod's three-rocket salvo, the nine-rocket barrage, and the kick. This file
// turns the torso to the aim, picks what the aim locks to, and pulls the
// triggers the hands ask for.
import { mechFire, mechMissiles, mechBarrage, mechPunt } from "../engine/mech.js";
import { explode, fireProjectile } from "../engine/core.js";

export const AIM = { yawMax: 0.85, rangeMin: 10, rangeMax: 110, rest: 40, cone: 0.14, low: 1.5 }; // low: each meter of height counts as this many meters of distance when the aim picks a tower stone
export const RELOAD = { cannon: 0.75, missiles: 6, barrage: 30, kick: 2.2 }; // the engine's own waits: the waits of a machine with every part at mark I
export const SHELL_SPEED = 120; // the engine's own shell speed, for the lead
// each weapon's wait on this machine: the marks of its parts set the cannon's, the barrage's, and the kick's
export const waits = (game) => { const F = game.fit || {}; return { cannon: F.cannonWait ?? RELOAD.cannon, missiles: RELOAD.missiles, barrage: F.barrageWait ?? RELOAD.barrage, kick: F.kickWait ?? RELOAD.kick }; };

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// A shot at the tower goes at one stone: the standing stone nearest the walker, low ones first. The cannon's range is set
// so the shell's flat path meets that stone's height; aimed at the wall's foot it only dug at the ground.
function towerShot(game, reach) {
  const { mech, site, field } = game, P = mech.hull.pos, g0 = field.heightAt(P.x, P.z), my = Math.max(2, mech.torso.pos.y - g0);
  let best = null, bs = Infinity;
  for (const b of site.tower.stones) {
    if (!b.alive || Math.hypot(b.pos.x - b.home.x, b.pos.y - b.home.y, b.pos.z - b.home.z) > 1) continue;
    const r = reach(b.pos.x, b.pos.z); if (r.d > AIM.rangeMax || r.d < AIM.rangeMin || Math.abs(r.off) > AIM.yawMax) continue;
    if (b.pos.y - g0 > my + 1) continue; // the cannon fires flat: it cannot reach a stone above its own muzzle
    const sc = r.d + (b.pos.y - g0) * AIM.low; if (sc < bs) { bs = sc; best = b; best._r = r; }
  }
  if (!best) { const r = reach(site.tower.x, site.tower.z); return r.d <= AIM.rangeMax && Math.abs(r.off) <= AIM.yawMax ? { yaw: r.off, range: r.d, at: { x: site.tower.x, y: g0 + 8, z: site.tower.z } } : null; } // no stone the cannon can reach: the aim rests on the tower itself, for the rockets
  const h = best.pos.y - g0, d = best._r.d;
  return { yaw: best._r.off, range: h > my * 0.9 ? AIM.rangeMax : Math.min(AIM.rangeMax, d / (1 - h / my)), at: best.pos };
}

// input.aim is { yaw, range }: yaw off the walker's heading (left is plus), range in meters.
// With no input.aim the walker aims itself: at the nearest live enemy it can turn its torso to, else at the tower, else straight ahead.
export function stepArms(game, input) {
  const { world, mech, site } = game, P = mech.hull.pos, hd = mech.state.heading;
  const live = game.enemy.units.filter((u) => !u.lost);
  let yaw, range, lock = null, unit = null, at = null;
  const F = game.fit || {}, cone = F.cone ?? AIM.cone;
  const reach = (x, z) => { const off = wrap(Math.atan2(x - P.x, z - P.z) - hd), d = Math.hypot(x - P.x, z - P.z); return { off, d }; };
  // where a shot at a unit goes: at the unit, or with the sensor head at where the unit will be when the shell gets there
  const shotAt = (u) => { const b = u.b, r0 = reach(b.pos.x, b.pos.z), tt = F.lead ? r0.d / SHELL_SPEED : 0; return reach(b.pos.x + b.v.x * tt, b.pos.z + b.v.z * tt); };
  if (game.turning) { yaw = 0; range = AIM.rest; } // the torso comes back to the front while the walker turns on the spot: a torso swung wide through a turn fells the machine
  else if (input.aim) {
    yaw = Math.max(-AIM.yawMax, Math.min(AIM.yawMax, input.aim.yaw || 0)); range = Math.max(AIM.rangeMin, Math.min(AIM.rangeMax, input.aim.range || AIM.rest));
    // the aim locks to a live enemy inside its cone, the nearest to the line; else to the tower inside its cone
    let best = cone;
    for (const u of live) { const r = reach(u.b.pos.x, u.b.pos.z); if (r.d > AIM.rangeMax || r.d < AIM.rangeMin || Math.abs(r.off) > AIM.yawMax) continue; const miss = Math.abs(wrap(r.off - yaw)); if (miss < best) { best = miss; unit = u; } }
    if (unit) { const r = shotAt(unit); yaw = r.off; range = Math.max(AIM.rangeMin, Math.min(AIM.rangeMax, r.d)); lock = "enemy"; }
    else { const r = reach(site.tower.x, site.tower.z); if (r.d <= AIM.rangeMax && Math.abs(wrap(r.off - yaw)) < AIM.cone + Math.atan2(site.tower.half.x, r.d)) { const t = towerShot(game, reach); if (t) { yaw = t.yaw; range = t.range; lock = "tower"; at = t.at; } } }
  } else {
    let bd = Infinity;
    for (const u of live) { const r = reach(u.b.pos.x, u.b.pos.z); if (r.d > AIM.rangeMax || r.d < AIM.rangeMin || Math.abs(r.off) > AIM.yawMax) continue; if (r.d < bd) { bd = r.d; unit = u; } }
    if (unit) { const r = shotAt(unit); yaw = r.off; range = Math.max(AIM.rangeMin, Math.min(AIM.rangeMax, r.d)); lock = "enemy"; }
    else { const t = towerShot(game, reach); if (t) { yaw = t.yaw; range = t.range; lock = "tower"; at = t.at; } else { yaw = 0; range = AIM.rest; } }
  }
  mech.aimYaw = hd + yaw; mech.aimRange = range;
  const A = game.aim; A.yaw = yaw; A.range = range; A.lock = lock; A.unit = unit;
  // where the aim mark is drawn: on the locked unit, on the tower stone, or on the ground at the aim's range
  if (unit) { A.x = unit.b.pos.x; A.y = unit.b.pos.y + 0.6; A.z = unit.b.pos.z; }
  else if (at) { A.x = at.x; A.y = at.y; A.z = at.z; }
  else { A.x = P.x + Math.sin(hd + yaw) * range; A.z = P.z + Math.cos(hd + yaw) * range; A.y = game.field.heightAt(A.x, A.z) + 0.5; }
  A.hold = !!game.turning;
  // the torso must have come round to the aim before a shot leaves: the cannon fires where the torso faces
  const torso = mech.torso, facing = Math.atan2(torso.R[6], torso.R[8]);
  A.on = !game.turning && Math.abs(wrap(facing - (hd + yaw))) < 0.06;
  // each weapon waits out its own wait on this machine. The carried file holds its own waits inside; its clock is set aside for the call so the game's wait is the one that rules.
  const W = waits(game), S = game.shotAt || (game.shotAt = {}), t = world.t;
  const pull = (key, last, fn) => { if (t - (S[key] ?? -99) < W[key]) return false; const was = mech[last]; mech[last] = -99; if (!fn(world, mech)) { mech[last] = was; return false; } S[key] = t; return true; };
  let shot = null;
  if (input.fire && A.on && pull("cannon", "_lastFire", mechFire)) { shot = "cannon"; if (F.shell) { const p = world.projectiles[world.projectiles.length - 1]; p.spec = { ...p.spec, ...F.shell }; } }
  if (input.missiles && A.on) { const n0 = world.projectiles.length; if (pull("missiles", "_lastMsl", mechMissiles)) { shot = "missiles"; moreRockets(world, n0, F.rockets ?? 3); } }
  if (input.barrage && A.on && pull("barrage", "_lastBar", mechBarrage)) { shot = "barrage"; S.missiles = t; }
  if (input.kick && pull("kick", "_lastPunt", mechPunt)) shot = "kick";
  // the left arm's blow lands a quarter second into the kick's swing
  const k = mech.state.kick;
  if (!k) game.blown = false; else if (!game.blown && k.t >= 0.25) { game.blown = true; if (F.blow) ramBlow(game, F.blow); }
  return shot;
}

// a pod of more than three: the rockets past the third follow the first three's own paths, each a moment later
function moreRockets(world, n0, n) {
  const first = world.projectiles.slice(n0), base = first.length;
  for (let i = base; i < n && base > 0; i++) {
    const p = first[i % base], sp = Math.hypot(p.v.x, p.v.y, p.v.z), side = (i - base + 1) * 0.008 * (i % 2 ? 1 : -1);
    const d = { x: p.v.x / sp + (p.v.z / sp) * side, y: p.v.y / sp, z: p.v.z / sp - (p.v.x / sp) * side }, dl = Math.hypot(d.x, d.y, d.z);
    fireProjectile(world, p.pos, { x: d.x / dl, y: d.y / dl, z: d.z / dl }, sp, { ...p.spec, delay: i * 0.14 });
  }
}

// the left arm's blow: a burst a little ahead of the walker at chest height. It wounds no joint of the machine that struck it.
export function ramBlow(game, blow) {
  const { world, mech, field } = game, T = mech.torso, hd = Math.atan2(T.R[6], T.R[8]), reach = blow.r + 1;
  const x = mech.hull.pos.x + Math.sin(hd) * reach, z = mech.hull.pos.z + Math.cos(hd) * reach, y = field.heightAt(x, z) + 2.5;
  const n0 = world.events.length;
  explode(world, x, y, z, { ...blow, crater: 0, kind: "shell", attacker: "player" });
  for (let i = n0; i < world.events.length; i++) if (world.events[i].type === "boom") world.events[i]._jw = { [mech.id]: 1 };
  return { x, y, z };
}

// how ready each weapon is, 0 to 1
export function readArms(game) {
  const t = game.world.t, W = waits(game), S = game.shotAt || {}, share = (key) => Math.max(0, Math.min(1, (t - (S[key] ?? -99)) / W[key]));
  return { cannon: share("cannon"), missiles: share("missiles"), barrage: share("barrage"), kick: share("kick") };
}
