// WALKER DROP — debrief.js: the debrief at the end of a drop.
// What was asked and whether it was met, the fight's counts, the wear on each
// joint, and the salvage line by line. Every number is from the contract's
// own settling of the world. WATCH AGAIN plays the drop's tape; it is offered
// only when there is a tape to play.
import { figure } from "./readout.js";

const JOINT = { waist: "WAIST", LarmSwing: "LEFT ARM", RarmSwing: "RIGHT ARM" };
for (const [s, side] of [["L", "LEFT"], ["R", "RIGHT"]]) Object.assign(JOINT, { [s + "hipYaw"]: side + " HIP TURN", [s + "hipRoll"]: side + " HIP SIDE", [s + "hipPitch"]: side + " HIP SWING", [s + "knee"]: side + " KNEE", [s + "anklePitch"]: side + " ANKLE", [s + "ankleRoll"]: side + " ANKLE SIDE" });
export const jointName = (n) => JOINT[n] || n.toUpperCase();

// opts: { watched: this is a tape being watched, again: called for WATCH AGAIN or null when there is no tape, back: called to leave }
export function showDebrief(el, bill, salvage, opts) {
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const line = (name, val, cls = "") => `<div class="rline ${cls}"><span>${name}</span><span>${val}</span></div>`;
  const label = (t) => `<div class="rlabel">${t}</div>`;
  const worn = bill.joints.filter((j) => j.torn || j.health < 0.995).sort((a, b) => a.health - b.health);
  el.innerHTML = `<div class="rbox"><div class="rhead ${bill.won ? "" : "lost"}">${bill.won ? "CONTRACT DONE" : bill.abandoned ? "CONTRACT ABANDONED" : "CONTRACT LOST"}</div>`
    + `<div class="rsub">${opts.watched ? "WATCHED AGAIN · " : ""}${mmss(bill.time)} ON THE GROUND</div>`
    + label("THE GOALS")
    + line(`${bill.goal} · ${bill.won ? "MET" : "MISSED"}`, bill.pay.fee, bill.won ? "" : "dim")
    + bill.sides.map((s) => line(`${s.name} · ${s.held ? "HELD" : "MISSED"}`, s.pay, s.held ? "" : "dim")).join("")
    + label("THE FIGHT")
    + line(`KILLS · ${bill.kills}`, bill.pay.kills, bill.kills ? "" : "dim")
    + (bill.broke ? line("ENEMY WALKER BROKEN", bill.pay.walker) : "")
    + line(`FALLS · ${bill.falls}`, "", bill.falls ? "" : "dim")
    + label("THE MACHINE")
    + `<div class="rmach"><div class="rfig"></div><div class="rwear">`
    + (worn.length ? worn.map((j) => `<div class="rjoint ${j.torn ? "hot" : j.health <= 0.33 ? "hot" : j.health <= 0.66 ? "warm" : ""}"><span>${jointName(j.name)}</span><span>${j.torn ? "TORN" : (j.health * 100).toFixed(0) + "%"}</span></div>`).join("") : `<div class="rjoint"><span>EVERY JOINT WHOLE</span><span></span></div>`)
    + `</div></div>`
    + line(`FRAME BROUGHT HOME · ${(bill.frame * 100).toFixed(0)}%`, bill.pay.whole, bill.pay.whole ? "" : "dim")
    + line("REPAIR", bill.pay.repair ? -bill.pay.repair : 0, bill.pay.repair ? "hot" : "dim")
    + line("NET", bill.net, "net") + line("SALVAGE ON HAND", salvage, "") + `</div>`;
  figure(el.querySelector(".rfig"), bill.joints.map((j) => ({ name: j.name, jHealth: j.health, torn: j.torn })));
  const box = el.firstChild;
  if (opts.again) { const w = document.createElement("button"); w.className = "take alt"; w.textContent = "WATCH AGAIN"; w.addEventListener("click", opts.again); box.appendChild(w); }
  const b = document.createElement("button"); b.className = "take"; b.textContent = "BACK TO THE HANGAR"; b.addEventListener("click", opts.back); box.appendChild(b);
  el.hidden = false;
}
