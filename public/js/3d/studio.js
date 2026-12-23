/* ============================================================
   WE Edits Animation Studio · studio.js — the main application
   ------------------------------------------------------------
   Connects: tabs, character library & customizer, scene
   composer, story → scenes, playback, music, subtitles,
   MP4 export and local storage.

   Keeps a single 3D viewer alive for everything (light on RAM).
   ============================================================ */
import {
  buildCharacter, defaultParams, PRESETS, CharacterBuildError,
  SKIN_TONES, SKIN_HEX, HAIR_COLORS, HAIR_STYLES, EYE_COLORS, TOP_COLORS, BOTTOM_COLORS,
  SHOE_COLORS, BODY_TYPES, AGES, EXPRESSIONS
} from './character.js?v=33';
import { ANIMATION_LIST, applyAnimation, blendAnimation, ONE_SHOT } from './animations.js';
import {
  preloadGLBCharacters, ensureModels, MODEL_LIST, resolveModel,
  modelLoadState, modelFileOf, modelErrorOf, clearModelFailure
} from './characterGLB.js?v=43';
import { ENVIRONMENTS, ENV_BG } from './environments.js';
import { createViewer, CAMERA_PRESETS } from './viewer.js';
import { storyToStoryboard, buildScenesFromStoryboard, normalizeScene, suggestExtrasCount } from './storyboard.js?v=31';
import { scriptToStoryboard, attachStepAudio, applyVoicePlan, renderScriptPreview, stripNamePrefix } from './phase4.js?v=30';
import { parseScript } from './scriptParser.js?v=30';
import { kindAudible, AUDIO_MODES, EMOTION_PROSODY, voiceFitsCategory } from './audioModes.js?v=29';
import {
  CHAR_CATEGORIES, categoryById, categoryModels, pickModelFor,
  VOICE_POOLS, NARRATOR_VOICES, poolEntryFor, voiceBaseFor,
  parseClothing, outfitModelFor, parseCharacterDescriptions, parseSceneDescriptions,
  ageParamFor, categoryFromAge, categoryFromText, ageFromText,
  genderFromWords, skinFromText, hairFromText, bodyFromText, personalityFromText,
  COSTUMES, costumesFor, costumeById, suggestCostume, GARMENT_COLORS
} from './casting.js?v=30';
/* Phase 5 · costume accessories + off-screen full-body previews */
import { EXTRA_OPTIONS, extraLabel } from './accessories.js?v=42';
import {
  previewKey, snapshotCached, requestSnapshot, createLivePreview
} from './charPreview.js?v=34';
import { makeProp, holdOf } from './props.js';
/* FIX 3 — reference-image uploads: local (free, no server) analysis
   of a user photo into character colours / scene environment */
import {
  REF_MAX_MB, REF_MAX_IMAGES, REF_ACCEPT, validateRefFile,
  fileToDataURL, loadImageFromDataURL, shrinkToStore,
  analyzeCharacterImage, analyzeSceneImage
} from './refimage.js?v=32';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ToonSplit = window.ToonSplit;
const ToonAudio = window.ToonAudio;

const LS_KEY = 'toonforge3d-v1';
const DEFAULT_MUSIC = { track: 'happy', volume: 0.55, on: true };
const VOICE_DEFAULT = 'en-US-AriaNeural';
/* sample script shown by 💡 Example — exercises scenes, dialogue and
   non-spoken directions exactly as the parser accepts them */
const EXAMPLE_SCRIPT =
`Scene 1: Morning at the warehouse
Elena checked the manifest twice and frowned. She said: "The shipment arrives before noon."
Marcus wiped his hands on his overalls and laughed. [He lifts a heavy crate onto the trolley]
Elena: Then we better start loading.
(STAGE DIRECTION: Marcus nods and walks to the forklift)

Scene 2: The loading bay
The forklift hums as crates stack up neatly by the door. Marcus wipes his brow and smiles proudly.
Elena said: "Perfect — we are ready for departure."
[The truck pulls away out of the yard]`;

/* ============================================================
   state
   ============================================================ */
let state = {
  characters: PRESETS.map((p, i) => ({
    id: 'ch' + i,
    name: p.name,
    params: defaultParams(p.params)
  })),
  /* Phase 5 · costumes the user saved from the character editor —
     reusable on any other character of the same category */
  costumes: [],
  scenes: [],
  music: { ...DEFAULT_MUSIC },
  subtitles: true,
  aspect: '16:9',   /* Phase 3/3.5: 16:9 | 9:16 | 1:1 | 4:5 | 4:3 | 3:2 | custom */
  aspectCustom: { w: 1024, h: 1024 },   /* Phase 3.5: custom W×H ratio */
  quality: 'standard',                /* Phase 3.6: draft | standard | high | cinematic */
  story: '',
  /* Phase 4: audio mode (narration|dialogue|combined|silent),
     narrator voice, global speed/volume and the per-name voice plan */
  audio: { mode: 'combined', narratorVoice: '', rate: 0, volume: 100, cast: {}, bases: {} }
};

let tab = 'characters';
let selCharId = state.characters[0].id;
let selSceneId = null;
let selInst = 0;
let previewAnim = 'idle';
let previewT = 0;
let VOICES = [{ id: VOICE_DEFAULT, label: 'Aria · US female' }];

/* playback */
let playing = false;
/* >0 while scene voices are being measured — freezes the timeline so
   the first lines never start late on a cold voice cache */
let voiceGate = 0;
let time = 0;
let curIdx = -1;
let exportMode = false;
let cancelExport = false;

/* ============================================================
   storage
   ============================================================ */
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  const ind = $('scriptSaved');
  if (ind) { ind.textContent = 'Saving…'; ind.classList.remove('saved'); }
  saveTimer = setTimeout(() => {
    try {
      state.story = $('storyInput').value;
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      if (ind) { ind.textContent = 'Saved ✓'; ind.classList.add('saved'); }
    } catch (e) {
      if (ind) { ind.textContent = 'Not saved (storage full)'; ind.classList.remove('saved'); }
    }
  }, 350);
}
function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return false;
    const p = JSON.parse(raw);
    if (p && Array.isArray(p.characters) && p.characters.length) {
      state = Object.assign(state, p);
      state.music = Object.assign({ ...DEFAULT_MUSIC }, p.music || {});
      state.audio = Object.assign(
        { mode: 'combined', narratorVoice: '', rate: 0, volume: 100, cast: {}, bases: {} },
        p.audio || {});
      if (!Array.isArray(state.scenes)) state.scenes = [];
      if (!Array.isArray(state.costumes)) state.costumes = [];
      state.scenes.forEach(normalizeScene); /* migrate Phase-2 scenes → sceneSpec v1 */
      migrateRobots();              /* Phase 5: legacy ROBOT → human (same id) */
      if (state.story) $('storyInput').value = state.story;
      if (!state.characters.find(c => c.id === selCharId)) selCharId = state.characters[0].id;
      if (state.scenes.length) selSceneId = state.scenes[0].id;
      return true;
    }
  } catch (e) {}
  return false;
}

/* ============================================================
   Phase 5 · R0-B0 REMOVAL — legacy robot migration
   ------------------------------------------------------------
   Older saves may contain a robot character (the old R0-B0
   preset). The library is human-only now, so on load such a
   character is converted to a HUMAN IN PLACE: the id stays the
   same, so every scene cast, script mapping and saved voice
   reference keeps working — nothing breaks, the robot is gone.
   The R0-B0 name itself is replaced (with every name-keyed
   reference moved along with it).
   ============================================================ */
function migrateRobots() {
  let touched = false;
  state.characters.forEach((ch) => {
    const p = ch.params;
    if (!p || (p.skin !== 'robot' && p.model !== 'robot')) return;
    touched = true;
    /* a plain, safe human look — the user can restyle from there */
    p.skin = 'light';
    p.model = 'auto';
    p.hairStyle = 'short';
    p.hairColor = 'brown';
    p.top = 'navy';
    p.bottom = 'gray';
    p.shoes = 'black';
    p.category = 'adultMale';
    p.age = 'adult';
    p.expression = p.expression || 'neutral';
    p.costume = '';
    p.tint = null;
    p.extras = [];
    p.skinTint = null;
    if (/^r0[\s-]?b0$/i.test(String(ch.name || '').trim())) {
      const oldName = ch.name;
      ch.name = 'Rowan';
      state.scenes.forEach((s) => (s.chars || []).forEach((ci) => {
        if (ci.name === oldName) ci.name = ch.name;
      }));
      if (state.audio) {
        ['cast', 'bases'].forEach((k) => {
          const bag = state.audio[k];
          if (bag && Object.prototype.hasOwnProperty.call(bag, oldName)) {
            bag[ch.name] = bag[oldName];
            delete bag[oldName];
          }
        });
      }
      if (ch.desc && ch.desc.name === oldName) ch.desc.name = ch.name;
    }
  });
  if (touched) {
    setTimeout(() => toast('Legacy robot character converted to a human — the library is human-only now', 'ok'), 400);
  }
}

/* ============================================================
   helpers
   ============================================================ */
function toast(msg, kind) {
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; }, 2600);
  setTimeout(() => el.remove(), 3100);
}
const getChar = (id) => state.characters.find(c => c.id === id);
const getScene = (id) => state.scenes.find(s => s.id === id);
const sceneDur = (s) => Math.max(1, s.duration || 5);
function totalDuration() { return state.scenes.reduce((a, s) => a + sceneDur(s), 0); }
function startOf(i) {
  let a = 0;
  for (let k = 0; k < i; k++) a += sceneDur(state.scenes[k]);
  return a;
}
function sceneAt(t) {
  let acc = 0;
  for (let i = 0; i < state.scenes.length; i++) {
    const d = sceneDur(state.scenes[i]);
    if (t < acc + d || i === state.scenes.length - 1) {
      return { index: i, local: clamp(t - acc, 0, d), start: acc };
    }
    acc += d;
  }
  return { index: 0, local: 0, start: 0 };
}
function fmt(t) {
  t = Math.max(0, t);
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}
const hexOf = (list, id, fb) => { const m = list.find(x => x.id === id); return m ? m.hex : fb; };

/* ============================================================
   Phase 4 · audio modes, voice plan, per-step utterances
   ============================================================ */
function ensureAudioState() {
  if (!state.audio) state.audio = {};
  const a = state.audio;
  if (!a.mode) a.mode = 'combined';
  if (a.rate == null) a.rate = 0;
  if (a.volume == null) a.volume = 100;
  if (!a.cast) a.cast = {};
  if (!a.bases) a.bases = {};        /* name → {pitch,rate} voice base prosody */
  if (!a.narratorVoice) a.narratorVoice = '';
  return a;
}
const audioMode = () => ensureAudioState().mode;
/* does the CURRENT mode voice this token kind? stage directions never pass */
function kindAudibleNow(kind) { return kindAudible(kind, audioMode()); }
function stepAudible(st) {
  return !!(st && st.audio && st.audio.kind && kindAudibleNow(st.audio.kind));
}
/* whose voice speaks this step? Resolved BY NAME first, so a line is
   never read with another character's voice, even when the step's body
   action belongs to someone else ("Mary speaks while John sits"). */
function speakerIdxOf(sc, st) {
  if (!sc || !st) return -1;
  const chars = sc.chars || [];
  const name = (st.audio && st.audio.speakerName) || st.speaker;
  if (name) {
    const k = chars.findIndex(c => c.name &&
      String(c.name).toLowerCase() === String(name).toLowerCase());
    if (k >= 0) return k;
  }
  return st.charIndex >= 0 ? st.charIndex : -1;
}
/* the ONE utterance for an audible lead step — null when this mode
   doesn't speak it (stage directions therefore always return null).
   Phase 4 completion: adds the voice's CATEGORY BASE prosody
   (boy pitch-up, senior slow-down — voicePlan.bases) and the
   line's EMOTION deltas on top of per-line + global delivery. */
function utteranceFor(st, sc) {
  if (!st || !st.audio || !st.audioLead || !stepAudible(st)) return null;
  const text = String(st.audio.text || '').trim();
  if (!text) return null;
  const a = ensureAudioState();
  const isNarr = st.audio.kind === 'narration';
  const inst = sc.chars ? sc.chars[speakerIdxOf(sc, st)] : null;
  if (st.audio.kind === 'dialogue' && inst && inst.voiceOn === false) return null;
  const voice = isNarr
    ? (a.narratorVoice || VOICE_DEFAULT)
    : ((inst && inst.voice) || VOICE_DEFAULT);
  const base = (a.bases && a.bases[isNarr ? 'Narrator' : ((inst && inst.name) || '')]) || null;
  const emo = EMOTION_PROSODY[String(st.audio.emotion || '').toLowerCase()] || null;
  return {
    text, voice,
    rate: clamp((st.audio.dRate || 0) + (a.rate || 0) +
                (base ? base.rate : 0) + (emo ? emo.rate : 0), -60, 100),
    pitch: clamp((st.audio.dPitch || 0) +
                 (base ? base.pitch : 0) + (emo ? emo.pitch : 0), -50, 50),
    volume: clamp((a.volume == null ? 100 : a.volume) + (st.audio.dVol || 0) +
                  (emo ? emo.vol : 0), 0, 200)
  };
}
/* fill the narrator voice dropdown once /api/voices lands */
function fillNarratorVoices() {
  const sel = $('narratorVoice');
  if (!sel) return;
  const a = ensureAudioState();
  sel.innerHTML = VOICES.map(v =>
    `<option value="${v.id}">${escapeHtml(v.label || v.id)}</option>`).join('');
  if (!VOICES.some(v => v.id === a.narratorVoice)) {
    const pref = VOICES.find(v => /sonia/i.test(v.id)) ||
      VOICES.find(v => /aria|jenny/i.test(v.id)) || VOICES[0];
    a.narratorVoice = pref ? pref.id : VOICE_DEFAULT;
    save();
  }
  sel.value = a.narratorVoice;
}
function refreshScriptPreview() {
  const el = $('storyInput');
  const t = el ? (el.value || '').trim() : '';
  const box = $('scriptPreview');
  if (!t) { if (box) box.hidden = true; return; }
  renderScriptPreview(parseScript(t), audioMode());
}

/* ============================================================
   viewer
   ============================================================ */
const viewer = createViewer($('gl'));
viewer.onFrame = tick;

let charActor = null;              // { group, rig, applyExpression, dispose }
let sceneActors = [];              // [{ inst, actor }]
let hintFaded = false;
viewer.controls.addEventListener('start', () => {
  if (!hintFaded) { hintFaded = true; $('viewportHint').classList.add('faded'); }
});

function disposeSceneActors() {
  sceneActors.forEach(a => { try { a.actor.dispose(); } catch (e) {} });
  sceneActors = [];
  disposeSceneProps();
}

/* ============================================================
   Phase 5 · Test 3 — 3D PROPS (pickup / carry / hand over)
   One prop instance per kind per scene. Its holder is decided
   purely by time (seek-safe): rest on floor → pickup mid-bend
   → rides the giver's handR → handover mid-extend → receiver.
   ============================================================ */
let sceneProps = [];   // [{ kind, group, giver, receiver, pickupT, handoverT, rest:{x,z}, holder }]

function disposeSceneProps() {
  sceneProps.forEach((p) => {
    try { if (p.group.parent) p.group.parent.remove(p.group); } catch (e) {}
    try { p.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); } catch (e) {}
  });
  sceneProps = [];
}

function buildSceneProps(scene) {
  disposeSceneProps();
  const steps = sceneSteps(scene);
  if (!steps) return;
  const byKind = new Map();
  steps.forEach((st) => {
    if (!st.prop || st.charIndex < 0) return;
    if (!byKind.has(st.prop)) byKind.set(st.prop, { kind: st.prop, pickup: null, handover: null });
    const rec = byKind.get(st.prop);
    if (st.action === 'pickup' && rec.pickup == null) rec.pickup = st;
    if (st.action === 'handover' && rec.handover == null) rec.handover = st;
  });
  byKind.forEach((rec) => {
    const giver = rec.pickup ? rec.pickup.charIndex
                : rec.handover ? rec.handover.charIndex : -1;
    if (giver < 0 || !sceneActors[giver]) return;
    /* receiver = somebody else on stage (the listener) */
    let receiver = -1;
    if (rec.handover) {
      receiver = sceneActors.findIndex((_, i) => i !== giver);
    }
    const g = makeProp(rec.kind);
    const inst = scene.chars[giver] || {};
    const yaw = ((inst.yaw || 0) * Math.PI) / 180;
    /* rest spot: half a step in front of the person who picks it up */
    const rest = { x: (inst.x || 0) + Math.sin(yaw) * 0.55, z: (inst.z || 0) + Math.cos(yaw) * 0.55 };
    g.position.set(rest.x, 0, rest.z);
    viewer.scene.add(g);
    sceneProps.push({
      kind: rec.kind, group: g, giver, receiver,
      /* no pickup step but a handover exists ("Ada handed the book to Kai"):
         the giver already holds it from the start — never on the floor */
      pickupT: rec.pickup ? rec.pickup.start + rec.pickup.dur * 0.55
              : rec.handover ? 0 : Infinity,
      handoverT: rec.handover ? rec.handover.start + rec.handover.dur * 0.6 : Infinity,
      rest, holder: -1
    });
  });
}

function updateSceneProps(t) {
  sceneProps.forEach((p) => {
    let holder = -1;
    if (t >= p.pickupT) holder = p.giver;
    if (t >= p.handoverT && p.receiver >= 0) holder = p.receiver;
    if (holder >= 0 && sceneActors[holder]) {
      const rig = sceneActors[holder].actor.rig;
      if (p.holder !== holder && rig.handR) {
        rig.handR.add(p.group);
        const h = holdOf(p.kind);
        p.group.position.set(h.pos[0], h.pos[1], h.pos[2]);
        p.group.rotation.set(h.rot[0], h.rot[1], h.rot[2]);
        p.holder = holder;
      }
    } else if (p.holder !== -1) {
      /* released before anybody caught it → put it back on the floor */
      viewer.scene.add(p.group);
      p.group.position.set(p.rest.x, 0, p.rest.z);
      p.group.rotation.set(0, 0, 0);
      p.holder = -1;
    }
  });
}

/* ============================================================
   FIX 1 — visible model loading / failure handling
   ------------------------------------------------------------
   buildCharacter() no longer hides problems behind a primitive
   stand-in. While a model file is still downloading we show a
   waiting badge and rebuild the moment it arrives; if the file is
   missing or broken the stage shows a REAL error naming the exact
   GLB file, with a Retry button. The procedural builder is only
   ever reached for genuinely unsupported params (and says so).
   ============================================================ */
let buildToken = 0;                 /* cancels stale async rebuilds */
const primNoticeShown = new Set();

function modelLabel(id) {
  const m = MODEL_LIST.find((x) => x.id === id);
  if (!m) return id || 'model';
  return String(m.label || id).replace(/^\S+\s*/, '') + ' (' + m.file + ')';
}
function clearStageError() {
  const el = $('stageError');
  if (el) { el.classList.add('hidden'); el.innerHTML = ''; delete el.dataset.model; }
}
function showStageError(err) {
  const id = (err && err.modelId) || null;
  const file = id ? modelFileOf(id) : null;
  const el = $('stageError');
  const why = err && err.message ? String(err.message) : 'Unknown model error';
  if (!el) { toast('⚠️ ' + why, 'err'); return; }
  let msg;
  if (err && err.reason === 'load-failed') {
    msg = 'Couldn’t load the 3D character file “' + (file || id) + '”: ' + why +
      '. The render is paused instead of showing a fake stand-in — check your connection, then press Retry.';
  } else if (err && err.reason === 'assemble-failed') {
    msg = 'The 3D model “' + (file || id) + '” failed to build: ' + why + '. Press Retry to try again.';
  } else {
    msg = why;
  }
  el.innerHTML = '<div class="se-icon">⚠️</div><div class="se-msg">' + escapeHtml(msg) + '</div>' +
    (id ? '<button class="btn small" id="btnStageRetry">🔄 Retry loading</button>' : '');
  el.classList.remove('hidden');
  if (id) el.dataset.model = id;
  $('stageBadge').textContent = '⚠️ 3D model unavailable';
  const rb = $('btnStageRetry');
  if (rb) rb.addEventListener('click', () => {
    clearModelFailure(id);
    clearStageError();
    if (tab === 'characters') showSelectedCharacter();
    else buildSceneView(curScene() || null);
  });
}
/* build one actor: null while loading (rebuilds on arrival) or on
   a hard error (shown on stage) — never a silent stand-in */
function safeBuildCharacter(params, onReady) {
  try {
    const a = buildCharacter(params);
    if (a && a.__primNotice && !primNoticeShown.has(a.__primNotice)) {
      primNoticeShown.add(a.__primNotice);
      toast('⚠️ ' + a.__primNotice, 'err');
    }
    return a;
  } catch (e) {
    if (e && e.name === 'CharacterBuildError' && e.reason === 'loading') {
      $('stageBadge').textContent = '⏳ Loading ' + modelLabel(e.modelId) + '…';
      ensureModels([e.modelId]).then(() => { if (onReady) onReady(); });
      return null;
    }
    showStageError(e);
    return null;
  }
}

/* ---- characters tab view ---- */
function showSelectedCharacter() {
  const my = ++buildToken;
  clearStageError();
  viewer.clearActors();
  disposeSceneActors();
  if (charActor) { try { charActor.dispose(); } catch (e) {} charActor = null; }
  const c = getChar(selCharId);
  if (!c) return;
  const actor = safeBuildCharacter(c.params, () => { if (my === buildToken) showSelectedCharacter(); });
  if (!actor) return;                 /* loading badge or stage error already shown */
  charActor = actor;
  charActor.group.position.set(0, 0, 0);
  viewer.addActor(charActor.group);
  viewer.setEnvironment('studio');
  viewer.setSpin(true);
  viewer.goToCamera('threequarter', true);
  $('stageBadge').textContent = '👤 ' + c.name;
  previewT = 0;
}

/* ---- scenes tab view ---- */
function buildSceneView(scene) {
  const my = ++buildToken;
  clearStageError();
  viewer.clearActors();
  disposeSceneActors();
  if (charActor) { try { charActor.dispose(); } catch (e) {} charActor = null; }
  viewer.setSpin(false);
  if (!scene) {
    viewer.setEnvironment('studio');
    $('stageBadge').textContent = '🎬 No scene selected';
    return;
  }
  /* FIX 1: every model this scene needs must actually be loaded
     BEFORE the actors build — previously lazy models silently
     rendered as primitive stand-ins on this path. Phase pre-5:
     background-crowd models count too. */
  const needIds = sceneModelIds(scene);
  const failed = needIds.filter((id) => modelLoadState(id) === 'failed');
  if (failed.length) {
    showStageError(new CharacterBuildError('load-failed', failed[0], modelErrorOf(failed[0]) || 'load failed'));
    return;
  }
  const waiting = needIds.filter((id) => {
    const st = modelLoadState(id);
    return st === 'idle' || st === 'loading';
  });
  if (waiting.length) {
    $('stageBadge').textContent = '⏳ Loading ' + waiting.length +
      '3D model' + (waiting.length === 1 ? '' : 's') + '…';
    ensureModels(waiting).then(() => { if (my === buildToken) buildSceneView(scene); });
    return;
  }
  /* Phase 3: the renderer reads the scene spec (environment +
     time-of-day lighting) when present, legacy fields otherwise */
  const tod = (scene.spec && scene.spec.environment && scene.spec.environment.timeOfDay) ||
              scene.envTod || 'day';
  viewer.setEnvironment(scene.environment || 'studio', tod);
  (scene.chars || []).forEach((inst) => {
    const ch = getChar(inst.charId) || state.characters[0];
    if (!ch) return;
    const actor = safeBuildCharacter(ch.params, () => { if (my === buildToken) buildSceneView(scene); });
    if (!actor) return;
    placeActor(actor, inst);
    viewer.addActor(actor.group);
    sceneActors.push({ inst, actor });
  });
  /* Phase pre-5 · automatic BACKGROUND CROWD — real rigged actors
     with seeded, varied params (category costume, skin, hair), no
     voice and no subtitle; poseActors animates them with everybody
     else. Count/seed live on the scene (0 = off). */
  extraPlan(scene).forEach((ex) => {
    const actor = safeBuildCharacter(ex.params, () => { if (my === buildToken) buildSceneView(scene); });
    if (!actor) return;
    placeActor(actor, { x: ex.x, z: ex.z, yaw: ex.yaw, scale: 1 });
    viewer.addActor(actor.group);
    sceneActors.push({
      inst: { expression: 'neutral', animation: 'idle', x: ex.x, z: ex.z, yaw: ex.yaw },
      actor
    });
  });
  buildSceneProps(scene);           /* Phase 5 · Test 3 — real 3D props */
  poseActors(scene, 1.15);          // nice static pose while editing
  /* Phase 3.5: story-generated scenes auto-frame the whole cast
     (initial marks + every move target) so nobody is cropped;
     Phase-3 scenes keep their original preset camera behaviour. */
  if (hasTimeline(scene)) frameSceneCamera(scene, true);
  else viewer.goToCamera(scene.camera, true);
  $('stageBadge').textContent = '🎬 ' + scene.name;
  viewer.invalidate();
}
function placeActor(actor, inst) {
  actor.group.position.set(inst.x || 0, inst.dy || 0, inst.z || 0);
  actor.group.rotation.y = ((inst.yaw || 0) * Math.PI) / 180;
  actor.group.scale.setScalar(inst.scale || 1);
}

