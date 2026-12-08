/* ============================================================
   phase4.js — PHASE 4 · SCRIPT → STORYBOARD BRIDGE
   ------------------------------------------------------------
   Connects the screenplay parser (scriptParser.js) to the
   existing scene pipeline (storyboard.js) WITHOUT rebuilding it:

     full screenplay
        │ parseScript()            → scenes/tokens with `spoken`
        │ scriptToStoryboard()     → STORYBOARD v1 beats whose
        │                            steps come FROM THE TOKENS
        ▼
     buildScenesFromStoryboard()    → SCENE SPEC v1 (unchanged)
        │ attachStepAudio()        → every step carries its audio
        │                            metadata (spoken vs direction)
        ▼
     playback / prefetch / export   read step.audio only

   Invariants (the whole point of Phase 4):
     • a stage-direction token can NEVER produce audible audio —
       its groups get audio.kind = 'direction' and no text;
     • only tokens with spoken === true ever reach the voice plan;
     • speaker attribution comes from the parser (NAME: lines,
       quoted attribution), not from guesswork;
     • every character keeps one voice for the whole story.
   ============================================================ */
import { parseScript } from './scriptParser.js?v=14';
import {
  buildStepGroups, guessExpression, guessMood, guessTimeOfDay, guessProps,
  guessAction, mapEnv, extractNames, guessCameraFor, guessMovementFor,
  SCHEMA_STORYBOARD
} from './storyboard.js?v=14';
import { modeFilter, kindAudible, assignVoices, estimateDuration } from './audioModes.js?v=14';
/* Phase 4 completion: script-described characters & scenes */
import {
  parseCharacterDescriptions, parseSceneDescriptions
} from './casting.js?v=14';
import { ENVIRONMENTS } from './environments.js';

/* ------------------------------------------------------------
   direction intent → rig animation id (see scriptParser intents)
   ------------------------------------------------------------ */
const INTENT_ACTION = {
  enter: 'walk', exit: 'walk', approach: 'walk', walk: 'walk', run: 'run',
  sit: 'sitdown', stand: 'standup',
  turn: 'turn', look: 'look', nod: 'nod', shakeHead: 'shrug', wave: 'wave',
  gesture: 'gesture', pickup: 'pickup', putDown: 'gesture', give: 'handover',
  holdHands: 'handover', hug: 'gesture',
  sigh: 'talk', laugh: 'laugh', cry: 'cry', gasp: 'surprise',
  smile: 'idle', emote: 'idle', camera: 'idle'
};

/* words that must never be treated as a cast member */
const NOT_CAST = /^(camera|stage|direction|directions|scene|sound|sounds|music|light|lights|sfx|action|beat|narrator|voiceover|voice-over|vo|note|notes|animation|transition|prop|the|[a-z])$/i;

/* ------------------------------------------------------------
   CAMERA: "CAMERA: slow push-in on John" → shot / movement
   ------------------------------------------------------------ */
function cameraFromDirection(text) {
  const t = String(text || '').toLowerCase();
  let shot = null, movement = null;
  if (/close[- ]?up/.test(t)) shot = 'closeup';
  else if (/over[- ]?the[- ]?shoulder/.test(t)) shot = 'ots';
  else if (/two[- ]?shot/.test(t)) shot = 'twoshot';
  else if (/\bwide\b|establishing|pull[- ]?back/.test(t)) shot = 'wide';
  else if (/profile|side shot|\bside\b/.test(t)) shot = 'side';
  if (/push[- ]?in|dolly in|slowly in/.test(t)) movement = 'dollyin';
  else if (/pull[- ]?back|dolly out|zoom out/.test(t)) movement = 'dollyout';
  else if (/\bpan\b|pans /.test(t)) movement = 'pan';
  else if (/track|follow|trailing/.test(t)) movement = 'track';
  else if (/arc|orbit|around/.test(t)) movement = 'arc';
  return { shot, movement };
}

