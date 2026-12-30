// The Molotov Theatre: grid layout, walls, props, lamps, collisions and loose objects.
import * as THREE from 'three';
import { mats, prop } from './assets.js';
const lerp = (a, b, t) => a + (b - a) * t;

export const C = 2, GW = 28, GH = 27;
export const ROOMS = {
  boiler:     { r: [1, 1, 7, 5],    h: 3.6, wall: 'brick',     floor: 'concrete',  ceil: 'concrete', label: 'Boiler room' },
  workshop:   { r: [10, 1, 7, 5],   h: 3.6, wall: 'plaster',   floor: 'concrete',  ceil: 'concrete', label: 'Workshop' },
  dressing:   { r: [19, 1, 8, 5],   h: 3.0, wall: 'wallpaper', floor: 'carpet',    ceil: 'plaster',  label: 'Dressing room' },
  backhall:   { r: [1, 7, 26, 1],   h: 2.9, wall: 'peeling',   floor: 'tilefloor', ceil: 'plaster',  label: 'Backstage corridor' },
  westhall:   { r: [1, 8, 1, 12],   h: 2.9, wall: 'peeling',   floor: 'tilefloor', ceil: 'plaster',  label: 'West corridor' },
  easthall:   { r: [26, 8, 1, 12],  h: 2.9, wall: 'wallpaper', floor: 'carpet',    ceil: 'plaster',  label: 'East corridor' },
  stage:      { r: [8, 9, 12, 3],   h: 8,   wall: 'brick',     floor: 'wood',      ceil: 'concrete', label: 'Stage' },
  auditorium: { r: [8, 12, 12, 7],  h: 8,   wall: 'wallpaper', floor: 'carpet',    ceil: 'plaster',  label: 'Auditorium' },
  props:      { r: [3, 9, 4, 5],    h: 3.2, wall: 'plaster',   floor: 'wood',      ceil: 'concrete', label: 'Props store' },
  kitchen:    { r: [3, 15, 4, 4],   h: 3.0, wall: 'tilewall',  floor: 'dirtytiles', ceil: 'plaster', label: 'Kitchen' },
  nursery:    { r: [21, 9, 4, 5],   h: 3.0, wall: 'peeling',   floor: 'wood',      ceil: 'plaster',  label: 'Nursery' },
  office:     { r: [21, 15, 4, 4],  h: 3.0, wall: 'wallpaper', floor: 'wood',      ceil: 'plaster',  label: 'Office' },
  fronthall:  { r: [1, 20, 26, 1],  h: 3.2, wall: 'wallpaper', floor: 'carpet',    ceil: 'plaster',  label: 'Front corridor' },
  lobby:      { r: [8, 22, 12, 4],  h: 4.6, wall: 'wallpaper', floor: 'tilefloor', ceil: 'plaster',  label: 'Lobby' },
  ticket:     { r: [3, 22, 4, 4],   h: 3.0, wall: 'wallpaper', floor: 'wood',      ceil: 'plaster',  label: 'Ticket office' },
};
const DOORS = [[4, 6], [13, 6, 'shutter'], [23, 6, 'dressing'], [9, 8], [18, 8], [2, 11], [2, 17], [7, 13], [20, 13], [25, 11], [25, 17], [13, 19], [14, 19], [13, 21], [14, 21], [4, 21], [7, 24], [5, 14, 'breach'], [23, 14, 'breach']];
const TILE = { wallpaper: 2.6, brick: 2, plaster: 3, peeling: 2.6, tilewall: 1.6, concrete: 3, wood: 2.4, carpet: 2, tilefloor: 2, dirtytiles: 1.8, velvet: 1.6 };

export const grid = Array.from({ length: GH }, () => Array(GW).fill(null));
export const locked = new Set();
export const solids = [], loose = [], lamps = [], interact = [], doorsAt = {};
export let group = new THREE.Group();
export const theatre = group, lobby = new THREE.Group(); lobby.visible = false;
export const annex = new Map(), HALLS = {}; // the lobby: the same two-metre grid, far to the east of the theatre
export function inside(g, f) { const o = group; group = g; try { return f(); } finally { group = o; } }
export const cellAt = (cx, cz) => (cx >= 40 ? annex.get(cx + ',' + cz) : grid[cz]?.[cx]) || null;
const rnd = (a, b) => a + Math.random() * (b - a);
const key = (x, z) => x + ',' + z;

export const cellOf = (x, z) => [Math.floor(x / C), Math.floor(z / C)];
export const openCell = (cx, cz) => cx >= 40 ? annex.has(cx + ',' + cz) : cx >= 0 && cz >= 0 && cx < GW && cz < GH && !!grid[cz][cx] && !locked.has(key(cx, cz));
export const openAt = (x, z) => openCell(Math.floor(x / C), Math.floor(z / C));
export function roomAt(x, z) { const [a, b] = cellOf(x, z); return cellAt(a, b)?.name || null; }
export function sees(a, b) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) if (!openAt(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
  return true;
}
// Pushes a circle out of walls and furniture.
export function collide(p, r, feet = 0) {
  for (let k = 0; k < 3; k++) {
    const [cx, cz] = cellOf(p.x, p.z);
    for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) if (!openCell(x, z)) push(p, r, x * C, x * C + C, z * C, z * C + C);
    for (const s of solids) if (s.h > feet + 0.35 && !s.off) push(p, r, s.x0, s.x1, s.z0, s.z1);
  }
}
function push(p, r, x0, x1, z0, z1) {
  const nx = Math.max(x0, Math.min(p.x, x1)), nz = Math.max(z0, Math.min(p.z, z1)), dx = p.x - nx, dz = p.z - nz, d = dx * dx + dz * dz;
  if (d >= r * r) return;
  if (d > 1e-8) { const l = Math.sqrt(d); p.x = nx + dx / l * r; p.z = nz + dz / l * r; return; }
  const o = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z], m = Math.min(...o), i = o.indexOf(m);
  if (i === 0) p.x = x0 - r; else if (i === 1) p.x = x1 + r; else if (i === 2) p.z = z0 - r; else p.z = z1 + r;
}
export function supportY(x, z, y) { let h = 0; for (const s of solids) if (!s.off && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.top <= y + 0.12) h = Math.max(h, s.top); return h; }

// ---------- shell ----------
const bufs = {};
function quad(mat, a, b, c, d, n, uv, col) {
  const B = bufs[mat] || (bufs[mat] = { p: [], n: [], u: [], c: [], i: [] }), o = B.p.length / 3;
  [a, b, c, d].forEach((v, k) => { B.p.push(...v); B.n.push(...n); B.u.push(...uv[k]); const g = col[k]; B.c.push(g, g, g); });
  B.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
function wall(mat, ax, az, bx, bz, y0, y1, n, top) {
  const K = 4; for (let k = 0; k < K; k++) strip(mat, ax + (bx - ax) * k / K, az + (bz - az) * k / K, ax + (bx - ax) * (k + 1) / K, az + (bz - az) * (k + 1) / K, y0, y1, n, top);
}
function strip(mat, ax, az, bx, bz, y0, y1, n, top) {
  const t = TILE[mat], L = Math.hypot(bx - ax, bz - az), u0 = (Math.abs(n[0]) ? az : ax) / t, s = ((Math.abs(n[0]) ? bz - az : bx - ax) >= 0 ? 1 : -1);
  const cuts = [[y0, 1]]; if (y0 < 0.01) { cuts[0][1] = 0.4; if (y1 > 0.7) cuts.push([0.7, 1]); } if (y1 - y0 > 1.8) cuts.push([y1 - 0.7, 1]); cuts.push([y1, top ? 0.45 : 0.9]);
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, ca] = cuts[i], [b, cb] = cuts[i + 1], u1 = u0 + s * L / t;
    quad(mat, [ax, a, az], [bx, a, bz], [bx, b, bz], [ax, b, az], n, [[u0, a / t], [u1, a / t], [u1, b / t], [u0, b / t]], [ca, ca, cb, cb]);
  }
}
const boxes = {};
function box(mat, x, y, z, w, h, d) { (boxes[mat] || (boxes[mat] = [])).push([x, y, z, w, h, d]); }

