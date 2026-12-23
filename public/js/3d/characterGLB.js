/* ============================================================
   WE Edits Animation Studio · characterGLB.js
   ------------------------------------------------------------
   Cinematic GLB character adapter.

   Loads high-detail rigged human models (Grab3D, CC0) and
   exposes them through the EXACT same rig contract the rest of
   the app already uses (see character.js), so every existing
   feature — 21 animations, blend, expressions, blink, lip-sync,
   props in hand, gaze — keeps working unchanged.

   How the retarget works
   ----------------------
   The app's animations were authored on the primitive rig, whose
   joint frames are all world-aligned at rest (identity local
   rotations). This module builds a hidden PRIM-STYLE PROXY rig
   (same hierarchy, same rest positions, identity rotations);
   animations write to the proxies exactly as before. A flush
   step then maps each proxy onto the real GLB bone using

       grabWorld = primAnimatedWorld · grabRestWorld
       boneLocal = grabParentWorld⁻¹ · grabWorld

   which applies the animation's world-frame deltas on top of the
   skeleton's own natural rest pose (A-pose standing) — exact
   rest preservation and anatomically correct joint axes.

   Face: the Grab3D faces are detailed painted textures, so a
   layered 3D face rig (eyelids, brows, openable mouth) is
   attached to the head bone in PRIM HEAD COORDINATES so the
   contract's absolute values (brow y = 0.085, lid rest −0.47 …)
   remain valid unchanged.
   ============================================================ */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { makeMat } from './materials.js';
import { defaultParams, primHeight, HAIR_COLORS, SKIN_HEX } from './character.js?v=33';
/* casting.js is dependency-free (no THREE) — no import cycle */
import { outfitModelFor, pickModelFor } from './casting.js?v=30';
import { attachAccessories, disposeAccessories } from './accessories.js?v=42';

/* ---------------- model catalogue (CC0 · grab3d.com) ----------------
   Phase 5: 16 rigged models covering all NINE character categories
   with outfit-specific variants (all share the same 24-bone
   mixamorig-style skeleton as BONE_MAP). The robot entry is LEGACY
   only — kept so old projects still build; it is hidden from the
   library UI. */
export const MODEL_LIST = [
  /* face.dy — VERTICAL ANCHOR CALIBRATION (Phase 5, pixel-verified).
     The face rig + head accessories ride the head bone + cfg.face
     offset. On most GLBs the head bone sits ~one eye-to-mouth BELOW
     the baked face, which put the prim mouth at the chin/neck and
     the glasses across the mouth (verified against rendered sheets
     of all 15 pooled models). dy is world metres: raised per model
     by its eye-to-mouth distance (≈4.5% of body height). man and
     businessman were already aligned and keep the original value. */
  { id: 'man',        label: '🧑 Man',      file: 'man.glb',
    faceTone: '#d8a57f', brow: '#33261c', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.72, ry: 0 } },
  { id: 'woman',      label: '👩 Woman',    file: 'woman.glb',
    faceTone: '#e9bb98', brow: '#4a3226', face: { dx: 0.004, dy: 0.0695, dz: 0.03, s: 0.70, ry: 0 } },
  { id: 'child',      label: '🧒 Child',    file: 'child.glb',
    faceTone: '#f0c49f', brow: '#4a3226', face: { dx: 0.004, dy: 0.0465, dz: 0, s: 0.78, ry: 0 } },
  { id: 'elderlyMan', label: '🧓 Senior',   file: 'elderly-man.glb',
    faceTone: '#d2a07c', brow: '#6b6259', face: { dx: 0.004, dy: 0.0695, dz: 0, s: 0.72, ry: 0 } },
  { id: 'robot',      label: '🤖 Robot',    file: 'robot.glb',
    faceTone: '#9fb4c7', brow: '#4a5a6a', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.72, ry: 0 } },
  /* ---- Phase 4 completion models (lazy-loaded, see ensureModels) ---- */
  { id: 'manInTshirt',   label: '👕 T-Shirt Man',   file: 'man-in-t-shirt-rigged.glb',
    faceTone: '#d8a57f', brow: '#33261c', face: { dx: 0.004, dy: 0.0695, dz: 0.1, mz: -0.1, s: 0.72, ry: 0 } },
  { id: 'womanInSweater', label: '🧶 Sweater Woman', file: 'woman-in-sweater-rigged.glb',
    faceTone: '#e9bb98', brow: '#4a3226', face: { dx: 0.004, dy: 0.0695, dz: 0, s: 0.70, ry: 0 } },
  { id: 'businessman',    label: '💼 Businessman',   file: 'businessman-rigged.glb',
    faceTone: '#dbab84', brow: '#33261c', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.72, ry: 0 } },
  { id: 'businessWoman',  label: '💼 Businesswoman', file: 'business-woman-rigged.glb',
    faceTone: '#eab893', brow: '#4a3226', face: { dx: 0.004, dy: 0.0695, dz: 0.03, s: 0.70, ry: 0 } },
  { id: 'hoodieTeen',     label: '🧥 Hoodie Teen',   file: 'hoodie-teen-rigged.glb',
    faceTone: '#ecc09b', brow: '#4a3226', face: { dx: 0.004, dy: 0.0615, dz: 0, s: 0.76, ry: 0 } },
  { id: 'teenCharacter',  label: '🎒 Teen Boy',      file: 'teen-character-rigged.glb',
    faceTone: '#ecc09b', brow: '#33261c', face: { dx: 0.004, dy: 0.0615, dz: 0, s: 0.76, ry: 0 } },
  { id: 'teenGirl',       label: '🎀 Teen Girl',     file: 'teen-girl-rigged.glb',
    faceTone: '#f0c49f', brow: '#4a3226', face: { dx: 0.004, dy: 0.0615, dz: 0, s: 0.76, ry: 0 } },
  { id: 'babyCharacter',  label: '👶 Baby',          file: 'baby-character-rigged.glb',
    faceTone: '#f6cfae', brow: '#7a6552', face: { dx: 0.004, dy: 0.0365, dz: 0, s: 0.82, ry: 0 } },
  { id: 'elderlyWoman',   label: '👵 Senior Woman',  file: 'elderly-woman-rigged.glb',
    faceTone: '#e2b494', brow: '#6b6259', face: { dx: 0.004, dy: 0.0695, dz: 0, s: 0.72, ry: 0 } },
  { id: 'fisherman',      label: '🎣 Fisherman',     file: 'fisherman-rigged.glb',
    faceTone: '#d2a07c', brow: '#6b6259', face: { dx: 0.004, dy: 0.09, dz: 0.06, mz: -0.06, s: 0.72, ry: 0 } },
  { id: 'judge',          label: '⚖️ Judge',         file: 'judge-rigged.glb',
    faceTone: '#dfae8a', brow: '#6b6259', face: { dx: 0.004, dy: 0.09, dz: 0.06, mz: -0.06, s: 0.72, ry: 0 } }
];

