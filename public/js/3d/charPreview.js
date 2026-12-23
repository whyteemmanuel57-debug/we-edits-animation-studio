/* ============================================================
   charPreview.js — Phase 5 · full-body 3D library previews
   ------------------------------------------------------------
   The character library used to show 44 px gradient squares with
   an emoji face. This module renders the REAL rigged actor —
   full body, costume, accessories, footwear — into a small
   off-screen studio and hands back a data-URL the card can show.

   · one shared WebGL context (the studio already owns one for the
     main stage, so previews never add a third context);
   · a serial job queue, so a page of cards renders one by one
     instead of stalling the main thread;
   · a cache keyed by every parameter that can change the picture,
     so re-opening a tab or editing one field never re-renders the
     whole library;
   · the same context drives the ENLARGE modal live: drag to spin
     the actor and inspect it from any angle.

   Honest by construction: if a model file is missing the promise
   rejects with the file name — the card shows that message instead
   of a fake stand-in (same rule as the main stage).
   ============================================================ */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCharacter, defaultParams, SKIN_HEX } from './character.js?v=33';
import {
  resolveModel, ensureModels, modelLoadState, modelFileOf, awaitTint
} from './characterGLB.js?v=43';

const SHOT_W = 360;
const SHOT_H = 540;
/* every param that can change a pixel of the preview */
const KEY_FIELDS = [
  'model', 'category', 'costume', 'outfit', 'tint', 'skinTint', 'skin',
  'hairStyle', 'hairColor', 'top', 'bottom', 'shoes', 'body', 'age',
  'expression', 'eyes', 'extras'
];

let E = null;                       /* the shared off-screen stage */
let chain = Promise.resolve();      /* serial job queue */
const cache = new Map();            /* key → dataURL */
const inflight = new Map();         /* key → Promise */

