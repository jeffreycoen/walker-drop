// WALKER DROP — save.js: what the game keeps between drops, under its own key.
// The salvage count, how many drops were flown and won, the seed of the board on offer, the mark of each part, and whether the sound is off.
import { cleanMarks } from "./parts.js";
const KEY = "walker-drop.v1";
const blank = () => ({ salvage: 0, drops: 0, wins: 0, board: null, parts: cleanMarks(), muted: false });

export function loadSave(store = globalThis.localStorage) {
  try { const raw = store && store.getItem(KEY); if (!raw) return blank(); const s = JSON.parse(raw); return { ...blank(), ...s, salvage: Math.max(0, Math.floor(+s.salvage || 0)), parts: cleanMarks(s.parts) }; } catch (e) { return blank(); }
}
export function writeSave(save, store = globalThis.localStorage) { try { if (store) store.setItem(KEY, JSON.stringify(save)); } catch (e) { /* a full or closed store loses the save, not the game */ } return save; }

// a drop's bill goes onto the save: the net is added, the count never goes under zero, and the board is cleared so a new one is dealt
export function bank(save, bill) {
  return { ...save, salvage: Math.max(0, save.salvage + bill.net), drops: save.drops + 1, wins: save.wins + (bill.won ? 1 : 0), board: null };
}
