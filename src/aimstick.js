// WALKER DROP — aimstick.js: the right stick on a phone.
// While a thumb holds it, the stick is the aim: across swings the torso,
// up reaches farther, the same as the mouse. The aim still locks to an enemy
// or the tower near its line. With the thumb off, there is no aim held and
// the walker aims itself, as it did before the stick.
import { AIM } from "./arms.js";

export const STICK = { dead: 0.12, throw: 44 }; // dead: the share of the stick's throw near the middle that counts as no swing. throw: how far the knob is drawn, in pixels

// the aim a stick position gives. dx is right-plus and dy is down-plus, each from -1 to 1.
// The middle of the stick is straight ahead at the middle of the range.
export function stickAim(dx, dy) {
  const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  const swing = Math.abs(dx) < STICK.dead ? 0 : (dx - Math.sign(dx) * STICK.dead) / (1 - STICK.dead);
  const far = Math.max(0, Math.min(1, (1 - dy) / 2));
  return { yaw: -swing * AIM.yawMax || 0, range: AIM.rangeMin + Math.pow(far, 1.5) * (AIM.rangeMax - AIM.rangeMin) }; // a yaw of plus is to the left
}

// hooks the stick's two pieces to the hands. The aim is set while the stick is held and cleared when it is let go.
export function hookAimStick(el, knob, input) {
  const S = { on: false, id: null };
  const move = (e) => {
    const r = el.getBoundingClientRect(), R = r.width / 2;
    let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R;
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    knob.style.transform = `translate(${dx * STICK.throw}px, ${dy * STICK.throw}px)`;
    input.aim = stickAim(dx, dy);
  };
  const up = (e) => { if (e.pointerId !== S.id) return; S.on = false; S.id = null; knob.style.transform = ""; input.aim = null; };
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); S.on = true; S.id = e.pointerId; el.setPointerCapture(e.pointerId); move(e); });
  el.addEventListener("pointermove", (e) => { if (S.on && e.pointerId === S.id) move(e); });
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  return S;
}
