// WALKER DROP — contract.js: the jobs, their goals, and their pay.
// A board is three contracts dealt from one seed. A contract names its site,
// one main goal, two side goals, the enemy's strength, and what it pays.
// Every goal is checked against the world itself; every line of pay is a
// number counted from the world when the drop ends.
import { mulberry32 } from "../engine/core.js";
import { standing } from "./site.js";
import { readFoe } from "./foe.js";

// the main goals. need(force) is the count the goal asks for; done(game, need) reads the world.
export const GOALS = {
  tower: { fee: 900, name: () => "FELL THE TOWER", need: () => 0.5,
    count: (g) => standing(g.site.tower), done: (g, need) => standing(g.site.tower) < need,
    line: (g) => `${(standing(g.site.tower) * 100).toFixed(0)}% STANDS` },
  guns: { fee: 700, name: (n) => `BREAK THE GARRISON · ${n} GUNS`, need: (f) => f.garrison,
    count: (g) => g.enemy.units.filter((u) => u.type === "gun" && u.lost).length, done: (g, need) => GOALS.guns.count(g) >= need,
    line: (g, need) => `GUNS ${GOALS.guns.count(g)} OF ${need}` },
  armor: { fee: 800, name: (n) => `WRECK ${n} ARMORED CARS`, need: (f) => f.patrols + f.waveSize,
    count: (g) => g.enemy.units.filter((u) => u.type === "car" && u.lost).length, done: (g, need) => GOALS.armor.count(g) >= need,
    line: (g, need) => `ARMORED CARS ${Math.min(need, GOALS.armor.count(g))} OF ${need}` },
  walker: { fee: 1000, name: () => "BREAK THE ENEMY WALKER", need: () => 1,
    count: (g) => (g.foe && g.foe.unit.lost ? 1 : 0), done: (g) => !!(g.foe && g.foe.unit.lost),
    line: (g) => { const f = readFoe(g); return !f ? "" : f.broken ? "THE ENEMY WALKER IS BROKEN" : `ENEMY WALKER · FRAME ${(f.frame * 100).toFixed(0)}%`; } },
};
// the side goals. held(game) is true while the side goal still stands; each is settled when the drop ends.
export const SIDES = {
  nofall: { name: () => "NO FALLS", short: () => "NO FALLS", held: (g) => !(g.falls > 0) },
  clock: { name: (n) => `DONE INSIDE ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`, short: (n) => `INSIDE ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`, held: (g, n) => missionTime(g) <= n },
  frame: { name: () => "FRAME OVER HALF AT THE END", short: () => "FRAME OVER HALF", held: (g) => frameOf(g) > 0.5 },
  cars: { name: () => "NO CAR OF THE TOWN WRECKED", short: () => "NO TOWN CAR WRECKED", held: (g) => !g.traffic.cars.some((c) => c.wreck) },
};
// the enemy's strength
export const FORCES = [
  { name: "LIGHT", mult: 0.8, garrison: 3, patrols: 2, waveSize: 1, waves: 2, walker: 0 },
  { name: "STANDING", mult: 1.0, garrison: 4, patrols: 3, waveSize: 2, waves: 3, walker: 0 },
  { name: "HEAVY", mult: 1.3, garrison: 5, patrols: 4, waveSize: 2, waves: 4, walker: 1 },
];
export const PAY = { side: 200, kill: 40, walker: 400, whole: 300, repair: 60 }; // salvage: per side goal held, per enemy unit lost, for the enemy's walker broken, for a whole frame brought home, and the cost to mend one joint from nothing

const frameOf = (g) => { let w = 1; for (const j of g.mech.joints) { if (j.env == null) continue; w = j.torn ? 0 : Math.min(w, j.jHealth ?? 1); } return w; };
export const missionTime = (g) => (g.drop.landedAt == null ? 0 : (g.over ? g.over.at : g.world.t) - g.drop.landedAt);

