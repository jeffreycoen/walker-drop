// WALKER DROP — site.js: the site maker. From the seed it lays the ground,
// the blocks of the foundry town, and the one tower the contract is about.
// Buildings are stones welded to their neighbors, asleep until struck. They
// stand, crack, and fall by the engine's own weld law.
import { addBody, addWeld, mulberry32 } from "../engine/core.js";

export const STONE = { half: 1.0, pitch: 2.04, mass: 260, breakF: 9.0e4 };
export const TOWN = { clear: 20, inner: 30, outer: 118, lot: 26, tower: { min: 62, max: 92, nx: 3, nz: 3, ny: 11 } };

// level the ground under a footprint, easing into the hills around it
function flatten(field, cx, cz, rad) {
  const ph = field.heightAt(cx, cz);
  const i0 = Math.max(0, Math.floor((cx - rad + field.half) / field.cs)), i1 = Math.min(field.n - 1, Math.ceil((cx + rad + field.half) / field.cs));
  const j0 = Math.max(0, Math.floor((cz - rad + field.half) / field.cs)), j1 = Math.min(field.n - 1, Math.ceil((cz + rad + field.half) / field.cs));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const px = i * field.cs - field.half, pz = j * field.cs - field.half, d = Math.hypot(px - cx, pz - cz);
    if (d > rad) continue;
    const t = Math.min(1, (rad - d) / 4);
    field.h[j * field.n + i] += (ph - field.h[j * field.n + i]) * t;
  }
  field.dirty = true;
  return ph;
}

// one building: a hollow shell nx by ny by nz stones, with a roof course
export function raiseBlock(world, field, o) {
  const { x: cx, z: cz, nx, ny, nz, group } = o, P = STONE.pitch, H = STONE.half;
  const base = flatten(field, cx, cz, Math.hypot(nx, nz) * P / 2 + 4) + H + 0.02;
  const stones = [], at = new Map();
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    const shell = ix === 0 || ix === nx - 1 || iz === 0 || iz === nz - 1 || iy === ny - 1;
    if (!shell) continue;
    const b = addBody(world, { kind: "chunk", group, mass: STONE.mass, hx: H, hy: H, hz: H, x: cx + (ix - (nx - 1) / 2) * P, y: base + iy * P, z: cz + (iz - (nz - 1) / 2) * P, friction: 0.65, restitution: 0.02 });
    b.sleeping = true; b.gpos = [ix, iy, iz]; b.home = { x: b.pos.x, y: b.pos.y, z: b.pos.z }; b.lit = 0;
    stones.push(b); at.set(ix + "," + iy + "," + iz, b);
  }
  for (const b of stones) {
    const [ix, iy, iz] = b.gpos;
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const n = at.get((ix + dx) + "," + (iy + dy) + "," + (iz + dz)); if (n) addWeld(world, b, n, STONE.breakF); }
  }
  return { group, x: cx, z: cz, nx, ny, nz, stones, top: base + (ny - 1) * P + H, half: { x: nx * P / 2, z: nz * P / 2 } };
}

// the whole site. Draws on its own dice, seeded from the site's seed.
export function raiseSite(world, field, seed, mark) {
  const rnd = mulberry32((seed ^ 0x5173b10c) >>> 0);
  const blocks = [];
  // the tower: somewhere ahead of the walker, out of its first reach
  const ta = (rnd() - 0.5) * 1.6, tr = TOWN.tower.min + rnd() * (TOWN.tower.max - TOWN.tower.min);
  const tower = raiseBlock(world, field, { x: mark.x + Math.sin(ta) * tr, z: mark.z + Math.cos(ta) * tr, nx: TOWN.tower.nx, ny: TOWN.tower.ny, nz: TOWN.tower.nz, group: "tower" });
  // the town: lots on a square grid of streets, kept off the mark and off the tower
  const L = TOWN.lot, span = Math.floor(TOWN.outer / L);
  for (let gx = -span; gx <= span; gx++) for (let gz = -span; gz <= span; gz++) {
    const x = mark.x + gx * L + (rnd() - 0.5) * 5, z = mark.z + gz * L + (rnd() - 0.5) * 5;
    const nx = 3 + Math.floor(rnd() * 3), nz = 3 + Math.floor(rnd() * 3), ny = 3 + Math.floor(rnd() * rnd() * 8);
    const keep = rnd() < 0.62;
    const d = Math.hypot(x - mark.x, z - mark.z), reach = Math.hypot(nx, nz) * STONE.pitch / 2;
    if (!keep || d - reach < TOWN.clear || d > TOWN.outer) continue;
    if (Math.hypot(x - tower.x, z - tower.z) < reach + 14) continue;
    blocks.push(raiseBlock(world, field, { x, z, nx, ny, nz, group: "block" + blocks.length }));
  }
  return { tower, blocks };
}

// how much of a building still stands: the share of its stones within a stone's width of home
export function standing(block) {
  let n = 0;
  for (const b of block.stones) if (b.alive && Math.hypot(b.pos.x - b.home.x, b.pos.y - b.home.y, b.pos.z - b.home.z) < STONE.pitch) n++;
  return n / block.stones.length;
}
