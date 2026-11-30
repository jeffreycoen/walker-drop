// WALKER DROP — arms.js: the walker's weapons and its aim.
// The weapons are the engine's own: the cannon on the torso ring, the rocket
// pod's three-rocket salvo, the nine-rocket barrage, and the kick. This file
// turns the torso to the aim, picks what the aim locks to, and pulls the
// triggers the hands ask for.
import { mechFire, mechMissiles, mechBarrage, mechPunt } from "../engine/mech.js";

export const AIM = { yawMax: 0.85, rangeMin: 10, rangeMax: 110, rest: 40, cone: 0.14, low: 1.5 }; // low: each meter of height counts as this many meters of distance when the aim picks a tower stone
export const RELOAD = { cannon: 0.75, missiles: 6, barrage: 30, kick: 2.2 }; // the engine's own waits, for the readout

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
  const reach = (x, z) => { const off = wrap(Math.atan2(x - P.x, z - P.z) - hd), d = Math.hypot(x - P.x, z - P.z); return { off, d }; };
  if (game.turning) { yaw = 0; range = AIM.rest; } // the torso comes back to the front while the walker turns on the spot: a torso swung wide through a turn fells the machine
  else if (input.aim) {
    yaw = Math.max(-AIM.yawMax, Math.min(AIM.yawMax, input.aim.yaw || 0)); range = Math.max(AIM.rangeMin, Math.min(AIM.rangeMax, input.aim.range || AIM.rest));
    // the aim locks to a live enemy inside its cone, the nearest to the line; else to the tower inside its cone
    let best = AIM.cone;
    for (const u of live) { const r = reach(u.b.pos.x, u.b.pos.z); if (r.d > AIM.rangeMax || r.d < AIM.rangeMin || Math.abs(r.off) > AIM.yawMax) continue; const miss = Math.abs(wrap(r.off - yaw)); if (miss < best) { best = miss; unit = u; } }
    if (unit) { const r = reach(unit.b.pos.x, unit.b.pos.z); yaw = r.off; range = r.d; lock = "enemy"; }
    else { const r = reach(site.tower.x, site.tower.z); if (r.d <= AIM.rangeMax && Math.abs(wrap(r.off - yaw)) < AIM.cone + Math.atan2(site.tower.half.x, r.d)) { const t = towerShot(game, reach); if (t) { yaw = t.yaw; range = t.range; lock = "tower"; at = t.at; } } }
  } else {
    let bd = Infinity;
    for (const u of live) { const r = reach(u.b.pos.x, u.b.pos.z); if (r.d > AIM.rangeMax || r.d < AIM.rangeMin || Math.abs(r.off) > AIM.yawMax) continue; if (r.d < bd) { bd = r.d; unit = u; } }
    if (unit) { const r = reach(unit.b.pos.x, unit.b.pos.z); yaw = r.off; range = r.d; lock = "enemy"; }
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
  let shot = null;
  if (input.fire && A.on && mechFire(world, mech)) shot = "cannon";
  if (input.missiles && A.on && mechMissiles(world, mech)) shot = "missiles";
  if (input.barrage && A.on && mechBarrage(world, mech)) shot = "barrage";
  if (input.kick && mechPunt(world, mech)) shot = "kick";
  return shot;
}

// how ready each weapon is, 0 to 1
export function readArms(game) {
  const m = game.mech, t = game.world.t, share = (last, wait) => Math.max(0, Math.min(1, (t - (last == null ? -99 : last)) / wait));
  return { cannon: share(m._lastFire, RELOAD.cannon), missiles: share(m._lastMsl, RELOAD.missiles), barrage: share(m._lastBar, RELOAD.barrage), kick: share(m._lastPunt, RELOAD.kick) };
}