// three contracts from one seed: three of the four main goals, no two the same, each on its own site, strengths and side goals drawn by the dice.
// A HEAVY enemy has a walker of its own; a contract to break the enemy walker has one at any strength.
export function dealBoard(seed) {
  const rnd = mulberry32((seed ^ 0x0c047ac7) >>> 0), pick = (n) => Math.floor(rnd() * n);
  const kinds = Object.keys(GOALS), sideKinds = Object.keys(SIDES);
  for (let i = kinds.length - 1; i > 0; i--) { const j = pick(i + 1); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  return kinds.slice(0, 3).map((kind, slot) => {
    const F = FORCES[pick(FORCES.length)], force = { garrison: F.garrison, patrols: F.patrols, waveSize: F.waveSize, waves: F.waves, walker: kind === "walker" ? 1 : F.walker };
    const need = GOALS[kind].need(force);
    const a = pick(sideKinds.length); let b = pick(sideKinds.length - 1); if (b >= a) b++;
    const sides = [a, b].map((k) => { const sk = sideKinds[k]; return { kind: sk, need: sk === "clock" ? 180 + 30 * pick(5) : 0 }; });
    return { board: seed, slot, site: Math.floor(rnd() * 1000000), goal: { kind, need }, sides, strength: F.name, force, fee: Math.round(GOALS[kind].fee * F.mult / 10) * 10 };
  });
}
export const goalName = (c) => GOALS[c.goal.kind].name(c.goal.need);
export const sideName = (s) => SIDES[s.kind].name(s.need);
// the most a contract can pay before kills: its fee, both side goals, and a whole frame
export const topPay = (c) => c.fee + PAY.side * c.sides.length + PAY.whole;

// one check of the contract, after the world's tick. Returns "won", "lost", or null, and sets game.over once.
export function stepContract(game) {
  if (game.over || game.drop.phase !== "down") return null;
  const c = game.contract;
  if (game.mech.joints.some((j) => j.torn)) { game.over = { won: false, at: game.world.t }; return "lost"; }
  if (GOALS[c.goal.kind].done(game, c.goal.need)) { game.over = { won: true, at: game.world.t }; return "won"; }
  return null;
}

// the player walks away from the job: the drop ends as a lost one
export function abandon(game) { if (game.contract && !game.over) game.over = { won: false, at: game.world.t, abandoned: true }; return game.over; }

// where the goals stand right now, for the readout
export function readContract(game) {
  const c = game.contract, G = GOALS[c.goal.kind];
  return { goal: goalName(c), line: G.line(game, c.goal.need), done: !!(game.over && game.over.won), sides: c.sides.map((s) => ({ name: sideName(s), short: SIDES[s.kind].short(s.need), held: SIDES[s.kind].held(game, s.need) })), time: missionTime(game) };
}

// the bill when the drop is over. A lost drop pays no fee and no side goals; the kills still pay, and the repair is still charged.
export function settle(game) {
  const c = game.contract, won = !!(game.over && game.over.won);
  const sides = c.sides.map((s) => { const held = won && SIDES[s.kind].held(game, s.need); return { name: sideName(s), held, pay: held ? PAY.side : 0 }; });
  const broke = !!(game.foe && game.foe.unit.lost), kills = game.enemy.lostN - (broke ? 1 : 0), frame = frameOf(game);
  let wear = 0; for (const j of game.mech.joints) if (j.env != null) wear += j.torn ? 1 : 1 - (j.jHealth ?? 1);
  const pay = { fee: won ? c.fee : 0, sides: sides.reduce((a, s) => a + s.pay, 0), kills: kills * PAY.kill, walker: broke ? PAY.walker : 0, whole: won ? Math.round(PAY.whole * frame) : 0, repair: Math.round(wear * PAY.repair) };
  const joints = game.mech.joints.filter((j) => j.env != null).map((j) => ({ name: j.name, health: j.torn ? 0 : (j.jHealth ?? 1), torn: !!j.torn })); // each joint as it came home, for the debrief
  return { won, abandoned: !!(game.over && game.over.abandoned), goal: goalName(c), sides, kills, broke, joints, frame, falls: game.falls || 0, time: missionTime(game), pay, net: pay.fee + pay.sides + pay.kills + pay.walker + pay.whole - pay.repair };
}
