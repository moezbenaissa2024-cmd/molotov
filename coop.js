// Playing with others. One browser runs the hound and the Commander; the rest follow it. Every player does their own walking, grabbing and hiding.
import * as THREE from 'three';
import * as W from './world.js';
import { prop } from './assets.js';
import { play } from './audio.js';
import { connect } from './net.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), r2 = (v) => Math.round(v * 100) / 100, num = (v, a = -400, b = 400) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : 0);
const ST = ['away', 'roam', 'sniff', 'hunt', 'search', 'cabinet', 'spot', 'chase', 'stare', 'flee', 'fight', 'stun', 'script', 'dead', 'maul'], CS = ['off', 'boot', 'follow', 'down'], POSE = ['jaw', 'crouch', 'sniff', 'rear', 'reach', 'dead'];
const hash = (t) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); }, clean = (t) => String(t ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14) || 'Player';
export function makeCoop(G, pl, scene, B, C, X) {
  const { say, shared } = X, co = { online: false, client: false, game: null, peers: new Map(), done: new Set(), epoch: 0, host: null, status: '' }, real = {}, queue = []; let net, tick = 0, hurt = 0, heard = 0, seen = 0, snap = null, fresh = 0;
  // ---------- what the others look like: a flashlight in the dark with a name over it ----------
  const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;varying float e;void main(){u=uv;vec4 v=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);e=pow(abs(dot(n,normalize(v.xyz))),1.6)*smoothstep(.5,2.2,-v.z);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec2 u;varying float e;void main(){gl_FragColor=vec4(vec3(1.,.9,.7)*.11*pow(u.y,2.6)*e,1.);}' }), cone = new THREE.CylinderGeometry(0.03, 0.62, 3.4, 26, 1, true); cone.translate(0, -1.7, 0); cone.rotateX(-Math.PI / 2);
  function avatar(name) {
    const g = new THREE.Group(), t = prop('vintage_flashlight', { h: 0.24, center: true }), s = t.userData.size || V(1, 1, 1); t.rotation.set(...(s.y > s.x && s.y > s.z ? [Math.PI / 2, 0, 0] : s.x > s.z ? [0, Math.PI / 2, 0] : [0, 0, 0])); const b = new THREE.Mesh(cone, beam), tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6, 4.4) })); b.position.z = 0.12; tip.position.z = 0.13; const aim = new THREE.Group(); aim.add(t, b, tip);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const q = c.getContext('2d'); q.font = '600 34px Spectral,Georgia,serif'; q.textAlign = 'center'; q.shadowColor = '#000'; q.shadowBlur = 8; q.fillStyle = '#f2e8d8'; q.fillText(name, 128, 42, 244); const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false })); tag.scale.set(0.9, 0.225, 1); tag.position.y = 0.62; g.add(aim, tag); scene.add(g);
    const l = W.lamp(0, 1, 0, 0xffecc8, 7, { needs: false, flick: 0, range: 6, fixture: 'none' }); l.glow.removeFromParent(); return { g, aim, b, tip, tag, l };
  }
  const drop = (id) => { const p = co.peers.get(id); if (!p) return; p.a.g.removeFromParent(); W.lamps.splice(W.lamps.indexOf(p.a.l), 1); co.peers.delete(id); if (co.game?.m.includes(id)) { co.game.m = co.game.m.filter((q) => q !== id); say(`${p.name} is gone.`, 2600); if (id === co.host) elect(); } count(); };
  const mates = () => (co.game ? [...co.peers.values()].filter((p) => p.g === co.game.g && co.game.m.includes(p.id)) : []);
  const count = () => { const n = [...co.peers.values()].filter((p) => !p.g).length; co.status = co.online ? (n ? `${n + 1} people are in this lobby.` : 'Online. Nobody else is here yet.') : ''; if (G.place === 'lobby') X.status?.(co.status); };
  co.lobbyPeers = () => [...co.peers.values()].filter((p) => !p.g).map((p) => ({ x: p.to.x, z: p.to.z, id: p.id }));
  // ---------- connection ----------
  co.join = async (code, name) => {
    co.name = clean(name); net = await connect(code, {
      state: (id, s) => { if (!s || !Array.isArray(s.p)) return; let p = co.peers.get(id); if (!p) { if (co.peers.size > 40) return; const nm = clean(s.n); p = { id, name: nm, a: avatar(nm), to: V(), pos: V(), yaw: 0, pitch: 0, eye: 1.65, vel: V(), fwd: V(0, 0, 1), cam: V(), remote: true, walk: 0 }; co.peers.set(id, p); p.pos.set(num(s.p[0]), 0, num(s.p[1])); if (!s.g && G.place === 'lobby' && !G.cine) say(`${nm} walked in.`, 2200); }
        const [x, z, yaw, pitch, eye, f, hide] = s.p; p.to.set(num(x), 0, num(z)); p.tyaw = num(yaw); p.tpitch = num(pitch, -2, 2); p.eye = num(eye, 0, 3); p.lit = !!(f & 1); p.duck = !!(f & 2); p.down = !!(f & 4); p.pilot = !!(f & 8); p.hide = hide >= 0 && G.cabs[hide] ? G.cabs[hide] : null; p.vel.set(num(s.p[7]), 0, num(s.p[8])); p.g = typeof s.g === 'string' ? s.g : null; p.c = p.pilot && Array.isArray(s.c) ? s.c.map((v) => num(v)) : null; p.at = performance.now(); count();
        if (s.w && co.game && p.g === co.game.g && co.client && num(s.w.e, 0, 1e6) >= co.epoch) { if (s.w.e > co.epoch || id !== co.host) { co.epoch = s.w.e; co.host = id; } snap = s.w; fresh = performance.now(); } else if (s.w && co.game && p.g === co.game.g && !co.client && num(s.w.e, 0, 1e6) > co.epoch) { co.epoch = s.w.e; co.host = id; follow(); } },
      msg: (id, m) => { if (m && typeof m === 'object') hear(id, m); }, leave: drop, down: () => { co.online = false; co.status = 'The connection to the others was lost.'; say(co.status, 4000); for (const id of [...co.peers.keys()]) drop(id); if (co.game) lead(); },
    }); co.id = net.id; co.online = true; count(); return net;
  };
  co.send = (m) => { if (net && co.game && co.online) net.send({ ...m, g: co.game.g }); };
  co.go = (n, ids) => { const m = [co.id, ...ids].sort(), g = hash(m.join()); net.send({ t: 'go', n, m, g }); enter(n, m, g); };
  const enter = (n, m, g) => { if (co.game || G.place !== 'lobby') return; co.game = { g, m, n }; co.host = m[0]; co.epoch = 0; co.done.clear(); X.leave(n); };
  co.start = () => { if (!co.game) return; fresh = performance.now(); if (co.host === co.id) { co.client = false; } else follow(); const k = co.game.m.indexOf(co.id); pl.pos.x += ((k % 5) - 2) * 0.62; pl.pos.z -= Math.floor(k / 5) * 0.7; };
  // ---------- things that happened ----------
  function hear(id, m) {
    if (m.t === 'go') { if (Array.isArray(m.m) && m.m.length <= 20 && m.m.includes(co.id) && m.m.includes(id) && G.place === 'lobby' && !G.cine) enter(num(m.n, 1, 10), m.m.map(String), String(m.g).slice(0, 12)); return; } if (!co.game || m.g !== co.game.g || !co.game.m.includes(id)) return; const p = co.peers.get(id);
    if (m.t === 'act') queue.push(String(m.key)); else if (m.t === 'item' && ['flare', 'trap', 'clock'].includes(m.k) && m.p) X.items().spawn(m.k, V(num(m.p.x), num(m.p.y, 0, 9), num(m.p.z)), m.v && V(num(m.v.x, -20, 20), num(m.v.y, -20, 20), num(m.v.z, -20, 20)));
    else if (m.t === 'line' && id === co.host) { play('radio'); say('Commander: ' + String(m.x).slice(0, 90), 3400); C.speak(String(m.x).slice(0, 90), 0.1, 0.92); } else if (m.t === 'maul' && m.to === co.id && id === co.host) { if (!G.M && !G.dead && !G.cine) { sync(1); G.maul(); } }
    else if (!co.client) { const r = B; if (m.t === 'hurt') r.hurt(num(m.n, 0, 400), 'gun'); else if (m.t === 'hear') r.hear(V(num(m.x), 0, num(m.z)), num(m.r, 0, 17)); else if (m.t === 'knock') { if (m.shy) r.shy = true; co.hold = 0; r.knock(V(num(m.x, -1, 1), 0, num(m.z, -1, 1)), num(m.n, 0, 200)); } else if (m.t === 'mauled') { co.hold = 0; if (r.state === 'maul') { r.farAway(); r.grace = 14; } } else if (m.t === 'fix') { m.full ? C.fix() : C.state === 'down' && C.repair(); } }
    if (p) p.at = performance.now();
  }
  for (const [key, u] of Object.entries(shared)) { const f = u.act; u.remote = f; u.act = () => { if (co.done.has(key)) return; co.done.add(key); f(); if (co.game) co.send({ t: 'act', key }); }; }
  const apply = () => { if (!queue.length || G.cine || G.M || G.dead || G.mode !== 'play') return; const k = queue.shift(), u = shared[k]; if (u && !co.done.has(k)) { co.done.add(k); u.remote(); } };
  // ---------- following someone else's hound ----------
  const local = () => G.cine || G.M;
  function follow() {
    if (co.client) return; co.client = true; for (const k of ['hurt', 'hear', 'knock', 'wake', 'reveal', 'farAway', 'scareOff', 'snare', 'stagger', 'lunge', 'place', 'go', 'update']) real[k] = B[k]; real.ch = C.hurt; C.puppet = true; B.after(null);
    B.hurt = (n) => { hurt += n; }; B.hear = (p, r) => { if (performance.now() - heard > 220) { heard = performance.now(); co.send({ t: 'hear', x: r2(p.x), z: r2(p.z), r }); } }; B.knock = (d, n) => co.send({ t: 'knock', x: r2(d.x), z: r2(d.z), n, shy: B.shy }); B.stagger = (L, v) => { hurt += 8 * L.kg; }; B.wake = B.reveal = B.scareOff = B.snare = () => 0; B.lunge = () => false; for (const k of ['farAway', 'place', 'go']) B[k] = (...a) => (local() ? real[k](...a) : 0); C.hurt = () => 0;
    B.update = (dt) => { if (G.cine && B.state === 'script') return real.update(dt); if (G.M) return; puppet(dt); };
  }
  function lead() { if (co.client) { for (const k in real) if (k !== 'ch') B[k] = real[k]; C.hurt = real.ch; co.client = false; C.puppet = false; if (snap && B.state !== 'away' && B.alive) { B.H.root.position.y = 0; B.goal.copy(B.H.root.position); B.go('roam'); B.grace = 4; } } co.epoch++; co.host = co.id; co.hold = 0; }
  function elect() { const next = [co.id, ...mates().map((p) => p.id)].sort()[0]; co.host = next; fresh = performance.now(); if (next === co.id) lead(); }
  function sync(now) { if (!snap) return; const h = snap.h, H = B.H; if (now) { H.place(num(h[0]), num(h[1]), num(h[3])); H.root.visible = true; B.alive = true; } }
  function puppet(dt) {
    if (!snap) return; const H = B.H, h = snap.h, p = H.root.position, k = 1 - Math.exp(-dt * 11), st = ST[h[5]] || 'away'; H.root.visible = !!h[12]; B.alive = st !== 'dead'; B.state = st; B.hp = num(h[6], 0, 9999); B.max = num(h[7], 1, 9999); B.quiet = num(h[13], 0, 99); B.kills = num(snap.k, 0, 99); const lead_ = Math.min(0.25, (performance.now() - fresh) / 1000), tx = num(h[0]) + Math.sin(num(h[3])) * num(h[4]) * lead_, tz = num(h[1]) + Math.cos(num(h[3])) * num(h[4]) * lead_; if (Math.hypot(tx - p.x, tz - p.z) > 4) p.set(tx, 0, tz); else { p.x = lerp(p.x, tx, k); p.z = lerp(p.z, tz, k); } p.y = 0; H.yaw += wrap(num(h[3]) - H.yaw) * k; H.vel = lerp(H.vel, num(h[4]), k); POSE.forEach((q, i) => (H.to[q] = num(h[8][i], 0, 1))); H.pose.swipeL = num(h[9], 0, 1); H.pose.swipeR = num(h[10], 0, 1); const me = snap.to === co.id, d = p.distanceTo(pl.pos); H.update(dt, st === 'chase' || st === 'spot' || st === 'stare' ? (me ? G.eyePos : null) : null);
    if (H.root.visible && st !== 'dead') { if (d < 10) G.fear = Math.max(G.fear, (1 - d / 10) * 0.6); if (st === 'chase' && me) { G.fear = Math.max(G.fear, 0.75); if ((co.voice = (co.voice || 0) - dt) < 0) { co.voice = 1.1 + Math.random() * 1.1; play(Math.random() < 0.6 ? 'snarl' : 'growl', p); } } else if (d < 13 && (co.voice = (co.voice || 0) - dt) < 0) { co.voice = 2 + Math.random(); play('breath', p); } }
  }
  function machine(s, dt, own) { // the Commander, moved by whoever drives him
    const M = C.M, p = M.root.position, k = 1 - Math.exp(-dt * 12); if (Math.hypot(s[0] - p.x, s[1] - p.z) > 3) p.set(s[0], 0, s[1]); else { p.x = lerp(p.x, s[0], k); p.z = lerp(p.z, s[1], k); } M.yaw += wrap(s[2] - M.yaw) * k; M.look += wrap(s[3] - M.look) * k; M.pitch = lerp(M.pitch, s[4], k); M.vel = lerp(M.vel, s[5], k); if (s[6] !== own.p) { if (own.p !== undefined && s[6] > own.p) M.punch = 1; own.p = s[6]; } if (s[7] !== own.f) { if (own.f !== undefined && s[7] > own.f) { const a = M.look, c = Math.cos(M.pitch), h = hurt, u = B.hurt; B.hurt = () => 0; C.fire(V(Math.sin(a) * c, -Math.sin(M.pitch), Math.cos(a) * c), 0); B.hurt = u; hurt = h; } own.f = s[7]; }
  }
  const pack = () => { const M = C.M, p = M.root.position; return [r2(p.x), r2(p.z), r2(M.yaw), r2(M.look), r2(M.pitch), r2(M.vel), C.np || 0, C.nf || 0]; }, own = {};
  C.onTalk = (t) => { if (co.game && !co.client) co.send({ t: 'line', x: t }); };
  // ---------- the hound picks someone ----------
  function pick(dt) {
    if ((co.pick = (co.pick || 0) - dt) > 0 || ['maul', 'script', 'dead'].includes(B.state)) return; co.pick = 0.4; const h = B.H.root.position, all = [...mates().filter((p) => !p.down), ...(G.dead || G.M || G.cine ? [] : [pl])]; if (!all.length) return; const cost = (p) => h.distanceTo(p.pos) + (W.sees(h, p.pos) ? 0 : 7) + (p.hide ? 5 : 0) - (p === co.prey ? (B.state === 'chase' ? 6 : 1.5) : 0); const best = all.sort((a, b) => cost(a) - cost(b))[0]; if (best !== co.prey) { co.prey = best; B.after(best === pl ? null : best); }
  }
  co.strike = (p) => { co.send({ t: 'maul', to: p.id }); B.go('maul'); co.hold = 4.2; B.H.vel = 0; play('snarl', B.H.root.position); };
  co.report = (t, d = {}) => co.send({ t, ...d });
  // ---------- every frame ----------
  co.step = (dt) => {
    if (!co.online && !co.peers.size) return; const now = performance.now(); apply();
    for (const p of co.peers.values()) { const a = p.a, k = 1 - Math.exp(-dt * 10), here = co.game ? p.g === co.game.g && G.place === 'theatre' : !p.g && G.place === 'lobby'; if (p.to.distanceTo(p.pos) > 4) p.pos.copy(p.to); const ox = p.pos.x, oz = p.pos.z; p.pos.lerp(p.to, k); p.yaw += wrap((p.tyaw || 0) - p.yaw) * k; p.pitch = lerp(p.pitch, p.tpitch || 0, k); p.fwd.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)); p.cam.set(p.pos.x, p.eye, p.pos.z); const show = here && !p.pilot && !p.hide; a.g.visible = show; const on = show && (p.lit || G.place === 'lobby') && !p.down; a.b.visible = a.tip.visible = on; a.g.position.set(p.pos.x, Math.max(0.12, p.eye - 0.42), p.pos.z); a.aim.rotation.set(-p.pitch, p.yaw + Math.PI, p.down ? 1.2 : 0, 'YXZ'); a.tag.visible = p.pos.distanceTo(pl.pos) < (G.place === 'lobby' ? 22 : 12); a.l.cut = on ? 1 : 0; let g = 0.4; while (g < 4.5 && W.openAt(p.pos.x + p.fwd.x * g, p.pos.z + p.fwd.z * g)) g += 0.4; g = Math.max(0.3, g - 0.7); a.l.x = p.pos.x + p.fwd.x * g; a.l.z = p.pos.z + p.fwd.z * g; a.l.y = Math.min(2.6, Math.max(0.35, p.eye - 0.3 + p.fwd.y * g)); p.walk += Math.hypot(p.pos.x - ox, p.pos.z - oz); if (here && p.walk > 1.5) { p.walk = 0; if (!p.hide) play('step', p.pos.clone(), { loud: p.duck ? 0.3 : 0.9, floor: 'wood' }); } }
    if (co.game && G.place === 'theatre' && G.mode === 'play') {
      if (co.client) { if (snap) { for (const k of snap.a || []) if (shared[k] && !co.done.has(k) && !queue.includes(k)) queue.push(k); const s = CS[snap.s] || 'off'; if (!pl.pilot || s === 'down') { if (s !== C.state) { if (s === 'down') { C.alive = false; C.state = 'down'; if (pl.pilot) C.leave(); play('powerdown', C.M.root.position); say('The Commander has shut down. You can repair him.', 4200); } else { if (C.state === 'down') play('boot', C.M.root.position); C.state = s; C.alive = s !== 'off'; } } } C.hp = num(snap.m, 0, 1000); if (!pl.pilot && Array.isArray(snap.c)) machine(snap.c.map((v) => num(v)), dt, own); } if (now - fresh > 7000) { const h = co.host; co.game.m = co.game.m.filter((q) => q !== h || co.peers.get(h)?.at > now - 3000); elect(); if (co.client) fresh = now; } }
      else { pick(dt); if (co.hold > 0 && (co.hold -= dt) <= 0 && B.state === 'maul') { B.farAway(); B.grace = 12; } const d = mates().find((p) => p.pilot && p.c); C.puppet = !!d; if (d && C.state !== 'off') machine(d.c, dt, own); }
      C.busy = !pl.pilot && mates().some((p) => p.pilot);
    }
    if ((tick -= dt) > 0 || !net) return; tick = 0.085; const f = (G.light && G.hasLight && G.battery > 0 ? 1 : 0) | (pl.duck ? 2 : 0) | (G.dead || G.M ? 4 : 0) | (pl.pilot ? 8 : 0), s = { n: co.name, g: G.place === 'theatre' || co.game ? co.game?.g || 'solo' + co.id : null, p: [r2(pl.pos.x), r2(pl.pos.z), r2(wrap(X.yaw())), r2(X.pitch()), r2(pl.eye), f, pl.hide ? G.cabs.indexOf(pl.hide) : -1, r2(pl.vel.x), r2(pl.vel.z)] };
    if (co.game && G.place === 'theatre') { if (pl.pilot) s.c = pack(); if (hurt > 0) { if (co.client) co.send({ t: 'hurt', n: Math.round(hurt) }); hurt = 0; } if (!co.client) { const H = B.H, p = H.root.position; s.w = { e: co.epoch, h: [r2(p.x), r2(p.z), 0, r2(wrap(H.yaw)), r2(H.vel), Math.max(0, ST.indexOf(B.state)), Math.round(B.hp), B.max, POSE.map((q) => r2(H.to[q])), r2(H.pose.swipeL), r2(H.pose.swipeR), 0, H.root.visible ? 1 : 0, r2(Math.min(99, B.quiet))], c: pack(), s: Math.max(0, CS.indexOf(C.state)), m: Math.round(C.hp), a: [...co.done], k: B.kills, to: co.prey?.id || co.id }; } }
    net.state(s);
  };
  co.handOver = () => { if (co.game && !co.client && mates().length) { const next = mates().map((p) => p.id).sort()[0]; co.epoch++; follow(); co.host = next; net.send({ t: 'lead', g: co.game.g, to: next, e: co.epoch }); } };
  const hear0 = hear; hear = (id, m) => { if (m.t === 'lead' && co.game && m.g === co.game.g && id === co.host && m.to === co.id) { co.epoch = num(m.e, 0, 1e6); lead(); return; } hear0(id, m); };
  Object.defineProperty(co, 'debug', { get: () => ({ snap, queue, real }) }); return co;
}
