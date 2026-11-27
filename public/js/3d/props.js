/* ============================================================
   WE Edits Animation Studio · props.js
   ------------------------------------------------------------
   Real 3D objects characters can pick up, carry and hand over
   (Phase 5 · Test 3 — object interaction). Every prop:
   - sits ON the floor at rest (base at y = 0)
   - has a hold offset so it rides the hand anchor naturally
   - is plain geometry + shared material factory (cheap on 8 GB)
   ============================================================ */
import * as THREE from 'three';
import { makeMat } from './materials.js';

/* geometry helpers ------------------------------------------- */
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function sph(r, mat, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/* per-kind build + how the prop sits in a hand ---------------- */
export const PROP_KINDS = ['bag', 'book', 'gift', 'ball', 'cup', 'phone', 'box', 'flower', 'cake', 'balloon'];

const BUILD = {
  bag() {
    const g = new THREE.Group();
    const body = makeMat('#b06a3f', 'cloth');
    const dark = makeMat('#7a462a', 'cloth');
    g.add(box(0.24, 0.26, 0.13, body, 0, 0.14, 0));
    g.add(box(0.24, 0.05, 0.13, dark, 0, 0.275, 0));           /* flap   */
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 14, Math.PI), dark);
    handle.position.set(0, 0.3, 0);
    handle.castShadow = true;
    g.add(handle);
    return g;
  },
  book() {
    const g = new THREE.Group();
    const cover = makeMat('#2f6fb0', 'cloth');
    const pages = makeMat('#f4efe2', 'cloth');
    g.add(box(0.2, 0.035, 0.26, cover, 0, 0.02, 0));
    g.add(box(0.185, 0.03, 0.24, pages, 0.006, 0.02, 0));
    g.add(box(0.03, 0.04, 0.26, cover, -0.09, 0.02, 0));       /* spine */
    return g;
  },
  gift() {
    const g = new THREE.Group();
    const wrap = makeMat('#c8455a', 'cloth');
    const rib = makeMat('#f2d16b', 'prop');
    g.add(box(0.2, 0.16, 0.2, wrap, 0, 0.08, 0));
    g.add(box(0.05, 0.17, 0.21, rib, 0, 0.08, 0));
    g.add(box(0.21, 0.17, 0.05, rib, 0, 0.08, 0));
    const knot = sph(0.035, rib, 0, 0.175, 0, 10);
    g.add(knot);
    return g;
  },
  ball() {
    const g = new THREE.Group();
    const b = sph(0.11, makeMat('#e8a13c', 'prop'), 0, 0.11, 0, 16);
    g.add(b);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 20), makeMat('#f7f2e6', 'prop'));
    stripe.position.y = 0.11;
    stripe.rotation.x = Math.PI / 2;
    stripe.castShadow = true;
    g.add(stripe);
    return g;
  },
  cup() {
    const g = new THREE.Group();
    const mug = makeMat('#e8e2d6', 'prop');
    g.add(cyl(0.05, 0.042, 0.11, mug, 0, 0.055, 0));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 12), mug);
    handle.position.set(0.055, 0.06, 0);
    handle.castShadow = true;
    g.add(handle);
    const coffee = cyl(0.042, 0.042, 0.008, makeMat('#4a2f1e', 'prop'), 0, 0.105, 0);
    g.add(coffee);
    return g;
  },
  phone() {
    const g = new THREE.Group();
    const body = makeMat('#25282e', 'metal');
    g.add(box(0.075, 0.15, 0.014, body, 0, 0.075, 0));
    g.add(box(0.065, 0.13, 0.004, makeMat('#6fb7e8', 'glow'), 0, 0.075, 0.009));
    return g;
  },
  box() {
    const g = new THREE.Group();
    const card = makeMat('#b98a52', 'prop');
    g.add(box(0.26, 0.2, 0.2, card, 0, 0.1, 0));
    g.add(box(0.27, 0.03, 0.21, makeMat('#9a7043', 'prop'), 0, 0.2, 0));
    return g;
  },
  flower() {
    const g = new THREE.Group();
    const stem = cyl(0.008, 0.008, 0.3, makeMat('#3f7a3a', 'cloth'), 0, 0.15, 0, 8);
    g.add(stem);
    const leaf = box(0.07, 0.01, 0.03, makeMat('#3f7a3a', 'cloth'), 0.035, 0.14, 0);
    leaf.rotation.z = 0.5;
    g.add(leaf);
    const pet = makeMat('#e2698c', 'prop');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(sph(0.03, pet, Math.cos(a) * 0.035, 0.31, Math.sin(a) * 0.035, 8));
    }
    g.add(sph(0.028, makeMat('#f2d16b', 'prop'), 0, 0.315, 0, 8));
    return g;
  },
  cake() {
    const g = new THREE.Group();
    const plate = cyl(0.14, 0.14, 0.015, makeMat('#dfe3e8', 'metal'), 0, 0.008, 0);
    g.add(plate);
    g.add(cyl(0.1, 0.1, 0.09, makeMat('#f0d9c0', 'prop'), 0, 0.06, 0));
    g.add(cyl(0.101, 0.101, 0.03, makeMat('#e88fa5', 'prop'), 0, 0.09, 0));  /* icing */
    const can = cyl(0.006, 0.006, 0.06, makeMat('#f4efe2', 'prop'), 0, 0.135, 0, 8);
    g.add(can);
    g.add(sph(0.014, makeMat('#f2b134', 'glow'), 0, 0.17, 0, 8));            /* flame */
    return g;
  },
  balloon() {
    const g = new THREE.Group();
    const b = sph(0.13, makeMat('#e2698c', 'prop'), 0, 0.42, 0, 16);
    b.scale.y = 1.18;
    g.add(b);
    const knot = cyl(0.012, 0.02, 0.03, makeMat('#e2698c', 'prop'), 0, 0.27, 0, 8);
    g.add(knot);
    const str = cyl(0.004, 0.004, 0.26, makeMat('#f4efe2', 'prop'), 0, 0.13, 0, 6);
    g.add(str);
    return g;
  }
};

