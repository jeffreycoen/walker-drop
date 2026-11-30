// WALKER DROP — fitlook.js: the pieces each part's mark puts on the walker's picture.
// Every piece is a box fixed to one of the walker's links, so it moves as the link moves.
// set(marks) takes the old pieces off and puts the pieces for those marks on.
export function makeFitLook(THREE, unit, mats, groupOf, mech) {
  let added = [];
  const put = (b, mat, sx, sy, sz, px, py, pz) => { const m = new THREE.Mesh(unit, mat); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.castShadow = true; groupOf(b).add(m); added.push(m); };
  return {
    set(marks) {
      for (const m of added) m.parent.remove(m);
      added = [];
      const { dark, trim, plate } = mats, T = mech.torso, H = mech.hull, hd = mech.head, k = marks;
      // LEGS: knee guards and thigh sleeves, then shin sleeves and wide foot plates
      for (const sd of ["L", "R"]) {
        const d = mech.legs[sd].distal, thigh = d.hipPitch[0], shin = d.knee[0], foot = d.ankleRoll[0];
        if (k.legs >= 1) { put(shin, plate, shin.hx * 2.7, shin.hy * 0.55, 0.16, 0, shin.hy * 0.75, shin.hz + 0.1); put(thigh, dark, thigh.hx * 2.4, thigh.hy * 1.0, thigh.hz * 2.4, 0, 0, 0); }
        if (k.legs >= 2) { put(foot, plate, foot.hx * 2.5, foot.hy * 0.7, foot.hz * 2.25, 0, -foot.hy * 0.5, 0); put(shin, dark, shin.hx * 2.5, shin.hy * 1.1, shin.hz * 2.5, 0, -shin.hy * 0.2, 0); }
      }
      // FRAME: plates over the torso, then over the hips
      if (k.frame >= 1) { put(T, plate, T.hx * 1.7, T.hy * 1.5, 0.14, 0, 0, T.hz + 0.09); for (const s of [1, -1]) put(T, plate, T.hx * 0.5, 0.12, T.hz * 1.7, s * T.hx * 0.3, T.hy + 0.07, 0); }
      if (k.frame >= 2) { for (const s of [1, -1]) put(H, plate, 0.14, H.hy * 1.6, H.hz * 1.8, s * (H.hx + 0.09), 0, 0); put(H, plate, H.hx * 1.6, H.hy * 1.4, 0.14, 0, 0, H.hz + 0.09); }
      // GAS: two more tanks on the back, then two more again, each with its nozzle
      for (const [need, x] of [[1, 1.25], [2, 1.85]]) if (k.gas >= need) for (const s of [1, -1]) { put(T, dark, 0.42, 0.96, 0.42, s * x, 0.35, -T.hz - 0.02); put(T, trim, 0.2, 0.06, 0.2, s * x, -0.16, -T.hz - 0.02); }
      // RIGHT ARM: the barrel of the cannon that is fitted
      const bx = -0.95, by = -0.05;
      if (k.arm === 0) put(T, dark, 0.22, 0.22, 2.0, bx, by, T.hz + 0.8);
      if (k.arm === 1) { put(T, dark, 0.36, 0.36, 2.2, bx, by, T.hz + 0.9); put(T, plate, 0.52, 0.52, 0.4, bx, by, T.hz + 1.95); }
      if (k.arm === 2) { put(T, dark, 0.32, 0.32, 3.2, bx, by, T.hz + 1.4); put(T, plate, 0.5, 0.5, 0.5, bx, by, T.hz + 0.45); put(T, plate, 0.48, 0.48, 0.36, bx, by, T.hz + 2.95); put(T, trim, 0.34, 0.05, 0.9, bx, by + 0.19, T.hz + 1.6); }
      // SHOULDERS: the pod, wider with each mark
      { const [sx, sy, sz] = [[0.8, 0.5, 1.0], [1.1, 0.6, 1.1], [1.4, 0.75, 1.2]][k.shoulders], px = -1.35, py = T.hy + sy / 2 + 0.08;
        put(T, dark, sx, sy, sz, px, py, 0); const n = [3, 5, 7][k.shoulders]; for (let i = 0; i < n; i++) put(T, trim, 0.1, 0.1, 0.05, px + (i - (n - 1) / 2) * (sx * 0.8 / n), py, sz / 2 + 0.02); }
      // LEFT ARM: the ram plate, then the fist
      { const arm = mech.arms.L.b;
        if (k.fist >= 1) put(arm, plate, 0.55, 0.7, 0.14, 0, -arm.hy * 0.6, arm.hz + 0.1);
        if (k.fist >= 2) put(arm, dark, 0.62, 0.62, 0.7, 0, -arm.hy - 0.25, 0.05); }
      // EYES: the mast, then the sensor head on it
      if (k.eyes >= 1) put(hd, dark, 0.09, 0.9, 0.09, hd.hx * 0.6, hd.hy + 0.45, 0);
      if (k.eyes >= 2) { put(hd, dark, 0.42, 0.26, 0.42, hd.hx * 0.6, hd.hy + 0.95, 0); put(hd, trim, 0.3, 0.1, 0.05, hd.hx * 0.6, hd.hy + 0.95, 0.22); }
    },
  };
}