function buildShell() {
  for (const [name, R] of Object.entries(ROOMS)) { R.name = name; const [x, z, w, h] = R.r; for (let j = z; j < z + h; j++) for (let i = x; i < x + w; i++) grid[j][i] = { ...R }; }
  for (const [x, z, lock] of DOORS) { grid[z][x] = { name: 'door', h: 2.45, wall: 'plaster', floor: 'wood', ceil: 'wood', door: true, breach: lock === 'breach' }; if (lock === 'breach') { grid[z][x].wall = 'brick'; grid[z][x].floor = 'concrete'; grid[z][x].ceil = 'concrete'; } else if (lock) { locked.add(key(x, z)); doorsAt[lock] = [x, z]; } }
  const all = []; for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) if (grid[z][x]) all.push([x, z]); raise(all);
}
export function raise(cells) { // floors, ceilings, walls and door frames for a list of cells
  const N = [[0, -1], [1, 0], [0, 1], [-1, 0]]; for (const k in bufs) delete bufs[k]; for (const k in boxes) delete boxes[k];
  for (const [x, z] of cells) {
    const c = cellAt(x, z);
    const x0 = x * C, x1 = x0 + C, z0 = z * C, z1 = z0 + C, uv = (t) => [[x0 / t, z1 / t], [x1 / t, z1 / t], [x1 / t, z0 / t], [x0 / t, z0 / t]], ao = (i, j) => (N.some(([a, b]) => (a === i || b === j) && !cellAt(x + a, z + b)) ? 0.5 : 1);
    quad(c.floor, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], uv(TILE[c.floor]), [ao(-1, 1), ao(1, 1), ao(1, -1), ao(-1, -1)]);
    quad(c.ceil, [x0, c.h, z0], [x1, c.h, z0], [x1, c.h, z1], [x0, c.h, z1], [0, -1, 0], uv(TILE[c.ceil]).reverse(), [0.6, 0.6, 0.6, 0.6]);
    for (const [dx, dz] of N) {
      const o = cellAt(x + dx, z + dz);
      if (o && o.h >= c.h) continue;
      const y0 = o ? o.h : 0, n = [-dx, 0, -dz];
      const [ax, az, bx, bz] = dz === -1 ? [x0, z0, x1, z0] : dz === 1 ? [x1, z1, x0, z1] : dx === 1 ? [x1, z0, x1, z1] : [x0, z1, x0, z0];
      wall(c.wall, ax, az, bx, bz, y0, c.h, n, true);
      if (!o && !c.door) {
        const mx = (ax + bx) / 2 - dx * 0.02, mz = (az + bz) / 2 - dz * 0.02, sx = dx ? 0.05 : C, sz = dz ? 0.05 : C;
        box('trim', mx, 0.09, mz, sx, 0.18, sz);
        if (c.wall === 'wallpaper') { box('trim', mx, 1.02, mz, sx, 0.07, sz); box('trim', mx, c.h - 0.06, mz, sx * (dx ? 2 : 1), 0.12, sz * (dz ? 2 : 1)); }
      }
      if (o?.door && !o.breach) { // frame around the opening
        const px = (ax + bx) / 2 - dx * 0.03, pz = (az + bz) / 2 - dz * 0.03;
        for (const s of [-1, 1]) { const wide = cellAt(x + dx + (dz ? s : 0), z + dz + (dx ? s : 0))?.door; if (!wide) box('trim', px + (dz ? s * 0.96 : 0), 1.22, pz + (dx ? s * 0.96 : 0), dx ? 0.12 : 0.16, 2.45, dz ? 0.12 : 0.16); }
        box('trim', px, 2.5, pz, dx ? 0.14 : C, 0.18, dz ? 0.14 : C);
      }
    }
  }
  for (const [m, B] of Object.entries(bufs)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setIndex(B.i);
    const mt = mats[m].clone(); mt.vertexColors = true; mt.color.setScalar(m === 'wallpaper' ? 0.62 : 0.78); mt.side = THREE.DoubleSide; const o = new THREE.Mesh(g, mt); o.receiveShadow = o.castShadow = true; group.add(o);
  }
  const trim = mats.wood.clone(); trim.color.set(0x4a3322);
  const M = { trim, iron: new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.6, metalness: 0.8 }), rust: mats.rust };
  for (const [m, L] of Object.entries(boxes)) {
    const I = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M[m], L.length), t = new THREE.Matrix4();
    L.forEach(([x, y, z, w, h, d], i) => I.setMatrixAt(i, t.makeScale(w, h, d).setPosition(x, y, z))); I.receiveShadow = true; I.frustumCulled = false; group.add(I);
  }
}

// ---------- props ----------
export function put(name, opt, x, z, rot = 0, { y = 0, solid = true, pad = 0, tilt } = {}) {
  const o = prop(name, opt); o.position.set(x, y, z); o.rotation.y = rot; if (tilt) o.rotation.set(tilt[0], rot, tilt[1]);
  group.add(o); o.updateMatrixWorld(true);
  if (solid) { const b = new THREE.Box3().setFromObject(o); const s = { x0: b.min.x - pad, x1: b.max.x + pad, z0: b.min.z - pad, z1: b.max.z + pad, h: b.max.y, top: b.max.y }; solids.push(s); o.userData.solid = s; }
  return o;
}
// Loose object: can be picked up, carried and thrown.
export function drop(name, opt, x, z, rot = 0, { y, sound = 'wood', mass = 1 } = {}) {
  const o = name.isObject3D ? name : prop(name, { ...opt, center: true }); group.add(o); o.rotation.y = rot; o.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  const L = { o, half: s.y / 2, r: Math.max(s.x, s.z) / 2, vel: new THREE.Vector3(), spin: new THREE.Vector3(), rest: true, sound, mass };
  o.position.set(x, (y ?? supportY(x, z, 9)) + L.half, z); loose.push(L); return L;
}
export function lamp(x, y, z, color, power, { needs = true, flick = 0.3, range = 9, fixture = 'caged' } = {}) {
  const l = { x, y, z, color: new THREE.Color(color), power, needs, flick, range, dead: 0, level: 0, t: rnd(0, 99) };
  l.glow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0 })); l.glow.position.set(x, y, z); group.add(l.glow); lamps.push(l);
  if (fixture === 'caged') { const h = (ROOMS[roomAt(x, z)] || HALLS[roomAt(x, z)])?.h ?? 2.9, f = prop('caged_hanging_light', { w: 0.9, center: true }); f.position.set(x, y + 0.24, z); group.add(f); if (h - y > 0.6) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, h - y - 0.4, 5), mats.rust); w.position.set(x, (h + y) / 2 + 0.2, z); group.add(w); } l.glow.scale.set(6, 0.5, 1.2); l.glow.position.y += 0.02; }
  return l;
}

