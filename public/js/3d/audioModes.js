/* ============================================================
   audioModes.js — Phase 4
   ------------------------------------------------------------
   Decides WHO speaks WHAT in each of the four audio modes, and
   builds the ordered utterance plan that the voice engine plays.

   MODES
     narration : the narrator reads the story (prose + NARRATOR
                 lines). Character dialogue is either summarised
                 by narration tokens or muted — never both.
     dialogue  : only character dialogue is spoken. Narration
                 prose is dropped from audio (it still drives the
                 storyboard so the action is represented).
     combined  : narration AND character dialogue both speak.
     silent    : nothing is spoken at all.

   Stage directions are NEVER part of the plan — the plan is built
   exclusively from tokens with spoken === true (scriptParser).

   Each character gets ONE voice for the whole story (stable id
   stored on the character), so voices never swap mid-film.
   Phase 4 completion: assignment is CATEGORY-AWARE — each of the
   7 character categories draws from its verified voice pool in
   casting.js (age-shaped base prosody), the narrator owns its own
   separate pool, and emotion reaches TTS through EMOTION_PROSODY.
   ============================================================ */
import { VOICE_POOLS, NARRATOR_VOICES, voiceBaseFor, poolEntryFor } from './casting.js?v=28';

export const AUDIO_MODES = [
  { id: 'dialogue', label: 'A · Character conversations', emoji: '💬',
    desc: 'Characters speak their own lines — no narration.' },
  { id: 'narration', label: 'B · Narrated storytelling', emoji: '🎙️',
    desc: 'A narrator tells the story while the characters act it out.' },
  { id: 'combined', label: 'C · Combined', emoji: '🎭',
    desc: 'Narration and character dialogue work together.' },
  { id: 'silent', label: 'D · Silent animation', emoji: '🔇',
    desc: 'No speech — characters communicate through movement and expression.' }
];

/* which token kinds reach the voice engine in this mode */
export function modeFilter(mode) {
  switch (mode) {
    case 'narration': return t => t.kind === 'narration';
    case 'dialogue':  return t => t.kind === 'dialogue';
    case 'combined':  return t => t.kind === 'narration' || t.kind === 'dialogue';
    case 'silent':
    default:          return () => false;
  }
}

/* true when THIS mode voices this token kind (directions never pass) */
export function kindAudible(kind, mode) {
  if (kind === 'direction') return false;      /* stage directions: animation only */
  return modeFilter(mode)({ kind });
}

/* every spoken token that this mode actually voices, in script order */
export function audibleTokens(scenes, mode) {
  const keep = modeFilter(mode);
  const out = [];
  for (const sc of scenes) {
    for (const tk of sc.tokens) {
      if (tk.kind === 'blank') continue;
      if (!tk.spoken) continue;          /* ★ stage directions can never pass */
      if (keep(tk)) out.push({ scene: sc, token: tk });
    }
  }
  return out;
}

/* ---------------- emotion → delivery (TTS prosody) --------------
   The Edge endpoint rejects SSML, so emotion reaches the voice
   as rate/pitch/volume deltas on top of the per-line delivery
   and the voice's category base. Verified by byte-size probes:
   these shifts measurably change the generated audio. */
export const EMOTION_PROSODY = {
  angry:     { rate: 10, pitch: 6,  vol: 8 },   /* raised, forceful */
  happy:     { rate: 6,  pitch: 7,  vol: 4 },   /* bright, upbeat */
  sad:       { rate: -12, pitch: -6, vol: -6 }, /* heavier, lower */
  surprised: { rate: 3,  pitch: 10, vol: 6 },   /* wider, higher */
  neutral:   { rate: 0,  pitch: 0,  vol: 0 }
};

/* ---------------- voice assignment ----------------
   Guarantees: every cast member gets a DIFFERENT voice, the same
   name keeps the same voice for the whole story (via `preferred`),
   and the narrator always owns a voice nobody else uses.
   Phase 4 completion: `options.categories` ({ name: categoryId })
   routes each speaker through their category's verified pool in
   casting.js — boys get boy-shaped pitch-up, seniors slow down —
   while uniqueness still spans the whole catalogue. The chosen
   voice's pool entry becomes the speaker's BASE prosody
   (voicePlan.bases), which utteranceFor adds per line. */
