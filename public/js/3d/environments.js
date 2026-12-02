/* ============================================================
   WE Edits Animation Studio · environments.js
   ------------------------------------------------------------
   9 reusable low-poly environments built from boxes/spheres/
   cylinders — no model files, a few thousand triangles each,
   which keeps memory tiny (great for 8 GB computers).

   buildEnvironment(id) → THREE.Group (cached & reused)
   ============================================================ */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeMat } from './materials.js';

/* ============================================================
   GLB prop library + textured ground (cinematic upgrade)
   ------------------------------------------------------------
   All CC0 sources (Poly Haven). Loaded lazily after the scene
   shell is built, so buildEnvironment() stays synchronous and
   the primitive version is always the instant fallback.
   ============================================================ */
const PROP_FILES = {
  bench:    '/assets/env/bench/modular_street_seating_1k.gltf',
  hydrant:  '/assets/env/hydrant/fire_hydrant_1k.gltf',
  trashcan: '/assets/env/trashcan/metal_trash_can_1k.gltf',
  lamp:     '/assets/env/street_lamp_01/street_lamp_01_1k.gltf',
  shrub:    '/assets/env/shrub_01/shrub_01_1k.gltf',
  grass:    '/assets/env/grass/grass_medium_01_1k.gltf',
  tree1:    '/assets/env/dead_tree_trunk/dead_tree_trunk_1k.gltf',
  tree2:    '/assets/env/dead_tree_trunk_02/dead_tree_trunk_02_1k.gltf',
  nettle:   '/assets/env/nettle_plant/nettle_plant_1k.gltf'
};
const TEX_FILES = {
  grassDiff: '/assets/env/tex/leafy_grass_diff_1k.jpg',
  grassNor:  '/assets/env/tex/leafy_grass_nor_gl_1k.jpg',
  groundDiff:'/assets/env/tex/grass_ground_diff_1k.jpg',
  groundNor: '/assets/env/tex/grass_ground_nor_gl_1k.jpg',
  pathDiff:  '/assets/env/tex/grass_path_2_diff_1k.jpg',
  pathNor:   '/assets/env/tex/grass_path_2_nor_gl_1k.jpg',
  concDiff:  '/assets/env/tex/concrete_diff_1k.jpg',
  concNor:   '/assets/env/tex/concrete_nor_gl_1k.jpg'
};

/* Poly Haven files bundle several variants (aged/rust/LOD) as separate
   root nodes — keep exactly one variant per prop. */
const PROP_FILTER = {
  hydrant:  (n) => !n.includes('_aged'),
  trashcan: (n) => !n.includes('_rust'),
  grass:    (n) => n === 'grass_medium_01_mid_a_LOD0',
  nettle:   (n) => n === 'nettle_plant_medium_a_LOD0'
};

const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
const propCache = new Map();
const texCache = new Map();

function loadProp(id) {
  if (!PROP_FILES[id]) return Promise.resolve(null);
  if (!propCache.has(id)) {
    propCache.set(id, new Promise((res) => {
      gltfLoader.load(PROP_FILES[id], (g) => {
        const root = g.scene;
        const keep = PROP_FILTER[id];
        if (keep) {
          [...root.children].forEach(c => { if (!keep(c.name)) root.remove(c); });
        }
        root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        res(root);
      }, undefined, () => res(null));   /* any failure → primitive fallback */
    }));
  }
  return propCache.get(id);
}
function loadTex(key, repeat, srgb) {
  if (!TEX_FILES[key]) return Promise.resolve(null);
  if (!texCache.has(key)) {
    texCache.set(key, new Promise((res) => {
      texLoader.load(TEX_FILES[key], (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        res(t);
      }, undefined, () => res(null));
    }));
  }
  return texCache.get(key).then((t) => {
    if (!t) return null;
    const c = t.clone();                 /* per-use repeat without races */
    c.needsUpdate = true;
    c.repeat.set(repeat[0], repeat[1]);
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    if (srgb) c.colorSpace = THREE.SRGBColorSpace;
    return c;
  });
}
/* normalise any prop to a target world height, feet on y=0 */
function fitToHeight(obj, h) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  if (!isFinite(size.y) || size.y <= 0) return;
  const s = h / size.y;
  obj.scale.setScalar(s);
  box.setFromObject(obj);
  obj.position.y -= box.min.y;           /* ground the prop */
}
/* normalise by the longest HORIZONTAL dimension (fallen logs, benches) */
function fitToLength(obj, len) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const m = Math.max(size.x, size.z);
  if (!isFinite(m) || m <= 0) return;
  obj.scale.setScalar(len / m);
  box.setFromObject(obj);
  obj.position.y -= box.min.y;
}
/* clone a cached prop into the scene — fit: {h} height or {len} length */
function place(g, src, x, z, ry = 0, fit = 0) {
  if (!src) return null;
  const c = src.clone(true);
  if (typeof fit === 'object' && fit.len) fitToLength(c, fit.len);
  else if (fit) fitToHeight(c, fit);
  c.position.x = x; c.position.z = z;
  c.rotation.y = ry;
  g.add(c);
  return c;
}

