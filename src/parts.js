// WALKER DROP — parts.js: the walker's seven parts and their three marks.
// Every mark sets real numbers on the machine. Mark I is the machine as it
// is carried; marks II and III are bought with salvage in the hangar. The
// numbers are set here, in the game's own code, as listed differences from
// the carried files, which are not edited.
export const PRICE = [0, 600, 1400]; // salvage to raise a part to mark II, then to mark III
export const MARKS = ["I", "II", "III"];

export const PARTS = [
  { key: "legs", name: "LEGS", marks: [
    { name: "MARCH LEGS", does: "THE LEG JOINTS HOLD THEIR RATED LOAD", fit: { legHold: 1 } },
    { name: "BRACED LEGS", does: "THE LEG JOINTS HOLD 30% MORE LOAD BEFORE THEY TEAR", fit: { legHold: 1.3 } },
    { name: "SIEGE LEGS", does: "THE LEG JOINTS HOLD 60% MORE LOAD BEFORE THEY TEAR", fit: { legHold: 1.6 } } ] },
  { key: "frame", name: "FRAME", marks: [
    { name: "BARE PLATE", does: "A BURST WOUNDS A JOINT AT THE RATED SHARE", fit: { plate: 1 } },
    { name: "BOLTED PLATE", does: "A BURST WOUNDS A JOINT A QUARTER LESS", fit: { plate: 0.75 } },
    { name: "SIEGE PLATE", does: "A BURST WOUNDS A JOINT HALF AS MUCH", fit: { plate: 0.5 } } ] },
  { key: "gas", name: "GAS", marks: [
    { name: "TWIN TANKS", does: "ONE FULL LEAP IN THE STORE · IT FILLS IN 12 S", fit: { store: 1, fill: 1 } },
    { name: "FOUR TANKS", does: "THE STORE FILLS IN 7 S, NOT 12", fit: { store: 1, fill: 1.6 } },
    { name: "SIX TANKS", does: "THE STORE FILLS IN 5 S", fit: { store: 1, fill: 2.4 } } ] },
  { key: "arm", name: "RIGHT ARM", marks: [
    { name: "AUTOCANNON", does: "A SHELL EVERY 0.75 S", fit: { shell: null, cannonWait: 0.75 } },
    { name: "HEAVY CANNON", does: "A SHELL WITH A THIRD MORE BURST AND HALF AGAIN THE HARM, EVERY 1 S", fit: { shell: { r: 3.2, kv: 22, dmg: 140 }, cannonWait: 1.0 } },
    { name: "SIEGE CANNON", does: "A SHELL WITH HALF AGAIN THE BURST AND TWICE THE HARM, EVERY 0.6 S", fit: { shell: { r: 3.6, kv: 26, dmg: 180 }, cannonWait: 0.6 } } ] },
  { key: "shoulders", name: "SHOULDERS", marks: [
    { name: "POD OF THREE", does: "THREE ROCKETS A SALVO · BARRAGE EVERY 30 S", fit: { rockets: 3, barrageWait: 30 } },
    { name: "POD OF FIVE", does: "FIVE ROCKETS A SALVO · BARRAGE EVERY 24 S", fit: { rockets: 5, barrageWait: 24 } },
    { name: "POD OF SEVEN", does: "SEVEN ROCKETS A SALVO · BARRAGE EVERY 18 S", fit: { rockets: 7, barrageWait: 18 } } ] },
  { key: "fist", name: "LEFT ARM", marks: [
    { name: "BARE ARM", does: "THE KICK ALONE, EVERY 2.2 S", fit: { blow: null, kickWait: 2.2 } },
    { name: "RAM PLATE", does: "EVERY KICK ALSO DRIVES A BLOW INTO WHAT STANDS AHEAD", fit: { blow: { r: 3.5, kv: 10, dmg: 60 }, kickWait: 2.2 } },
    { name: "WRECKING FIST", does: "A HARDER, WIDER BLOW WITH EVERY KICK · KICK EVERY 1.6 S", fit: { blow: { r: 5, kv: 16, dmg: 120 }, kickWait: 1.6 } } ] },
  { key: "eyes", name: "EYES", marks: [
    { name: "HEAD LAMP", does: "THE AIM LOCKS TO AN ENEMY NEAR ITS LINE", fit: { marks: false, cone: 0.14, lead: false } },
    { name: "SENSOR MAST", does: "EVERY ENEMY INSIDE 110 M IS MARKED · THE AIM LOCKS FROM TWICE AS WIDE", fit: { marks: true, cone: 0.28, lead: false } },
    { name: "SENSOR HEAD", does: "THE CANNON LEADS A MOVING TARGET", fit: { marks: true, cone: 0.28, lead: true } } ] },
];

// a save's marks, made safe: every part present, each 0, 1, or 2
export function cleanMarks(m) { const out = {}; for (const P of PARTS) { const v = Math.floor(+(m && m[P.key]) || 0); out[P.key] = Math.max(0, Math.min(2, v)); } return out; }
// the numbers a set of marks gives the machine
export function fitOf(marks) { const m = cleanMarks(marks), fit = {}; for (const P of PARTS) Object.assign(fit, P.marks[m[P.key]].fit); return fit; }

const LEG = /^[LR](hip|knee|ankle)/;
// puts the marks' numbers onto a game's walker. Safe to call again: each number is set from the carried machine's own, kept on the first call.
export function fitParts(game, marks) {
  const { mech } = game, fit = fitOf(marks);
  if (!game.bare) game.bare = { plate: game.plate, gasMax: mech.gasMax, gasPwr: mech.gasPwr, env: mech.joints.map((j) => j.env) };
  const B = game.bare;
  mech.joints.forEach((j, i) => { if (j.env != null && LEG.test(j.name)) j.env = B.env[i] * fit.legHold; });
  game.plate = B.plate * fit.plate;
  const full = !game.started || mech.gasJ >= mech.gasMax;
  mech.gasMax = B.gasMax * fit.store; mech.gasPwr = B.gasPwr * fit.fill;
  if (full) mech.gasJ = mech.gasMax; else mech.gasJ = Math.min(mech.gasJ, mech.gasMax);
  game.marks = cleanMarks(marks); game.fit = fit;
  return fit;
}

// what the next mark of a part costs, or null at the top mark
export function nextPrice(marks, key) { const m = cleanMarks(marks)[key]; return m >= 2 ? null : PRICE[m + 1]; }
// buys the next mark of one part out of the save's salvage. Returns the new save, or null when the part is at its top mark or the salvage is short.
export function buyPart(save, key) {
  if (!PARTS.some((P) => P.key === key)) return null;
  const marks = cleanMarks(save.parts), cost = nextPrice(marks, key);
  if (cost == null || save.salvage < cost) return null;
  return { ...save, salvage: save.salvage - cost, parts: { ...marks, [key]: marks[key] + 1 } };
}
