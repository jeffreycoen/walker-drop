// WALKER DROP — main.js: the page. Hooks the hands and the readout to the
// game's world and the night picture. The world itself lives in sim.js.
import { bootDrop, tick, readWalker, readTower, DROP } from "./sim.js";
import { makeNight } from "./night.js";
import { readEnemy } from "./enemy.js";
import { makeReadout } from "./readout.js";
import { AIM } from "./arms.js";

const $ = (id) => document.getElementById(id);
const asked = new URLSearchParams(location.search).get("seed");
const seed = asked != null && /^\d+$/.test(asked) ? Number(asked) >>> 0 : (crypto.getRandomValues(new Uint32Array(1))[0] % 1000000);
const game = bootDrop({ seed });
const FAST = Math.max(1, Math.min(40, Number(new URLSearchParams(location.search).get("fast")) || 1)); // for the screenshot script on a slow machine: world seconds a real second
const night = makeNight($("view"), game);
const readout = makeReadout($("readout"), game);

const touch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
document.body.classList.toggle("touch", touch);
$("touch").hidden = !touch; $("keys").hidden = touch;
$("site").textContent = "SITE " + seed;
$("seedline").textContent = "SITE " + seed;

// ---- the hands
const input = { fwd: 0, turn: 0, leap: false, fire: false, missiles: false, barrage: false, kick: false, aim: null };
const keys = new Set();
const readKeys = () => {
  const f = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
  const t = (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) - (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0);
  if (!stick.on) { input.fwd = f; input.turn = t; }
};
addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); if (!game.started) return go(); if (!e.repeat) input.leap = true; return; }
  if (e.code === "Enter" && !game.started) return go();
  keys.add(e.code); readKeys(); readArmsKeys();
});
addEventListener("keyup", (e) => { keys.delete(e.code); readKeys(); readArmsKeys(); });
addEventListener("blur", () => { keys.clear(); readKeys(); held.l = held.r = false; readArmsKeys(); });

// the weapons. With a mouse the aim follows the pointer: across the screen swings the torso, up the screen reaches farther.
// On a phone there is no aim to hold: the walker aims itself at the nearest enemy it can turn its torso to, or at the tower.
const held = { l: false, r: false };
const readArmsKeys = () => {
  input.fire = held.l || keys.has("KeyF"); input.missiles = held.r || keys.has("KeyR");
  input.barrage = keys.has("KeyB"); input.kick = keys.has("KeyK");
};
if (!touch) {
  const view = $("view");
  addEventListener("mousemove", (e) => {
    const u = e.clientX / innerWidth, w = 1 - e.clientY / innerHeight;
    input.aim = { yaw: Math.max(-AIM.yawMax, Math.min(AIM.yawMax, -(u - 0.5) * 2)), range: AIM.rangeMin + Math.pow(Math.max(0, Math.min(1, w)), 1.5) * (AIM.rangeMax - AIM.rangeMin) };
  });
  view.addEventListener("mousedown", (e) => { if (!game.started) return; if (e.button === 0) held.l = true; if (e.button === 2) held.r = true; readArmsKeys(); });
  addEventListener("mouseup", (e) => { if (e.button === 0) held.l = false; if (e.button === 2) held.r = false; readArmsKeys(); });
  addEventListener("contextmenu", (e) => e.preventDefault());
}
const WB = [["fire", "fire", "cannon"], ["msl", "missiles", "missiles"], ["barr", "barrage", "barrage"], ["kick", "kick", "kick"]].map(([id, key, arm]) => {
  const el = $(id);
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); input[key] = true; });
  const up = () => { input[key] = false; };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  return { el, arm, was: -1 };
});

const stick = { on: false, id: null };
const stickEl = $("stick"), knob = $("knob");
const stickMove = (e) => {
  const r = stickEl.getBoundingClientRect(), R = r.width / 2;
  let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R;
  const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  knob.style.transform = `translate(${dx * 44}px, ${dy * 44}px)`;
  const dead = (x) => (Math.abs(x) < 0.18 ? 0 : (x - Math.sign(x) * 0.18) / 0.82);
  input.fwd = -dead(dy); input.turn = -dead(dx); // a turn of +1 is to the left
};
stickEl.addEventListener("pointerdown", (e) => { stick.on = true; stick.id = e.pointerId; stickEl.setPointerCapture(e.pointerId); stickMove(e); });
stickEl.addEventListener("pointermove", (e) => { if (stick.on && e.pointerId === stick.id) stickMove(e); });
const stickUp = (e) => { if (e.pointerId !== stick.id) return; stick.on = false; knob.style.transform = ""; input.fwd = 0; input.turn = 0; };
stickEl.addEventListener("pointerup", stickUp); stickEl.addEventListener("pointercancel", stickUp);
$("leap").addEventListener("pointerdown", (e) => { e.preventDefault(); input.leap = true; });

function go() { if (game.started) return; game.started = true; $("title").style.display = "none"; }
$("go").addEventListener("click", go);