/* async upgrades per environment — run after the sync builder */
const upgradePromises = new Map();
let envDirty = null;
export function setEnvDirty(fn) { envDirty = fn; }
export function envPropsReady(id) { return upgradePromises.get(id) || Promise.resolve(); }

export const ENVIRONMENTS = [
  { id: 'studio',     label: '🎞️ Studio',     icon: '🎞️' },
  { id: 'bedroom',    label: '🛏️ Bedroom',    icon: '🛏️' },
  { id: 'livingroom', label: '🛋️ Living Room',icon: '🛋️' },
  { id: 'kitchen',    label: '🍳 Kitchen',    icon: '🍳' },
  { id: 'office',     label: '💼 Office',     icon: '💼' },
  { id: 'school',     label: '🏫 School',     icon: '🏫' },
  { id: 'street',     label: '🏙️ Street',    icon: '🏙️' },
  { id: 'shop',       label: '🏪 Shop',       icon: '🏪' },
  { id: 'park',       label: '🌳 Park',       icon: '🌳' }
];

/* sky / background color per environment */
export const ENV_BG = {
  studio: '#efeaff', bedroom: '#39305c', livingroom: '#dcecff',
  kitchen: '#ffeef0', office: '#e8eef5', school: '#e6f4ff',
  street: '#bfe3ff', shop: '#fff2df', park: '#cdeeff'
};

/* ============================================================
   Phase 3 — cinematic lighting presets per environment
   (sun position/color/power, sky bounce, depth haze, exposure)
   ============================================================ */
export const ENV_LIGHT = {
  studio:     { sun: [4, 7, 3.5],   sunHex: '#ffffff', sunI: 2.0, hemiSky: '#ffffff', hemiGnd: '#b9aee0', hemiI: 0.5,  fillI: 0.45, fog: null,    exposure: 1.05 },
  bedroom:    { sun: [-3, 4.5, 2],  sunHex: '#ffd2a8', sunI: 1.1, hemiSky: '#cfc4ee', hemiGnd: '#6a5a48', hemiI: 0.45, fillI: 0.25, fog: null,    exposure: 1.02 },
  livingroom: { sun: [3, 5, 3],     sunHex: '#fff1dd', sunI: 1.6, hemiSky: '#eaf3ff', hemiGnd: '#8a7a66', hemiI: 0.55, fillI: 0.35, fog: null,    exposure: 1.03 },
  kitchen:    { sun: [3, 5.5, 2.5], sunHex: '#fff7ee', sunI: 1.7, hemiSky: '#ffffff', hemiGnd: '#a09a96', hemiI: 0.6,  fillI: 0.35, fog: null,    exposure: 1.04 },
  office:     { sun: [3, 6, 3],     sunHex: '#f4f8ff', sunI: 1.7, hemiSky: '#f0f5ff', hemiGnd: '#8b8f99', hemiI: 0.6,  fillI: 0.35, fog: null,    exposure: 1.0 },
  school:     { sun: [3, 5, 3],     sunHex: '#fff4e0', sunI: 1.6, hemiSky: '#eaf6ff', hemiGnd: '#96866a', hemiI: 0.55, fillI: 0.35, fog: null,    exposure: 1.03 },
  street:     { sun: [5, 6, 4],     sunHex: '#fff0d0', sunI: 1.9, hemiSky: '#cfe8ff', hemiGnd: '#7a7a72', hemiI: 0.6,  fillI: 0.35, fog: [34, 95],  exposure: 1.06, rimI: 0.55 },
  shop:       { sun: [3, 5, 3],     sunHex: '#fff3e2', sunI: 1.6, hemiSky: '#fff0dd', hemiGnd: '#9a8a74', hemiI: 0.55, fillI: 0.35, fog: null,    exposure: 1.03 },
  park:       { sun: [6, 5.5, 4],   sunHex: '#fff2cf', sunI: 2.7, hemiSky: '#d6f0ff', hemiGnd: '#6f9a58', hemiI: 0.42, fillI: 0.28, fog: [36, 110], exposure: 1.07, rimI: 0.6 }
};

/* ============================================================
   time-of-day modifiers — a storyboard beat can request
   day | dawn | dusk | night for the SAME environment.
   ============================================================ */
export const TIME_MOD = {
  day:   { mul: 1,    hemi: 1,    exp: 1,    sunY: 1,   sun: null,      envMul: 1 },
  dawn:  { mul: 0.85, hemi: 0.9,  exp: 1.0,  sunY: 0.5, sun: '#ffc9a0', envMul: 0.75 },
  dusk:  { mul: 0.75, hemi: 0.75, exp: 0.97, sunY: 0.4, sun: '#ff9d6e', envMul: 0.6 },
  night: { mul: 0.42, hemi: 0.5,  exp: 0.9,  sunY: 0.7, sun: '#a8bcff', envMul: 0.35 }
};

