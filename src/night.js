// WALKER DROP — night.js: the NIGHT RAID picture.
// Draws the game's world and nothing else: it reads the walker and the ground
// and never changes them.
import * as THREE from "three";
import { makeFitLook } from "./fitlook.js";
import { makeRuin } from "./ruin.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ROADS } from "./site.js";
import { CAR } from "./traffic.js";
import { ENEMY } from "./enemy.js";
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
  const scene = new THREE.Scene(); scene.background = new THREE.Color(C.sky); scene.fog = new THREE.FogExp2(0x0b1428, 0.0065);
  const cam = new THREE.PerspectiveCamera(54, 1, 0.2, 1400);
  // the sky: black overhead, a furnace glow along the horizon, brighter on one side
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { glowDir: { value: new THREE.Vector3(Math.sin(rnd() * 6.28), 0, Math.cos(rnd() * 6.28)) } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 d; uniform vec3 glowDir;
      void main(){ float h = clamp(d.y, -0.2, 1.0);
        vec3 top = vec3(0.012, 0.018, 0.035), haze = vec3(0.07, 0.11, 0.22), furnace = vec3(0.55, 0.22, 0.07);
        float band = exp(-max(h, 0.0) * 7.0);
        float side = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), glowDir), 0.0), 3.0);
        vec3 c = mix(top, haze, band) + furnace * band * band * side * 0.9;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0x2c4274, 0x121826, 0.6));
  const moon = new THREE.DirectionalLight(0x8fa6ff, 1.0); const small = matchMedia("(pointer: coarse)").matches; // a phone gets a lighter picture
  moon.castShadow = true; moon.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(moon.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 220 }); moon.shadow.bias = -0.0015;
  scene.add(moon, moon.target);
  const rim = new THREE.DirectionalLight(0x39e6ff, 0.5); scene.add(rim, rim.target);       // a cold edge from behind, so the frame reads against the dark
  const lamp = new THREE.SpotLight(0xcfeaff, 1.6, 95, 0.5, 0.6, 1.2); scene.add(lamp, lamp.target); // the head's lamp on the ground ahead

  // ---- the ground, straight off the field's heights
  const { n, cs, half, h } = field;
  const gg = new THREE.PlaneGeometry(2 * half, 2 * half, n - 1, n - 1); gg.rotateX(-Math.PI / 2);
  const gp = gg.attributes.position;
  const grade = () => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; gp.setXYZ(k, i * cs - half, h[k], j * cs - half); }
    gp.needsUpdate = true; gg.computeVertexNormals();
  };
  grade();
  { const col = new Float32Array(n * n * 3), base = new THREE.Color(C.ground);
    for (let k = 0; k < n * n; k++) { const t = 0.62 + rnd() * 0.14 + (h[k] > 0 ? Math.min(0.35, h[k] * 0.09) : 0); col[k * 3] = base.r * t; col[k * 3 + 1] = base.g * t; col[k * 3 + 2] = base.b * t; }
    gg.setAttribute("color", new THREE.BufferAttribute(col, 3)); }
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0.18, flatShading: true }));
  ground.receiveShadow = true; scene.add(ground);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ color: 0x070a12 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -4; scene.add(apron);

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

  // ---- the roads: strips laid on the ground along the grid, with lanes, lines, and walks
  const RD = ROADS, roads = game.site.roads, roadW = 2 * (RD.half + RD.walk), reach = roads.reach + RD.half + RD.walk;
  const roadTex = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d"), px = 256 / roadW;
    g.fillStyle = "#3a4152"; g.fillRect(0, 0, 256, 128);                                             // the walks
    g.fillStyle = "#12151c"; g.fillRect(RD.walk * px, 0, 2 * RD.half * px, 128);                     // the carriageway
    for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.12)"; g.fillRect(rnd() * 256, rnd() * 128, 2, 2); }
    g.fillStyle = "#59627a"; g.fillRect(RD.walk * px - 2, 0, 2, 128); g.fillRect((RD.walk + 2 * RD.half) * px, 0, 2, 128); // curbs
    g.fillStyle = "#8d8f96"; g.fillRect((RD.walk + 0.35) * px, 0, 1.5, 128); g.fillRect((RD.walk + 2 * RD.half - 0.35) * px - 1.5, 0, 1.5, 128); // edge lines
    g.fillStyle = "#b99a3a"; g.fillRect(128 - 1.5, 0, 3, 64);                                        // the dashed center line
    const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.7, metalness: 0.15, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const strips = [];
  for (const along of ["z", "x"]) for (const line of roads.lines) {
    const nu = 8, nv = Math.round((2 * reach) / 2), geo = new THREE.PlaneGeometry(1, 1, nu, nv), pos = geo.attributes.position, uv = geo.attributes.uv;
    const pts = [];
    for (let k = 0; k < pos.count; k++) {
      const u = uv.getX(k), v = uv.getY(k), across = (u - 0.5) * roadW, run = (v - 0.5) * 2 * reach;
      const x = along === "z" ? roads.mark.x + line + across : roads.mark.x + run, z = along === "z" ? roads.mark.z + run : roads.mark.z + line - across;
      pts.push([x, z]); uv.setY(k, (v * 2 * reach) / 12); // one dash and one gap every 12 m
    }
    const m = new THREE.Mesh(geo, roadMat); m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
    strips.push({ pos, pts, lift: along === "z" ? 0.05 : 0.07, geo });
  }
  const layRoads = () => { for (const st of strips) { st.pts.forEach(([x, z], k) => st.pos.setXYZ(k, x, field.heightAt(x, z) + st.lift, z)); st.pos.needsUpdate = true; st.geo.computeVertexNormals(); } };
  layRoads();
  // street lamps at the corners of every crossing: a pole six meters tall, the height of two stories
  { const spots = []; for (const nd of roads.nodes) for (const [sx, sz] of [[1, 1], [-1, -1]]) spots.push([nd.x + sx * (RD.half + 1.2), nd.z + sz * (RD.half + 1.2)]);
    const poles = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.6, metalness: 0.5 }), spots.length);
    const heads = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial({ color: 0xffb45a }), spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, z], k) => { const y = field.heightAt(x, z);
      m4.compose(new THREE.Vector3(x, y + 3, z), new THREE.Quaternion(), new THREE.Vector3(0.18, 6, 0.18)); poles.setMatrixAt(k, m4);
      m4.compose(new THREE.Vector3(x, y + 6.05, z), new THREE.Quaternion(), new THREE.Vector3(0.9, 0.16, 0.4)); heads.setMatrixAt(k, m4); });
    poles.frustumCulled = heads.frustumCulled = false; scene.add(poles, heads); }

  // ---- the town: every stone of every building, drawn where the engine has it.
  // One stone is one story of one bay, three meters on a side: two windows, or a door and a shop window at the street.
  const face = (ground, lit) => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), m = 64 / 3; // pixels a meter
    if (lit) { g.fillStyle = "#000"; g.fillRect(0, 0, 64, 64); }
    else { g.fillStyle = "#8f98a8"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#6f7888"; g.fillRect(0, 0, 64, 3); g.fillRect(0, 0, 2, 64); } // wall, floor line, bay line
    const pane = (x, y, w, h, on) => { if (lit) { if (on) { g.fillStyle = rnd() < 0.8 ? "#ffc46b" : "#bfe0ff"; g.globalAlpha = 0.55 + rnd() * 0.45; g.fillRect(x * m, 64 - (y + h) * m, w * m, h * m); g.globalAlpha = 1; } }
      else { g.fillStyle = "#141a26"; g.fillRect(x * m, 64 - (y + h) * m, w * m, h * m); g.fillStyle = "#59627a"; g.fillRect(x * m, 64 - (y + h) * m, w * m, 1.5); } };
    if (ground) { pane(0.35, 0, 1.0, 2.1, rnd() < 0.5); pane(1.65, 0.7, 1.05, 1.4, rnd() < 0.7); }   // a door 2.1 m tall and a shop window
    else { pane(0.4, 0.9, 0.85, 1.4, rnd() < 0.55); pane(1.75, 0.9, 0.85, 1.4, rnd() < 0.55); }       // two windows, sills 0.9 m off the floor
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; };
  const stoneGeo = new THREE.BoxGeometry(3, 3, 3);
  const all = [game.site.tower, ...game.site.blocks].flatMap((bl) => bl.stones.map((b) => ({ b, tower: bl === game.site.tower })));
  // kinds: 0, 1 upper stories lit; 2 street story lit; 3 upper story dark; 4 street story dark
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1c212c, roughness: 0.95 });
  const wallUp = face(false, false), wallSt = face(true, false);
  const mkKind = (ground, lit) => { const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: ground ? wallSt : wallUp, roughness: 0.9, metalness: 0.05, emissive: 0xffffff, emissiveMap: lit ? face(ground, true) : null, emissiveIntensity: lit ? 0.75 : 0 });
    const im = new THREE.InstancedMesh(stoneGeo, [mat, mat, roofMat, roofMat, mat, mat], all.length); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im; };
  const stoneMesh = [mkKind(false, true), mkKind(false, true), mkKind(true, true), mkKind(false, false), mkKind(true, false)];
  const KINDS = stoneMesh.length;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), mtx = new THREE.Matrix4(), mq = new THREE.Quaternion(), mp = new THREE.Vector3(), ms = new THREE.Vector3(1, 1, 1), tint = new THREE.Color();
  const used = [0, 0, 0, 0, 0];
  let blockShade = new Map();
  for (const s of all) {
    const street = s.b.gpos[1] === 0;
    s.dark = street ? 4 : 3; s.kind = rnd() < 0.5 ? (street ? 2 : Math.floor(rnd() * 2)) : s.dark; s.out = false; s.drawn = false; s.i = [0, 0, 0, 0, 0];
    if (!blockShade.has(s.b.group)) blockShade.set(s.b.group, [0.24 + rnd() * 0.26, 0.9 + rnd() * 0.2, 0.9 + rnd() * 0.25]);
    const [sh, wr, wb] = blockShade.get(s.b.group);
    tint.setRGB(s.tower ? 0.7 : sh * wr, s.tower ? 0.26 : sh, s.tower ? 0.28 : sh * wb);
    s.c = [tint.r, tint.g, tint.b]; s.soot = 1; s.wasVy = 0;
    for (const k of new Set([s.kind, s.dark])) { const im = stoneMesh[k]; s.i[k] = used[k]++; im.setColorAt(s.i[k], tint); im.setMatrixAt(s.i[k], zero); }
  }
  stoneMesh.forEach((im, k) => { im.count = used[k]; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
  const drawStones = () => {
    const touched = [false, false, false, false, false]; let landed = 0;
    for (const s of all) {
      const b = s.b;
      if (s.drawn && b.sleeping && b.alive) continue;
      // a stone knocked off its place goes dark
      if (!s.out && s.kind !== s.dark && (Math.abs(b.pos.x - b.home.x) + Math.abs(b.pos.y - b.home.y) + Math.abs(b.pos.z - b.home.z) > 0.3 || !b.alive)) { s.out = true; stoneMesh[s.kind].setMatrixAt(s.i[s.kind], zero); touched[s.kind] = true; s.kind = s.dark; }
      if (!b.alive) mtx.copy(zero); else { mp.set(b.pos.x, b.pos.y, b.pos.z); mq.set(b.q.x, b.q.y, b.q.z, b.q.w); mtx.compose(mp, mq, ms); }
      stoneMesh[s.kind].setMatrixAt(s.i[s.kind], mtx); touched[s.kind] = true; s.drawn = true;
      // a stone that was falling and has struck: dust, a little smoke, and a piece or two of rubble. A stone still falling fast trails dust.
      if (b.alive && !b.sleeping) {
        if (s.wasVy < -5 && b.v.y > -1.5 && landed < 14) { landed++; puff(b.pos.x, b.pos.y - 1.2, b.pos.z, 7, 5, 2.4, 2.2); ruin.smoke(b.pos.x, b.pos.y - 1, b.pos.z, 2, 1.5, 1.4, 4); ruin.bits(b.pos.x, b.pos.y - 1, b.pos.z, 2, RUBBLE, 0.6, 4); }
        else if (b.v.y < -7 && rnd() < 0.06) puff(b.pos.x, b.pos.y, b.pos.z, 2, 1.5, 0.5, 1.6);
        s.wasVy = b.v.y;
      }
    }
    for (let k = 0; k < KINDS; k++) if (touched[k]) stoneMesh[k].instanceMatrix.needsUpdate = true;
  };
  // a burst leaves its mark: the stones around it are burnt dark, the nearest most
  const RUBBLE = 0x2c313c, SOOT = { reach: 3.4, dark: 0.22 };
  const scorch = (x, y, z, r) => {
    const R = r + SOOT.reach, hit = [false, false, false, false, false];
    for (const s of all) {
      const b = s.b; if (!b.alive || Math.abs(b.pos.x - x) > R || Math.abs(b.pos.z - z) > R) continue;
      const d = Math.hypot(b.pos.x - x, b.pos.y - y, b.pos.z - z); if (d > R) continue;
      const k = SOOT.dark + (1 - SOOT.dark) * Math.pow(d / R, 1.5); if (k >= s.soot) continue;
      s.soot = k; tint.setRGB(s.c[0] * k, s.c[1] * k, s.c[2] * k);
      for (const kd of new Set([s.kind, s.dark])) { stoneMesh[kd].setColorAt(s.i[kd], tint); hit[kd] = true; }
    }
    for (let k = 0; k < KINDS; k++) if (hit[k] && stoneMesh[k].instanceColor) stoneMesh[k].instanceColor.needsUpdate = true;
  };

  // ---- the cars: a body, a cabin, four wheels, head lamps and tail lamps
  const PAINT = [0x8a2f2f, 0x2f5f8a, 0xc9c4b4, 0x2e3440, 0x8a7a2f, 0x3f7a55];
  const lampW = new THREE.MeshBasicMaterial({ color: 0xfff2c8 }), lampR = new THREE.MeshBasicMaterial({ color: 0xff2a2a }), tyre = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.9 }), glass = new THREE.MeshStandardMaterial({ color: 0x10161f, roughness: 0.2, metalness: 0.6 });
  const cars = game.traffic.cars.map((c) => {
    const g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color: PAINT[c.paint], roughness: 0.45, metalness: 0.4 });
    const part = (mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(unit, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    part(paint, CAR.hx * 2, 0.7, CAR.hz * 2, 0, -0.15, 0);                 // body
    const cabin = part(glass, CAR.hx * 1.8, 0.6, CAR.hz * 1.0, 0, 0.5, -0.25); // cabin
    const lamps = [];
    for (const sx of [1, -1]) for (const sz of [1, -1]) part(tyre, 0.25, 0.66, 0.66, sx * (CAR.hx - 0.05), -0.55, sz * CAR.hz * 0.62);
    for (const sx of [1, -1]) { const a = part(lampW, 0.36, 0.2, 0.08, sx * 0.55, -0.05, CAR.hz + 0.02), b2 = part(lampR, 0.36, 0.16, 0.08, sx * 0.55, -0.02, -CAR.hz - 0.02); a.castShadow = false; b2.castShadow = false; lamps.push(a, b2); }
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.1, depthWrite: false })); // the head lamps' light on the road
    pool.rotation.x = -Math.PI / 2; pool.scale.set(2.2, 4.5, 1); pool.position.set(0, -CAR.hy - CAR.susp.rest + 0.12, CAR.hz + 4.5); g.add(pool);
    scene.add(g); return { c, g, pool, paint, cabin, lamps, burnt: false, flat: false };
  });
  // a wrecked car is burnt black, its glass and lamps gone, its roof pressed in; it burns, then smokes. A car a foot came down on lies flat.
  const burntMat = new THREE.MeshStandardMaterial({ color: 0x0d0b0a, roughness: 0.95, metalness: 0.2 });
  const wreckLook = (k) => {
    const b = k.c.b;
    if (!k.burnt) { k.burnt = true; k.paint.color.setHex(0x17120f); k.paint.roughness = 0.95; k.paint.metalness = 0.15; k.cabin.material = burntMat; k.cabin.scale.y = 0.3; k.cabin.position.y = 0.3; for (const l of k.lamps) l.visible = false; k.fire = ruin.burn(b.pos, 1, false); }
    if (k.c.flat && !k.flat) { k.flat = true; k.g.scale.set(1.18, 0.16, 1.08); k.fire.flat = true; }
  };

  // the tower's beacon: it burns while the tower stands
  const tw = game.site.tower;
  const beaconT = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: C.beacon })); beaconT.scale.set(0.5, 8, 0.5); beaconT.position.set(tw.x, tw.top + 4, tw.z); scene.add(beaconT);
  const beaconL = new THREE.PointLight(C.beacon, 1.4, 70, 1.5); beaconL.position.set(tw.x, tw.top + 7, tw.z); scene.add(beaconL);
  const topStones = tw.stones.filter((b) => b.gpos[1] === tw.ny - 1);

  // ---- the enemy: a low hull with a red slit, a turret and a barrel that turn to the walker; shells as hot streaks
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.5, metalness: 0.6 }), slit = new THREE.MeshBasicMaterial({ color: 0xff3355 }), deadSlit = new THREE.MeshBasicMaterial({ color: 0x1a0d10 });
  const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const drawUnit = (u) => {
    const T = ENEMY[u.type], g = new THREE.Group(), top = new THREE.Group();
    const part = (par, mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(unit, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };
    const hull = part(g, hullMat, T.hx * 2, T.hy * 2, T.hz * 2, 0, 0, 0);
    const s1 = part(g, slit, T.hx * 2.02, 0.12, T.hz * 1.2, 0, T.hy * 0.3, 0); s1.castShadow = false;
    if (T.speed > 0) for (const sx of [1, -1]) for (const sz of [1, -1]) part(g, tyre, 0.35, 0.9, 0.9, sx * (T.hx - 0.05), -T.hy - 0.1, sz * T.hz * 0.6);
    part(top, hullMat, T.hx * 1.2, 0.6, T.hx * 1.4, 0, 0, 0); part(top, hullMat, 0.22, 0.22, 2.2, 0, 0.05, 1.5);
    const fl = part(top, muzzleMat, 0.9, 0.9, 0.9, 0, 0.05, 2.9); fl.castShadow = false; fl.visible = false;
    scene.add(g, top); u.pic = { g, top, s1, fl, hull, burnt: false };
  };
  const SHELLS = 48, shellMat = new THREE.MeshBasicMaterial({ color: 0xff7a3c });
  const shells = []; for (let i = 0; i < SHELLS; i++) { const m = new THREE.Mesh(unit, shellMat); m.scale.set(0.22, 0.22, 2.6); m.visible = false; scene.add(m); shells.push(m); }
  const bursts = []; for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffa25a, 0, 60, 1.6); scene.add(l); bursts.push({ l, t: 9 }); }
  let burstN = 0;
  const drawEnemy = (dt) => {
    for (const u of game.enemy.units) {
      if (u.type === "walker") continue; // drawn above, link by link
      if (!u.pic) drawUnit(u);
      const b = u.b, T = ENEMY[u.type], pc = u.pic;
      pc.g.position.set(b.pos.x, b.pos.y, b.pos.z); pc.g.quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w);
      pc.top.visible = !u.lost; pc.s1.material = u.lost ? deadSlit : slit;
      if (u.lost && !pc.burnt) { pc.burnt = true; pc.hull.material = burntMat; ruin.burn(b.pos, 1.3, false); } // a lost unit is burnt black; it burns, then smokes
      pc.top.position.set(b.pos.x, b.pos.y + T.hy + 0.3, b.pos.z); pc.top.rotation.y = u.aimYaw;
      pc.fl.visible = world.t - u.flash < 0.07;
    }
    const ps = world.projectiles;
    for (let i = 0; i < SHELLS; i++) { const m = shells[i], p = ps[i]; m.visible = !!p; if (!p) continue; m.position.set(p.pos.x, p.pos.y, p.pos.z); v.set(p.pos.x + p.v.x, p.pos.y + p.v.y, p.pos.z + p.v.z); m.lookAt(v); }
    for (const bu of bursts) { bu.t += dt; bu.l.intensity = Math.max(0, 4 * (1 - bu.t / 0.3)); }
  };
  // what the world did this tick: a burst throws dust, lights the street, and jolts the camera if it is close
  function hear(events) {
    let chips = 0;
    for (const e of events) {
      // the walker's own shots: a flash at the muzzle and a small jolt
      if (e.type === "muzzle" && !e._seen && Math.hypot(e.x - mech.torso.pos.x, e.z - mech.torso.pos.z) < 6) { e._seen = true; const bu = bursts[burstN++ % bursts.length]; bu.l.position.set(e.x + e.dx * 1.5, e.y + e.dy * 1.5, e.z + e.dz * 1.5); bu.t = 0.12; shake = Math.max(shake, e.kind === "rocket" ? 0.22 : 0.4); continue; }
      if (e._seen) continue;
      // a weld broken in a wall: pieces of stone fall from it. A town car under a foot: its pieces, pressed out flat.
      if (e.type === "weldbreak") { e._seen = true; if (e.crush) { ruin.bits(e.x, e.y + 0.3, e.z, 12, 0x2a2622, 0.7, 6, 0.5); puff(e.x, e.y, e.z, 16, 5, 1.5, 1.6); shake = Math.max(shake, 0.35); } else if (chips < 26) { chips += 2; ruin.bits(e.x, e.y, e.z, 2, RUBBLE, 0.6, 3.5); } continue; }
      // a vehicle killed by a burst: pieces thrown, a ball of fire, smoke
      if (e.type === "kill" && e.kind === "vehicle") { e._seen = true; ruin.bits(e.x, e.y + 0.4, e.z, 16, 0x1c1a19, 0.9, 11); ruin.fire(e.x, e.y + 0.6, e.z, 26, 1.6, 6); ruin.smoke(e.x, e.y + 1, e.z, 10, 1.6, 3.5, 5); continue; }
      // a building come down: a wall of dust rolls out from it and smoke stands over it
      if (e.type === "collapse") { e._seen = true; const w = e.w || 8, gy = field.heightAt(e.x, e.z);
        for (let k = 0; k < 10; k++) { const a = k * 0.628; puff(e.x + Math.sin(a) * w * 0.6, gy, e.z + Math.cos(a) * w * 0.6, 14, 13, 3, 3.4); ruin.smoke(e.x + Math.sin(a) * w * 0.5, gy + 1, e.z + Math.cos(a) * w * 0.5, 6, 3, 2.6, 8); }
        ruin.bits(e.x, gy + 2, e.z, 30, RUBBLE, 1.1, 9); const d = Math.hypot(e.x - mech.hull.pos.x, e.z - mech.hull.pos.z); if (d < 90) shake = Math.max(shake, 0.9 * (1 - d / 90)); continue; }
      if (e.type !== "boom") continue; e._seen = true;
      const y = e.y != null ? e.y : field.heightAt(e.x, e.z);
      scorch(e.x, y, e.z, Math.min(e.r || 2.4, 4.5)); ruin.smoke(e.x, y + 0.5, e.z, 5, 1.2, 2.4, 3.5);
      puff(e.x, y, e.z, 34, 8, 5, 1.8);
      const bu = bursts[burstN++ % bursts.length]; bu.l.position.set(e.x, y + 1.5, e.z); bu.t = 0;
      const d = Math.hypot(e.x - mech.hull.pos.x, e.z - mech.hull.pos.z); if (d < 30) shake = Math.max(shake, 0.75 * (1 - d / 30));
      if (field.dirty) { grade(); layRoads(); field.dirty = false; }
    }
  }

  // ---- the mark on the ground: a ring the walker falls to
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.6, 48), new THREE.MeshBasicMaterial({ color: C.trim, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(game.drop.mark.x, field.heightAt(game.drop.mark.x, game.drop.mark.z) + 0.12, game.drop.mark.z); scene.add(ring);

  // ---- the aim mark: a ring that faces the eye, on what the weapons point at. Red on an enemy, amber on the tower, dim while the weapons hold.
  const aimMat = new THREE.MeshBasicMaterial({ color: C.trim, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const aimRing = new THREE.Group(); aimRing.add(new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), aimMat), new THREE.Mesh(new THREE.RingGeometry(0, 0.09, 12), aimMat));
  for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.34), aimMat); t.position.set(Math.sin(k * Math.PI / 2) * 1.2, Math.cos(k * Math.PI / 2) * 1.2, 0); t.rotation.z = -k * Math.PI / 2; aimRing.add(t); }
  aimRing.renderOrder = 9; aimRing.visible = false; scene.add(aimRing);
  const AIMC = { open: new THREE.Color(C.trim), enemy: new THREE.Color(0xff5a3c), tower: new THREE.Color(0xffc24a) };

  // ---- the walker: one box per link, moved by the engine's own bodies
  const steel = new THREE.MeshStandardMaterial({ color: 0x7a8798, roughness: 0.38, metalness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b4656, roughness: 0.45, metalness: 0.55 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x0a1a20, emissive: C.trim, emissiveIntensity: 1.5, roughness: 0.4 });
  const drawWalker = (mech, steel, dark, trim) => { const shins = new Set([mech.legs.L.distal.knee[0], mech.legs.R.distal.knee[0]]); return mech.links.map((b) => {
    const m = new THREE.Mesh(unit, b === mech.hull || mech.tanks.includes(b) ? dark : steel);
    m.scale.set(b.hx * 2, b.hy * 2, b.hz * 2); m.castShadow = true; m.receiveShadow = true;
    const g = new THREE.Group(); g.add(m);
    const strip = (sx, sy, sz, px, py, pz) => { const t = new THREE.Mesh(unit, trim); t.scale.set(sx, sy, sz); t.position.set(px, py, pz); g.add(t); };
    if (b === mech.head) strip(b.hx * 1.5, b.hy * 0.45, 0.08, 0, b.hy * 0.15, b.hz + 0.03);                       // the eye
    if (b === mech.torso) { for (const s of [1, -1]) strip(0.1, b.hy * 1.1, b.hz * 1.3, s * (b.hx + 0.04), b.hy * 0.2, 0); strip(b.hx * 0.9, 0.12, 0.08, 0, -b.hy * 0.5, -b.hz - 0.03); }
    if (shins.has(b)) strip(b.hx * 2.08, b.hy * 0.5, 0.1, 0, b.hy * 0.25, -b.hz - 0.03);                          // seen from the chase camera
    scene.add(g); return { b, g };
  }); };
  const links = drawWalker(mech, steel, dark, trim);
  // the enemy's walker: the same machine in the enemy's colors, dark with a red eye
  const foeSteel = new THREE.MeshStandardMaterial({ color: 0x4a3b3b, roughness: 0.45, metalness: 0.55 });
  const foeDark = new THREE.MeshStandardMaterial({ color: 0x241c1f, roughness: 0.5, metalness: 0.55 });
  const foeTrim = new THREE.MeshStandardMaterial({ color: 0x200a08, emissive: 0xff5a3c, emissiveIntensity: 1.5, roughness: 0.4 });
  const foeDead = new THREE.MeshStandardMaterial({ color: 0x120a0a, roughness: 0.6 });
  const foeLinks = game.foe ? drawWalker(game.foe.mech, foeSteel, foeDark, foeTrim) : null;
  const foeFlash = new THREE.PointLight(0xff8a4a, 0, 40, 1.6); scene.add(foeFlash);
  let foeOut = false;
  // the pieces the parts' marks add, and the marks the sensor mast puts on the enemy
  const groupOf = new Map(links.map((l) => [l.b, l.g]));
  const plate = new THREE.MeshStandardMaterial({ color: 0xa9b6c6, roughness: 0.3, metalness: 0.7 });
  const fitLook = makeFitLook(THREE, unit, { dark, trim, plate }, (b) => groupOf.get(b), mech);
  fitLook.set(game.marks);
  const tickMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const tickG = new THREE.RingGeometry(0.62, 0.8, 4), ticks = [];
  let view = null;
  // the drop cradle: a beam, two clamp arms, and four cables going up into the dark. It holds the walker until the drop starts, then goes up and out of sight.
  const cradle = new THREE.Group(); let cradleUp = 0;
  { const part = (sx, sy, sz, px, py, pz, mat) => { const m = new THREE.Mesh(unit, mat); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); cradle.add(m); };
    const T0 = mech.torso, w = T0.hx + 0.75;
    part(w * 2 + 0.6, 0.5, 1.8, 0, 2.6, 0, dark); for (const sd of [1, -1]) { part(0.35, 3.0, 0.7, sd * w, 1.2, 0, dark); part(0.5, 0.3, 1.0, sd * (w - 0.2), -0.3, 0, steel); part(0.3, 0.12, 0.3, sd * w, 2.92, 0, trim); }
    for (const sx of [1, -1]) for (const sz of [1, -1]) part(0.06, 80, 0.06, sx * w * 0.8, 42.8, sz * 0.6, dark);
    cradle.position.set(T0.pos.x, T0.pos.y, T0.pos.z); scene.add(cradle); }
  const bay = new THREE.PointLight(0xcfe2ff, 0, 60, 1.2); scene.add(bay); // the hangar's work light: it rides with the eye, so the machine is lit from where it is looked at
  // six bells and their fire
  const coneG = new THREE.ConeGeometry(0.34, 1, 10, 1, true); coneG.translate(0, -0.5, 0); // tip at the bell, flame grows down -y
  const plumes = mech.thrusters.map(() => {
    const m = new THREE.Mesh(coneG, new THREE.MeshBasicMaterial({ color: C.plume, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; scene.add(m); return m;
  });
  const fire = new THREE.PointLight(C.plume, 0, 46, 1.6); scene.add(fire);
  const eye = new THREE.PointLight(C.trim, 0.5, 16, 2); scene.add(eye);

  // ---- the strike: a flash, a ring of dust
  const DUST = 600, dustP = new Float32Array(DUST * 3), dustV = new Float32Array(DUST * 3), dustL = new Float32Array(DUST), dustA = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) dustP[i * 3 + 1] = -500;
  const dustG = new THREE.BufferGeometry(); dustG.setAttribute("position", new THREE.BufferAttribute(dustP, 3)); dustG.setAttribute("a", new THREE.BufferAttribute(dustA, 1));
  const dustM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { size: { value: 600 } },
    vertexShader: "attribute float a; varying float va; uniform float size; void main(){ va = a; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * (1.6 - a) / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying float va; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float k = smoothstep(1.0, 0.1, r); gl_FragColor = vec4(0.42, 0.52, 0.72, k * va * 0.34); }",
  });
  const dust = new THREE.Points(dustG, dustM); dust.frustumCulled = false; scene.add(dust);
  let dustN = 0;
  const puff = (x, y, z, count, speed, lift, life) => {
    for (let c = 0; c < count; c++) {
      const i = dustN; dustN = (dustN + 1) % DUST;
      const a = rnd() * Math.PI * 2, sp = speed * (0.35 + rnd() * 0.65);
      dustP[i * 3] = x + Math.sin(a) * 0.8; dustP[i * 3 + 1] = y + 0.2 + rnd() * 0.4; dustP[i * 3 + 2] = z + Math.cos(a) * 0.8;
      dustV[i * 3] = Math.sin(a) * sp; dustV[i * 3 + 1] = lift * (0.3 + rnd() * 0.7); dustV[i * 3 + 2] = Math.cos(a) * sp;
      dustL[i] = life * (0.6 + rnd() * 0.4); dustA[i] = 1;
    }
  };
  const ruin = makeRuin(THREE, scene, { field, rnd, unit }); // smoke, fire, and thrown pieces
  const flash = new THREE.PointLight(0xffe2b0, 0, 90, 1.5); scene.add(flash);
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  shock.rotation.x = -Math.PI / 2; scene.add(shock);
  let strikeT = -1, shake = 0;
  const wasLoad = { L: 0, R: 0 }, W = mech.mass * world.gravity;

  const comp = new EffectComposer(renderer);
  comp.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 1.05, 0.55, 0.6); comp.addPass(bloom);

  function resize() {
    const w = canvas.clientWidth || innerWidth, hh = canvas.clientHeight || innerHeight, pr = Math.min(devicePixelRatio || 1, small ? 1.5 : 2);
    renderer.setPixelRatio(pr); renderer.setSize(w, hh, false); comp.setPixelRatio(pr); comp.setSize(w, hh);
    cam.aspect = w / hh; cam.fov = w < hh ? 68 : 54; cam.updateProjectionMatrix();
  }
  resize(); addEventListener("resize", resize);

  function strike(x, z) {
    grade(); layRoads();
    const y = field.heightAt(x, z);
    puff(x, y, z, 260, 16, 8, 3.4);
    shock.position.set(x, y + 0.5, z); flash.position.set(x, y + 3, z);
    strikeT = 0; shake = 1; ring.visible = false;
  }

  const camPos = new THREE.Vector3(), camAim = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantAim = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0);
  let camSet = false, blend = 0, clock = 0, pull = 0;

  function frame(dt) {
    clock += dt;
    for (const { b, g } of links) { g.position.set(b.pos.x, b.pos.y, b.pos.z); g.quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w); }
    if (foeLinks) { for (const { b, g } of foeLinks) { g.position.set(b.pos.x, b.pos.y, b.pos.z); g.quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w); }
      const F = game.foe, fl = world.t - F.flash; foeFlash.intensity = fl >= 0 && fl < 0.08 ? 2.2 : 0; if (foeFlash.intensity) { const T2 = F.mech.torso; foeFlash.position.set(T2.pos.x + T2.R[6] * 2.6, T2.pos.y + 0.4, T2.pos.z + T2.R[8] * 2.6); }
      if (F.unit.lost && !foeOut) { foeOut = true; foeTrim.emissiveIntensity = 0; } } // a broken enemy walker's lights go out
    drawStones(); drawEnemy(dt);
    for (const k of cars) { const { c, g, pool } = k, b = c.b; g.position.set(b.pos.x, b.pos.y, b.pos.z); g.quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w); pool.visible = !c.wreck && b.R[4] > 0.8; if (c.wreck && (!k.burnt || c.flat !== k.flat)) wreckLook(k); }
    ruin.frame(dt, mech.hull.pos);
    { let up = 0; for (const b of topStones) if (Math.abs(b.pos.y - b.home.y) < 1.5) up++;
      const lit = up > topStones.length / 2; beaconT.visible = lit; beaconL.intensity = lit ? 1.1 + 0.5 * Math.sin(clock * 6) : 0; }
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
    const hdL = mech.state.heading, lx = Math.sin(hdL), lz = Math.cos(hdL);
    rim.position.set(T.pos.x - lx * 30 + lz * 14, T.pos.y + 16, T.pos.z - lz * 30 - lx * 14); rim.target.position.set(T.pos.x, T.pos.y, T.pos.z);
    lamp.position.set(H.pos.x + lx * 0.8, H.pos.y + 0.2, H.pos.z + lz * 0.8); lamp.target.position.set(H.pos.x + lx * 26, field.heightAt(H.pos.x + lx * 26, H.pos.z + lz * 26), H.pos.z + lz * 26);
    lamp.intensity = game.drop.phase === "down" ? 1.6 : 0.5;
    sky.position.copy(cam.position);
    for (const s of beams) { const a = clock * s.sp + s.ph; s.beam.rotation.set(0.5 + 0.3 * Math.sin(a), 0, 0.45 * Math.cos(a * 0.8)); }
    const blink = Math.sin(clock * 2.2) > 0.2; for (const b of beacons) b.visible = blink;
    ring.material.opacity = 0.55 + 0.35 * Math.sin(clock * 5); ring.scale.setScalar(1 + 0.04 * Math.sin(clock * 5));
    // footfalls: a leg that takes the weight throws a puff and a small jolt
    if (game.drop.phase === "down") for (const sd of ["L", "R"]) {
      const lg = mech.legs[sd], on = lg.load > 0.35 * W;
      if (on && !wasLoad[sd]) { const f = lg.foot.pos; puff(f.x, field.heightAt(f.x, f.z), f.z, 14, 3.2, 1.6, 1.5); shake = Math.max(shake, 0.28); }
      if (on) wasLoad[sd] = 1; else if (lg.load < 0.08 * W) wasLoad[sd] = 0;
    }
    // dust
    for (let i = 0; i < DUST; i++) {
      if (dustL[i] <= 0) continue;
      dustL[i] -= dt; dustV[i * 3 + 1] -= 3.2 * dt; const dr = Math.exp(-1.7 * dt); dustV[i * 3] *= dr; dustV[i * 3 + 2] *= dr;
      dustP[i * 3] += dustV[i * 3] * dt; dustP[i * 3 + 2] += dustV[i * 3 + 2] * dt;
      dustP[i * 3 + 1] = Math.max(field.heightAt(dustP[i * 3], dustP[i * 3 + 2]) + 0.25, dustP[i * 3 + 1] + dustV[i * 3 + 1] * dt);
      dustA[i] = Math.max(0, Math.min(1, dustL[i] / 1.2));
      if (dustL[i] <= 0) dustP[i * 3 + 1] = -500;
    }
    dustG.attributes.position.needsUpdate = true; dustG.attributes.a.needsUpdate = true;
    if (strikeT >= 0) {
      strikeT += dt;
      shock.scale.setScalar(2 + strikeT * 34); shock.material.opacity = Math.max(0, 0.7 * (1 - strikeT / 0.9));
      flash.intensity = Math.max(0, 3 * (1 - strikeT / 0.35));
      if (strikeT > 1.2) strikeT = -1;
    }
    shake = Math.max(0, shake - dt * 1.3);

    // ---- the camera: under the fall, then over the shoulder
    const hd = mech.state.heading, sx = Math.sin(hd), sz = Math.cos(hd), P = mech.hull.pos;
    const portrait = cam.aspect < 1;
    const mk = game.drop.mark, my = field.heightAt(mk.x, mk.z);
    const fallPos = v.set(mk.x - 2.6, my + 1.7, mk.z - (portrait ? 34 : 27)).clone(); // on the road, at a person's eye height
    const air = mech.leap && game.drop.phase === "down" ? 1 : 0; pull += (air - pull) * (1 - Math.exp(-dt * 2.5));
    const back = (portrait ? 17 : 13) + pull * 7, side = portrait ? 1.2 : 2.8;
    wantPos.set(P.x - sx * back - sz * side, P.y + 3.6 + pull * 2.5, P.z - sz * back + sx * side); // +x is the walker's left, so this sits off its right shoulder
    wantAim.set(P.x + sx * 12, P.y + 1.2, P.z + sz * 12);
    if (game.drop.phase === "down") blend = Math.min(1, blend + dt / 2.2);
    const e = blend * blend * (3 - 2 * blend);
    wantPos.lerpVectors(fallPos, wantPos, e);
    v.set(P.x, P.y + 1.5, P.z); wantAim.lerpVectors(v, wantAim, e);
    const floor = field.heightAt(wantPos.x, wantPos.z) + 1.4; if (wantPos.y < floor) wantPos.y = floor;
    if (game.started && cradle.visible) { cradleUp += dt; cradle.position.y += (4 + cradleUp * 26) * dt; if (cradleUp > 4) cradle.visible = false; }
    // the title's view: the eye goes slowly round the machine in its cradle, the machine in the middle
    if (view === "title") { const a = clock * 0.12 + 0.6, R = portrait ? 22 : 16; wantPos.set(P.x + Math.sin(a) * R, P.y - 1.5, P.z + Math.cos(a) * R); wantAim.set(P.x, P.y + (portrait ? 0.5 : 1.2), P.z); camSet = false; bay.position.set(wantPos.x, wantPos.y + 6, wantPos.z); }
    // the hangar's view: the eye goes round the hanging machine, which sits to the left on a wide screen and high on a tall one, clear of the parts list
    if (view === "hangar") { const a = clock * 0.3, R = portrait ? 17 : 11.5, off = portrait ? 0 : 3.6; wantPos.set(P.x + Math.sin(a) * R, P.y + 1.2, P.z + Math.cos(a) * R); wantAim.set(P.x + Math.cos(a) * off, P.y + (portrait ? -4.6 : -0.6), P.z - Math.sin(a) * off); camSet = false; bay.position.set(wantPos.x, wantPos.y + 4, wantPos.z); }
    bay.intensity = view === "hangar" ? 0.4 : view === "title" ? 0.55 : 0;
    if (!camSet) { camPos.copy(wantPos); camAim.copy(wantAim); camSet = true; }
    const k = 1 - Math.exp(-dt * (game.drop.phase === "down" ? 5 : 9));
    camPos.lerp(wantPos, k); camAim.lerp(wantAim, k);
    cam.position.copy(camPos);
    if (shake > 0) { const s = shake * shake * 0.7 * (portrait ? 0.7 : 1); cam.position.x += Math.sin(clock * 83) * s; cam.position.y += Math.sin(clock * 97 + 1) * s; cam.position.z += Math.sin(clock * 71 + 2) * s; }
    cam.lookAt(camAim);
    { const A = game.aim, show = game.drop.phase === "down" && mech.state.mode !== "FALLEN" && A.y != null;
      aimRing.visible = show;
      if (show) { aimRing.position.set(A.x, A.y, A.z); aimRing.quaternion.copy(cam.quaternion); const d = cam.position.distanceTo(aimRing.position); aimRing.scale.setScalar(Math.max(1, d * 0.028) * (A.lock ? 1 + 0.06 * Math.sin(clock * 9) : 1)); aimMat.color.copy(AIMC[A.lock || "open"]); aimMat.opacity = A.hold || game.resting ? 0.25 : A.on ? 0.95 : 0.55; } }
    { const on = game.fit && game.fit.marks && game.drop.phase === "down"; let n = 0;
      if (on) for (const u of game.enemy.units) { if (u.lost || Math.hypot(u.b.pos.x - P.x, u.b.pos.z - P.z) > 110) continue;
        const m = ticks[n] || (ticks[n] = (() => { const t = new THREE.Mesh(tickG, tickMat); t.renderOrder = 8; scene.add(t); return t; })()); n++;
        m.visible = true; m.position.set(u.b.pos.x, u.b.pos.y + 2.6, u.b.pos.z); m.quaternion.copy(cam.quaternion); m.scale.setScalar(Math.max(0.7, cam.position.distanceTo(m.position) * 0.02)); }
      for (; n < ticks.length; n++) ticks[n].visible = false; }
    comp.render();
  }

  return { frame, strike, resize, hear, setFit: (marks) => fitLook.set(marks), setView: (v) => { view = v; } };
}
