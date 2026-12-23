/* ============================================================
   WE Edits Animation Studio · character.js
   ------------------------------------------------------------
   Builds cartoon characters out of simple 3D shapes (like
   digital LEGO). Everything is procedural — no model files —
   so characters are tiny (a few KB of data) and fully editable:
   skin, hair, clothes, body type, age and facial expression.

   buildCharacter(params) returns:
     { group, rig, params, applyExpression() }
   - group : THREE.Object3D — put this in your scene
   - rig   : named joints you can rotate for animation
   ============================================================ */
import * as THREE from 'three';
import { makeMat } from './materials.js';
import { tryBuildGLB, resolveModel, modelLoadState, modelErrorOf } from './characterGLB.js?v=43';

/* ---------------- option palettes ---------------- */
export const SKIN_TONES = [
  { id: 'fair',    label: 'Fair',    hex: '#ffd9bd' },
  { id: 'light',   label: 'Light',   hex: '#f6c39a' },
  { id: 'tan',     label: 'Tan',     hex: '#e0a878' },
  { id: 'olive',   label: 'Olive',   hex: '#c98d5f' },
  { id: 'bronze',  label: 'Bronze',  hex: '#a96c43' },
  { id: 'deep',    label: 'Deep',    hex: '#7d4a2e' },
  { id: 'dark',    label: 'Dark',    hex: '#5a3421' }
];

/* Phase pre-5 · tone id → hex. The GLB recolourer needs a HEX, but
   the editor stores a tone ID (p.skin). Both used to be wired only
   through reference-image analysis (p.skinTint), so a swatch click
   changed the ID and NOTHING on the 3D model. Every consumer now
   resolves through this map; p.skinTint still wins when set (exact
   photo-matched tone). */
export const SKIN_HEX = (() => {
  const m = Object.create(null);
  SKIN_TONES.forEach((t) => { m[t.id] = t.hex; });
  return m;
})();

export const HAIR_COLORS = [
  { id: 'black',   label: 'Black',   hex: '#26221f' },
  { id: 'brown',   label: 'Brown',   hex: '#5b3a1e' },
  { id: 'darkbrown', label: 'Dark brown', hex: '#3a2219' },
  { id: 'auburn',  label: 'Auburn',  hex: '#8c4a22' },
  { id: 'blonde',  label: 'Blonde',  hex: '#e9c46a' },
  { id: 'gray',    label: 'Gray',    hex: '#b9b9c0' },
  { id: 'white',   label: 'White',   hex: '#f2f2f5' },
  { id: 'pink',    label: 'Pink',    hex: '#f78fb3' },
  { id: 'teal',    label: 'Teal',    hex: '#2ec4b6' },
  { id: 'none',    label: '✏️ None',  hex: '#00000000' }
];

export const HAIR_STYLES = [
  { id: 'short',   label: 'Short' },
  { id: 'bob',     label: 'Bob' },
  { id: 'long',    label: 'Long' },
  { id: 'spiky',   label: 'Spiky' },
  { id: 'bun',     label: 'Bun' },
  { id: 'curly',   label: 'Curly' },
  { id: 'ponytail',label: 'Ponytail' },
  { id: 'bald',    label: 'Bald' }
];

export const TOP_COLORS = [
  { id: 'red',    hex: '#ef476f' }, { id: 'orange', hex: '#f78c33' },
  { id: 'yellow', hex: '#ffd166' }, { id: 'green',  hex: '#06d6a0' },
  { id: 'teal',   hex: '#118ab2' }, { id: 'blue',   hex: '#3a86ff' },
  { id: 'purple', hex: '#8338ec' }, { id: 'pink',   hex: '#ff70a6' },
  { id: 'white',  hex: '#f4f4f8' }, { id: 'navy',   hex: '#2b2d42' }
];

export const BOTTOM_COLORS = [
  { id: 'indigo', hex: '#3d405b' }, { id: 'denim',  hex: '#457b9d' },
  { id: 'khaki',  hex: '#b5838d' }, { id: 'brown',  hex: '#6f4518' },
  { id: 'black',  hex: '#2b2b30' }, { id: 'gray',   hex: '#8d99ae' },
  { id: 'cream',  hex: '#ede0d4' }, { id: 'maroon', hex: '#9d2c3b' }
];

export const SHOE_COLORS = [
  { id: 'black', hex: '#26262b' }, { id: 'white', hex: '#f4f4f8' },
  { id: 'brown', hex: '#5b3a1e' }, { id: 'red',   hex: '#ef476f' },
  { id: 'blue',  hex: '#3a86ff' }
];