/* ---------- helpers ---------- */
const mat = (hex, kind) => makeMat(hex, kind || 'prop');
function box(w, h, d, hex, x, y, z, ry = 0, parent, shadows = true, kind) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex, kind));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  if (shadows) { m.castShadow = true; m.receiveShadow = true; }
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, hex, x, y, z, parent, seg = 10, kind) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(hex, kind));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function sph(r, hex, x, y, z, parent, seg = 10, kind) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), mat(hex, kind));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
/* floor + two walls (standard room shell) */
function room(g, floorHex, wallHex, opts = {}) {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), mat(floorHex, 'floor'));
  f.rotation.x = -Math.PI / 2;
  f.receiveShadow = true;
  g.add(f);
  if (opts.backWall !== false) {
    const bw = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), mat(wallHex));
    bw.position.set(0, 2.5, -5);
    bw.receiveShadow = true;
    g.add(bw);
  }
  if (opts.sideWall !== false) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), mat(wallHex));
    sw.position.set(-5, 2.5, 0);
    sw.rotation.y = Math.PI / 2;
    sw.receiveShadow = true;
    g.add(sw);
  }
}
function windowOnWall(g, x, y, z, ry = 0) {
  const w = new THREE.Group();
  w.position.set(x, y, z);
  w.rotation.y = ry;
  box(1.3, 1.1, 0.08, '#eef6ff', 0, 0, 0, 0, w, false);
  box(1.1, 0.9, 0.1, '#9fd8ff', 0, 0, 0.01, 0, w, false);
  box(0.07, 0.9, 0.12, '#eef6ff', 0, 0, 0.02, 0, w, false);
  box(1.1, 0.07, 0.12, '#eef6ff', 0, 0, 0.02, 0, w, false);
  g.add(w);
}
function tree(g, x, z, s = 1) {
  const t = new THREE.Group();
  cyl(0.09 * s, 0.13 * s, 1 * s, '#7a4a21', x, 0.5 * s, z, t, 7);
  sph(0.55 * s, '#3faa4f', x, 1.25 * s, z, t, 9);
  sph(0.4 * s, '#4cc25e', x + 0.3 * s, 1.05 * s, z + 0.1 * s, t, 8);
  sph(0.36 * s, '#37963f', x - 0.28 * s, 1.1 * s, z - 0.08 * s, t, 8);
  g.add(t);
  return t;
}
function plant(g, x, z) {
  cyl(0.13, 0.1, 0.24, '#d9825f', x, 0.12, z, g, 8);
  sph(0.19, '#3faa4f', x, 0.38, z, g, 8);
  sph(0.14, '#4cc25e', x + 0.1, 0.5, z, g, 8);
}
function lamp(g, x, z) {
  cyl(0.03, 0.05, 1.3, '#4a4a55', x, 0.65, z, g, 7);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.24, 10), mat('#ffd98a', 'glow'));
  shade.position.set(x, 1.4, z);
  g.add(shade);
}

/* ============================================================
   the builders
   ============================================================ */
