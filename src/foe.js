// WALKER DROP — foe.js: the enemy's own walker.
// It is the same machine as the player's, built by the same carried file and
// steered by the same walk and turn rules. It stands guard at a crossing by
// the tower. Once it is alert it walks the roads toward the player, stops at
// its standoff, turns to face, and fires its cannon. It is broken when a
// joint of its tears, the same rule that ends the player's drop.
import { buildMech, mechFire, respawnMech, mechCommand } from "../engine/mech.js";
import { mulberry32 } from "../engine/core.js";
import { steer, setWalk, ARM_HOLD } from "./sim.js";
import { raiseAlarm } from "./enemy.js";
import { DIRS } from "./traffic.js";

export const FOE = {
  sight: 95,            // meters at which it sees the player
  reach: 100,           // meters its cannon is fired at
  yawMax: 0.85,         // its torso turns this far either side, as the player's does
  standoff: 45,         // inside this it stops walking and fights from where it stands
  period: 3.2,          // seconds between its shells
  spread: 0.05,         // radians its aim wanders
  shell: { r: 2.8, kv: 5, dmg: 18, crater: 0.3, pmass: 8 }, // its shell: lighter than the player's, heavier than a gun's. A listed difference from the carried cannon.
  plate: 0.15,          // a burst wounds its joints this share of what the bare machine would take
  legHold: 1.3,         // its leg joints hold this many times the carried rating: the player's BRACED LEGS
  down: 2.0, rest: 4,   // a fallen enemy walker lies two seconds, stands up, and settles four
  near: 5, away: 60,    // it has reached a crossing inside 5 m; it is placed at least 60 m from the mark
};
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// puts the enemy walker on the site when the drop's force has one: at the crossing nearest the tower that is far enough from the mark, facing the mark
export function raiseFoe(game) {
  game.foe = null;
  if (!game.force.walker) return null;
  const { world, site, seed } = game, roads = site.roads, tw = site.tower, mk = roads.mark;
  let at = null, bd = Infinity;
  for (const c of roads.nodes) { if (Math.hypot(c.x - mk.x, c.z - mk.z) < FOE.away) continue; const d = Math.hypot(c.x - tw.x, c.z - tw.z); if (d < bd) { bd = d; at = c; } }
  if (!at) return null;
  const yaw = Math.atan2(mk.x - at.x, mk.z - at.z);
  const mech = buildMech(world, { x: at.x, z: at.z, yaw, team: 2 });
  setWalk(mech, false);
  for (const j of mech.joints) if (j.name === "LarmSwing" || j.name === "RarmSwing") j.env *= ARM_HOLD; // its arms are held as the player's are, so a fall does not tear one off
  for (const j of mech.joints) if (j.env != null && /^[LR](hip|knee|ankle)/.test(j.name)) j.env *= FOE.legHold;
  const unit = { type: "walker", b: mech.hull, mech, alert: false, lost: false };
  game.enemy.units.push(unit);
  game.foe = { mech, unit, node: at, goal: null, yawT: yaw, wasJ: [], rnd: mulberry32((seed ^ 0x0f0e77a1) >>> 0), nextFire: 0, jit: 0, falls: 0, downAt: null, rest: 0, hard: false, flash: -9 };
  return game.foe;
}

// the crossing next to this one that is nearest a point, or null when this one is the nearest
function nextNode(roads, here, P) {
  let best = null, bd = Math.hypot(here.x - P.x, here.z - P.z) - 1;
  for (const [di, dj] of DIRS) { const nd = roads.node(here.i + di, here.j + dj); if (!nd) continue; const d = Math.hypot(nd.x - P.x, nd.z - P.z); if (d < bd) { bd = d; best = nd; } }
  return best;
}

