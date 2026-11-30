// WALKER DROP — night.js: the NIGHT RAID picture.
// Draws the game's world and nothing else: it reads the walker and the ground
// and never changes them.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

const C = {
  sky: 0x05070d, fog: 0x0a1020, ground: 0x232d42, block: 0x1b2333, window: 0xffc46b,
  steel: 0x566273, trim: 0x39e6ff, plume: 0x7fe9ff, moon: 0x5f7cff, beacon: 0xff3355, beam: 0x9fd0ff, dust: 0x8fa3c4,
};

// the picture's own dice: scenery only, never the game's
function dice(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

function windowTexture(rnd) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) {
    if (rnd() < 0.34) { g.fillStyle = rnd() < 0.8 ? "#ffc46b" : "#9fd0ff"; g.globalAlpha = 0.45 + rnd() * 0.55; g.fillRect(x, y, 4, 3); }
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t;
}

export function makeNight(canvas, game) {
  const { field, mech, world } = game;
  const rnd = dice(game.seed * 2654435761);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(C.sky); scene.fog = new THREE.FogExp2(C.fog, 0.008);
  const cam = new THREE.PerspectiveCamera(54, 1, 0.2, 900);
  scene.add(new THREE.HemisphereLight(0x3a558f, 0x1a2130, 1.0));
  const moon = new THREE.DirectionalLight(0x8fa6ff, 1.0); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 220 }); moon.shadow.bias = -0.0015;
  scene.add(moon, moon.target);

  // ---- the ground, straight off the field's heights
  const { n, cs, half, h } = field;
  const gg = new THREE.PlaneGeometry(2 * half, 2 * half, n - 1, n - 1); gg.rotateX(-Math.PI / 2);
  const gp = gg.attributes.position;
  const grade = () => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; gp.setXYZ(k, i * cs - half, h[k], j * cs - half); }
    gp.needsUpdate = true; gg.computeVertexNormals();
  };
  grade();
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: C.ground, roughness: 0.94, metalness: 0.05, flatShading: true }));
  ground.receiveShadow = true; scene.add(ground);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ color: 0x070a12 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -4; scene.add(apron);
  // survey lines on the ground, faint, so speed and slope read at night
  const grid = new THREE.GridHelper(2 * half, 32, 0x1f4a66, 0x152a40); grid.position.y = 0.06; grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);

  // ---- the skyline: the foundry city, beyond the field's edge
  const winTex = [windowTexture(rnd), windowTexture(rnd), windowTexture(rnd)];
  const wall = winTex.map((t) => new THREE.MeshStandardMaterial({ color: C.block, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.5, map: null }));
  const roof = new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.9 });
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const beacons = [];
  for (let i = 0; i < 150; i++) {
    const a = rnd() * Math.PI * 2, r = half + 26 + rnd() * 240;
    const w = 12 + rnd() * 22, d = 12 + rnd() * 22, tall = 14 + rnd() * rnd() * 90;
    const m = wall[i % 3];
    const b = new THREE.Mesh(unit, [m, m, roof, roof, m, m]); b.scale.set(w, tall, d); b.position.set(Math.sin(a) * r, tall / 2 - 3, Math.cos(a) * r); b.rotation.y = a;
    scene.add(b);
    if (tall > 62) { const bc = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: C.beacon })); bc.scale.set(1.4, 1.4, 1.4); bc.position.set(b.position.x, tall - 2, b.position.z); scene.add(bc); beacons.push(bc); }
  }
  // stacks with a furnace glow
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2, r = half + 40 + rnd() * 120, tall = 70 + rnd() * 50;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, tall, 10), roof); s.position.set(Math.sin(a) * r, tall / 2 - 3, Math.cos(a) * r); scene.add(s);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 1.6, 10), new THREE.MeshBasicMaterial({ color: 0xff7a2a })); glow.position.set(s.position.x, tall - 3.6, s.position.z); scene.add(glow);
  }
  // searchlights sweeping the sky
  const beams = [];
  for (let i = 0; i < 4; i++) {
    const a = (i + rnd()) * Math.PI / 2, r = half + 30 + rnd() * 60;
    const g = new THREE.CylinderGeometry(0.4, 9, 300, 14, 1, true); g.translate(0, 150, 0);
    const beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: C.beam, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    beam.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); scene.add(beam); beams.push({ beam, ph: rnd() * 6, sp: 0.12 + rnd() * 0.14 });
  }
  // stars
  { const sg = new THREE.BufferGeometry(), p = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { const a = rnd() * Math.PI * 2, e = 0.12 + rnd() * 1.4, R = 800; p[i * 3] = Math.cos(e) * Math.sin(a) * R; p[i * 3 + 1] = Math.sin(e) * R; p[i * 3 + 2] = Math.cos(e) * Math.cos(a) * R; }
    sg.setAttribute("position", new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaecbff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }))); }

  // ---- the mark on the ground: a ring the walker falls to
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.6, 48), new THREE.MeshBasicMaterial({ color: C.trim, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(game.drop.mark.x, field.heightAt(game.drop.mark.x, game.drop.mark.z) + 0.12, game.drop.mark.z); scene.add(ring);

  // ---- the walker: one box per link, moved by the engine's own bodies
  const steel = new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.42, metalness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b333f, roughness: 0.5, metalness: 0.6 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x0a1a20, emissive: C.trim, emissiveIntensity: 1.5, roughness: 0.4 });
  const shins = new Set([mech.legs.L.distal.knee[0], mech.legs.R.distal.knee[0]]);
  const links = mech.links.map((b) => {
    const m = new THREE.Mesh(unit, b === mech.hull || mech.tanks.includes(b) ? dark : steel);
    m.scale.set(b.hx * 2, b.hy * 2, b.hz * 2); m.castShadow = true; m.receiveShadow = true;
    const g = new THREE.Group(); g.add(m);
    const strip = (sx, sy, sz, px, py, pz) => { const t = new THREE.Mesh(unit, trim); t.scale.set(sx, sy, sz); t.position.set(px, py, pz); g.add(t); };
    if (b === mech.head) strip(b.hx * 1.5, b.hy * 0.45, 0.08, 0, b.hy * 0.15, b.hz + 0.03);                       // the eye
    if (b === mech.torso) { for (const s of [1, -1]) strip(0.1, b.hy * 1.1, b.hz * 1.3, s * (b.hx + 0.04), b.hy * 0.2, 0); strip(b.hx * 0.9, 0.12, 0.08, 0, -b.hy * 0.5, -b.hz - 0.03); }
    if (shins.has(b)) strip(b.hx * 2.08, b.hy * 0.5, 0.1, 0, b.hy * 0.25, -b.hz - 0.03);                          // seen from the chase camera
    scene.add(g); return { b, g };
  });
  // six bells and their fire
  const coneG = new THREE.ConeGeometry(0.34, 1, 10, 1, true); coneG.translate(0, -0.5, 0); // tip at the bell, flame grows down -y
  const plumes = mech.thrusters.map(() => {
    const m = new THREE.Mesh(coneG, new THREE.MeshBasicMaterial({ color: C.plume, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; scene.add(m); return m;
  });
  const fire = new THREE.PointLight(C.plume, 0, 46, 1.6); scene.add(fire);
  const eye = new THREE.PointLight(C.trim, 0.5, 16, 2); scene.add(eye);

  // ---- the strike: a flash, a ring of dust
  const DUST = 140, dustP = new Float32Array(DUST * 3), dustV = new Float32Array(DUST * 3);
  const dustG = new THREE.BufferGeometry(); dustG.setAttribute("position", new THREE.BufferAttribute(dustP, 3));
  const dustM = new THREE.PointsMaterial({ color: C.dust, size: 0.9, transparent: true, opacity: 0, depthWrite: false });
  const dust = new THREE.Points(dustG, dustM); dust.frustumCulled = false; scene.add(dust);
  const flash = new THREE.PointLight(0xffe2b0, 0, 90, 1.5); scene.add(flash);
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  shock.rotation.x = -Math.PI / 2; scene.add(shock);
  let strikeT = -1, shake = 0;

  const comp = new EffectComposer(renderer);
  comp.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 1.05, 0.55, 0.6); comp.addPass(bloom);

  function resize() {
    const w = canvas.clientWidth || innerWidth, hh = canvas.clientHeight || innerHeight, pr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr); renderer.setSize(w, hh, false); comp.setPixelRatio(pr); comp.setSize(w, hh);
    cam.aspect = w / hh; cam.fov = w < hh ? 68 : 54; cam.updateProjectionMatrix();
  }
  resize(); addEventListener("resize", resize);

  function strike(x, z) {
    grade();
    const y = field.heightAt(x, z);
    for (let i = 0; i < DUST; i++) {
      const a = rnd() * Math.PI * 2, sp = 5 + rnd() * 13;
      dustP[i * 3] = x + Math.sin(a) * 1.5; dustP[i * 3 + 1] = y + 0.3; dustP[i * 3 + 2] = z + Math.cos(a) * 1.5;
      dustV[i * 3] = Math.sin(a) * sp; dustV[i * 3 + 1] = 1.5 + rnd() * 7; dustV[i * 3 + 2] = Math.cos(a) * sp;
    }
    shock.position.set(x, y + 0.5, z); flash.position.set(x, y + 3, z);
    strikeT = 0; shake = 1; ring.visible = false;
  }

  const camPos = new THREE.Vector3(), camAim = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantAim = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0);
  let camSet = false, blend = 0, clock = 0;

  function frame(dt) {
    clock += dt;
    for (const { b, g } of links) { g.position.set(b.pos.x, b.pos.y, b.pos.z); g.quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w); }
    // the bells
    const T = mech.torso; q.set(T.q.x, T.q.y, T.q.z, T.q.w);
    let burn = 0;
    mech.thrusters.forEach((th, i) => {
      const p = plumes[i], c = th.cur || 0; burn += c;
      p.visible = c > 0.03; if (!p.visible) return;
      v.set(th.p.x, th.p.y, th.p.z).applyQuaternion(q); p.position.set(T.pos.x + v.x, T.pos.y + v.y, T.pos.z + v.z);
      v.set(th.eC.x, th.eC.y, th.eC.z).applyQuaternion(q).normalize(); p.quaternion.setFromUnitVectors(down, v);
      const len = (0.8 + c * 2.6) * (0.86 + 0.14 * Math.sin(clock * 61 + i * 2.1)); p.scale.set(0.6 + c * 0.5, len, 0.6 + c * 0.5);
    });
    fire.position.set(T.pos.x, T.pos.y - 2.4, T.pos.z); fire.intensity = Math.min(2.4, burn * 0.55);
    const H = mech.head; eye.position.set(H.pos.x, H.pos.y + 0.6, H.pos.z);
    moon.position.set(T.pos.x - 34, T.pos.y + 62, T.pos.z - 26); moon.target.position.set(T.pos.x, T.pos.y - 3, T.pos.z);
    for (const s of beams) { const a = clock * s.sp + s.ph; s.beam.rotation.set(0.5 + 0.3 * Math.sin(a), 0, 0.45 * Math.cos(a * 0.8)); }
    const blink = Math.sin(clock * 2.2) > 0.2; for (const b of beacons) b.visible = blink;
    ring.material.opacity = 0.55 + 0.35 * Math.sin(clock * 5); ring.scale.setScalar(1 + 0.04 * Math.sin(clock * 5));
    // the strike's dust
    if (strikeT >= 0) {
      strikeT += dt;
      for (let i = 0; i < DUST; i++) {
        dustV[i * 3 + 1] -= 6 * dt; const dr = Math.exp(-1.6 * dt); dustV[i * 3] *= dr; dustV[i * 3 + 2] *= dr;
        dustP[i * 3] += dustV[i * 3] * dt; dustP[i * 3 + 1] = Math.max(field.heightAt(dustP[i * 3], dustP[i * 3 + 2]) + 0.2, dustP[i * 3 + 1] + dustV[i * 3 + 1] * dt); dustP[i * 3 + 2] += dustV[i * 3 + 2] * dt;
      }
      dustG.attributes.position.needsUpdate = true;
      dustM.opacity = Math.max(0, 0.75 * (1 - strikeT / 3.2));
      shock.scale.setScalar(2 + strikeT * 34); shock.material.opacity = Math.max(0, 0.7 * (1 - strikeT / 0.9));
      flash.intensity = Math.max(0, 5 * (1 - strikeT / 0.35));
      if (strikeT > 3.4) strikeT = -1;
    }
    shake = Math.max(0, shake - dt * 1.3);

    // ---- the camera: under the fall, then over the shoulder
    const hd = mech.state.heading, sx = Math.sin(hd), sz = Math.cos(hd), P = mech.hull.pos;
    const portrait = cam.aspect < 1;
    const mk = game.drop.mark, my = field.heightAt(mk.x, mk.z);
    const fallPos = v.set(mk.x - 15, my + 2.6, mk.z - (portrait ? 30 : 24)).clone();
    const back = portrait ? 17 : 13, side = portrait ? 1.2 : 2.8;
    wantPos.set(P.x - sx * back - sz * side, P.y + 3.6, P.z - sz * back + sx * side); // +x is the walker's left, so this sits off its right shoulder
    wantAim.set(P.x + sx * 12, P.y + 1.2, P.z + sz * 12);
    if (game.drop.phase === "down") blend = Math.min(1, blend + dt / 2.2);
    const e = blend * blend * (3 - 2 * blend);
    wantPos.lerpVectors(fallPos, wantPos, e);
    v.set(P.x, P.y + 1.5, P.z); wantAim.lerpVectors(v, wantAim, e);
    const floor = field.heightAt(wantPos.x, wantPos.z) + 1.4; if (wantPos.y < floor) wantPos.y = floor;
    if (!camSet) { camPos.copy(wantPos); camAim.copy(wantAim); camSet = true; }
    const k = 1 - Math.exp(-dt * (game.drop.phase === "down" ? 5 : 9));
    camPos.lerp(wantPos, k); camAim.lerp(wantAim, k);
    cam.position.copy(camPos);
    if (shake > 0) { const s = shake * shake * 0.7; cam.position.x += Math.sin(clock * 83) * s; cam.position.y += Math.sin(clock * 97 + 1) * s; cam.position.z += Math.sin(clock * 71 + 2) * s; }
    cam.lookAt(camAim);
    comp.render();
  }

  return { frame, strike, resize };
}