const BUILDERS = {

  /* neutral photo-studio backdrop */
  studio(g) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), mat('#f3efff'));
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true; g.add(f);
    const bw = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), mat('#e4dbff'));
    bw.position.set(0, 3.5, -5); bw.receiveShadow = true; g.add(bw);
    /* low display platform (thin so feet stay grounded on top) */
    cyl(2.1, 2.2, 0.03, '#ffffff', 0, 0.015, 0, g, 26);
    // softboxes (decorative lights)
    box(0.5, 0.8, 0.12, '#fff7dd', -3.4, 2.2, -2.6, 0.5, g, false);
    box(0.5, 0.8, 0.12, '#fff7dd', 3.4, 2.2, -2.6, -0.5, g, false);
    /* light stands so the softboxes read as equipment, not floating */
    cyl(0.02, 0.04, 1.8, '#3a3a44', -3.4, 0.9, -2.6, g, 6);
    cyl(0.02, 0.04, 1.8, '#3a3a44', 3.4, 0.9, -2.6, g, 6);
    /* backdrop sweep line + two floor markers for depth */
    box(16, 0.06, 0.06, '#d9cff5', 0, 0.03, -4.96, 0, g, false);
    cyl(0.5, 0.5, 0.012, '#d8d2f0', -3.2, 0.012, 2.4, g, 20, false);
    cyl(0.5, 0.5, 0.012, '#d8d2f0', 3.2, 0.012, 2.4, g, 20, false);
    /* potted plant — a touch of life in the empty corners */
    plant(g, -4.6, -4.2);
    plant(g, 4.6, -4.2);
  },

  bedroom(g) {
    room(g, '#8a6a4f', '#54487a');
    // bed
    box(1.9, 0.35, 2.6, '#7a4a2a', -2.6, 0.18, -1.6, 0, g);
    box(1.75, 0.22, 2.4, '#f4f4f8', -2.6, 0.46, -1.6, 0, g);
    box(1.75, 0.1, 1.5, '#ef476f', -2.6, 0.6, -1.05, 0, g);
    box(0.7, 0.16, 0.4, '#ffe9a8', -2.6, 0.62, -2.6, 0, g);   // pillow
    box(1.9, 1.1, 0.14, '#7a4a2a', -2.6, 0.9, -2.85, 0, g);   // headboard
    // nightstand + lamp
    box(0.6, 0.5, 0.5, '#9a6b45', -1.3, 0.25, -2.5, 0, g);
    lamp(g, -1.3, -2.5);
    // wardrobe
    box(1.1, 2, 0.6, '#9a6b45', 2.6, 1, -4.5, 0, g);
    box(0.06, 1.8, 0.06, '#e8c9a0', 2.6, 1, -4.18, 0, g);
    // rug + window
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20), mat('#c77dbb'));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0.6, 0.012, 0.6); g.add(rug);
    windowOnWall(g, 1.4, 1.9, -4.93);
  },

  livingroom(g) {
    room(g, '#b08a62', '#cfe0f2');
    // sofa
    box(2.6, 0.5, 1.1, '#3a86ff', 0, 0.3, -2.9, 0, g);
    box(2.6, 0.7, 0.28, '#2f6fd0', 0, 0.75, -3.3, 0, g);
    box(0.28, 0.55, 1.1, '#2f6fd0', -1.3, 0.55, -2.9, 0, g);
    box(0.28, 0.55, 1.1, '#2f6fd0', 1.3, 0.55, -2.9, 0, g);
    box(0.6, 0.3, 0.14, '#ffd166', -0.6, 0.66, -3.05, 0.2, g); // cushions
    box(0.6, 0.3, 0.14, '#06d6a0', 0.55, 0.66, -3.05, -0.15, g);
    // TV + stand
    box(2, 0.4, 0.5, '#4a4a55', 0, 0.2, 1.8, 0, g);
    box(1.7, 0.95, 0.1, '#14121f', 0, 1.1, 1.8, 0, g);
    box(1.5, 0.78, 0.04, '#4dd7ff', 0, 1.1, 1.74, 0, g, false, 'glow');
    // coffee table
    box(1.3, 0.1, 0.7, '#9a6b45', 0, 0.45, -0.6, 0, g);
    box(0.08, 0.4, 0.08, '#7a4a2a', -0.55, 0.2, -0.85, 0, g);
    box(0.08, 0.4, 0.08, '#7a4a2a', 0.55, 0.2, -0.85, 0, g);
    box(0.08, 0.4, 0.08, '#7a4a2a', -0.55, 0.2, -0.35, 0, g);
    box(0.08, 0.4, 0.08, '#7a4a2a', 0.55, 0.2, -0.35, 0, g);
    // rug, plant, lamp
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.7, 22), mat('#ef476f'));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.012, -0.7); g.add(rug);
    plant(g, -4, -4);
    lamp(g, 4, -3.6);
    windowOnWall(g, -4.93, 1.9, 1.5, Math.PI / 2);
  },

  kitchen(g) {
    room(g, '#d8d8de', '#ffe3e6');
    // counter run
    box(5.4, 0.9, 0.7, '#f4f4f8', -0.6, 0.45, -4.4, 0, g);
    box(5.4, 0.08, 0.78, '#4a4a55', -0.6, 0.94, -4.4, 0, g);
    // cabinets above
    box(3.4, 0.7, 0.4, '#ffd9a0', -1.4, 1.9, -4.55, 0, g);
    box(0.05, 0.6, 0.05, '#b98a50', -0.6, 1.9, -4.33, 0, g, false);
    // sink
    box(0.8, 0.06, 0.5, '#c9ced8', -1.6, 0.97, -4.4, 0, g, false);
    cyl(0.03, 0.03, 0.3, '#9fb4c7', -1.6, 1.12, -4.6, g, 6);
    // stove
    box(0.9, 0.05, 0.6, '#2b2b30', 1.1, 0.98, -4.4, 0, g, false);
    sph(0.09, '#ef476f', 0.85, 1.02, -4.3, g, 7);
    sph(0.09, '#f78c33', 1.35, 1.02, -4.3, g, 7);
    // fridge
    box(1, 1.9, 0.8, '#e8f1f8', 3.6, 0.95, -4.3, 0, g);
    box(0.08, 0.5, 0.06, '#9fb4c7', 3.2, 1.35, -3.88, 0, g, false);
    box(0.08, 0.35, 0.06, '#9fb4c7', 3.2, 0.6, -3.88, 0, g, false);
    // table
    cyl(0.7, 0.7, 0.08, '#9a6b45', 0.4, 0.75, 0.8, g, 16);
    cyl(0.07, 0.1, 0.72, '#7a4a2a', 0.4, 0.37, 0.8, g, 8);
    windowOnWall(g, -1.6, 2, -4.93);
  },

  office(g) {
    room(g, '#c9ccd4', '#dfe7f2');
    // two desks
    for (const dx of [-2.2, 1.4]) {
      box(1.8, 0.08, 0.9, '#e8e2d8', dx, 0.74, -3.4, 0, g);
      box(0.08, 0.7, 0.8, '#8d99ae', dx - 0.8, 0.37, -3.4, 0, g);
      box(0.08, 0.7, 0.8, '#8d99ae', dx + 0.8, 0.37, -3.4, 0, g);
      // monitor
      box(0.7, 0.45, 0.06, '#2b2b30', dx, 1.06, -3.5, 0, g);
      box(0.6, 0.35, 0.03, '#4dd7ff', dx, 1.06, -3.46, 0, g, false);
      box(0.06, 0.14, 0.06, '#8d99ae', dx, 0.85, -3.5, 0, g);
      // chair
      box(0.5, 0.08, 0.5, '#4a4a55', dx, 0.47, -2.6, 0, g);
      box(0.5, 0.55, 0.08, '#4a4a55', dx, 0.8, -2.85, 0, g);
      cyl(0.04, 0.04, 0.4, '#2b2b30', dx, 0.23, -2.6, g, 7);
    }
    // shelf with files
    box(1.6, 1.8, 0.4, '#8d99ae', -4.5, 0.9, -2, 0, g);
    for (let i = 0; i < 6; i++) {
      box(0.16, 0.3, 0.24, ['#ef476f', '#3a86ff', '#06d6a0', '#ffd166', '#8338ec', '#f78c33'][i],
        -4.9 + (i % 3) * 0.3, 0.55 + Math.floor(i / 3) * 0.75, -1.9, 0, g, false);
    }
    // door
    box(1, 2.2, 0.1, '#b5838d', 4.4, 1.1, -4.9, 0, g);
    sph(0.05, '#ffd166', 4.05, 1.1, -4.82, g, 7);
    windowOnWall(g, 1.4, 2, -4.93);
  },

  school(g) {
    room(g, '#d9c9a3', '#e8f3ff');
    // blackboard
    box(3.6, 1.5, 0.1, '#2f6f4f', -1, 1.9, -4.9, 0, g);
    box(3.8, 0.1, 0.16, '#9a6b45', -1, 1.1, -4.88, 0, g);
    box(1.2, 0.06, 0.05, '#ffffff', -1.6, 2.2, -4.83, 0, g, false);
    box(0.8, 0.05, 0.05, '#ffffff', -0.7, 1.9, -4.83, 0, g, false);
    // desks 2×2
    for (const dx of [-2.2, 0.6]) for (const dz of [-1.6, 0.6]) {
      box(1.1, 0.07, 0.6, '#e8c9a0', dx, 0.7, dz, 0, g);
      box(0.07, 0.65, 0.5, '#8d99ae', dx - 0.45, 0.35, dz, 0, g);
      box(0.07, 0.65, 0.5, '#8d99ae', dx + 0.45, 0.35, dz, 0, g);
      box(0.45, 0.07, 0.45, '#4a86c8', dx, 0.42, dz + 0.6, 0, g);
      box(0.45, 0.5, 0.07, '#4a86c8', dx, 0.7, dz + 0.8, 0, g);
    }
    // clock
    cyl(0.24, 0.24, 0.06, '#ffffff', 2.6, 2.6, -4.88, g, 14).rotation.x = Math.PI / 2;
    // teacher desk
    box(1.6, 0.8, 0.7, '#9a6b45', 2.8, 0.4, -3.6, 0, g);
    windowOnWall(g, -4.93, 1.9, 0, Math.PI / 2);
    windowOnWall(g, -4.93, 1.9, -2.4, Math.PI / 2);
  },

  street(g) {
    // ground + road
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), mat('#7ec850'));
    grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; g.add(grass);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 4.4), mat('#5a5a66'));
    road.rotation.x = -Math.PI / 2; road.position.y = 0.02; road.receiveShadow = true; g.add(road);
    // sidewalks
    box(16, 0.12, 1.2, '#c9c9d2', 0, 0.06, 2.9, 0, g, false);
    box(16, 0.12, 1.2, '#c9c9d2', 0, 0.06, -2.9, 0, g, false);
    // crosswalk
    for (let i = -3; i <= 3; i++) box(0.5, 0.02, 3.6, '#f4f4f8', i * 0.8, 0.035, 0, 0, g, false);
    // buildings
    box(3.4, 4.4, 3, '#ef7f8f', -4.6, 2.2, -5.4, 0, g);
    box(3, 3.4, 3, '#7fb2e5', -0.8, 1.7, -5.8, 0, g);
    box(3.6, 5, 3, '#f7b267', 3.6, 2.5, -5.2, 0, g);
    // windows on buildings
    for (const [bx, by, bz, cols] of [[-4.6, 1.4, -3.88, 3], [-4.6, 3, -3.88, 3], [3.6, 1.6, -3.68, 3], [3.6, 3.4, -3.68, 3], [-0.8, 1.6, -4.28, 2]]) {
      for (let c = 0; c < cols; c++) box(0.55, 0.7, 0.06, '#ffe9a8', bx - 0.9 + c * 0.9, by, bz, 0, g, false);
    }
    // lampposts (primitive fallback — replaced by the GLB lamp)
    const fbLamps = new THREE.Group();
    for (const lx of [-2.6, 2.6]) {
      cyl(0.06, 0.09, 3, '#4a4a55', lx, 1.5, 2.9, fbLamps, 8);
      sph(0.16, '#ffd98a', lx, 3.1, 2.9, fbLamps, 8, 'glow');
    }
    g.add(fbLamps);
    // trees behind sidewalks
    const fbTrees = [tree(g, -6.4, -2.4, 0.9), tree(g, 6.2, -2.6, 0.85), tree(g, 6.5, 2.6, 0.8)];

    g.userData.streetRefs = { ground: grass, fbLamps, fbTrees };
  },

  shop(g) {
    room(g, '#e8d9c3', '#fff0dc');
    // storefront window (left wall opening look)
    box(0.1, 2.6, 4.6, '#bfe3ff', -4.9, 1.5, -0.4, 0, g, false);
    box(0.14, 0.12, 4.8, '#5b3a1e', -4.88, 2.8, -0.4, 0, g, false);
    // shelves with products (right wall)
    for (let s = 0; s < 3; s++) {
      box(0.5, 0.08, 3.4, '#c9956b', 4.5, 0.6 + s * 0.75, -1.4, 0, g);
      for (let i = 0; i < 6; i++) {
        const colors = ['#ef476f', '#3a86ff', '#06d6a0', '#ffd166', '#8338ec', '#f78c33'];
        box(0.3, 0.34, 0.34, colors[(i + s) % 6], 4.4, 0.82 + s * 0.75, -2.9 + i * 0.58, 0, g, false);
      }
    }
    // counter + register
    box(2.6, 0.95, 0.7, '#9a6b45', -1, 0.48, 1.9, 0, g);
    box(2.6, 0.07, 0.8, '#e8c9a0', -1, 0.98, 1.9, 0, g);
    box(0.4, 0.3, 0.3, '#4a4a55', -1.7, 1.16, 1.9, 0, g);
    box(0.3, 0.1, 0.06, '#06d6a0', -1.7, 1.2, 1.73, 0, g, false);
    // sign
    box(3, 0.6, 0.12, '#ef476f', -1, 3.1, -4.85, 0, g, false);
    box(2.6, 0.3, 0.06, '#ffffff', -1, 3.1, -4.77, 0, g, false);
    // door
    box(1.1, 2.3, 0.1, '#5b3a1e', 2.4, 1.15, -4.88, 0, g);
    sph(0.05, '#ffd166', 2.0, 1.1, -4.8, g, 7);
    // mat
    box(1.4, 0.03, 0.8, '#06d6a0', 2.4, 0.02, -4.1, 0, g, false);
    plant(g, -4, 2.6);
  },

  park(g) {
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat('#7ec850'));
    grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; g.add(grass);
    // path
    const path = new THREE.Mesh(new THREE.PlaneGeometry(3, 80), mat('#e0c9a0'));
    path.rotation.x = -Math.PI / 2; path.position.y = 0.015; path.receiveShadow = true; g.add(path);
    // trees (primitive fallback — replaced by GLB trunks when they load)
    const fbTrees = [
      tree(g, -4, -3.5, 1.15),
      tree(g, 4.2, -3, 1.05),
      tree(g, -4.6, 2.5, 0.95),
      tree(g, 4.8, 3, 1.1),
      tree(g, -2.6, -6, 0.9)
    ];
    // bench
    const benchG = new THREE.Group();
    box(1.7, 0.1, 0.5, '#9a6b45', -2.4, 0.48, -0.8, 0.3, benchG);
    box(1.7, 0.5, 0.08, '#9a6b45', -2.32, 0.8, -1.04, 0.3, benchG);
    box(0.1, 0.45, 0.45, '#4a4a55', -3.1, 0.22, -0.55, 0.3, benchG);
    box(0.1, 0.45, 0.45, '#4a4a55', -1.7, 0.22, -1.02, 0.3, benchG);
    g.add(benchG);
    // fountain — low stone basin + reflective water (textured in the upgrade)
    const fount = new THREE.Group();
    fount.position.set(4.6, 0, -2.4);   /* back-right: background depth, never blocks the cast */
    const basin = cyl(1.15, 1.28, 0.36, '#a8adb3', 0, 0.18, 0, fount, 26);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.0, 26),
      new THREE.MeshStandardMaterial({ color: '#2f7f96', roughness: 0.12, metalness: 0.1 }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.34; water.receiveShadow = true;
    fount.add(water);
    const fcol = cyl(0.13, 0.17, 0.6, '#9aa0a6', 0, 0.62, 0, fount, 14);
    const fbowl = cyl(0.32, 0.1, 0.14, '#a8adb3', 0, 0.97, 0, fount, 16);
    g.add(fount);
    // flowers → replaced by real plants in the GLB upgrade
    // picnic blanket — muted wool plaid, not toy pink
    box(1.6, 0.03, 1.6, '#9c4a44', -1.4, 0.02, 3.4, 0.4, g, false);
    box(1.6, 0.035, 0.34, '#e8d9bd', -1.4, 0.025, 3.4, 0.4, g, false);
    box(0.34, 0.035, 1.6, '#e8d9bd', -1.4, 0.025, 3.4, 0.4, g, false);

    /* refs for the async GLB upgrade */
    g.userData.parkRefs = { ground: grass, path, fbTrees, benchG, fount: { stone: [basin, fcol, fbowl], water } };
  }
};

