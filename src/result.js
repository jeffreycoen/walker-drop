// WALKER DROP — result.js: the bill at the end of a drop.
// Every line is a number from the contract's own settling: the fee, each side goal,
// the kills, the whole-frame share, the repair, the net, and the salvage on hand after it.
export function showResult(el, bill, salvage, back) {
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const line = (name, val, cls = "") => `<div class="rline ${cls}"><span>${name}</span><span>${val}</span></div>`;
  el.innerHTML = `<div class="rbox"><div class="rhead ${bill.won ? "" : "lost"}">${bill.won ? "CONTRACT DONE" : bill.abandoned ? "CONTRACT ABANDONED" : "CONTRACT LOST"}</div>`
    + `<div class="rsub">${bill.goal} · ${mmss(bill.time)} ON THE GROUND · ${bill.falls} ${bill.falls === 1 ? "FALL" : "FALLS"}</div>`
    + line("FEE", bill.pay.fee, bill.won ? "" : "dim")
    + bill.sides.map((s) => line(`${s.name} · ${s.held ? "HELD" : "MISSED"}`, s.pay, s.held ? "" : "dim")).join("")
    + line(`KILLS · ${bill.kills}`, bill.pay.kills, bill.kills ? "" : "dim")
    + (bill.broke ? line("ENEMY WALKER BROKEN", bill.pay.walker) : "")
    + line(`FRAME BROUGHT HOME · ${(bill.frame * 100).toFixed(0)}%`, bill.pay.whole, bill.pay.whole ? "" : "dim")
    + line("REPAIR", bill.pay.repair ? -bill.pay.repair : 0, bill.pay.repair ? "hot" : "dim")
    + line("NET", bill.net, "net") + line("SALVAGE ON HAND", salvage, "") + `</div>`;
  const b = document.createElement("button"); b.className = "take"; b.textContent = "BACK TO THE HANGAR"; b.addEventListener("click", back);
  el.firstChild.appendChild(b);
  el.hidden = false;
}
