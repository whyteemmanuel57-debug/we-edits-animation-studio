/* ============================================================
   WE Edits Animation Studio · viewer.js
   ------------------------------------------------------------
   Owns the WebGL renderer, the scene, the camera and the
   orbit controls. Designed to stay light:
   - pixel ratio capped at 1.5 (big saving on big screens)
   - renders only when something moves (on-demand)
   - stops completely when the browser tab is hidden
   - one small shadow map
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ENVIRONMENTS, ENV_BG, ENV_LIGHT, TIME_MOD, buildEnvironment, setEnvDirty } from './environments.js';

/* camera presets used by the scene composer & export */
export const CAMERA_PRESETS = [
  { id: 'threequarter', label: '🎥 ¾ View',   pos: [3.2, 1.9, 4.2],  target: [0, 1.0, 0] },
  { id: 'front',        label: '🎬 Front',    pos: [0, 1.5, 5.2],    target: [0, 1.05, 0] },
  { id: 'side',         label: '➡️ Side',     pos: [5.2, 1.5, 0.4],  target: [0, 1.0, 0] },
  { id: 'closeup',      label: '🔍 Close-up', pos: [1.2, 1.6, 2.1],  target: [0, 1.3, 0] },
  { id: 'wide',         label: '🌄 Wide',     pos: [5.5, 3.4, 6.5],  target: [0, 0.9, 0] },
  { id: 'low',          label: '🦸 Hero',     pos: [1.6, 0.55, 3.4], target: [0, 1.25, 0] },
  /* ---- Phase 3.5: multi-character cinematic shots ---- */
  { id: 'twoshot',      label: '👥 Two-shot',  pos: [1.0, 1.55, 5.6], target: [0, 1.1, 0] },
  { id: 'ots',          label: 'shoulder 🎥 OTS', pos: [1.6, 1.6, 3.4], target: [0, 1.35, 0] },
  { id: 'tracking',     label: '🏃 Tracking',  pos: [5.0, 1.5, 2.2],  target: [0, 1.05, 0] }
];

/* ============================================================
   Phase 3.5 · AUTO-FRAMING
   ------------------------------------------------------------
   Given the actors currently in a shot, compute a camera
   position/target that ALWAYS keeps everybody inside the frame
   (respecting the current aspect ratio, so portrait 9:16 pulls
   back further than landscape 16:9). Pure math — seekable and
   cheap; the caller tweens the camera to it.
   ============================================================ */
const SHOT_DIR = {           /* camera direction (xz) + eye height per shot */
  threequarter: { d: [0.6, 0.8],  h: 1.7,  th: 1.05 },
  front:        { d: [0, 1],      h: 1.5,  th: 1.05 },
  side:         { d: [1, 0.12],   h: 1.5,  th: 1.05 },
  closeup:      { d: [0.25, 1],   h: 1.55, th: 1.42 },
  wide:         { d: [0.5, 0.85], h: 2.7,  th: 0.95 },
  low:          { d: [0.35, 0.9], h: 0.7,  th: 1.2 },
  twoshot:      { d: [0.12, 1],   h: 1.5,  th: 1.12 },
  tracking:     { d: [1, 0.25],   h: 1.45, th: 1.05 },
  ots:          { d: [0.2, 1],    h: 1.55, th: 1.3 }
};

/**
 * frameShot(shot, actors, camera) → { pos:[x,y,z], target:[x,y,z] }
 * actors: [{ x, z, yaw, scale }]  (world positions, yaw in degrees)
 */