/* ============================================================
   Phase 3.5 — SIT ANCHORS per environment
   Where a character can sit: seat position (x, z), facing yaw,
   and dy = world height offset so the seated model rests ON the
   seat surface (butt lands exactly on the cushion at any age).
   ============================================================ */
export const SEATS = {
  livingroom: [
    { x: -0.6, z: -2.75, yaw: 0,   T: 0.55 },  // sofa — left cushion
    { x: 0.55, z: -2.75, yaw: 0,   T: 0.55 }   // sofa — right cushion
  ],
  park: [
    { x: -2.4, z: -0.78, yaw: 17,  T: 0.53 }   // bench (rotated 0.3 rad)
  ],
  bedroom: [
    { x: -1.8, z: -1.2,  yaw: 90,  T: 0.57 }   // edge of the bed
  ],
  office: [
    { x: -2.2, z: -2.6,  yaw: 180, T: 0.51 },  // desk chair (left)
    { x: 1.4,  z: -2.6,  yaw: 180, T: 0.51 }   // desk chair (right)
  ],
  school: [
    { x: -2.2, z: -1.0,  yaw: 180, T: 0.46 },
    { x: 0.6,  z: -1.0,  yaw: 180, T: 0.46 },
    { x: -2.2, z: 1.2,   yaw: 180, T: 0.46 },
    { x: 0.6,  z: 1.2,   yaw: 180, T: 0.46 }
  ]
};

