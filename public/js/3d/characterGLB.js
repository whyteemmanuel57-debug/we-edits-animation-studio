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
import { defaultParams, primHeight } from './character.js';

/* ---------------- model catalogue (CC0 · grab3d.com) ---------------- */
export const MODEL_LIST = [
  { id: 'man',        label: '🧑 Man',      file: 'man.glb',
    faceTone: '#d8a57f', brow: '#33261c', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.72, ry: 0 } },
  { id: 'woman',      label: '👩 Woman',    file: 'woman.glb',
    faceTone: '#e9bb98', brow: '#4a3226', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.70, ry: 0 } },
  { id: 'child',      label: '🧒 Child',    file: 'child.glb',
    faceTone: '#f0c49f', brow: '#4a3226', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.78, ry: 0 } },
  { id: 'elderlyMan', label: '🧓 Senior',   file: 'elderly-man.glb',
    faceTone: '#d2a07c', brow: '#6b6259', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.72, ry: 0 } },
  { id: 'robot',      label: '🤖 Robot',    file: 'robot.glb',
    faceTone: '#9fb4c7', brow: '#4a5a6a', face: { dx: 0.004, dy: -0.0085, dz: 0, s: 0.72, ry: 0 } }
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

/* which GLB does this character use? */
export function resolveModel(p) {
  if (p.model && p.model !== 'auto' && MODEL_LIST.some(m => m.id === p.model)) return p.model;
  if (p.skin === 'robot') return 'robot';
  if (p.age === 'child') return 'child';
  if (p.age === 'senior') return 'elderlyMan';
  return (hashStr(p.name || 'x') & 1) ? 'woman' : 'man';
}

/* ---------------- preload (async, once) ----------------
   Returns a promise; buildGLB falls back to the primitive
   character until this resolves, so nothing ever blocks.   */
export function preloadGLBCharacters() {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all(MODEL_LIST.map((m) =>
    loader.loadAsync('assets/models/' + m.file)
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
      })
      .catch((e) => { console.warn('[GLB] preload failed for', m.file, e && e.message); })
  ));
  return preloadPromise;
}

export function glbReady(id) { return !!(protos[id] && protos[id].scene); }

/* debug handle: inspect pristine (never-flushed) prototypes */
if (typeof window !== 'undefined') window.__glbProtos = protos;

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

  /* ---- capture REST world of every bone (model space) ---- */
  const bones = new Map();          // name → bone
  const restQ = [];                 // world quaternion per bone (index = boneList idx)
  const restP = [];                 // world position per bone
  const boneList = [];
  clone.traverse((o) => {
    if (!o.isBone) return;
    boneList.push(o);
    bones.set(o.name, o);
    restQ.push(o.getWorldQuaternion(new THREE.Quaternion()));
    restP.push(o.getWorldPosition(new THREE.Vector3()));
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

  /* ---- assemble groups: outer (app transform) → ageScale → GLB ---- */
  const ageScale = (modelId === 'child' && p.age === 'child') ? 1
    : (modelId === 'elderlyMan' && p.age === 'senior') ? 1
    : ({ child: 0.72, teen: 0.9, adult: 1, senior: 0.97 }[p.age] || 1);
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(ageScale);
  /* lift so the feet rest on y = 0 (models are origin-at-hips) */
  inner.position.y = -(proto.grabMinY || 0) * ageScale;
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
       dispose them; only per-instance face rig resources. */
    if (outer.parent) outer.parent.remove(outer);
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