export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export function decal(tex, w, h, x, y, z, rotY, floor) {
  if (!floor && !onWall(x, y, z, rotY, w * 0.96, h * 0.96)) audit.push(['decal', x, y, z, +rotY.toFixed(2), w, h]);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: floor ? 0.3 : 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, y, z); if (floor) { m.rotation.x = -Math.PI / 2; m.rotation.z = rotY; } else m.rotation.y = rotY; m.receiveShadow = true; group.add(m); return m;
}
const scrawl = (text, color = '#5a0806') => canvasTex(1024, 384, (g, w, h) => {
  g.textAlign = 'center'; g.fillStyle = g.strokeStyle = color; const L = text.split('\n'), fs = Math.min(150, 300 / L.length);
  L.forEach((s, i) => { g.font = `900 ${fs}px "Chalkduster","Segoe Print","Comic Sans MS",cursive`; const W = g.measureText(s).width; let x = w / 2 - W / 2;
    for (const ch of s) { const cw = g.measureText(ch).width; g.save(); g.translate(x + cw / 2, fs * (i + 1) + rnd(-8, 8)); g.rotate(rnd(-0.12, 0.12)); g.globalAlpha = rnd(0.75, 1); g.fillText(ch, 0, 0); g.restore();
      if (Math.random() < 0.45 && ch !== ' ') { g.globalAlpha = 0.8; g.lineWidth = rnd(3, 7); g.beginPath(); g.moveTo(x + cw / 2, fs * (i + 1)); g.lineTo(x + cw / 2 + rnd(-3, 3), fs * (i + 1) + rnd(20, 90)); g.stroke(); } x += cw; } });
});
const blood = () => canvasTex(512, 512, (g) => {
  for (let i = 0; i < 90; i++) { const a = rnd(0, 6.3), d = Math.pow(Math.random(), 1.7) * 235, r = rnd(4, 60) * (1 - d / 260); g.globalAlpha = rnd(0.35, 0.8); g.fillStyle = `rgb(${rnd(38, 70) | 0},${rnd(0, 6) | 0},${rnd(0, 5) | 0})`; g.beginPath(); g.ellipse(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, r, r * rnd(0.5, 1), a, 0, 7); g.fill(); }
});
const hand = (g, x, y, s, a) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.globalAlpha = 0.75; g.fillStyle = '#4a0604'; g.beginPath(); g.ellipse(0, 0, 24, 28, 0, 0, 7); g.fill(); [[-24, -22, -0.7, 26], [-14, -48, -0.15, 34], [0, -54, 0, 38], [14, -48, 0.15, 34], [28, -8, 1, 26]].forEach(([a1, b1, r, l]) => { g.beginPath(); g.ellipse(a1, b1, 6.5, l / 1.7, r, 0, 7); g.fill(); }); g.fillRect(-10, 20, 5, rnd(40, 160)); g.fillRect(6, 20, 4, rnd(20, 120)); g.restore(); };
const hands = () => canvasTex(768, 512, (g) => { for (let i = 0; i < 9; i++) hand(g, rnd(70, 700), rnd(90, 330), rnd(0.8, 1.25), rnd(-0.6, 0.6)); });
const sign = (t) => canvasTex(512, 128, (g) => { g.fillStyle = '#1c1512'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#8d6f3c'; g.lineWidth = 6; g.strokeRect(10, 10, 492, 108); g.fillStyle = '#c9a660'; g.font = '600 50px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 68, 460); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(10,6,4,${rnd(0, 0.5)})`; g.fillRect(rnd(0, 512), rnd(0, 128), rnd(1, 9), rnd(1, 5)); } });
const poster = (title, sub, hue) => canvasTex(512, 768, (g, w, h) => {
  g.fillStyle = `hsl(${hue},38%,20%)`; g.fillRect(0, 0, w, h); g.fillStyle = `hsl(${hue + 30},45%,52%)`; for (let i = 0; i < 18; i += 2) { g.beginPath(); g.moveTo(256, 330); g.arc(256, 330, 700, i * Math.PI / 9, (i + 1) * Math.PI / 9); g.fill(); }
  g.fillStyle = '#120b09'; g.beginPath(); g.ellipse(256, 330, 95, 150, 0, 0, 7); g.fill(); g.fillRect(150, 440, 212, 160); g.fillStyle = '#e9dcc0'; for (const s of [-1, 1]) { g.beginPath(); g.arc(256 + s * 36, 300, 9, 0, 7); g.fill(); } g.lineWidth = 3; g.strokeStyle = '#e9dcc0'; g.beginPath(); g.arc(256, 340, 62, 0.25, 2.9); g.stroke(); for (let i = 0; i < 11; i++) { const a = 0.3 + i * 0.25; g.beginPath(); g.moveTo(256 + Math.cos(a) * 54, 340 + Math.sin(a) * 54); g.lineTo(256 + Math.cos(a) * 72, 340 + Math.sin(a) * 72); g.stroke(); }
  g.fillStyle = '#e9dcc0'; g.textAlign = 'center'; g.font = '900 62px Georgia,serif'; g.fillText(title, 256, 88, 470); g.font = 'italic 30px Georgia,serif'; g.fillText(sub, 256, 680, 460); g.fillText('Molotov Theatre, 1987', 256, 725, 460);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,12,6' : '190,170,130'},${rnd(0, 0.22)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 16), rnd(1, 4)); }
});

function curtain(w, h, folds) {
  const g = new THREE.PlaneGeometry(w, h, folds * 6, 8), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w + 0.5, v = P.getY(i) / h + 0.5; P.setZ(i, Math.sin(u * folds * 6.283) * 0.13 * (1.2 - v * 0.5)); if (v < 0.01) P.setY(i, P.getY(i) + Math.abs(Math.sin(u * 23)) * 0.12); }
  g.computeVertexNormals(); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * w / 0.8, U.getY(i) * h / 1.6);
  const m = mats.velvet.clone(); m.color.set(0x7c0f10); m.side = THREE.DoubleSide; m.metalness = 0; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o;
}

