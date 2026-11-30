// WALKER DROP — main.js: the page. Hooks the hands and the readout to the
// game's world and the night picture. The world itself lives in sim.js.
import { hookAimStick } from "./aimstick.js";
import { bootDrop, tick, readWalker, readTower, DROP } from "./sim.js";
import { makeNight } from "./night.js";
import { readEnemy } from "./enemy.js";
import { readFoe } from "./foe.js";
import { makeReadout } from "./readout.js";
import { AIM } from "./arms.js";
import { dealBoard, readContract, settle, abandon } from "./contract.js";
import { loadSave, writeSave, bank } from "./save.js";
import { showBoard } from "./board.js";
import { showDebrief } from "./debrief.js";
import { makeTape, record, recordQuit, playTape, packTape, unpackTape } from "./tape.js";
import { showHangar } from "./hangar.js";
import { makeSound } from "./sound.js";
import pkg from "../package.json";
import { buyPart, fitParts } from "./parts.js";

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const num = (v) => (v != null && /^\d+$/.test(v) ? Number(v) >>> 0 : null);
// the board on offer: asked for in the address, else the one the save holds, else a new one rolled and kept until a drop is banked
let save = loadSave();
const askedBoard = num(Q.get("seed"));
const boardSeed = askedBoard != null ? askedBoard : save.board != null ? save.board : (crypto.getRandomValues(new Uint32Array(1))[0] % 1000000);
if (askedBoard == null && save.board !== boardSeed) { save.board = boardSeed; writeSave(save); }
const board = dealBoard(boardSeed);
// ?drop=0, 1, or 2 is a contract taken from that board: the page is that drop. With none the page is the title and the board, over the first contract's site.
const dropK = num(Q.get("drop")), contract = dropK != null && board[dropK] ? board[dropK] : null;
const seed = (contract || board[0]).site;
// WATCH AGAIN: ?watch=1 on a drop's page plays the tape of the drop just flown, kept in this tab's own store. The tape must be of this board and this contract.
const TAPE_KEY = "walker-drop.tape";
const readTape = () => { try { return unpackTape(sessionStorage.getItem(TAPE_KEY)); } catch (e) { return null; } };
const old = contract && Q.get("watch") === "1" ? readTape() : null;
const watch = old && old.board === boardSeed && old.slot === dropK && old.bill ? old : null;
const game = bootDrop({ seed, contract, parts: watch ? watch.marks : save.parts });
const tape = contract && !watch ? makeTape({ board: boardSeed, slot: dropK, marks: game.marks }) : null;
const reader = watch ? playTape(watch) : null;
let FAST = Math.max(1, Math.min(40, Number(Q.get("fast")) || 1)); // for the screenshot script on a slow machine: world seconds a real second
const night = makeNight($("view"), game);
const readout = makeReadout($("readout"), game);
// sound starts on the first press of anything, as a browser requires. The button under the bars and the M key turn it off and on; the choice is kept in the save.
const sound = makeSound(game);
const showMute = () => { $("mute").textContent = sound.muted ? "SOUND OFF" : "SOUND ON"; $("mute").classList.toggle("off", sound.muted); };
const setMute = (m) => { sound.setMuted(m); showMute(); save = writeSave({ ...loadSave(), muted: sound.muted }); };
sound.setMuted(!!save.muted); showMute();
$("mute").addEventListener("click", () => setMute(!sound.muted));
for (const k of ["pointerdown", "keydown", "touchstart"]) addEventListener(k, () => sound.start(), { capture: true, passive: true });

const touch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
document.body.classList.toggle("touch", touch);
$("touch").hidden = !touch || !!watch; $("keys").hidden = touch || !!watch;
$("site").textContent = "SITE " + seed;
$("seedline").textContent = "BOARD " + boardSeed + " · " + pkg.version;
$("kept").textContent = save.drops ? `DROPS ${save.drops} · WON ${save.wins} · SALVAGE ${save.salvage}` : "";
if (!contract) { night.setView("title"); document.body.classList.add("front"); } // the title, the hangar, and the board show no drop readout and no hands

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
  if (e.code === "KeyM" && !e.repeat) return setMute(!sound.muted);
  if (game.over) return;
  keys.add(e.code); readKeys(); readArmsKeys();
});
addEventListener("keyup", (e) => { keys.delete(e.code); readKeys(); readArmsKeys(); });
addEventListener("blur", () => { keys.clear(); readKeys(); held.l = held.r = false; readArmsKeys(); });

// the weapons. With a mouse the aim follows the pointer: across the screen swings the torso, up the screen reaches farther.
// On a phone the right stick is the aim while a thumb holds it. With the thumb off, the walker aims itself at the nearest enemy it can turn its torso to, or at the tower.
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
hookAimStick($("aimstick"), $("aimknob"), input); // the right stick: the aim while it is held