/* ============================================================
   ASYNC GLB / TEXTURE UPGRADES
   ------------------------------------------------------------
   The builders above create the scene instantly (primitive
   fallback). These upgrades then swap in real models, PBR
   ground textures and props once the files are local.
   ============================================================ */

async function upgradePark(g) {
  const R = g.userData.parkRefs;
  if (!R) return;
  const [bench, shrub, grassClump, tree1, tree2, nettle,
         gDiff, gNor, pDiff, pNor] = await Promise.all([
    loadProp('bench'), loadProp('shrub'),
    loadProp('grass'), loadProp('tree1'), loadProp('tree2'), loadProp('nettle'),
    loadTex('groundDiff', [26, 26], true), loadTex('groundNor', [26, 26], false),
    loadTex('pathDiff', [1, 26], true), loadTex('pathNor', [1, 26], false)
  ]);

  /* --- PBR ground + path --- */
  if (gDiff) {
    R.ground.material = new THREE.MeshStandardMaterial({
      map: gDiff, normalMap: gNor || null, roughness: 1, metalness: 0,
      color: '#a8d188'                 /* tint the dry grass photo back to lush green */
    });
    R.ground.receiveShadow = true;
  }
  if (pDiff) {
    R.path.material = new THREE.MeshStandardMaterial({
      map: pDiff, normalMap: pNor || null, roughness: 1, metalness: 0,
      color: '#d9c39a'                /* warm the gravel toward sunlit earth */
    });
    R.path.position.y = 0.02;             /* keep above the textured grass */
    R.path.receiveShadow = true;
  }

  /* --- real park bench (keeps the SEATS sit-anchor in sync) --- */
  if (bench) {
    const b = bench.clone(true);
    b.position.set(-3.4, 0, -2.6);
    b.rotation.y = 0.55;
    g.add(b);
    /* find the seat node → sit anchor exactly on it */
    let seatNode = null;
    b.traverse(o => { if (!seatNode && o.name === 'seat') seatNode = o; });
    if (seatNode) {
      seatNode.updateWorldMatrix(true, false);
      const wp = new THREE.Vector3().setFromMatrixPosition(seatNode.matrixWorld);
      /* raycast down onto the bench for the true seat height */
      const rc = new THREE.Raycaster(new THREE.Vector3(wp.x, 2, wp.z), new THREE.Vector3(0, -1, 0));
      const hits = rc.intersectObject(b, true);
      const S = SEATS.park && SEATS.park[0];
      if (S) {
        S.x = wp.x; S.z = wp.z;
        if (hits.length) S.T = hits[0].point.y + 0.01;
      }
    }
    R.benchG.visible = false;             /* primitive bench retires */
  }

  /* --- autumn logs/trees replace the green sphere trees --- */
  if (tree1 || tree2) {
    R.fbTrees.forEach(t => { t.visible = false; });
    place(g, tree1, -4.6, -4.6, 0.6, { len: 4.6 });
    place(g, tree2, 5.2, -4.4, -1.9, { len: 4.0 });
    place(g, tree1, -5.6, 2.8, 2.6, { len: 3.6 });
  }

  /* --- shrubs, grass clumps, nettles along the path --- */
  if (shrub) {
    place(g, shrub, -3.2, -1.9, 0.4, 0.95);
    place(g, shrub, 3.6, -2.4, 2.1, 0.8);
    place(g, shrub, -4.4, 1.2, 1.2, 1.05);
    place(g, shrub, 4.6, 1.6, -0.6, 0.85);
    place(g, shrub, 2.2, 4.4, 2.8, 0.9);
  }
  if (grassClump) {
    const spots = [[-1.9, -4.5], [1.9, -3.2], [-1.8, 1.4], [1.85, 2.6], [-2.1, 4.6],
                   [2.2, 0.4], [-1.9, -1.2], [3.2, 3.6], [-3.6, -0.4], [4.2, -0.8]];
    spots.forEach(([x, z], i) => place(g, grassClump, x, z, i * 1.7, 0.32 + (i % 3) * 0.06));
  }
  if (nettle) {
    place(g, nettle, -2.6, -5.4, 0.5, 0.5);
    place(g, nettle, 2.7, -5.0, 2.2, 0.45);
    place(g, nettle, -5.4, -1.4, 1.1, 0.55);
    place(g, nettle, 5.4, 0.6, -0.8, 0.5);
  }

  /* --- street furniture: lamp + hydrant + bin --- */
  const [lamp2, hydrant, trash, conc, concN] = await Promise.all([
    loadProp('lamp'), loadProp('hydrant'), loadProp('trashcan'),
    loadTex('concDiff', [3, 1.5], true), loadTex('concNor', [3, 1.5], false)
  ]);

  /* --- fountain: real concrete instead of flat grey --- */
  if (conc && R.fount) {
    R.fount.stone.forEach(m => {
      m.material = new THREE.MeshStandardMaterial({
        map: conc, normalMap: concN || null, roughness: 0.92, metalness: 0
      });
      m.receiveShadow = true;
    });
  }

  if (lamp2) {
    place(g, lamp2, 3.4, -4.6, -0.4, 3.4);
    place(g, lamp2, -3.6, 4.8, 2.7, 3.4);
  }
  if (hydrant) place(g, hydrant, 2.1, -1.6, 0.7, 0.72);
  if (trash) place(g, trash, -2.05, -3.4, 0.3, 0.92);
}