/* proxy joint → GLB bone (Grab3D mixamorig-style skeleton) */
const BONE_MAP = [
  ['hips', 'Hips'], ['spine', 'Spine01'], ['head', 'neck'],
  ['shL', 'LeftArm'], ['elL', 'LeftForeArm'],
  ['shR', 'RightArm'], ['elR', 'RightForeArm'],
  ['hipL', 'LeftUpLeg'], ['knL', 'LeftLeg'],
  ['hipR', 'RightUpLeg'], ['knR', 'RightLeg']
];

/* prim rest positions (mirror character.js) for the proxy rig */
const PRIM_HIPS_Y = 0.675;
const PRIM_REST = {
  hips: [0, PRIM_HIPS_Y, 0],
  spine: [0, 0, 0], head: [0, 0.47, 0],
  shL: [-0.185, 0.36, 0], elL: [0, -0.26, 0],
  shR: [0.185, 0.36, 0], elR: [0, -0.26, 0],
  hipL: [-0.085, -0.02, 0], knL: [0, -0.34, 0],
  hipR: [0.085, -0.02, 0], knR: [0, -0.34, 0]
};

const loader = new GLTFLoader();
const protos = Object.create(null);       // modelId → { scene, grabH, cfg }
let preloadPromise = null;

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* which GLB does this character use?
   Priority: explicit model → robot skin → SCRIPT outfit (the model
   that actually wears that garment) → category pool (deterministic
   per name so cast members never collide) → age/gender fallbacks. */
export function resolveModel(p) {
  if (p.model && p.model !== 'auto' && MODEL_LIST.some(m => m.id === p.model)) return p.model;
  if (p.skin === 'robot') return 'robot';
  if (p.outfit) {
    const om = outfitModelFor(p.outfit, p.category);
    if (om && MODEL_LIST.some(m => m.id === om)) return om;
  }
  if (p.category) {
    const cm = pickModelFor(p.category, p.name);
    if (cm && MODEL_LIST.some(m => m.id === cm)) return cm;
  }
  if (p.age === 'child') return 'child';
  if (p.age === 'senior') return 'elderlyMan';
  return (hashStr(p.name || 'x') & 1) ? 'woman' : 'man';
}

/* ---------------- preload (async, once) ----------------
   Phase 4 completion: only the ORIGINAL 5 models preload eagerly
   (~65 MB). The 11 outfit/age models (~13 MB each) load on demand
   through ensureModels() so first paint stays 8 GB-RAM friendly.
   Phase 5: the robot is NOT eager any more — the library is human
   only; legacy projects that still hold a robot character load
   robot.glb on demand through the normal ensureModels() path. */
const EAGER_IDS = new Set(['man', 'woman', 'child', 'elderlyMan']);
const loading = Object.create(null);       // id → Promise<proto|null>
const loadFailed = new Map();              // id → error message (visible, NOT silent)

function loadOne(m) {
  if (protos[m.id]) return Promise.resolve(protos[m.id]);
  if (loading[m.id]) return loading[m.id];
  loadFailed.delete(m.id);                 /* a new attempt clears the old failure */
  loading[m.id] = loader.loadAsync('assets/models/' + m.file)
    .then((g) => {
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      protos[m.id] = {
        scene: g.scene,
        grabH: Math.max(0.4, box.max.y - box.min.y),
        /* Grab3D rigs are origin-at-hips: feet sit at box.min.y
           (≈ −0.9 m). The wrapper lifts the model so feet land
           on y = 0 without touching flush math (model space). */
        grabMinY: box.min.y,
        cfg: m
      };
      return protos[m.id];
    })
    .catch((e) => {
      console.warn('[GLB] load failed for', m.file, e && e.message);
      loadFailed.set(m.id, (e && e.message) || 'unknown network error');
      delete loading[m.id];          /* allow a retry later */
      return null;
    });
  return loading[m.id];
}

export function preloadGLBCharacters() {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all(MODEL_LIST.filter((m) => EAGER_IDS.has(m.id)).map(loadOne));
  return preloadPromise;
}

/* lazy-load specific models (used before a scene builds its cast);
   resolves when every requested model is ready or failed (never
   rejects — a failed model simply keeps its primitive fallback). */
export function ensureModels(ids) {
  const want = [...new Set((ids || []).filter((id) =>
    MODEL_LIST.some((m) => m.id === id)))];
  return Promise.all(want.map((id) =>
    loadOne(MODEL_LIST.find((m) => m.id === id))));
}

export function glbReady(id) { return !!(protos[id] && protos[id].scene); }

/* FIX 1 (character-quality regression): build paths used to guess.
   Now every caller can ask what state a model is in and either wait
   (idle/loading), retry (failed) or show a real error — never a
   silent low-quality stand-in. */
export function modelLoadState(id) {
  if (protos[id] && protos[id].scene) return 'ready';
  if (!MODEL_LIST.some((m) => m.id === id)) return 'unknown';
  if (loadFailed.has(id)) return 'failed';
  if (loading[id]) return 'loading';
  return 'idle';                    /* known model, not requested yet */
}
export function modelFileOf(id) {
  const m = MODEL_LIST.find((x) => x.id === id);
  return m ? m.file : null;
}
export function modelErrorOf(id) { return loadFailed.get(id) || null; }
export function clearModelFailure(id) {
  loadFailed.delete(id);
  delete loading[id];
}

/* debug handle: inspect pristine (never-flushed) prototypes */
if (typeof window !== 'undefined') window.__glbProtos = protos;