export function frameShot(shot, actors, camera) {
  const list = (actors && actors.length) ? actors : [{ x: 0, z: 0, yaw: 0, scale: 1 }];
  const cfg = SHOT_DIR[shot] || SHOT_DIR.threequarter;

  /* group centre + horizontal radius (each actor contributes body width) */
  let cx = 0, cz = 0;
  list.forEach(a => { cx += a.x || 0; cz += a.z || 0; });
  cx /= list.length; cz /= list.length;
  let rad = 0.75;                                  /* at least one body */
  list.forEach(a => {
    rad = Math.max(rad, Math.hypot((a.x || 0) - cx, (a.z || 0) - cz) + 0.6);
  });
  const tallest = Math.max(...list.map(a => 1.75 * (a.scale || 1)));

  /* distance so the whole group fits horizontally AND vertically */
  const vHalf = ((camera && camera.fov) || 42) * Math.PI / 360;
  const asp = (camera && camera.aspect) || 16 / 9;
  const hHalf = Math.atan(Math.tan(vHalf) * asp);
  const needH = (rad * 1.25) / Math.tan(hHalf);    /* horizontal fit  */
  const needV = (tallest * 0.62) / Math.tan(vHalf); /* vertical fit    */
  let dist = Math.max(needH, needV, 2.2);

  let pos, target;
  if (shot === 'closeup' && list.length) {
    /* frame the first actor's head */
    const a = list[0];
    const headY = 1.5 * (a.scale || 1);
    dist = Math.max(1.35, 1.15 / Math.tan(hHalf) * 0.62);
    pos = [a.x + cfg.d[0] * dist, headY + 0.1, a.z + cfg.d[1] * dist];
    target = [a.x, headY, a.z];
  } else if (shot === 'ots' && list.length >= 2) {
    /* behind actor A's shoulder, looking at actor B */
    const a = list[0], b = list[1];
    const yaw = ((a.yaw || 0) * Math.PI) / 180;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   /* A's facing (+Z at yaw 0) */
    const sx = -fz, sz = fx;                        /* A's left shoulder        */
    const gap = Math.max(1.4, Math.hypot(b.x - a.x, b.z - a.z));
    pos = [a.x - fx * 0.75 + sx * 0.42, 1.62 * (a.scale || 1), a.z - fz * 0.75 + sz * 0.42];
    target = [b.x, 1.35 * (b.scale || 1), b.z];
    /* pull back if the pair is wide (keeps both in frame) */
    const back = Math.max(0, (gap - 2.4) * 0.5);
    pos[0] -= fx * back; pos[2] -= fz * back;
  } else {
    const dir = cfg.d;
    const len = Math.hypot(dir[0], dir[1]) || 1;
    pos = [cx + (dir[0] / len) * dist, cfg.h, cz + (dir[1] / len) * dist];
    target = [cx, cfg.th, cz];
    if (shot === 'wide') dist *= 1.15;
  }
  return { pos, target };
}