export const BODY_TYPES = [
  { id: 'slim',   label: 'Slim' },
  { id: 'normal', label: 'Normal' },
  { id: 'chubby', label: 'Chubby' }
];

export const AGES = [
  { id: 'child',  label: 'Child' },
  { id: 'teen',   label: 'Teen' },
  { id: 'adult',  label: 'Adult' },
  { id: 'senior', label: 'Senior' }
];

export const EXPRESSIONS = [
  { id: 'neutral',  label: '😐 Neutral' },
  { id: 'happy',    label: '😊 Happy' },
  { id: 'sad',      label: '😢 Sad' },
  { id: 'angry',    label: '😠 Angry' },
  { id: 'surprised',label: '😮 Surprised' },
  { id: 'sleepy',   label: '😴 Sleepy' }
];

export const EYE_COLORS = [
  { id: 'brown', label: 'Brown',  hex: '#6b4226' },
  { id: 'hazel', label: 'Hazel',  hex: '#8c6a2f' },
  { id: 'blue',  label: 'Blue',   hex: '#3a86ff' },
  { id: 'green', label: 'Green',  hex: '#3faa4f' },
  { id: 'gray',  label: 'Gray',   hex: '#9aa6b2' },
  { id: 'black', label: 'Black',  hex: '#26221f' },
  { id: 'cyan',    label: 'Cyan',    hex: '#4dd7ff' }
];

/* ---------------- default params ---------------- */
export function defaultParams(over = {}) {
  return Object.assign({
    name: 'New Character',
    skin: 'light',
    hairStyle: 'short',
    hairColor: 'brown',
    top: 'blue',
    bottom: 'indigo',
    shoes: 'black',
    body: 'normal',
    age: 'adult',
    eyes: 'brown',
    expression: 'happy',
    model: 'auto',         /* GLB actor: auto | man | woman | child | … (humans only) */
    /* Phase 5 · costume system: which catalog costume is worn, the
       garment tint it carries and the accessories attached to it */
    category: '',          /* age/gender category id (casting.CHAR_CATEGORIES) */
    costume: '',           /* COSTUMES id — '' = custom / not from the catalog */
    hairPiece: 'auto',      /* fitted hair accessory: 'auto' (default rule — girl
                               categories on shared androgynous meshes get a bob /
                               ponytail) | 'none' | 'hairBob' | 'hairPonytail' */
    tint: null,            /* garment colour (#hex) applied to the GLB atlas */
    extras: []             /* accessory ids worn over the actor */
  }, over);
}

/* ---------------- presets (reusable characters) ----------------
   Phase 5 · character library redesign: ONE human starter per
   age/gender category (nine in total). The robot preset is gone —
   legacy projects that still contain a robot character keep
   building (characterGLB still knows the model), but the library
   itself is human-only now. */
export const PRESETS = [
  { name: 'Milo', params: { skin:'fair',   hairStyle:'short', hairColor:'brown',  top:'pink',   bottom:'cream',   shoes:'white', body:'slim',   age:'child',  expression:'happy',   model:'babyCharacter', category:'baby' } },
  { name: 'Max',  params: { skin:'tan',    hairStyle:'spiky', hairColor:'black',  top:'blue',   bottom:'khaki',   shoes:'white', body:'normal', age:'child',  expression:'neutral', model:'child',         category:'maleChild',  costume:'kid-casual',  outfit:'casual', tint:'#3f7fd6' } },
  { name: 'Luna', params: { skin:'fair',   hairStyle:'long',  hairColor:'brown',  top:'yellow', bottom:'indigo',  shoes:'red',   body:'slim',   age:'child',  expression:'happy',   model:'child',         category:'femaleChild', costume:'kidf-casual', outfit:'casual', tint:'#e07ba8', hairPiece:'auto' } },
  { name: 'Kai',  params: { skin:'olive',  hairStyle:'short', hairColor:'black',  top:'teal',   bottom:'denim',   shoes:'black', body:'normal', age:'teen',   expression:'neutral', model:'teenCharacter', category:'maleTeen' } },
  { name: 'Nova', params: { skin:'bronze', hairStyle:'long',  hairColor:'darkbrown', top:'purple', bottom:'black',   shoes:'blue',  body:'slim',   age:'teen',   expression:'happy',   model:'teenGirl',      category:'femaleTeen', costume:'teenf-hoodie', outfit:'hoodie', tint:'#b06fb0', hairPiece:'auto' } },
  { name: 'Ben',  params: { skin:'light',  hairStyle:'short', hairColor:'brown',  top:'navy',   bottom:'gray',    shoes:'black', body:'normal', age:'adult',  expression:'neutral', model:'man',           category:'adultMale' } },
  { name: 'Ada',  params: { skin:'deep',   hairStyle:'bun',   hairColor:'black',  top:'green',  bottom:'maroon',  shoes:'black', body:'slim',   age:'adult',  expression:'happy',   model:'woman',         category:'adultFemale' } },
  { name: 'Sam',  params: { skin:'light',  hairStyle:'short', hairColor:'gray',   top:'teal',   bottom:'brown',   shoes:'black', body:'chubby', age:'senior', expression:'happy',   model:'elderlyMan',    category:'maleSenior' } },
  { name: 'Nana', params: { skin:'bronze', hairStyle:'bun',   hairColor:'white',  top:'pink',   bottom:'maroon',  shoes:'black', body:'slim',   age:'senior', expression:'happy',   model:'elderlyWoman',  category:'femaleSenior' } }
];