export const things = {};
export function buildWorld() {
  for (const [k, c] of [['painted_wooden_chair_01', 0x6f675c], ['painted_wooden_cabinet', 0x7d776a], ['painted_wooden_table', 0x7a7468], ['electric_stove', 0x8a8478], ['utility_box_01', 0x7a7a74], ['marble_bust_01', 0xa09a90], ['cardboard_box_01', 0x9a8a70]]) for (const m in mats) if (m.startsWith(k)) mats[m].color.set(c);
  buildShell();
  const P = Math.PI, H = P / 2, bl = [blood(), blood(), blood()], hd = hands();
  const stain = (x, z, s) => decal(bl[(Math.random() * 3) | 0], s, s, x, 0.012, z, rnd(0, 6), true);

  // --- lobby: the way in, now chained shut
  const gate = prop('large_iron_gate', { w: 3.8 }); gate.position.set(28, 0, 51.86); group.add(gate); things.gate = gate;
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.8), new THREE.MeshBasicMaterial({ color: 0x05070c })); backing.position.set(28, 1.9, 51.96); backing.rotation.y = P; group.add(backing);
  const chain = new THREE.Group(); for (let i = 0; i < 26; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 10), mats.rust), a = i / 25; l.scale.y = 1.4; l.position.set((a - 0.5) * 1.5, 1.25 - Math.sin(a * P) * 0.28, 0); l.rotation.set(i % 2 ? H : 0, 0, 1.2); chain.add(l); }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.07), new THREE.MeshStandardMaterial({ color: 0x6b5a30, metalness: 1, roughness: 0.4 })); lock.position.set(0, 0.86, -0.02); chain.add(lock); chain.position.set(28, 0, 51.72); group.add(chain); things.chain = chain;
  put('painted_wooden_table', { w: 2.4 }, 20, 46.4); put('CashRegister_01', { w: 0.6 }, 19.3, 46.4, 0, { y: 0.96, solid: false });
  things.flashlight = drop('vintage_flashlight', { w: 0.16 }, 20.4, 46.55, 0.6, { sound: 'metal' });
  put('sofa_02', { w: 2 }, 38.9, 47, -H); put('sofa_02', { w: 2 }, 17.2, 49.6, H); put('GothicCabinet_01', { h: 2.4 }, 33.5, 44.7); 
  put('gothic_statue', { h: 2.2 }, 23, 51.2, P); put('gothic_statue', { h: 2.2 }, 33, 51.2, P); put('trashbag', {}, 37.6, 51, 1, { solid: false }); 
  drop('WetFloorSign_01', {}, 25.4, 47.5, 0.4, { sound: 'plastic' }); drop('vintage_suitcase', { h: 0.45 }, 31.4, 49.6, 0.8); drop('vintage_suitcase', { h: 0.45 }, 36.8, 49.9, 2); drop('cardboard_box_01', { w: 0.5 }, 18, 51.2, 0.3, { sound: 'soft' });
  decal(poster('THE FINAL ACT', 'No one leaves before the bow', 12), 1.3, 1.95, 24, 2.3, 44.03, 0); decal(poster('MOLOTOV', 'The hound with seven eyes', 200), 1.3, 1.95, 32, 2.3, 44.03, 0); decal(poster('ONE NIGHT ONLY', 'Again, and again, and again', 350), 1.3, 1.95, 39.97, 2.3, 49.6, -H);
  decal(scrawl('THE DOORS OPEN\nFOR NOBODY'), 3.4, 1.28, 22.4, 2.7, 51.95, P); stain(28, 50, 2.6); stain(29, 46.5, 1.6);
  const ch0 = prop('Chandelier_01', { w: 2 }); ch0.position.set(28, 2.75, 48); group.add(ch0);
  lamp(28, 3.0, 48, 0xffa050, 9, { needs: false, flick: 0.35, range: 11, fixture: 'none' }); 

  // --- ticket office
  put('metal_tool_chest', { w: 0.7 }, 7.2, 44.5); put('painted_wooden_table', { w: 2 }, 10, 51.2); drop('cassette_player', { w: 0.22 }, 9.6, 51.1, 0.3, { sound: 'plastic' }); put('Television_01', { w: 0.62 }, 10.6, 51.2, P, { y: 0.8, solid: false });
  put('painted_wooden_cabinet', { w: 1.2 }, 6.5, 48, H); drop('cardboard_box_01', { w: 0.5 }, 13.2, 51.2, 0.5, { sound: 'soft' }); drop('cardboard_box_01', { w: 0.42 }, 12.5, 44.7, 1, { sound: 'soft' }); drop('painted_wooden_chair_01', { h: 0.95 }, 10.2, 49.6, 0.4);
  decal(scrawl('SEVEN EYES\nNONE SLEEP'), 2.6, 0.98, 6.03, 1.9, 45.6, H); lamp(10, 2.55, 48, 0xffb070, 6);

  // --- corridors
  for (const [x, z, t, r] of [[6.9, 14.03, 'Boiler room', 0], [24.9, 14.03, 'Workshop', 0], [44.9, 14.03, 'Dressing room', 0], [21, 15.97, 'Stage', P], [35, 15.97, 'Stage', P], [3.97, 20.8, 'Props store', -H], [3.97, 32.8, 'Kitchen', -H], [52.03, 25, 'Nursery', H], [52.03, 37, 'Office', H], [31.2, 40.03, 'Auditorium', 0], [31.2, 41.97, 'Lobby', P], [11, 41.97, 'Ticket office', P]]) decal(sign(t), 0.96, 0.24, x, 2.0, z, r);
   put('utility_box_01', { h: 1.2 }, 33, 14.3); put('metal_trash_can', { h: 0.8 }, 53.4, 14.6, 0, { solid: true }); drop('wheelchair_01', { h: 1.05 }, 2.75, 28.4, 0.5, { sound: 'metal' }); put('hanging_picture_frame_01', { h: 0.9 }, 53.94, 30, -H, { y: 1.3, solid: false }); put('hanging_picture_frame_01', { h: 0.9 }, 53.94, 21, -H, { y: 1.3, solid: false, tilt: [0, 0.25] });
  put('GothicCabinet_01', { h: 2.3 }, 40, 41.7, P); put('hanging_picture_frame_01', { h: 0.9 }, 18, 40.05, 0, { y: 1.35, solid: false }); put('hanging_picture_frame_01', { h: 0.9 }, 46, 40.05, 0, { y: 1.35, solid: false, tilt: [0, -0.3] });
  drop('trashbag', {}, 49, 15.5, 1, { sound: 'soft' }); drop('cardboard_box_01', { w: 0.5 }, 29.5, 15.5, 0.2, { sound: 'soft' }); drop('can_rusted' in mats ? 'cassette_player' : 'cardboard_box_01', { w: 0.3 }, 2.5, 23, 0.2, { sound: 'soft' });
  decal(hd, 2.1, 1.4, 2.03, 1.4, 25.5, H); decal(hd, 2.1, 1.4, 12, 1.4, 15.97, P); decal(scrawl('KILL THE LIGHT\nIT SEES THE LIGHT'), 2.8, 1.05, 38.5, 1.6, 14.03, 0); decal(scrawl('KEEP LOOKING'), 2.6, 0.98, 2.03, 1.7, 36, H); decal(scrawl('TAKE YOUR SEAT'), 2.8, 1.05, 53.97, 1.8, 35.5, -H);
  for (const [x, z, s] of [[10, 15, 1.8], [11.4, 15.1, 1.3], [12.8, 14.9, 1.1], [3, 25, 1.9], [3.1, 36.5, 1.3], [45, 41, 1.6], [53, 24, 1.4]]) stain(x, z, s);
  for (const [x, z] of [[8, 15], [20, 15], [36, 15], [50, 15], [3, 22], [3, 34], [53, 22], [53, 33], [8, 41], [22, 41], [36, 41], [50, 41]]) lamp(x, 2.45, z, 0xffc890, 5, { flick: 0.5, range: 8 });
  lamp(53, 2.45, 27.4, 0xff2010, 4, { needs: false, flick: 0.15, range: 9 }); lamp(3, 2.45, 28.4, 0xff2010, 3.5, { needs: false, flick: 0.15, range: 9 }); lamp(27.9, 2.45, 15, 0xff2010, 3.5, { needs: false, flick: 0.1, range: 9 });
  for (const [y, z] of [[2.7, 14.25], [2.62, 14.45]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 52, 10), mats.rust); c.rotation.z = H; c.position.set(28, y, z); group.add(c); }

  // --- boiler room
  for (const x of [5, 7.4]) { put('barrel_stove', { h: 1.9 }, x, 3.2); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.8, 14), mats.rust); c.position.set(x, 2.75, 3); group.add(c); const e = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.7, 0.1) })); e.position.set(x, 0.55, 3.89); group.add(e); }
  lamp(6.2, 0.8, 4.4, 0xff5a18, 6, { needs: false, flick: 0.45, range: 8, fixture: 'none' }); lamp(12, 2.9, 7, 0xffc890, 6);
  put('power_box_01', { h: 1 }, 11, 2.08, 0, { y: 1.05, solid: false }); put('metal_tool_chest', { w: 0.9 }, 14.6, 2.6); put('worn_metal_rack', { h: 1.9 }, 15.6, 8.6, H); put('wooden_crate_01', { w: 1 }, 2.8, 11.2, 0.1); put('modular_industrial_pipes_01', { h: 2.4 }, 2.25, 6, H, { y: 0.6, solid: false });
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 14, 12), mats.rust); c.rotation.z = H; c.position.set(9, 3.3 - (i % 2) * 0.2, 2.5 + i * 2.4); c.castShadow = true; group.add(c); }
  drop('hatchet', { h: 0.42 }, 14.4, 2.6, 0, { sound: 'metal' }); drop('wooden_crate_01', { w: 0.6 }, 12.4, 10.8, 0.4); stain(9.5, 8, 2.8); decal(scrawl('FEED IT'), 2.4, 0.9, 4.6, 2.75, 11.96, P);

  // --- workshop (behind the electric shutter)
  put('tool_cart', { w: 1.3 }, 24, 6); put('painted_wooden_table', { w: 2.6 }, 29, 2.8); put('worn_metal_rack', { h: 1.9 }, 20.5, 5, H); put('worn_metal_rack', { h: 1.9 }, 20.5, 7, H); put('wooden_ladder', { h: 2.2 }, 33, 10, 0.6); put('metal_tool_chest', { w: 0.9 }, 23, 2.6); put('marble_bust_01', {}, 29.8, 2.8, 0.3, { y: 1.04, solid: false }); put('marble_bust_01', {}, 28.2, 2.7, -0.4, { y: 1.04, solid: false }); put('marble_bust_01', {}, 27.6, 2.95, 0.9, { y: 1.04, solid: false, tilt: [0, 1.5] });
  drop('rusted_hacksaw', { w: 0.45 }, 24.2, 6, 0.4, { sound: 'metal' }); drop('hatchet', { h: 0.42 }, 23.7, 6, 1, { sound: 'metal' }); drop('wooden_crate_01', { w: 0.7 }, 32.5, 4, 0.3); drop('cardboard_box_01', { w: 0.5 }, 31.8, 11.2, 0, { sound: 'soft' });
  lamp(27, 2.9, 7, 0xd8e6ff, 7, { flick: 0.7 }); stain(24, 7.4, 2.4); decal(hd, 2.4, 1.6, 33.97, 1.4, 6.5, -H);
  const sh = prop('rollershutter_door', { h: 2.45 }); sh.scale.x = 1; sh.position.set(27, 0, 13.6); sh.children[0].scale.x *= 1.75; group.add(sh); things.shutter = sh;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2, 2.45, 0.06), mats.rust); plate.position.set(0, 1.22, -0.05); sh.add(plate);

  // --- dressing room (locked until the show begins)
  const dd = new THREE.Group(), leaf = new THREE.Mesh(new THREE.BoxGeometry(1.84, 2.42, 0.07), mats.wood.clone()); leaf.material.color.set(0x5b3423); leaf.position.set(0.92, 1.21, 0); leaf.castShadow = true; dd.add(leaf);
  for (const [y, h] of [[0.6, 0.8], [1.75, 1]]) for (const x of [0.5, 1.34]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, h, 0.11), leaf.material); b.position.set(x, y, 0); dd.add(b); }
  dd.position.set(46.08, 0, 13.5); group.add(dd); things.dressDoor = dd;
  for (const x of [41, 45, 49]) { put('painted_wooden_table', { w: 1.8 }, x, 2.7); const m = prop('ornate_mirror_01' in mats ? 'hanging_picture_frame_01' : 'hanging_picture_frame_01', { h: 1.1 }); m.position.set(x, 1.15, 2.06); group.add(m); drop('painted_wooden_chair_01', { h: 0.95 }, x + rnd(-0.3, 0.3), 4, P + rnd(-0.5, 0.5)); }
  put('GothicCabinet_01', { h: 2.4 }, 53.4, 6.4, -H); put('sofa_02', { w: 2 }, 39, 8.5, H); put('marble_bust_01', {}, 45, 2.7, 0, { y: 0.72, solid: false }); drop('vintage_suitcase', { h: 0.45 }, 50.6, 10.9, 1); lamp(46, 2.5, 7, 0xffb0a0, 6, { flick: 0.6 }); stain(46, 8.5, 3); decal(scrawl('SMILE FOR THEM'), 3, 1.12, 42.5, 2.35, 11.96, P);

  // --- stage and auditorium
  for (const s of [-1, 1]) { const c = curtain(4.6, 7.4, 11); c.position.set(28 + s * 6.6, 3.72, 24.05); group.add(c); (things.curtains ||= []).push(c); const w = curtain(3, 7.6, 7); w.rotation.y = H; w.position.set(28 + s * 11.2, 3.82, 20.6); group.add(w); }
  const val = curtain(24, 1.6, 40); val.position.set(28, 7.1, 24.3); group.add(val);
  const back = curtain(18, 7.6, 34); back.position.set(28, 3.85, 18.35); back.material.color.set(0x2a0b10); group.add(back);
  put('painted_wooden_table', { w: 1.8 }, 28, 20.4); const mb = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: 0x8a6a2c, metalness: 1, roughness: 0.38 }), wd = mats.wood.clone(); wd.color.set(0x5b2f1b);
  const bx = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.42), wd); bx.position.y = 0.15; mb.add(bx); const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.52, 28), brass); drum.rotation.z = H; drum.position.y = 0.36; mb.add(drum); for (let i = 0; i < 90; i++) { const a = rnd(0, 6.28), q = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.008), brass); q.position.set(Math.cos(a) * 0.114, rnd(-0.24, 0.24), Math.sin(a) * 0.114); drum.add(q); }
  const horn = new THREE.Mesh(new THREE.LatheGeometry([[0.03, 0], [0.04, 0.25], [0.09, 0.5], [0.2, 0.66], [0.34, 0.72]].map(([a, b]) => new THREE.Vector2(a, b)), 30), new THREE.MeshStandardMaterial({ color: 0x8a6a2c, metalness: 1, roughness: 0.4, side: THREE.DoubleSide })); horn.position.set(0.1, 0.4, -0.12); horn.rotation.x = 0.75; mb.add(horn); mb.traverse((o) => (o.castShadow = o.receiveShadow = true)); mb.position.set(28, 0.72, 20.4); group.add(mb); things.musicbox = mb; things.drum = drum;
  mb.position.y = solids[solids.length - 1].top;
  put('Rockingchair_01', { h: 1.1 }, 23.5, 21.5, 0.7); put('gothic_statue', { h: 2.6 }, 18.4, 19.4, 0.6); put('gothic_statue', { h: 2.6 }, 37.6, 19.4, -0.6); drop('vintage_suitcase', { h: 0.45 }, 32.8, 21.2, 0.4); stain(28, 22.4, 3.4);
  const seat = prop('painted_wooden_chair_01', { h: 0.98 }); seat.updateMatrixWorld(true); const seats = [];
  for (let r = 0; r < 5; r++) for (let i = 0; i < 12; i++) { const s = i < 6 ? -1 : 1, x = 28 + s * (1.9 + (i % 6) * 0.72), z = 27 + r * 1.75; if (Math.random() < 0.07) continue; seats.push([x, z, P + rnd(-0.12, 0.12)]); }
  for (let r = 0; r < 5; r++) for (const s of [-1, 1]) { const z = 27 + r * 1.75, a = 28 + s * 1.55, b = 28 + s * 5.85; solids.push({ x0: Math.min(a, b), x1: Math.max(a, b), z0: z - 0.26, z1: z + 0.26, h: 0.95, top: 0.45 }); }
  seat.traverse((m) => { if (!m.isMesh) return; const I = new THREE.InstancedMesh(m.geometry, m.material, seats.length), t = new THREE.Matrix4(), q = new THREE.Matrix4(); seats.forEach(([x, z, a], i) => I.setMatrixAt(i, t.makeRotationY(a).setPosition(x, 0, z).multiply(q.copy(m.matrixWorld)))); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; group.add(I); });
  for (const [x, z] of [[24, 28.75], [31.4, 32.2], [26.1, 34]]) { const b = put('marble_bust_01', { scale: 1.15 }, x, z, P, { y: 0.46, solid: false }); (things.audience ||= []).push(b); }
  const ch = prop('Chandelier_01', { w: 4 }); ch.position.set(28, 4.6, 31); group.add(ch); things.chandelier = ch; stain(28, 31, 4); stain(28, 36, 2);
  lamp(28, 6.2, 21, 0xff3a22, 22, { needs: false, flick: 0.12, range: 15, fixture: 'none' }); lamp(28, 5.1, 31, 0xffb878, 14, { flick: 0.4, range: 14, fixture: 'none' }); decal(scrawl('CLAP'), 3.4, 1.28, 16.03, 3, 31, H); decal(hd, 3, 2, 39.97, 1.5, 34, -H);

  // --- props store
  put('worn_metal_rack', { h: 1.9 }, 6.5, 20, H); put('worn_metal_rack', { h: 1.9 }, 6.5, 26, H); put('GothicCabinet_01', { h: 2.4 }, 10, 18.7); put('wooden_crate_01', { w: 1.1 }, 12.8, 19); put('marble_bust_01', { scale: 1.3 }, 12.8, 19, -0.8, { y: 0.9, solid: false }); put('gothic_statue', { h: 2.3 }, 13, 24.6, -1.9);
  drop('wooden_crate_01', { w: 0.7 }, 9, 25.4, 0.5); drop('cardboard_box_01', { w: 0.5 }, 12.4, 22, 1, { sound: 'soft' }); drop('cardboard_box_01', { w: 0.42 }, 11.8, 21.5, 0.3, { sound: 'soft' }); drop('vintage_suitcase', { h: 0.45 }, 8.8, 22.2, 1.2); lamp(10, 2.6, 23, 0xffc890, 5.5); stain(10, 24, 2);

  // --- kitchen
  put('electric_stove', { h: 0.95 }, 7, 30.45); put('electric_stove', { h: 0.95 }, 7.8, 30.45); put('painted_wooden_cabinet', { w: 1.3 }, 9.4, 30.5); put('painted_wooden_table', { w: 2.2 }, 10.4, 34.2); put('painted_wooden_cabinet', { w: 1.3 }, 13.5, 33, -H); put('trashbag', {}, 6.6, 37.2, 0, { solid: false }); put('metal_trash_can', { h: 0.85 }, 13.2, 37.2);
  drop('hatchet', { h: 0.42 }, 10.8, 34.2, 1, { sound: 'metal' }); drop('rusted_hacksaw', { w: 0.45 }, 9.8, 34.3, 0.6, { sound: 'metal' }); drop('painted_wooden_chair_01', { h: 0.95 }, 9.6, 36, 2.6); lamp(10, 2.5, 34, 0xcfe4d8, 6, { flick: 0.8 }); stain(10.4, 35.4, 3); decal(hd, 2.4, 1.6, 10.5, 1.6, 37.97, P);

  // --- nursery
  things.rocker = put('Rockingchair_01', { h: 1.05 }, 46, 21, 0.3); for (const [x, z] of [[43.2, 19.2], [44.7, 18.8], [48.8, 19]]) drop('painted_wooden_chair_01', { h: 0.62 }, x, z, rnd(0, 6)); put('painted_wooden_table', { w: 1.5, }, 48.4, 24.6); put('GothicCabinet_01', { h: 2.3 }, 49.4, 20.4, -H); put('marble_bust_01', { scale: 0.8 }, 46, 21.05, 0.3, { y: 0.44, solid: false }); things.doll = group.children[group.children.length - 1];
  drop('wooden_crate_01', { w: 0.5 }, 47, 27, 0.2); drop('cardboard_box_01', { w: 0.4 }, 45, 26.6, 0.9, { sound: 'soft' }); decal(scrawl('COUNT THE\nCHAIRS AGAIN', '#23110c'), 3, 1.12, 46, 1.9, 18.03, 0); decal(scrawl('MAMA WONT WAKE UP', '#1b1a3a'), 2.6, 0.98, 42.03, 1.1, 23, H); lamp(46, 2.5, 23, 0xff9a78, 5, { flick: 0.9 }); stain(46, 22.4, 1.8);

  // --- office
  put('painted_wooden_table', { w: 2.2 }, 46, 32); put('Television_01', { w: 0.62 }, 45.4, 32, 0, { y: 0.88, solid: false }); put('painted_wooden_cabinet', { w: 1.2 }, 42.5, 35, H); put('GothicCabinet_01', { h: 2.4 }, 48.6, 37.4, P); drop('painted_wooden_chair_01', { h: 0.95 }, 46, 33.4, P); drop('cassette_player', { w: 0.22 }, 46.5, 32, 0.3, { sound: 'plastic' }); drop('vintage_suitcase', { h: 0.45 }, 49.2, 31, 0.6);
  decal(scrawl('ELEVEN OF\nUS CAME IN'), 2.6, 0.98, 43.9, 2.1, 30.03, 0); lamp(46, 2.5, 34, 0xffc890, 6); stain(44.5, 36.4, 1.7);
  things.stain = stain;
  ruin();
}