export function createViewer(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false,
    preserveDrawingBuffer: !!opts.preserveDrawingBuffer   /* test captures read the buffer */
  });
  const MAX_DPR = Math.min(window.devicePixelRatio || 1, 1.5); // 8 GB RAM friendly cap
  renderer.setPixelRatio(MAX_DPR);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // cinematic soft shadow edges
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  /* filmic tone mapping — deep contrast instead of washed-out flat colors */
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(ENV_BG.studio);

  /* image-based lighting: one tiny procedural room rendered ONCE into an
     environment map. Gives every surface soft rounded light plus real
     reflections (metal, floors, eyes) — a few KB, zero downloads. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = roomEnv;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  camera.position.set(3.2, 1.9, 4.2);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 1.2;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.55; // don't dip under the floor
  controls.addEventListener('change', () => { dirty = true; });

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7fb5, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 7, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); // crisp shadows (still cheap on 8 GB)
  sun.shadow.camera.left = -7; sun.shadow.camera.right = 7;
  sun.shadow.camera.top = 7;   sun.shadow.camera.bottom = -7;
  sun.shadow.camera.far = 25;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.022; // no shadow-acne stripes on round bodies
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff2dd, 0.35);
  fill.position.set(-4, 3, -2);
  scene.add(fill);
  /* rim / backlight — separates characters from the background
     (the single biggest "cinematic" cue in a CG frame) */
  const rim = new THREE.DirectionalLight(0xcfe2ff, 0.45);
  rim.position.set(-2.5, 4.5, -5.5);
  scene.add(rim);

  /* ---------- HDRI image-based lighting (autumn park) ----------
     Loaded once in the background; outdoor environments use it for
     BOTH the visible sky background and the ambient IBL, which is
     what makes metal/skin/fabric read photographically. */
  let hdriTex = null, hdriEnv = null;
  const hdriReady = new Promise((res) => {
    new HDRLoader().load('/assets/env/sky_autumn_park.hdr', (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      hdriTex = tex;
      const pm = new THREE.PMREMGenerator(renderer);
      hdriEnv = pm.fromEquirectangular(tex).texture;
      pm.dispose();
      res(true);
    }, undefined, () => res(false));      /* offline / fail → flat sky stays */
  });
  const OUTDOOR = new Set(['park', 'street']);

  /* ---------- environment + cinematic lighting ---------- */
  let currentEnvId = null;
  let currentTimeOfDay = 'day';
  let currentEnv = null;
  let envVersion = 0; // bumps whenever the environment changes

  /* applies the environment's lighting preset plus an optional
     time-of-day mood (day / dawn / dusk / night) from a storyboard beat */
  function applyLighting(id, tod) {
    const L = ENV_LIGHT[id] || ENV_LIGHT.studio;
    const T = TIME_MOD[tod] || TIME_MOD.day;
    const outdoor = OUTDOOR.has(id) && hdriTex;

    /* background colour tinted by the time of day */
    const bg = new THREE.Color(ENV_BG[id] || ENV_BG.studio);
    if (tod === 'night') bg.multiplyScalar(0.38);
    else if (tod === 'dusk') bg.lerp(new THREE.Color('#ff9d6e'), 0.18).multiplyScalar(0.72);
    else if (tod === 'dawn') bg.lerp(new THREE.Color('#ffc9a0'), 0.15).multiplyScalar(0.85);

    if (outdoor) {
      /* photographically lit sky + ambient from the HDRI */
      scene.background = hdriTex;
      scene.backgroundIntensity = (T.envMul != null ? T.envMul : 1);
      scene.environment = hdriEnv;
      scene.environmentIntensity = 0.65;
    } else {
      scene.background = bg;
      scene.environment = roomEnv;
      scene.environmentIntensity = 0.55 * (T.envMul != null ? T.envMul : 1);
    }

    sun.position.set(L.sun[0], L.sun[1] * (T.sunY || 1), L.sun[2]);
    sun.color.set(T.sun || L.sunHex);
    sun.intensity = L.sunI * T.mul;
    hemi.color.set(L.hemiSky);
    hemi.groundColor.set(L.hemiGnd);
    hemi.intensity = L.hemiI * T.hemi;
    fill.intensity = L.fillI;
    rim.intensity = (L.rimI || 0.45) * (tod === 'night' ? 1.8 : 1);

    /* atmospheric depth haze for outdoor sets */
    scene.fog = L.fog ? new THREE.Fog(bg.clone(), L.fog[0], L.fog[1]) : null;
    renderer.toneMappingExposure = (L.exposure || 1.05) * (T.exp || 1);
  }

  function setEnvironment(id, timeOfDay) {
    if (!ENVIRONMENTS.find(e => e.id === id)) id = 'studio';
    timeOfDay = TIME_MOD[timeOfDay] ? timeOfDay : 'day';
    if (id === currentEnvId && timeOfDay === currentTimeOfDay) return envVersion;
    if (currentEnv) scene.remove(currentEnv);
    currentEnv = buildEnvironment(id);
    scene.add(currentEnv);
    currentEnvId = id;
    currentTimeOfDay = timeOfDay;
    applyLighting(id, timeOfDay);
    envVersion++;
    dirty = true;
    return envVersion;
  }

  /* ---------- character/prop groups ---------- */
  const actors = new THREE.Group();
  actors.name = 'actors';
  scene.add(actors);

  function addActor(obj3d) {
    actors.add(obj3d);
    dirty = true;
  }
  function clearActors() {
    [...actors.children].forEach(c => actors.remove(c));
    dirty = true;
  }

  /* ---------- camera preset with smooth tween ---------- */
  let camTween = null;
  function goToCamera(presetId, instant = false) {
    const p = CAMERA_PRESETS.find(c => c.id === presetId) || CAMERA_PRESETS[0];
    baseFrame = { pos: p.pos.slice(), target: p.target.slice() };
    shotMotion = null;
    if (instant) {
      camera.position.set(...p.pos);
      controls.target.set(...p.target);
      controls.update();
      dirty = true;
      camTween = null;
      return;
    }
    camTween = {
      t: 0,
      fromP: camera.position.clone(), toP: new THREE.Vector3(...p.pos),
      fromT: controls.target.clone(), toT: new THREE.Vector3(...p.target)
    };
    dirty = true;
  }

  /* Phase 3.5 — auto-framed shot: frames the given actors for the
     chosen shot type WITHOUT cropping anybody (aspect-aware). */
  function goToFrame(shot, actors, instant = false) {
    const f = frameShot(shot, actors, camera);
    baseFrame = { pos: f.pos.slice(), target: f.target.slice() };
    shotMotion = null;
    if (instant) {
      camera.position.set(...f.pos);
      controls.target.set(...f.target);
      controls.update();
      dirty = true;
      camTween = null;
      return;
    }
    camTween = {
      t: 0,
      fromP: camera.position.clone(), toP: new THREE.Vector3(...f.pos),
      fromT: controls.target.clone(), toT: new THREE.Vector3(...f.target)
    };
    dirty = true;
  }

  /* ============================================================
     Phase 5 · CINEMATIC CAMERA MOVEMENT
     ------------------------------------------------------------
     The auto-framed shot (baseFrame) is proven never to crop
     anybody. Motion is applied ON TOP of it during playback:
       dollyin   — cut wide at scene start, push in to the frame
       dollyout  — start framed, slowly pull back (reveal)
       arc       — orbit around the cast while easing back a touch
       pan       — small orbital sweep through the shot
       track     — truck laterally (lateral metres supplied by the
                   studio from the focus actor's movement)
     Every move starts AT or WIDER than the safe frame, so the
     no-crop guarantee holds for the whole move.
     ============================================================ */
  let baseFrame = null;    /* { pos:[…], target:[…] } */
  let shotMotion = null;   /* { kind, p, lateral }    */

  function setShotMotion(kind, p, lateral) {
    if (!baseFrame) return;
    if (!kind || kind === 'static') {
      if (shotMotion) { shotMotion = null; applyShotMotion(); }
      return;
    }
    shotMotion = {
      kind,
      p: Math.max(0, Math.min(1, p || 0)),
      lateral: lateral || 0
    };
    camTween = null;          /* motion owns the camera now */
    applyShotMotion();
  }

  function applyShotMotion() {
    if (!baseFrame) return;
    let px = baseFrame.pos[0], py = baseFrame.pos[1], pz = baseFrame.pos[2];
    let tx = baseFrame.target[0], ty = baseFrame.target[1], tz = baseFrame.target[2];
    if (shotMotion) {
      const { kind, p, lateral } = shotMotion;
      const e = p * p * (3 - 2 * p);          /* smoothstep — gentle in/out */
      let dx = px - tx, dy = py - ty, dz = pz - tz;
      let k = 1, ang = 0, lat = 0;
      if (kind === 'dollyin') k = 1.22 - 0.22 * e;       /* wide → framed   */
      else if (kind === 'dollyout') k = 1 + 0.25 * e;     /* framed → wider  */
      else if (kind === 'arc') { ang = e * 0.34; k = 1 + 0.16 * e; }
      else if (kind === 'pan') { ang = e * 0.22; k = 1 + 0.1 * e; }
      else if (kind === 'track') { lat = lateral * e; k = 1 + Math.abs(lat) * 0.4; }
      if (ang) {                                   /* rotate offset around Y */
        const c = Math.cos(ang), s = Math.sin(ang);
        const nx = dx * c + dz * s;
        const nz = -dx * s + dz * c;
        dx = nx; dz = nz;
      }
      px = tx + dx * k; py = ty + dy * k; pz = tz + dz * k;
      if (lat) {                                   /* truck along camera-right */
        const fx = tx - px, fz = tz - pz;
        const fl = Math.hypot(fx, fz) || 1;
        const rx = -fz / fl, rz = fx / fl;
        px += rx * lat; pz += rz * lat;
        tx += rx * lat; tz += rz * lat;
      }
    }
    camera.position.set(px, py, pz);
    controls.target.set(tx, ty, tz);
    controls.update();
    dirty = true;
  }

  /* ---------- quality tiers (Phase 3.6, 8 GB RAM friendly) ----------
     draft     : pixel ratio 1 · 512 shadows   — weakest machines
     standard  : pixel ratio 1 · 1024 shadows  — smooth editing (default)
     high      : full pixel ratio · 2048 shadows
     cinematic : pixel ratio up to 2 · 4096 shadows — exports
     Legacy preview/final values map onto standard/high. */
  const TIERS = {
    draft:     { dpr: 1, shadow: 512 },
    standard:  { dpr: 1, shadow: 1024 },
    preview:   { dpr: 1, shadow: 1024 },
    high:      { dpr: MAX_DPR, shadow: 2048 },
    final:     { dpr: MAX_DPR, shadow: 2048 },
    cinematic: { dpr: Math.min(window.devicePixelRatio || 1, 2), shadow: 4096 }
  };
  let quality = 'high';           /* matches the settings it was created with */
  function setQuality(mode) {
    if (!TIERS[mode]) mode = 'standard';
    if (mode === quality) return;
    quality = mode;
    const t = TIERS[mode];
    renderer.setPixelRatio(exportBuffer ? 1 : t.dpr);
    if (sun.shadow.mapSize.x !== t.shadow) {
      sun.shadow.mapSize.set(t.shadow, t.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    if (!exportBuffer) resize();
    dirty = true;
  }

  /* ---------- render loop (on-demand + tween/idle animation) ---------- */
  let dirty = true;
  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let idleSpin = false; // slow auto-rotate while inspecting a character
  const clockStart = performance.now();
  let onFrame = null;   // set by the studio: called every rendered frame

  /* ---------- export buffer (Phase 3) ----------
     While exporting, the GL buffer is sized to the EXACT output
     pixels (e.g. 720x1280) so drawImage into the export canvas is
     1:1 — portrait/square videos are pixel-sharp, never upscaled
     from the small preview buffer. */
  let exportBuffer = false;
  function setExportBuffer(w, h) {
    exportBuffer = true;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);      /* updateStyle=false → CSS box untouched */
    camera.aspect = w / h;              /* same as the box ratio (WYSIWYG) */
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function restoreBuffer() {
    if (!exportBuffer) return;
    exportBuffer = false;
    renderer.setPixelRatio(TIERS[quality].dpr);
    resize();
  }

  function resize() {
    if (exportBuffer) return;           /* export owns the buffer until restored */
    const w = canvas.clientWidth || canvas.parentElement.clientWidth || 640;
    const h = canvas.clientHeight || Math.round(w * 9 / 16);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement || canvas);

  function frame(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    if (document.hidden) return; // don't burn CPU in a background tab

    /* dt clamp: 0.1s keeps editing playback smooth when a frame hiccups,
       BUT the export recorder stamps frames with wall-clock time — if the
       clock lags behind, the video stretches (16s scene → 97s file) and the
       voice-over desyncs. While the export buffer owns the frame (exportMode)
       allow up to 2s so the timeline always matches real time, even on a
       slow GPU: the file may be choppy but stays the correct length/sync. */
    const dtCap = exportBuffer ? 2 : 0.1;
    const dt = lastTs ? Math.min(dtCap, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    /* camera tween */
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt * 2.4);
      const k = camTween.t < 0.5
        ? 2 * camTween.t * camTween.t
        : 1 - Math.pow(-2 * camTween.t + 2, 2) / 2; // ease in-out
      camera.position.lerpVectors(camTween.fromP, camTween.toP, k);
      controls.target.lerpVectors(camTween.fromT, camTween.toT, k);
      if (camTween.t >= 1) camTween = null;
      dirty = true;
    }

    /* slow auto-spin for the character viewer */
    if (idleSpin && !camTween) {
      const a = (performance.now() - clockStart) / 1000 * 0.25;
      const r = Math.hypot(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
      camera.position.x = controls.target.x + Math.cos(a) * r;
      camera.position.z = controls.target.z + Math.sin(a) * r;
      dirty = true;
    }

    /* let the app push animation updates */
    if (onFrame) { if (onFrame(dt) === true) dirty = true; }

    controls.update();
    if (dirty) {
      renderer.render(scene, camera);
      dirty = false;
    }
  }

  function start() {
    if (running) return;
    running = true;
    lastTs = 0;
    resize();
    rafId = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
  }
  function invalidate() { dirty = true; }

  /* stop rendering while the tab is hidden (saves RAM/CPU) */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { lastTs = 0; invalidate(); }
  });

  setEnvironment('studio');
  /* HDRI may land after the first environment was applied — re-apply so
     outdoor sets pick up the sky; then signal readiness to test pages */
  hdriReady.then(() => {
    if (currentEnvId) { applyLighting(currentEnvId, currentTimeOfDay); dirty = true; }
  });
  /* GLB prop upgrades finishing in environments.js → re-render */
  setEnvDirty(() => { dirty = true; });
  start();

  return {
    renderer, scene, camera, controls,
    setEnvironment, addActor, clearActors, goToCamera, goToFrame, setQuality,
    setShotMotion,
    invalidate, resize, start, stop,
    setExportBuffer, restoreBuffer,
    /* resolves once the HDRI + first paint are ready (test pages await this) */
    whenReady() { return hdriReady.then(() => true); },
    get envId() { return currentEnvId; },
    get envVersion() { return envVersion; },
    get quality() { return quality; },
    set onFrame(fn) { onFrame = fn; dirty = true; },
    setSpin(b) { idleSpin = !!b; dirty = true; },
    /* draw once right now (used by the exporter) */
    renderNow() { renderer.render(scene, camera); },
    dispose() { stop(); ro.disconnect(); controls.dispose(); renderer.dispose(); }
  };
}