const MALE_RE = /guy|ryan|eric|christopher|davis|william|prabhat|jacob|brandon|roger|brian/i;
const FEMALE_RE = /aria|jenny|sonia|neerja|natasha|libby|ana|michelle|sara|libby/i;

/* Does this voice belong with this category?
   A stored voice that CONTRADICTS the character's current category —
   a male voice kept after a script re-described the role as a woman,
   or a slot's old voice inherited through a rename — must never win
   over the category pool. Voices inside the pool always fit; a gender
   the regexes can't read never blocks. */
export function voiceFitsCategory(voiceId, catId) {
  const pool = VOICE_POOLS[catId];
  if (!pool || !voiceId) return true;
  if (pool.some(p => p.id === voiceId)) return true;
  const g = (id) => (MALE_RE.test(id) && !FEMALE_RE.test(id) ? 'm'
    : FEMALE_RE.test(id) ? 'f' : null);
  let pm = 0;
  let pf = 0;
  pool.forEach((p) => { const x = g(p.id); if (x === 'm') pm++; else if (x === 'f') pf++; });
  const poolG = pm > pf ? 'm' : pf > pm ? 'f' : null;
  const vg = g(voiceId);
  return !poolG || !vg || vg === poolG;
}

export function assignVoices(speakers, options = {}) {
  const catalogue = (options.voices || [])
    .map(v => (typeof v === 'string' ? v : v && v.id)).filter(Boolean);
  const preferred = options.preferred || {};
  const categories = options.categories || {};
  const narrator = options.narratorVoice || null;
  const taken = new Set();
  if (narrator) taken.add(narrator);

  /* alternating female/male preference order so voices stay varied
     (used when a speaker has no known category) */
  const males = catalogue.filter(id => MALE_RE.test(id) && !FEMALE_RE.test(id));
  const females = catalogue.filter(id => FEMALE_RE.test(id));
  const mPool = males.length ? males : catalogue;
  const fPool = females.length ? females : catalogue;
  const genderOrdered = [];
  for (let k = 0; k < Math.max(mPool.length, fPool.length); k++) {
    if (fPool[k]) genderOrdered.push(fPool[k]);
    if (mPool[k]) genderOrdered.push(mPool[k]);
  }
  catalogue.forEach(id => { if (!genderOrdered.includes(id)) genderOrdered.push(id); });

  const out = { narrator, cast: {}, bases: {}, meta: {} };
  const names = (speakers || []).filter(s => s && s !== 'Narrator');

  names.forEach((name, i) => {
    const cat = categories[name] || null;
    const pool = cat ? VOICE_POOLS[cat] : null;
    /* candidate order: the category's verified pool first, then the
       rest of the catalogue so uniqueness never runs dry */
    let ordered;
    let poolLen = 0;
    if (pool && pool.length) {
      const poolIds = pool.map(p => p.id);
      ordered = poolIds.concat(catalogue.filter(id => !poolIds.includes(id)));
      poolLen = poolIds.length;
    } else {
      ordered = genderOrdered;
    }
    /* 1) an explicitly chosen voice wins (unless the narrator holds it,
          or it contradicts the category — a stale slot/role voice) */
    let v = preferred[name] && !taken.has(preferred[name]) &&
      voiceFitsCategory(preferred[name], cat) ? preferred[name] : null;
    if (!v && ordered.length) {
      /* 2) soft gender hint by name shape, then guarantee uniqueness */
      const femaleName = /(a|ia|na|la|ra|sa|ta|ya|ie|ey|ey|y)$/i.test(name) &&
        !/(guy|ryan|eric|jacob)/i.test(name);
      const base = femaleName ? 0 : 1;          /* ordered alternates F, M, F, M … */
      /* rotate INSIDE the category pool: (base + i) measured against
         the whole list would step past a 3-voice senior pool and hand
         a 72-year-old woman a random foreign male voice */
      const span = poolLen || ordered.length;
      const start = (base + i) % span;
      for (let k = 0; k < ordered.length * 2 && !v; k++) {
        const cand = ordered[(start + k) % ordered.length];
        if (cand && !taken.has(cand)) v = cand;
      }
      if (!v) v = ordered[i % ordered.length];
    }
    if (!v) v = 'en-US-AriaNeural';
    taken.add(v);
    out.cast[name] = v;
    /* base prosody of this voice INSIDE its category pool (boys
       pitch up, seniors slow down) — added per line by utteranceFor */
    const entry = poolEntryFor(cat, v);
    out.bases[name] = entry ? { pitch: entry.pitch, rate: entry.rate } : { pitch: 0, rate: 0 };
    out.meta[name] = { category: cat, tag: entry ? entry.tag : '' };
  });

  /* narrator keeps its own pool — never forced to share a voice */
  if (!narrator) {
    const narrIds = NARRATOR_VOICES.map(v => v.id);
    const narrOrdered = narrIds.concat(catalogue.filter(id => !narrIds.includes(id)));
    out.narrator = narrOrdered.find(id => !taken.has(id)) ||
      catalogue[0] || 'en-US-AriaNeural';
    taken.add(out.narrator);
  }
  out.cast.Narrator = out.narrator;
  const nEntry = NARRATOR_VOICES.find(v => v.id === out.narrator);
  out.bases.Narrator = nEntry ? { pitch: nEntry.pitch, rate: nEntry.rate }
                              : voiceBaseFor(out.narrator);
  out.meta.Narrator = { category: 'narrator', tag: nEntry ? nEntry.tag : '' };
  return out;
}