// the title's button opens the board; taking a contract loads the page as that drop
const take = (c) => { location.search = `?seed=${c.board}&drop=${c.slot}` + (Q.get("fast") ? `&fast=${Q.get("fast")}` : ""); };
// the title's button opens the hangar; the hangar's button opens the board. A part bought in the hangar goes onto the save, the hanging machine, and its picture at once.
const buy = (key) => { const s = buyPart(loadSave(), key); if (!s) return null; save = writeSave(s); fitParts(game, save.parts); night.setFit(game.marks); return save; };
const toBoard = () => { $("hangar").hidden = true; night.setView(null); showBoard($("board"), board, save, take, toHangar); };
const toHangar = () => { $("board").hidden = true; night.setView("hangar"); showHangar($("hangar"), save, buy, toBoard); };
function go() { if (contract || !$("board").hidden || !$("hangar").hidden) return; $("title").style.display = "none"; toHangar(); }
$("go").addEventListener("click", go);
if (contract) { $("title").style.display = "none"; game.started = true; }
else if (num(Q.get("pick")) != null && board[num(Q.get("pick"))]) take(board[num(Q.get("pick"))]);
else if (Q.get("at") === "hangar") go();
// walking away from the job: the first press asks, the second within three seconds ends the drop as a lost one
let quitAt = 0;
$("quit").hidden = !contract || !!watch;
$("quit").addEventListener("click", () => { const now = performance.now(); if (now - quitAt < 3000) { if (!game.over) { recordQuit(tape); abandon(game); } } else { quitAt = now; $("quit").textContent = "PRESS AGAIN TO ABANDON"; setTimeout(() => { $("quit").textContent = "ABANDON"; }, 3000); } });
// the end of a drop: the bill is banked the moment the drop is over, and the debrief is shown a little after. The tape is kept with its bill for WATCH AGAIN.
// A watched tape banks nothing: its debrief is the bill of the drop as it was flown.
let bill = null, billAt = 0, taped = !!watch;
const again = () => { location.search = `?seed=${boardSeed}&drop=${dropK}&watch=1`; };
const back = () => { location.search = "?at=hangar" + (Q.get("fast") ? `&fast=${Q.get("fast")}` : ""); };
const endMark = () => { const p = game.mech.hull.pos; return [game.world.t, p.x, p.y, p.z]; }; // the world's clock and the walker's place at the end, kept with the tape
function endDrop() {
  if (bill || !game.over) return;
  bill = settle(game); save = writeSave(bank(loadSave(), bill)); billAt = performance.now();
  try { sessionStorage.setItem(TAPE_KEY, packTape(tape, { bill, salvage: save.salvage, end: endMark() })); taped = true; } catch (e) { taped = false; } // a tape too long for the store is not kept, and WATCH AGAIN is not offered
  $("quit").hidden = true;
}
function endWatch() { if (bill) return; bill = watch.bill; billAt = performance.now(); window.__WD_SAME__ = JSON.stringify(endMark()) === JSON.stringify(watch.end); } // for the screenshot script: whether the watched drop ended where the flown one did
if (watch) {
  $("watch").hidden = false;
  $("wspeed").addEventListener("click", () => { FAST = FAST === 1 ? 4 : 1; $("wspeed").textContent = FAST === 1 ? "SPEED ×1" : "SPEED ×4"; });
  $("wback").addEventListener("click", back);
}