/* ============================================================
   Script-driven garment tinting (Phase 4 completion)
   ------------------------------------------------------------
   The GLB atlas is ONE 2048² texture with a single material, so
   outfit COLOUR from the script ("a navy-blue suit") is applied by
   recolouring the baked baseColor toward the target: the DOMINANT
   non-skin hue of the atlas shifts to the target while every
   pixel keeps its own shading (folds, seams, knit patterns).
   Skin-hue pixels are protected unless the target is itself warm.
   Results are cached per modelId+tint and shared by instances.
   ============================================================ */
const tintCache = new Map();        // "modelId|#hex" → THREE.CanvasTexture
const tintPending = new Map();      // "modelId|#hex" → Promise<tex|null>

/* FIX: deliberately broad. This model's skin is SALMON (hue 8–14°)
   and desaturated in highlights - the old window (h 12–50) let the
   FACE into the "garment" pass, which won the dominant-hue vote
   (domHue 6° instead of the navy suit's 228°) and painted the whole
   face pink. Warm hues 340–55 with skin-like saturation/lightness
   are now treated as skin by BOTH passes.
   FIX 2 (baby model): the s <= 0.68 cap let SATURATED salmon skin
   (blush, lips, the baby's rich cheek tone, s up to ~0.8) escape the
   guard. Those pixels both WON the dominant-hue vote (domHue 18° =
   skin instead of the sage romper's 84°) and were then recoloured by
   the pass-2 shift — so a blue tint painted the face/hands/feet blue
   while the actual garment stayed un-tinted. Saturated warm pixels
   with skin-range lightness are skin too; guard them as well. */
function isSkinHSL(h, s, l) {
  const warm = h <= 55 || h >= 340;
  if (!warm) return false;
  if (s > 0.68) return l >= 0.45 && l <= 0.95;   /* saturated salmon / blush / lips */
  return s >= 0.10 && l >= 0.24 && l <= 0.90;
}

const _hsl = { h: 0, s: 0, l: 0 };
function rgbToHsl(r, g, b, out) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  out.l = l;
  if (mx === mn) { out.h = 0; out.s = 0; return out; }
  const d = mx - mn;
  out.s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  out.h = h * 60;
  return out;
}

