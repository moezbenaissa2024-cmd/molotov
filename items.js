// The shop's stock, what you carry, and what each thing does to the hound.
import * as THREE from 'three';
import * as W from './world.js';
import { mats, prop } from './assets.js';
import { play } from './audio.js';
import { burst } from './fx.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
// Everything is free for now. Give an item a price here when there is money in the game.
export const STOCK = [
  { k: 'lamp', name: 'Better flashlight', info: 'The battery lasts three times longer.', max: 1, passive: true, price: 0 },
  { k: 'shield', name: 'Shield', info: 'Stops one attack, then it breaks.', max: 1, passive: true, price: 0 },
  { k: 'flare', name: 'Flare', info: 'Throw it. The hound runs from the fire.', max: 3, price: 0 },
  { k: 'trap', name: 'Steel trap', info: 'Set it on the floor. It holds the hound for six seconds.', max: 2, price: 0 },
  { k: 'clock', name: 'Alarm clock', info: 'Set it down and walk away. The hound follows the ringing.', max: 2, price: 0 },
  { k: 'bar', name: 'Crowbar', info: 'Swing it when the hound is close. Good for three hits.', max: 1, uses: 3, price: 0 },
  { k: 'kit', name: 'Adrenaline', info: 'Run for twelve seconds without losing breath.', max: 2, price: 0 },
  { k: 'tools', name: 'Toolbox', info: 'Repairs the Commander on the spot.', max: 1, price: 0 },
];
const metal = (c, r = 0.45) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.9, roughness: r, map: mats.rust.map, normalMap: mats.rust.normalMap });
function flareModel() {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#8f1d12'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#d9cbb0'; x.fillRect(0, 40, 256, 44); x.fillStyle = '#2a1a12'; x.font = '700 24px Georgia'; x.fillText('SIGNAL FLARE  15 MIN', 8, 70); for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(30,12,6,${rnd(0, 0.3)})`; x.fillRect(rnd(0, 256), rnd(0, 128), rnd(1, 20), rnd(1, 3)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.22, 20), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })), k = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.035, 20), new THREE.MeshStandardMaterial({ color: 0x201a16, roughness: 0.6 })); k.position.y = 0.115; g.add(b, k); g.traverse((o) => (o.castShadow = true)); return g;
}
function trapModel() { // two toothed jaws on a sprung plate
  const g = new THREE.Group(), m = metal(0x8d8078), jaw = (s) => { const j = new THREE.Group(), a = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.011, 8, 30, Math.PI), m); j.add(a); for (let i = 1; i < 11; i++) { const t = (i / 11) * Math.PI, c = new THREE.Mesh(new THREE.ConeGeometry(0.0105, 0.05, 6), m); c.position.set(Math.cos(t) * 0.2, Math.sin(t) * 0.2, 0.024); c.rotation.x = Math.PI / 2; j.add(c); } j.rotation.x = s * 1.42; g.add(j); return j; };
  g.jaws = [jaw(1), jaw(-1)]; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.008, 24), m); p.position.y = 0.016; const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.035), m); b.position.y = 0.006; g.add(p, b); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 20), m); q.rotation.x = Math.PI / 2; q.scale.set(1.5, 1, 1); q.position.set(s * 0.265, 0.02, 0); g.add(q); } g.traverse((o) => (o.castShadow = o.receiveShadow = true)); return g;
}
export function model(k) {
  if (k === 'flare') return flareModel(); if (k === 'trap') return trapModel();
  const [n, o] = { lamp: ['signal_flashlight', { h: 0.2 }], shield: ['kite_shield', { h: 1.0 }], clock: ['alarm_clock_01', { h: 0.16 }], bar: ['crowbar_01', { h: 0.6 }], kit: ['medical_box', { w: 0.34 }], tools: ['metal_toolbox', { w: 0.42 }] }[k]; return prop(n, o);
}
export function makeItems(G, pl, scene, B, C, say, aim) {
  const I = { live: [], boost: 0, swing: 0 }, have = (G.inv = Object.fromEntries(STOCK.map((s) => [s.k, 0]))), active = STOCK.filter((s) => !s.passive);
  const glow = [0, 1].map(() => { const l = new THREE.PointLight(0xff3a18, 0, 11, 1.5); scene.add(l); return l; }), bar = document.getElementById('bar');
  I.count = () => STOCK.reduce((n, s) => n + (have[s.k] ? 1 : 0), 0);
  I.take = (s) => { const full = s.uses || s.max; if (have[s.k] >= full) { say(`You cannot carry more of those.`, 1800); return false; } have[s.k] = s.uses || have[s.k] + 1; play('pick'); say(`${s.name}. ${s.info}`, 4600); I.draw(); return true; };
  I.draw = () => { if (!bar) return; bar.textContent = ''; for (const s of STOCK) { if (!have[s.k]) continue; const b = document.createElement('button'), i = active.indexOf(s); b.className = 'it'; const n = document.createElement('b'); n.textContent = i < 0 ? '' : i + 1; const t = document.createElement('span'); t.textContent = s.name + (have[s.k] > 1 ? ` ×${have[s.k]}` : ''); const im = document.createElement('img'); im.alt = ''; if (I.pics) im.src = I.pics[s.k]; b.append(im, n, t); if (i < 0) b.disabled = true; else b.onpointerdown = (e) => { e.stopPropagation(); I.use(i); }; bar.append(b); } };
  // `spawn` also runs on the other players' screens, so everyone sees the same flare.
  I.spawn = (k, p, v) => { const o = model(k), at = V(p.x, p.y, p.z); o.position.copy(at); scene.add(o); const q = { k, o, p: at, v: v ? V(v.x, v.y, v.z) : V(), t: 0 }; if (k === 'flare') { play('flare', at); q.tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 2.4, 1.1), fog: false })); q.tip.position.y = 0.14; o.add(q.tip); } else play(k === 'trap' ? 'snap' : 'grab', at); I.live.push(q); return q; };
  I.use = (i) => {
    const s = active[i]; if (!s || !have[s.k] || G.mode !== 'play' || G.cine || G.M) return; if (G.place === 'lobby') { say('Save it. You will need it in there.', 2200); return; } if (pl.pilot || pl.hide) return;
    const f = aim(), foot = V(pl.pos.x - Math.sin(pl.yaw) * 0.9, 0, pl.pos.z - Math.cos(pl.yaw) * 0.9); if (!W.openAt(foot.x, foot.z)) foot.set(pl.pos.x, 0, pl.pos.z); let p, v;
    if (s.k === 'flare') { p = f.pos.clone().addScaledVector(f.dir, 0.4); v = f.dir.clone().multiplyScalar(8.5).add(V(0, 2.4, 0)); } else if (s.k === 'trap' || s.k === 'clock') { p = foot; p.y = W.supportY(foot.x, foot.z, 1.2); }
    else if (s.k === 'bar') { I.swing = 1; play('servo'); const h = B.H.root.position, d = h.clone().sub(pl.pos).setY(0), l = d.length(); if (!(B.alive && B.H.root.visible && l < 3.1 && f.dir.dot(d.clone().normalize()) > 0.5)) { play('run', pl.pos); return; } play('clang', h); play('punch'); burst(B.H.eye(), 26, 0); G.shake = 0.7; B.shy = true; B.knock(d.normalize(), 110); }
    else if (s.k === 'kit') { I.boost = 12; G.stamina = 1; pl.winded = false; play('heart', null, { k: 1.4 }); say('Your heart kicks like an engine. Run.', 2400); }
    else if (s.k === 'tools') { if (C.state === 'off' || C.M.root.position.distanceTo(pl.pos) > 3.4) { say(C.state === 'off' ? 'Nothing to repair yet.' : 'Stand next to the Commander to repair him.', 2600); return; } if (G.co?.client) G.co.report('fix', { full: 1 }); else C.fix(); }
    have[s.k]--; I.draw(); if (p) { I.spawn(s.k, p, v); G.co?.send({ t: 'item', k: s.k, p, v }); }
  };
  I.full = (s) => have[s.k] >= (s.uses || s.max);
  I.any = () => { const i = active.findIndex((s) => have[s.k]); if (i >= 0) I.use(i); };
  I.step = (dt) => {
    I.boost = Math.max(0, I.boost - dt); I.swing = Math.max(0, I.swing - dt * 2.2); let gi = 0; const hp = B.H.root.position, there = B.alive && B.H.root.visible, boss = !G.co?.client;
    for (const q of I.live) {
      q.t += dt;
      if (q.k === 'flare') {
        if (q.v.lengthSq() > 0.02) { q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.03) { q.p.y = 0.03; q.v.y = q.v.y < -1 ? -q.v.y * 0.35 : 0; q.v.x *= 0.7; q.v.z *= 0.7; } const b = q.p.clone(); W.collide(b, 0.06, q.p.y - 0.3); if (Math.abs(b.x - q.p.x) > 0.001) q.v.x *= -0.4; if (Math.abs(b.z - q.p.z) > 0.001) q.v.z *= -0.4; q.p.x = b.x; q.p.z = b.z; q.o.rotation.x += q.v.length() * dt * 2; q.o.rotation.z = 1.5; q.o.position.copy(q.p); }
        const k = Math.min(1, q.t * 4) * THREE.MathUtils.smoothstep(12 - q.t, 0, 1.5), tip = q.tip.getWorldPosition(V()); if (gi < 2) { const l = glow[gi++]; l.position.copy(tip).setY(tip.y + 0.12); l.intensity = k * (G.calm ? 26 : rnd(18, 34)); } if (Math.random() < dt * 26) burst(tip, 1, 1); if (Math.random() < dt * 9) burst(tip, 1, 2); q.tip.scale.setScalar(k * rnd(0.8, 1.3) + 0.01);
        if (boss && there && q.t < 11 && hp.distanceTo(q.p) < 6.5 && W.sees(hp, q.p)) B.scareOff(); if (q.t > 12) q.gone = true;
      } else if (q.k === 'trap') {
        const [a, b] = q.o.jaws, s = q.shut ? Math.min(1, (q.t - q.shut) * 16) : 0; a.rotation.x = 1.42 * (1 - s); b.rotation.x = -1.42 * (1 - s); if (!q.shut && there && hp.distanceTo(q.p) < 0.95 && !['maul', 'script', 'dead', 'away'].includes(B.state)) { q.shut = q.t; play('snap', q.p); burst(q.p.clone().setY(0.2), 24, 0); burst(q.p.clone().setY(0.15), 8, 1); if (boss) B.snare(q.p); } if (q.shut && q.t - q.shut > 6.4) q.gone = true;
      } else if (q.k === 'clock') { if (q.t > 3 && q.t < 13 && (q.ring = (q.ring || 0) - dt) < 0) { q.ring = 0.95; play('alarm', q.p); if (boss) B.hear(q.p, 60); } q.o.rotation.z = q.t > 3 && q.t < 13 ? Math.sin(q.t * 70) * 0.05 : 0; if (q.t > 15) q.gone = true; }
      if (q.gone) q.o.removeFromParent();
    }
    I.live = I.live.filter((q) => !q.gone); for (; gi < 2; gi++) glow[gi].intensity = 0;
  };
  return I;
}