async function upgradeStreet(g) {
  const R = g.userData.streetRefs;
  if (!R) return;
  const [lamp, hydrant, trash, shrub, gDiff] = await Promise.all([
    loadProp('lamp'), loadProp('hydrant'), loadProp('trashcan'),
    loadProp('shrub'), loadTex('grassDiff', [5, 5], true)
  ]);
  if (gDiff) {
    R.ground.material = new THREE.MeshStandardMaterial({ map: gDiff, roughness: 1, metalness: 0 });
    R.ground.receiveShadow = true;
  }
  if (lamp) {
    R.fbLamps.visible = false;
    place(g, lamp, -2.6, 2.9, Math.PI, 3.6);
    place(g, lamp, 2.6, 2.9, Math.PI, 3.6);
  }
  if (hydrant) place(g, hydrant, -4.4, 2.6, 0.4, 0.72);
  if (trash) place(g, trash, 4.6, 2.7, -0.5, 0.92);
  if (shrub) {
    place(g, shrub, -5.6, -2.2, 0.8, 0.9);
    place(g, shrub, 5.8, -2.4, 2.4, 0.85);
  }
}

const UPGRADES = { park: upgradePark, street: upgradeStreet };

/* ---------------- cache (build once, reuse forever) ---------------- */
const cache = new Map();

export function buildEnvironment(id) {
  if (cache.has(id)) return cache.get(id);
  const g = new THREE.Group();
  g.name = 'env:' + id;
  const fn = BUILDERS[id] || BUILDERS.studio;
  fn(g);
  cache.set(id, g);
  /* kick off the GLB/texture upgrade once; notify the viewer when done */
  if (UPGRADES[id] && !upgradePromises.has(id)) {
    upgradePromises.set(id, UPGRADES[id](g)
      .catch(() => {})
      .then(() => { if (envDirty) envDirty(); }));
  }
  return g;
}
