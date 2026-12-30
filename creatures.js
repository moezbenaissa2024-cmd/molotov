// The Hound. Model: "Nightmare Hound" by piacenti, CC-BY 3.0; skeleton, weights and all movement made for this game.
// Every pose is worked out per frame: the feet are placed by inverse kinematics and the body, jaw and tail follow.
import * as THREE from 'three';
import { cast } from './assets.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), TAU = Math.PI * 2, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const LEGS = [['h', 'L', 0, 0], ['f', 'L', 0.25, 0.5], ['h', 'R', 0.5, 0.12], ['f', 'R', 0.75, 0.62]]; // end, side, phase walking, phase galloping
// Shared bone maths: everything is worked out in the space of `fit`, facing +z.
class Rig {
  wq(o) { const q = new THREE.Quaternion(); for (let n = o; n && n !== this.fit; n = n.parent) q.premultiply(n.quaternion); return q; }
  wp(o) { const m = o.matrix.clone(); for (let n = o.parent; n && n !== this.fit; n = n.parent) m.premultiply(n.matrix); return V().setFromMatrixPosition(m); }
  set(n, q) { const o = this.b[n]; o.quaternion.copy(this.wq(o.parent).invert().multiply(q)); o.updateMatrix(); }
  turn(n, axis, a) { const o = this.b[n]; this.set(n, new THREE.Quaternion().setFromAxisAngle(axis, a).multiply(this.wq(o))); }
  aim(n, child, a, b) { const R = this.rest; this.set(n, new THREE.Quaternion().setFromUnitVectors(R[child].p.clone().sub(R[n].p).normalize(), b.clone().sub(a).normalize()).multiply(R[n].q)); }
  place(x, z, yaw = this.yaw) { this.root.position.set(x, 0, z); this.yaw = this.lastYaw = yaw; this.root.rotation.y = yaw; this.root.updateMatrixWorld(true); }
}
export class Hound extends Rig {
  constructor() {
    super(); this.root = new THREE.Group(); this.fit = new THREE.Group(); this.fit.add(cast.hound.scene); this.root.add(this.fit); this.b = {}; this.rest = {};
    cast.hound.scene.traverse((o) => { if (o.isBone) this.b[o.name.replace('.', '')] = o; }); this.root.updateMatrixWorld(true);
    const feet = {}; for (const n of ['hfL', 'hfR', 'ffL', 'ffR']) feet[n] = this.b[n].getWorldPosition(V());
    for (const s of 'LR') for (const n of ['fl', 'ff', 'hs', 'hm', 'hf']) this.b[n + s].position.multiplyScalar(1.24); this.b.neck.position.multiplyScalar(1.1); this.b.head.position.multiplyScalar(1.35); this.root.updateMatrixWorld(true); // longer, leaner limbs than the original
    for (const [n, o] of Object.entries(this.b)) { const p = V(), q = new THREE.Quaternion(); o.matrixWorld.decompose(p, q, V()); this.rest[n] = { p, q, lp: o.position.clone(), lq: o.quaternion.clone() }; }
    this.rest.hips.p.y += 0.17;
    this.order = Object.keys(this.b); this.legs = LEGS.map(([e, s, w, g]) => ({ e, s, w, g, side: s === 'L' ? 1 : -1, home: feet[(e === 'h' ? 'hf' : 'ff') + s], down: true, p: V() }));
    this.yaw = 0; this.vel = 0; this.turnV = 0; this.phase = 0; this.t = rnd(0, 50); this.hy = this.hx = 0; this.tail = [0, 0, 0, 0, 0]; this.lastYaw = 0; this.saccade = [0, 0]; this.nextSac = 0; this.hit = 0;
    this.pose = { jaw: 0.12, crouch: 0, sniff: 0, rear: 0, reach: 0, swipeL: 0, swipeR: 0, bite: 0, dead: 0 }; this.to = { ...this.pose }; this.rate = { jaw: 11, crouch: 6, sniff: 4, rear: 10, reach: 12, swipeL: 0, swipeR: 0, bite: 20, dead: 3.2 }; this.onStep = null;
  }
  update(dt, look) {
    this.t += dt; const t = this.t, P = this.pose, k = (r) => 1 - Math.exp(-dt * r); for (const n in P) if (this.rate[n]) P[n] = lerp(P[n], this.to[n], k(this.rate[n]));
    let dy = this.yaw - this.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.lastYaw = this.yaw; this.turnV = lerp(this.turnV, dt ? clamp(dy / dt, -5, 5) : 0, k(6)); this.root.rotation.y = this.yaw; this.hit = Math.max(0, this.hit - dt * 1.6);
    const v = Math.max(this.vel, Math.abs(this.turnV) * 0.32), run = sm(1.9, 3.3, v), amp = sm(0.05, 0.6, v), duty = lerp(0.66, 0.36, run), span = lerp(0.62, 0.86, run) * clamp(v / 1.1, 0.45, 1), was = this.phase; this.phase += dt * v * duty / span; const ph = this.phase * TAU;
    // where it is looking
    if ((this.nextSac -= dt) < 0) { this.nextSac = rnd(0.25, 1.6); this.saccade = [rnd(-0.16, 0.16), rnd(-0.07, 0.1)]; }
    let ty = this.saccade[0] * 3 * (1 - P.sniff), tx = this.saccade[1]; if (look) { const p = this.root.worldToLocal(look.clone()); ty = clamp(Math.atan2(p.x, p.z), -1.25, 1.25) + this.saccade[0] * 0.3; tx = clamp(-Math.atan2(p.y - 1.25, Math.max(0.7, Math.hypot(p.x, p.z) - 0.8)), -0.6, 0.6); } this.hy = lerp(this.hy, ty, k(9)); this.hx = lerp(this.hx, tx, k(9));
    for (const n of this.order) { const o = this.b[n], r = this.rest[n]; o.quaternion.copy(r.lq); o.position.copy(r.lp); o.updateMatrix(); }
    // body
    const breath = Math.sin(t * lerp(1.9, 6, run)), gp = Math.sin(ph), hips = this.b.hips, crouch = P.crouch, wob = this.hit * Math.sin(t * 38) * 0.12;
    const y = -0.05 * amp + breath * 0.008 - crouch * 0.3 + lerp(Math.abs(Math.sin(ph)) * 0.035, Math.sin(ph + 0.6) * 0.085 - 0.04, run) * amp + P.rear * 0.42 + P.reach * 0.06;
    hips.position.set(this.rest.hips.p.x + Math.sin(ph) * 0.045 * amp * (1 - run) + wob * 0.4, this.rest.hips.p.y + y, this.rest.hips.p.z + P.reach * 0.35 - crouch * 0.16); hips.parent.updateMatrix(); if (hips.parent !== this.fit) hips.position.applyMatrix4(this.inv ||= (() => { const m = new THREE.Matrix4(); for (let n = hips.parent; n && n !== this.fit; n = n.parent) { n.updateMatrix(); m.premultiply(n.matrix); } return m.invert(); })()); hips.updateMatrix();
    this.turn('hips', X, -P.rear * 0.72 + crouch * 0.1 + gp * 0.13 * run * amp); this.turn('hips', Z, Math.sin(ph) * 0.05 * amp * (1 - run) + wob); this.turn('hips', Y, Math.sin(ph) * 0.07 * amp * (1 - run));
    const flex = Math.sin(ph + 1.9) * 0.16 * run * amp; this.turn('spine', X, flex + breath * 0.012 - crouch * 0.05); this.turn('chest', X, flex * 0.7 + crouch * 0.12 + P.sniff * 0.2); this.turn('spine', Y, -this.turnV * 0.05 - Math.sin(ph) * 0.06 * amp * (1 - run)); this.turn('chest', Y, clamp(this.turnV * 0.09, -0.25, 0.25) + this.hy * 0.12); this.turn('chest', Z, -Math.sin(ph) * 0.07 * amp * (1 - run));
    // neck and head: low and steady while it stalks, stretched out when it runs
    const nod = Math.sin(ph * 2 + 0.5) * 0.045 * amp * (1 - run) + Math.sin(ph + 2.6) * 0.12 * run, low = 0.16 * amp * (1 - run) + crouch * 0.12, snf = P.sniff * (Math.sin(t * 13) * 0.05 + Math.sin(t * 1.4) * 0.05), up = P.rear * 0.4 - P.bite * 0.35;
    this.turn('neck', X, low + nod + P.sniff * 0.5 + snf + up * 0.6 - flex + this.hx * 0.25); this.turn('neck', Y, this.hy * 0.42 + Math.sin(t * 0.9) * P.sniff * 0.35); this.turn('head', X, -low * 0.7 - nod * 0.6 + P.sniff * 0.42 + up * 0.8 + this.hx * 0.6 - P.jaw * 0.22); this.turn('head', Y, this.hy * 0.4); this.turn('head', Z, this.saccade[0] * 1.2 + wob * 2);
    const chew = Math.max(0, Math.sin(t * 7.3)) * Math.max(0, Math.sin(t * 0.7)) * 0.05; this.turn('jaw', X, -0.66 * (1 - P.jaw) - chew + P.jaw * 0.1 + breath * 0.02 + (P.jaw > 0.4 ? Math.sin(t * 47) * 0.012 : 0)); this.turn('tongue', X, -P.jaw * 0.25 + Math.sin(t * 5) * 0.12); this.turn('tongue2', X, Math.sin(t * 5 - 0.9) * 0.22); this.turn('tongue2', Y, Math.sin(t * 3.1) * 0.2);
    // tail swings behind the turn like a whip
    let lead = -this.turnV * 0.11; for (let i = 0; i < 5; i++) { this.tail[i] = lerp(this.tail[i], lead, k(9 - i * 1.3)); lead = this.tail[i]; this.turn('t' + (i + 1), Y, this.tail[i] + Math.sin(t * lerp(1.6, 5, run) - i * 0.75) * (0.07 + i * 0.022)); this.turn('t' + (i + 1), X, Math.sin(ph - i * 0.6) * 0.06 * run - crouch * 0.07 * (i < 2 ? -1 : 1) - P.rear * 0.12); }
    // when it dies the whole body rolls onto its side
    this.fit.rotation.z = P.dead * 1.32; this.fit.position.set(P.dead * 0.5, P.dead * 0.4, 0); if (P.dead > 0.5) this.root.updateMatrix();
    // legs
    for (const l of this.legs) {
      const f = (((this.phase + lerp(l.w, l.g, run)) % 1) + 1) % 1, front = l.e === 'f', T = l.home.clone(); let lift = 0, curl = 0;
      if (f < duty) { T.z += (0.5 - f / duty) * span * amp; if (!l.down) { l.down = true; if (amp > 0.3) this.onStep?.(this, front, run); } } else { l.down = false; const s = (f - duty) / (1 - duty), e = s * s * (3 - 2 * s); T.z += (e - 0.5) * span * amp; lift = Math.sin(Math.PI * Math.pow(s, 0.8)) * lerp(0.15, 0.3, run) * amp; curl = Math.sin(Math.PI * s) * (0.7 + run * 0.4) * amp * (s < 0.62 ? 1 : 0.2); }
      T.x *= 1 - 0.22 * run + crouch * 0.12 - P.dead * 0.35; T.y += P.dead * (front ? 0.3 : 0.22); T.z += P.dead * (front ? -0.25 : 0.2); T.z -= 0.03 * run; if (!front) T.z -= P.rear * 0.12; T.y += lift;
      if (front) { const w = l.side > 0 ? P.swipeL : P.swipeR, a = Math.max(P.rear, P.reach); T.y += a * (0.72 + Math.sin(t * 9 + l.side) * 0.05); T.z += a * 0.42 + P.reach * 0.3; T.x += l.side * a * 0.06; curl = Math.max(curl * (1 - a), a * -0.5);
        if (w > 0) { const s = w, u = s < 0.35 ? sm(0, 0.35, s) : 1 - sm(0.35, 0.8, s); T.x = lerp(T.x, l.side * lerp(0.75, -0.5, sm(0.3, 0.72, s)), Math.min(1, u * 1.3 + 0.1)); T.y += u * 0.6; T.z += sm(0.2, 0.6, s) * 0.5 * (1 - sm(0.8, 1, s)); curl = -0.9 * u; } }
      const up1 = (front ? 'fu' : 'hu') + l.s, A = this.wp(this.b[up1]), foot = (front ? 'ff' : 'hf') + l.s, R = this.rest; let pole, n1, n2, goal, end;
      if (front) { n1 = up1; n2 = 'fl' + l.s; end = foot; goal = T; pole = V(l.side * 0.18, 0, -1); } else { n1 = up1; n2 = 'hs' + l.s; end = 'hm' + l.s; const m = R[end].p.clone().sub(R[foot].p); m.applyAxisAngle(X, curl * 0.55 + (f < duty ? (f / duty - 0.4) * 0.5 * amp : 0) - crouch * 0.35); goal = T.clone().add(m); pole = V(l.side * 0.12, 0, 1); }
      const l1 = R[n1].p.distanceTo(R[n2].p), l2 = R[n2].p.distanceTo(R[end].p), d = goal.clone().sub(A); let L = d.length(); d.divideScalar(L); L = clamp(L, Math.abs(l1 - l2) + 0.05, (l1 + l2) * 0.998); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); pole.addScaledVector(d, -d.dot(pole)).normalize();
      const Kn = A.clone().addScaledVector(d, x).addScaledVector(pole, h), E = A.clone().addScaledVector(d, L); this.aim(n1, n2, A, Kn); this.aim(n2, end, Kn, E); if (!front) this.aim(end, foot, E, T); this.set(foot, new THREE.Quaternion().setFromAxisAngle(X, curl).multiply(R[foot].q)); l.p.copy(T);
    }
    this.root.updateMatrixWorld(true);
  }
  mouth(o = V()) { return this.b.jaw.getWorldPosition(o); }
  eye(o = V()) { return this.b.head.localToWorld(o.set(0, 0.35, 0)); }
}