// ---------- decay: broken walls, rubble, damp, boarded windows ----------
const jag = (rx, ry) => { const n = 96, f = [0, 1, 2, 3, 4].map(() => rnd(0, 6.28)); return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 0.82 + 0.1 * Math.sin(a * 2 + f[0]) + 0.07 * Math.sin(a * 5 + f[1]) + 0.045 * Math.sin(a * 9 + f[2]) + 0.025 * Math.sin(a * 17 + f[3]) + rnd(-0.018, 0.018); return new THREE.Vector2(Math.cos(a) * rx * k, Math.sin(a) * ry * k); }); };
let brickMat, lipMat, tileLip;
function uvWorld(g, t, ox = 0) { const P = g.attributes.position, u = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { u[i * 2] = (P.getX(i) + ox) / t; u[i * 2 + 1] = P.getY(i) / t; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
function ribbon(pts, out, z0, z1) { // raised, torn edge around a hole
  const p = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], c = (v, z, k) => [v.x * k, v.y * k, z]; const A = c(a, z0, 1), B = c(b, z0, 1), C2 = c(b, z1, out), D = c(a, z1, out), E = c(a, 0.001, out + 0.05), F = c(b, 0.001, out + 0.05); p.push(...A, ...B, ...C2, ...A, ...C2, ...D, ...D, ...C2, ...F, ...D, ...F, ...E); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return uvWorld(g, 1.4);
}
const chunks = [], slabs = [], papers = [];
function rubble(x, z, dx, dz, n, spread) { for (let i = 0; i < n; i++) { const d = Math.pow(Math.random(), 1.8) * 1.1, s = rnd(0.025, 0.12) * (1.25 - d * 0.7); const px = x + dx * d + (dz ? rnd(-spread, spread) : 0), pz = z + dz * d + (dx ? rnd(-spread, spread) : 0); if (openAt(px, pz)) chunks.push([px, s * 0.35, pz, s]); } }
export const audit = [];
// true when a flat thing of this size really has solid wall behind all of it and air in front
export function onWall(x, y, z, rotY, w, h) { const nx = Math.sin(rotY), nz = Math.cos(rotY), cell = (a, b) => cellAt(Math.floor(a / C), Math.floor(b / C)); for (let q = -w / 2; q <= w / 2 + 0.01; q += w / 8) { const a = x + nz * q, b = z - nx * q, f = cell(a + nx * 0.12, b + nz * 0.12), k = cell(a - nx * 0.12, b - nz * 0.12); if (!f || f.door || y + h / 2 > f.h || (k && y - h / 2 < k.h + 0.12)) return false; } return true; }
export function fitWall(x, y, z, rotY, w, h) { const nx = Math.sin(rotY), nz = Math.cos(rotY); for (let d = 0; d < 3.6; d += 0.2) for (const s of [1, -1]) if (onWall(x + nz * d * s, y, z - nx * d * s, rotY, w + 0.1, h * 0.96)) return [x + nz * d * s, z - nx * d * s, d]; return null; }
function broken(x, y, z, rotY, w, h, tiles) {
  const fit = fitWall(x, y, z, rotY, w, h); if (!fit || fit[2]) audit.push(['broken', x, y, z, +rotY.toFixed(2), w, h, fit ? 'moved ' + fit[2].toFixed(1) : 'dropped']); if (!fit) return; [x, z] = fit;
  const g = new THREE.Group(), nx = Math.sin(rotY), nz = Math.cos(rotY);
  if (tiles) { // whole tiles missing, on the same grid as the tile picture, some of them snapped across
    const tw = 1.6 / 33, th = 0.1605, sg = Math.abs(nz) > 0.5 ? Math.sign(nz) : -Math.sign(nx), w0 = Math.abs(nz) > 0.5 ? x : z, line = (k) => ((0.0145 * 1.6 + k * tw) - w0) * sg, k0 = Math.floor((w0 - w / 2) / tw), n = Math.round(w / tw), snap = (Y) => Math.round((Y + 0.013) / th) * th - 0.013, f = [0, 1, 2, 3].map(() => rnd(0, 6)), p = [], idx = [], sh = [];
    const cut = (Y) => { const q = snap(Y); if (Math.random() < 0.7) return [q, q]; const t = q + rnd(-0.07, 0.07); return [t, t + rnd(-0.035, 0.035)]; };
    for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, r = Math.sqrt(Math.max(0, 1 - u * u)) * h / 2; if (r < 0.1) continue; const [b0, b1] = cut(y - r * (0.8 + 0.16 * Math.sin(u * 5 + f[0]) + 0.1 * Math.sin(u * 13 + f[1]))), [t0, t1] = cut(y + r * (0.8 + 0.16 * Math.sin(u * 4 + f[2]) + 0.1 * Math.sin(u * 11 + f[3]))); if (Math.min(t0, t1) - Math.max(b0, b1) < 0.05) continue; let xa = line(k0 + i), xb = line(k0 + i + 1); if (xa > xb) [xa, xb] = [xb, xa]; const o = p.length / 3; p.push(xa, b0 - y, 0.004, xb, b1 - y, 0.004, xb, t1 - y, 0.004, xa, t0 - y, 0.004); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); sh.push([xa, xb, Math.min(b0, b1) - y, Math.max(t0, t1) - y]); }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setIndex(idx); b.computeVertexNormals(); uvWorld(b, 1.6, x + z); const m = new THREE.Mesh(b, lipMat.dark); m.receiveShadow = true; g.add(m);
    const edges = []; sh.forEach(([xa, xb, lo, hi], i) => { const q = sh[i + 1]; if (q && Math.abs(q[0] - xb) < 0.01) { if (Math.abs(q[3] - hi) > 0.02) edges.push([xb, (q[3] + hi) / 2, 0.006, Math.abs(q[3] - hi)]); if (Math.abs(q[2] - lo) > 0.02) edges.push([xb, (q[2] + lo) / 2, 0.006, Math.abs(q[2] - lo)]); } });
    const I = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), tileLip, edges.length), t = new THREE.Matrix4(); edges.forEach(([a, c, ew, eh], i) => I.setMatrixAt(i, t.makeScale(ew, eh, 0.014).setPosition(a, c, 0.006))); g.add(I);
    for (let i = 0; i < w * h * 11; i++) { const d = rnd(0.15, 1.5), q = rnd(-w * 0.8, w * 0.8), px = x + nx * d + nz * q, pz = z + nz * d - nx * q; if (openAt(px, pz)) slabs.push([px, 0.012, pz, rnd(0, 6)]); }
  } else {
    const pts = jag(w / 2, h / 2), m = new THREE.Mesh(uvWorld(new THREE.ShapeGeometry(new THREE.Shape(pts)), 1.7, x + z), brickMat); m.position.z = 0.005; m.receiveShadow = true; g.add(m);
    const l = new THREE.Mesh(ribbon(pts, 1.045, 0.006, 0.032), lipMat); l.receiveShadow = l.castShadow = true; g.add(l);
  }
  g.position.set(x + nx * 0.006, y, z + nz * 0.006); g.rotation.y = rotY; group.add(g); rubble(x + nx * 0.12, z + nz * 0.12, nx, nz, tiles ? 14 : 34, w * 0.5);
}
function breach(cx, cz, mats2) { // a wall smashed right through: a skin of plaster or tile over real courses of brick
  const X0 = cx * C + 1, Z0 = cz * C + 1, L = 0.225, HT = 0.07, D = 0.105, px = L + 0.012, py = HT + 0.0115, bricks = [], mortar = [], laths = [];
  for (const s of [-1, 1]) {
    const ph = Array.from({ length: 8 }, () => rnd(0, 6.28)), wob = (t) => 0.075 * Math.sin(t * 2.3 + ph[0]) + 0.05 * Math.sin(t * 5.1 + ph[1]) + 0.03 * Math.sin(t * 11 + ph[2]), hw = (y) => (y < 1.2 ? lerp(0.84, 0.76, y / 1.2) : y > 2.12 ? -1 : 0.76 * Math.sqrt(1 - ((y - 1.2) / 0.92) ** 2)), out = (x, y) => { const a = Math.atan2(y - 1, x); return y > 2 ? Math.max(Math.abs(x) - 0.2, y - 2.1) + 0.12 : Math.abs(x) - hw(y) - wob(a) * 0.8; };
    for (let w = 0; w < 2; w++) for (let j = 0; j * py < 2.44; j++) { const y = j * py + HT / 2, off = ((j + w) % 2) * px / 2; for (let i = -6; i <= 6; i++) { let x = i * px + off, l = L; const lo = Math.max(-0.995, x - l / 2), hi = Math.min(0.995, x + l / 2); if (hi - lo < 0.03) continue; x = (lo + hi) / 2; l = hi - lo; const m = out(x, y), z = s * (1 - 0.028 - D / 2 - w * (D + 0.012)); if (m < rnd(-0.05, 0.06)) continue; const edge = m < 0.2; if (edge && Math.random() < 0.35) { const k = rnd(0.45, 0.8), sg = Math.sign(x); x += sg * l * (1 - k) / 2; l *= k; } bricks.push([X0 + x, y, Z0 + z + (edge ? rnd(-0.022, 0.012) * s : 0), l, edge ? rnd(-0.07, 0.07) : 0, edge ? rnd(-0.09, 0.09) : 0]); if (m > 0.07) mortar.push([X0 + x, y, Z0 + z - s * 0.004, l + 0.03, D * 0.94]); } }
    // the skin: one outline round the opening, no inner hole, so there is no seam to see
    const pts = [[-1, 0]], N = 150; for (let i = 0; i <= N; i++) { const a = Math.PI + 0.86 - (Math.PI + 1.72) * i / N, ca = Math.cos(a), sa = Math.sin(a); let r = 0.2; while (r < 1.6 && out(ca * r, 1 + sa * r) < 0.075 + 0.035 * Math.sin(a * 9 + ph[3]) + 0.02 * Math.sin(a * 23 + ph[4])) r += 0.01; r += rnd(-0.014, 0.014); const x = Math.max(-0.985, Math.min(0.985, ca * r)), y = Math.min(2.4, 1 + sa * r); if (y > 0.01) pts.push([x, y]); }
    const first = pts[1], last = pts[pts.length - 1]; pts.splice(1, 0, [first[0], 0]); pts.push([last[0], 0], [1, 0], [1, 2.45], [-1, 2.45]);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.028, bevelEnabled: false }), kind = mats2[s < 0 ? 0 : 1]; uvWorld(g, TILE[kind], X0);
    const face = mats[kind].clone(); face.color.setScalar(kind === 'wallpaper' ? 0.62 : 0.78); face.onBeforeCompile = (q) => { q.vertexShader = 'varying float vYY;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvYY = position.y;'); q.fragmentShader = 'varying float vYY;\n' + q.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.4, 1., clamp(vYY / .7, 0., 1.));'); };
    const m = new THREE.Mesh(g, [face, lipMat]); m.position.set(X0, 0, Z0 + (s > 0 ? 1 - 0.028 : -1)); m.castShadow = m.receiveShadow = true; group.add(m);
    for (let i = 0; i < 9; i++) { const y = 0.35 + i * 0.2 + rnd(-0.03, 0.03), sg = i % 2 ? 1 : -1; let x = 0.2; while (x < 0.97 && out(sg * x, y) < 0) x += 0.02; const l = rnd(0.12, 0.3); laths.push([X0 + sg * (x + 0.06 - l / 2 + 0.1), y, Z0 + s * (1 - 0.034), l, rnd(-0.12, 0.12)]); }
    for (let i = 0; i < 4; i++) { const x = rnd(-0.45, 0.45), l = rnd(0.25, 0.8), sw = rnd(-0.12, 0.12); group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x, 2.35, 0], [x + sw * 0.3, 2.2 - l * 0.4, rnd(-0.05, 0.05)], [x + sw, 2.2 - l, rnd(-0.08, 0.08)]].map(([a, b, c]) => new THREE.Vector3(X0 + a, b, Z0 + s * 0.8 + c))), 12, 0.007, 5), breach.w ||= new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.6 }))); }
    rubble(X0, Z0 + s * 1.05, 0, s, 70, 1); rubble(X0, Z0, 0, s, 34, 0.85); for (let i = 0; i < 16; i++) { const z = Z0 + s * rnd(0.75, 1.9), x = X0 + rnd(-1, 1) * (Math.random() < 0.6 ? 1 : 0.7); if (openAt(x, z)) bricks.push([x, HT / 2, z, L * rnd(0.4, 1), 0, rnd(0, 6), rnd(-0.12, 0.12)]); }
  }
  const box = new THREE.BoxGeometry(1, 1, 1, 4, 2, 2), Q = box.attributes.position, J = {}; for (let i = 0; i < Q.count; i++) { const v = [Q.getX(i), Q.getY(i), Q.getZ(i)], k = v.map((q) => q.toFixed(2)).join(), rim = v.filter((q) => Math.abs(q) > 0.49).length, j = (J[k] ||= [0, 1, 2].map((n) => 1 - (rim > 1 ? rnd(0, [0.05, 0.12, 0.1][n]) : rnd(0, 0.025)))); Q.setXYZ(i, v[0] * j[0], v[1] * j[1], v[2] * j[2]); } box.computeVertexNormals(); const U = box.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 0.2, U.getY(i) * 0.09);
  const o = new THREE.Object3D(), put3 = (geo, mat, list, f) => { const I = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((v, i) => { o.rotation.set(0, 0, 0); f(v, i, I); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; group.add(I); }, col = new THREE.Color();
  put3(box, new THREE.MeshStandardMaterial({ map: mats.plaster.map, normalMap: mats.concrete.normalMap, roughness: 0.95 }), bricks, ([x, y, z, l, rz, ry, rx = 0], i, I) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(l, HT, D); I.setColorAt(i, col.set([0x7a4032, 0x6a3529, 0x8a4c3a, 0x5a3028, 0x74483c][(Math.random() * 5) | 0]).multiplyScalar(rnd(0.7, 1.15))); });
  put3(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: mats.plaster.map, color: 0x6f675c, roughness: 1 }), mortar, ([x, y, z, l, d]) => { o.position.set(x, y, z); o.scale.set(l, HT + 0.03, d); });
  put3(new THREE.BoxGeometry(1, 1, 1), Object.assign(mats.wood.clone(), { color: new THREE.Color(0x7d6248) }), laths, ([x, y, z, l, r]) => { o.position.set(x, y, z); o.rotation.z = r; o.scale.set(l, 0.032, 0.008); });
}
export function column(x, z, h, r) {
  const L = [[1.45, 0], [1.45, 0.14], [1.2, 0.2], [1.32, 0.27], [1.05, 0.36], [1, 0.5], [0.94, h * 0.6], [0.86, h - 0.45], [1, h - 0.4], [0.92, h - 0.33], [1.3, h - 0.16], [1.42, h - 0.1], [1.42, h]].map(([a, b]) => new THREE.Vector2(a * r, b)), g = new THREE.LatheGeometry(L, 48), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 0.4 && y < h - 0.42) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 - 0.05 * Math.abs(Math.sin(a * 8)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } }
  g.computeVertexNormals(); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 2, P.getY(i) / 2.4); const m = new THREE.Mesh(g, mats.plasterDark ||= Object.assign(mats.plaster.clone(), { color: new THREE.Color(0x8a7f70) })); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; group.add(m); const q = r * 1.15; solids.push({ x0: x - q, x1: x + q, z0: z - q, z1: z + q, h, top: h });
}
function window_(x, z, rotY) {
  if (!onWall(x, 1.72, z, rotY, 1.2, 1.5)) audit.push(['window', x, z, +rotY.toFixed(2)]);
  const g = new THREE.Group(), fr = mats.wood.clone(); fr.color.set(0x8d8577); const add = (w, h, d, a, b, c, rz = 0, m = fr) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(a, b, c); q.rotation.z = rz; q.castShadow = q.receiveShadow = true; g.add(q); };
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.35), new THREE.MeshBasicMaterial({ color: 0x1b2a44 })); gl.position.z = 0.01; g.add(gl); for (const s of [-1, 1]) { add(0.09, 1.55, 0.09, s * 0.56, 0, 0.05); add(1.21, 0.09, 0.09, 0, s * 0.72, 0.05); } add(0.04, 1.36, 0.05, 0, 0, 0.03); add(1.05, 0.04, 0.05, 0, 0.12, 0.03); add(1.36, 0.05, 0.2, 0, -0.79, 0.1);
  const pl = mats.wood.clone(); pl.color.set(0x6d5440); add(1.5, 0.17, 0.03, 0.02, 0.42, 0.115, 0.16, pl); add(1.45, 0.15, 0.03, -0.03, -0.12, 0.13, -0.22, pl); add(1.4, 0.16, 0.03, 0, -0.5, 0.115, 0.07, pl); g.position.set(x, 1.72, z); g.rotation.y = rotY; group.add(g);
  lamp(x + Math.sin(rotY) * 0.7, 1.7, z + Math.cos(rotY) * 0.7, 0x5c82c4, 2.6, { needs: false, flick: 0, range: 6, fixture: 'none' }).glow.visible = false;
}
const damp = () => canvasTex(512, 512, (g) => { for (let i = 0; i < 46; i++) { const x = rnd(20, 490), l = rnd(90, 500), w = rnd(5, 44), q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(${rnd(14, 34) | 0},${rnd(12, 24) | 0},8,${rnd(0.2, 0.55)})`); q.addColorStop(1, 'rgba(10,8,5,0)'); g.fillStyle = q; g.fillRect(x, 0, w, l); } g.globalCompositeOperation = 'destination-in'; const e = g.createLinearGradient(0, 0, 512, 0); e.addColorStop(0, '#0000'); e.addColorStop(0.2, '#000'); e.addColorStop(0.8, '#000'); e.addColorStop(1, '#0000'); g.fillStyle = e; g.fillRect(0, 0, 512, 512); });
const mould = () => canvasTex(512, 256, (g) => { for (let i = 0; i < 900; i++) { const y = 256 - Math.pow(Math.random(), 2.2) * 240; g.fillStyle = `rgba(${rnd(8, 26) | 0},${rnd(12, 26) | 0},${rnd(6, 16) | 0},${rnd(0.1, 0.45)})`; g.beginPath(); g.ellipse(rnd(0, 512), y, rnd(2, 20), rnd(2, 14), 0, 0, 7); g.fill(); } });
const sheet = () => canvasTex(256, 256, (g) => { g.fillStyle = '#a99d86'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#4a3f32'; for (let y = 26; y < 232; y += 13) g.fillRect(22, y, rnd(90, 212), 3); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,38,16,${rnd(0.03, 0.22)})`; g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(5, 60), 0, 7); g.fill(); } });
function spreadDecals(tex, list, rough) { const I = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: rough, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), list.length), o = new THREE.Object3D(); list = list.filter(([x, y, z, r, w, h]) => onWall(x, y, z, r, w * 0.9, h * 0.9) || (audit.push(['stain', x, y, z, r, w, h]), 0)); list.forEach(([x, y, z, r, w, h], i) => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.scale.set(w, h, 1); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.receiveShadow = true; I.frustumCulled = false; group.add(I); }