const _rgb = { r: 0, g: 0, b: 0 };
function hslToRgb(h, s, l, out) {
  h = (((h % 360) + 360) % 360) / 360;
  if (s === 0) { const v = Math.round(l * 255); out.r = out.g = out.b = v; return out; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  out.r = Math.round(hk(h + 1 / 3) * 255);
  out.g = Math.round(hk(h) * 255);
  out.b = Math.round(hk(h - 1 / 3) * 255);
  return out;
}

function recolorGarment(data, targetHex) {
  const t = srgbHsl(targetHex);
  const tHue = t.h;
  const isWarm = (h) => h <= 60 || h >= 330;
  /* dark warm = hair, brows, shoes, leather, deep skin shadows */
  const isDarkWarm = (h, l) => (h <= 55 || h >= 345) && l < 0.45;
  /* light warm = skin / blouse highlights that must stay put */
  const isWarmLight = (h, s, l) => isWarm(h) && l >= 0.55 && s <= 0.68;

  /* pass 1 — dominant GARMENT hue (12° bins, saturation-weighted).
     Skin (broad guard), dark warm tones and warm light highlights are
     excluded so neither hair nor face can win the vote. */
  const bins = new Float64Array(30);
  for (let i = 0; i < data.length; i += 4) {
    const c = rgbToHsl(data[i], data[i + 1], data[i + 2], _hsl);
    if (c.s < 0.12 || c.l < 0.06 || c.l > 0.97) continue;
    if (isSkinHSL(c.h, c.s, c.l)) continue;
    if (isDarkWarm(c.h, c.l)) continue;
    if (isWarmLight(c.h, c.s, c.l)) continue;
    bins[Math.min(29, (c.h / 12) | 0)] += c.s;
  }
  let dom = 0;
  for (let i = 1; i < 30; i++) if (bins[i] > bins[dom]) dom = i;
  const hasDom = bins[dom] > 0;
  const domHue = dom * 12 + 6;

  /* pass 2 — shift the garment toward the target */
  for (let i = 0; i < data.length; i += 4) {
    const c = rgbToHsl(data[i], data[i + 1], data[i + 2], _hsl);
    if (isDarkWarm(c.h, c.l)) continue;            /* hair / shoes / shadows */
    if (isSkinHSL(c.h, c.s, c.l)) continue;        /* face & hands stay safe */
    if (c.s < 0.10) {
      /* near-grey pixels (most dark suits are s≈0.05): give them
         the target HUE with moderated saturation, keeping their own
         lightness so folds, seams and prints survive. Warm greys are
         left alone — they are desaturated skin highlights / sclera. */
      if (c.l >= 0.10 && c.l <= 0.90) {
        if (isWarm(c.h)) continue;
        const ns = Math.min(0.6, t.s * 0.55);
        const o = hslToRgb(tHue, ns, c.l, _rgb);
        data[i] = o.r; data[i + 1] = o.g; data[i + 2] = o.b;
      }
      continue;
    }
    if (!hasDom) continue;
    if (isWarmLight(c.h, c.s, c.l)) continue;      /* skin/blouse highlights */
    let dh = c.h - domHue;
    if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
    if (Math.abs(dh) > 34) continue;          // not part of the garment
    /* hue snaps mostly to the target (±35 % of its pattern
       variance); saturation/lightness blend toward the target so
       folds, seams and prints survive */
    const nh = tHue + dh * 0.35;
    const ns = c.s + (t.s - c.s) * 0.6;
    const nl = c.l + (t.l - c.l) * 0.45;
    const o = hslToRgb(nh, Math.min(1, Math.max(0, ns)),
                       Math.min(1, Math.max(0, nl)), _rgb);
    data[i] = o.r; data[i + 1] = o.g; data[i + 2] = o.b;
  }
}

/* target colour → HSL in TRUE sRGB. (THREE.Color#getHSL works in
   the linear working space while ColorManagement is on, which
   skewed every tint target — "deep skin" #7d4a2e came out as a
   salmon-pink face. No THREE involved here on purpose.) */
function srgbHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  const v = m ? parseInt(m[1], 16) : 0;
  const r = ((v >> 16) & 255) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return { h: 0, s: 0, l };
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

/* FIX 3 — reference-image skin tone: shift ONLY skin-hue pixels of
   the atlas toward the detected tone, keeping each pixel's own
   shading (shadow, blush, pores) so faces still read as real skin.
   Runs BEFORE recolorGarment (see tintTextureAsync): the skin tone
   is established first, and the garment pass's broadened skin guard
   then keeps the freshly-coloured face out of the garment recolour
   — previously the garment pass pinked the face and the skin pass
   could no longer recognise those pixels as skin. */
function recolorSkin(data, targetHex) {
  const t = srgbHsl(targetHex);          /* true-sRGB HSL — see srgbHsl() */
  const tHue = t.h;
  for (let i = 0; i < data.length; i += 4) {
    const c = rgbToHsl(data[i], data[i + 1], data[i + 2], _hsl);
    if ((c.h <= 55 || c.h >= 345) && c.l < 0.30) continue;  /* brows/lashes/deep hair stay */
    if (!isSkinHSL(c.h, c.s, c.l)) continue;
    let dh = c.h - tHue;
    if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
    const nh = tHue + dh * 0.35;               /* keep natural hue variance */
    const ns = c.s + (t.s - c.s) * 0.5;
    const nl = c.l + (t.l - c.l) * 0.55;       /* lightness → target tone   */
    const o = hslToRgb(nh, Math.min(1, Math.max(0, ns)),
                       Math.min(1, Math.max(0, nl)), _rgb);
    data[i] = o.r; data[i + 1] = o.g; data[i + 2] = o.b;
  }
}

function tintTextureAsync(modelId, tintHex, srcTex, skinHex) {
  const key = modelId + '|' + (tintHex || '') + '|' + (skinHex || '');
  if (tintCache.has(key)) return Promise.resolve(tintCache.get(key));
  if (tintPending.has(key)) return tintPending.get(key);
  const img = srcTex && srcTex.image;
  if (!img || !img.width) return Promise.resolve(null);
  const pr = (async () => {
    await null;                       // yield a frame first (build stays smooth)
    try {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const id = g.getImageData(0, 0, c.width, c.height);
      /* ORDER MATTERS: skin first, garment second. The garment
         pass's broadened skin guard then protects the face the skin
         pass just coloured — running garment first used to paint the
         face with the top colour, after which the skin pass no
         longer recognised it as skin (pink face could never recover). */
      if (skinHex) recolorSkin(id.data, skinHex);   /* reference-image skin tone */
      if (tintHex) recolorGarment(id.data, tintHex);
      g.putImageData(id, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      /* match the source exactly (glTF textures upload unflipped,
         sRGB-encoded) so the atlas lands on the same UVs */
      tex.colorSpace = srcTex.colorSpace;
      tex.flipY = srcTex.flipY;
      tex.wrapS = srcTex.wrapS; tex.wrapT = srcTex.wrapT;
      tex.anisotropy = srcTex.anisotropy || 1;
      tex.needsUpdate = true;
      tintCache.set(key, tex);
      return tex;
    } catch (e) {
      console.warn('[GLB] tint failed for', key, e && e.message);
      tintPending.delete(key);        // allow a retry
      return null;
    }
  })();
  tintPending.set(key, pr);
  return pr;
}

/* Phase 5 · snapshot helper: resolves when the tinted atlas for
   this actor is in the tint cache (or immediately when there is
   nothing to tint). Library previews must never capture the
   untinted first frame of a costume. */
export function awaitTint(modelId, tintHex, skinHex) {
  const key = modelId + '|' + (tintHex || '') + '|' + (skinHex || '');
  if (tintCache.has(key)) return Promise.resolve(tintCache.get(key));
  if (tintPending.has(key)) return tintPending.get(key);
  return Promise.resolve(null);
}

/* ============================================================
   build — synchronous (uses preloaded prototype)
   ============================================================ */
export function tryBuildGLB(rawParams) {
  const p = defaultParams(rawParams);
  const id = resolveModel(p);
  const proto = protos[id];
  if (!proto || !proto.scene) return null;
  try {
    return assemble(proto, p, id);
  } catch (e) {
    console.warn('[GLB] build failed for', id, e);
    return null;
  }
}

function assemble(proto, p, modelId) {
  const cfg = proto.cfg;
  const clone = skeletonClone(proto.scene);
  clone.updateMatrixWorld(true);

  /* ---- capture REST world of every bone (model space) ----
     restM / restMinv are kept so costume accessories can be placed
     AFTER the rig has flushed (bone matrices are no longer rest
     by then) — see rig.attachTo. */
  const bones = new Map();          // name → bone
  const restQ = [];                 // world quaternion per bone (index = boneList idx)
  const restP = [];                 // world position per bone
  const restM = [];                 // world MATRIX per bone (rest, pre-flush)
  const restMinv = [];
  const boneList = [];
  clone.traverse((o) => {
    if (!o.isBone) return;
    boneList.push(o);
    bones.set(o.name, o);
    restQ.push(o.getWorldQuaternion(new THREE.Quaternion()));
    restP.push(o.getWorldPosition(new THREE.Vector3()));
    restM.push(o.matrixWorld.clone());
    restMinv.push(o.matrixWorld.clone().invert());
  });
  const idxOf = new Map(boneList.map((b, i) => [b, i]));

  /* ---- prim-style proxy rig (identity rotations = world frames) ---- */
  const proxyRoot = new THREE.Group();
  const mk = (parent, name) => {
    const g = new THREE.Group();
    g.name = 'px_' + name;
    const r = PRIM_REST[name];
    g.position.set(r[0], r[1], r[2]);
    parent.add(g);
    return g;
  };
  const px = { hips: mk(proxyRoot, 'hips') };
  px.spine = mk(px.hips, 'spine');
  px.head = mk(px.spine, 'head');
  px.shL = mk(px.spine, 'shL'); px.elL = mk(px.shL, 'elL');
  px.shR = mk(px.spine, 'shR'); px.elR = mk(px.shR, 'elR');
  px.hipL = mk(px.hips, 'hipL'); px.knL = mk(px.hipL, 'knL');
  px.hipR = mk(px.hips, 'hipR'); px.knR = mk(px.hipR, 'knR');

  /* ---- bone mapping (skip gracefully if a rig differs) ---- */
  const map = new Map();            // bone name → proxy object
  for (const [proxy, boneName] of BONE_MAP) {
    if (bones.has(boneName)) map.set(boneName, px[proxy]);
  }
  if (!map.has('Hips')) return null;   // incompatible skeleton

  /* ---- flush plan: every bone, parents first ---- */
  const plan = boneList.map((b, i) => {
    let pIdx = -1;
    let par = b.parent;
    while (par && par !== clone) {
      if (idxOf.has(par)) { pIdx = idxOf.get(par); break; }
      par = par.parent;
    }
    /* rest world quaternion of the DIRECT parent — used when the
       parent chain contains no bone (Hips → Armature). The Armature
       node is static relative to the clone, so its rest quat stays
       valid forever (it is NOT always identity: rigs may have a
       rotated root node). */
    const parRestQ = new THREE.Quaternion();
    if (b.parent && b.parent !== clone) b.parent.getWorldQuaternion(parRestQ);
    return { i, bone: b, proxy: map.get(b.name) || null, rest: restQ[i], pIdx, parRestQ };
  });

  /* ---- scale factor: prim units → real metres ---- */
  const ratio = proto.grabH / primHeight();

  /* ---- unit conversion ----------------------------------------
     Grab3D bones live under an Armature node scaled 0.01 (bones
     authored in centimetres: Hips local Y = 96.026 → world 0.96 m).
     Any POSITION written into a bone or bone-child frame must
     therefore be transformed by the INVERSE of the parent's rest
     world matrix (translation + rotation + scale) — copying raw
     metre values collapses the skeleton 100×. Rotations are
     unaffected (quaternion composition ignores scale). */
  const IDENTITY_M = new THREE.Matrix4();     // fallback: unscaled root
  const hipsBone0 = bones.get('Hips');
  const hipsParInv = (hipsBone0 && hipsBone0.parent && hipsBone0.parent !== clone)
    ? hipsBone0.parent.matrixWorld.clone().invert()
    : IDENTITY_M;

  /* ---- face rig in PRIM HEAD COORDINATES, anchored to Head bone ---- */
  const face = buildFaceRig(cfg);
  const headBone = bones.get('Head') || bones.get('head') || bones.get('neck');
  let anchor = face.anchor;
  if (headBone) {
    const hIdx = idxOf.get(headBone);
    const invQ = restQ[hIdx].clone().invert();       // model-aligned frame
    const off = new THREE.Vector3(cfg.face.dx, cfg.face.dy, cfg.face.dz);
    let ry = null;
    if (cfg.face.ry) {
      /* rotate the whole face in MODEL space (e.g. 180° if the
         character faces −Z): world rot must equal Ry exactly, so
         local = restQ⁻¹ · Ry (post-multiply, not premultiply) */
      ry = new THREE.Quaternion()
        .setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.face.ry);
      off.applyQuaternion(ry);
      anchor.quaternion.copy(invQ).multiply(ry);
    } else {
      anchor.quaternion.copy(invQ);
    }
    /* POSITION + SCALE in the head bone's local frame.
       The head bone's world frame carries the Armature's 0.01
       scale, so: (a) the metre-authored offset must go through the
       inverse rest matrix, and (b) the anchor itself must be
       SCALED UP by 1/0.01 so the prim-head-coordinate face rig
       renders at real size. cfg.face.s shrinks the prim face to
       match the realistic GLB skull. */
    const headM = headBone.matrixWorld;              // rest (pre-flush)
    const headMinv = headM.clone().invert();
    const wpos = off.clone().add(restP[hIdx]);       // wanted world point
    anchor.position.copy(wpos).applyMatrix4(headMinv);
    anchor.scale.setScalar((cfg.face.s || 1) / worldScaleOf(headM));
    headBone.add(anchor);
  } else {
    clone.add(anchor);
  }

  /* ---- hand anchors (props) — model-aligned frames at the palm ---- */
  const handL = makeHandAnchor(clone, bones, restQ, restP, idxOf, 'Left');
  const handR = makeHandAnchor(clone, bones, restQ, restP, idxOf, 'Right');

  /* ---- A-pose arm correction -------------------------------------
     Grab3D rigs rest in an A-pose (~28° abduction) which reads stiff
     when the prim animations assume arms hanging near-vertical.
     Pre-rotate each arm chain's WORLD rest by the difference, about
     the world Z axis: every bone of the chain gets the same world
     pre-rotation, so joint angles are preserved at rest and the
     whole limb swings rigidly inward about the shoulder. */
  for (const side of ['Left', 'Right']) {
    const sh = bones.get(side + 'Arm');
    const el = bones.get(side + 'ForeArm');
    const wr = bones.get(side + 'Hand');
    if (!sh || !el || !idxOf.has(sh) || !idxOf.has(el)) continue;
    const p0 = restP[idxOf.get(sh)];
    /* measure the FULL visible hang: shoulder → wrist (falls back to
       elbow for rigs without a hand bone) */
    const pe = (wr && idxOf.has(wr)) ? restP[idxOf.get(wr)] : restP[idxOf.get(el)];
    const dx = pe.x - p0.x, dy = pe.y - p0.y;
    if (dy >= 0) continue;                       // arm not hanging down
    const ang = Math.atan2(Math.abs(dx), -dy);   // abduction from vertical
    const target = 0.175;                        // ≈ 10° natural hang
    if (ang <= target) continue;
    const delta = ang - target;
    const corr = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1), (dx > 0 ? -1 : 1) * delta);
    for (const [, bn] of BONE_MAP) {
      if (bn !== side + 'Arm' && bn !== side + 'ForeArm') continue;
      const i = idxOf.get(bones.get(bn));
      restQ[i].premultiply(corr);
    }
  }

  /* ---- shadows & material sanity ---- */
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;          // skinned meshes: avoid pop-out
      const m = o.material;
      if (m && m.isMeshStandardMaterial) {
        if (m.roughness == null || m.roughness < 0.35) m.roughness = 0.62;
        m.metalness = modelId === 'robot' ? 0.75 : 0.0;
        m.envMapIntensity = 1.0;
      }
    }
  });

  /* ---- script-driven garment tint (Phase 4 completion) --------
     The atlas is a single material, so outfit COLOUR from the
     script is applied by recolouring the baked baseColor texture
     toward the target (skin-hue pixels protected). Each instance
     gets its OWN material clone so a tint never leaks to other
     characters sharing the model. */
  const instMats = [];
  const tintHex = p.tint || null;
  /* Phase pre-5 · Fix 3: the recolourer needs a HEX. Previously it
     read only p.skinTint, which reference-image analysis sets — a
     plain swatch click set p.skin (a tone ID) and changed NOTHING
     on the model. Resolve: exact photo tone wins, else the palette
     hex for the chosen tone. */
  const skinHex = p.skinTint || SKIN_HEX[p.skin] || null;
  if (tintHex || skinHex) {
    const key = modelId + '|' + (tintHex || '') + '|' + (skinHex || '');
    clone.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!m || !m.isMeshStandardMaterial || !m.map) return;
      const nm = m.clone();
      o.material = nm;
      instMats.push(nm);
      const cached = tintCache.get(key);
      if (cached) { nm.map = cached; nm.needsUpdate = true; return; }
      tintTextureAsync(modelId, tintHex, m.map, skinHex).then((tex) => {
        if (!tex || nm.userData.__dead) return;
        nm.map = tex;
        nm.needsUpdate = true;
      });
    });
  }

  /* ---- assemble groups: outer (app transform) → ageScale → GLB ----
     Per-model native-age tables: a model is rendered AT ITS OWN
     authentic size when the character's age matches it (babies stay
     baby-sized, teens teen-sized), and scaled only on mismatch —
     e.g. an adult model chosen for a child shrinks to 0.72. */
  const MODEL_AGE_SCALE = {
    babyCharacter:  { child: 1, teen: 1.7, adult: 2.3, senior: 2.2 },
    child:          { child: 1, teen: 1.2, adult: 1.45, senior: 1.4 },
    teenCharacter:  { child: 0.85, teen: 1, adult: 1.1, senior: 1.05 },
    teenGirl:       { child: 0.85, teen: 1, adult: 1.1, senior: 1.05 },
    hoodieTeen:     { child: 0.85, teen: 1, adult: 1.1, senior: 1.05 },
    elderlyMan:     { child: 0.72, teen: 0.9, adult: 1, senior: 1 },
    elderlyWoman:   { child: 0.72, teen: 0.9, adult: 1, senior: 1 },
    fisherman:      { child: 0.72, teen: 0.9, adult: 1, senior: 1 },
    judge:          { child: 0.72, teen: 0.9, adult: 1, senior: 1 }
  };
  const ageScale = MODEL_AGE_SCALE[modelId]
    ? (MODEL_AGE_SCALE[modelId][p.age] || 1)
    : ({ child: 0.72, teen: 0.9, adult: 1, senior: 0.97 }[p.age] || 1);
  /* Phase pre-5 · HEIGHT SYSTEM — measured native heights normalised
     to one believable scale per age band (all models stand on y=0,
     so scaling about the origin keeps feet planted):
       baby 0.85 < child 1.30 < teen ≤1.62 < adult F 1.65–1.70
       < adult M 1.78–1.80 (seniors: F 1.60 / M 1.75) */
  const HEIGHT_SCALE = {
    hoodieTeen:   0.953,   /* 1.70 → 1.62 */
    teenCharacter: 0.982,  /* 1.65 → 1.62 */
    judge:        0.952    /* 1.68 → 1.60 — senior women read shorter */
  };
  const heightScale = HEIGHT_SCALE[modelId] || 1;
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(ageScale * heightScale);
  /* lift so the feet rest on y = 0 (models are origin-at-hips) */
  inner.position.y = -(proto.grabMinY || 0) * ageScale * heightScale;
  inner.add(clone);
  outer.add(inner);

  /* ================= rig (exact contract) ================= */
  const faceMats = face.mats;
  const rig = {
    root: outer,
    hips: px.hips, spine: px.spine, head: px.head,
    shL: px.shL, shR: px.shR, elL: px.elL, elR: px.elR,
    hipL: px.hipL, hipR: px.hipR, knL: px.knL, knR: px.knR,
    handL, handR,
    eyeL: face.eyeL, eyeR: face.eyeR,
    browL: face.browL, browR: face.browR,
    mouthLine: face.mouthLine, mouthOpen: face.mouthOpen,
    lidUL: face.lidUL, lidUR: face.lidUR,
    lidLL: face.lidLL, lidLR: face.lidLR,
    hair: face.hair,
    base: { hipsY: PRIM_HIPS_Y },
    params: p,
    _mats: faceMats,
    _glb: modelId,
    _faceAnchor: anchor
  };

  /* ============ Phase 5 · costume attachment points ============
     _fit  — body size relative to a 1.75 m adult, so accessories
             scale with a baby/child/teen actor instead of floating
     attachTo — places a holder on a real bone using the REST
             matrices captured before the rig flushed (the bone has
             moved by now, its rest transform has not) */
  rig._fit = Math.max(0.3, (proto.grabH || 1.75) / 1.75);
  rig.attachTo = function attachTo(boneName, off) {
    let b = bones.get(boneName);
    if (!b) b = bones.get('Spine01') || bones.get('Hips');
    if (!b) return null;
    const i = idxOf.get(b);
    if (i == null) return null;
    const m = new THREE.Object3D();
    m.name = 'attach_' + (boneName || 'bone');
    m.quaternion.copy(restQ[i].clone().invert());      /* model-aligned frame */
    const wpos = (off || new THREE.Vector3()).clone().add(restP[i]);
    m.position.copy(wpos).applyMatrix4(restMinv[i]);   /* metres → bone local */
    m.scale.setScalar(1 / worldScaleOf(restM[i]));     /* metres render at size */
    b.add(m);
    return m;
  };
  /* Phase pre-5 · fitted hair piece — 'auto' gives girl categories
     on the shared androgynous meshes (child, teenCharacter,
     hoodieTeen, teenGirl) a readable silhouette; 'none' or an
     explicit piece always wins over the rule. */
  const hpVal = p.hairPiece || 'auto';
  let hp = '';
  if (hpVal !== 'auto') hp = hpVal === 'none' ? '' : hpVal;
  else {
    const femCat = p.category === 'femaleChild' || p.category === 'femaleTeen';
    const femHint = !p.category && (p.age === 'child' || p.age === 'teen') &&
      ['long', 'ponytail', 'bun'].indexOf(p.hairStyle) >= 0;
    if ((femCat || femHint) && ['child', 'teenCharacter', 'hoodieTeen', 'teenGirl'].indexOf(modelId) >= 0) {
      hp = (p.age === 'child' || p.category === 'femaleChild') ? 'hairBob' : 'hairPonytail';
    }
  }
  const accIds = (Array.isArray(p.extras) ? p.extras : []).slice();
  if (hp) accIds.push(hp);
  const hairHex = (HAIR_COLORS.find((h) => h.id === p.hairColor) || {}).hex || '#5b3a1e';
  rig._extras = attachAccessories(rig, accIds, { hairColor: hairHex });

  /* ================= flush: proxies → real bones ================= */
  const worlds = boneList.map(() => new THREE.Quaternion());
  const _q1 = new THREE.Quaternion();
  const _q2 = new THREE.Quaternion();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();

  rig.flush = function flush() {
    proxyRoot.updateMatrixWorld(true);
    for (const rec of plan) {
      /* bones with no bone parent (Hips → Armature) compose against
         the parent's STATIC rest quat, not identity — root nodes
         may be rotated */
      const pw = rec.pIdx >= 0 ? worlds[rec.pIdx] : rec.parRestQ;
      if (rec.proxy) {
        rec.proxy.getWorldQuaternion(_q1);            // prim animated world
        _q2.copy(_q1).multiply(rec.rest);             // grabWorld = Wp · Wr
        rec.bone.quaternion.copy(pw).invert().multiply(_q2);
        worlds[rec.i].copy(_q2);
      } else {
        /* unmapped bone keeps its rest local — follows the chain */
        worlds[rec.i].copy(pw).multiply(rec.bone.quaternion);
      }
    }
    /* hips position: prim delta → metres → Hips-local frame.
       restP is the world rest point; the inverse parent matrix
       converts world metres into the Armature's centimetre frame
       (÷ 0.01 → ×100), which is what keeps the legs on the floor. */
    const pp = px.hips.position;
    const hipsBone = bones.get('Hips');
    if (hipsBone) {
      const i = idxOf.get(hipsBone);
      _v1.set(pp.x, pp.y - PRIM_HIPS_Y, pp.z).multiplyScalar(ratio);
      _v2.copy(restP[i]).add(_v1);                    // wanted world point
      hipsBone.position.copy(_v2).applyMatrix4(hipsParInv);
    }
  };

  /* first flush so the model is in a valid rest state */
  rig.flush();
  clone.updateMatrixWorld(true);

  function applyExpression(rigRef, expr) {
    applyFaceExpression(rigRef || rig, expr || p.expression || 'neutral');
  }
  applyExpression(rig, p.expression);

  function dispose() {
    /* GLB geometry/materials are SHARED with the prototype — do not
       dispose them; only per-instance face rig resources, this
       instance's tinted material CLONES and the procedural costume
       accessories built for it. */
    if (outer.parent) outer.parent.remove(outer);
    instMats.forEach((m) => { m.userData.__dead = true; m.dispose(); });
    disposeAccessories(rig._extras);
    face.dispose();
  }

  return { group: outer, rig, params: p, applyExpression, dispose };
}