/* how the prop rests in a hand: [pos, rot] local to handR ----- */
const HOLD = {
  bag:    { pos: [0, -0.16, 0.01], rot: [0, 0, 0] },
  book:   { pos: [0, -0.03, 0.08], rot: [-0.5, 0, 0] },
  gift:   { pos: [0, -0.05, 0.08], rot: [0, 0, 0] },
  ball:   { pos: [0, -0.05, 0.06], rot: [0, 0, 0] },
  cup:    { pos: [0, -0.03, 0.07], rot: [0, 0, 0] },
  phone:  { pos: [0, -0.03, 0.06], rot: [-0.4, 0, 0] },
  box:    { pos: [0, -0.06, 0.09], rot: [0, 0, 0] },
  flower: { pos: [0, -0.08, 0.05], rot: [0.3, 0, 0] },
  cake:   { pos: [0, -0.04, 0.1],  rot: [0, 0, 0] },
  balloon:{ pos: [0, 0.06, 0.04],  rot: [0, 0, 0] }
};

export function holdOf(kind) {
  return HOLD[kind] || HOLD.box;
}

/* build a prop group (caller adds it to the scene) ------------ */
export function makeProp(kind) {
  const build = BUILD[kind] || BUILD.box;
  const g = build();
  g.name = 'prop-' + kind;
  g.userData.kind = kind;
  return g;
}

/* which prop does this sentence talk about? ------------------- */
const WORDS = [
  ['bag',     ['bag', 'backpack', 'purse']],
  ['book',    ['book', 'books', 'read']],
  ['gift',    ['gift', 'present']],
  ['ball',    ['ball']],
  ['cup',     ['cup', 'mug', 'coffee', 'tea']],
  ['phone',   ['phone']],
  ['box',     ['box', 'package']],
  ['flower',  ['flower', 'flowers', 'rose']],
  ['cake',    ['cake']],
  ['balloon', ['balloon']]
];

export function propKindFor(text) {
  const t = (text || '').toLowerCase();
  for (const [kind, words] of WORDS) {
    if (words.some(w => t.includes(w))) return kind;
  }
  return null;
}

/* scene-level fallback: a hand-held prop from the beat's list -- */
const HAND_HELD = new Set(['bag', 'book', 'gift', 'ball', 'cup', 'phone', 'box', 'flower', 'cake', 'balloon']);
export function fallbackProp(propList) {
  const hit = (propList || []).find(p => HAND_HELD.has(p));
  return hit || null;
}
