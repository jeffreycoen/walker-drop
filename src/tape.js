// WALKER DROP — tape.js: the tape of a drop, for WATCH AGAIN.
// The world is the same every time for the same site, parts, contract, and
// hands. The tape writes down the hands, tick by tick: a row each time they
// change. Played back into a new world of the same site, it is the same drop.
// The hands are rounded before the world sees them, live and on the tape
// alike, so the tape holds exactly what the world was given.
const r2 = (v) => Math.round((+v || 0) * 100) / 100;

// the hands as the world is given them: walk and turn to a hundredth, the aim's turn to a thousandth of a radian and its range to a tenth of a meter
export function quant(input) {
  const a = input.aim;
  return { fwd: r2(input.fwd), turn: r2(input.turn), leap: !!input.leap, fire: !!input.fire, missiles: !!input.missiles, barrage: !!input.barrage, kick: !!input.kick,
    aim: a ? { yaw: Math.round((+a.yaw || 0) * 1000) / 1000, range: Math.round((+a.range || 0) * 10) / 10 } : null };
}
const bitsOf = (q) => (q.leap ? 1 : 0) | (q.fire ? 2 : 0) | (q.missiles ? 4 : 0) | (q.barrage ? 8 : 0) | (q.kick ? 16 : 0);
const rowOf = (q) => [q.fwd, q.turn, bitsOf(q), q.aim ? q.aim.yaw : null, q.aim ? q.aim.range : 0];
const handsOf = (r) => ({ fwd: r[1], turn: r[2], leap: !!(r[3] & 1), fire: !!(r[3] & 2), missiles: !!(r[3] & 4), barrage: !!(r[3] & 8), kick: !!(r[3] & 16), aim: r[4] == null ? null : { yaw: r[4], range: r[5] } });

// head: what the drop was: { board, slot, marks }
export function makeTape(head) { return { ...head, n: 0, rows: [], quitAt: null, _last: "" }; }
// writes one tick's hands onto the tape and returns them as the world is to be given them
export function record(tape, input) {
  const q = quant(input), row = rowOf(q), key = row.join(",");
  if (key !== tape._last) { tape.rows.push([tape.n, ...row]); tape._last = key; }
  tape.n++;
  return q;
}
// the tick on which the player walked away from the job
export function recordQuit(tape) { if (tape.quitAt == null) tape.quitAt = tape.n; }

// a reader of a tape: next() gives the hands for each tick in turn, and null when the tape has run out. quit is true on the tick the job was abandoned.
export function playTape(tape) {
  let i = 0, k = -1, cur = handsOf([0, 0, 0, 0, null, 0]);
  return {
    get tick() { return i; }, get done() { return i >= tape.n; },
    get quit() { return tape.quitAt != null && i === tape.quitAt; },
    next() { if (i >= tape.n) return null; while (k + 1 < tape.rows.length && tape.rows[k + 1][0] <= i) cur = handsOf(tape.rows[++k]); i++; return cur; },
  };
}

// the tape as text for the browser's store, and back. A text that is not a tape reads as null.
export function packTape(tape, extra = {}) { const { _last, ...keep } = tape; return JSON.stringify({ v: 1, ...keep, ...extra }); }
export function unpackTape(text) {
  try { const t = JSON.parse(text); if (!t || t.v !== 1 || !Array.isArray(t.rows) || !(t.n >= 0)) return null; return { ...t, _last: "" }; } catch (e) { return null; }
}