/* strip a leading "NAME: " so the voice engine never reads it */
export function stripNamePrefix(text, names) {
  const t = String(text || '');
  const m = t.match(/^\s*([A-ZÀ-Þ][\w'\- ]{0,26}?)\s*:\s*([\s\S]*)$/);
  if (!m) return t.trim();
  const head = m[1].trim();
  const hit = (names || []).some(n => String(n).toLowerCase() === head.toLowerCase());
  return (hit && m[2].trim() ? m[2] : t).trim();
}

/* ============================================================
   scriptToStoryboard — the Phase-4 replacement for the
   splitter-driven path. One beat per parsed scene, and every
   beat's step groups come straight from that scene's tokens.
   ============================================================ */
export function scriptToStoryboard(text, splitter, opts = {}) {
  const mode = opts.mode || 'combined';
  const keep = modeFilter(mode);
  const parsed = parseScript(text);
  if (!parsed || !parsed.scenes.length) return { parsed, sb: null, voicePlan: null };

  /* ---- stable cast + voices (one voice per name, whole story) ----
     Phase 4 completion: the script's own character descriptions
     ("David, a 35-year-old man wearing a navy-blue suit…") decide
     each speaker's CATEGORY, so voices are age- and gender-matched;
     library-provided categories fill the rest. */
  const storyNames = [];
  (parsed.speakers || []).forEach((s) => {
    if (s && s !== 'Narrator' && !storyNames.includes(s) && !NOT_CAST.test(s)) storyNames.push(s);
  });
  /* names mentioned only INSIDE a quote ("… dear. Breakfast is
     ready.") are speech, not new cast members — and neither are the
     words of a SCENE HEADER ("Scene 1: Corner Cafe" → not "Cafe") */
  const nameScan = text
    .replace(/^\s*(?:scene|sc[eè]ne|act|part|chapter)\s*(?:[0-9]+|[ivxlcdm]+)?\s*[:.\-–—].*$/gim, ' ')
    .replace(/^\s*(?:int|ext|int\.\s*ext|est)[.\s].*$/gim, ' ')
    .replace(/"[^"\n]*"|\u201C[^\u201D\n]*\u201D/g, ' ');
  extractNames(nameScan).forEach((n) => {
    if (n && !storyNames.includes(n) && !NOT_CAST.test(n)) storyNames.push(n);
  });

  const charDescs = parseCharacterDescriptions(text, parsed);
  const sceneDescs = parseSceneDescriptions(text);
  const descCats = {};
  charDescs.forEach((d) => { if (d.category) descCats[d.name] = d.category; });

  const voicePlan = assignVoices(storyNames, {
    voices: opts.voices || [],
    narratorVoice: opts.narratorVoice || null,
    preferred: opts.preferred || {},
    categories: Object.assign({}, opts.categories || {}, descCats)
  });

  /* ---- beats ---- */
  const beats = [];
  let prevCast = [];

  parsed.scenes.forEach((psc, i) => {
    /* -- who is on stage in this scene -- */
    const namesHere = [];
    psc.tokens.forEach((t) => {
      if (t.kind === 'blank') return;
      if (t.kind === 'dialogue' || t.kind === 'direction') {
        if (t.speaker && !NOT_CAST.test(t.speaker) && !namesHere.includes(t.speaker)) namesHere.push(t.speaker);
      }
    });
    const locText = [psc.location].concat(
      psc.tokens.filter(t => t.kind !== 'blank').map(t => t.text)
    ).filter(Boolean).join(' ');
    const plural = /\b(they|them|both|friends|together|two|group|couple|everyone|all)\b/i.test(locText);

    let cast;
    if (namesHere.length) {
      const overlap = namesHere.some(n => prevCast.some(p => p.name === n));
      if (i > 0 && overlap) {
        const merged = namesHere.map(n => ({ name: n, role: 'hero' }));
        prevCast.forEach(p => { if (p.name && !merged.some(m => m.name === p.name)) merged.push(p); });
        cast = merged.slice(0, 4);
      } else {
        cast = namesHere.slice(0, 4).map(n => ({ name: n, role: 'hero' }));
      }
    } else if (prevCast.length) {
      cast = prevCast.slice(0, 4);
    } else {
      const here = extractNames(locText);
      const pick = (here.length ? here : storyNames).slice(0, plural ? 2 : 1);
      cast = pick.length ? pick.map(n => ({ name: n, role: 'hero' }))
                         : [{ name: null, role: plural ? 'boy' : 'hero' }];
      if (plural && pick.length === 1) cast.push({ name: null, role: 'girl' });
    }
    const castNames = cast.map(c => c.name).filter(Boolean);
    prevCast = cast;

    /* -- groups: ONE walk over the scene's tokens, in order -- */
    const groups = [];
    let lastActor = castNames[0] || null;
    let camShot = null, camMove = null;
    let audioEst = 0;

    psc.tokens.forEach((tk) => {
      if (tk.kind === 'blank') return;
      const seed = i * 7;

      /* ---- stage direction → animation ONLY, never spoken ---- */
      if (tk.kind === 'direction') {
        if (tk.intent && tk.intent.action === 'camera') {
          const c = cameraFromDirection(tk.text);
          if (c.shot) camShot = c.shot;
          if (c.movement) camMove = c.movement;
          return;                                   /* no actor step for pure camera notes */
        }
        const dg = buildStepGroups(tk.text, castNames, splitter, seed);
        const src = dg.length ? dg : [{
          text: tk.text, speaker: null, doer: null, expression: guessExpression(tk.text, i),
          subs: [{ action: 'idle', enter: false, doer: null }]
        }];
        src.forEach((g) => {
          let subs = g.subs && g.subs.length
            ? g.subs.map(s => ({ ...s }))
            : [{ action: 'idle', enter: false, doer: null }];
          /* scanActions found nothing useful → fall back to the parser's intent */
          const lone = subs.length === 1 && (subs[0].action === 'idle' || subs[0].action === 'talk');
          const ia = tk.intent && tk.intent.action;
          if (lone && ia && INTENT_ACTION[ia]) {
            subs = [{ action: INTENT_ACTION[ia], enter: ia === 'enter', doer: subs[0].doer || null }];
          }
          /* "walks into…" → character enters from off-stage */
          if (ia === 'enter' && subs.length) subs[0].enter = true;
          subs.forEach((s) => { if (!s.doer) s.doer = g.doer || tk.speaker || lastActor; });
          groups.push({
            text: '',                                 /* ★ never subtitled as speech */
            speaker: g.speaker || null,               /* keeps gaze/listen behaviour */
            dirText: g.text || tk.text,               /* shown in the steps editor */
            doer: g.doer || tk.speaker || lastActor,
            expression: tk.emotion || g.expression,
            subs,
            audio: { kind: 'direction' }
          });
        });
        if (tk.speaker) lastActor = tk.speaker;
        return;
      }

      /* ---- spoken token: dialogue or narration ---- */
      const isNarr = tk.kind === 'narration';
      if (keep(tk)) {
        const dRate = (tk.delivery && tk.delivery.rate) || 0;
        audioEst += estimateDuration(tk.text, dRate + (opts.rate || 0));
      }
      const source = isNarr ? tk.text
        : ((tk.speaker || 'SOMEONE') + ': ' + tk.text);
      const sg = buildStepGroups(source, castNames, splitter, seed);
      const use = sg.length ? sg : [{
        text: tk.text, speaker: isNarr ? null : tk.speaker, doer: null,
        expression: guessExpression(tk.text, i),
        subs: [{ action: isNarr ? 'idle' : 'talk', enter: false, doer: tk.speaker || null }]
      }];
      use.forEach((g) => {
        const d = tk.delivery || {};
        const spokenText = stripNamePrefix(g.text, castNames);
        groups.push({
          text: spokenText,                           /* subtitle — NAME: label stripped */
          speaker: isNarr ? null : (g.speaker || tk.speaker || null),
          doer: g.doer,
          expression: tk.emotion || g.expression,
          subs: g.subs && g.subs.length ? g.subs : [{ action: 'idle', enter: false, doer: null }],
          audio: {
            kind: isNarr ? 'narration' : 'dialogue',
            text: spokenText,
            speakerName: isNarr ? 'Narrator' : (g.speaker || tk.speaker || null),
            dRate: d.rate || 0,
            dPitch: d.pitch || 0,
            dVol: d.vol || 0,
            emotion: tk.emotion || null
          }
        });
      });
      if (!isNarr && tk.speaker) lastActor = tk.speaker;
    });

    if (!groups.length) {
      groups.push({
        text: '', speaker: null, doer: castNames[0] || null, expression: 'neutral',
        subs: [{ action: 'idle', enter: false, doer: castNames[0] || null }],
        audio: { kind: 'direction' }
      });
    }

    /* -- beat metadata -- */
    const bg = (splitter && splitter.pickBackground)
      ? splitter.pickBackground(locText, i)
      : 'meadow';
    const camera = camShot || guessCameraFor(groups, cast.length, i);
    const movement = camMove || guessMovementFor(groups, camera, i);
    const spokenLine = psc.tokens
      .filter(t => t.kind !== 'blank' && t.spoken && keep(t))
      .map(t => t.text).join(' ');
    const firstSub = groups.find(g => g.subs && g.subs.length);

    beats.push({
      index: i,
      heading: psc.title || ('Scene ' + (i + 1)),
      narration: spokenLine,
      subtitle: spokenLine,
      setting: bg,
      environment: mapEnv(bg, i),
      mood: guessMood(locText),
      timeOfDay: guessTimeOfDay(locText),
      action: (firstSub && firstSub.subs[0] && firstSub.subs[0].action) || guessAction(locText, i),
      expression: (firstSub && firstSub.expression) || guessExpression(locText, i),
      camera, movement,
      props: guessProps(locText),
      cast,
      steps: groups,
      timing: {
        duration: Math.max(2, Math.ceil((audioEst + groups.length * 1.2 + 0.8) * 2) / 2)
      },
      audio: { voice: null, voiceOn: mode !== 'silent' }
    });
  });

  /* Phase 4 completion: the script's SCENE DESCRIPTIONS override the
     guessed environment / time-of-day / camera / props of each beat,
     so "a dim office at night with a desk and a lamp" renders that —
     not a generic background. The parsed block rides along on the
     beat (b.sceneDesc) for the SCENE DESCRIPTION review section. */
  const ENV_IDS = new Set(ENVIRONMENTS.map(e => e.id));
  sceneDescs.forEach((sd, i) => {
    const b = beats[i];
    if (!b || !sd) return;
    if (sd.environment && ENV_IDS.has(sd.environment)) b.environment = sd.environment;
    if (sd.timeOfDay) b.timeOfDay = sd.timeOfDay;
    if (sd.camera) b.camera = sd.camera;
    if (sd.movement) b.movement = sd.movement;
    if (sd.mood) b.mood = sd.mood;
    if (sd.props && sd.props.length) {
      const seen = new Set(b.props || []);
      sd.props.forEach((p) => seen.add(p));
      b.props = Array.from(seen);
    }
    b.sceneDesc = sd;
  });

  const sb = {
    schema: SCHEMA_STORYBOARD,
    title: (String(text || '').split('\n').find(l => l.trim()) || 'My Story')
      .replace(/^#+\s*/, '').replace(/^scene\s*\d+\s*[:\-]\s*/i, '').trim().slice(0, 60) || 'My Story',
    names: storyNames,
    beats
  };
  return { parsed, sb, voicePlan, charDescs, sceneDescs };
}

/* ============================================================
   attachStepAudio — copy each beat group's audio metadata onto
   the flattened spec steps (1:1 walk; flatten preserves order).
   Steps of a direction group get kind 'direction' → never voiced.
   ============================================================ */
export function attachStepAudio(scenes, sb, offset = 0) {
  scenes.forEach((sc, j) => {
    const b = sb && sb.beats ? sb.beats[j + offset] : null;
    if (!b || !sc.spec || !Array.isArray(sc.spec.steps)) return;
    const groups = b.steps || [];
    const steps = sc.spec.steps;
    let si = 0;
    groups.forEach((g) => {
      const n = (g.subs && g.subs.length) || 1;
      for (let s = 0; s < n && si < steps.length; s++, si++) {
        const st = steps[si];
        st.dirText = g.dirText || undefined;
        if (g.audio) {
          st.audio = g.audio;
          if (s === 0) st.audioLead = true;
        }
      }
      /* defensive: skip nothing if counts drifted (never should) */
      if (si >= steps.length) return;
    });
  });
}

/* characters keep the exact voice their name was assigned */
export function applyVoicePlan(scenes, voicePlan) {
  if (!voicePlan || !voicePlan.cast) return;
  scenes.forEach(sc => (sc.chars || []).forEach((c) => {
    if (c.name && voicePlan.cast[c.name]) c.voice = voicePlan.cast[c.name];
  }));
}

/* ============================================================
   renderScriptPreview — 🔊 spoken vs 🎬 animation-only preview
   of the current script, honouring the selected audio mode.
   ============================================================ */
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&' + 'amp;')
  .replace(/</g, '&' + 'lt;')
  .replace(/>/g, '&' + 'gt;');

const KIND_LABEL = {
  dialogue: 'dialogue', narration: 'narration', direction: 'animation only'
};
const KIND_ICON = {
  dialogue: '💬', narration: '🎙️', direction: '🎬'
};

export function renderScriptPreview(parsed, mode) {
  const box = document.getElementById('scriptPreview');
  const list = document.getElementById('spList');
  const count = document.getElementById('spCount');
  if (!box || !list) return;
  if (!parsed || !parsed.scenes || !parsed.scenes.length) { box.hidden = true; return; }
  box.hidden = false;

  const keep = modeFilter(mode || 'combined');
  let spoken = 0, muted = 0, dirs = 0;
  const rows = [];

  parsed.scenes.forEach((sc, i) => {
    const toks = sc.tokens.filter(t => t.kind !== 'blank');
    if (!toks.length) return;
    rows.push('<div class="sp-scene">🎬 ' + esc(sc.title || ('Scene ' + (i + 1))) + '</div>');
    toks.forEach((t) => {
      if (t.kind === 'direction') {
        dirs++;
        rows.push(
          '<div class="sp-item direct" title="Stage direction — drives the animation, never spoken">' +
          '<span class="kind">🎬 animation only</span>' +
          (t.speaker ? '<span class="who">' + esc(t.speaker) + ': </span>' : '') +
          esc(t.text || '(action)') + '</div>'
        );
        return;
      }
      const on = keep(t);
      if (on) spoken++; else muted++;
      const who = t.kind === 'dialogue' ? (t.speaker || '?') : 'Narrator';
      rows.push(
        '<div class="sp-item ' + (on ? 'spoken' : 'muted') + '" title="' +
        (on ? 'Will be spoken' : 'Not spoken in this audio mode') + '">' +
        '<span class="kind">' + (on ? '🔊 ' : '🔇 ') + KIND_ICON[t.kind] + ' ' + KIND_LABEL[t.kind] + '</span>' +
        '<span class="who">' + esc(who) + ': </span>' + esc(t.text || '') + '</div>'
      );
    });
  });

  if (count) {
    count.textContent =
      (mode === 'silent' ? '🔇 silent mode — 0 spoken' : spoken + ' spoken') +
      ' · ' + dirs + ' animation instruction' + (dirs === 1 ? '' : 's') +
      (muted && mode !== 'silent' ? ' · ' + muted + ' muted in this mode' : '');
  }
  list.innerHTML = rows.join('');
}