// one tick of the enemy walker, run before the world steps. Returns "foe" on the tick it is broken, "foeshot" when it fires, else null.
export function stepFoe(game) {
  const F = game.foe; if (!F || F.unit.lost) return null;
  const { world } = game, m = F.mech, st = m.state, P = game.mech.hull.pos, Q = m.hull.pos, E = game.enemy;
  for (let i = 0; i < m.joints.length; i++) F.wasJ[i] = m.joints[i].jHealth;
  if (m.joints.some((j) => j.torn)) { F.unit.lost = true; E.lostN++; mechCommand(m, { travel: 0, lateral: 0 }); return "foe"; }
  const hullYaw = Math.atan2(m.hull.R[6], m.hull.R[8]);
  // the fall: two seconds down, then up again where it lies
  if (st.mode !== "FALLEN") F.downAt = null;
  else if (F.downAt == null) { F.downAt = world.t; F.falls++; }
  else if (world.t - F.downAt > FOE.down) { respawnMech(world, m, Q.x, Q.z, hullYaw); F.yawT = hullYaw; F.downAt = null; F.rest = world.t + FOE.rest; }
  const down = game.drop.phase === "down", dist = Math.hypot(P.x - Q.x, P.z - Q.z);
  if (!F.unit.alert && down && (dist < FOE.sight || E.alarmAt != null)) { F.unit.alert = true; F.nextFire = world.t + 2; }
  if (F.unit.alert && E.alarmAt == null) raiseAlarm(game);
  const resting = st.mode === "FALLEN" || world.t < F.rest || !st.spawnDone;
  setWalk(m, !resting);
  const off = wrap(Math.atan2(P.x - Q.x, P.z - Q.z) - st.heading);
  let fwd = 0, turn = 0;
  if (F.unit.alert && down && !resting) {
    const fight = dist < FOE.standoff;
    let tb = off;
    if (!fight) {
      if (F.goal && Math.hypot(F.goal.x - Q.x, F.goal.z - Q.z) < FOE.near) { F.node = F.goal; F.goal = null; }
      if (!F.goal) F.goal = nextNode(game.site.roads, F.node, P);
      if (F.goal) tb = wrap(Math.atan2(F.goal.x - Q.x, F.goal.z - Q.z) - st.heading);
    }
    // a wide miss is turned out on the spot; a small one is trimmed as it walks
    F.hard = F.hard ? Math.abs(tb) > 0.08 : Math.abs(tb) > (fight || !F.goal ? 0.6 : 0.3);
    if (F.hard) turn = Math.sign(tb);
    else if (!fight && F.goal) { fwd = 1; turn = Math.max(-0.3, Math.min(0.3, tb * 2)); }
  }
  steer(world, m, F, fwd, turn, resting, false);
  // the torso turns to the player when it can reach; while the machine turns on the spot, settles, or lies fallen the torso is at the front
  const canAim = F.unit.alert && down && !resting && !F.turning && dist < FOE.reach && Math.abs(off) < FOE.yawMax;
  const aim = st.heading + off + F.jit;
  m.aimYaw = canAim ? aim : hullYaw; m.aimRange = Math.max(10, Math.min(110, dist));
  if (canAim && world.t >= F.nextFire && Math.abs(wrap(Math.atan2(m.torso.R[6], m.torso.R[8]) - aim)) < 0.06) {
    m._lastFire = -99;
    if (mechFire(world, m)) {
      const p = world.projectiles[world.projectiles.length - 1]; p.spec = { ...p.spec, ...FOE.shell };
      F.nextFire = world.t + FOE.period * (0.8 + 0.4 * F.rnd()); F.jit = (F.rnd() - 0.5) * 2 * FOE.spread; F.flash = world.t;
      return "foeshot";
    }
  }
  return null;
}

// after the world steps: its plate holds each wound to a share, as the player's does
export function plateFoe(game) {
  const F = game.foe; if (!F) return;
  const js = F.mech.joints;
  for (let i = 0; i < js.length; i++) { const j = js[i], was = F.wasJ[i]; if (was != null && j.jHealth < was) j.jHealth = was - (was - j.jHealth) * FOE.plate; }
}

// its state for the readout: the share of its frame left, and whether it is broken
export function readFoe(game) {
  const F = game.foe; if (!F) return null;
  let worst = 1; for (const j of F.mech.joints) { if (j.env == null) continue; worst = j.torn ? 0 : Math.min(worst, j.jHealth ?? 1); }
  return { frame: worst, broken: F.unit.lost, alert: F.unit.alert, falls: F.falls, range: Math.hypot(F.mech.hull.pos.x - game.mech.hull.pos.x, F.mech.hull.pos.z - game.mech.hull.pos.z) };
}
