// WALKER DROP — board.js: the board. Three contracts on offer and the salvage on hand.
// Each card shows only what the contract holds: its site, its main goal, its side goals,
// the enemy's strength, and its pay. Taking one starts that drop.
import { goalName, sideName, topPay, PAY } from "./contract.js";

export function showBoard(el, contracts, save, take, back) {
  el.innerHTML = "";
  const head = document.createElement("div"); head.className = "bhead";
  head.innerHTML = `<div class="btitle">THE BOARD</div><div class="bsub">SALVAGE ${save.salvage} · DROPS ${save.drops} · WON ${save.wins}</div>`;
  el.appendChild(head);
  if (back) { const h = document.createElement("button"); h.className = "backb"; h.textContent = "HANGAR"; h.addEventListener("click", back); head.appendChild(h); }
  const row = document.createElement("div"); row.className = "cards"; el.appendChild(row);
  for (const c of contracts) {
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<div class="csite">SITE ${c.site}</div><div class="cgoal">${goalName(c)}</div>`
      + `<div class="clabel">SIDE GOALS · ${PAY.side} EACH</div>` + c.sides.map((s) => `<div class="cside">${sideName(s)}</div>`).join("")
      + `<div class="clabel">ENEMY</div><div class="cside">${c.strength} · ${c.force.garrison} GUNS · ${c.force.patrols} ARMORED CARS · ${c.force.waves} WAVES OF ${c.force.waveSize}${c.force.walker ? " · A WALKER" : ""}</div>`
      + `<div class="clabel">PAY</div><div class="cpay">${c.fee}</div><div class="cside">UP TO ${topPay(c)} WITH SIDE GOALS AND A WHOLE FRAME · ${PAY.kill} A KILL${c.force.walker ? ` · ${PAY.walker} FOR ITS WALKER` : ""}</div>`;
    const b = document.createElement("button"); b.className = "take"; b.textContent = "TAKE IT"; b.addEventListener("click", () => take(c)); card.appendChild(b);
    row.appendChild(card);
  }
  el.hidden = false;
}
