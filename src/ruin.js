// WALKER DROP — ruin.js: the picture of things broken.
// Smoke, fire, and thrown pieces. It draws what the world says happened and
// never changes the world. The pieces are picture only: they do not strike
// the walker and they are not on the tape.
export const RUIN = {
  smoke: 700, fire: 260, bits: 360,      // how many of each the picture keeps at once; the oldest is taken for a new one
  burnFire: 22, burnSmoke: 55,           // seconds a wreck burns, and seconds it smokes
  lights: 2, near: 150,                  // fires that light the street at once, and how far from the walker a wreck is drawn burning
};

export function makeRuin(THREE, scene, { field, rnd, unit }) {
  // ---- smoke and fire: points that rise. Smoke starts lit by the fire under it and goes grey; fire is bright and short.
  const pool = (N, frag, blend) => {
    const P = new Float32Array(N * 3), V = new Float32Array(N * 3), L = new Float32Array(N), L0 = new Float32Array(N), A = new Float32Array(N), S = new Float32Array(N);
    for (let i = 0; i < N; i++) P[i * 3 + 1] = -500;
    const G = new THREE.BufferGeometry();
    G.setAttribute("position", new THREE.BufferAttribute(P, 3)); G.setAttribute("a", new THREE.BufferAttribute(A, 1)); G.setAttribute("s", new THREE.BufferAttribute(S, 1));
    const M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: blend, uniforms: { size: { value: 600 } },
      vertexShader: "attribute float a; attribute float s; varying float va; uniform float size; void main(){ va = a; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(180.0, size * s / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying float va; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float k = smoothstep(1.0, 0.15, r); " + frag + " }" });
    const pts = new THREE.Points(G, M); pts.frustumCulled = false; scene.add(pts);
    return { N, P, V, L, L0, A, S, G, n: 0 };
  };
  // va runs 1 to 0 over a point's life
  const SM = pool(RUIN.smoke, "vec3 c = mix(vec3(0.33, 0.35, 0.42), vec3(0.85, 0.45, 0.18), va * va * va); gl_FragColor = vec4(c, k * min(1.0, va * 2.2) * 0.5);", THREE.NormalBlending);
  const FI = pool(RUIN.fire, "vec3 c = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.86, 0.5), va); gl_FragColor = vec4(c, k * va * 0.85);", THREE.AdditiveBlending);
  const put = (Q, x, y, z, vx, vy, vz, life, size) => {
    const i = Q.n; Q.n = (Q.n + 1) % Q.N;
    Q.P[i * 3] = x; Q.P[i * 3 + 1] = y; Q.P[i * 3 + 2] = z; Q.V[i * 3] = vx; Q.V[i * 3 + 1] = vy; Q.V[i * 3 + 2] = vz; Q.L[i] = Q.L0[i] = life; Q.A[i] = 1; Q.S[i] = size;
  };
  const smoke = (x, y, z, count, wide = 1, rise = 2.2, life = 5) => { for (let c = 0; c < count; c++) { const a = rnd() * Math.PI * 2, r = rnd() * wide; put(SM, x + Math.sin(a) * r, y + rnd() * 0.6, z + Math.cos(a) * r, Math.sin(a) * 0.6 * wide, rise * (0.6 + rnd() * 0.8), Math.cos(a) * 0.6 * wide, life * (0.6 + rnd() * 0.6), 1.2 + rnd() * 1.0); } };
  const fire = (x, y, z, count, wide = 0.8, rise = 3) => { for (let c = 0; c < count; c++) { const a = rnd() * Math.PI * 2, r = rnd() * wide; put(FI, x + Math.sin(a) * r, y + rnd() * 0.3, z + Math.cos(a) * r, Math.sin(a) * 0.4, rise * (0.5 + rnd()), Math.cos(a) * 0.4, 0.4 + rnd() * 0.5, 1.4 + rnd() * 1.2); } };
  const stepPool = (Q, dt, grow, drag) => {
    for (let i = 0; i < Q.N; i++) {
      if (Q.L[i] <= 0) continue;
      Q.L[i] -= dt; const d = Math.exp(-drag * dt); Q.V[i * 3] *= d; Q.V[i * 3 + 2] *= d;
      Q.P[i * 3] += Q.V[i * 3] * dt; Q.P[i * 3 + 1] += Q.V[i * 3 + 1] * dt; Q.P[i * 3 + 2] += Q.V[i * 3 + 2] * dt;
      Q.S[i] = Math.max(0.15, Q.S[i] + grow * dt); Q.A[i] = Math.max(0, Q.L[i] / Q.L0[i]);
      if (Q.L[i] <= 0) Q.P[i * 3 + 1] = -500;
    }
    Q.G.attributes.position.needsUpdate = true; Q.G.attributes.a.needsUpdate = true; Q.G.attributes.s.needsUpdate = true;
  };

  // ---- thrown pieces: small blocks that fly, land, and lie where they land as rubble until the picture needs the place for a new one
  const NB = RUIN.bits, bm = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.1 }), NB);
  bm.frustumCulled = false; bm.castShadow = false; bm.receiveShadow = true; scene.add(bm);
  const bP = new Float32Array(NB * 3), bV = new Float32Array(NB * 3), bR = new Float32Array(NB * 3), bW = new Float32Array(NB * 3), bS = new Float32Array(NB * 3), bFly = new Uint8Array(NB);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < NB; i++) { bm.setMatrixAt(i, zero); bm.setColorAt(i, col.setRGB(0, 0, 0)); }
  let bn = 0;
  const setBit = (i) => { p3.set(bP[i * 3], bP[i * 3 + 1], bP[i * 3 + 2]); eu.set(bR[i * 3], bR[i * 3 + 1], bR[i * 3 + 2]); q.setFromEuler(eu); s3.set(bS[i * 3], bS[i * 3 + 1], bS[i * 3 + 2]); m4.compose(p3, q, s3); bm.setMatrixAt(i, m4); };
  // color is 0xrrggbb; size is the longest side in meters; speed is meters a second outward
  const bits = (x, y, z, count, color, size, speed, lift = 1) => {
    for (let c = 0; c < count; c++) {
      const i = bn; bn = (bn + 1) % NB; const a = rnd() * Math.PI * 2, sp = speed * (0.3 + rnd() * 0.7), k = 0.75 + rnd() * 0.5;
      bP[i * 3] = x + (rnd() - 0.5) * 0.8; bP[i * 3 + 1] = y + rnd() * 0.5; bP[i * 3 + 2] = z + (rnd() - 0.5) * 0.8;
      bV[i * 3] = Math.sin(a) * sp; bV[i * 3 + 1] = lift * speed * (0.3 + rnd() * 0.6); bV[i * 3 + 2] = Math.cos(a) * sp;
      bR[i * 3] = rnd() * 6; bR[i * 3 + 1] = rnd() * 6; bR[i * 3 + 2] = rnd() * 6; bW[i * 3] = (rnd() - 0.5) * 9; bW[i * 3 + 1] = (rnd() - 0.5) * 9; bW[i * 3 + 2] = (rnd() - 0.5) * 9;
      bS[i * 3] = size * (0.4 + rnd() * 0.6); bS[i * 3 + 1] = size * (0.25 + rnd() * 0.5); bS[i * 3 + 2] = size * (0.4 + rnd() * 0.6);
      bFly[i] = 1; col.setHex(color).multiplyScalar(k); bm.setColorAt(i, col); setBit(i);
    }
    bm.instanceMatrix.needsUpdate = true; if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
  };
  const stepBits = (dt) => {
    let moved = false;
    for (let i = 0; i < NB; i++) {
      if (!bFly[i]) continue; moved = true;
      bV[i * 3 + 1] -= 9.8 * dt;
      bP[i * 3] += bV[i * 3] * dt; bP[i * 3 + 1] += bV[i * 3 + 1] * dt; bP[i * 3 + 2] += bV[i * 3 + 2] * dt;
      bR[i * 3] += bW[i * 3] * dt; bR[i * 3 + 1] += bW[i * 3 + 1] * dt; bR[i * 3 + 2] += bW[i * 3 + 2] * dt;
      const g = field.heightAt(bP[i * 3], bP[i * 3 + 2]) + bS[i * 3 + 1] / 2;
      if (bP[i * 3 + 1] <= g) { // landed: one short hop, then it lies flat
        bP[i * 3 + 1] = g;
        if (bV[i * 3 + 1] < -3) { bV[i * 3 + 1] *= -0.25; bV[i * 3] *= 0.5; bV[i * 3 + 2] *= 0.5; bW[i * 3] *= 0.5; bW[i * 3 + 1] *= 0.5; bW[i * 3 + 2] *= 0.5; }
        else { bFly[i] = 0; bR[i * 3] = 0; bR[i * 3 + 2] = 0; }
      }
      setBit(i);
    }
    if (moved) bm.instanceMatrix.needsUpdate = true;
  };

  // ---- burning wrecks: each has a place, a size, and a clock. Fire first, then smoke alone, then nothing.
  const burns = [];
  const lights = []; for (let i = 0; i < RUIN.lights; i++) { const l = new THREE.PointLight(0xff7a2a, 0, 26, 1.7); scene.add(l); lights.push(l); }
  const burn = (pos, size = 1, flat = false) => { const b = { pos, size, flat, t: 0, acc: 0 }; burns.push(b); return b; };
  let clock = 0;
  const stepBurns = (dt, eye) => {
    clock += dt; let lit = 0;
    for (const b of burns) b.d = Math.hypot(b.pos.x - eye.x, b.pos.z - eye.z);
    burns.sort((a, b) => a.d - b.d);
    for (const b of burns) {
      b.t += dt; if (b.t > RUIN.burnSmoke || b.d > RUIN.near) continue;
      const onFire = b.t < RUIN.burnFire, y = b.pos.y + (b.flat ? 0.1 : 0.5);
      b.acc += dt * (onFire ? 22 : 6);
      while (b.acc >= 1) { b.acc -= 1;
        if (onFire && rnd() < 0.7) fire(b.pos.x, y, b.pos.z, 1, 0.9 * b.size, b.flat ? 1.8 : 3);
        else smoke(b.pos.x, y + 0.6, b.pos.z, 1, 0.7 * b.size, 2.6, onFire ? 6 : 4.5); }
      if (onFire && lit < lights.length) { const l = lights[lit++]; l.position.set(b.pos.x, y + 1.4, b.pos.z); l.intensity = (1.5 + 0.7 * Math.sin(clock * 23 + b.pos.x) + 0.4 * Math.sin(clock * 37)) * Math.min(1, (RUIN.burnFire - b.t) / 4); }
    }
    for (; lit < lights.length; lit++) lights[lit].intensity = 0;
  };

  return {
    smoke, fire, bits, burn,
    frame(dt, eye) { stepBurns(dt, eye); stepPool(SM, dt, 0.7, 0.5); stepPool(FI, dt, -0.6, 1.5); stepBits(dt); },
    count: () => ({ burns: burns.length }),
  };
}