function ruin() {
  const H = Math.PI / 2, P = Math.PI; brickMat = mats.brick.clone(); brickMat.color.set(0x9a7f72); brickMat.side = THREE.DoubleSide; lipMat = mats.plaster.clone(); lipMat.color.set(0xb7ab98); lipMat.side = THREE.DoubleSide; lipMat.dark = mats.plaster.clone(); lipMat.dark.color.set(0x857b6c); tileLip = new THREE.MeshStandardMaterial({ color: 0x9a9a8c, roughness: 0.4 });
  breach(5, 14, ['plaster', 'tilewall']); breach(23, 14, ['peeling', 'wallpaper']);
  for (const a of [[2, 1.3, 18, H, 1.5, 1.9], [4, 1.9, 29.5, -H, 1.5, 1.2], [2, 0.9, 33.6, H, 1.3, 1.3], [54, 1.5, 32.6, -H, 1.2, 1.5], [52, 1.2, 20.4, H, 1.5, 1.8], [15.2, 1.6, 14, 0, 2, 1.6], [30.5, 1.1, 16, P, 2.4, 1.7], [50.4, 1.8, 14, 0, 1.6, 1.3], [15, 1.4, 40, 0, 2.2, 1.8], [37.2, 1.9, 42, P, 1.8, 1.5], [24, 1.2, 42, P, 1.5, 1.3], [16, 2.6, 47, H, 2.4, 2.4], [36.4, 1.5, 44, 0, 1.9, 2.1], [16, 2, 36.6, H, 1.8, 2.8], [40, 3.2, 30.6, -H, 2.6, 3], [6, 1.8, 23, H, 1.8, 1.7], [14, 1.4, 21.5, -H, 1.5, 1.8], [50, 1.6, 22, -H, 1.5, 1.6], [42, 1.9, 25.6, H, 1.2, 1], [50, 1.5, 31.7, -H, 1.8, 1.7], [34, 2.2, 9.3, -H, 2, 1.6], [20, 2, 9.6, H, 1.7, 2], [38.05, 1.6, 5, H, 1.8, 1.8], [50, 1.8, 12, P, 2.4, 1.5], [14, 1.7, 47, -H, 1.4, 1.5]]) broken(...a);
  broken(6, 1.5, 34.2, H, 2.2, 1.9, true); broken(12.6, 1.8, 30, 0, 1.6, 1.4, true); broken(7.4, 1.6, 38, P, 1.8, 1.6, true); broken(14, 1.9, 35.4, -H, 1.4, 1.2, true);
  for (const [x, z] of [[24.6, 47.4], [31.4, 47.4]]) column(x, z, 4.6, 0.24); for (const [x, z] of [[17, 28.9], [39, 28.9], [17, 35.4], [39, 36.6]]) column(x, z, 8, 0.34);
  window_(2.02, 20.8, H); window_(2.02, 30.6, H); window_(53.98, 25.4, -H); window_(53.98, 38, -H); window_(10, 51.98, P); window_(18.6, 51.98, P);
  // ceiling beams and sagging cable
  const beam = (x, y, z, w, d) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), beam.m ||= Object.assign(mats.wood.clone(), { color: new THREE.Color(0x3b2c22) })); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; group.add(b); };
  for (let z = 19; z < 39; z += 4) { beam(3, 2.8, z, 2, 0.2); beam(53, 2.8, z, 2, 0.2); } for (let x = 6; x < 54; x += 6) { beam(x, 2.8, 15, 0.2, 2); beam(x, 3.1, 41, 0.2, 2); } for (let x = 19; x < 40; x += 3) beam(x, 4.5, 48, 0.26, 8);
  const wire = new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.6 });
  for (let i = 0; i < 46; i++) { const R = Object.values(ROOMS)[(Math.random() * 15) | 0]; if (R.h > 5) continue; const [a, b, w, h] = R.r, x = rnd(a * C + 0.3, (a + w) * C - 0.3), z = rnd(b * C + 0.3, (b + h) * C - 0.3), l = rnd(0.7, 2.6), t = rnd(0, 6), ex = Math.max(a * C + 0.1, Math.min(x + Math.cos(t) * l, (a + w) * C - 0.1)), ez = Math.max(b * C + 0.1, Math.min(z + Math.sin(t) * l, (b + h) * C - 0.1)), s = rnd(0.15, 0.55), free = Math.random() < 0.35; const c = new THREE.CatmullRomCurve3(free ? [[x, R.h, z], [x + 0.03, R.h - s, z], [x - 0.04, R.h - s * 1.8, z + 0.05]].map((q) => new THREE.Vector3(...q)) : [new THREE.Vector3(x, R.h, z), new THREE.Vector3((x + ex) / 2, R.h - s, (z + ez) / 2), new THREE.Vector3(ex, R.h, ez)]); group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.011, 5), wire)); }
  // litter
  for (const R of Object.values(ROOMS)) { const [a, b, w, h] = R.r, n = w * h, q = () => [rnd(a * C + 0.15, (a + w) * C - 0.15), rnd(b * C + 0.15, (b + h) * C - 0.15)]; for (let i = 0; i < n * 1.7; i++) { const [x, z] = q(); chunks.push([x, 0.01, z, rnd(0.012, 0.045)]); } const pn = { office: 34, ticket: 26, dressing: 22, nursery: 14, lobby: 20, props: 10 }[R.name] || n * 0.45; for (let i = 0; i < pn; i++) { const [x, z] = q(); papers.push([x, 0.008 + Math.random() * 0.006, z, rnd(0, 6)]); } if (/tile/.test(R.floor)) for (let i = 0; i < n * 0.7; i++) { const [x, z] = q(); slabs.push([x, 0.01, z, rnd(0, 6)]); } }
  const o = new THREE.Object3D(), inst = (geo, mat, list, f) => { const I = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((v, i) => { f(o, v); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; group.add(I); return I; };
  const rock = new THREE.IcosahedronGeometry(1, 1), RP = rock.attributes.position; const jit = {}; for (let i = 0; i < RP.count; i++) { const k = [RP.getX(i), RP.getY(i), RP.getZ(i)].map((v) => v.toFixed(2)).join(); const j = (jit[k] ||= rnd(0.62, 1.15)); RP.setXYZ(i, RP.getX(i) * j, RP.getY(i) * j, RP.getZ(i) * j); } rock.computeVertexNormals();
  const CI = inst(rock, new THREE.MeshStandardMaterial({ map: mats.plaster.map, normalMap: mats.brick.normalMap, roughness: 1 }), chunks, (q, [x, y, z, s]) => { q.position.set(x, y, z); q.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); q.scale.set(s, s * rnd(0.5, 0.8), s * rnd(0.6, 1)); }); const col = new THREE.Color(); chunks.forEach((_, i) => CI.setColorAt(i, col.set(Math.random() < 0.35 ? 0x6b3a2c : Math.random() < 0.5 ? 0x8a8072 : 0x4f4942)));
  inst(new THREE.BoxGeometry(0.2, 0.016, 0.1), tileLip, slabs, (q, [x, y, z, r]) => { q.position.set(x, y + rnd(0, 0.012), z); q.rotation.set(rnd(-0.1, 0.1), r, rnd(-0.12, 0.12)); q.scale.set(rnd(0.45, 1), 1, 1); });
  const pg = new THREE.PlaneGeometry(0.21, 0.29, 3, 3), PP = pg.attributes.position; for (let i = 0; i < PP.count; i++) PP.setZ(i, Math.pow(Math.abs(PP.getX(i) * PP.getY(i)) * 36, 1.5) * 0.035); pg.rotateX(-H); pg.computeVertexNormals(); inst(pg, new THREE.MeshStandardMaterial({ map: sheet(), roughness: 1, side: THREE.DoubleSide }), papers, (q, [x, y, z, r]) => { q.position.set(x, y, z); q.rotation.set(0, r, 0); q.scale.setScalar(rnd(0.8, 1.15)); });
  // damp from the ceilings, mould along the floors
  const D = [[], []], M = []; for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) { const c = grid[z][x]; if (!c || c.door) continue; for (const [dx, dz, r] of [[0, -1, 0], [0, 1, P], [-1, 0, H], [1, 0, -H]]) { if (grid[z + dz]?.[x + dx]) continue; const px = x * C + 1 + dx * 0.986, pz = z * C + 1 + dz * 0.986; if (Math.random() < 0.5) { const h = rnd(1.1, 2.4); D[Math.random() < 0.5 ? 0 : 1].push([px, c.h - h / 2 - 0.02, pz, r, rnd(1.2, 1.95), h]); } M.push([px, 0.18 + 0.42, pz, r, 2, rnd(0.6, 1)]); } }
  spreadDecals(damp(), D[0], 0.7); spreadDecals(damp(), D[1], 0.7); spreadDecals(mould(), M, 0.9);
}