/* ---------------- hand anchors ---------------- */
function makeHandAnchor(clone, bones, restQ, restP, idxOf, side) {
  const wrist = bones.get(side + 'Hand');
  const a = new THREE.Object3D();
  a.name = 'hand' + (side === 'Left' ? 'L' : 'R');
  if (!wrist) return a;
  const mid = bones.get(side + 'HandMiddle1') || bones.get(side + 'HandIndex1');
  const wIdx = idxOf.get(wrist);
  const q = restQ[wIdx].clone().invert();            // model-aligned frame
  const target = restP[wIdx].clone();
  if (mid) {
    const mIdx = idxOf.get(mid);
    target.lerp(restP[mIdx], 0.45);                  // palm ≈ 45% toward knuckles
  } else {
    target.y -= 0.04;
  }
  a.quaternion.copy(q);
  /* metres → wrist-local frame (Armature scale 0.01) and scale the
     anchor up so props attached in metre units render real-size */
  const wM = wrist.matrixWorld;                      // rest (pre-flush)
  a.position.copy(target).applyMatrix4(wM.clone().invert());
  a.scale.setScalar(1 / worldScaleOf(wM));
  wrist.add(a);
  return a;
}

/* uniform world scale encoded in a matrix (Grab3D: 0.01) */
function worldScaleOf(m) {
  const e = m.elements;
  return (Math.hypot(e[0], e[1], e[2]) +
          Math.hypot(e[4], e[5], e[6]) +
          Math.hypot(e[8], e[9], e[10])) / 3;
}

