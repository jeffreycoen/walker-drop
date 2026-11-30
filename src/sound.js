// WALKER DROP — sound.js: the game's sound.
// The carried sound file makes every sound from what the world says happened:
// shots, bursts, breaking stone, engines, footfalls, the leap's burn. This
// file starts it on the player's first press, as a browser requires, keeps the
// ear at the walker, and gives each of the world's events to it once.
import { makeGameAudio } from "../engine/audio.js";

export const EAR = { range: 90 }; // meters at which a sound has faded to nothing

export function makeSound(game) {
  const A = makeGameAudio();
  let on = false, muted = false;
  // the tall faces a loud sound claps back from: the tower and every building
  const faces = [game.site.tower, ...(game.site.blocks || [])].filter((b) => b && b.half).map((b) => ({ x: b.x, z: b.z, r: Math.max(b.half.x, b.half.z) }));
  return {
    start() { if (on) return; A.ensure(); A.setReflectors(faces); A.setMuted(muted); on = true; },
    // each event is heard once; the world keeps an event for two ticks
    hear(events) { if (!on || muted) { for (const e of events) e._heard = true; return; } const fresh = events.filter((e) => !e._heard); for (const e of fresh) e._heard = true; if (fresh.length) A.consume(fresh); },
    frame(dt) { if (!on || muted) return; const P = game.mech.hull.pos; A.setListener(P.x, P.z, EAR.range); A.tick(game.world, dt); },
    setMuted(m) { muted = !!m; if (on) A.setMuted(muted); },
    get muted() { return muted; }, get on() { return on; }, faces,
  };
}