/* ---------------- the off-screen studio ---------------- */
function engine() {
  if (E) return E;
  const renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: true, preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setSize(SHOT_W, SHOT_H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);     /* transparent: the card's own gradient shows */

  const scene = new THREE.Scene();          /* alpha: the card CSS backdrop shows */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  /* the studio's cinematic 3-point set (mirrors viewer.js) */
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7fb5, 0.95));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 7, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -2.6; sun.shadow.camera.right = 2.6;
  sun.shadow.camera.top = 3.2;  sun.shadow.camera.bottom = -1;
  sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 22;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.022;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff2dd, 0.35);
  fill.position.set(-4, 3, -2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xcfe2ff, 0.5);
  rim.position.set(-2.5, 4.5, -5.5);
  scene.add(rim);

  /* soft contact shadow on an invisible floor — the card's own
     gradient stays visible behind the actor */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShadowMaterial({ opacity: 0.34 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(34, SHOT_W / SHOT_H, 0.05, 60);
  const holder = new THREE.Group();
  scene.add(holder);

  E = { renderer, scene, camera, ground, holder };
  return E;
}

/* run fn exclusively on the shared stage */
function withLock(fn) {
  const run = chain.then(fn, fn);
  chain = run.then(() => {}, () => {});
  return run;
}

/* ---------------- building ---------------- */
async function buildActor(params) {
  const p = defaultParams(params);
  const id = resolveModel(p);
  if (modelLoadState(id) !== 'ready') {
    await ensureModels([id]);
    if (modelLoadState(id) !== 'ready') {
      throw new Error('3D model file "' + (modelFileOf(id) || id) + '" is unavailable');
    }
  }
  const actor = buildCharacter(p);          /* throws CharacterBuildError */
  /* wait for the costume tint so the first captured frame is final */
  try { await awaitTint(id, p.tint || null, p.skinTint || SKIN_HEX[p.skin] || null); } catch (e) {}
  return { actor, modelId: id, params: p };
}

/* frame the camera so the WHOLE body (head to shoes) fits, at a
   three-quarter angle the card reads best at */
function frameCamera(obj, camera, w, h, yaw, zoom) {
  const box = new THREE.Box3().setFromObject(obj);
  if (!isFinite(box.min.x)) return null;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const distH = (size.y / 2) / Math.tan(vFov / 2);
  const distW = (size.x / 2) / Math.tan(hFov / 2);
  const dist = Math.max(distH, distW, size.z) * 1.16 * (zoom || 1);
  const target = new THREE.Vector3(center.x, center.y + size.y * 0.03, center.z);
  camera.position.set(
    target.x + Math.sin(yaw) * dist,
    target.y + size.y * 0.05,
    target.z + Math.cos(yaw) * dist);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  return box;
}

function grabDataURL(renderer) {
  try {
    const webp = renderer.domElement.toDataURL('image/webp', 0.92);
    if (webp.indexOf('data:image/webp') === 0) return webp;
  } catch (e) {}
  return renderer.domElement.toDataURL('image/png');
}

/* ---------------- public: keys & snapshots ---------------- */
export function previewKey(params) {
  const p = defaultParams(params);
  const o = {};
  KEY_FIELDS.forEach((k) => {
    o[k] = k === 'extras'
      ? (p[k] || []).slice().sort().join(',')
      : (p[k] == null ? '' : p[k]);
  });
  return JSON.stringify(o);
}
export function snapshotCached(params) {
  return cache.get(previewKey(params)) || null;
}

/* render one card image; resolves {key,url} or {key,error} */
export function requestSnapshot(params, opts) {
  const key = previewKey(params);
  const hit = cache.get(key);
  if (hit) return Promise.resolve({ key, url: hit });
  const old = inflight.get(key);
  if (old) return old;
  const job = withLock(() => shoot(params, opts || {}, key))
    .then((res) => { inflight.delete(key); return res; },
          (err) => {
            inflight.delete(key);
            return { key, error: (err && err.message) || 'preview failed' };
          });
  inflight.set(key, job);
  return job;
}

async function shoot(params, opts, key) {
  const w = opts.w || SHOT_W;
  const h = opts.h || SHOT_H;
  const yaw = opts.yaw == null ? 0.62 : opts.yaw;
  const zoom = opts.zoom || 1;
  const e = engine();
  let built = null;
  try {
    built = await buildActor(params);
  } catch (err) {
    return { key, error: (err && err.message) || 'could not build the 3D actor' };
  }
  e.holder.add(built.actor.group);
  try {
    e.renderer.setSize(w, h, false);
    const box = frameCamera(built.actor.group, e.camera, w, h, yaw, zoom);
    if (box) e.ground.position.y = box.min.y;
    e.renderer.render(e.scene, e.camera);
    const url = grabDataURL(e.renderer);
    cache.set(key, url);
    if (cache.size > 90) cache.delete(cache.keys().next().value);
    return { key, url };
  } finally {
    e.holder.remove(built.actor.group);
    try { built.actor.dispose(); } catch (err) {}
  }
}

/* ---------------- public: live "enlarge & rotate" view ----------------
   Renders into the SAME off-screen context and blits each frame onto
   the modal's 2-D canvas: drag to spin, wheel/pinch to zoom. */
export function createLivePreview(canvas2d, params) {
  const st = {
    params: defaultParams(params),
    yaw: 0.62,
    zoom: 1,
    need: true,
    alive: true,
    actor: null,
    key: null,
    error: null
  };
  const ctx = canvas2d.getContext('2d');

  function sizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(160, Math.round((canvas2d.clientWidth || 420) * dpr));
    const h = Math.max(200, Math.round((canvas2d.clientHeight || 560) * dpr));
    if (canvas2d.width !== w || canvas2d.height !== h) { canvas2d.width = w; canvas2d.height = h; }
    return { w, h };
  }

  async function frame() {
    if (!st.alive) return;
    st.need = false;                    /* consumed now; set again by input */
    const { w, h } = sizeCanvas();
    await withLock(async () => {
      if (!st.alive) return;
      const e = engine();
      const key = previewKey(st.params);
      if (!st.actor || st.key !== key) {
        if (st.actor) { try { st.actor.dispose(); } catch (err) {} st.actor = null; }
        try {
          const built = await buildActor(st.params);
          if (!st.alive) { try { built.actor.dispose(); } catch (err) {} return; }
          st.actor = built.actor;
          st.key = key;
          st.error = null;
        } catch (err) {
          st.error = (err && err.message) || 'could not build the 3D actor';
          st.key = key;
          return;
        }
      }
      if (!st.actor) return;
      if (!st.actor.group.parent) e.holder.add(st.actor.group);
      e.renderer.setSize(w, h, false);
      const box = frameCamera(st.actor.group, e.camera, w, h, st.yaw, st.zoom);
      if (box) e.ground.position.y = box.min.y;
      e.renderer.render(e.scene, e.camera);
      ctx.clearRect(0, 0, canvas2d.width, canvas2d.height);
      ctx.drawImage(e.renderer.domElement, 0, 0, canvas2d.width, canvas2d.height);
    }).catch(() => {});
    if (st.alive && st.need) tick();    /* input arrived while we rendered */
  }

  function tick() {
    if (!st.alive || st.ticking) return;
    st.ticking = true;
    requestAnimationFrame(() => {
      st.ticking = false;
      if (st.alive && st.need) frame();
    });
  }

  /* pointer drag = rotate, wheel = zoom */
  let dragging = false, lastX = 0;
  const down = (ev) => { dragging = true; lastX = ev.clientX; canvas2d.setPointerCapture && canvas2d.setPointerCapture(ev.pointerId); };
  const move = (ev) => {
    if (!dragging) return;
    st.yaw -= (ev.clientX - lastX) * 0.011;
    lastX = ev.clientX;
    st.need = true; tick();
  };
  const up = () => { dragging = false; };
  const wheel = (ev) => {
    ev.preventDefault();
    st.zoom = Math.min(2.2, Math.max(0.55, st.zoom * (ev.deltaY > 0 ? 1.08 : 0.92)));
    st.need = true; tick();
  };
  canvas2d.addEventListener('pointerdown', down);
  canvas2d.addEventListener('pointermove', move);
  canvas2d.addEventListener('pointerup', up);
  canvas2d.addEventListener('pointercancel', up);
  canvas2d.addEventListener('wheel', wheel, { passive: false });

  st.setParams = (p) => { st.params = defaultParams(p); st.need = true; tick(); };
  st.setYaw = (y) => { st.yaw = y; st.need = true; tick(); };
  st.getPose = () => ({ yaw: st.yaw, zoom: st.zoom });
  st.dispose = () => {
    st.alive = false;
    canvas2d.removeEventListener('pointerdown', down);
    canvas2d.removeEventListener('pointermove', move);
    canvas2d.removeEventListener('pointerup', up);
    canvas2d.removeEventListener('pointercancel', up);
    canvas2d.removeEventListener('wheel', wheel);
    if (st.actor) {
      const a = st.actor;
      const e = E;
      if (e && a.group.parent) e.holder.remove(a.group);
      try { a.dispose(); } catch (err) {}
      st.actor = null;
    }
  };

  st.need = true;
  tick();
  return st;
}

/* test/debug handle */
if (typeof window !== 'undefined') {
  window.__charPreview = {
    cache, engine, previewKey, requestSnapshot, createLivePreview,
    /* pass-2 diagnostics: pending queue keys + the lock chain tail */
    _dbg: () => ({ inflight: Array.from(inflight.keys()), cacheSize: cache.size }),
    _chain: () => chain
  };
}