/* ---------------- tiny helpers ---------------- */
/* Phase 3: surfaces come from the shared stylized-PBR factory */
const toon = (hex, kind = 'prop') => makeMat(hex, kind);
const hexOf = (list, id, fallback) => {
  const m = list.find(x => x.id === id);
  return m ? m.hex : fallback;
};
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
/* deterministic pseudo-random from a seed (stable across reloads) */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* ============================================================
   buildCharacter — creates the whole character
   ------------------------------------------------------------
   Phase: CINEMATIC 3D — the high-detail rigged GLB actor.

   FIX 1 (character-quality regression): this function used to
   SILENTLY fall back to the procedural "children's drawing"
   builder whenever the GLB actor wasn't loaded yet or failed to
   load — that is exactly how the studio ended up full of blocky
   stand-ins. Now:
     • 'loading'/'idle'  → throws CharacterBuildError so the UI can
       show a wait badge, ensureModels() the file and rebuild;
     • 'load-failed'/'assemble-failed' → throws with the exact GLB
       file name so the UI can show a REAL error (never a silent
       substitute);
     • the procedural builder runs ONLY when no GLB genuinely
       applies (unknown model id) or the caller opts in
       ({ primitive: true }) — and it flags itself via __primNotice.
   ============================================================ */
export class CharacterBuildError extends Error {
  constructor(reason, modelId, detail) {
    super(detail || reason);
    this.name = 'CharacterBuildError';
    this.reason = reason;          /* 'loading' | 'load-failed' | 'assemble-failed' */
    this.modelId = modelId || null;
  }
}

export function buildCharacter(rawParams, opts) {
  const p = defaultParams(rawParams);
  const forcePrim = !!(opts && opts.primitive);
  const id = resolveModel(p);
  if (id && id !== 'none' && !forcePrim) {
    const st = modelLoadState(id);
    if (st === 'idle' || st === 'loading') {
      throw new CharacterBuildError('loading', id, '3D model "' + id + '" is still loading');
    }
    if (st === 'failed') {
      throw new CharacterBuildError('load-failed', id, modelErrorOf(id) || 'load failed');
    }
    if (st === 'ready') {
      const glb = tryBuildGLB(p);
      if (glb) return glb;
      throw new CharacterBuildError('assemble-failed', id, 'the model failed to build');
    }
    /* 'unknown' — id outside the library: genuinely unsupported params */
  }
  const a = buildPrimitiveCharacter(p);
  if (a) {
    a.__primNotice = (id && id !== 'none')
      ? 'Model "' + id + '" is not in the model library — basic builder used.'
      : null;
  }
  return a;
}

/* adult primitive height in metres — used to convert animation
   deltas (authored in primitive units) into real-world metres */
let _primH = null;
export function primHeight() {
  if (_primH == null) {
    try {
      const a = buildPrimitiveCharacter(defaultParams());
      const box = new THREE.Box3().setFromObject(a.group);
      _primH = Math.max(0.5, box.max.y - box.min.y);
      a.dispose();
    } catch (e) { _primH = 1.35; }
  }
  return _primH;
}