/* Phase 3.5 — does this scene carry an ordered step timeline? */
const hasTimeline = (sc) => !!(sc && sc.spec && Array.isArray(sc.spec.steps) && sc.spec.steps.length);

/* steps of the scene, or null for Phase-2/3 legacy scenes */
function sceneSteps(sc) { return hasTimeline(sc) ? sc.spec.steps : null; }

/* per-actor step record (action/expression/move), 1:1 with steps */
function stepFor(inst, steps, i, k) {
  const st = steps[i];
  if (inst.sequence && inst.sequence.length === steps.length) return inst.sequence[i];
  const mine = st.charIndex === k || st.charIndex < 0;
  return {
    action: mine ? st.action : (st.speaker ? 'listen' : 'idle'),
    expression: st.expression,
    move: mine && st.move ? st.move : null,
    face: mine && st.face != null ? st.face : null
  };
}

/* ============================================================
   Phase 3.5 · CAMERA — frame the whole scene without cropping
   All initial positions AND every move target (enter / sit-down
   / stand-up) go into the framing bounds, so a character walking
   to their mark is never left outside the shot.
   ============================================================ */
function scenePathActors(scene) {
  const list = (scene.chars || []).map(c => ({
    x: c.x || 0, z: c.z || 0, yaw: c.yaw || 0, scale: c.scale || 1
  }));
  const steps = sceneSteps(scene);
  if (steps) {
    (scene.spec.actors || []).forEach((a, k) => {
      const seq = Array.isArray(a.sequence) ? a.sequence : null;
      steps.forEach((st, i) => {
        const rec = seq && seq.length === steps.length ? seq[i] : null;
        const mv = rec ? rec.move : (st.charIndex === k || st.charIndex < 0 ? st.move : null);
        if (mv && typeof mv.x === 'number') {
          const t = a.transform || {};
          list.push({ x: mv.x, z: mv.z || 0, yaw: t.yaw || 0, scale: t.scale || 1 });
        }
      });
    });
  }
  return list;
}
function frameSceneCamera(scene, instant) {
  const shot = (scene.spec && scene.spec.camera && scene.spec.camera.shot) || scene.camera || 'threequarter';
  const list = scenePathActors(scene);
  const focus = (scene.spec && scene.spec.camera && scene.spec.camera.focus) || 0;
  let ordered = list;
  if ((shot === 'closeup' || shot === 'ots') && list.length > 1) {
    const f = clamp(focus, 0, list.length - 1);
    const steps = sceneSteps(scene) || [];
    const spStep = steps.find(s => s.speaker);
    const spIdx = spStep && spStep.charIndex >= 0 ? spStep.charIndex : -1;
    /* closeup: framed actor first · ots: shoulder (focus) then speaker */
    const second = (shot === 'ots' && spIdx >= 0 && spIdx !== f) ? spIdx : -1;
    ordered = [list[f]]
      .concat(second >= 0 ? [list[second]] : [])
      .concat(list.filter((_, i) => i !== f && i !== second));
  }
  viewer.goToFrame(shot, ordered, instant !== false);
}

/* ============================================================
   Phase 5 · CAMERA MOVEMENT during playback
   Progress = scene local time ÷ scene duration. 'track' derives
   its lateral metres from how far the focus actor has moved, so
   the camera trucks alongside them. Static while editing.
   ============================================================ */
function updateCameraMotion(scene, local) {
  const spec = scene.spec;
  const mv = (spec && spec.camera && spec.camera.movement) || 'static';
  if (mv === 'static' || !viewer.setShotMotion) { viewer.setShotMotion && viewer.setShotMotion('static'); return; }
  const dur = Math.max(0.5, (spec.timing && spec.timing.duration) || scene.duration || 5);
  const p = clamp(local / dur, 0, 1);
  let lateral = 0;
  if (mv === 'track') {
    const focus = clamp((spec.camera.focus) || 0, 0, Math.max(0, scene.chars.length - 1));
    const inst = scene.chars[focus];
    const steps = sceneSteps(scene);
    if (inst && steps) {
      const t0 = evalTransform(inst, steps, focus, 0);
      const t1 = evalTransform(inst, steps, focus, local);
      lateral = clamp((t1.x - t0.x) * 0.55, -1.1, 1.1);
    }
  }
  viewer.setShotMotion(mv, p, lateral);
}

/* ============================================================
   Phase 3.5 · POSE — the timeline drives every actor
   For each frame: which step are we in → that step's expression,
   animation (cross-faded over 0.4 s so nothing snaps), position/
   yaw along the step's move path, and a head turn toward whoever
   is speaking. Legacy scenes keep the old static behaviour.
   ============================================================ */
const smooth01 = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const lerpN = (a, b, k) => a + (b - a) * k;

/* ============================================================
   Phase 4 · FOOT LOCK — how far has this actor travelled?
   Mirrors evalTransform's move walk exactly, so the gait phase
   can be driven by DISTANCE instead of clock time (the old
   time-based gait made feet slide whenever the path eased).
   ============================================================ */
const GAIT = { walk: { cyc: 1.05, dist: 0.9 }, run: { cyc: 0.6, dist: 1.7 } };

function pathDistance(inst, steps, k, t) {
  let bx = inst.x || 0, bz = inst.z || 0;
  let total = 0, partial = null;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (t < st.start) break;
    const rec = stepFor(inst, steps, i, k);
    const mv = rec && rec.move;
    if (mv && typeof mv.x === 'number') {
      const tx = mv.x, tz = mv.z || 0;
      const win = Math.max(0.3, st.dur || 1);
      const seg = Math.hypot(tx - bx, tz - bz);
      if (t >= st.start + win) { total += seg; bx = tx; bz = tz; }
      else partial = { seg, p: smooth01((t - st.start) / win) };
    }
  }
  return total + (partial ? partial.seg * partial.p : 0);
}

function evalTransform(inst, steps, k, t) {
  /* walk the timeline from the start so any seek lands correctly */
  let bx = inst.x || 0, by = inst.dy || 0, bz = inst.z || 0, byaw = inst.yaw || 0;
  let moving = null;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (t < st.start) break;
    const rec = stepFor(inst, steps, i, k);
    const mv = rec && rec.move;
    if (mv && typeof mv.x === 'number') {
      const to = {
        x: mv.x, z: mv.z || 0,
        y: (typeof mv.seatT === 'number') ? mv.seatT - 0.64 : by,
        yaw: rec.face != null ? rec.face : byaw
      };
      const win = Math.max(0.3, st.dur || 1);
      if (t >= st.start + win) { bx = to.x; by = to.y; bz = to.z; byaw = to.yaw; moving = null; }
      else moving = { from: { x: bx, y: by, z: bz, yaw: byaw }, to, start: st.start, win };
    }
  }
  if (moving) {
    const p = smooth01((t - moving.start) / moving.win);
    return {
      x: lerpN(moving.from.x, moving.to.x, p),
      y: lerpN(moving.from.y, moving.to.y, p),
      z: lerpN(moving.from.z, moving.to.z, p),
      yaw: lerpN(moving.from.yaw, moving.to.yaw, p)
    };
  }
  return { x: bx, y: by, z: bz, yaw: byaw };
}

function poseActors(scene, t, timeline) {
  const steps = sceneSteps(scene);
  const useTL = timeline && steps;
  updateSceneProps(t);              /* Phase 5 · Test 3 — prop holder follows time */

  if (!useTL) {
    /* legacy / editing pose — unchanged Phase 2/3 behaviour */
    sceneActors.forEach(({ inst, actor }, k) => {
      actor.applyExpression(actor.rig, inst.expression);
      applyAnimation(inst.animation || 'idle', actor.rig, t + k * 0.7);
      if (actor.rig.flush) actor.rig.flush();   /* GLB retarget */
    });
    return;
  }

  /* pass 1 — resolve every actor's transform at time t (for gaze) */
  const tf = sceneActors.map(({ inst }, k) => evalTransform(inst, steps, k, t));

  /* which step are we in */
  let idx = 0;
  for (let i = 0; i < steps.length; i++) if (t >= steps[i].start) idx = i;
  const st = steps[idx];
  const prev = idx > 0 ? steps[idx - 1] : null;
  const local = Math.max(0, t - st.start);
  const kBlend = prev ? clamp(local / 0.4, 0, 1) : 1;

  /* the speaker of this moment (fall back to the last one seen).
     Phase 4: resolved BY NAME so the gaze follows whoever actually
     speaks, even when the step's body action belongs to another actor. */
  let spIdx = -1;
  for (let i = 0; i <= idx; i++) {
    const s2 = steps[i];
    if (!s2.speaker) continue;
    const kk = speakerIdxOf(scene, s2);
    if (kk >= 0) spIdx = kk;
  }
  /* lip-sync target: ONLY the actor whose voice is audible in this step
     (narration → nobody on screen; stage directions → nobody) */
  let lipFor = -1;
  if (st.audio) {
    if (stepAudible(st) && st.audio.kind === 'dialogue') lipFor = speakerIdxOf(scene, st);
  } else {
    lipFor = spIdx;                              /* legacy scenes */
  }

  sceneActors.forEach(({ inst, actor }, k) => {
    const rec = stepFor(inst, steps, idx, k);
    const recPrev = prev ? stepFor(inst, steps, idx - 1, k) : null;

    /* expression first — applyExpression runs before animation */
    actor.applyExpression(actor.rig, rec.expression || inst.expression || 'happy');

    /* animation, cross-faded across the step boundary */
    const cyc = t + k * 0.7;
    /* foot lock: walk/run advance by DISTANCE travelled, so feet plant
       instead of sliding when the path eases in/out */
    const gaitT = (action) => {
      const g = GAIT[action];
      if (!g) return null;
      const d = pathDistance(inst, steps, k, t);
      if (d < 0.001) return null;              /* standing still → clock gait */
      return (d / g.dist) * g.cyc;
    };
    const tOf = (action, stepLocal) => {
      if (ONE_SHOT.has(action)) return stepLocal;
      return gaitT(action) != null ? gaitT(action) : cyc;
    };
    const a = recPrev ? recPrev.action : rec.action;
    const b = rec.action;
    if (kBlend < 1 && a !== b) {
      blendAnimation(a, b, actor.rig,
        tOf(a, Math.max(0, t - (prev ? prev.start : 0))), tOf(b, local), kBlend);
    } else {
      applyAnimation(b, actor.rig, tOf(b, local));
    }

    /* ---- lip sync: the speaker's mouth follows the real voice level ----
       Falls back to the animation's built-in mouth when audio is silent
       (level 0) — e.g. scrubbing without playback. */
    if (lipFor >= 0 && lipFor === k && ToonAudio.lipLevel) {
      const lvl = ToonAudio.lipLevel();
      if (lvl > 0.04) {
        actor.rig.mouthLine.visible = false;
        actor.rig.mouthOpen.scale.y = 0.12 + lvl * 0.8;
        actor.rig.mouthOpen.scale.x = 0.62;
      } else {
        /* voice paused or ended → close at once, so the mouth is never
           left frozen open on the silent step that follows */
        actor.rig.mouthLine.visible = true;
        actor.rig.mouthOpen.scale.y = 0.01;
      }
    }

    /* ---- mouth discipline: a mouth only opens for a voice ----
       The 'talk' animation carries a built-in fake lip-flap, and a
       cross-fade re-opens the mouth from the PREVIOUS action — during
       playback neither may "speak" for stage directions, narration,
       muted lines or a gap between words. Emotion mouths (laugh / cry
       / gasp) stay visible — they are not speech. Silent mode keeps
       the flap (a silent film mimes) and scrubbing keeps it (editor
       affordance). */
    if (playing && st.audio && audioMode() !== 'silent') {
      const mine = lipFor === k && stepAudible(st);
      const voiced = ToonAudio.lipLevel && ToonAudio.lipLevel() > 0.04;
      const emote = b === 'laugh' || b === 'cry' || b === 'surprise';
      if (!(mine && voiced) && !emote) {
        actor.rig.mouthLine.visible = true;
        actor.rig.mouthOpen.scale.y = 0.01;
      }
    }

    /* position / yaw along this actor's move path */
    const p = tf[k];
    actor.group.position.set(p.x, p.y, p.z);
    actor.group.rotation.y = (p.yaw * Math.PI) / 180;

    /* gaze: turn the head toward whoever is speaking */
    if (spIdx >= 0 && spIdx !== k && tf[spIdx]) {
      const dx = tf[spIdx].x - p.x;
      const dz = tf[spIdx].z - p.z;
      if (dx * dx + dz * dz > 0.05) {
        const want = Math.atan2(dx, dz);              /* world face direction */
        const cur = (p.yaw * Math.PI) / 180;
        let rel = want - cur;
        rel = Math.atan2(Math.sin(rel), Math.cos(rel)); /* wrap to ±180° */
        actor.rig.head.rotation.y += clamp(rel, -0.65, 0.65) * 0.8;
      }
    }

    /* ---- secondary motion: head lag (follow-through) ----
       When the body yaws quickly, the head trails behind and catches up
       a beat later — the single cheapest cue that reads as "alive". */
    const yawNow = p.yaw;
    const prevYaw = actor._prevYaw;
    actor._prevYaw = yawNow;
    if (prevYaw != null) {
      let dyaw = yawNow - prevYaw;
      dyaw = ((dyaw + 540) % 360) - 180;               /* wrap to ±180° */
      const lag = clamp(dyaw * 0.045, -0.22, 0.22);    /* frame-rate-ish scaled */
      actor.rig.head.rotation.y -= lag;
      actor.rig.spine.rotation.y += lag * 0.35;        /* torso counter-twist */
    }

    /* GLB retarget: convert proxy pose → real skeleton (last) */
    if (actor.rig.flush) actor.rig.flush();
  });
}

/* ============================================================
   frame tick — drives animation every rendered frame
   ============================================================ */
function tick(dt) {
  /* characters tab: loop the preview animation */
  if (tab === 'characters') {
    if (charActor) {
      previewT += dt;
      charActor.applyExpression(charActor.rig, charActor.params.expression);
      applyAnimation(previewAnim, charActor.rig, previewT);
      if (charActor.rig.flush) charActor.rig.flush();
      return true;
    }
    return false;
  }
  /* playback */
  if (playing) {
    if (!voiceGate) time += dt;      /* voices still loading → hold the frame */
    const T = totalDuration();
    if (time >= T) {
      time = T;
      pausePlayback();
      if (curIdx !== state.scenes.length - 1) enterScene(state.scenes.length - 1);
      updateTransport();
      if (!exportMode) toast('▶ Finished — press ↺ to watch again', 'ok');
      return true;
    }
    const { index, local } = sceneAt(time);
    if (index !== curIdx) enterScene(index);
    const sc = state.scenes[index];
    if (sc) {
      poseActors(sc, local, true);
      updateCameraMotion(sc, local);   /* Phase 5 · dolly / arc / pan / track */
    }
    updateSubtitle(sc, local);
    updateTransport();
    return true;
  }
  return false;
}

/* ============================================================
   scenes: enter / voices / subtitles
   ============================================================ */
function enterScene(i) {
  const sc = state.scenes[i];
  if (!sc) return;
  curIdx = i;
  buildSceneView(sc);
  if (tab === 'scenes' || tab === 'story') renderSceneList(); // keep highlight in sync
  if (playing || exportMode) {
    updateSubtitle(sc, 0);
    playSceneVoices(sc);
  }
}
async function playSceneVoices(sc) {
  voiceGate++;                       /* hold the timeline while voices load */
  try {
    /* bound the wait: a hung TTS request must never freeze playback.
       On timeout the gate releases, the timeline runs, and the late
       continuation still schedules safely (token / playing guards).
       15s covers a cold-cache measure of a full scene on a slow line. */
    await Promise.race([
      sceneVoicesInner(sc).catch(() => {}),
      new Promise((r) => setTimeout(r, 15000))
    ]);
  } finally { voiceGate--; }
}
async function sceneVoicesInner(sc) {
  ToonAudio.stopVoice();
  const token = ++sceneVoiceToken;              /* a newer scene may take over */
  const steps = sceneSteps(sc);
  const idxAt = state.scenes.indexOf(sc);

  /* ---- Phase 3.5/4: one voice per SPOKEN step, timed to the step ---- */
  if (steps) {
    const items = [];
    steps.forEach((st) => {
      const u = utteranceFor(st, sc);            /* null for directions/muted modes */
      if (u) items.push({ start: st.start, u });
    });
    if (items.length) {
      /* fetch all first (cache hits are instant), then schedule from
         ONE origin so every delay lands on its step's start time */
      let recs = [];
      try { recs = await Promise.all(items.map(it => ToonAudio.measureSpeak(it.u))); }
      catch (e) { recs = items.map(() => 0); }
      if (token !== sceneVoiceToken) return;     /* scene changed while loading */
      if (!playing) return;                      /* paused mid-load — resume reschedules */
      const anchor = Math.max(0, time - (idxAt >= 0 ? startOf(idxAt) : 0));
      let prevEnd = 0;
      items.forEach((it, i) => {
        const dur = recs[i] || 0;
        const absStart = Math.max(it.start, prevEnd);
        prevEnd = absStart + dur;
        /* lines missed while loading are dropped, never piled up */
        if (absStart < anchor - 0.5) return;
        const delay = Math.max(0, absStart - anchor);
        ToonAudio.speak(it.u, delay).catch(() => {});
      });
      return;
    }
    /* Phase-4 timeline but this mode speaks nothing (silent / all muted) */
    if (steps.some(s => s.audio)) return;

    /* legacy Phase-3.5 scenes (no audio metadata): original behaviour */
    const spoken = [];
    steps.forEach((st) => {
      if (!st.speaker || !(st.text || '').trim()) return;
      const inst = (sc.chars || [])[st.charIndex >= 0 ? st.charIndex : 0];
      if (!inst || inst.voiceOn === false) return;
      spoken.push({
        start: st.start,
        obj: { narration: st.text, voice: inst.voice || VOICE_DEFAULT, voiceOn: true }
      });
    });
    if (!spoken.length) return;
    let recs = [];
    try { recs = await Promise.all(spoken.map(s => ToonAudio.getVoice(s.obj))); } catch (e) {}
    if (token !== sceneVoiceToken) return;
    if (!playing) return;
    const anchor = Math.max(0, time - startOf(Math.max(0, idxAt)));
    let prevEnd = 0;
    spoken.forEach((s) => {
      const rec = recs[spoken.indexOf(s)];
      const dur = rec ? (rec.duration || 0) : 0;
      const absStart = Math.max(s.start, prevEnd);
      prevEnd = absStart + dur;
      /* lines missed while loading are dropped, never piled up */
      if (absStart < anchor - 0.5) return;
      const delay = Math.max(0, absStart - anchor);
      ToonAudio.playVoice(s.obj, delay, { stop: false }).catch(() => {});
    });
    return;
  }

  /* ---- legacy scenes: one voice per character, as before ---- */
  let cum = 0.25;
  for (const inst of (sc.chars || [])) {
    if (!inst.voiceOn || !(inst.narration || '').trim()) continue;
    try {
      const rec = await ToonAudio.getVoice(inst);
      if (token !== sceneVoiceToken) return;
      if (rec) { ToonAudio.playVoice(inst, cum, { stop: false }); cum += rec.duration; }
    } catch (e) { /* voice unavailable — scene still plays */ }
  }
}
/* bump to cancel in-flight voice scheduling from a previous scene */
let sceneVoiceToken = 0;
function currentSubtitleText(local) {
  const sc = state.scenes[curIdx];
  if (!sc) return '';
  if (local == null) local = Math.max(0, time - startOf(curIdx));
  const steps = sceneSteps(sc);
  if (steps) {
    /* the sentence that is on screen right now — only when this mode
       actually voices it (never for stage directions or muted kinds) */
    let txt = '';
    for (const st of steps) {
      if (local >= st.start && (st.text || '').trim()) {
        if (st.audio && !stepAudible(st)) continue;
        txt = st.text;
      }
    }
    if (txt) return txt.trim();
    /* a timeline exists → never fall back to the character blob
       (it would leak a stored line before any speech starts) */
    return '';
  }
  const inst = (sc.chars || []).find(c => (c.subtitle || '').trim()) ||
               (sc.chars || [])[0];
  return inst ? (inst.subtitle || inst.narration || '').trim() : '';
}
function updateSubtitle(sc, local) {
  const el = $('subOverlay');
  if (!state.subtitles || !playing) { el.classList.add('hidden'); return; }
  const text = currentSubtitleText(local);
  if (!text || local < 0.15) { el.classList.add('hidden'); return; }
  el.textContent = text;
  el.classList.remove('hidden');
}

/* ============================================================
   playback controls
   ============================================================ */
function playPlayback() {
  if (!state.scenes.length) { toast('Create some scenes first 🎬', 'err'); return; }
  /* the Characters tab owns the tick for its preview loop — switch
     to the scene view first, otherwise playback time never advances */
  if (tab === 'characters') setTab('scenes');
  ToonAudio.resume();
  if (time >= totalDuration() - 0.05) { time = 0; curIdx = -1; }
  playing = true;
  if (curIdx < 0) enterScene(sceneAt(time).index);
  else if (state.scenes[curIdx]) {
    /* resumed/restarted while already inside the scene → (re)schedule
       its voices; without this, seeking then playing skipped scene audio */
    playSceneVoices(state.scenes[curIdx]);
  }
  ToonAudio.startMusic();
  $('btnPlay').textContent = '⏸';
}
function pausePlayback() {
  playing = false;
  ToonAudio.stopMusic();
  ToonAudio.stopVoice();
  viewer.setShotMotion('static');      /* return to the safe framed shot */
  $('btnPlay').textContent = '▶';
  $('subOverlay').classList.add('hidden');
}
function seekPlayback(t) {
  time = clamp(t, 0, totalDuration());
  const { index, local } = sceneAt(time);
  if (index !== curIdx) enterScene(index);
  const sc = state.scenes[index];
  if (sc) {
    poseActors(sc, local, true);
    if (playing) updateCameraMotion(sc, local);
  }
  if (!playing) updateSubtitle(sc, local);
  updateTransport();
}
function updateTransport() {
  const T = totalDuration();
  const pct = T ? (time / T) * 100 : 0;
  $('timeLabel').textContent = fmt(time) + ' / ' + fmt(T);
  $('scrubFill').style.width = pct + '%';
  $('scrubHead').style.left = pct + '%';
  /* scene markers */
  const mk = $('scrubMarkers');
  if (mk.childElementCount !== state.scenes.length) {
    mk.innerHTML = '';
    for (let i = 1; i < state.scenes.length; i++) {
      const d = document.createElement('div');
      d.className = 'scrub-mark';
      mk.appendChild(d);
    }
  }
  [...mk.children].forEach((d, k) => {
    d.style.left = (startOf(k + 1) / (T || 1)) * 100 + '%';
  });
}

/* ============================================================
   LEFT — character library (Phase 5 · redesign)
   ------------------------------------------------------------
   Cards now show a REAL full-body 3D render of the actor —
   costume, accessories and footwear included — instead of a 44 px
   gradient square with an emoji face. Renders are produced off
   screen by charPreview.js, one at a time and cached per look, so
   a full library never blocks the UI. A filter row above the grid
   narrows the library to one of the nine age/gender categories.
   ============================================================ */
let charFilter = '';                 /* '' = every category */