// ---- the loop: the world steps at its own tick, the picture at the screen's
let last = performance.now(), owed = 0, note = "", noteT = 0, frameN = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  owed = Math.min(owed + dt * FAST, 6 * FAST * game.world.dt);
  while (owed >= game.world.dt) {
    owed -= game.world.dt;
    const ev = tick(game, input);
    input.leap = false;
    night.hear(game.world.events);
    if (ev === "struck") { night.strike(game.drop.crater.x, game.drop.crater.z); note = "STRIKE"; noteT = 1.4; }
    if (ev === "alarm") { note = "ALARM. THEY HAVE SEEN YOU."; noteT = 3; }
    if (ev === "wave") { note = "MORE ARMOR ON THE ROADS"; noteT = 3; }
    if (ev === "arm") { note = "LEAP · HALTING"; noteT = 2; }
    if (ev === "leap") { note = "LEAP"; noteT = 1.2; }
    if (ev === "down") { note = "DOWN. THE MACHINE IS YOURS."; noteT = 3; }
    if (ev === "fell") { note = "FALLEN"; noteT = 2.2; }
    if (ev === "up") { note = "UP AGAIN · LEAP GAS SPENT"; noteT = 3; }
  }
  noteT -= dt;
  const r = readWalker(game.mech);
  $("frame").style.width = (r.frame * 100).toFixed(0) + "%";
  $("gas").style.width = (r.gas * 100).toFixed(0) + "%";
  const ground = game.field.heightAt(game.mech.hull.pos.x, game.mech.hull.pos.z);
  const up = Math.max(0, game.mech.legs.L.foot.pos.y - ground);
  $("status").textContent = !game.started ? "HOLDING AT " + DROP.height + " M"
    : game.drop.phase === "fall" && !game.drop.struck ? "FALLING · " + up.toFixed(0) + " M"
    : noteT > 0 ? note : r.down ? (r.torn ? "MACHINE DOWN" : "FALLEN") : game.turning ? "TURNING · WEAPONS HOLD" : game.resting ? "SETTLING" : "";
  if ((frameN++ & 7) === 0) {
    const tw = readTower(game), dx = game.site.tower.x - game.mech.hull.pos.x, dz = game.site.tower.z - game.mech.hull.pos.z;
    let off = Math.atan2(dx, dz) - game.mech.state.heading; while (off > Math.PI) off -= 2 * Math.PI; while (off < -Math.PI) off += 2 * Math.PI;
    const side = Math.abs(off) < 0.26 ? "AHEAD" : Math.abs(off) > 2.6 ? "BEHIND" : off > 0 ? "LEFT" : "RIGHT";
    $("goal").textContent = tw.down ? "THE TOWER IS DOWN" : `TOWER · ${Math.hypot(dx, dz).toFixed(0)} M ${side}\n${(tw.standing * 100).toFixed(0)}% STANDS`;
    const en = readEnemy(game);
    $("foe").textContent = `ENEMY · ${en.live}` + (en.alarm ? (en.nextWave != null ? `\nALARM\nMORE IN ${en.nextWave.toFixed(0)} S` : "\nALARM") : "");
    $("foe").classList.toggle("hot", en.alarm);
    const A = game.aim, am = $("aim"), dn = game.drop.phase === "down";
    am.textContent = !dn ? "" : A.lock === "enemy" ? `AIM · ENEMY ${A.range.toFixed(0)} M` : A.lock === "tower" ? "AIM · TOWER" : `AIM · ${A.range.toFixed(0)} M`;
    am.className = dn && A.lock ? A.lock : "";
    const arms = readout.draw();
    for (const w of WB) { const v = Math.round(arms[w.arm] * 25); if (v !== w.was) { w.el.style.setProperty("--r", v / 25); w.el.classList.toggle("wait", v < 25); w.was = v; } }
  }
  $("mark").textContent = game.drop.phase === "down" ? "" : "MARK BELOW";
  night.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// for the screenshot script: where the world is right now
window.__WD__ = () => ({ gas: readWalker(game.mech).gas, leaping: !!game.mech.leap || !!game.leapWant, aim: game.aim.lock, aimOn: game.aim.on, falls: game.falls || 0, enemy: readEnemy(game), frame: readWalker(game.mech).frame, foe: Math.min(...game.enemy.units.filter((u) => !u.lost).map((u) => Math.hypot(u.b.pos.x - game.mech.hull.pos.x, u.b.pos.z - game.mech.hull.pos.z))), car: Math.min(...game.traffic.cars.map((c) => Math.hypot(c.b.pos.x - game.mech.hull.pos.x, c.b.pos.z - game.mech.hull.pos.z))), t: game.world.t, phase: game.drop.phase, struck: game.drop.struck, mode: game.mech.state.mode, hd: game.mech.state.heading, tower: { x: game.site.tower.x, z: game.site.tower.z, s: readTower(game).standing }, y: game.mech.hull.pos.y, x: game.mech.hull.pos.x, z: game.mech.hull.pos.z });
window.__WD_IN__ = input;