/* the original procedural ("digital LEGO") builder */
function buildPrimitiveCharacter(rawParams) {
  const p = defaultParams(rawParams);

  const skinHex   = hexOf(SKIN_TONES, p.skin, '#f6c39a');
  const hairHex   = hexOf(HAIR_COLORS, p.hairColor, '#5b3a1e');
  const topHex    = hexOf(TOP_COLORS, p.top, '#3a86ff');
  const bottomHex = hexOf(BOTTOM_COLORS, p.bottom, '#3d405b');
  const shoeHex   = hexOf(SHOE_COLORS, p.shoes, '#26262b');
  const isRobot   = p.skin === 'robot';

  const matSkin   = toon(skinHex, isRobot ? 'metal' : 'skin');
  const matTop    = toon(topHex, 'cloth');
  const matBottom = toon(bottomHex, 'cloth');
  const matShoe   = toon(shoeHex, 'shoe');
  const matHair   = toon(hairHex === '#00000000' ? '#ffffff' : hairHex, 'hair');
  const matWhite  = toon('#ffffff', 'eye');
  const matDark   = toon('#26221f', 'dark');
  const matMouth  = toon('#8c2f39', 'prop');
  const eyeHex    = hexOf(EYE_COLORS, isRobot ? 'cyan' : p.eyes, '#6b4226');
  const matEye    = toon(eyeHex, isRobot ? 'glow' : 'eye');
  const matGlint  = toon('#ffffff', 'glow');
  const matTongue = toon('#d56b7d', 'prop');
  /* lips: a deeper, rosier shade of THIS character's skin tone */
  const lipHex = isRobot ? '#4a5a6a'
    : '#' + new THREE.Color(skinHex).offsetHSL(0.0, 0.10, -0.13).getHexString();
  const matLip = toon(lipHex, isRobot ? 'metal' : 'skin');
  const mats = [matSkin, matTop, matBottom, matShoe, matHair, matWhite, matDark,
                matMouth, matEye, matGlint, matTongue, matLip];

  /* ---- proportions by age ---- */
  const ageScale = { child: 0.72, teen: 0.9, adult: 1, senior: 0.97 }[p.age] || 1;
  const headScale = { child: 1.3, teen: 1.1, adult: 1, senior: 1.02 }[p.age] || 1;

  /* ---- proportions by body type ---- */
  const wide = { slim: 0.88, normal: 1, chubby: 1.28 }[p.body] || 1;
  const limbR = { slim: 0.05, normal: 0.058, chubby: 0.07 }[p.body] || 0.058;

  /* ================= hierarchy =================
     root
      └ hips (y = 0.78)
          ├ spine → chest → shoulders / head
          ├ thighL / thighR → knee → shin → foot
     ============================================ */
  const root = new THREE.Group();
  root.scale.setScalar(ageScale);

  const hips = new THREE.Group();
  hips.position.y = 0.675; /* Phase 3: legs now reach the ground exactly */
  root.add(hips);

  /* ---- torso ---- */
  const spine = new THREE.Group();
  hips.add(spine);
  const torso = mesh(new THREE.CapsuleGeometry(0.155 * wide, 0.24, 4, 10), matTop, 0, 0.2, 0);
  torso.scale.z = 0.72;
  spine.add(torso);

  /* shirt collar — a raised ring where the shirt meets the neck, so the
     clothing reads as a garment with a neckline instead of a colour block */
  const collar = mesh(new THREE.TorusGeometry(0.075 * wide, 0.018, 6, 16), matTop, 0, 0.375, 0);
  collar.rotation.x = Math.PI / 2;
  collar.scale.z = 0.85;
  spine.add(collar);

  /* ---- clothing depth: neck column, pants block, belt line ----
     The shirt visibly ENDS at the waist and pants begin, so the
     body reads as layered clothing instead of one flat colour. */
  spine.add(mesh(new THREE.CapsuleGeometry(0.05 * wide, 0.1, 3, 8), matSkin, 0, 0.4, 0));

  const pelvis = mesh(new THREE.CapsuleGeometry(0.145 * wide, 0.06, 3, 10), matBottom, 0, -0.1, 0);
  pelvis.scale.z = 0.75;
  spine.add(pelvis);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.152 * wide, 0.02, 6, 20), matDark);
  belt.position.y = -0.045;
  belt.rotation.x = Math.PI / 2;
  belt.scale.z = 0.78;
  belt.castShadow = true;
  spine.add(belt);

  /* ---- head ---- */
  const head = new THREE.Group();
  head.position.y = 0.47;
  spine.add(head);
  head.scale.setScalar(headScale);

  const skull = mesh(new THREE.SphereGeometry(0.16, 20, 16), matSkin);
  skull.scale.set(1.0, 1.05, 0.94); /* slightly tall cranium reads as a real head */
  head.add(skull);
  if (isRobot) {
    /* robot face plate */
    const plate = mesh(new THREE.BoxGeometry(0.2, 0.14, 0.05), matDark, 0, 0.01, 0.14);
    head.add(plate);
    /* side bolts */
    const boltGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.03, 8);
    const boltL = mesh(boltGeo, matDark, -0.158, 0.01, 0);
    boltL.rotation.z = Math.PI / 2;
    head.add(boltL);
    const boltR = mesh(boltGeo, matDark, 0.158, 0.01, 0);
    boltR.rotation.z = Math.PI / 2;
    head.add(boltR);
  } else {
    /* chin/jaw mass — real facial profile from the side */
    const chin = mesh(new THREE.SphereGeometry(0.07, 12, 10), matSkin, 0, -0.115, 0.075);
    chin.scale.set(1.1, 0.8, 1);
    head.add(chin);
    /* round cheeks */
    const cheekGeo = new THREE.SphereGeometry(0.058, 10, 8);
    const cheekL = mesh(cheekGeo, matSkin, -0.088, -0.035, 0.088);
    cheekL.scale.set(1, 0.85, 0.75);
    head.add(cheekL);
    const cheekR = mesh(cheekGeo, matSkin, 0.088, -0.035, 0.088);
    cheekR.scale.set(1, 0.85, 0.75);
    head.add(cheekR);
  }

  /* ears (with inner detail on organic characters) */
  const earGeo = new THREE.SphereGeometry(0.036, 9, 7);
  const earL = mesh(earGeo, matSkin, -0.155, 0, 0); earL.scale.z = 0.65;
  const earR = mesh(earGeo, matSkin, 0.155, 0, 0);  earR.scale.z = 0.65;
  head.add(earL); head.add(earR);
  if (!isRobot) {
    const innerGeo = new THREE.SphereGeometry(0.015, 7, 6);
    head.add(mesh(innerGeo, matMouth, -0.166, 0, 0.01));
    head.add(mesh(innerGeo, matMouth, 0.166, 0, 0.01));
  }

  /* ---- eyes: sclera + colored iris + pupil + catch-light ----
     The little white glint is the single detail that makes a
     character look ALIVE instead of like a doll. */
  function makeEye(sx) {
    const g = new THREE.Group();
    g.position.set(0.062 * sx, 0.03, 0.128);
    const white = mesh(new THREE.SphereGeometry(0.042, 12, 10), matWhite);
    white.scale.z = 0.5;
    g.add(white);
    const iris = mesh(new THREE.SphereGeometry(0.024, 10, 8), matEye, 0, 0, 0.021);
    iris.scale.z = 0.5;
    g.add(iris);
    const pupil = mesh(new THREE.SphereGeometry(0.011, 8, 6), matDark, 0, 0, 0.032);
    g.add(pupil);
    const glint = mesh(new THREE.SphereGeometry(0.0065, 6, 5), matGlint, 0.009 * sx, 0.012, 0.037);
    glint.castShadow = false;
    g.add(glint);
    /* ---- real eyelids (Phase 4 quality pass) ----
       Skin shells around the eyeball whose pivot sits BEHIND the eye
       (z −0.015), like a real eyelid socket. Upper lid sweeps down
       (rotation.x −0.47 rest → 1.75 closed) to blink; lower lid rises
       to meet it. Replaces the old trick of squashing the whole eye. */
    const lidU = mesh(
      new THREE.SphereGeometry(0.0465, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), matSkin);
    lidU.position.z = -0.015;
    lidU.rotation.x = -0.47;                 /* rest: covers top ~15% of iris */
    g.add(lidU);
    const lidLo = mesh(
      new THREE.SphereGeometry(0.0455, 12, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32), matSkin);
    lidLo.position.z = -0.012;
    g.add(lidLo);
    g.userData.lids = { u: lidU, lo: lidLo };
    head.add(g);
    return g;
  }
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);

  /* ---- eyebrows: rounded toon brows (rotated in the geometry so
     expression code can keep using rotation.z freely) ---- */
  function makeBrow(sx) {
    const browGeo = new THREE.CapsuleGeometry(0.009, 0.045, 3, 6);
    browGeo.rotateZ(Math.PI / 2);
    const b = mesh(browGeo, matHair, 0.062 * sx, 0.085, 0.126);
    head.add(b);
    return b;
  }
  const browL = makeBrow(-1);
  const browR = makeBrow(1);

  /* ---- nose: bridge + button tip + nostrils ---- */
  if (!isRobot) {
    head.add(mesh(new THREE.CapsuleGeometry(0.014, 0.03, 3, 7), matSkin, 0, 0.004, 0.142));
    head.add(mesh(new THREE.SphereGeometry(0.02, 9, 7), matSkin, 0, -0.025, 0.152));
    const nostGeo = new THREE.SphereGeometry(0.005, 6, 5);
    head.add(mesh(nostGeo, matDark, -0.011, -0.036, 0.152));
    head.add(mesh(nostGeo, matDark, 0.011, -0.036, 0.152));
  }

  /* ---- mouth: smile line + open cavity with teeth & tongue ----
     mouthOpen is a GROUP: when animations scale its Y up the mouth
     opens and reveals teeth + tongue; at Y≈0 it closes to a hairline. */
  const mouthLine = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 14, Math.PI), matMouth);
  mouthLine.position.set(0, -0.052, 0.14);
  mouthLine.rotation.z = Math.PI; /* default arc = frown shape; rotated = smile */
  head.add(mouthLine);

  const mouthOpen = new THREE.Group();
  mouthOpen.position.set(0, -0.055, 0.138);
  const cavity = mesh(new THREE.SphereGeometry(0.033, 10, 8), matMouth);
  cavity.scale.z = 0.45;
  mouthOpen.add(cavity);
  mouthOpen.add(mesh(new THREE.BoxGeometry(0.05, 0.013, 0.018), matWhite, 0, 0.021, 0.012));
  mouthOpen.add(mesh(new THREE.BoxGeometry(0.042, 0.01, 0.016), matWhite, 0, -0.023, 0.011));
  const tongue = mesh(new THREE.SphereGeometry(0.019, 8, 6), matTongue, 0, -0.02, 0.013);
  tongue.scale.set(1, 0.6, 0.6);
  mouthOpen.add(tongue);
  mouthOpen.scale.set(1, 0.01, 1);
  head.add(mouthOpen);

  /* ---- lips (Phase 4): a lip-volume arc that hugs the smile line ----
     Parented to mouthLine so it shares every visibility/scale change:
     closed mouth = dark line framed by lip volume; open mouth = both
     hide together and the cavity takes over. */
  const lipArc = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.017, 6, 14, Math.PI), matLip);
  lipArc.position.z = -0.008;   /* fatter tube behind the thin dark line →
                                   a rim of lip colour frames the mouth */
  mouthLine.add(lipArc);        /* inherits smile/frown rotation + visibility */

  /* ---- hair ---- */
  const hair = new THREE.Group();
  head.add(hair);
  const R = 0.16;
  const rand = seeded(hashStr(p.hairStyle + p.hairColor));
  if (p.hairStyle !== 'bald' && p.hairColor !== 'none') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.07, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), matHair);
    cap.position.y = 0.01;
    cap.castShadow = true;
    hair.add(cap);

    /* rounded bangs & locks — soft overlapping volumes, not boxes */
    const bang = (x, y, z, sx = 1, rz = 0) => {
      const b = mesh(new THREE.SphereGeometry(0.058, 9, 7), matHair, x, y, z);
      b.scale.set(sx, 0.62, 0.5);
      b.rotation.z = rz;
      hair.add(b);
      return b;
    };
    const sideLock = (sx) => {
      const l = mesh(new THREE.CapsuleGeometry(0.045, 0.15, 3, 8), matHair, 0.145 * sx, -0.02, 0.015);
      l.rotation.z = 0.08 * sx;
      hair.add(l);
    };

    if (p.hairStyle === 'short') {
      bang(-0.06, 0.112, 0.098, 1, 0.35);
      bang(0.06, 0.112, 0.098, 1, -0.35);
      bang(0, 0.12, 0.106, 1.15);
      const back = mesh(new THREE.SphereGeometry(0.13, 10, 8), matHair, 0, 0.02, -0.055);
      back.scale.set(1.05, 0.9, 0.75);
      hair.add(back);
    } else if (p.hairStyle === 'bob') {
      bang(-0.06, 0.112, 0.098, 1, 0.35);
      bang(0.06, 0.112, 0.098, 1, -0.35);
      bang(0, 0.12, 0.106, 1.15);
      sideLock(-1); sideLock(1);
      const back = mesh(new THREE.SphereGeometry(0.135, 11, 9), matHair, 0, -0.01, -0.05);
      back.scale.set(1.1, 1.15, 0.8);
      hair.add(back);
    } else if (p.hairStyle === 'long') {
      bang(-0.06, 0.112, 0.098, 1, 0.35);
      bang(0.06, 0.112, 0.098, 1, -0.35);
      sideLock(-1); sideLock(1);
      /* long back mass falling past the shoulders */
      const back = mesh(new THREE.CapsuleGeometry(0.1, 0.26, 4, 10), matHair, 0, -0.1, -0.075);
      back.scale.set(1.35, 1, 0.62);
      hair.add(back);
      const tip = mesh(new THREE.SphereGeometry(0.075, 9, 7), matHair, 0, -0.27, -0.07);
      tip.scale.set(1.3, 0.8, 0.6);
      hair.add(tip);
    } else if (p.hairStyle === 'spiky') {
      for (let i = 0; i < 7; i++) {
        const h = 0.09 + rand() * 0.07;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, h, 7), matHair);
        const a = (i / 7) * Math.PI * 2;
        spike.position.set(Math.cos(a) * 0.07, 0.14 + h * 0.4, Math.sin(a) * 0.07);
        spike.rotation.z = Math.cos(a) * 0.5;
        spike.rotation.x = -Math.sin(a) * 0.5;
        spike.castShadow = true;
        hair.add(spike);
      }
    } else if (p.hairStyle === 'bun') {
      bang(-0.06, 0.112, 0.098, 1, 0.35);
      bang(0.06, 0.112, 0.098, 1, -0.35);
      const bun = mesh(new THREE.SphereGeometry(0.075, 11, 9), matHair, 0, 0.17, -0.055);
      hair.add(bun);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.014, 6, 16), matHair);
      band.position.set(0, 0.128, -0.052);
      band.rotation.x = Math.PI / 2 - 0.3;
      band.castShadow = true;
      hair.add(band);
    } else if (p.hairStyle === 'curly') {
      for (let i = 0; i < 16; i++) {
        const a = rand() * Math.PI * 2;
        const t = rand() * Math.PI * 0.55;
        const rr = R * 1.1;
        hair.add(mesh(new THREE.SphereGeometry(0.05, 8, 7), matHair,
          Math.cos(a) * Math.sin(t) * rr,
          Math.cos(t) * rr * 0.95 + 0.01,
          Math.sin(a) * Math.sin(t) * rr));
      }
    } else if (p.hairStyle === 'ponytail') {
      bang(-0.06, 0.112, 0.098, 1, 0.35);
      bang(0.06, 0.112, 0.098, 1, -0.35);
      bang(0, 0.12, 0.106, 1.15);
      hair.add(mesh(new THREE.SphereGeometry(0.055, 9, 7), matHair, 0, 0.09, -0.155));
      const tail = mesh(new THREE.CapsuleGeometry(0.042, 0.16, 3, 9), matHair, 0, -0.01, -0.185);
      tail.rotation.x = 0.4;
      hair.add(tail);
      hair.add(mesh(new THREE.SphereGeometry(0.038, 8, 6), matHair, 0, -0.11, -0.23));
    }
  }
  if (isRobot) {
    /* antenna */
    hair.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), matDark, 0, 0.2, 0));
    const bulb = mesh(new THREE.SphereGeometry(0.025, 8, 6), matMouth, 0, 0.26, 0);
    hair.add(bulb);
  }

  /* ---- arms ---- */
  function makeArm(sx) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.185 * wide * sx, 0.36, 0);
    spine.add(shoulder);
    /* rounded shoulder cap hides the arm/torso seam */
    shoulder.add(mesh(new THREE.SphereGeometry(limbR * 1.55, 9, 7), matTop));

    const upper = mesh(new THREE.CapsuleGeometry(limbR, 0.2, 3, 8), matTop, 0, -0.13, 0);
    shoulder.add(upper);
    /* sleeve hem — a visible edge where the sleeve ends */
    shoulder.add(mesh(new THREE.CylinderGeometry(limbR * 1.22, limbR * 1.12, 0.035, 9), matTop, 0, -0.24, 0));

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    shoulder.add(elbow);
    elbow.add(mesh(new THREE.CapsuleGeometry(limbR * 0.92, 0.18, 3, 8), matSkin, 0, -0.11, 0));
    elbow.add(mesh(new THREE.SphereGeometry(limbR * 1.15, 9, 7), matSkin, 0, -0.23, 0)); /* hand */
    /* thumb — turns the hand ball into a mitten */
    const thumb = mesh(new THREE.CapsuleGeometry(limbR * 0.42, 0.04, 2, 6), matSkin, limbR * sx, -0.222, 0.02);
    thumb.rotation.z = -0.85 * sx;
    elbow.add(thumb);
    /* hand anchor: where held props (bag, book…) attach — follows the
       hand automatically through every animation */
    const hand = new THREE.Object3D();
    hand.position.set(0.01 * sx, -0.25, 0.03);
    elbow.add(hand);
    return { shoulder, elbow, hand };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  /* ---- legs ---- */
  function makeLeg(sx) {
    const hip = new THREE.Group();
    hip.position.set(0.085 * wide * sx, -0.02, 0);
    hips.add(hip);

    hip.add(mesh(new THREE.CapsuleGeometry(limbR * 1.15, 0.24, 3, 8), matBottom, 0, -0.16, 0));

    const knee = new THREE.Group();
    knee.position.y = -0.34;
    hip.add(knee);
    knee.add(mesh(new THREE.CapsuleGeometry(limbR, 0.2, 3, 8), matBottom, 0, -0.13, 0));
    knee.add(mesh(new THREE.SphereGeometry(limbR * 1.18, 8, 6), matBottom)); /* rounded knee */

    /* shoe: upper + rounded toe + bright sole (feet rest on the floor) */
    const foot = new THREE.Group();
    foot.position.set(0, -0.28, 0.035);
    knee.add(foot);
    foot.add(mesh(new THREE.BoxGeometry(0.1, 0.062, 0.17), matShoe, 0, 0.008, 0));
    const toe = mesh(new THREE.SphereGeometry(0.052, 9, 7), matShoe, 0, -0.004, 0.058);
    toe.scale.set(0.98, 0.62, 0.85);
    foot.add(toe);
    foot.add(mesh(new THREE.BoxGeometry(0.106, 0.026, 0.196), matWhite, 0, -0.032, 0.012));
    return { hip, knee };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  /* ================= rig handle ================= */
  const rig = {
    root, hips, spine, head,
    shL: armL.shoulder, shR: armR.shoulder,
    elL: armL.elbow,    elR: armR.elbow,
    handL: armL.hand,   handR: armR.hand,     /* prop attachment points */
    hipL: legL.hip,     hipR: legR.hip,
    knL: legL.knee,     knR: legR.knee,
    eyeL, eyeR, browL, browR, mouthLine, mouthOpen, hair,
    lidUL: eyeL.userData.lids.u, lidLL: eyeL.userData.lids.lo,
    lidUR: eyeR.userData.lids.u, lidLR: eyeR.userData.lids.lo,
    /* rest values the animations return to */
    base: { hipsY: hips.position.y },
    params: p,
    _mats: mats
  };

  /* ================= expressions =================
     Called every frame BEFORE the animation so there is
     never stale state (cheap: a few property sets).       */
  function applyExpression(rigRef, expr) {
    const e = expr || p.expression || 'neutral';
    const r = rigRef || rig;

    /* mouth line: rotation.z = PI → smile ( ∪ ), 0 → frown ( ∩ ) */
    r.mouthOpen.scale.set(1, 0.01, 1); /* closed by default; animations may open it */
    r.mouthLine.visible = true;

    /* eyes base scale (expressions like sleepy narrow them) */
    r.eyeL.scale.set(1, 1, 1);
    r.eyeR.scale.set(1, 1, 1);
    r.browL.position.y = 0.085; r.browR.position.y = 0.085;
    r.browL.rotation.z = 0;     r.browR.rotation.z = 0;
    /* eyelid rest pose (animations add blinks on top) */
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
        if (r.lidUL) { /* lids pull back — eyes go wide */
          r.lidUL.rotation.x = -0.72; r.lidUR.rotation.x = -0.72;
        }
        break;
      case 'sleepy':
        r.mouthLine.rotation.z = Math.PI;
        r.mouthLine.scale.set(0.7, 0.7, 1);
        r.eyeL.scale.set(1, 0.32, 1); r.eyeR.scale.set(1, 0.32, 1);
        r.browL.position.y -= 0.004; r.browR.position.y -= 0.004;
        if (r.lidUL) { /* heavy lids droop halfway */
          r.lidUL.rotation.x = 0.15; r.lidUR.rotation.x = 0.15;
        }
        break;
      default: /* neutral */
        r.mouthLine.rotation.z = Math.PI;
        r.mouthLine.scale.set(0.95, 0.28, 1); /* nearly flat line */
        break;
    }

    /* remember where the lids ended up this frame — blinks sweep FROM
       here TO closed, so a sleepy/surprised rest pose still blinks right */
    if (r.lidUL) r._lidRestU = r.lidUL.rotation.x;
  }

  applyExpression(rig, p.expression);

  /* dispose GPU resources when the character is removed */
  function dispose() {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    mats.forEach((m) => m.dispose());
  }

  return { group: root, rig, params: p, applyExpression, dispose };
}