/* ============================================================
   Face rig — built in PRIM HEAD COORDINATES (skull-centre
   origin, +Z forward) so character.js's contract values work
   unchanged: brow y = 0.085, lid rest rotation.x = −0.47,
   mouthOpen scale (1, 0.01, 1), mouthLine rotation.z = PI…
   ============================================================ */
function buildFaceRig(cfg) {
  const mats = [];
  const matSkin = makeMat(cfg.faceTone, 'skin');
  const matBrow = makeMat(cfg.brow, 'hair');
  const matMouth = makeMat('#8c2f39', 'prop');
  const matWhite = makeMat('#ffffff', 'eye');
  const matDark = makeMat('#26221f', 'dark');
  const matTongue = makeMat('#d56b7d', 'prop');
  const lipHex = '#' + new THREE.Color(cfg.faceTone).offsetHSL(0, 0.10, -0.13).getHexString();
  const matLip = makeMat(lipHex, 'skin');
  mats.push(matSkin, matBrow, matMouth, matWhite, matDark, matTongue, matLip);

  const anchor = new THREE.Group();
  anchor.name = 'faceAnchor';
  const hair = new THREE.Group();
  anchor.add(hair);

  const mkMesh = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    anchor.add(m);
    return m;
  };

  /* ---- eyes: eyelid shells only (painted eyes stay visible) ----
     PROPORTIONS: realistic adult face metrics (not the prim's
     cartoon skull). Anchor space → world = × face.s (0.72), so
     world eye separation = 2·0.042·0.72 ≈ 0.061 m ✓, lid radius
     ≈ 0.015 m ≈ real eyeball + margin. Blink sweeps lidU from
     rest rotation.x −0.47 to 1.75 (contract unchanged). */
  function makeEye(sx) {
    const g = new THREE.Group();
    g.position.set(0.042 * sx, 0.078, 0.105);
    const lidU = new THREE.Mesh(
      new THREE.SphereGeometry(0.019, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), matSkin);
    lidU.position.z = -0.008;
    lidU.rotation.x = -0.47;
    lidU.castShadow = false;
    g.add(lidU);
    const lidLo = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32), matSkin);
    lidLo.position.z = -0.007;
    lidLo.castShadow = false;
    g.add(lidLo);
    g.userData.lids = { u: lidU, lo: lidLo };
    anchor.add(g);
    return g;
  }
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);

  /* ---- brows (cover the painted brows; expressions move them).
     y stays 0.085 — the contract's absolute brow height. ---- */
  function makeBrow(sx) {
    const geo = new THREE.CapsuleGeometry(0.006, 0.036, 3, 6);
    geo.rotateZ(Math.PI / 2);
    const b = new THREE.Mesh(geo, matBrow);
    b.position.set(0.042 * sx, 0.085, 0.103);
    b.castShadow = false;
    anchor.add(b);
    return b;
  }
  const browL = makeBrow(-1);
  const browR = makeBrow(1);

  /* ---- closed-mouth line + lips (real mouth width ≈ 0.05 m) ---- */
  const mouthLine = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.008, 6, 14, Math.PI), matMouth);
  mouthLine.position.set(0, -0.013, 0.107);
  mouthLine.rotation.z = Math.PI;
  mouthLine.castShadow = false;
  anchor.add(mouthLine);

  const lipArc = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.011, 6, 14, Math.PI), matLip);
  lipArc.position.z = -0.006;
  mouthLine.add(lipArc);

  /* ---- openable mouth (cavity + teeth + tongue) ---- */
  const mouthOpen = new THREE.Group();
  mouthOpen.position.set(0, -0.015, 0.106);
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), matMouth);
  cavity.scale.z = 0.45;
  cavity.castShadow = false;
  mouthOpen.add(cavity);
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.009, 0.012), matWhite);
  t1.position.set(0, 0.013, 0.008); t1.castShadow = false; mouthOpen.add(t1);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.007, 0.011), matWhite);
  t2.position.set(0, -0.014, 0.007); t2.castShadow = false; mouthOpen.add(t2);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), matTongue);
  tongue.position.set(0, -0.012, 0.008);
  tongue.scale.set(1, 0.6, 0.6); tongue.castShadow = false; mouthOpen.add(tongue);
  mouthOpen.scale.set(1, 0.01, 1);
  anchor.add(mouthOpen);

  /* ---- per-model MOUTH DEPTH TRIM (Phase 5, pixel-verified) ----
     A positive face.dz pushes the whole rig forward to clear a full
     face (glasses must sit ON the baked face, not inside it). That
     would also drag the prim mouth proud of the baked lips, where it
     reads as a bright red blob. mz (world metres) pulls ONLY the prim
     mouth back so it stays seated inside the lips — net depth 0 for
     the mouth, matching models that need no dz at all. */
  const mz = (cfg.face && cfg.face.mz) || 0;
  if (mz) {
    const k = mz / (cfg.face.s || 1);   // metres → prim units (1 prim unit ≈ s metres)
    mouthLine.position.z += k;
    mouthOpen.position.z += k;
  }

  function dispose() {
    anchor.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    mats.forEach((m) => m.dispose());
  }

  return {
    anchor, hair, eyeL, eyeR, browL, browR, mouthLine, mouthOpen,
    lidUL: eyeL.userData.lids.u, lidLL: eyeL.userData.lids.lo,
    lidUR: eyeR.userData.lids.u, lidLR: eyeR.userData.lids.lo,
    mats, dispose
  };
}

