// Loads the photoscanned props (Poly Haven, CC0) and the room textures.
import * as THREE from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js';

const texLoader = new THREE.TextureLoader();
const cache = new Map();
export const models = {};
export const mats = {};
export const cast = {}; // the creature, see README for credits

function tex(url, srgb, repeat) {
  if (cache.has(url)) return cache.get(url);
  const p = new Promise((res) => {
    texLoader.load(url, (t) => {
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      t.flipY = !!repeat;
      res(t);
    }, undefined, () => res(null));
  });
  cache.set(url, p);
  return p;
}

const SURFACES = {
  wallpaper: 'decrepit_wallpaper', carpet: 'dirty_carpet', wood: 'old_wooden_floor_02', tilefloor: 'worn_tile_floor',
  peeling: 'peeling_painted_wall', tilewall: 'long_white_tiles', velvet: 'velour_velvet', plaster: 'damaged_plaster',
  rust: 'rusty_metal_02', concrete: 'concrete_floor_damaged_01', brick: 'dark_brick_wall', dirtytiles: 'dirty_tiles',
};

export async function loadAll(onProgress) {
  const man = await (await fetch('m/manifest.json')).json();
  const loader = new GLTFLoader();
  const names = Object.keys(man), packed = ['Chandelier_02', 'CoffeeCart_01', 'CoffeeTable_01', 'GothicCommode_01', 'Lantern_01', 'Ukulele_01', 'alarm_clock_01', 'boombox', 'brass_candleholders', 'crowbar_01', 'dartboard', 'fancy_picture_frame_01', 'kite_shield', 'medical_box', 'metal_stool_02', 'metal_toolbox', 'ornate_mirror_01', 'security_camera_01', 'signal_flashlight', 'sofa_03', 'vintage_microwave', 'vintage_telephone_wall_clock'];
  let done = 0;
  const total = names.length + Object.keys(SURFACES).length + 2 + packed.length;
  const tick = () => onProgress(++done / total);

  const jobs = names.map((n) => async () => {
    const buf = await (await fetch(`m/${n}.glb`)).arrayBuffer();
    const gltf = await new Promise((ok, no) => loader.parse(buf, '', ok, no));
    const own = {}; gltf.scene.traverse((o) => { if (o.isMesh) own[o.material.name] = o.material; }); // the textures travel inside each model
    for (const m of man[n]) {
      const { map: d, normalMap: nn, roughnessMap: a } = own[m.id] || {}; for (const t of [d, nn, a]) if (t) t.anisotropy = 4;
      mats[m.id] = new THREE.MeshStandardMaterial({
        name: m.id, map: d || null, normalMap: nn || null, roughnessMap: a || null, metalnessMap: a || null,
        metalness: a ? 1 : 0, roughness: a ? 1 : 0.7, color: d ? 0xffffff : 0x333333,
      });
    }
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = mats[o.material.name] || o.material;
      o.castShadow = o.receiveShadow = true;
    });
    models[n] = gltf.scene;
    tick();
  });
  for (const n of packed) jobs.push(async () => { const buf = await (await fetch(`p/${n}.glb`)).arrayBuffer(), gltf = await new Promise((ok, no) => loader.parse(buf, '', ok, no)); gltf.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = 4; if (o.material.transmission) { o.material.transmission = 0; o.material.transparent = true; o.material.opacity = 0.25; } }); models[n] = gltf.scene; tick(); });
  for (const [key, file] of Object.entries(SURFACES)) {
    jobs.push(async () => {
      const [d, n, a] = await Promise.all([tex(`t/${file}_d.jpg`, true, true), tex(`t/${file}_n.jpg`, false, true), tex(`t/${file}_a.jpg`, false, true)]);
      mats[key] = new THREE.MeshStandardMaterial({ name: key, map: d, normalMap: n, roughnessMap: a, metalnessMap: a, metalness: 1, roughness: 1 });
      tick();
    });
  }
  jobs.push(async () => {
    const buf = await (await fetch('c/hound.glb')).arrayBuffer(), gltf = await new Promise((ok, no) => loader.parse(buf, '', ok, no));
    const [d, n, a, e] = await Promise.all(['d', 'n', 'a', 'e'].map((k) => tex(`c/hound_${k}.jpg`, k === 'd' || k === 'e'))), M = (o) => new THREE.MeshStandardMaterial({ map: d, normalMap: n, roughnessMap: a, metalnessMap: a, aoMap: a, metalness: 1, roughness: 1, ...o });
    const look = { hound_body: M({ metalness: 0 }), hound_armor: M({ color: 0xffffff, metalness: 0.45 }), hound_eyes: M({ metalness: 0, roughness: 0.16, roughnessMap: null, metalnessMap: null, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 1.1 }) };
    for (const m of Object.values(look)) m.normalScale.setScalar(1.25);
    gltf.scene.traverse((o) => { if (!o.isMesh) return; o.material = look[o.material.name]; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }); cast.hound = gltf; cast.look = look; tick();
  });
  jobs.push(async () => {
    const buf = await (await fetch('c/mech.glb')).arrayBuffer(), gltf = await new Promise((ok, no) => loader.parse(buf, '', ok, no)), made = {};
    for (const k of ['a', 'b']) { const [d, n, a] = await Promise.all(['d', 'n', 'a'].map((q) => tex(`c/mech${k}_${q}.jpg`, q === 'd'))); made[k] = new THREE.MeshStandardMaterial({ map: d, normalMap: n, roughnessMap: a, metalnessMap: a, metalness: 0.7, roughness: 1, color: 0x9a9088 }); }
    gltf.scene.traverse((o) => { if (!o.isMesh) return; o.material = made[/A/.test(o.material.name) ? 'a' : 'b']; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }); cast.mech = gltf; tick();
  });
  const queue = jobs.slice();
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await queue.shift()(); }));
}

// A copy of a prop, optionally only the parts whose name starts with `part`, re-centred and scaled.
export function prop(name, { h, w, scale, part, center } = {}) {
  const src = models[name].clone(true);
  if (part) {
    const kill = [];
    src.traverse((o) => { if (o.isMesh) { let q = o, ok = false; while (q) { if (q.name === part) ok = true; q = q.parent; } if (!ok) kill.push(o); } });
    kill.forEach((o) => o.removeFromParent());
  }
  src.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(src);
  const s = b.getSize(new THREE.Vector3());
  const k = scale || (h ? h / s.y : w ? w / s.x : 1);
  const c = b.getCenter(new THREE.Vector3());
  src.position.set(-c.x, center ? -c.y : -b.min.y, -c.z);
  const g = new THREE.Group();
  g.add(src);
  g.scale.setScalar(k);
  const out = new THREE.Group();
  out.add(g);
  out.userData.size = s.multiplyScalar(k);
  out.userData.name = name;
  return out;
}
