// WALKER DROP — hangar.js: the hangar. The walker's seven parts, the mark each is at,
// what that mark does, what the next mark does and costs, and the salvage on hand.
// Every line is read from parts.js; buying goes through buyPart and nothing else.
import { PARTS, MARKS, cleanMarks, nextPrice } from "./parts.js";

// buy(key) returns the new save, or null when the buy cannot be made. toBoard() opens the contracts.
export function showHangar(el, save, buy, toBoard) {
  const draw = () => {
    const marks = cleanMarks(save.parts);
    el.innerHTML = `<div class="hhead"><div class="htitle">THE HANGAR</div><div class="hsub">SALVAGE <b>${save.salvage}</b> · DROPS ${save.drops} · WON ${save.wins}</div></div>`;
    for (const P of PARTS) {
      const m = marks[P.key], now = P.marks[m], next = P.marks[m + 1], cost = nextPrice(marks, P.key);
      const row = document.createElement("div"); row.className = "part";
      row.innerHTML = `<div class="pname"><span>${P.name}</span><span class="pips">${MARKS.map((r, i) => `<i class="${i <= m ? "on" : ""}">${r}</i>`).join("")}</span></div>`
        + `<div class="pnow">${now.name}</div><div class="pdoes">${now.does}</div>`
        + (next ? `<div class="pnext">MARK ${MARKS[m + 1]} · ${next.name}</div><div class="pdoes dim">${next.does}</div>` : `<div class="pnext">TOP MARK</div>`);
      if (next) {
        const short = save.salvage < cost, b = document.createElement("button"); b.className = "buy" + (short ? " short" : ""); b.disabled = short;
        b.textContent = short ? `${cost} · ${cost - save.salvage} SHORT` : `BUY · ${cost}`;
        b.addEventListener("click", () => { const s = buy(P.key); if (s) { save = s; draw(); } });
        row.appendChild(b);
      }
      el.appendChild(row);
    }
    const go = document.createElement("button"); go.className = "take"; go.textContent = "CONTRACTS"; go.addEventListener("click", toBoard); el.appendChild(go);
  };
  draw();
  el.hidden = false;
}