/* ---------------- ordered utterance plan ----------------
   Returns the exact list of things the voice engine will say
   for a scene: text, whose voice, delivery shaping. Playback
   walks this list in order; stage directions are absent by
   construction (see audibleTokens). */
export function planScene(scene, mode, voicePlan, opts = {}) {
  if (mode === 'silent') return [];
  const rate = Number(opts.rate || 0);
  const volume = Number(opts.volume == null ? 100 : opts.volume);
  const items = [];

  for (const tk of scene.tokens) {
    if (tk.kind === 'blank' || !tk.spoken) continue;
    if (tk.kind === 'direction') continue;           /* belt & braces */
    const audible = modeFilter(mode)(tk);
    if (!audible) continue;

    const isNarr = tk.kind === 'narration';
    const who = isNarr ? 'Narrator' : (tk.speaker || 'Narrator');
    const voice = (voicePlan && (voicePlan.cast[who] || voicePlan.narrator)) ||
                  opts.defaultVoice || 'en-US-AriaNeural';

    /* delivery shaping from the script's own acting notes … */
    const d = tk.delivery || {};
    /* … plus the voice's category base (boy pitch-up, senior slow-down) … */
    const base = (voicePlan && voicePlan.bases && voicePlan.bases[who]) || null;
    /* … plus the emotion of the line (EMOTION_PROSODY) */
    const emo = EMOTION_PROSODY[(tk.emotion || '').toLowerCase()] || null;
    items.push({
      kind: tk.kind,
      speaker: who,
      text: (tk.text || '').trim(),
      voice,
      rate: clamp(rate + (d.rate || 0) + (base ? base.rate : 0) +
                  (emo ? emo.rate : 0), -60, 100),
      pitch: clamp((d.pitch || 0) + (base ? base.pitch : 0) +
                   (emo ? emo.pitch : 0), -50, 50),
      volume: clamp(volume + (d.vol || 0) + (emo ? emo.vol : 0), 0, 200),
      emotion: tk.emotion || null,
      deliveryLabel: d.label || null
    });
  }
  return items;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, Number(v) || 0)); }

/* rough spoken duration (seconds) so scenes can size themselves
   around the audio — ~15 chars/second for a natural read plus a
   small beat between lines. Used before the real audio exists. */
export function estimateDuration(text, rate = 0) {
  const chars = String(text || '').length;
  const secs = chars / 15;
  const r = 1 + (Number(rate) || 0) / 100;
  return secs / (r > 0.2 ? r : 0.2) + 0.35;
}

export function totalEstimate(items) {
  return items.reduce((n, it) => n + estimateDuration(it.text, it.rate), 0);
}
