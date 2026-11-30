// WALKER DROP — site.js: the site maker. From the seed it lays the foundry
// town to scale: a grid of roads, city blocks between them, buildings whose
// every stone is one story three meters tall, and the one tower the contract
// is about. Buildings are stones welded to their neighbors, asleep until
// struck. They stand, crack, and fall by the engine's own weld law.
import { addBody, addWeld, mulberry32 } from "../engine/core.js";

// one stone is one story of one bay: a 3 m cube. The walker stands a little over two of them.
export const STONE = { half: 1.5, pitch: 3.05, mass: 300, breakF: 0.8e5 };
// roads: a two-lane carriageway 10 m wide with a 2.5 m walk on each side, on a 44 m grid. Blocks are 29 m square.
export const ROADS = { pitch: 44, n: 3, half: 5, walk: 2.5, lane: 2.3 };
export const TOWN = { clear: 14, empty: 0.14, twin: 0.3, tower: { min: 60, max: 100, nx: 4, nz: 4, ny: 12 } };

// level the ground under a footprint, easing into the ground around it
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

// one building: a hollow shell nx by ny by nz stones, with a roof
export function raiseBlock(world, field, o) {
  const { x: cx, z: cz, nx, ny, nz, group } = o, P = STONE.pitch, H = STONE.half;
  const base = flatten(field, cx, cz, Math.hypot(nx, nz) * P / 2 + 3) + H + 0.02;
  const stones = [], at = new Map();
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    const shell = ix === 0 || ix === nx - 1 || iz === 0 || iz === nz - 1 || iy === ny - 1;
    if (!shell) continue;
    const b = addBody(world, { kind: "chunk", group, mass: STONE.mass, hx: H, hy: H, hz: H, x: cx + (ix - (nx - 1) / 2) * P, y: base + iy * P, z: cz + (iz - (nz - 1) / 2) * P, friction: 0.65, restitution: 0.02 });
    b.sleeping = true; b.gpos = [ix, iy, iz]; b.home = { x: b.pos.x, y: b.pos.y, z: b.pos.z };
    stones.push(b); at.set(ix + "," + iy + "," + iz, b);
  }
  for (const b of stones) {
    const [ix, iy, iz] = b.gpos;
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const n = at.get((ix + dx) + "," + (iy + dy) + "," + (iz + dz)); if (n) addWeld(world, b, n, STONE.breakF); }
  }
  return { group, x: cx, z: cz, nx, ny, nz, stones, top: base + (ny - 1) * P + H, half: { x: nx * P / 2, z: nz * P / 2 } };
}

// the road grid: its lines, its crossings, and the stretches of road between crossings
export function layRoads(mark) {
  const { pitch, n } = ROADS, lines = [], nodes = [];
  for (let k = -n; k <= n; k++) lines.push(k * pitch);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) nodes.push({ i, j, x: mark.x + i * pitch, z: mark.z + j * pitch });
  const node = (i, j) => (Math.abs(i) <= n && Math.abs(j) <= n ? nodes[(i + n) * (2 * n + 1) + (j + n)] : null);
  return { mark, lines, nodes, node, reach: n * pitch };
}

// the whole site. Draws on its own dice, seeded from the site's seed.
export function raiseSite(world, field, seed, mark) {
  const rnd = mulberry32((seed ^ 0x5173b10c) >>> 0);
  const roads = layRoads(mark), { pitch, n, half, walk } = ROADS, P = STONE.pitch;
  const room = pitch - 2 * (half + walk); // a block's side, 29 m
  const lots = [];
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) lots.push({ i, j, x: mark.x + (i + 0.5) * pitch, z: mark.z + (j + 0.5) * pitch });
  // the tower takes a block ahead of the walker, out of its first reach
  const ahead = lots.filter((l) => l.z - mark.z > 0 && Math.hypot(l.x - mark.x, l.z - mark.z) >= TOWN.tower.min && Math.hypot(l.x - mark.x, l.z - mark.z) <= TOWN.tower.max);
  const tl = ahead[Math.floor(rnd() * ahead.length)];
  const tower = raiseBlock(world, field, { x: tl.x, z: tl.z, nx: TOWN.tower.nx, ny: TOWN.tower.ny, nz: TOWN.tower.nz, group: "tower" });
  const blocks = [];
  const fit = Math.floor(room / P); // stones along a block's side: 9
  for (const l of lots) {
    if (l === tl) continue;
    const r = rnd(), tall = rnd() < 0.18;
    const ny = tall ? 7 + Math.floor(rnd() * 4) : 2 + Math.floor(rnd() * 4);
    if (r < TOWN.empty) { rnd(); rnd(); rnd(); continue; } // an open lot
    if (r < TOWN.empty + TOWN.twin) {
      // two houses side by side across the block
      const nz = 4 + Math.floor(rnd() * 3), nxa = 3 + Math.floor(rnd() * 2), nxb = 3 + Math.floor(rnd() * 2), off = room / 4;
      blocks.push(raiseBlock(world, field, { x: l.x - off, z: l.z, nx: nxa, ny, nz, group: "block" + blocks.length }));
      blocks.push(raiseBlock(world, field, { x: l.x + off, z: l.z, nx: nxb, ny: Math.max(2, ny - 1), nz, group: "block" + blocks.length }));
    } else {
      const nx = 4 + Math.floor(rnd() * (fit - 5)), nz = 4 + Math.floor(rnd() * (fit - 5)); rnd();
      const sx = (room - nx * P) / 2, sz = (room - nz * P) / 2;
      blocks.push(raiseBlock(world, field, { x: l.x + (rnd() - 0.5) * sx, z: l.z + (rnd() - 0.5) * sz, nx, ny, nz, group: "block" + blocks.length }));
    }
  }
  return { tower, blocks, roads, room };
}

// how much of a building still stands: the share of its stones within a stone's width of home
// The carried engine wakes only the stones whose own welds broke; a sleeping stone welded to sleeping neighbors hangs in the air
// with nothing under it. So when a weld breaks in a building, the whole building wakes and its weight comes onto what is left.
export function wakeBroken(site, events, from = 0) {
  for (let i = from; i < events.length; i++) {
    const e = events[i]; if (e.type !== "weldbreak") continue;
    for (const blk of [site.tower, ...site.blocks]) {
      if (Math.abs(e.x - blk.x) > blk.half.x + 2 || Math.abs(e.z - blk.z) > blk.half.z + 2) continue;
      for (const b of blk.stones) if (b.alive && b.sleeping) { b.sleeping = false; b.sleepT = 0; }
    }
  }
}

export function standing(block) {
  let n = 0;
  for (const b of block.stones) if (b.alive && Math.hypot(b.pos.x - b.home.x, b.pos.y - b.home.y, b.pos.z - b.home.z) < STONE.pitch) n++;
  return n / block.stones.length;
}