// The Commander: "Centurion Heavy Assault Mech" by Lagst. Heavy mechanical walk, turret torso, aimed arms.
export class Mech extends Rig {
  constructor() {
    super(); this.root = new THREE.Group(); this.fit = new THREE.Group(); const inner = new THREE.Group(); inner.add(cast.mech.scene); inner.rotation.y = Math.PI; inner.scale.setScalar(0.81); this.fit.add(inner); this.root.add(this.fit); this.b = {}; this.rest = {};
    cast.mech.scene.traverse((o) => { if (o.isBone) this.b[o.name] = o; }); this.root.updateMatrixWorld(true); inner.updateMatrix(); this.fit.traverse((o) => o !== this.fit && o.updateMatrix());
    for (const [n, o] of Object.entries(this.b)) { const p = V(), q = new THREE.Quaternion(); o.matrixWorld.decompose(p, q, V()); this.rest[n] = { p, q, lp: o.position.clone(), lq: o.quaternion.clone() }; } this.order = Object.keys(this.b);
    this.legs = [['n17', 'n19', 'n20', 0], ['n32', 'n34', 'n35', 0.5]].map(([a, b, c, w]) => ({ a, b, c, w, home: this.rest[c].p.clone(), down: true })); this.yaw = this.lastYaw = 0; this.look = 0; this.pitch = 0; this.vel = 0; this.phase = 0; this.t = 0; this.on = 0; this.kick = 0; this.punch = 0; this.jolt = 0; this.drop = 0; this.onStep = null; this.back = false;
  }
  update(dt) {
    this.t += dt; const t = this.t, k = (r) => 1 - Math.exp(-dt * r), off = 1 - this.on; this.root.rotation.y = this.yaw; let dy = Math.atan2(Math.sin(this.yaw - this.lastYaw), Math.cos(this.yaw - this.lastYaw)); this.lastYaw = this.yaw; this.kick = lerp(this.kick, 0, k(13)); this.jolt = lerp(this.jolt, 0, k(6)); this.punch = Math.max(0, this.punch - dt / 0.62);
    const v = Math.max(Math.abs(this.vel), dt ? Math.min(0.7, Math.abs(dy / dt) * 0.4) : 0), amp = sm(0.04, 0.5, v), span = 0.92, duty = 0.6; this.phase += (this.vel < 0 ? -1 : 1) * dt * v * duty / span; const ph = this.phase * TAU;
    for (const n of this.order) { const o = this.b[n], r = this.rest[n]; o.quaternion.copy(r.lq); o.position.copy(r.lp); o.updateMatrix(); }
    const hip = this.b.n15, bob = -0.05 * amp - Math.pow(Math.abs(Math.cos(ph)), 6) * 0.055 * amp + Math.sin(t * 1.4) * 0.004 * this.on - off * 0.16, w = this.rest.n15.p.clone().add(V(Math.sin(ph) * 0.05 * amp, bob, Math.sin(this.punch * Math.PI) * 0.22)); this.inv ||= (() => { const m = new THREE.Matrix4(); for (let n = hip.parent; n && n !== this.fit; n = n.parent) m.premultiply(n.matrix); return m.invert(); })(); hip.position.copy(w.applyMatrix4(this.inv)); hip.updateMatrix(); this.turn('n15', Z, Math.sin(ph) * 0.03 * amp + this.jolt * 0.1);
    const rel = clamp(Math.atan2(Math.sin(this.look - this.yaw), Math.cos(this.look - this.yaw)), -2.2, 2.2) * this.on, ax = V(Math.cos(rel), 0, -Math.sin(rel)); this.turn('n46', Y, rel - Math.sin(ph) * 0.05 * amp); this.turn('n46', ax, off * 0.3 + this.pitch * 0.12 * this.on - this.jolt * 0.14 + Math.sin(this.punch * Math.PI) * 0.18);
    const down = off * 0.95, pit = this.pitch * this.on * 0.88; this.turn('n72', ax, down + pit - this.kick * 0.16); this.turn('n51', ax, down + pit * 0.6 + 0.1 * this.on); this.b.n73.position.multiplyScalar(1 - this.kick * 0.09); this.b.n73.updateMatrix();
    if (this.punch > 0) { const s = 1 - this.punch, a = s < 0.3 ? -sm(0, 0.3, s) * 0.5 : -0.5 + sm(0.3, 0.5, s) * 1.75 - sm(0.62, 1, s) * 1.25; this.turn('n50', ax, -a); this.turn('n51', ax, a * 0.55); }
    for (const l of this.legs) { const f = (((this.phase + l.w) % 1) + 1) % 1, T = l.home.clone(); let lift = 0, curl = 0; if (f < duty) { T.z += (0.5 - f / duty) * span * amp; if (!l.down) { l.down = true; if (amp > 0.3) this.onStep?.(this); } } else { l.down = false; const s = (f - duty) / (1 - duty), e = sm(0.05, 0.92, s); T.z += (e - 0.5) * span * amp; lift = Math.sin(Math.PI * Math.min(1, s * 1.08)) * 0.2 * amp; curl = Math.sin(Math.PI * s) * 0.24 * amp * (s < 0.5 ? 1 : -0.6); } T.y += lift;
      const A = this.wp(this.b[l.a]), R = this.rest, l1 = R[l.a].p.distanceTo(R[l.b].p), l2 = R[l.b].p.distanceTo(R[l.c].p), d = T.clone().sub(A); let L = d.length(); d.divideScalar(L); L = Math.min(L, (l1 + l2) * 0.997); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pole = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), K = A.clone().addScaledVector(d, x).addScaledVector(pole, h), E = A.clone().addScaledVector(d, L); this.aim(l.a, l.b, A, K); this.aim(l.b, l.c, K, E); this.set(l.c, new THREE.Quaternion().setFromAxisAngle(X, curl).multiply(R[l.c].q)); }
    const s = this.pilot ? 0.001 : 1; this.b.n47.scale.setScalar(s); this.b.n74.scale.setScalar(s); this.root.updateMatrixWorld(true);
  }
  muzzle(o = V()) { this.b.n73.getWorldPosition(o); const p = this.pitch * this.on; return o.add(V(Math.sin(this.look) * 0.3, -Math.sin(p) * 0.3, Math.cos(this.look) * 0.3)); }
  fist(o = V()) { return this.b.n52.getWorldPosition(o); }
  head(o = V()) { return this.b.n47.getWorldPosition(o); }
}