function renderCharFilters() {
  const box = $('charFilters');
  if (!box) return;
  const counts = {};
  state.characters.forEach((c) => {
    const k = deriveCategory(c.params);
    counts[k] = (counts[k] || 0) + 1;
  });
  const chips = [{ id: '', emoji: '👥', label: 'All', n: state.characters.length }]
    .concat(CHAR_CATEGORIES.map((c) =>
      ({ id: c.id, emoji: c.emoji, label: c.label, n: counts[c.id] || 0 })));
  box.innerHTML = chips.map((c) =>
    `<button class="chip char-filter ${charFilter === c.id ? 'active' : ''}" data-cat="${c.id}"` +
    ` title="${escapeHtml(c.label)} — ${c.n} in the library">${c.emoji} ${escapeHtml(c.label)} <b>${c.n}</b></button>`).join('');
}

function charShotHtml(c) {
  const key = previewKey(c.params);
  const url = snapshotCached(c.params);
  if (url) {
    return `<div class="char-shot" data-key="${escapeHtml(key)}">` +
      `<img src="${url}" alt="Full-body 3D preview of ${escapeHtml(c.name)}"></div>`;
  }
  return `<div class="char-shot pending" data-key="${escapeHtml(key)}">` +
    `<span class="shot-spin" aria-hidden="true"></span><small>rendering 3D…</small></div>`;
}

function charCardHtml(c) {
  const p = c.params;
  const cat = categoryById(deriveCategory(p));
  const costume = p.costume ? costumeById(p.costume) : null;
  const bits = [];
  if (cat) bits.push(cat.emoji + ' ' + cat.label);
  if (costume) bits.push(costume.label);
  else if (p.outfit) bits.push(String(p.outfit).charAt(0).toUpperCase() + String(p.outfit).slice(1));
  if (Array.isArray(p.extras) && p.extras.length) {
    bits.push(p.extras.map(extraLabel).join(' '));
  }
  return `<div class="char-card ${c.id === selCharId ? 'active' : ''}" data-id="${c.id}">` +
    charShotHtml(c) +
    `<div class="meta">` +
      `<strong>${escapeHtml(c.name)}${c.source === 'reference' ? ' <span class="ref-badge" title="Configured from an uploaded reference image">🖼</span>' : ''}</strong>` +
      `<small>${bits.map(escapeHtml).join(' · ')}</small>` +
      `<div class="card-actions">` +
        `<button class="qa" data-zoom="${c.id}" title="Enlarge and rotate the 3D preview">🔍</button>` +
        `<button class="qa" data-dup="${c.id}" title="Duplicate this character">⧉</button>` +
        `<button class="qa" data-del="${c.id}" title="Delete">🗑</button>` +
      `</div>` +
    `</div></div>`;
}

/* drop a finished render into every card that is waiting on it */
function paintShot(key, url, error) {
  document.querySelectorAll('#charList .char-shot').forEach((n) => {
    if (n.dataset.key !== key) return;
    n.classList.remove('pending');
    if (url) {
      n.innerHTML = `<img src="${url}" alt="Full-body 3D preview">`;
    } else {
      n.classList.add('failed');
      n.innerHTML = `<span class="shot-err">⚠️<small>${escapeHtml(error || 'preview unavailable')}</small></span>`;
    }
  });
}

/* ask the off-screen renderer for every look we don't have yet */
function mountShots(chars) {
  (chars || []).forEach((c) => {
    if (snapshotCached(c.params)) return;
    requestSnapshot(c.params).then((res) => {
      if (res.url) paintShot(res.key, res.url);
      else paintShot(res.key, null, res.error);
    });
  });
}

function renderCharList() {
  const list = $('charList');
  $('charCount').textContent = state.characters.length;
  renderCharFilters();
  if (!state.characters.length) {
    list.innerHTML = '<div class="empty-state">No characters yet — press <strong>+ New</strong>.</div>';
    return;
  }
  const chars = charFilter
    ? state.characters.filter((c) => deriveCategory(c.params) === charFilter)
    : state.characters.slice();
  if (!chars.length) {
    list.innerHTML = '<div class="empty-state">No characters in this category yet.<br>' +
      'Press <strong>+ New</strong> or clear the filter.</div>';
    return;
  }
  list.innerHTML = '<div class="char-grid">' + chars.map(charCardHtml).join('') + '</div>';
  mountShots(chars);
}

/* ============================================================
   Phase 5 · ENLARGE modal — a live 3D view of the character.
   Drag to rotate, wheel to zoom, or jump to an angle preset.
   It renders through the same off-screen stage as the card shots,
   so what you spin here is exactly what the library shows.
   ============================================================ */
let zoomModal = null;

