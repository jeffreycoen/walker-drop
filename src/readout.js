// WALKER DROP — readout.js: the machine's own picture of itself.
// A figure of the walker seen from behind, one dot for each of its fifteen
// joints, colored by that joint's health as the engine holds it; and a bar
// for each weapon that fills as it comes ready. Every number shown is read
// from the world each time it is drawn.
import { readArms } from "./arms.js";

// where each joint sits on the figure; the walker's left is the picture's left
const SPOT = {
  waist: [30, 27], LarmSwing: [13, 17], RarmSwing: [47, 17],
  LhipYaw: [22, 36], LhipRoll: [22, 42], LhipPitch: [22, 48], Lknee: [20, 60], LanklePitch: [20, 71], LankleRoll: [20, 77],
  RhipYaw: [38, 36], RhipRoll: [38, 42], RhipPitch: [38, 48], Rknee: [40, 60], RanklePitch: [40, 71], RankleRoll: [40, 77],
};
const BONES = [[30, 8, 30, 27], [13, 17, 47, 17], [13, 17, 11, 32], [47, 17, 49, 32], [22, 36, 38, 36], [30, 27, 30, 36], [22, 36, 20, 60], [20, 60, 20, 77], [38, 36, 40, 60], [40, 60, 40, 77], [15, 80, 25, 80], [35, 80, 45, 80]];
const WEAPONS = [["cannon", "CANNON"], ["missiles", "MISSILES"], ["barrage", "BARRAGE"], ["kick", "KICK"]];

// a joint's color by its health: whole, worn, failing, torn
export function wearColor(j) { if (j.torn) return "#5a1f24"; const h = j.jHealth != null ? j.jHealth : 1; return h > 0.66 ? "#39e6ff" : h > 0.33 ? "#ffc24a" : "#ff5a3c"; }

// the figure alone, for joints as they stood at one moment: a list of { name, jHealth, torn }
export function figure(el, joints) {
  const NS = "http://www.w3.org/2000/svg", mk = (tag, at, par) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); par.appendChild(n); return n; };
  const svg = mk("svg", { viewBox: "0 0 60 84", class: "figure" }, el);
  for (const [x1, y1, x2, y2] of BONES) mk("line", { x1, y1, x2, y2, stroke: "#39e6ff", "stroke-opacity": 0.35, "stroke-width": 1.2 }, svg);
  mk("rect", { x: 25, y: 2, width: 10, height: 7, fill: "none", stroke: "#39e6ff", "stroke-opacity": 0.5, "stroke-width": 1 }, svg);
  for (const j of joints) { const sp = SPOT[j.name]; if (sp) mk("circle", { cx: sp[0], cy: sp[1], r: j.torn ? 1.6 : 2.5, fill: wearColor(j) }, svg); }
  return svg;
}

export function makeReadout(el, game) {
  const NS = "http://www.w3.org/2000/svg", mk = (tag, at, par) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); par.appendChild(n); return n; };
  const svg = mk("svg", { viewBox: "0 0 60 84", class: "figure" }, el);
  for (const [x1, y1, x2, y2] of BONES) mk("line", { x1, y1, x2, y2, stroke: "#39e6ff", "stroke-opacity": 0.35, "stroke-width": 1.2 }, svg);
  mk("rect", { x: 25, y: 2, width: 10, height: 7, fill: "none", stroke: "#39e6ff", "stroke-opacity": 0.5, "stroke-width": 1 }, svg);
  const dots = game.mech.joints.map((j) => { const s = SPOT[j.name]; return s ? { j, n: mk("circle", { cx: s[0], cy: s[1], r: 2.5, fill: "#39e6ff" }, svg), was: "" } : null; }).filter(Boolean);
  const bars = document.createElement("div"); bars.className = "arms"; el.appendChild(bars);
  const rows = WEAPONS.map(([key, name]) => { const r = document.createElement("div"); r.className = "arm"; r.innerHTML = `<span>${name}</span><div class="bar"><i></i></div>`; bars.appendChild(r); return { key, row: r, fill: r.querySelector("i"), was: -1 }; });
  return {
    draw() {
      for (const d of dots) { const c = wearColor(d.j); if (c !== d.was) { d.n.setAttribute("fill", c); d.n.setAttribute("r", d.j.torn ? 1.6 : 2.5); d.was = c; } }
      const a = readArms(game);
      for (const r of rows) { const v = Math.round(a[r.key] * 50); if (v !== r.was) { r.fill.style.width = v * 2 + "%"; r.row.classList.toggle("ready", v >= 50); r.was = v; } }
      return a;
    },
  };
}