// ---- the loop: the world steps at its own tick, the picture at the screen's
let last = performance.now(), owed = 0, note = "", noteT = 0, frameN = 0;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  owed = Math.min(owed + dt * FAST, 6 * FAST * game.world.dt);
  while (owed >= game.world.dt) {
    owed -= game.world.dt;
    // the world is given the hands as the tape holds them: live, the hands are written to the tape first; watching, they are read from it
    if (reader && reader.quit) abandon(game);
    const hands = reader ? reader.next() : tape ? record(tape, input) : input;
    if (!hands) { endWatch(); owed = 0; break; }
    const ev = tick(game, hands);
    input.leap = false;
    night.hear(game.world.events);
    sound.hear(game.world.events);
    if (ev === "struck") { night.strike(game.drop.crater.x, game.drop.crater.z); note = "STRIKE"; noteT = 1.4; }
    if (ev === "alarm") { note = "ALARM. THEY HAVE SEEN YOU."; noteT = 3; }
    if (ev === "wave") { note = "MORE ARMOR ON THE ROADS"; noteT = 3; }
    if (ev === "kill") { note = "ENEMY UNIT DOWN"; noteT = 1.6; }
    if (ev === "foe") { note = "THE ENEMY WALKER IS BROKEN"; noteT = 4; }
    if (ev === "arm") { note = "LEAP · HALTING"; noteT = 2; }
    if (ev === "leap") { note = "LEAP"; noteT = 1.2; }
    if (ev === "down") { note = "DOWN. THE MACHINE IS YOURS."; noteT = 3; }
    if (ev === "won") { note = "CONTRACT DONE"; noteT = 6; }
    if (ev === "lost") { note = "MACHINE DOWN. CONTRACT LOST."; noteT = 6; }
    if (game.over && watch) { endWatch(); owed = 0; break; }
    if (game.over) { endDrop(); input.fwd = 0; input.turn = 0; input.leap = input.fire = input.missiles = input.barrage = input.kick = false; }
    if (ev === "fell") { note = "FALLEN"; noteT = 2.2; }
    if (ev === "up") { note = "UP AGAIN · LEAP GAS SPENT"; noteT = 3; }
  }
  noteT -= dt;
  if (game.over && !watch) endDrop();
  if (bill && $("result").hidden && performance.now() - billAt > 3500 / FAST) { $("watch").hidden = true; showDebrief($("result"), bill, watch ? watch.salvage : save.salvage, { watched: !!watch, again: taped ? again : null, back }); }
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
    const where = `TOWER · ${Math.hypot(dx, dz).toFixed(0)} M ${side}`;
    if (contract) { const rc = readContract(game), mm = Math.floor(rc.time / 60), ss = String(Math.floor(rc.time % 60)).padStart(2, "0");
      $("goal").textContent = `${rc.goal}\n${rc.line}\n${where}\n` + rc.sides.map((sd) => `${sd.short} · ${sd.held ? "HELD" : "LOST"}`).join("\n") + `\n${mm}:${ss}`; }
    else $("goal").textContent = tw.down ? "THE TOWER IS DOWN" : `${where}\n${(tw.standing * 100).toFixed(0)}% STANDS`;
    const en = readEnemy(game);
    const fw = readFoe(game);
    $("foe").textContent = `ENEMY · ${en.live}` + (fw ? (fw.broken ? "\nWALKER · BROKEN" : `\nWALKER · ${fw.range.toFixed(0)} M · FRAME ${(fw.frame * 100).toFixed(0)}%`) : "") + (en.alarm ? (en.nextWave != null ? `\nALARM\nMORE IN ${en.nextWave.toFixed(0)} S` : "\nALARM") : "");
    $("foe").classList.toggle("hot", en.alarm);
    const A = game.aim, am = $("aim"), dn = game.drop.phase === "down";
    am.textContent = !dn ? "" : A.lock === "enemy" ? `AIM · ENEMY ${A.range.toFixed(0)} M` : A.lock === "tower" ? "AIM · TOWER" : `AIM · ${A.range.toFixed(0)} M`;
    am.className = dn && A.lock ? A.lock : "";
    const arms = readout.draw();
    for (const w of WB) { const v = Math.round(arms[w.arm] * 25); if (v !== w.was) { w.el.style.setProperty("--r", v / 25); w.el.classList.toggle("wait", v < 25); w.was = v; } }
  }
  $("mark").textContent = game.drop.phase === "down" ? "" : "MARK BELOW";
  sound.frame(dt);
  night.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// for the screenshot script: where the world is right now
window.__WD__ = () => ({ walker: readFoe(game), wx: game.foe ? game.foe.mech.hull.pos.x : null, wz: game.foe ? game.foe.mech.hull.pos.z : null, over: game.over, bill, guns: game.enemy.units.filter((u) => u.type === "gun" && !u.lost).map((u) => ({ x: u.b.pos.x, z: u.b.pos.z })), gas: readWalker(game.mech).gas, leaping: !!game.mech.leap || !!game.leapWant, aim: game.aim.lock, aimOn: game.aim.on, falls: game.falls || 0, enemy: readEnemy(game), frame: readWalker(game.mech).frame, foe: Math.min(...game.enemy.units.filter((u) => !u.lost).map((u) => Math.hypot(u.b.pos.x - game.mech.hull.pos.x, u.b.pos.z - game.mech.hull.pos.z))), car: Math.min(...game.traffic.cars.map((c) => Math.hypot(c.b.pos.x - game.mech.hull.pos.x, c.b.pos.z - game.mech.hull.pos.z))), t: game.world.t, phase: game.drop.phase, struck: game.drop.struck, mode: game.mech.state.mode, hd: game.mech.state.heading, tower: { x: game.site.tower.x, z: game.site.tower.z, s: readTower(game).standing }, y: game.mech.hull.pos.y, x: game.mech.hull.pos.x, z: game.mech.hull.pos.z });
window.__WD_IN__ = input;
window.__WD_GAME__ = game; // for the screenshot script: it sets a scene up
window.__WD_BOARD__ = board;
window.__WD_SAVE__ = () => save;