function openCharZoom(charId) {
  const c = getChar(charId);
  if (!c) return;
  if (!zoomModal) {
    const wrap = document.createElement('div');
    wrap.id = 'charZoom';
    wrap.className = 'modal-back';
    wrap.innerHTML = `
      <div class="zoom-card" role="dialog" aria-modal="true" aria-label="3D character preview">
        <div class="zoom-head">
          <strong id="zoomName">Character</strong>
          <small id="zoomMeta"></small>
          <button class="qa" id="zoomClose" title="Close">✕</button>
        </div>
        <div class="zoom-stage">
          <canvas id="zoomCanvas"></canvas>
          <div class="zoom-hint">drag to rotate · scroll to zoom</div>
        </div>
        <div class="zoom-angles">
          <button class="chip" data-yaw="0">👤 Front</button>
          <button class="chip" data-yaw="0.62">¾ View</button>
          <button class="chip" data-yaw="1.57">➡️ Side</button>
          <button class="chip" data-yaw="3.14">🔙 Back</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    zoomModal = {
      wrap,
      live: null,
      onAngles: (e) => {
        const b = e.target.closest('[data-yaw]');
        if (b && zoomModal && zoomModal.live) zoomModal.live.setYaw(parseFloat(b.dataset.yaw));
      },
      onClose: () => closeCharZoom()
    };
    wrap.addEventListener('click', zoomModal.onAngles);
    wrap.querySelector('#zoomClose').addEventListener('click', zoomModal.onClose);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeCharZoom(); });
    document.addEventListener('keydown', zoomModal.onKey = (e) => {
      if (e.key === 'Escape') closeCharZoom();
    });
  }
  const card = zoomModal.wrap;
  card.querySelector('#zoomName').textContent = c.name;
  const cat = categoryById(deriveCategory(c.params));
  const ct = c.params.costume ? costumeById(c.params.costume) : null;
  card.querySelector('#zoomMeta').textContent =
    [cat ? cat.emoji + ' ' + cat.label : '', ct ? ct.label : '']
      .filter(Boolean).join(' · ');
  card.classList.add('open');
  const canvas = card.querySelector('#zoomCanvas');
  if (zoomModal.live) zoomModal.live.dispose();
  zoomModal.live = createLivePreview(canvas, c.params);
}

function closeCharZoom() {
  if (!zoomModal) return;
  zoomModal.wrap.classList.remove('open');
  if (zoomModal.live) { zoomModal.live.dispose(); zoomModal.live = null; }
  document.removeEventListener('keydown', zoomModal.onKey);
  zoomModal.wrap.remove();
  zoomModal = null;
}
const labelOf = (list, id) => { const m = list.find(x => x.id === id); return m ? m.label : id; };
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

/* ============================================================
   RIGHT — character customizer
   ============================================================ */
function swatches(colors, key, cur) {
  return `<div class="swatches" data-key="${key}">` + colors.map(c =>
    `<button class="swatch ${c.id === cur ? 'active' : ''}" data-v="${c.id}"
       title="${c.label || c.id}" style="background:${c.hex}"></button>`).join('') + `</div>`;
}
function selectField(id, label, options, cur) {
  return `<div class="field"><label>${label}</label>
    <select id="${id}">${options.map(o =>
      `<option value="${o.id}" ${o.id === cur ? 'selected' : ''}>${o.label}</option>`).join('')}</select></div>`;
}

/* ============================================================
   Phase 4 completion · category + per-character voice helpers
   ============================================================ */
const FEMALE_MODELS = new Set(['woman', 'businessWoman', 'womanInSweater',
  'teenGirl', 'elderlyWoman', 'judge']);
/* gender-neutral actors — hair is the only weak hint we have */
const NEUTRAL_MODELS = new Set(['child', 'teenCharacter', 'hoodieTeen']);
/* the character's category (script-set wins, else derived from the
   actor model + age) — drives the model pool AND the voice pool.
   Phase 5: TEENS are their own category, so 13–19 gets the teen
   model pool and the teen voice pool instead of the child ones. */
function deriveCategory(p) {
  if (p.category) return p.category;
  if (p.model === 'babyCharacter') return 'baby';
  const fem = FEMALE_MODELS.has(p.model) ||
    (NEUTRAL_MODELS.has(p.model) &&
     ['long', 'ponytail'].indexOf(p.hairStyle) >= 0);
  switch (p.age) {
    case 'child':  return fem ? 'femaleChild' : 'maleChild';
    case 'teen':   return fem ? 'femaleTeen' : 'maleTeen';
    case 'senior': return fem ? 'femaleSenior' : 'maleSenior';
    default:       return fem ? 'adultFemale' : 'adultMale';
  }
}
/* the age band a category implies (keeps MODEL_AGE_SCALE honest) */
function ageForCategory(catId) {
  const c = categoryById(catId);
  return c && c.age ? c.age : null;
}
function voiceTagFor(catId, voiceId) {
  if (voiceId) {
    const e = poolEntryFor(catId, voiceId);
    if (e && e.tag) return e.tag;
    return 'custom voice';
  }
  const pool = VOICE_POOLS[catId] || [];
  return pool.length ? pool.length + ' age-matched voices' : 'auto';
}
function voiceOptionsHtml(catId, selected) {
  const pool = VOICE_POOLS[catId] || [];
  const labels = new Map(VOICES.map(v => [v.id, v.label]));
  const poolIds = new Set(pool.map(x => x.id));
  const opt = (id, label, sel) =>
    `<option value="${escapeHtml(id)}" ${sel ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  let html = opt('', '✨ Auto (age-matched by the story)', !selected);
  html += pool.map(x =>
    opt(x.id, (labels.get(x.id) || x.id) + ' — ' + x.tag, selected === x.id)).join('');
  html += VOICES.filter(v => !poolIds.has(v.id)).map(v =>
    opt(v.id, v.label, selected === v.id)).join('');
  return html;
}
/* preview the chosen (or pool-default) voice with its base prosody */
async function previewCharVoice(c) {
  const btn = $('btnCharVoicePrev');
  const cat = deriveCategory(c.params);
  const voice = c.voice || ((VOICE_POOLS[cat] || [])[0] || {}).id || VOICE_DEFAULT;
  const base = poolEntryFor(cat, voice) || voiceBaseFor(voice);
  if (btn) { btn.disabled = true; btn.textContent = '…'; }
  ToonAudio.stopVoice();
  try {
    const d = await ToonAudio.speak({
      text: 'Hi, I am ' + (c.name || 'this character') + '! Great to meet you.',
      voice, rate: base.rate || 0, pitch: base.pitch || 0, volume: 100
    });
    if (ToonAudio.fallbackUsed) toast('Using browser voice (server voice unavailable)', 'err');
    else if (d) toast('Playing in ' + voice + ' · ' + d.toFixed(1) + 's', 'ok');
    else toast('Voice service unreachable — check the server', 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔊 Preview'; }
  }
}

/* ---- Phase 4 completion · CHARACTER DESCRIPTION section ---- */
function ensureDesc(c, p, catId) {
  if (!c.desc) {
    c.desc = {
      name: c.name, age: null, category: catId, clothing: '', clothingInfo: null,
      skinTone: null, hairColor: null, hairstyle: null, bodyType: null,
      personality: null, details: '', voice: null, scriptClothing: '',
      user: {}, script: null
    };
  }
  return c.desc;
}
function charDescHtml(c, p, catId) {
  const d = c.desc || {};
  const cat = categoryById(catId);
  const age = d.age || ({ adult: '20–59', teen: '13–19', senior: '60+', child: '0–12' }[p.age] || '—');
  const clothing = d.clothing ||
    (p.outfit ? p.outfit + (p.tint ? ' · ' + p.tint : '') : '—');
  const voiceTxt = c.voice
    ? (c.voice.replace(/^en-[^-]+-/, '').replace(/Neural$/, '') + ' · ' + voiceTagFor(catId, c.voice))
    : '✨ auto · ' + voiceTagFor(catId, '');
  return `
    <div class="desc-head">🧾 Character description
      <span>review &amp; correct before rendering</span></div>
    <div class="desc-grid">
      <span><b>Name</b> ${escapeHtml(c.name)}</span>
      <span><b>Category</b> ${cat ? cat.emoji + ' ' + escapeHtml(cat.label) : escapeHtml(catId)}</span>
      <span><b>Approx. age</b> ${escapeHtml(String(age))}</span>
      <span><b>Body type</b> ${escapeHtml(labelOf(BODY_TYPES, p.body))}</span>
      <span><b>Skin tone</b> ${escapeHtml(labelOf(SKIN_TONES, p.skin))}</span>
      <span><b>Hair</b> ${escapeHtml(labelOf(HAIR_STYLES, p.hairStyle) + ' · ' + labelOf(HAIR_COLORS, p.hairColor))}</span>
      <span><b>Voice</b> ${escapeHtml(voiceTxt)}</span>
      <span><b>Personality</b> ${escapeHtml(d.personality || '—')}</span>
    </div>
    <div class="field"><label>👗 Clothing / accessories</label>
      <input id="fDescClothing" value="${escapeHtml(clothing === '—' ? '' : clothing)}"
        placeholder="e.g. navy-blue suit and black shoes"></div>
    <div class="row">
      <div class="field"><label>🎂 Approx. age (years)</label>
        <input id="fDescAge" type="number" min="1" max="99" value="${d.age || ''}" placeholder="e.g. 35"></div>
      <div class="field"><label>💭 Personality</label>
        <input id="fDescPersonality" value="${escapeHtml(d.personality || '')}"
          placeholder="e.g. warm, stubborn"></div>
    </div>
    <div class="field"><label>🪪 Other identifying details</label>
      <textarea id="fDescDetails" rows="2"
        placeholder="e.g. carries a red umbrella, scar above the left brow">${escapeHtml(d.details || '')}</textarea></div>
    <div class="mini-hint">Parsed from your script — edits here stick across regenerations unless the script itself changes them.</div>`;
}

/* ============================================================
   Phase 5 · COSTUME UI — per-category catalog, garment colour,
   accessories, the script's own suggestion and saved looks
   ============================================================ */
function tintSwatchList() {
  const seen = {};
  const out = [
    { id: '', hex: 'repeating-conic-gradient(#7d7d93 0 25%, #9a9ab2 0 50%) 0 0/11px 11px',
      label: 'Original colours baked into the outfit' }
  ];
  Object.keys(GARMENT_COLORS).forEach((name) => {
    const hex = GARMENT_COLORS[name];
    const k = String(hex).toLowerCase();
    if (seen[k]) return;
    seen[k] = 1;
    out.push({ id: k, hex, label: name });
  });
  return out;
}

/* the costume the SCRIPT is asking for (null when it says nothing
   we know, or when that costume is already worn) */
function suggestionFor(c, p, catId) {
  const d = c.desc;
  if (!d) return null;
  const info = d.clothingInfo || (d.clothing ? parseClothing(d.clothing) : null);
  if (!info || !info.outfit) return null;
  const ct = suggestCostume(catId, info);
  if (!ct || ct.id === p.costume) return null;
  return { ct, info };
}

function costumeSectionHtml(c, p, catId) {
  const list = costumesFor(catId);
  const cur = p.costume || '';
  const chips = [{ id: '', label: '✨ Custom' }]
    .concat(list.map((x) => ({ id: x.id, label: x.label })));
  const sug = suggestionFor(c, p, catId);
  const saved = (state.costumes || []).filter((s) => s.cat === catId);
  const extras = Array.isArray(p.extras) ? p.extras : [];
  let html = `
    <div class="field"><label>👗 Costume <span class="mini-tag">${escapeHtml((categoryById(catId) || {}).label || catId)}</span></label>
      <div class="chips" id="costumeChips">${chips.map((x) =>
        `<button class="chip ${x.id === cur ? 'active' : ''}" data-costume="${x.id}">${escapeHtml(x.label)}</button>`).join('')}</div>
      <div class="mini-hint">Costumes belong to the category — a baby never lands on an adult suit. Pick one, then recolour it or add accessories below.</div>
    </div>
    <div class="field"><label>🎨 Garment colour</label>
      ${swatches(tintSwatchList(), 'tint', p.tint || '')}
      <div class="mini-hint">${p.tint ? 'Custom colour — saved with this character.' : 'Original colours baked into the outfit.'}</div>
    </div>
    <div class="field"><label>🎭 Accessories</label>
      <div class="chips" id="extraChips">${EXTRA_OPTIONS.map((x) =>
        `<button class="chip ${extras.indexOf(x.id) >= 0 ? 'active' : ''}" data-extra="${x.id}">${x.emoji} ${x.label}</button>`).join('')}</div>
      <div class="mini-hint">Real 3D pieces attached to the actor — they move with the body in every scene.</div>
    </div>`;
  if (sug) {
    html += `<div class="costume-suggest" id="costumeSuggest">
      <span>✨ Your script suggests <b>${escapeHtml(sug.ct.label)}</b></span>
      <em>“${escapeHtml(c.desc.clothing || '')}”</em>
      <button class="btn small" id="btnApplySuggest" type="button">Apply</button></div>`;
  }
  html += `<div class="field"><label>💾 Saved costumes</label>
      <div class="row">
        <select id="fSavedCostume"><option value="">— choose a saved costume —</option>${saved.map((s) =>
          `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')}</select>
        <button class="btn small" id="btnApplySaved" type="button"${saved.length ? '' : ' disabled'}>Apply</button>
      </div>
      <div class="row" style="margin-top:7px">
        <button class="btn small ghost" id="btnSaveCostume" type="button">💾 Save current look</button>
        <button class="btn small ghost" id="btnDelSaved" type="button"${saved.length ? '' : ' disabled'}>🗑 Remove saved</button>
      </div>
      <div class="mini-hint">Saved costumes apply to any character of this category — the same clothes on that character's own body, hair and voice.</div>
    </div>`;
  return html;
}

/* apply a catalog costume to the params (model + tint + extras) */
function applyCostumeToParams(p, ct, catId) {
  if (!ct) { p.costume = ''; return; }
  p.costume = ct.id;
  p.model = ct.model;
  p.outfit = ct.outfit;
  p.tint = ct.tint || null;
  p.extras = (ct.extras || []).slice();
  if (ct.cat) p.category = ct.cat;
  const age = ageForCategory(ct.cat);
  if (age) p.age = age;
}

function renderCharEditor() {
  const box = $('charEditor');
  const c = getChar(selCharId);
  if (!c) {
    box.innerHTML = '<div class="empty-state">Select a character on the left.</div>';
    return;
  }
  const p = c.params;
  const catId = deriveCategory(p);
  /* Phase 5: the robot is no longer offered — only legacy characters
     that already wear it keep the entry visible (so the select can
     still show their current value honestly) */
  const actorOpts = [{ id: 'auto', label: '✨ Auto' }].concat(MODEL_LIST
    .filter((m) => m.id !== 'robot' || p.model === 'robot')
    .map((m) => ({ id: m.id, label: m.label })));
  box.innerHTML = `
    <div class="field"><label>Name</label>
      <input type="text" id="fCharName" value="${escapeHtml(c.name)}" maxlength="30"></div>

    <!-- FIX 3: explicit Generate-vs-Upload choice for the character's LOOK -->
    <div class="field"><label>🖼 Look source</label>
      <div class="seg" id="charSrcSeg">
        <button type="button" class="seg-btn ${c.source === 'reference' ? '' : 'active'}" data-src="generate">✨ Generate</button>
        <button type="button" class="seg-btn ${c.source === 'reference' ? 'active' : ''}" data-src="reference">🖼 Upload reference</button>
      </div>
      <div class="ref-panel" id="charRefPanel">${charRefPanelHtml(c)}</div>
    </div>

    <div class="row">
      ${selectField('fCategory', '🏷 Category', CHAR_CATEGORIES.map(k =>
        ({ id: k.id, label: k.emoji + ' ' + k.label })), catId)}
    </div>

    <!-- Phase 5 · costume system (per category) -->
    ${costumeSectionHtml(c, p, catId)}

    <div class="field"><label>🗣 Voice <span class="voice-tag">${escapeHtml(
      voiceTagFor(catId, c.voice))}</span></label>
      <div class="voice-row">
        <select id="fCharVoice">${voiceOptionsHtml(catId, c.voice || '')}</select>
        <button class="btn small" id="btnCharVoicePrev" type="button">🔊 Preview</button>
      </div></div>

    <div class="field"><label>🎨 Skin tone</label>${swatches(SKIN_TONES, 'skin', p.skin)}</div>
    <div class="field"><label>💇 Hair style</label>
      <div class="chips" data-key="hairStyle">${HAIR_STYLES.map(h =>
        `<button class="chip ${h.id === p.hairStyle ? 'active' : ''}" data-v="${h.id}">${h.label}</button>`).join('')}</div></div>
    <div class="field"><label>💇 Hair color</label>${swatches(HAIR_COLORS, 'hairColor', p.hairColor)}</div>
    <div class="field"><label>💇 Hair piece <span class="mini-tag">3D</span></label>
      <div class="chips" data-key="hairPiece">${[
        { id: 'auto', label: '✨ Auto' },
        { id: 'none', label: '🚫 None' },
        { id: 'hairBob', label: ' bob' },
        { id: 'hairPonytail', label: '🎀 ponytail' }
      ].map(h => `<button class="chip ${(p.hairPiece || 'auto') === h.id ? 'active' : ''}" data-v="${h.id}">${h.label}</button>`).join('')}</div>
      <div class="mini-hint">A fitted 3D hair piece so girl characters read as girls on the shared kid/teen meshes. Auto: girl categories get one, others don't.</div>
    </div>
    <div class="field"><label>👁 Eye color</label>${swatches(EYE_COLORS, 'eyes', p.eyes)}</div>

    <div class="field"><label>👕 Top</label>${swatches(TOP_COLORS, 'top', p.top)}</div>
    <div class="field"><label>👖 Bottom</label>${swatches(BOTTOM_COLORS, 'bottom', p.bottom)}</div>
    <div class="field"><label>👟 Shoes</label>${swatches(SHOE_COLORS, 'shoes', p.shoes)}</div>

    <div class="row">
      ${selectField('fModel', '🎬 Actor', actorOpts, p.model || 'auto')}
      ${selectField('fBody', 'Body type', BODY_TYPES, p.body)}
      ${selectField('fAge', 'Age', AGES, p.age)}
    </div>
    <div class="field"><label>😊 Expression</label>
      <div class="chips" data-key="expression">${EXPRESSIONS.map(e =>
        `<button class="chip ${e.id === p.expression ? 'active' : ''}" data-v="${e.id}">${e.label}</button>`).join('')}</div></div>

    <!-- Phase 4 completion: CHARACTER DESCRIPTION — review/correct
         the generated description BEFORE rendering -->
    <div class="desc-box" id="charDescBox">${charDescHtml(c, p, catId)}</div>

    <div class="field"><label>🎬 Preview animation</label>
      <div class="anim-bar" id="animBar">${ANIMATION_LIST.map(a =>
        `<button class="chip ${a.id === previewAnim ? 'active' : ''}" data-a="${a.id}">${a.label}</button>`).join('')}</div></div>

    <div class="editor-actions">
      <button class="btn ghost" id="btnDupChar">⧉ Duplicate</button>
      <button class="btn ghost" id="btnDelChar">🗑 Delete</button>
    </div>
    <div class="mini-hint">Changes apply instantly and auto-save. Use the mouse on the 3D view to rotate &amp; zoom.</div>`;

  /* --- bindings --- */
  $('fCharName').addEventListener('input', (e) => {
    c.name = e.target.value || 'Character';
    if (c.desc) c.desc.name = c.name;
    renderCharList();
    $('stageBadge').textContent = '👤 ' + c.name;
    save();
  });
  $('fCategory').addEventListener('change', (e) => {
    const cat = e.target.value;
    p.category = cat;
    /* the new category owns its own actor pool and costumes — an
       actor or a costume never crosses an age/gender boundary */
    if (p.model && p.model !== 'auto' && categoryModels(cat).indexOf(p.model) < 0) {
      p.model = 'auto';
    }
    if (p.costume) {
      const ct = costumeById(p.costume);
      if (!ct || ct.cat !== cat) p.costume = '';
    }
    const age = ageForCategory(cat);
    if (age) p.age = age;
    renderCharEditor();      /* rebuild — the voice pool follows the category */
    afterCharChange();
  });
  /* ---- Phase 5 · costume / colour / accessories ---- */
  const cChips = $('costumeChips');
  if (cChips) cChips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    applyCostumeToParams(p, b.dataset.costume ? costumeById(b.dataset.costume) : null, catId);
    /* the user chose this look — the script won't override it until
       the script itself changes its clothing line */
    if (c.desc) { c.desc.user = c.desc.user || {}; c.desc.user.costume = true; }
    renderCharEditor();
    afterCharChange();
    toast(b.dataset.costume ? 'Costume applied 👗' : 'Custom look — no catalog costume', 'ok');
  });
  const exChips = $('extraChips');
  if (exChips) exChips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const id = b.dataset.extra;
    const cur = Array.isArray(p.extras) ? p.extras.slice() : [];
    const at = cur.indexOf(id);
    if (at >= 0) cur.splice(at, 1); else cur.push(id);
    p.extras = cur;
    if (c.desc) { c.desc.user = c.desc.user || {}; c.desc.user.costume = true; }
    renderCharEditor();
    afterCharChange();
  });
  const sugBtn = $('btnApplySuggest');
  if (sugBtn) sugBtn.addEventListener('click', () => {
    const sug = suggestionFor(c, p, catId);
    if (!sug) return;
    applyCostumeToParams(p, sug.ct, catId);
    const info = sug.info;
    if (info.colorWord && TOP_COLORS.some((t) => t.id === info.colorWord)) p.top = info.colorWord;
    if (info.shoesWord && SHOE_COLORS.some((t) => t.id === info.shoesWord)) p.shoes = info.shoesWord;
    renderCharEditor();
    afterCharChange();
    toast('Script costume applied: ' + sug.ct.label, 'ok');
  });
  const saveBtn = $('btnSaveCostume');
  if (saveBtn) saveBtn.addEventListener('click', () => {
    const def = (costumeById(p.costume) || {}).label || (p.outfit || 'custom');
    const name = window.prompt('Name this costume', def + ' · ' + ((categoryById(catId) || {}).label || ''));
    if (!name) return;
    state.costumes = state.costumes || [];
    state.costumes.push({
      id: uid(), name: name.trim().slice(0, 40), cat: catId,
      params: {
        costume: p.costume || '', model: p.model || 'auto',
        outfit: p.outfit || null, tint: p.tint || null,
        extras: (p.extras || []).slice(), category: catId
      }
    });
    renderCharEditor();
    save();
    toast('Costume saved 💾 — apply it to any ' + ((categoryById(catId) || {}).label || '') + ' character', 'ok');
  });
  const applySaved = $('btnApplySaved');
  if (applySaved) applySaved.addEventListener('click', () => {
    const sel = $('fSavedCostume');
    const rec = sel && (state.costumes || []).find((s) => s.id === sel.value);
    if (!rec) { toast('Choose a saved costume first', 'err'); return; }
    Object.assign(p, rec.params);
    p.extras = (rec.params.extras || []).slice();
    renderCharEditor();
    afterCharChange();
    toast('Saved costume applied: ' + rec.name, 'ok');
  });
  const delSaved = $('btnDelSaved');
  if (delSaved) delSaved.addEventListener('click', () => {
    const sel = $('fSavedCostume');
    const rec = sel && (state.costumes || []).find((s) => s.id === sel.value);
    if (!rec) { toast('Choose a saved costume first', 'err'); return; }
    state.costumes = state.costumes.filter((s) => s.id !== rec.id);
    renderCharEditor();
    save();
    toast('Saved costume removed', 'ok');
  });
  $('fCharVoice').addEventListener('change', (e) => {
    c.voice = e.target.value || '';
    renderCharEditor();      /* refresh the tag chip */
    save();
  });
  $('btnCharVoicePrev').addEventListener('click', () => previewCharVoice(c));
  /* CHARACTER DESCRIPTION edits — corrections persist across regenerations */
  const dCloth = $('fDescClothing');
  if (dCloth) dCloth.addEventListener('change', (e) => {
    const v = e.target.value.trim();
    const d = ensureDesc(c, p, catId);
    d.clothing = v;
    d.user = d.user || {}; d.user.clothing = true; d.user.costume = true;
    d.clothingInfo = parseClothing(v);
    const info = d.clothingInfo;
    if (info.outfit) {
      /* the same catalog match the script pipeline uses */
      const sug = suggestCostume(catId, info);
      if (sug) applyCostumeToParams(p, sug, catId);
      else {
        p.outfit = info.outfit;
        p.tint = info.color || null;
        p.model = 'auto';                    /* the outfit decides the actor */
      }
      if (info.colorWord && TOP_COLORS.some(t => t.id === info.colorWord)) p.top = info.colorWord;
      if (info.shoesWord && SHOE_COLORS.some(t => t.id === info.shoesWord)) p.shoes = info.shoesWord;
    }
    renderCharEditor();
    afterCharChange();
  });
  const dAge = $('fDescAge');
  if (dAge) dAge.addEventListener('change', (e) => {
    const v = parseInt(e.target.value, 10);
    const d = ensureDesc(c, p, catId);
    d.age = v > 0 ? v : null;
    d.user = d.user || {}; d.user.age = true;
    if (d.age) p.age = ageParamFor(d.age);
    renderCharEditor();
    afterCharChange();
  });
  const dPers = $('fDescPersonality');
  if (dPers) dPers.addEventListener('input', (e) => {
    const d = ensureDesc(c, p, catId);
    d.personality = e.target.value;
    d.user = d.user || {}; d.user.personality = true;
    save();
  });
  const dDet = $('fDescDetails');
  if (dDet) dDet.addEventListener('input', (e) => {
    const d = ensureDesc(c, p, catId);
    d.details = e.target.value;
    d.user = d.user || {}; d.user.details = true;
    save();
  });
  box.querySelectorAll('.swatches').forEach((sw) => {
    sw.addEventListener('click', (e) => {
      const b = e.target.closest('.swatch');
      if (!b) return;
      sw.querySelectorAll('.swatch').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      p[sw.dataset.key] = b.dataset.v || null;
      /* Phase pre-5 · Fix 3: the GLB recolourer reads a HEX
         (p.skinTint), never the tone ID — keep them in sync so a
         skin swatch click is visible on the 3D model instantly. */
      if (sw.dataset.key === 'skin') {
        p.skinTint = (b.dataset.v && SKIN_HEX[b.dataset.v]) || null;
      }
      /* a garment colour the user chose is part of the costume —
         the script won't repaint it until the script's own
         clothing line changes */
      if (sw.dataset.key === 'tint' && c.desc) {
        c.desc.user = c.desc.user || {}; c.desc.user.costume = true;
      }
      afterCharChange();
    });
  });
  box.querySelectorAll('.chips[data-key]').forEach((ch) => {
    ch.addEventListener('click', (e) => {
      const b = e.target.closest('.chip');
      if (!b) return;
      ch.querySelectorAll('.chip').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      p[ch.dataset.key] = b.dataset.v;
      afterCharChange();
    });
  });
  $('fBody').addEventListener('change', (e) => { p.body = e.target.value; afterCharChange(); });
  $('fAge').addEventListener('change', (e) => { p.age = e.target.value; afterCharChange(); });
  $('fModel').addEventListener('change', (e) => { p.model = e.target.value; afterCharChange(); });
  $('animBar').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    $('animBar').querySelectorAll('.chip').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    previewAnim = b.dataset.a;
    previewT = 0;
  });
  $('btnDupChar').addEventListener('click', () => duplicateChar());
  $('btnDelChar').addEventListener('click', () => deleteChar());
  bindCharRefUI(c);                 /* FIX 3 — reference-image uploads */
}
function afterCharChange() {
  showSelectedCharacter();   // rebuild the 3D model with new params
  renderCharList();
  save();
}
function duplicateChar() {
  const c = getChar(selCharId);
  if (!c) return;
  const copy = { id: uid(), name: c.name + ' copy', params: { ...c.params }, voice: c.voice || '' };
  /* FIX 3: a duplicate keeps its reference images and analysis */
  if (c.source) copy.source = c.source;
  if (c.refImages) copy.refImages = c.refImages.slice();
  if (c.refAnalysis) copy.refAnalysis = JSON.parse(JSON.stringify(c.refAnalysis));
  if (typeof c.refIndex === 'number') copy.refIndex = c.refIndex;
  state.characters.push(copy);
  selCharId = copy.id;
  renderCharList(); renderCharEditor(); showSelectedCharacter();
  save(); toast('Character duplicated ⧉', 'ok');
}
function deleteChar() {
  const c = getChar(selCharId);
  if (!c) return;
  if (state.scenes.some(s => s.chars.some(i => i.charId === c.id))) {
    toast('That character is used in a scene — remove it there first', 'err');
    return;
  }
  state.characters = state.characters.filter(x => x.id !== c.id);
  selCharId = state.characters.length ? state.characters[0].id : null;
  renderCharList(); renderCharEditor(); showSelectedCharacter();
  save(); toast('Character deleted', 'ok');
}
function newChar() {
  const c = { id: uid(), name: 'Character ' + (state.characters.length + 1), params: defaultParams() };
  state.characters.push(c);
  selCharId = c.id;
  setTab('characters');
  renderCharList(); renderCharEditor(); showSelectedCharacter();
  save(); toast('New character created ✨', 'ok');
}

/* ============================================================
   FIX 3 · REFERENCE IMAGES — characters
   ------------------------------------------------------------
   Generate-vs-Upload is an explicit choice. An uploaded photo is
   analysed LOCALLY in the browser (canvas pixels only — free, no
   server, no paid API): skin tone, hair colour and clothing
   colours are read and applied to the 3D actor's params (skin +
   garment go through the atlas recolour so they are visible on
   the GLB actor). The image itself is stored (downscaled) on the
   character so it survives save/reload and project export.
   Honest limits are shown in the panel — we never claim a 3D
   reconstruction the pipeline cannot actually do.
   ============================================================ */
function charRefPanelHtml(c) {
  const imgs = Array.isArray(c.refImages) ? c.refImages : [];
  const a = c.refAnalysis || null;
  let html = '';
  if (!imgs.length) {
    html += `<div class="ref-drop" id="charRefDrop">🖼️ Drop a photo here<br>
      or <button type="button" class="link-btn" id="charRefPick">choose a file</button>
      <input type="file" id="charRefFile" accept="${REF_ACCEPT}" hidden>
      <div class="mini-hint">PNG · JPG · WEBP · up to ${REF_MAX_MB} MB · analysed locally — nothing is uploaded</div></div>`;
  } else {
    html += `<div class="ref-thumbs">${imgs.map((src, i) =>
      `<span class="ref-thumb ${(a && a.index === i) ? 'active' : ''}" data-ref-i="${i}" title="Analyse this image">
        <img src="${src}" alt="Reference ${i + 1}">
        <button type="button" class="ref-x" data-ref-del="${i}" title="Remove this image">✕</button></span>`).join('')}
      <button type="button" class="ref-add" id="charRefPick" title="Add another reference image">＋</button></div>
      <input type="file" id="charRefFile" accept="${REF_ACCEPT}" hidden>`;
    if (a && Array.isArray(a.applied) && a.applied.length) {
      html += `<div class="ref-detected">${a.applied.map(x =>
        `<span class="det ${x.applied ? 'on' : 'off'}" title="${x.applied ? 'Applied to the 3D actor' : 'Stored in the editor — the actor model keeps its own baked detail'}">${x.applied ? '✔' : '•'} ${escapeHtml(x.label)}</span>`).join('')}</div>`;
    }
    html += `<div class="ref-actions">
      <button type="button" class="btn small" id="charRefReplace">🔄 Replace</button>
      <button type="button" class="btn small ghost" id="charRefRemoveAll">🗑 Remove</button></div>`;
  }
  html += `<div class="ref-limit">🔎 <b>How it works:</b> the photo is analysed <b>locally in your browser</b>
    (free — no upload, no paid API). We read its colours to match <b>skin tone &amp; clothing colour</b>
    on the 3D actor and pin the actor model. <b>Honest limit:</b> we cannot rebuild a new 3D body, face
    or hairstyle from a photo — pose, face and hair stay those of the chosen actor, and age/gender are
    not detected. ${REF_MAX_IMAGES} images per character.</div>`;
  return html;
}

function bindCharRefUI(c) {
  const seg = $('charSrcSeg');
  if (seg) seg.addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn'); if (!b) return;
    const want = b.dataset.src;
    if (want === 'reference') {
      if (c.source === 'reference') return;
      c.source = 'reference';
      renderCharEditor(); save();
      const f = $('charRefFile');
      if (f && !(c.refImages || []).length) f.click();   /* first click → file picker */
      return;
    }
    if (c.source === 'reference') {
      c.source = 'generate';       /* analysed colours stay applied — just editable again */
      renderCharEditor(); save();
      toast('Back to ✨ Generate — uploaded images stay saved on this character', 'ok');
    }
  });
  const file = $('charRefFile');
  if (file) file.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) handleCharFile(c, f, 'add');
  });
  const drop = $('charRefDrop');
  if (drop) {
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault(); drop.classList.remove('over');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleCharFile(c, f, 'add');
    });
  }
  const panel = $('charRefPanel');
  if (panel) panel.addEventListener('click', (e) => {
    if (e.target.closest('#charRefPick')) { const f = $('charRefFile'); if (f) f.click(); return; }
    if (e.target.closest('#charRefReplace')) { const f = $('charRefFile'); if (f) f.click(); return; }
    if (e.target.closest('#charRefRemoveAll')) { removeCharRef(c); return; }
    const del = e.target.closest('[data-ref-del]');
    if (del) {
      e.stopPropagation();
      const i = +del.dataset.refDel;
      const imgs = (c.refImages || []).slice();
      imgs.splice(i, 1);
      c.refImages = imgs;
      if (!imgs.length) {
        delete c.refAnalysis; delete c.refIndex;
        c.source = 'generate';
        toast('Reference removed — back to ✨ Generate mode', 'ok');
      } else {
        if (c.refIndex === i) c.refIndex = imgs.length - 1;
        else if (typeof c.refIndex === 'number' && c.refIndex > i) c.refIndex--;
        analyzeStoredCharRef(c, c.refIndex);   /* keep analysis in sync */
      }
      renderCharEditor(); renderCharList(); save();
      return;
    }
    const th = e.target.closest('[data-ref-i]');
    if (th) { analyzeStoredCharRef(c, +th.dataset.refI); return; }
  });
}

async function handleCharFile(c, file, mode) {
  const vErr = validateRefFile(file);
  if (vErr) { toast(vErr, 'err'); return; }
  let url, img;
  try {
    url = await fileToDataURL(file);
    img = await loadImageFromDataURL(url);
  } catch (e) {
    toast('That file couldn’t be read as an image ✗', 'err');
    return;
  }
  applyCharReference(c, img, mode || 'add');
}

/* analyse + apply. Nothing is stored or claimed unless the pixels
   were really read and a subject was found. */
function applyCharReference(c, img, mode, atIndex) {
  let res = null;
  try { res = analyzeCharacterImage(img); } catch (e) { res = null; }
  if (!res || !res.ok) {
    toast((res && res.why) || 'Couldn’t find a person in that image — try a clearer photo of one person ✗', 'err');
    return;
  }
  const small = shrinkToStore(img);
  let imgs = Array.isArray(c.refImages) ? c.refImages.slice() : [];
  if (mode === 'at' && typeof atIndex === 'number' && imgs[atIndex]) {
    imgs[atIndex] = small; c.refIndex = atIndex;
  } else if (mode === 'replace' && imgs.length) {
    const i = (typeof c.refIndex === 'number' && imgs[c.refIndex]) ? c.refIndex : imgs.length - 1;
    imgs[i] = small; c.refIndex = i;
  } else {
    if (imgs.length >= REF_MAX_IMAGES) imgs.shift();
    imgs.push(small); c.refIndex = imgs.length - 1;
  }
  c.refImages = imgs;

  /* apply only what was really detected */
  const p = c.params;
  const applied = [];
  if (res.skin) { p.skin = res.skin.id; p.skinTint = res.skin.hex; applied.push({ label: 'skin tone ' + res.skin.label, applied: true }); }
  if (res.top) { p.top = res.top.id; p.tint = res.top.hex; applied.push({ label: 'top colour ' + res.top.id, applied: true }); }
  if (res.bottom) { p.bottom = res.bottom.id; applied.push({ label: 'trousers ' + res.bottom.id, applied: false }); }
  if (res.hair) { p.hairColor = res.hair.id; applied.push({ label: 'hair colour ' + res.hair.id + ' (actor keeps its own hairstyle)', applied: false }); }
  if (res.shoes) { p.shoes = res.shoes.id; applied.push({ label: 'shoes ' + res.shoes.id, applied: false }); }
  /* pin the actor model so a later category/script change can't swap the person */
  try {
    const mid = resolveModel(defaultParams(p));
    if (mid && MODEL_LIST.some(m => m.id === mid)) p.model = mid;
  } catch (e) {}

  c.source = 'reference';
  c.refAnalysis = {
    index: c.refIndex, at: Date.now(),
    palette: res.palette || [], applied, summary: res.summary || ''
  };
  renderCharEditor(); renderCharList(); showSelectedCharacter(); save();
  toast('Reference analysed: ' + (res.summary || 'colours read') + ' → applied to the 3D actor ✓', 'ok');
}

/* re-analyse one of the stored images (thumbnail click) */
async function analyzeStoredCharRef(c, i) {
  const imgs = c.refImages || [];
  if (!imgs[i]) return;
  try {
    const img = await loadImageFromDataURL(imgs[i]);
    applyCharReference(c, img, 'at', i);
  } catch (e) {
    toast('That stored image couldn’t be re-read ✗', 'err');
  }
}

function removeCharRef(c) {
  delete c.refImages; delete c.refAnalysis; delete c.refIndex;
  c.source = 'generate';
  /* the analysed colours stay applied (and editable) — the actor
     must keep matching what the swatches show */
  renderCharEditor(); renderCharList(); showSelectedCharacter(); save();
  toast('Reference image removed — colours stay editable in ✨ Generate mode', 'ok');
}

/* ============================================================
   LEFT — scene list
   ============================================================ */
function renderSceneList() {
  const list = $('sceneList');
  $('sceneCount').textContent = state.scenes.length;
  if (!state.scenes.length) {
    list.innerHTML = '<div class="empty-state">Your 3D scenes will appear here.<br>Create them from a story or add manually.</div>';
    return;
  }
  list.innerHTML = state.scenes.map((s, i) => {
    const env = ENVIRONMENTS.find(e => e.id === s.environment) || ENVIRONMENTS[0];
    const bg = ENV_BG[s.environment] || '#efeaff';
    const n = (s.chars || []).length;
    const anims = [...new Set((s.chars || []).map(c => labelOf(ANIMATION_LIST, c.animation || 'idle')))].join(' · ');
    return `<div class="scene-card ${s.id === selSceneId ? 'active' : ''}" data-id="${s.id}" data-i="${i}">
      <span class="num">${i + 1}</span>
      <div class="thumb-3d" style="background:${bg}">${env.icon}</div>
      <div class="meta">
        <strong>${escapeHtml(s.name)}</strong>
        <small>${sceneDur(s).toFixed(0)}s · ${env.label} · ${n} character${n === 1 ? '' : 's'}${anims ? ' · ' + anims : ''}</small>
      </div>
      <button class="q-play" title="Preview this scene">▶</button>
      <button class="q-regen" title="Regenerate THIS scene from the script (leaves other scenes alone)">↻</button>
      <button class="q-del" title="Delete scene">✕</button>
    </div>`;
  }).join('');
}
function selectScene(i, doSeek = true) {
  if (!state.scenes.length) return;
  i = clamp(i, 0, state.scenes.length - 1);
  selSceneId = state.scenes[i].id;
  selInst = 0;
  if (tab === 'scenes') {
    buildSceneView(state.scenes[i]);
    renderSceneEditor();
    if (doSeek && !playing) seekPlayback(startOf(i));
  }
  renderSceneList();
  updateTransport();
}
function addScene() {
  const sc = {
    id: uid(),
    name: 'Scene ' + (state.scenes.length + 1),
    environment: 'studio',
    camera: 'threequarter',
    duration: 5,
    chars: []
  };
  state.scenes.push(sc);
  setTab('scenes');
  selectScene(state.scenes.length - 1, false);
  save();
  toast('Scene added — now give it an environment and characters', 'ok');
}
function deleteScene(id) {
  const i = state.scenes.findIndex(s => s.id === id);
  if (i < 0) return;
  state.scenes.splice(i, 1);
  if (selSceneId === id) selSceneId = state.scenes.length ? state.scenes[Math.min(i, state.scenes.length - 1)].id : null;
  curIdx = -1;
  time = clamp(time, 0, totalDuration());
  renderSceneList();
  if (state.scenes.length && tab === 'scenes') { buildSceneView(getScene(selSceneId)); renderSceneEditor(); }
  else if (tab === 'scenes') { buildSceneView(null); $('sceneEditor').innerHTML = '<div class="empty-state">Select a scene to edit it.</div>'; }
  save(); updateTransport();
  toast('Scene deleted', 'ok');
}
function duplicateScene(id) {
  const s = getScene(id);
  if (!s) return;
  const copy = JSON.parse(JSON.stringify(s));   /* carries refImage too (Fix 3) */
  copy.id = uid();
  copy.name = s.name + ' copy';
  const i = state.scenes.findIndex(x => x.id === id);
  state.scenes.splice(i + 1, 0, copy);
  selectScene(i + 1, false);
  save(); toast('Scene duplicated ⧉', 'ok');
}

/* ============================================================
   FIX 3 · REFERENCE IMAGES — scenes
   ------------------------------------------------------------
   An uploaded environment photo is analysed LOCALLY (canvas
   pixels — free, no server): palette, brightness and the
   green/blue/warm ratios pick the closest BUILT-IN 3D environment
   plus time-of-day lighting. The analysis output (env id, tod,
   palette) is written into the scene state and drives
   buildSceneView/viewer — the photo itself is never pasted into
   the scene as a flat image. Stored on the scene, so it survives
   save/reload, duplication and project export.
   ============================================================ */
const envLabel = (id) => {
  const e = ENVIRONMENTS.find(x => x.id === id);
  return e ? String(e.label).replace(/^\S+\s*/, '') : (id || '');
};
const todLabel = (t) => ({ day: '☀️ Daylight', dawn: '🌅 Dawn', dusk: '🌇 Dusk', night: '🌙 Night' }[t] || '☀️ Daylight');

function sceneRefPanelHtml(s) {
  const has = !!s.refImage;
  const a = s.refAnalysis || null;
  let html = '';
  if (!has) {
    html += `<div class="ref-drop" id="sceneRefDrop">🖼️ Drop an environment photo here<br>
      or <button type="button" class="link-btn" id="sceneRefPick">choose a file</button>
      <input type="file" id="sceneRefFile" accept="${REF_ACCEPT}" hidden>
      <div class="mini-hint">PNG · JPG · WEBP · up to ${REF_MAX_MB} MB · analysed locally — nothing is uploaded</div></div>`;
  } else {
    html += `<div class="ref-row">
      <img class="ref-preview" src="${s.refImage}" alt="Environment reference">
      <div class="ref-meta">
        ${(Array.isArray(s.refPalette) && s.refPalette.length) ? `<div class="ref-palette">${s.refPalette.map(h => `<span style="background:${h}" title="${h}"></span>`).join('')}</div>` : ''}
        ${a ? `<div class="ref-detected"><span class="det on">✔ ${escapeHtml(envLabel(s.environment))}</span><span class="det on">✔ ${escapeHtml(todLabel(a.timeOfDay))}</span></div>
        <div class="mini-hint">${escapeHtml(a.summary || '')}</div>` : ''}
        <div class="ref-actions">
          <button type="button" class="btn small" id="sceneRefReplace">🔄 Replace</button>
          <button type="button" class="btn small ghost" id="sceneRefReanalyse">↻ Re-analyse</button>
          <button type="button" class="btn small ghost" id="sceneRefRemove">🗑 Remove</button>
        </div>
      </div></div>
      <input type="file" id="sceneRefFile" accept="${REF_ACCEPT}" hidden>`;
  }
  html += `<div class="ref-limit">🔎 <b>How it works:</b> the photo is analysed <b>locally in your browser</b>
    (free — no upload, no paid API); its colours &amp; brightness choose the closest <b>3D environment</b> and
    time-of-day lighting, which then drive the scene. <b>Honest limit:</b> the photo is NOT reconstructed as 3D
    geometry and is never pasted into the scene as a flat image — the set itself comes from our 3D environment
    library, matched by colour &amp; mood.</div>`;
  return html;
}

function bindSceneRefUI(s) {
  const seg = $('sceneSrcSeg');
  if (seg) seg.addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn'); if (!b) return;
    if (b.dataset.src === 'reference') {
      if (s.source === 'reference') return;
      s.source = 'reference';
      renderSceneEditor(); save();
      const f = $('sceneRefFile');
      if (f && !s.refImage) f.click();
      return;
    }
    if (s.source === 'reference') {
      s.source = 'generate';       /* environment chips stay as they are */
      renderSceneEditor(); save();
      toast('Back to ✨ Generate — the uploaded image stays saved on this scene', 'ok');
    }
  });
  const file = $('sceneRefFile');
  if (file) file.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) handleSceneFile(s, f);
  });
  const drop = $('sceneRefDrop');
  if (drop) {
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault(); drop.classList.remove('over');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleSceneFile(s, f);
    });
  }
  const panel = $('sceneRefPanel');
  if (panel) panel.addEventListener('click', (e) => {
    if (e.target.closest('#sceneRefPick') || e.target.closest('#sceneRefReplace')) {
      const f = $('sceneRefFile'); if (f) f.click(); return;
    }
    if (e.target.closest('#sceneRefRemove')) { removeSceneRef(s); return; }
    if (e.target.closest('#sceneRefReanalyse')) {
      loadImageFromDataURL(s.refImage)
        .then((img) => applySceneReference(s, img))
        .catch(() => toast('The stored image couldn’t be re-read ✗', 'err'));
    }
  });
}

async function handleSceneFile(s, file) {
  const vErr = validateRefFile(file);
  if (vErr) { toast(vErr, 'err'); return; }
  let img;
  try {
    const url = await fileToDataURL(file);
    img = await loadImageFromDataURL(url);
  } catch (e) {
    toast('That file couldn’t be read as an image ✗', 'err');
    return;
  }
  applySceneReference(s, img);
}

function applySceneReference(s, img) {
  let res = null;
  try { res = analyzeSceneImage(img); } catch (e) { res = null; }
  if (!res || !res.ok) {
    toast((res && res.why) || 'Couldn’t analyse that image ✗', 'err');
    return;                      /* nothing stored, nothing claimed */
  }
  s.refImage = shrinkToStore(img);
  s.source = 'reference';
  s.environment = res.environment;
  s.envTod = res.timeOfDay;                        /* legacy scenes */
  if (s.spec) {                                     /* storyboard scenes */
    if (!s.spec.environment) s.spec.environment = {};
    s.spec.environment.timeOfDay = res.timeOfDay;
  }
  s.refPalette = res.palette || [];
  s.refAnalysis = {
    at: Date.now(), environment: res.environment,
    timeOfDay: res.timeOfDay, brightness: res.brightness,
    summary: res.summary || ''
  };
  renderSceneEditor(); renderSceneList(); buildSceneView(s); save();
  toast('Environment analysed: ' + (res.summary || 'palette read') + ' → 3D environment set ✓', 'ok');
}

function removeSceneRef(s) {
  delete s.refImage; delete s.refPalette; delete s.refAnalysis;
  s.source = 'generate';
  /* the chosen environment stays — the chips remain the source of truth */
  renderSceneEditor(); save();
  toast('Reference image removed — environment stays as chosen ✨', 'ok');
}

/* ============================================================
   RIGHT — scene composer
   ============================================================ */
/* ---- Phase 4 completion · SCENE DESCRIPTION section ---- */
function sceneDescHtml(s) {
  const d = s.spec && s.spec.sceneDesc;
  const env = ENVIRONMENTS.find(e => e.id === s.environment);
  if (!d) {
    return `<div class="desc-box"><div class="desc-head">🧾 Scene description</div>
      <div class="mini-hint">No scripted scene description for this one — the scene uses the
      environment, camera and props chosen above. Add “Scene N:” headings plus location, time
      and weather details to your script to drive these.</div></div>`;
  }
  const rows = [
    ['📍 Location', d.location || '—'],
    ['🌍 Environment', env ? env.label.replace(/^\S+\s*/, '') : (d.environment || '—')],
    ['🕒 Time of day', d.timeOfDay || '—'],
    ['⛅ Weather', d.weather || '—'],
    ['💡 Lighting', d.lighting || '—'],
    ['🎭 Mood', d.mood || (s.spec && s.spec.mood) || '—'],
    ['🪑 Props / furniture', (d.props || []).join(', ') || '—'],
    ['🧍 Character positions', (d.positions || []).join('; ') || '—'],
    ['🎥 Camera', d.camera || s.camera || '—'],
    ['🎞 Movement', d.movement || (s.spec && s.spec.camera && s.spec.camera.movement) || 'static']
  ];
  return `<div class="desc-box"><div class="desc-head">🧾 Scene description
      <span>from your script — review before rendering</span></div>
    <div class="desc-grid">${rows.map(([k, v]) =>
      `<span><b>${k}</b> ${escapeHtml(String(v))}</span>`).join('')}</div>
    ${d.details ? `<div class="desc-details">“${escapeHtml(d.details)}”</div>` : ''}
    <div class="mini-hint">Environment &amp; camera above are editable — weather, lighting and
    props come straight from the script text.</div></div>`;
}

function renderSceneEditor() {
  const box = $('sceneEditor');
  const s = getScene(selSceneId);
  if (!s) {
    box.innerHTML = '<div class="empty-state">Select a scene to edit it.</div>';
    return;
  }
  const inst = (s.chars || [])[selInst] || null;

  box.innerHTML = `
    <div class="field"><label>Scene name</label>
      <input type="text" id="fSceneName" value="${escapeHtml(s.name)}" maxlength="40"></div>

    <!-- FIX 3: explicit Generate-vs-Upload choice for the ENVIRONMENT -->
    <div class="field"><label>🖼 Scene source</label>
      <div class="seg" id="sceneSrcSeg">
        <button type="button" class="seg-btn ${s.source === 'reference' ? '' : 'active'}" data-src="generate">✨ Generate</button>
        <button type="button" class="seg-btn ${s.source === 'reference' ? 'active' : ''}" data-src="reference">🖼 Upload reference</button>
      </div>
      <div class="ref-panel" id="sceneRefPanel">${sceneRefPanelHtml(s)}</div>
    </div>

    <div class="field"><label>🌍 Environment</label>
      <div class="chips" data-key="environment">${ENVIRONMENTS.map(e =>
        `<button class="chip ${e.id === s.environment ? 'active' : ''}" data-v="${e.id}">${e.label}</button>`).join('')}</div></div>

    <div class="field"><label>🎥 Camera</label>
      <div class="chips" data-key="camera">${CAMERA_PRESETS.map(c =>
        `<button class="chip ${c.id === s.camera ? 'active' : ''}" data-v="${c.id}">${c.label}</button>`).join('')}</div></div>

    <!-- Phase 4 completion: SCENE DESCRIPTION — what the script
         asked this scene to be (review before rendering) -->
    ${sceneDescHtml(s)}

    <div class="field"><label>⏱ Duration: <span id="durVal">${sceneDur(s)}s</span></label>
      <input type="range" id="fSceneDur" min="2" max="60" step="1" value="${sceneDur(s)}"></div>

    <!-- Phase pre-5 · automatic background crowd, adjustable per scene -->
    <div class="field"><label>👥 Background characters: <span id="xVal">${s.extrasCount || 0}</span></label>
      <input type="range" id="fExtras" min="0" max="12" step="1" value="${s.extrasCount || 0}">
      <div class="row" style="margin-top:6px">
        <button class="btn small ghost" id="btnExtrasAuto" type="button">✨ Re-suggest</button>
        <button class="btn small ghost" id="btnExtrasOff" type="button">🚫 Off</button>
      </div>
      <div class="mini-hint">Auto-generated crowd — real rigged actors with their own looks, no voice or subtitle. 0 = off. The suggestion follows the environment and the script's words (crowd, playground, classroom … vs quiet, alone).</div>
    </div>

    ${hasTimeline(s) ? (() => {
      const sp = [...new Set(s.spec.steps.map(x => x.speaker).filter(Boolean))];
      return `<div class="field"><label>🎞 Timeline</label><div class="mini-hint">` +
        s.spec.steps.length + ' step' + (s.spec.steps.length === 1 ? '' : 's') +
        (sp.length ? ' · speakers: ' + escapeHtml(sp.join(', ')) : ' · no dialogue') +
        ` · ordered actions play in sequence</div></div>` + stepsEditorHtml(s);
    })() : ''}

    <div class="field"><label>🧍 Characters in this scene</label>
      <div id="instList">${(s.chars || []).map((c, k) => {
        const ch = getChar(c.charId);
        const dot = hexOf(SKIN_TONES, ch ? ch.params.skin : 'light', '#f6c39a');
        return `<div class="inst-row ${k === selInst ? 'active' : ''}" data-k="${k}">
          <span class="dot" style="background:${dot}"></span>
          <span>${escapeHtml(ch ? ch.name : '?')} · ${labelOf(ANIMATION_LIST, c.animation || 'idle')}</span>
          <button class="rm" data-rm="${k}" title="Remove">✕</button></div>`;
      }).join('') || '<div class="mini-hint">No characters yet — add one below.</div>'}</div>
      <button class="btn small" id="btnAddInst" style="margin-top:6px">+ Add character</button>
    </div>

    ${inst ? instanceEditorHtml(s, inst) : ''}

    <div class="editor-actions">
      <button class="btn ghost" id="btnPrevScene">▶ Preview</button>
      <button class="btn ghost" id="btnDupScene">⧉ Copy</button>
      <button class="btn ghost" id="btnDelScene">🗑</button>
    </div>`;

  /* --- bindings --- */
  $('fSceneName').addEventListener('input', (e) => {
    s.name = e.target.value || 'Scene';
    $('stageBadge').textContent = '🎬 ' + s.name;
    renderSceneList(); save();
  });
  box.querySelector('.chips[data-key="environment"]').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    s.environment = b.dataset.v;
    box.querySelectorAll('.chips[data-key="environment"] .chip').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    buildSceneView(s); renderSceneList(); save();
  });
  box.querySelector('.chips[data-key="camera"]').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    s.camera = b.dataset.v;
    if (s.spec && s.spec.camera) s.spec.camera.shot = b.dataset.v;   /* keep spec in sync */
    box.querySelectorAll('.chips[data-key="camera"] .chip').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    if (hasTimeline(s)) frameSceneCamera(s, false);   /* tweened re-frame */
    else viewer.goToCamera(s.camera);
    save();
  });
  $('fSceneDur').addEventListener('input', (e) => {
    s.duration = +e.target.value;
    $('durVal').textContent = s.duration + 's';
    renderSceneList(); updateTransport(); save();
  });
  /* Phase pre-5 · background crowd controls */
  const xRange = $('fExtras');
  if (xRange) {
    xRange.addEventListener('input', (e) => {
      s.extrasCount = +e.target.value;
      $('xVal').textContent = e.target.value;
    });
    xRange.addEventListener('change', () => { buildSceneView(s); save(); });
    $('btnExtrasAuto').addEventListener('click', () => {
      s.extrasCount = suggestExtrasCount({
        environment: s.environment,
        narration: (s.chars || []).map(c => c.narration).filter(Boolean).join(' '),
        sceneDesc: (s.spec && s.spec.sceneDesc) || ''
      });
      renderSceneEditor(); buildSceneView(s); save();
    });
    $('btnExtrasOff').addEventListener('click', () => {
      s.extrasCount = 0;
      renderSceneEditor(); buildSceneView(s); save();
    });
  }
  $('btnAddInst').addEventListener('click', () => addInstance());
  const instList = $('instList');
  instList.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      e.stopPropagation();
      removeInstance(+rm.dataset.rm);
      return;
    }
    const row = e.target.closest('.inst-row');
    if (row) { selInst = +row.dataset.k; renderSceneEditor(); }
  });
  if (inst) bindInstanceEditor(s, inst);
  bindStepsEditor(s);
  $('btnPrevScene').addEventListener('click', () => previewSelectedScene());
  $('btnDupScene').addEventListener('click', () => duplicateScene(s.id));
  $('btnDelScene').addEventListener('click', () => deleteScene(s.id));
  bindSceneRefUI(s);                /* FIX 3 — reference-image uploads */
}

/* ============================================================
   Phase 4 · STEPS EDITOR — every step of the scene is editable:
   spoken text (💬/🎙) · stage directions (🎬, never spoken) ·
   action · expression · duration. Renders inside the scene
   composer right under the timeline summary.
   ============================================================ */
function stepsEditorHtml(s) {
  const steps = sceneSteps(s) || [];
  const rows = steps.map((st, i) => {
    const isDir = !!(st.audio && st.audio.kind === 'direction');
    const lead = !!st.audioLead;
    const kindChip = !st.audio ? '🎞'
      : isDir ? '🎬'
      : (st.audio.kind === 'narration' ? '🎙️' : '💬');
    const who = (st.audio && st.audio.speakerName) || st.speaker || '';
    let textCell = '<span></span>';   /* keeps the 6-column grid aligned */
    if (lead && !isDir) {
      textCell = `<textarea class="st-text" data-i="${i}" rows="2" ` +
        `title="Spoken line — what the voice engine says">${escapeHtml(st.text || (st.audio && st.audio.text) || '')}</textarea>`;
    } else if (lead && isDir) {
      textCell = `<textarea class="st-dir" data-i="${i}" rows="2" ` +
        `title="Stage direction — drives the animation, NEVER spoken">${escapeHtml(st.dirText || st.text || '')}</textarea>`;
    }
    return `<div class="step-row ${isDir ? 'is-dir' : ''}${lead ? '' : ' cont'}">` +
      `<span class="st-num" title="${isDir ? 'Stage direction' : 'Spoken'}">${i + 1} ${kindChip}</span>` +
      textCell +
      `<select class="st-act" data-i="${i}" title="Animation">${ANIMATION_LIST.map(an =>
        `<option value="${an.id}" ${an.id === (st.action || 'idle') ? 'selected' : ''}>${an.label}</option>`).join('')}</select>` +
      `<select class="st-expr" data-i="${i}" title="Expression">${EXPRESSIONS.map(ex =>
        `<option value="${ex.id}" ${ex.id === (st.expression || 'happy') ? 'selected' : ''}>${ex.label}</option>`).join('')}</select>` +
      `<input class="st-dur" data-i="${i}" type="number" min="0.5" max="60" step="0.5" ` +
        `value="${(st.dur || 1).toFixed(1)}" title="Seconds (dialogue timing)">` +
      (who ? `<span class="st-who">${escapeHtml(who)}</span>` : '') +
      `</div>`;
  }).join('');
  return `<div class="field"><label>📝 Script steps — text · actions · expressions · timing</label>` +
    `<div class="mini-hint">💬 dialogue & 🎙 narration are spoken · 🎬 rows are stage directions (animation only, never spoken). Edits apply instantly; <strong>↻</strong> in the scene list re-reads the script for that scene only.</div>` +
    `<div class="step-list" id="stepList">${rows || '<div class="mini-hint">No steps.</div>'}</div></div>`;
}

function bindStepsEditor(s) {
  const stepList = $('stepList');
  if (!stepList) return;
  const steps = sceneSteps(s) || [];
  const afterEdit = (retime) => {
    if (retime) retimeSteps(s);
    viewer.invalidate();
    const li = state.scenes.indexOf(s);
    const loc = playing && li >= 0 ? Math.max(0, time - startOf(li)) : 0;
    poseActors(s, loc, true);
    renderSceneList();
    updateTransport();
    save();
  };
  stepList.addEventListener('change', (e) => {
    const t = e.target;
    const i = +t.dataset.i;
    if (!steps[i]) return;
    if (t.classList.contains('st-act')) {
      patchStep(s, i, { action: t.value });
      afterEdit(false);
    } else if (t.classList.contains('st-expr')) {
      patchStep(s, i, { expression: t.value });
      afterEdit(false);
    } else if (t.classList.contains('st-dur')) {
      steps[i].dur = Math.max(0.5, Math.min(60, parseFloat(t.value) || steps[i].dur || 1));
      afterEdit(true);
    } else if (t.classList.contains('st-text')) {
      const st = steps[i];
      st.text = t.value;
      if (st.audio) {
        const names = (s.chars || []).map(c => c.name).filter(Boolean)
          .concat(st.audio.speakerName || []);
        st.audio.text = stripNamePrefix(t.value, names);
      }
      afterEdit(false);
    } else if (t.classList.contains('st-dir')) {
      steps[i].dirText = t.value;
      if (steps[i].audio) steps[i].audio.dirText = t.value;
      afterEdit(false);
    }
  });
}

/* keep every actor's sequence copy in sync with a step edit
   (sequence[i] is what poseActors actually reads) */
function patchStep(s, i, patch) {
  const steps = sceneSteps(s);
  if (!steps || !steps[i]) return;
  const st = steps[i];
  Object.assign(st, patch);
  (s.spec.actors || []).forEach((a2, k) => {
    const seq = a2.sequence;
    if (!seq || seq.length !== steps.length) return;
    const rec = seq[i];
    if (!rec) return;
    if (patch.action !== undefined) {
      const mine = st.charIndex === k || st.charIndex < 0;
      rec.action = mine ? patch.action : (st.speaker ? 'listen' : 'idle');
    }
    if (patch.expression !== undefined) rec.expression = patch.expression;
  });
}

/* recompute step start times after a duration edit */
function retimeSteps(s) {
  const steps = sceneSteps(s);
  if (!steps) return;
  let acc = 0;
  steps.forEach(st => { st.start = acc; acc += st.dur || 1; });
  if (s.spec && s.spec.timing) s.spec.timing.duration = acc;
  const need = Math.min(120, Math.ceil((acc + 0.6) * 2) / 2);
  if (need > (s.duration || 0)) s.duration = need;
  const dur = $('fSceneDur'); const val = $('durVal');
  if (dur && getScene(selSceneId) === s) { dur.value = s.duration; if (val) val.textContent = s.duration + 's'; }
}

function instanceEditorHtml(s, inst) {
  const ch = getChar(inst.charId);
  return `
    <div class="field"><label>🧍 Character</label>
      <select id="fInstChar">${state.characters.map(c =>
        `<option value="${c.id}" ${c.id === inst.charId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</select></div>

    <div class="field"><label>🎬 Animation</label>
      <select id="fInstAnim">${ANIMATION_LIST.map(a =>
        `<option value="${a.id}" ${a.id === (inst.animation || 'idle') ? 'selected' : ''}>${a.label}</option>`).join('')}</select></div>

    <div class="field"><label>😊 Expression</label>
      <select id="fInstExpr">${EXPRESSIONS.map(e =>
        `<option value="${e.id}" ${e.id === (inst.expression || 'happy') ? 'selected' : ''}>${e.label}</option>`).join('')}</select></div>

    <div class="field"><label>↔ Position X: <span id="xVal">${(inst.x || 0).toFixed(1)}</span></label>
      <input type="range" id="fInstX" min="-6" max="6" step="0.1" value="${inst.x || 0}"></div>
    <div class="field"><label>↕ Position Z: <span id="zVal">${(inst.z || 0).toFixed(1)}</span></label>
      <input type="range" id="fInstZ" min="-6" max="6" step="0.1" value="${inst.z || 0}"></div>
    <div class="field"><label>🔄 Rotation: <span id="yawVal">${Math.round(inst.yaw || 0)}°</span></label>
      <input type="range" id="fInstYaw" min="-180" max="180" step="5" value="${inst.yaw || 0}"></div>
    <div class="field"><label>📐 Size: <span id="scaleVal">${(inst.scale || 1).toFixed(2)}×</span></label>
      <input type="range" id="fInstScale" min="0.5" max="2" step="0.05" value="${inst.scale || 1}"></div>

    <div class="field"><label>🗣 Narration (voice-over)</label>
      <textarea id="fInstNarr" placeholder="What this character says…">${escapeHtml(inst.narration || '')}</textarea>
      <div class="check-row" style="margin-top:6px">
        <label class="switch"><input type="checkbox" id="fInstVoiceOn" ${inst.voiceOn !== false ? 'checked' : ''}><span></span> Voice</label>
        <select id="fInstVoice" style="flex:1">${VOICES.map(v =>
          `<option value="${v.id}" ${v.id === (inst.voice || VOICE_DEFAULT) ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      </div>
      <button class="btn small" id="btnVoicePrev" style="margin-top:7px">🔊 Play voice</button>
    </div>

    <div class="field"><label>💬 Subtitle (on screen)</label>
      <textarea id="fInstSub" placeholder="Caption shown at the bottom">${escapeHtml(inst.subtitle || '')}</textarea></div>`;
}

function bindInstanceEditor(s, inst) {
  const rebuild = () => {
    /* rebuild only the changed actor, keep everything else alive */
    const k = sceneActors.findIndex(a => a.inst === inst);
    if (k < 0) { buildSceneView(s); return; }   /* actor was never built (still loading) */
    /* FIX 1: build the replacement FIRST — a failing model must not
       leave the scene with a missing or silent stand-in actor */
    const ch = getChar(inst.charId) || state.characters[0];
    const actor = safeBuildCharacter(ch.params, () => rebuild());
    if (!actor) return;              /* loading → rebuilds on arrival; error → shown */
    const old = sceneActors[k];
    old.actor.dispose();
    viewer.clearActors();
    sceneActors.splice(k, 1);
    placeActor(actor, inst);
    viewer.addActor(actor.group);
    sceneActors.splice(k, 0, { inst, actor });
    /* re-add the other actors (clearActors removed them) */
    sceneActors.forEach((a, idx) => { if (idx !== k) viewer.addActor(a.actor.group); });
    poseActors(s, 1.15);
    viewer.invalidate();
  };
  const live = () => { /* cheap transform update, no rebuild */
    const a = sceneActors.find(a => a.inst === inst);
    if (a) placeActor(a.actor, inst);
    viewer.invalidate();
  };

  $('fInstChar').addEventListener('change', (e) => {
    inst.charId = e.target.value; rebuild(); renderSceneList(); save();
  });
  $('fInstAnim').addEventListener('change', (e) => {
    inst.animation = e.target.value;
    poseActors(s, 1.15); renderSceneList(); save();
  });
  $('fInstExpr').addEventListener('change', (e) => {
    inst.expression = e.target.value; poseActors(s, 1.15); save();
  });
  $('fInstX').addEventListener('input', (e) => {
    inst.x = +e.target.value; $('xVal').textContent = inst.x.toFixed(1); live(); save();
  });
  $('fInstZ').addEventListener('input', (e) => {
    inst.z = +e.target.value; $('zVal').textContent = inst.z.toFixed(1); live(); save();
  });
  $('fInstYaw').addEventListener('input', (e) => {
    inst.yaw = +e.target.value; $('yawVal').textContent = Math.round(inst.yaw) + '°'; live(); save();
  });
  $('fInstScale').addEventListener('input', (e) => {
    inst.scale = +e.target.value; $('scaleVal').textContent = inst.scale.toFixed(2) + '×'; live(); save();
  });
  $('fInstNarr').addEventListener('input', (e) => {
    inst.narration = e.target.value;
    ToonAudio.clearVoice(inst);
    save();
    clearTimeout(bindInstanceEditor._t);
    bindInstanceEditor._t = setTimeout(() => measureInstance(s, inst), 700);
  });
  $('fInstSub').addEventListener('input', (e) => { inst.subtitle = e.target.value; save(); });
  $('fInstVoiceOn').addEventListener('change', (e) => { inst.voiceOn = e.target.checked; save(); });
  $('fInstVoice').addEventListener('change', (e) => {
    inst.voice = e.target.value; ToonAudio.clearVoice(inst); save();
  });
  $('btnVoicePrev').addEventListener('click', async () => {
    const b = $('btnVoicePrev');
    b.textContent = '…';
    const d = await ToonAudio.previewVoice(inst);
    b.textContent = '🔊 Play voice';
    if (ToonAudio.fallbackUsed) toast('Using browser voice (server voice unavailable)', 'err');
    else if (d) toast('Voice is ' + d.toFixed(1) + 's long', 'ok');
  });
}
async function measureInstance(s, inst) {
  if (!inst.voiceOn || !(inst.narration || '').trim()) return;
  try {
    const d = await ToonAudio.measureVoice(inst);
    if (d && d + 1 > sceneDur(s)) {
      s.duration = Math.min(60, Math.ceil((d + 1.2) * 2) / 2);
      const dur = $('fSceneDur'); const val = $('durVal');
      if (dur) dur.value = s.duration;
      if (val) val.textContent = s.duration + 's';
      renderSceneList(); updateTransport(); save();
      toast('Scene extended to ' + s.duration + 's to fit the voice', 'ok');
    }
  } catch (e) {}
}

function addInstance() {
  const s = getScene(selSceneId);
  if (!s) return;
  if (!state.characters.length) { toast('Create a character first 👤', 'err'); return; }
  const n = s.chars.length;
  s.chars.push({
    charId: state.characters[0].id,
    x: n === 0 ? 0.5 : 0.5 + n * 1.3,
    z: 0, yaw: 0, scale: 1,
    animation: 'idle',
    expression: 'happy',
    narration: '', subtitle: '',
    voiceOn: true, voice: VOICE_DEFAULT
  });
  selInst = s.chars.length - 1;
  buildSceneView(s);
  renderSceneEditor(); renderSceneList(); save();
  toast('Character added to the scene 🧍', 'ok');
}
function removeInstance(k) {
  const s = getScene(selSceneId);
  if (!s) return;
  s.chars.splice(k, 1);
  selInst = 0;
  buildSceneView(s);
  renderSceneEditor(); renderSceneList(); save();
}
function previewSelectedScene() {
  const i = state.scenes.findIndex(s => s.id === selSceneId);
  if (i < 0) return;
  seekPlayback(startOf(i));
  playPlayback();
}

/* ============================================================
   STORY → STORYBOARD → 3D SCENES (Phase 3)
   ------------------------------------------------------------
   Enrichment logic moved to storyboard.js: the story is first
   turned into a versioned STORYBOARD / SCENE SPEC (mood, time of
   day, action, camera, props), then into renderable scenes.
   ============================================================ */

/* render the storyboard panel (Story tab) — one card per beat */
function renderStoryboard(sb) {
  const el = $('storyboardPanel');
  if (!sb || !sb.beats || !sb.beats.length) { el.classList.add('hidden'); return; }
  const moodEmoji = { cheerful: '😄', calm: '😌', sad: '😢', tense: '😰' };
  const todEmoji = { day: '☀️', dawn: '🌅', dusk: '🌇', night: '🌙' };
  el.classList.remove('hidden');
  el.innerHTML =
    '<div class="sb-head">📖 Storyboard · ' + escapeHtml(sb.title) + ' — ' +
    sb.beats.length + ' beat' + (sb.beats.length === 1 ? '' : 's') +
    ' <span class="sb-tip">· click a beat to preview its 3D scene</span></div>' +
    sb.beats.map((b, i) => {
      const env = ENVIRONMENTS.find(e => e.id === b.environment) || ENVIRONMENTS[0];
      const cam = CAMERA_PRESETS.find(c => c.id === b.camera);
      const bits = [
        env.icon + ' ' + env.label,
        (todEmoji[b.timeOfDay] || '☀️') + ' ' + b.timeOfDay,
        (moodEmoji[b.mood] || '😄') + ' ' + b.mood,
        '🎬 ' + labelOf(ANIMATION_LIST, b.action),
        cam ? cam.label : b.camera
      ];
      /* Phase 3.5 — who is in this beat and who is talking */
      if (b.cast && b.cast.length) {
        bits.push('🎭 ' + b.cast.map(c => c.name || c.role || '?').join(' & '));
      }
      if (b.steps && b.steps.length) {
        const speakers = [...new Set(b.steps.map(s => s.speaker).filter(Boolean))];
        bits.push('💬 ' + b.steps.length + ' beat' + (b.steps.length === 1 ? '' : 's') +
          (speakers.length ? ' · ' + speakers.join(' ↔ ') : ''));
      }
      if (b.props.length) bits.push('🧺 ' + b.props.join(', '));
      const active = state.scenes[i] && state.scenes[i].id === selSceneId ? ' active' : '';
      return '<div class="sb-beat' + active + '" data-i="' + i + '">' +
        '<span class="sb-num">' + (i + 1) + '</span>' +
        '<div class="sb-body"><strong>' + escapeHtml(b.heading) + '</strong>' +
        '<small>' + bits.join(' · ') + '</small></div></div>';
    }).join('');
}

/* fetch every audible line of the given scenes in the background so the
   first Play never stalls mid-timeline waiting for the network */
function warmVoiceCache(sceneList) {
  try {
    const utts = [];
    (sceneList || []).forEach((s) => (sceneSteps(s) || []).forEach((st) => {
      const u = utteranceFor(st, s);
      if (u) utts.push(u);
    }));
    if (utts.length) ToonAudio.prepareUtterances(utts).catch(() => {});
  } catch (e) { /* warm-up is best-effort */ }
}

/* ============================================================
   Phase pre-5 · CASTING STEP + EDITABLE SCENE BREAKDOWN
   ------------------------------------------------------------
   Before any scene is built the script's characters are detected
   (who speaks, in how many scenes, age/gender from the script's
   own descriptions) and the user confirms:
     1 · CAST      — role (main / supporting / background), the
                     age/gender category when the script didn't say,
                     and which LIBRARY character plays them. The
                     same library character is never given to two
                     story characters unless the user explicitly
                     confirms the duplicate. Background-role names
                     become auto-generated crowd, never actors.
     2 · BREAKDOWN — every scene editable: name, environment,
                     time of day, camera, narration text, crowd
                     size (0 = off), add/remove scenes.
   Choices persist on the storyboard (state.storyboard), so a
   reopened project re-offers the same casting.
   ============================================================ */
const TODS = ['dawn', 'day', 'dusk', 'night'];

function classifyStoryChars(sb, charDescs) {
  const beatsN = (sb.beats || []).length || 1;
  const descByName = new Map();
  (charDescs || []).forEach(d => { if (d && d.name) descByName.set(String(d.name), d); });
  const rows = [];
  const rowOf = (name) => {
    if (!name) return null;
    let r = rows.find(x => x.name === name);
    if (!r) {
      const d = descByName.get(name) || descByName.get(String(name).toLowerCase()) || null;
      r = {
        name: String(name),
        speech: 0, beatN: 0, desc: d,
        catId: (d && d.category) || '',
        unclear: !(d && d.category),
        role: 'main', charId: '', dupOk: false
      };
      rows.push(r);
    }
    return r;
  };
  (sb.beats || []).forEach(b => {
    (b.cast || []).forEach(c => { const r = rowOf(c.name); if (r) r.beatN++; });
    (b.steps || []).forEach(st => { const r = rowOf(st.speaker); if (r) r.speech++; });
  });
  (charDescs || []).forEach(d => { const r = rowOf(d && d.name); if (r) r.desc = r.desc || d; });

  rows.forEach(r => {
    /* detected role — speaks often or present in most scenes = main */
    r.role = (r.speech >= 2 || r.beatN >= beatsN * 0.5) ? 'main'
      : (r.speech >= 1 || r.beatN >= 1 ? 'supporting' : 'background');
    /* a previous casting (project reopened, story re-generated)
       is offered back as-is — assignments persist */
    if (sb.castRoles && sb.castRoles[r.name]) r.role = sb.castRoles[r.name];
    if (sb.castCats && sb.castCats[r.name]) {
      r.catId = sb.castCats[r.name];
      r.unclear = !r.catId;
    }
    if (sb.castMap && Object.prototype.hasOwnProperty.call(sb.castMap, r.name)) {
      const v = sb.castMap[r.name];
      if (v === null) { r.role = 'background'; }
      else if (v && state.characters.some(ch => ch.id === v)) { r.charId = v; }
    }
  });
  return rows;
}

function runCastingFlow(sb, charDescs) {
  return new Promise((resolve) => {
    const rows = classifyStoryChars(sb, charDescs);
    if (!rows.length) { resolve({ castMap: null }); return; }

    let step = 1;
    let closed = false;
    const finish = (val) => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      resolve(val);
    };
    const onKey = (e) => { if (e.key === 'Escape') finish(null); };

    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `
      <div class="zoom-card" role="dialog" aria-modal="true" aria-label="Cast your story">
        <div class="zoom-head">
          <strong id="castTitle">🎬 Cast your story</strong>
          <small id="castSub"></small>
          <button class="qa" id="castClose" title="Cancel">✕</button>
        </div>
        <div class="cast-body" id="castBody"></div>
        <div class="zoom-foot" id="castFoot"></div>
      </div>`;
    document.body.appendChild(wrap);
    document.addEventListener('keydown', onKey);
    wrap.querySelector('#castClose').addEventListener('click', () => finish(null));

    const body = wrap.querySelector('#castBody');
    const foot = wrap.querySelector('#castFoot');
    const title = wrap.querySelector('#castTitle');
    const sub = wrap.querySelector('#castSub');
    let banner = '';

    /* ---------------- helpers ---------------- */
    const libOptions = (r) => {
      const opts = ['<option value=""' + (r.charId ? '' : ' selected') + '>✨ Auto — library picks for me</option>'];
      const match = [], other = [];
      state.characters.forEach(ch => {
        const chCat = deriveCategory(ch.params);
        const cat = categoryById(chCat);
        const label = escapeHtml(ch.name) + ' · ' + (cat ? cat.emoji + ' ' + cat.label : '?');
        const line = '<option value="' + ch.id + '"' + (r.charId === ch.id ? ' selected' : '') + '>' +
          (chCat === r.catId ? '' : '⚠ ') + label + '</option>';
        (chCat === r.catId ? match : other).push(line);
      });
      if (match.length) opts.push('<optgroup label="Matching category">' + match.join('') + '</optgroup>');
      if (other.length) opts.push('<optgroup label="Other library characters">' + other.join('') + '</optgroup>');
      return opts.join('');
    };
    const dupSet = () => {
      const seen = new Map();
      const dups = new Set();
      rows.forEach(r => {
        if (r.role === 'background' || !r.charId) return;
        if (seen.has(r.charId)) { dups.add(r.charId); } else seen.set(r.charId, r);
      });
      return dups;
    };

    /* ---------------- step 1 · CAST ---------------- */
    function renderStep1() {
      step = 1;
      title.textContent = '🎬 Cast your story';
      const dups = dupSet();
      sub.textContent = rows.length + ' character' + (rows.length === 1 ? '' : ' ' +
        's') + ' detected · ' + (sb.beats || []).length + ' scene' + ((sb.beats || []).length === 1 ? '' : 's');
      body.innerHTML = (banner ? '<div class="cast-banner err">' + banner + '</div>' : '') +
        '<div class="cast-hint">The script found these characters. Confirm each one — main characters must be assigned before we build. ' +
        '🎭 age/gender marked <b>?</b> was not clear in the script and needs your choice.</div>' +
        rows.map((r, i) => {
          const descBits = [];
          if (r.desc) {
            if (r.desc.age != null) descBits.push('≈ ' + r.desc.age + ' y/o');
            if (r.desc.clothing) descBits.push('“' + r.desc.clothing + '”');
            if (r.desc.hairColor || r.desc.hairstyle) descBits.push([r.desc.hairstyle, r.desc.hairColor + ' hair'].filter(Boolean).join(' '));
            if (r.desc.personality) descBits.push(r.desc.personality);
          }
          const isBg = r.role === 'background';
          const dupHere = !isBg && r.charId && dups.has(r.charId);
          return `
          <div class="cast-row ${isBg ? 'is-bg' : ''}" data-i="${i}">
            <div class="cast-row-head">
              <b>${escapeHtml(r.name)}</b>
              <span class="pill">${r.speech} line${r.speech === 1 ? '' : 's'} · ${r.beatN} scene${r.beatN === 1 ? '' : 's'}</span>
              <span class="cast-role-tag">${r.role === 'main' ? '⭐ main' : r.role === 'supporting' ? '🧡 supporting' : '👥 background'}</span>
            </div>
            ${descBits.length ? '<div class="cast-desc">' + escapeHtml(descBits.join(' · ')) + '</div>' : ''}
            <div class="cast-fields">
              <label>Role
                <select data-f="role">
                  <option value="main" ${r.role === 'main' ? 'selected' : ''}>⭐ Main character</option>
                  <option value="supporting" ${r.role === 'supporting' ? 'selected' : ''}>🧡 Supporting</option>
                  <option value="background" ${r.role === 'background' ? 'selected' : ''}>👥 Background (auto crowd)</option>
                </select>
              </label>
              ${isBg ? '<div class="cast-bg-note">Appears as part of the automatic background crowd — no voice, no library character used.</div>' : `
              <label class="${r.unclear ? 'need-cat' : ''}">Age &amp; gender ${r.unclear ? '<span class="q-mark">?</span>' : ''}
                <select data-f="cat">
                  <option value="" ${r.catId ? '' : 'selected'}>— choose —</option>
                  ${CHAR_CATEGORIES.map(k => `<option value="${k.id}" ${r.catId === k.id ? 'selected' : ''}>${k.emoji} ${k.label}</option>`).join('')}
                </select>
              </label>
              <label>Library character
                <select data-f="char">${libOptions(r)}</select>
              </label>`}
            </div>
            ${dupHere ? `<div class="cast-dup">⚠ This library character is already cast as ${escapeHtml(rows.find(x => x !== r && x.charId === r.charId && x.role !== 'background').name)}.
              <label class="dup-ok"><input type="checkbox" data-f="dupOk" ${r.dupOk ? 'checked' : ''}> assign anyway (both roles)</label></div>` : ''}
          </div>`;
        }).join('') +
        `<div class="cast-note">💡 The library picks are category-aware and unique by default — one library character is never given to two story roles unless you tick “assign anyway”.</div>`;

      foot.innerHTML = `
        <button class="btn ghost" id="castCancel" type="button">Cancel</button>
        <button class="btn primary" id="castNext" type="button">Next: scene breakdown →</button>`;
      foot.querySelector('#castCancel').addEventListener('click', () => finish(null));
      foot.querySelector('#castNext').addEventListener('click', () => {
        const problems = [];
        rows.forEach(r => {
          if (r.role !== 'background' && !r.catId) {
            problems.push('Choose the age &amp; gender for <b>' + escapeHtml(r.name) + '</b> — the script did not make it clear.');
          }
        });
        rows.forEach(r => {
          if (r.role !== 'background' && r.charId && dups.has(r.charId) && !r.dupOk) {
            problems.push('Confirm the duplicate library assignment for <b>' + escapeHtml(r.name) + '</b> (or pick another character).');
          }
        });
        if (problems.length) { banner = problems.join('<br>'); renderStep1(); return; }
        banner = '';
        renderStep2();
      });

      body.querySelectorAll('.cast-row').forEach((el) => {
        const r = rows[+el.dataset.i];
        el.querySelectorAll('[data-f]').forEach((inp) => {
          inp.addEventListener('change', (e) => {
            const f = inp.dataset.f;
            if (f === 'role') r.role = e.target.value;
            else if (f === 'cat') { r.catId = e.target.value; r.unclear = !r.catId; if (r.charId) r.charId = ''; }
            else if (f === 'char') r.charId = e.target.value;
            else if (f === 'dupOk') r.dupOk = e.target.checked;
            if (f === 'role' && r.role === 'background') r.charId = '';
            renderStep1();
          });
        });
      });
    }

    /* ---------------- step 2 · BREAKDOWN ---------------- */
    function beatHtml(b, i) {
      const castNames = (b.cast || []).map(c => c.name).filter(Boolean);
      const xCount = b.extrasCount != null ? b.extrasCount : suggestExtrasCount(b);
      return `
      <div class="cast-beat" data-i="${i}">
        <div class="cast-beat-head">
          <input type="text" class="cb-head" maxlength="48" value="${escapeHtml(b.heading || 'Scene ' + (i + 1))}" title="Scene name">
          <button class="btn small ghost cb-del" type="button" title="Remove this scene">🗑</button>
        </div>
        <div class="cast-beat-row">
          <select class="cb-env" title="Environment">${ENVIRONMENTS.map(e =>
            `<option value="${e.id}" ${b.environment === e.id ? 'selected' : ''}>${e.icon} ${e.label}</option>`).join('')}</select>
          <select class="cb-tod" title="Time of day">${TODS.map(t =>
            `<option value="${t}" ${b.timeOfDay === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <select class="cb-cam" title="Camera">${CAMERA_PRESETS.map(c =>
            `<option value="${c.id}" ${b.camera === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}</select>
        </div>
        <textarea class="cb-text" rows="2" placeholder="Narration / action for this scene…">${escapeHtml(b.narration || '')}</textarea>
        <div class="cast-beat-row">
          <label class="cb-x-wrap">👥 crowd
            <input type="range" class="cb-x" min="0" max="12" step="1" value="${xCount}">
            <span class="cb-xv">${xCount}</span>
          </label>
          <span class="cb-cast">🎭 ${castNames.length ? castNames.map(escapeHtml).join(', ') : 'auto cast'}</span>
        </div>
      </div>`;
    }

    function renderStep2() {
      step = 2;
      title.textContent = '📝 Scene-by-scene breakdown';
      sub.textContent = sb.beats.length + ' scene' + (sb.beats.length === 1 ? '' : 's') + ' · editable';
      body.innerHTML =
        '<div class="cast-hint">Every scene is editable before generation — rename it, change the place/time/camera, rewrite the narration, or set the background crowd size (0 = off). Removing a scene drops it from the video.</div>' +
        sb.beats.map(beatHtml).join('') +
        '<button class="btn ghost" id="cbAdd" type="button">＋ Add scene</button>' +
        (banner ? '<div class="cast-banner err">' + banner + '</div>' : '');
      foot.innerHTML = `
        <button class="btn ghost" id="castBack" type="button">← Back</button>
        <button class="btn primary" id="castGo" type="button">🎬 Create ${sb.beats.length} scene${sb.beats.length === 1 ? '' : 's'}</button>`;
      foot.querySelector('#castBack').addEventListener('click', () => renderStep1());
      foot.querySelector('#castGo').addEventListener('click', () => {
        if (!sb.beats.length) { banner = 'Add at least one scene.'; renderStep2(); return; }
        finish({ castMap: buildCastMap() });
      });
      body.querySelector('#cbAdd').addEventListener('click', () => {
        sb.beats.push(newBeat(sb.beats.length));
        renderStep2();
      });

      body.querySelectorAll('.cast-beat').forEach((el) => {
        const i = +el.dataset.i;
        const b = sb.beats[i];
        const q = (sel) => el.querySelector(sel);
        q('.cb-head').addEventListener('input', (e) => { b.heading = e.target.value; });
        q('.cb-env').addEventListener('change', (e) => { b.environment = e.target.value; b.extrasCount = null; });
        q('.cb-tod').addEventListener('change', (e) => { b.timeOfDay = e.target.value; });
        q('.cb-cam').addEventListener('change', (e) => { b.camera = e.target.value; });
        q('.cb-text').addEventListener('input', (e) => {
          b.narration = e.target.value;
          /* an edited narration replaces the token-derived step list
             with a single narration line for this scene */
          if (b.steps) b.steps = null;
        });
        const xr = q('.cb-x');
        xr.addEventListener('input', (e) => {
          b.extrasCount = +e.target.value;
          q('.cb-xv').textContent = e.target.value;
        });
        q('.cb-del').addEventListener('click', () => {
          sb.beats.splice(i, 1);
          renderStep2();
        });
      });
    }

    /* ---------------- confirm ---------------- */
    function buildCastMap() {
      const castMap = {};
      const used = new Set();
      rows.forEach(r => {
        sb.castRoles = sb.castRoles || {};
        sb.castCats = sb.castCats || {};
        sb.castRoles[r.name] = r.role;
        sb.castCats[r.name] = r.catId || '';
        if (r.role === 'background') castMap[r.name] = null;
        else if (r.charId) { castMap[r.name] = r.charId; used.add(r.charId); }
      });
      /* auto picks: category-aware, never duplicating an assigned one */
      rows.forEach(r => {
        if (r.role === 'background' || r.charId) return;
        const pool = state.characters.filter(ch => !used.has(ch.id) && deriveCategory(ch.params) === r.catId);
        const alt = state.characters.filter(ch => !used.has(ch.id));
        const pick = pool[0] || alt[0];
        if (pick) { castMap[r.name] = pick.id; used.add(pick.id); }
      });
      sb.castMap = castMap;
      return castMap;
    }

    renderStep1();
  });
}

/* a brand-new empty beat the breakdown editor can add */
function newBeat(i) {
  return {
    index: i, heading: 'Scene ' + (i + 1),
    environment: 'park', timeOfDay: 'day', camera: 'threequarter',
    mood: 'calm', movement: 'static',
    narration: '', action: 'idle', expression: 'neutral',
    cast: [], steps: null, props: [], sceneDesc: '',
    timing: { duration: 4 }, audio: { voiceOn: false, voice: null },
    extrasCount: 0
  };
}

async function generate3D() {
  const text = $('storyInput').value.trim();
  if (!text) { toast('Type or paste your story first ✏️', 'err'); $('storyInput').focus(); return; }
  if (!ToonSplit) { toast('Story splitter not loaded', 'err'); return; }
  if (!state.characters.length) { toast('Create a character first 👤', 'err'); return; }

  /* Phase 4: screenplay → parsed tokens → storyboard beats whose
     steps come from the tokens (stage directions = animation only) */
  const a = ensureAudioState();
  /* the LIBRARY decides each name's category + any fixed voice;
     the script's own descriptions override it (see scriptToStoryboard) */
  const cats = {};
  const libPrefs = {};
  state.characters.forEach((ch) => {
    if (!ch || !ch.name) return;
    const cat = deriveCategory(ch.params);
    cats[ch.name] = cat;
    /* a voice kept from another name/role (slot rename, script
       re-description) must not be re-offered to this character */
    if (ch.voice && voiceFitsCategory(ch.voice, cat)) libPrefs[ch.name] = ch.voice;
    else if (ch.voice) ch.voice = '';
  });
  const { parsed, sb, voicePlan, charDescs } = scriptToStoryboard(text, ToonSplit, {
    mode: a.mode, voices: VOICES, narratorVoice: a.narratorVoice || null,
    rate: a.rate, volume: a.volume,
    preferred: Object.assign({}, a.cast, libPrefs),
    categories: cats
  });
  if (!sb || !sb.beats.length) { toast('Could not split that story — try paragraph breaks', 'err'); return; }

  /* Phase pre-5 · carry the previous casting forward: a reopened
     project (or a re-generate of the SAME story) re-offers the
     roles/categories/library assignments the user already made. */
  if (state.storyboard && String(state.story || '').trim() === text) {
    ['castRoles', 'castCats', 'castMap'].forEach((k) => {
      if (state.storyboard[k]) sb[k] = state.storyboard[k];
    });
  }

  pausePlayback();
  /* Phase pre-5 · CASTING STEP — the script's characters are
     detected (role, age/gender), the user assigns each one to a
     library character or confirms the auto-pick, and the
     scene-by-scene breakdown stays editable BEFORE any scene is
     built. Cancelling builds nothing. */
  const plan = await runCastingFlow(sb, charDescs);
  if (!plan) { toast('Generation cancelled — no scenes were built', 'err'); return; }
  const scenes = buildScenesFromStoryboard(sb, {
    characters: state.characters, mkId: uid, castMap: plan.castMap
  });
  attachStepAudio(scenes, sb, 0);
  applyVoicePlan(scenes, voicePlan);
  a.cast = Object.assign({}, a.cast, voicePlan.cast || {});
  a.bases = Object.assign({}, a.bases, voicePlan.bases || {});

  /* Phase 4 completion: the script's CHARACTER DESCRIPTIONS style the
     cast — category, age, skin/hair/body, the exact outfit + colour
     from the script ("navy-blue suit" → businessman + navy tint).
     Applied once per library character so every scene matches. */
  const styled = applyScriptDescriptions(scenes, charDescs);
  warmVoiceCache(scenes);

  state.scenes = scenes;
  state.storyboard = sb;        /* keep the beats so they survive a reload */
  selSceneId = scenes[0].id;
  selInst = 0;
  curIdx = -1;
  time = 0;
  setTab('scenes');
  renderScriptPreview(parsed, a.mode);
  renderStoryboard(sb);
  renderSceneList();
  renderSceneEditor();

  /* lazy-load any outfit/age models this story needs (the original
     5 are already preloaded), then build the stage with them —
     Phase pre-5: background-crowd models included */
  const needAll = new Set(modelsUsedBy(scenes));
  scenes.forEach((sc) => extraPlan(sc).forEach((ex) => {
    try { needAll.add(resolveModel(defaultParams(ex.params))); } catch (e) {}
  }));
  await ensureModels(Array.from(needAll));
  buildSceneView(scenes[0]);
  updateTransport();
  save();

  /* how much of the script will actually be spoken? */
  const spokenN = parsed.totalSpoken, dirN = parsed.totalDirections;
  const modeLabel = (AUDIO_MODES.find(m => m.id === a.mode) || {}).label || a.mode;
  toast('🎬 ' + scenes.length + ' scenes · ' + spokenN + ' spoken line' + (spokenN === 1 ? '' : 's') +
    ' · ' + dirN + ' stage direction' + (dirN === 1 ? '' : 's') + ' (animation only) · ' + modeLabel +
    (styled ? ' · ' + styled + ' character description' + (styled === 1 ? '' : 's') + ' applied' : ''), 'ok');
  prefetchVoices(scenes);
}

/* every GLB model id the given scenes will need (for ensureModels) */
function modelsUsedBy(scenes) {
  const ids = new Set();
  (scenes || []).forEach((sc) => (sc.chars || []).forEach((ci) => {
    const ch = getChar(ci.charId);
    if (ch) { try { ids.add(resolveModel(defaultParams(ch.params))); } catch (e) {} }
  }));
  return Array.from(ids);
}

/* Phase pre-5 · deterministic BACKGROUND-CROWD plan for one scene.
   The same seed always yields the same extras (stable across
   reloads): varied age/gender categories, category costumes, skin
   tones and hair colours, placed on a jittered ring around the
   cast centroid, facing the action. */
function extraPlan(scene) {
  const n = Math.min(12, scene.extrasCount | 0);
  if (!n) return [];
  let s = ((scene.extrasSeed || 7) ^ 0x9e3779b9) >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const femStyles = ['long', 'bun', 'ponytail', 'curly'];
  const mascStyles = ['short', 'spiky', 'curly'];
  const chars = scene.chars || [];
  let cx = 0, cz = 0;
  chars.forEach(c => { cx += c.x || 0; cz += c.z || 0; });
  if (chars.length) { cx /= chars.length; cz /= chars.length; }
  const out = [];
  for (let i = 0; i < n; i++) {
    const fem = rnd() < 0.5;
    const band = rnd();
    let cat;
    if (band < 0.12) cat = fem ? 'femaleChild' : 'maleChild';
    else if (band < 0.30) cat = fem ? 'femaleTeen' : 'maleTeen';
    else if (band < 0.85) cat = fem ? 'adultFemale' : 'adultMale';
    else cat = fem ? 'femaleSenior' : 'maleSenior';
    const pool = categoryModels(cat);
    const tone = SKIN_TONES[(rnd() * SKIN_TONES.length) | 0];
    const hairs = HAIR_COLORS.filter(h => h.id !== 'none');
    const hairC = hairs[(rnd() * hairs.length) | 0];
    const cts = costumesFor(cat);
    const ct = cts.length ? cts[(rnd() * cts.length) | 0] : null;
    const params = defaultParams({
      name: 'Crowd ' + (i + 1),
      category: cat, age: ageForCategory(cat),
      model: pool[(rnd() * pool.length) | 0] || (fem ? 'woman' : 'man'),
      skin: tone.id, skinTint: tone.hex,
      hairColor: hairC.id,
      hairStyle: fem ? femStyles[(rnd() * femStyles.length) | 0]
                     : mascStyles[(rnd() * mascStyles.length) | 0],
      hairPiece: 'auto', expression: 'neutral'
    });
    if (ct) applyCostumeToParams(params, ct, cat);   /* model + tint + accessories */
    const ang = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.9;
    const rad = 2.4 + rnd() * 1.4;
    const x = cx + Math.cos(ang) * rad;
    const z = cz + Math.sin(ang) * rad;
    out.push({
      params, x, z,
      yaw: (Math.atan2(cx - x, cz - z) * 180) / Math.PI + (rnd() - 0.5) * 70
    });
  }
  return out;
}

/* every model a scene needs — cast AND crowd — before we build */
function sceneModelIds(scene) {
  const ids = new Set(modelsUsedBy([scene]));
  extraPlan(scene).forEach((ex) => {
    try { ids.add(resolveModel(defaultParams(ex.params))); } catch (e) {}
  });
  return Array.from(ids);
}

/* Phase 4 completion — apply the script's character descriptions to
   the LIBRARY characters the cast map to (they own the look, so all
   scenes stay consistent). User-corrected desc fields survive via
   mergeCharacterDescs, except clothing the SCRIPT has changed. */
function applyScriptDescriptions(scenes, charDescs) {
  if (!charDescs || !charDescs.length) return 0;
  const byName = new Map();
  charDescs.forEach((d) => { if (d && d.name) byName.set(String(d.name).toLowerCase(), d); });
  const done = new Set();
  let n = 0;
  (scenes || []).forEach((sc) => (sc.chars || []).forEach((ci) => {
    const key = String(ci.name || '').toLowerCase();
    const d = byName.get(key);
    if (!d || done.has(ci.charId)) return;
    done.add(ci.charId);
    const ch = getChar(ci.charId);
    if (ch && applyCharDesc(ch, d)) n++;
  }));
  return n;
}

function applyCharDesc(ch, fresh) {
  const old = ch.desc || null;
  const merged = mergeDesc(fresh, old);
  ch.desc = merged;                   /* the description box always stays in sync */
  /* FIX 3: a character configured from an UPLOADED REFERENCE IMAGE
     keeps the look the user approved — a later script regeneration
     must not silently swap its skin/hair/clothes/actor. The script
     description is still stored above for display; only the 3D
     params stay locked to the reference. */
  if (ch.source === 'reference') return true;
  const p = ch.params;

  /* ---- drive the actual 3D params from the description ---- */
  if (merged.category) p.category = merged.category;
  if (merged.age) p.age = ageParamFor(merged.age);
  if (merged.skinTone) p.skin = merged.skinTone;
  if (merged.hairColor) p.hairColor = merged.hairColor;
  if (merged.hairstyle) p.hairStyle = merged.hairstyle;
  if (merged.bodyType) p.body = merged.bodyType;

  const info = merged.clothingInfo;
  /* Phase 5 · script → COSTUME: the description is matched against
     the category's costume catalog and the matching costume (model +
     garment colour + accessories) is worn. A costume the USER picked
     in the editor survives regeneration until the script itself
     changes the clothing line — the established look persists. */
  const scriptChanged = normV(fresh.clothing) !== normV(old && old.scriptClothing);
  if (scriptChanged && old && old.user) {
    /* the script wrote a new clothing line — the old costume lock
       belongs to the old look and is released with it */
    delete old.user.costume;
  }
  const locked = !!(old && old.user && old.user.costume);
  merged.scriptClothing = fresh.clothing || '';   /* baseline for the next run */
  if (info && info.outfit) {
    const catId = deriveCategory(p);
    const sug = suggestCostume(catId, info);
    if (sug && !locked) {
      applyCostumeToParams(p, sug, catId);
    } else if (!locked) {
      /* FIX: the script asks for an outfit the catalog has no costume
         for (e.g. an adult "t-shirt") — the previous costume id must
         not survive, or the editor would keep showing the old costume
         chip active on an actor that no longer wears it */
      p.costume = '';
      p.outfit = info.outfit;
      p.tint = info.color || null;
      p.model = 'auto';               /* the OUTFIT decides the actor */
      p.extras = (info.extras || []).slice();   /* the script's own accessories */
    }
    if (!locked) {
      if (info.colorWord && TOP_COLORS.some(t => t.id === info.colorWord)) {
        p.top = info.colorWord;       /* primitive-fallback shirt colour */
      }
      if (info.shoesWord && SHOE_COLORS.some(t => t.id === info.shoesWord)) {
        p.shoes = info.shoesWord;
      }
    }
  } else if (p.category && p.model && p.model !== 'auto' &&
             !categoryModels(p.category).includes(p.model)) {
    p.model = 'auto';                 /* actor belongs to another category */
  }
  /* the description may have changed WHO this character is (gender/age)
     — a voice picked for the OLD look must not survive it. Preview and
     the next generation re-pick from the new category pool. */
  if (ch.voice && !voiceFitsCategory(ch.voice, deriveCategory(p))) ch.voice = '';
  return true;
}

/* merge a FRESH script description with the stored one:
   • the script wins by default (it is the source of truth);
   • a field the USER corrected in the CHARACTER DESCRIPTION box
     (desc.user[k]) keeps standing while the script hasn't changed
     that field — but an EXPLICIT script clothing change always
     applies ("established look persists unless the script changes it") */
function normV(v) { return v == null ? '' : String(v).trim(); }
function mergeDesc(fresh, old) {
  const out = { ...fresh, user: (old && old.user) || {} };
  if (!old) { out.script = { ...fresh }; return out; }
  const sc = old.script || {};
  for (const k of Object.keys(out)) {
    if (k === 'name' || k === 'clothingInfo' || k === 'script' ||
        k === 'user' || k === 'scriptClothing') continue;
    if (!out.user[k]) continue;
    const changed = k === 'clothing'
      ? normV(fresh.clothing) !== normV(old.scriptClothing)
      : normV(fresh[k]) !== normV(sc[k]);
    if (changed) continue;            /* the script overrode it */
    const v = old[k];
    if (normV(v)) {
      out[k] = v;
      if (k === 'clothing' && old.clothingInfo) out.clothingInfo = old.clothingInfo;
    }
  }
  out.scriptClothing = normV(fresh.clothing);
  out.script = { ...fresh };
  return out;
}

async function prefetchVoices(scenes) {
  let ok = 0, fail = 0;
  await Promise.all(scenes.map(async (sc) => {
    const steps = sceneSteps(sc);
    let speech = 0;
    if (steps) {
      /* Phase 4: measure every AUDIBLE lead step (per-line voice+rate) */
      const items = [];
      steps.forEach((st) => {
        const u = utteranceFor(st, sc);
        if (u) items.push(u);
      });
      if (items.length) {
        for (const u of items) {
          try {
            const d = await ToonAudio.measureSpeak(u);
            if (d) { ok++; speech += d; } else fail++;
          } catch (e) { fail++; }
        }
        if (speech > 0) scaleSceneTiming(sc, speech);
        return;
      }
      if (steps.some(s => s.audio)) return;   /* Phase-4 scene: this mode speaks nothing */

      /* legacy Phase-3.5 scenes: spoken speaker steps as before */
      const legacy = steps.filter(s => s.speaker && (s.text || '').trim());
      for (const st of legacy) {
        const inst = (sc.chars || [])[st.charIndex >= 0 ? st.charIndex : 0];
        try {
          const d = await ToonAudio.measureVoice({ narration: st.text, voice: (inst && inst.voice) || VOICE_DEFAULT, voiceOn: true });
          if (d) { ok++; speech += d; } else fail++;
        } catch (e) { fail++; }
      }
      if (speech > 0) scaleSceneTiming(sc, speech);
      return;
    }
    /* legacy scenes: one narration per character as before */
    const lines = (sc.chars || []).filter(c => c.voiceOn && (c.narration || '').trim());
    if (!lines.length) return;
    for (const line of lines) {
      try {
        const d = await ToonAudio.measureVoice(line);
        if (d) { ok++; speech += d; } else fail++;
      } catch (e) { fail++; }
    }
    if (speech > 0) scaleSceneTiming(sc, speech);
  }));
  renderSceneList();
  updateTransport();
  save();
  if (ok) toast('Voice-over ready for ' + ok + ' line(s)' + (fail ? ' · ' + fail + ' failed' : ''), fail ? undefined : 'ok');
  else if (fail) toast('Voice service unreachable — scenes still work', 'err');
}

/* Phase 3.5 → 4 — rescale the step timeline so the measured speech fits:
   AUDIBLE steps stretch (stage directions and muted modes never do),
   everything after them shifts, and the scene duration grows to match. */
function scaleSceneTiming(sc, speechTotal) {
  const steps = sceneSteps(sc);
  if (!steps || !steps.length) {
    /* legacy: extend the scene like Phase 3 did */
    if (speechTotal + 1 > sceneDur(sc)) {
      sc.duration = Math.min(60, Math.ceil((speechTotal + 1.2) * 2) / 2);
    }
    return;
  }
  const audible = (s) => (s.audio ? stepAudible(s) : !!(s.speaker && (s.text || '').trim()));
  let spokenDur = 0;
  steps.forEach(s => { if (audible(s)) spokenDur += s.dur; });
  if (!spokenDur) return;
  const k = Math.max(1, speechTotal / (spokenDur * 0.95));   /* 5 % head-room */
  let acc = 0;
  steps.forEach((s) => {
    if (audible(s)) s.dur *= k;
    s.start = acc;
    acc += s.dur;
  });
  const need = Math.min(120, Math.ceil((acc + 0.4) * 2) / 2);
  if (need > sceneDur(sc)) {
    sc.duration = need;
    if (sc.spec && sc.spec.timing) sc.spec.timing.duration = acc;
    const dur = $('fSceneDur'); const val = $('durVal');
    if (dur && getScene(selSceneId) === sc) { dur.value = sc.duration; if (val) val.textContent = sc.duration + 's'; }
  }
}

/* ============================================================
   Phase 4 · REGENERATE ONE SCENE from the current script.
   Rebuilds the full storyboard (cheap, pure data) but swaps in
   ONLY scene i — every other scene keeps the user's edits.
   ============================================================ */
async function regenerateScene(i) {
  const text = ($('storyInput').value || '').trim();
  if (!text) { toast('The script box is empty — type a story first ✏️', 'err'); return; }
  if (!state.scenes[i]) return;
  const a = ensureAudioState();
  const cats = {};
  const libPrefs = {};
  state.characters.forEach((ch) => {
    if (!ch || !ch.name) return;
    const cat = deriveCategory(ch.params);
    cats[ch.name] = cat;
    /* a voice kept from another name/role (slot rename, script
       re-description) must not be re-offered to this character */
    if (ch.voice && voiceFitsCategory(ch.voice, cat)) libPrefs[ch.name] = ch.voice;
    else if (ch.voice) ch.voice = '';
  });
  const { parsed, sb, voicePlan, charDescs } = scriptToStoryboard(text, ToonSplit, {
    mode: a.mode, voices: VOICES, narratorVoice: a.narratorVoice || null,
    rate: a.rate, volume: a.volume,
    preferred: Object.assign({}, a.cast, libPrefs),
    categories: cats
  });
  if (!sb || !sb.beats[i]) {
    toast('The script has no scene ' + (i + 1) + ' anymore — use “Create 3D Scenes”', 'err');
    return;
  }
  const all = buildScenesFromStoryboard(sb, { characters: state.characters, mkId: uid });
  attachStepAudio(all, sb, 0);
  applyVoicePlan(all, voicePlan);
  applyScriptDescriptions(all, charDescs);
  warmVoiceCache([all[i]]);
  const fresh = all[i];
  fresh.id = state.scenes[i].id;                 /* keep the id → selection survives */
  state.scenes[i] = fresh;
  state.storyboard = sb;
  a.cast = Object.assign({}, a.cast, voicePlan.cast || {});
  a.bases = Object.assign({}, a.bases, voicePlan.bases || {});

  renderScriptPreview(parsed, a.mode);
  renderStoryboard(sb);
  renderSceneList();
  if (selSceneId === fresh.id) {
    await ensureModels(modelsUsedBy([fresh]));
    renderSceneEditor(); buildSceneView(fresh);
  }
  save();
  prefetchVoices([fresh]);
  toast('↻ Scene ' + (i + 1) + ' regenerated from the script — other scenes untouched', 'ok');
}

/* ============================================================
   EXPORT ASPECT RATIO — 16:9 / 9:16 / 1:1 / 4:5 / 4:3 / 3:2
   + custom W×H  (Phase 3 → Phase 3.5)
   The stage box and the export canvas are resized together, so
   what you see in the viewport is exactly what the MP4 records
   (drawImage gl → exportCanvas never stretches). Changing the
   ratio only re-fits the camera — scenes/characters are untouched.
   ============================================================ */
const ASPECTS = {
  '16:9': { r: 16 / 9, w: 1280, h: 720,  label: 'landscape' },
  '9:16': { r: 9 / 16, w: 720,  h: 1280, label: 'portrait'  },
  '1:1':  { r: 1,      w: 960,  h: 960,  label: 'square'    },
  '4:5':  { r: 4 / 5,  w: 864,  h: 1080, label: 'social'    },
  '4:3':  { r: 4 / 3,  w: 1024, h: 768,  label: 'classic'   },
  '3:2':  { r: 3 / 2,  w: 1152, h: 768,  label: 'photo'     }
};
/* resolved ratio for the CURRENT state (incl. custom W×H) */
function aspectInfo() {
  if (state.aspect === 'custom') {
    const w = clamp(Math.round((state.aspectCustom && state.aspectCustom.w) || 1024), 160, 2560);
    const h = clamp(Math.round((state.aspectCustom && state.aspectCustom.h) || 1024), 160, 2560);
    return { r: w / h, w, h, label: 'custom ' + w + '×' + h };
  }
  return ASPECTS[state.aspect] || ASPECTS['16:9'];
}
function applyAspect() {
  const a = aspectInfo();
  const wrap = document.querySelector('.stage-wrap');
  if (!wrap) return;
  const panel = wrap.parentElement;               /* .center-panel (definite height) */
  const cs = getComputedStyle(panel);
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const gap = parseFloat(cs.rowGap) || 12;
  /* siblings (player controls + music bar) reserve their own height */
  let others = 0, n = 0;
  [...panel.children].forEach(el => {
    if (el !== wrap) { others += el.offsetHeight; n++; }
  });
  const availW = panel.clientWidth - padX;
  const availH = Math.max(140, panel.clientHeight - padY - others - gap * n);
  let w = availW, h = w / a.r;
  if (h > availH) { h = availH; w = h * a.r; }    /* portrait/square: fit by height */
  wrap.style.minHeight = '0';                     /* ratio correctness wins */
  wrap.style.width = Math.round(w) + 'px';
  wrap.style.height = Math.round(h) + 'px';
  wrap.style.aspectRatio = 'auto';

  /* export canvas: exact output pixels for this ratio */
  const out = $('exportCanvas');
  if (out && (out.width !== a.w || out.height !== a.h)) { out.width = a.w; out.height = a.h; }

  /* export-modal preview box follows the SAME real ratio
     (Phase 3.5: was hard-clamped to 16:9/9:16 — 4:3, 3:2,
     4:5 and custom ratios were misrepresented before) */
  const root = document.documentElement;
  root.style.setProperty('--export-ratio', a.w + ' / ' + a.h);
  root.style.setProperty('--export-fit', String(a.r));

  document.querySelectorAll('.ratio-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.ratio === state.aspect));

  /* camera framing is aspect-aware — re-fit the current scene.
     The canvas box was just resized, so refresh camera.aspect NOW
     (the ResizeObserver fires a frame later — framing with a stale
     landscape aspect cropped everybody out of portrait shots) */
  if (hasTimeline(curScene())) {
    try { viewer.resize(); } catch (e) { /* viewer not ready yet */ }
    frameSceneCamera(curScene(), true);
  }
}
const curScene = () => getScene(selSceneId);
function setAspect(ratio) {
  if (exportMode) return;
  if (ratio === 'custom') {
    state.aspect = 'custom';
    applyAspect(); save();
    toast('📐 Custom ratio ' + aspectInfo().label, 'ok');
    const wi = $('customW'); if (wi) wi.focus();
    return;
  }
  if (!ASPECTS[ratio] || state.aspect === ratio) return;
  state.aspect = ratio;
  applyAspect();
  save();
  toast('📐 Export ratio ' + ratio + ' · ' + ASPECTS[ratio].label, 'ok');
}
function setCustomAspect(w, h) {
  if (exportMode) return;
  state.aspectCustom = {
    w: clamp(Math.round(w) || 1024, 160, 2560),
    h: clamp(Math.round(h) || 1024, 160, 2560)
  };
  state.aspect = 'custom';
  applyAspect(); save();
}

/* ============================================================
   EXPORT — record the 3D video → WebM → MP4
   ============================================================ */
function pickMime() {
  /* VP8 first: some browsers (incl. this environment) silently emit 0-byte
     recordings for VP9 at HD resolutions (1280x720) while VP8 records fine.
     VP8 has universal WebM support; VP9 stays as fallback. */
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm'
  ];
  return candidates.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || null;
}
function drawComposite() {
  const out = $('exportCanvas');
  const ctx = out.getContext('2d');
  const gl = $('gl');
  viewer.renderNow();
  ctx.fillStyle = '#14121f';
  ctx.fillRect(0, 0, out.width, out.height);
  try { ctx.drawImage(gl, 0, 0, out.width, out.height); } catch (e) {}
  if (state.subtitles) {
    const text = currentSubtitleText();
    if (text) {
      ctx.font = '600 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const maxW = out.width * 0.84;
      const words = text.split(' ');
      const lines = [];
      let line = '';
      words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
        else line = test;
      });
      if (line) lines.push(line);
      const shown = lines.slice(0, 3);
      const lh = 42;
      const boxH = shown.length * lh + 24;
      const y0 = out.height - boxH - 26;
      ctx.fillStyle = 'rgba(8,6,16,0.68)';
      const w = Math.min(maxW + 40, Math.max(...shown.map(l => ctx.measureText(l).width)) + 48);
      roundRect(ctx, out.width / 2 - w / 2, y0, w, boxH, 16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      shown.forEach((l, i) => ctx.fillText(l, out.width / 2, y0 + 34 + i * lh));
    }
  }
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function exportVideo() {
  if (!state.scenes.length) { toast('Create some scenes first 🎬', 'err'); return; }
  const T = totalDuration();
  if (!T) { toast('Your video has no duration yet', 'err'); return; }
  const mime = pickMime();
  if (!mime) { toast('This browser cannot record video', 'err'); return; }

  cancelExport = false;
  exportMode = true;
  /* Phase 3.6: exports always render at CINEMATIC quality (4096
     shadows + full pixel ratio) — the editing tier is only for
     editing; state.quality is restored when the export finishes */
  viewer.setQuality('cinematic');
  /* the recorder must capture the scenes view — the characters tab
     has its own preview loop that would freeze the timeline */
  if (tab !== 'scenes') setTab('scenes');
  const modal = $('exportModal');
  modal.classList.remove('hidden');
  $('exportTitle').textContent = 'Exporting your 3D video…';
  $('exportStatus').textContent = 'Preparing…';
  $('exportBar').style.width = '0%';
  $('btnDownload').classList.add('hidden');
  $('btnCancelExport').textContent = 'Cancel';

  const done = (msg) => {
    exportMode = false;
    $('exportStatus').textContent = msg;
    $('btnCancelExport').textContent = 'Close';
  };

  /* 1 — preload every voice (Phase 4: per-step utterances first) */
  $('exportStatus').textContent = 'Preparing voice-over…';
  $('exportBar').style.width = '3%';
  let voiceFails = 0;
  const exportUtts = [];
  state.scenes.forEach((s) => {
    const steps = sceneSteps(s);
    if (!steps) return;
    steps.forEach((st) => {
      const u = utteranceFor(st, s);
      if (u) exportUtts.push(u);
    });
  });
  if (exportUtts.length) {
    await ToonAudio.prepareUtterances(exportUtts)
      .catch(() => { voiceFails += exportUtts.length; });
  } else {
    await Promise.all(state.scenes.flatMap(s => (s.chars || [])
      .filter(c => c.voiceOn && (c.narration || '').trim())
      .map(c => ToonAudio.getVoice(c).catch(() => { voiceFails++; }))));
  }
  if (cancelExport) { viewer.setQuality(state.quality); exportMode = false; modal.classList.add('hidden'); return; }
  if (voiceFails) {
    $('exportStatus').textContent = voiceFails + ' voice(s) unavailable — continuing…';
    await new Promise(r => setTimeout(r, 600));
  }

  /* 2 — composite canvas + recorder */
  const out = $('exportCanvas');
  const compStream = out.captureStream(30);
  ToonAudio.resume();
  const ctx = ToonAudio.context;
  const audioDest = ctx.createMediaStreamDestination();
  ToonAudio.attachStream(audioDest);
  const track = audioDest.stream.getAudioTracks()[0];
  if (track) compStream.addTrack(track);

  let recorder;
  try {
    recorder = new MediaRecorder(compStream, { mimeType: mime, videoBitsPerSecond: 8000000 });
  } catch (e) {
    viewer.setQuality(state.quality);
    ToonAudio.detachStream(audioDest);
    done('Could not start recording: ' + e.message);
    return;
  }
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

  let rafRunning = true;
  /* render at native output resolution while recording (sharp 1:1 copy) */
  viewer.setExportBuffer(out.width, out.height);

  const finish = (cancelled) => {
    rafRunning = false;
    viewer.setQuality(state.quality);   /* back to the user's editing quality … */
    viewer.restoreBuffer();             /* … then resize the buffer to match */
    document.removeEventListener('visibilitychange', warnVisible);
    ToonAudio.detachStream(audioDest);
    try { compStream.getTracks().forEach(t => { if (t.kind === 'video') t.stop(); }); } catch (e) {}
    pausePlayback();
    exportMode = false;
    if (cancelled) modal.classList.add('hidden');
  };

  const warnVisible = () => {};
  $('btnCancelExport').onclick = () => {
    cancelExport = true;
    if (recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) {} }
  };

  const finished = new Promise((resolve) => {
    recorder.onstop = () => resolve(cancelExport ? 'cancelled' : 'recorded');
  });

  /* 3 — record in real time */
  $('exportStatus').textContent = 'Rendering… 0s of ' + Math.round(T) + 's';
  const raf = () => {
    if (cancelExport || !rafRunning) return;
    const pct = Math.min(88, (time / T) * 88);
    $('exportBar').style.width = pct + '%';
    $('exportStatus').textContent = 'Rendering… ' + Math.floor(time) + 's of ' + Math.round(T) + 's';
    drawComposite();
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);

  recorder.start(1000);
  seekPlayback(0);
  playPlayback();

  /* wait for the timeline to end (tick() pauses playback at the end) */
  await new Promise((resolve) => {
    const check = setInterval(() => {
      if (cancelExport || (!playing && time >= T - 0.1)) {
        clearInterval(check);
        setTimeout(resolve, 400); // let the last frames land
      }
    }, 120);
  });
  /* stop the progress overlay — conversion status takes over now */
  rafRunning = false;
  if (recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) {} }
  const result = await finished;

  if (result === 'cancelled') { finish(true); toast('Export cancelled', 'err'); return; }

  /* 4 — convert to MP4 on the server */
  $('exportBar').style.width = '92%';
  $('exportStatus').textContent = 'Converting to MP4 with ffmpeg…';
  const blob = new Blob(chunks, { type: 'video/webm' });
  try {
    const res = await fetch('/api/convert', {
      method: 'POST',
      headers: { 'Content-Type': 'video/webm' },
      body: blob
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const mp4 = await res.blob();
    const url = URL.createObjectURL(mp4);
    const a = $('btnDownload');
    a.href = url;
    a.download = 'we-edits-3d-video.mp4';
    a.classList.remove('hidden');
    a.onclick = () => { done('Downloaded as we-edits-3d-video.mp4'); };
    a.click();
    $('exportTitle').textContent = '✅ Your video is ready!';
    $('exportBar').style.width = '100%';
    done('Saved as we-edits-3d-video.mp4');
    toast('✅ MP4 exported!', 'ok');
  } catch (e) {
    /* fallback: keep the WebM */
    const url = URL.createObjectURL(blob);
    const a = $('btnDownload');
    a.href = url;
    a.download = 'we-edits-3d-video.webm';
    a.classList.remove('hidden');
    $('exportTitle').textContent = '⚠️ MP4 conversion failed';
    done('MP4 conversion failed — you can still download the WebM version.');
    toast('MP4 failed — WebM saved instead', 'err');
  } finally {
    finish(false);
  }
}

/* ============================================================
   JSON import / export (characters + whole project)
   ============================================================ */
function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function readJsonFile(input, cb) {
  const f = input.files && input.files[0];
  if (!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    try { cb(JSON.parse(fr.result)); }
    catch (e) { toast('That file is not valid JSON', 'err'); }
    input.value = '';
  };
  fr.readAsText(f);
}

/* ============================================================
   tabs & wiring
   ============================================================ */
function setTab(name) {
  tab = name;
  document.querySelectorAll('#mainTabs .tab').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === name));
  for (const t of ['characters', 'scenes', 'story']) {
    $('tab' + t[0].toUpperCase() + t.slice(1)).classList.toggle('hidden', t !== name);
    $('edit' + t[0].toUpperCase() + t.slice(1)).classList.toggle('hidden', t !== name);
  }
  pausePlayback();
  time = 0; curIdx = -1;
  updateTransport();

  if (name === 'characters') {
    showSelectedCharacter();
    renderCharEditor();
  } else if (name === 'scenes') {
    const s = getScene(selSceneId);
    buildSceneView(s || null);
    renderSceneEditor();
    $('stageBadge').textContent = s ? '🎬 ' + s.name : '🎬 No scene selected';
  } else {
    const s = getScene(selSceneId);
    if (s) buildSceneView(s);
    $('stageBadge').textContent = '📝 Script → 3D';
    renderCharList();
  }
  viewer.invalidate();
}

/* ============================================================
   theme — LIGHT / DARK, remembered across visits
   ============================================================ */
function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}
function applyTheme(t, persist) {
  document.documentElement.dataset.theme = t;
  const b = $('btnTheme');
  if (b) {
    /* FIX 2: the toggle is a LABELLED control (icon + word), not a
       bare emoji — you can see at a glance what mode you're in and
       that clicking it switches. */
    const ico = b.querySelector('.theme-ico');
    const txt = b.querySelector('.theme-txt');
    if (ico) ico.textContent = t === 'dark' ? '🌙' : '☀️';
    if (txt) txt.textContent = t === 'dark' ? 'Dark' : 'Light';
    else b.textContent = t === 'dark' ? '🌙 Dark' : '☀️ Light';
    b.title = t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    b.setAttribute('aria-label', 'Theme: ' + (t === 'dark' ? 'dark' : 'light') + '. ' + b.title);
    b.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
  }
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === 'dark' ? '#0c0c15' : '#f4f5fb';
  if (persist) { try { localStorage.setItem('we-edits-theme', t); } catch (e) {} }
}

function bindUI() {
  /* tabs */
  $('mainTabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (b) setTab(b.dataset.tab);
  });

  /* character library */
  $('btnNewChar').addEventListener('click', newChar);
  /* Phase 5: filter chips + card actions (select · enlarge · duplicate · delete) */
  const filters = $('charFilters');
  if (filters) filters.addEventListener('click', (e) => {
    const b = e.target.closest('.char-filter');
    if (!b) return;
    charFilter = b.dataset.cat || '';
    renderCharList();
  });
  $('charList').addEventListener('click', (e) => {
    const zoom = e.target.closest('[data-zoom]');
    if (zoom) {
      e.stopPropagation();
      openCharZoom(zoom.dataset.zoom);
      return;
    }
    const dup = e.target.closest('[data-dup]');
    if (dup) {
      e.stopPropagation();
      selCharId = dup.dataset.dup;
      duplicateChar();
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      selCharId = del.dataset.del;
      renderCharEditor(); showSelectedCharacter(); deleteChar();
      return;
    }
    const card = e.target.closest('.char-card');
    if (card) {
      selCharId = card.dataset.id;
      renderCharList(); renderCharEditor(); showSelectedCharacter();
    }
  });
  $('btnExportChars').addEventListener('click', () => {
    downloadJson({ type: 'toonforge3d-characters', version: 1, characters: state.characters },
      'we-edits-characters.json');
    toast('Characters exported ⬇', 'ok');
  });
  $('btnImportChars').addEventListener('click', () => $('fileImportChars').click());
  $('fileImportChars').addEventListener('change', (e) => readJsonFile(e.target, (data) => {
    const arr = Array.isArray(data) ? data : data.characters;
    if (!Array.isArray(arr)) { toast('No characters found in that file', 'err'); return; }
    let n = 0;
    arr.forEach(c => {
      if (!c || !c.params) return;
      state.characters.push({ id: uid(), name: c.name || 'Imported', params: defaultParams(c.params) });
      n++;
    });
    renderCharList(); save();
    toast('Imported ' + n + ' character(s) ⬆', 'ok');
  }));

  /* scenes */
  $('btnAddScene').addEventListener('click', addScene);
  $('btnNewProject').addEventListener('click', () => {
    if ((state.scenes.length || ($('storyInput').value || '').trim()) &&
        !confirm('Start a new project? This clears your scenes and script. Your character library is kept.')) return;
    pausePlayback();
    state.scenes = [];
    state.storyboard = null;
    state.story = '';
    $('storyInput').value = '';
    $('scriptPreview').hidden = true;
    $('storyboardPanel').classList.add('hidden');
    selSceneId = null; selInst = 0; curIdx = -1; time = 0;
    renderSceneList();
    renderSceneEditor();
    buildSceneView(null);
    updateTransport();
    setTab('story');
    save();
    toast('New project started 🗋 — your character library was kept', 'ok');
  });
  $('sceneList').addEventListener('click', (e) => {
    const card = e.target.closest('.scene-card');
    if (!card) return;
    const i = +card.dataset.i;
    if (e.target.closest('.q-play')) {
      selectScene(i);
      seekPlayback(startOf(i));
      playPlayback();
      return;
    }
    if (e.target.closest('.q-regen')) { regenerateScene(i); return; }
    if (e.target.closest('.q-del')) { deleteScene(card.dataset.id); return; }
    selectScene(i);
  });
  $('btnExportProject').addEventListener('click', () => {
    downloadJson({ type: 'toonforge3d-project', version: 1, ...state, story: $('storyInput').value },
      'we-edits-project.json');
    toast('Project exported ⬇', 'ok');
  });
  $('btnImportProject').addEventListener('click', () => $('fileImportProject').click());
  $('fileImportProject').addEventListener('change', (e) => readJsonFile(e.target, (data) => {
    if (!data || !Array.isArray(data.scenes)) { toast('Not a WE Edits project file', 'err'); return; }
    state = Object.assign(state, data);
    state.music = Object.assign({ ...DEFAULT_MUSIC }, data.music || {});
    if (!Array.isArray(state.characters)) state.characters = [];
    state.scenes.forEach(normalizeScene); /* old project files gain a scene spec */
    selCharId = state.characters.length ? state.characters[0].id : null;
    selSceneId = state.scenes.length ? state.scenes[0].id : null;
    selInst = 0; curIdx = -1; time = 0;
    if (data.story) $('storyInput').value = data.story;
    renderCharList(); renderSceneList();
    setTab('scenes');
    buildSceneView(getScene(selSceneId) || null);
    renderSceneEditor();
    save();
    toast('Project loaded ⬆', 'ok');
  }));

  /* story */
  $('btnGenerate').addEventListener('click', generate3D);

  /* theme toggle (light / dark, remembered) */
  applyTheme(currentTheme(), false);
  $('btnTheme').addEventListener('click', () =>
    applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true));

  /* script input tools: sample script + scene marker */
  $('btnExampleScript').addEventListener('click', () => {
    const el = $('storyInput');
    if (el.value.trim() && !confirm('Replace the current script with the example?')) return;
    el.value = EXAMPLE_SCRIPT;
    el.dispatchEvent(new Event('input'));
    el.focus();
    toast('Example script loaded — edit it or press ✨ Generate Animation', 'ok');
  });
  $('btnSceneBreak').addEventListener('click', () => {
    const el = $('storyInput');
    const n = (el.value.match(/^[ \t]*(scene|act|part|chapter)\s+\d+/gim) || []).length + 1;
    const pos = el.selectionStart != null ? el.selectionStart : el.value.length;
    const before = el.value.slice(0, pos);
    const lead = before.trim() ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const insert = lead + 'Scene ' + n + ': ';
    el.value = before + insert + el.value.slice(el.selectionEnd != null ? el.selectionEnd : pos);
    const np = before.length + insert.length;
    el.setSelectionRange(np, np);
    el.focus();
    el.dispatchEvent(new Event('input'));
  });

  /* ---- Phase 4: audio mode · narrator voice · speed · volume ---- */
  const a = ensureAudioState();
  const modeSel = $('audioModeSelect');
  if (modeSel) {
    modeSel.value = a.mode;
    modeSel.addEventListener('change', (e) => {
      a.mode = e.target.value;
      save();
      refreshScriptPreview();
      const m = AUDIO_MODES.find(x => x.id === a.mode);
      if (m) toast(m.emoji + ' ' + m.label + ' — ' + m.desc, 'ok');
      /* the audible set changed → re-measure so scene timing fits */
      if (state.scenes.length) prefetchVoices(state.scenes);
    });
  }
  const narrSel = $('narratorVoice');
  if (narrSel) {
    narrSel.addEventListener('change', (e) => {
      a.narratorVoice = e.target.value; save();
      if (state.scenes.length) prefetchVoices(state.scenes);
    });
  }
  /* Phase 4 completion: preview the narrator voice (with its base
     prosody) before choosing it */
  const narrPrev = $('btnNarrPrev');
  if (narrPrev) {
    narrPrev.addEventListener('click', async () => {
      const voice = a.narratorVoice || 'en-GB-SoniaNeural';
      const base = voiceBaseFor(voice);
      narrPrev.disabled = true;
      narrPrev.textContent = '…';
      ToonAudio.stopVoice();
      try {
        const d = await ToonAudio.speak({
          text: 'Once upon a time, in a land not far from here, a story began…',
          voice, rate: base.rate || 0, pitch: base.pitch || 0, volume: 100
        });
        if (ToonAudio.fallbackUsed) toast('Using browser voice (server voice unavailable)', 'err');
        else if (d) toast('Narrator: ' + voice + ' · ' + d.toFixed(1) + 's', 'ok');
        else toast('Voice service unreachable — check the server', 'err');
      } finally {
        narrPrev.disabled = false;
        narrPrev.textContent = '🔊';
      }
    });
  }
  const rateEl = $('voiceRate');
  if (rateEl) {
    rateEl.value = a.rate;
    $('voiceRateLbl').textContent = (100 + (+a.rate || 0)) + '%';
    rateEl.addEventListener('input', (e) => {
      a.rate = +e.target.value;
      $('voiceRateLbl').textContent = (100 + a.rate) + '%';
      save();
    });
  }
  const volEl = $('voiceVolume');
  if (volEl) {
    volEl.value = a.volume;
    $('voiceVolumeLbl').textContent = a.volume + '%';
    volEl.addEventListener('input', (e) => {
      a.volume = +e.target.value;
      $('voiceVolumeLbl').textContent = a.volume + '%';
      save();
    });
  }
  /* live spoken-vs-animation preview while typing (+ autosave the draft) */
  let previewTimer = null;
  const storyEl = $('storyInput');
  if (storyEl) storyEl.addEventListener('input', () => {
    save();                      /* debounce 350 ms — the draft survives a reload */
    clearTimeout(previewTimer);
    previewTimer = setTimeout(refreshScriptPreview, 450);
  });

  /* transport */
  $('btnPlay').addEventListener('click', () => (playing ? pausePlayback() : playPlayback()));
  $('btnPrev').addEventListener('click', () => seekPlayback(startOf(sceneAt(time).index - 1)));
  $('btnNext').addEventListener('click', () => {
    const { index } = sceneAt(time);
    seekPlayback(index < state.scenes.length - 1 ? startOf(index + 1) : totalDuration());
  });
  $('btnRestart').addEventListener('click', () => { seekPlayback(0); if (tab === 'characters') showSelectedCharacter(); });
  $('btnPreviewAll').addEventListener('click', () => {
    if (!state.scenes.length) { toast('Create some scenes first 🎬', 'err'); return; }
    setTab('scenes');
    seekPlayback(0);
    playPlayback();
  });
  $('btnExport').addEventListener('click', exportVideo);
  /* Phase 3: aspect-ratio selector + keep the stage fitted on resize */
  $('ratioPick').addEventListener('click', (e) => {
    const b = e.target.closest('.ratio-btn'); if (!b) return;
    setAspect(b.dataset.ratio);
  });
  /* Phase 3.5: custom W×H ratio inputs */
  const applyCustom = () => {
    const wi = $('customW'), hi = $('customH');
    if (!wi || !hi) return;
    setCustomAspect(+wi.value, +hi.value);
  };
  ['customW', 'customH'].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener('change', applyCustom);
  });
  /* Phase 3.6: four render quality tiers (8 GB RAM friendly) */
  const qSel = $('qualitySelect');
  if (qSel) qSel.addEventListener('change', (e) => {
    const TIERS = ['draft', 'standard', 'high', 'cinematic'];
    state.quality = TIERS.includes(e.target.value) ? e.target.value : 'standard';
    viewer.setQuality(state.quality);
    save();
    const msg = {
      draft:     '🛝 Draft quality — lightest editing',
      standard:  '⚡ Standard quality — smooth editing',
      high:      '✨ High quality — crisp shadows (heavier on RAM)',
      cinematic: '🎬 Cinematic quality — 4096 shadows (heaviest)'
    };
    toast(msg[state.quality], 'ok');
  });
  window.addEventListener('resize', () => { if (!exportMode) applyAspect(); });
  /* Phase 3: clicking a storyboard beat previews that beat's 3D scene */
  $('storyboardPanel').addEventListener('click', (e) => {
    const b = e.target.closest('.sb-beat'); if (!b) return;
    const i = +b.dataset.i;
    if (!state.scenes[i]) return;
    selSceneId = state.scenes[i].id;
    selInst = 0;
    seekPlayback(startOf(i));        /* enterScene → build env + lighting + actors */
    renderSceneList();
    document.querySelectorAll('.sb-beat').forEach(x => x.classList.toggle('active', x === b));
  });

  /* scrubber */
  let dragging = false;
  const seekAt = (e) => {
    const r = $('scrubber').getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    seekPlayback((clamp(x / r.width, 0, 1)) * totalDuration());
  };
  $('scrubber').addEventListener('mousedown', (e) => { dragging = true; seekAt(e); });
  window.addEventListener('mousemove', (e) => { if (dragging) seekAt(e); });
  window.addEventListener('mouseup', () => { dragging = false; });
  $('scrubber').addEventListener('touchstart', (e) => { dragging = true; seekAt(e); }, { passive: true });
  $('scrubber').addEventListener('touchmove', (e) => { if (dragging) seekAt(e); }, { passive: true });
  $('scrubber').addEventListener('touchend', () => { dragging = false; });

  /* music + subtitles */
  $('musicSelect').addEventListener('change', (e) => { state.music.track = e.target.value; ToonAudio.setTrack(e.target.value); save(); });
  $('musicVolume').addEventListener('input', (e) => { state.music.volume = +e.target.value / 100; ToonAudio.setVolume(state.music.volume); save(); });
  $('musicOn').addEventListener('change', (e) => { state.music.on = e.target.checked; ToonAudio.setOn(e.target.checked); save(); });
  $('subsOn').addEventListener('change', (e) => { state.subtitles = e.target.checked; save(); });

  /* keyboard */
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.code === 'Space') { e.preventDefault(); playing ? pausePlayback() : playPlayback(); }
    else if (e.key === 'ArrowLeft') seekPlayback(startOf(sceneAt(time).index - 1));
    else if (e.key === 'ArrowRight') {
      const { index } = sceneAt(time);
      seekPlayback(index < state.scenes.length - 1 ? startOf(index + 1) : totalDuration());
    }
  });

  /* export modal close */
  $('btnCancelExport').addEventListener('click', () => {
    if ($('btnCancelExport').textContent === 'Close') {
      $('exportModal').classList.add('hidden');
      $('btnCancelExport').textContent = 'Cancel';
    }
  });
}

/* ============================================================
   init
   ============================================================ */
function init() {
  load();

  /* Phase 3: fit the stage to the saved export ratio (16:9 default) */
  applyAspect();
  requestAnimationFrame(applyAspect);   /* re-fit once after first paint */
  if (state.storyboard) renderStoryboard(state.storyboard);

  /* restore UI control values from state */
  $('musicSelect').value = state.music.track;
  $('musicVolume').value = Math.round(state.music.volume * 100);
  $('musicOn').checked = state.music.on !== false;
  $('subsOn').checked = state.subtitles !== false;
  /* Phase 3.6: quality + custom ratio controls (migrate legacy values) */
  const qSel = $('qualitySelect');
  if (qSel) {
    if (state.quality === 'preview') state.quality = 'standard';
    else if (state.quality === 'final') state.quality = 'high';
    if (!['draft', 'standard', 'high', 'cinematic'].includes(state.quality)) state.quality = 'standard';
    qSel.value = state.quality;
    viewer.setQuality(state.quality);
  }
  const cw = $('customW'), chh = $('customH');
  if (cw && state.aspectCustom) cw.value = state.aspectCustom.w;
  if (chh && state.aspectCustom) chh.value = state.aspectCustom.h;

  bindUI();

  /* script input: reflect the restored draft immediately */
  const saveInd = $('scriptSaved');
  if (saveInd) {
    const hasDraft = ($('storyInput').value || '').trim().length > 0;
    saveInd.textContent = hasDraft ? 'Saved ✓' : 'Auto-saved';
    if (hasDraft) saveInd.classList.add('saved');
  }

  /* Cinematic 3D: load the high-detail GLB actors in the
     background — INCLUDING every model this saved project uses
     (Fix 1: scenes previously built primitive stand-ins forever
     when a lazy model had never been requested on that path).
     Until files arrive the stage shows a loading badge; a failed
     file surfaces as a real error with Retry, never a fake. */
  preloadGLBCharacters().then(() =>
    ensureModels(modelsUsedBy(state.scenes))
  ).then(() => {
    try {
      if (tab === 'characters' && charActor && !charActor.rig._glb) showSelectedCharacter();
      else if (tab === 'scenes' && sceneActors.some(a => !a.actor.rig._glb)) buildSceneView(curScene());
    } catch (e) { console.warn('[GLB] stage refresh failed', e); }
  });

  /* voices list for the narration dropdown + Phase 4 narrator voice */
  fetch('/api/voices').then(r => r.json()).then(v => {
    if (Array.isArray(v) && v.length) {
      VOICES = v;
      fillNarratorVoices();
      if (tab === 'scenes') renderSceneEditor();
      refreshScriptPreview();
    }
  }).catch(() => {});

  renderCharList();
  renderCharEditor();
  renderSceneList();
  updateTransport();
  setTab('story');               /* the studio opens on SCRIPT INPUT */
  refreshScriptPreview();          /* Phase 4: restore spoken/animation preview */
  $('stageEmpty').classList.add('hidden');

  /* keep music settings in sync with the audio module */
  ToonAudio.setTrack(state.music.track);
  ToonAudio.setVolume(state.music.volume);
  ToonAudio.setOn(state.music.on !== false);

  /* debug/test handle (harmless in normal use) */
  window.__toon3d = {
    viewer,
    getState: () => state,
    getSel: () => ({ tab, selCharId, selSceneId, selInst, playing, time, curIdx }),
    getCharActor: () => charActor,
    getPreview: () => previewAnim,
    getSceneActors: () => sceneActors,
    buildCharacter, applyAnimation,
    /* Phase 3.5 test hooks */
    specOf: (sc) => (sc || curScene() || {}).spec || null,
    sceneSteps, hasTimeline, scenePathActors,
    frameSceneCamera: (sc, instant) => frameSceneCamera(sc || curScene(), instant),
    poseAt: (t, tl) => { const sc = curScene(); if (sc) poseActors(sc, t, tl !== false); },
    aspectInfo, setAspect, setCustomAspect,
    currentSubtitleText,
    /* Phase 4 test hook — current lip-sync drive (0…1) from the voice bus */
    lip: () => (ToonAudio.lipLevel ? ToonAudio.lipLevel() : 0),
    /* ---- Phase 4 completion test hooks ---- */
    audioState: () => ensureAudioState(),
    deriveCategory, voiceTagFor, modelsUsedBy,
    utteranceFor, stepAudible, speakerIdxOf, kindAudibleNow,
    generate: () => generate3D(),
    regen: (i) => regenerateScene(i),
    selectScene: (i) => selectScene(i),
    casting: {
      CHAR_CATEGORIES, VOICE_POOLS, NARRATOR_VOICES, poolEntryFor,
      parseClothing, parseCharacterDescriptions, parseSceneDescriptions,
      pickModelFor, outfitModelFor, categoryModels
    },
    /* ---- Phase 5 test hooks — library redesign + costumes ---- */
    costumes: COSTUMES,
    costumesFor, costumeById, suggestCostume,
    applyCharDesc, applyScriptDescriptions,
    renderCharList, renderCharEditor,
    openCharZoom, closeCharZoom,
    shots: () => (window.__charPreview ? window.__charPreview.cache.size : -1),
    saveNow: save
  };
}

init();
