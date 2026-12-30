// Rigid bodies for everything that can be carried, thrown or knocked over (cannon-es).
import * as THREE from 'three';
import * as K from './lib/cannon-es.js';
import * as W from './world.js';
import { play } from './audio.js';
const C = W.C, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
export const world = new K.World({ gravity: new K.Vec3(0, -11.5, 0), allowSleep: true });
world.broadphase = new K.SAPBroadphase(world); world.solver.iterations = 8; world.defaultContactMaterial.friction = 0.5; world.defaultContactMaterial.restitution = 0.2;
const WALL = 1, PROP = 2, BODY = 4, doors = {}; let me, beast, noise = () => {}, struck = () => {};
const box = (x0, x1, y0, y1, z0, z1) => { const b = new K.Body({ type: K.Body.STATIC, collisionFilterGroup: WALL, collisionFilterMask: PROP }); b.addShape(new K.Box(new K.Vec3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2))); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); world.addBody(b); return b; };
const ghost = (spots) => { const b = new K.Body({ type: K.Body.KINEMATIC, collisionFilterGroup: BODY, collisionFilterMask: PROP }); for (const [r, x, y, z] of spots) b.addShape(new K.Sphere(r), new K.Vec3(x, y, z)); b.position.set(0, -20, 0); b.allowSleep = false; world.addBody(b); return b; };
export function initPhysics(onNoise, onStruck) {
  noise = onNoise; struck = onStruck; box(-2, W.GW * C + 2, -2, 0, -2, W.GH * C + 2);
  for (let z = 0; z < W.GH; z++) for (let x = 0; x < W.GW; x++) { if (W.openCell(x, z)) continue; let near = false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) near ||= !!W.grid[z + a]?.[x + b]; if (!near) continue; const k = x + ',' + z; if (W.locked.has(k)) { doors[k] = box(x * C, x * C + C, 0, 5, z * C, z * C + C); continue; } let e = x; while (e + 1 < W.GW && !W.openCell(e + 1, z) && !W.locked.has(e + 1 + ',' + z)) e++; box(x * C, e * C + C, 0, 9, z * C, z * C + C); x = e; }
  const out = new Set(); for (const k of W.annex.keys()) { const [x, z] = k.split(',').map(Number); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (!W.annex.has(x + a + ',' + (z + b))) out.add(x + a + ',' + (z + b)); }
  for (const k of out) { const [x, z] = k.split(',').map(Number); box(x * C, x * C + C, 0, 9, z * C, z * C + C); } if (out.size) box(98, 206, -2, 0, -4, 34);
  for (const s of W.solids) addSolid(s);
  for (const L of W.loose) {
    const q = L.o.quaternion.clone(); L.o.quaternion.identity(); L.o.updateMatrixWorld(true); const b3 = new THREE.Box3().setFromObject(L.o), s = b3.getSize(V()), c = b3.getCenter(V()).sub(L.o.position); L.o.quaternion.copy(q); L.off = c;
    L.kg = clamp(s.x * s.y * s.z * 55, 0.5, 9) * L.mass; const b = (L.body = new K.Body({ mass: L.kg, collisionFilterGroup: PROP, collisionFilterMask: WALL | PROP | BODY, linearDamping: 0.06, angularDamping: 0.12, sleepSpeedLimit: 0.22, sleepTimeLimit: 0.45 })); b.addShape(new K.Box(new K.Vec3(Math.max(0.03, s.x * 0.48), Math.max(0.03, s.y * 0.49), Math.max(0.03, s.z * 0.48))), new K.Vec3(c.x, c.y, c.z)); b.position.set(L.o.position.x, L.o.position.y + 0.01, L.o.position.z); b.quaternion.set(q.x, q.y, q.z, q.w); world.addBody(b); b.sleep(); L.next = 0; Object.defineProperty(L, 'rest', { get: () => b.sleepState === 2 });
    b.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v < 1.1 || world.time < L.next) return; L.next = world.time + 0.09; play('hit', L.o.position, { kind: L.sound, force: v / 7 }); if (e.body === beast) { if (L.thrown && v > 3) struck(L, v); return; } if (e.body !== me) noise(L.o.position, Math.min(17, 4 + v * 2 * Math.sqrt(L.kg / 2))); });
  }
  me = ghost([[0.32, 0, 0.33, 0], [0.32, 0, 0.95, 0]]); beast = ghost([[0.5, 0, 0.55, 0], [0.5, 0, 0.65, 0.8], [0.4, 0, 0.8, -0.8]]);
}
export function addSolid(s) { if (s.h > 0.08) s.body = box(s.x0, s.x1, 0, s.h, s.z0, s.z1); }
export function openDoor(k) { W.locked.delete(k); if (doors[k]) world.removeBody(doors[k]); }
const follow = (b, p, yaw, dt) => { if (p.distanceTo(b.position) > 2) { b.position.set(p.x, p.y, p.z); b.velocity.set(0, 0, 0); } else b.velocity.set((p.x - b.position.x) / dt, (p.y - b.position.y) / dt, (p.z - b.position.z) / dt); b.quaternion.setFromEuler(0, yaw, 0); };
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
export function stepPhysics(dt, pl, hound, to) {
  follow(me, pl.pos, 0, dt); if (hound) follow(beast, hound.root.position, hound.yaw, dt);
  const h = pl.held; if (h) { const b = h.body; b.wakeUp(); const d = to.clone().sub(b.position), l = d.length(); if (l > 2.2 && pl.heldT > 0.5) release(pl); else { d.multiplyScalar(Math.min(15, 11 / Math.max(0.01, l))); b.velocity.set(d.x, d.y, d.z); b.angularVelocity.scale(0.6, b.angularVelocity); q1.copy(b.quaternion).slerp(q2.setFromEuler(e1.set(0, pl.yaw, 0)), 1 - Math.exp(-dt * 6)); b.quaternion.set(q1.x, q1.y, q1.z, q1.w); } pl.heldT += dt; }
  world.step(1 / 60, dt, 4);
  for (const L of W.loose) { const b = L.body; if (!b || (b.sleepState === 2 && !L.moved)) continue; L.moved = b.sleepState !== 2; if (b.position.y < -1) { b.position.y = 1; b.velocity.set(0, 0, 0); } L.o.position.copy(h === L ? b.position : b.interpolatedPosition); L.o.quaternion.copy(h === L ? b.quaternion : b.interpolatedQuaternion); if (b.velocity.lengthSquared() < 1) L.thrown = false; }
}
export function grab(pl, L) { pl.held = L; pl.heldT = 0; L.body.wakeUp(); L.body.collisionFilterMask = WALL | PROP; L.moved = true; }
export function release(pl, vel) { const L = pl.held; if (!L) return; pl.held = null; const b = L.body; b.wakeUp(); setTimeout(() => (b.collisionFilterMask = WALL | PROP | BODY), vel ? 160 : 500); if (vel) { L.thrown = true; b.velocity.set(vel.x, vel.y, vel.z); b.angularVelocity.set(Math.random() * 12 - 6, Math.random() * 8 - 4, Math.random() * 12 - 6); } else b.velocity.scale(0.2, b.velocity); }
export function shove(p, power, r = 2.4) { for (const L of W.loose) { if (!L.body) continue; const d = L.o.position.clone().sub(p), l = d.length(); if (l > r) continue; L.body.wakeUp(); L.moved = true; d.setY(0.5).normalize().multiplyScalar(power * (1 - l / r) * 2); L.body.velocity.set(d.x, d.y, d.z); L.body.angularVelocity.set(Math.random() * 10 - 5, Math.random() * 6 - 3, Math.random() * 10 - 5); } }