/* ============================================================
   Expression engine — identical semantics to character.js
   (operates on the same rig fields / contract values)
   ============================================================ */
export function applyFaceExpression(r, expr) {
  const e = expr || 'neutral';

  r.mouthOpen.scale.set(1, 0.01, 1);
  r.mouthLine.visible = true;

  r.eyeL.scale.set(1, 1, 1);
  r.eyeR.scale.set(1, 1, 1);
  r.browL.position.y = 0.085; r.browR.position.y = 0.085;
  r.browL.rotation.z = 0;     r.browR.rotation.z = 0;
  if (r.lidUL) {
    r.lidUL.rotation.x = -0.47; r.lidUR.rotation.x = -0.47;
    r.lidLL.rotation.x = 0;     r.lidLR.rotation.x = 0;
  }

  switch (e) {
    case 'happy':
      r.mouthLine.rotation.z = Math.PI;
      r.mouthLine.scale.set(1, 1, 1);
      r.browL.position.y += 0.006; r.browR.position.y += 0.006;
      break;
    case 'sad':
      r.mouthLine.rotation.z = 0;
      r.mouthLine.scale.set(0.9, 0.9, 1);
      r.browL.rotation.z = -0.35; r.browR.rotation.z = 0.35;
      r.browL.position.y += 0.01; r.browR.position.y += 0.01;
      break;
    case 'angry':
      r.mouthLine.rotation.z = 0;
      r.mouthLine.scale.set(0.85, 0.8, 1);
      r.browL.rotation.z = 0.5;  r.browR.rotation.z = -0.5;
      r.browL.position.y -= 0.014; r.browR.position.y -= 0.014;
      break;
    case 'surprised':
      r.mouthLine.visible = false;
      r.mouthOpen.scale.set(0.55, 0.75, 0.4);
      r.browL.position.y += 0.02; r.browR.position.y += 0.02;
      r.eyeL.scale.set(1.14, 1.18, 1); r.eyeR.scale.set(1.14, 1.18, 1);
      if (r.lidUL) { r.lidUL.rotation.x = -0.72; r.lidUR.rotation.x = -0.72; }
      break;
    case 'sleepy':
      r.mouthLine.rotation.z = Math.PI;
      r.mouthLine.scale.set(0.7, 0.7, 1);
      r.eyeL.scale.set(1, 0.32, 1); r.eyeR.scale.set(1, 0.32, 1);
      r.browL.position.y -= 0.004; r.browR.position.y -= 0.004;
      if (r.lidUL) { r.lidUL.rotation.x = 0.15; r.lidUR.rotation.x = 0.15; }
      break;
    default:
      r.mouthLine.rotation.z = Math.PI;
      r.mouthLine.scale.set(0.95, 0.28, 1);
      break;
  }

  if (r.lidUL) r._lidRestU = r.lidUL.rotation.x;
}
