// WALKER DROP — breaks.js: what breaks, and how much.
// Three rules of the game's own, set over the carried engine and listed here.
// 1. The bite. The engine frees a stone only when a burst's shove breaks its
//    welds, which took a stone or two a shell. Here every stone whose middle
//    is inside a burst's bite is cut loose from its neighbors, so a hit takes
//    a hole out of a wall.
// 2. The foot. A town car under the walker's foot is flattened where it sits
//    and taken out of the world, so the foot comes down through it. Before,
//    the car stood as a block in the road and tripped the machine.
// 3. The fall. A building with under half its stones in place has come down,
//    and the world says so once, for the picture and the sound.
import { standing } from "./site.js";

export const BITE = { reach: 1.3, most: 4.5, throw: 6, spread: 2 }; // throw: meters a second a cut stone is thrown through the wall. spread: meters a second it is thrown outward from the burst. reach: meters past the burst's own radius that the bite takes. most: the largest burst radius counted, so the drop's strike does not bite the town
export const CRUSH = { pad: 0.9, over: 0.3, lie: 0.12 }; // pad: meters around the car's shape the foot counts as on it; the shin leads the foot, so the car is flattened before the shin shoves it. over: how far above the car's roof the sole can be. lie: how high the flat wreck lies
export const FELL = { share: 0.5, every: 20 }; // share: the share of stones in place under which a building has come down. every: ticks between looks

const blocksOf = (site) => [site.tower, ...site.blocks];

// rule 1. Reads the bursts of this tick, cuts loose the stones inside each bite, and returns how many welds it cut.
export function bite(game) {
  const { world, site } = game; let cut = 0;
  for (let i = 0, n = world.events.length; i < n; i++) {
    const e = world.events[i]; if (e.type !== "boom" || e._bit) continue; e._bit = true;
    const R = Math.min(e.r || 0, BITE.most) + BITE.reach, ey = e.y != null ? e.y : game.field.heightAt(e.x, e.z);
    for (const blk of blocksOf(site)) {
      if (Math.abs(e.x - blk.x) > blk.half.x + R || Math.abs(e.z - blk.z) > blk.half.z + R) continue;
      // the stones inside the bite, and the nearest of them: the way from the burst to it is the way through the wall
      const inb = []; let near = null, nd = Infinity;
      for (const b of blk.stones) { if (!b.alive) continue; const d = Math.hypot(b.pos.x - e.x, b.pos.y - ey, b.pos.z - e.z); if (d > R) continue; inb.push(b); if (d < nd) { nd = d; near = b; } }
      if (!near) continue;
      let tx = near.pos.x - e.x, tz = near.pos.z - e.z; const tl = Math.hypot(tx, tz);
      if (tl > 0.2) { tx /= tl; tz /= tl; } else { tx = 0; tz = 0; } // a burst inside a stone has no way through: its stones are thrown outward only
      for (const b of inb) {
        const ws = world.weldsOf && world.weldsOf.get(b.id);
        if (!b._bitten) { // thrown once: through the wall, a little outward from the burst, and a little up, so the hole opens
          const dx = b.pos.x - e.x, dy = b.pos.y - ey, dz = b.pos.z - e.z, d = Math.hypot(dx, dy, dz) || 1;
          b.v.x += tx * BITE.throw + (dx / d) * BITE.spread; b.v.y += (dy / d) * BITE.spread + 1.5; b.v.z += tz * BITE.throw + (dz / d) * BITE.spread;
          b._bitten = true; b.sleeping = false; b.sleepT = 0; b.fallingSince = world.t; blk.hit = true;
        }
        if (!ws) continue;
        for (const wd of ws) {
          if (wd.broken) continue;
          wd.broken = true; world._weldPairsDirty = true; cut++;
          world.events.push({ type: "weldbreak", x: (wd.a.pos.x + wd.b.pos.x) / 2, y: (wd.a.pos.y + wd.b.pos.y) / 2, z: (wd.a.pos.z + wd.b.pos.z) / 2, ice: false });
          for (const cb of [wd.a, wd.b]) { cb.fallingSince = world.t; cb.sleeping = false; cb.sleepT = 0; }
        }
      }
    }
  }
  return cut;
}

// rule 2. Flattens every town car a foot of the player's walker is on. Returns how many it flattened.
export function crush(game) {
  const { world, mech, field } = game; let n = 0;
  for (const c of game.traffic.cars) {
    if (c.flat) continue;
    const b = c.b;
    for (const sd of ["L", "R"]) {
      const f = mech.legs[sd].foot, ox = f.pos.x - b.pos.x, oz = f.pos.z - b.pos.z;
      const lx = ox * b.R[0] + oz * b.R[2], lz = ox * b.R[6] + oz * b.R[8];
      if (Math.hypot(Math.max(0, Math.abs(lx) - b.hx), Math.max(0, Math.abs(lz) - b.hz)) > Math.max(f.hx, f.hz) + CRUSH.pad) continue; // the foot's reach, any way it is turned, is not yet on the car's shape
      if (f.pos.y - f.hy > b.pos.y + b.hy + CRUSH.over) continue; // the sole is still over the roof
      flatten(game, c); n++; break;
    }
  }
  return n;
}
function flatten(game, c) {
  const { world, field } = game, b = c.b, yaw = Math.atan2(b.R[6], b.R[8]);
  c.flat = true; c.wreck = true;
  b.alive = false; b.goal = null; b.squad = false;
  const k = world.bodies.indexOf(b); if (k >= 0) world.bodies.splice(k, 1); world.byId.delete(b.id);
  b.pos.y = field.heightAt(b.pos.x, b.pos.z) + CRUSH.lie; b.q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
  world.events.push({ type: "crush", x: b.pos.x, y: b.pos.y, z: b.pos.z }, { type: "weldbreak", crush: true, x: b.pos.x, y: b.pos.y, z: b.pos.z, ice: false });
}

// rule 3. Marks the buildings a weld broke in, and now and then looks at each of them: one with under half its stones in place has come down. Returns how many came down on this call.
export function fallen(game) {
  const { world, site } = game; let n = 0;
  for (const e of world.events) {
    if (e.type !== "weldbreak" || e.crush || e._marked) continue; e._marked = true;
    for (const blk of blocksOf(site)) if (!blk.hit && Math.abs(e.x - blk.x) <= blk.half.x + 2 && Math.abs(e.z - blk.z) <= blk.half.z + 2) blk.hit = true;
  }
  game.fellTick = (game.fellTick || 0) + 1;
  if (game.fellTick % FELL.every) return 0;
  for (const blk of blocksOf(site)) {
    if (!blk.hit || blk.fell || standing(blk) >= FELL.share) continue;
    blk.fell = true; n++;
    world.events.push({ type: "collapse", x: blk.x, y: blk.top / 2, z: blk.z, w: Math.max(blk.half.x, blk.half.z), tower: blk === site.tower });
  }
  return n;
}
