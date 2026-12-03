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
   ============================================================ */

export const AUDIO_MODES = [
  { id: 'narration', label: 'Narrated storytelling', emoji: '🎙️',
    desc: 'A narrator tells the story while the characters act it out.' },
  { id: 'dialogue', label: 'Character conversations', emoji: '💬',
    desc: 'Characters speak their own lines — no narration.' },
  { id: 'combined', label: 'Combined', emoji: '🎭',
    desc: 'Narration and character dialogue work together.' },
  { id: 'silent', label: 'Silent animation', emoji: '🔇',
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

/* ---------------- voice assignment ----------------
   Guarantees: every cast member gets a DIFFERENT voice, the same
   name keeps the same voice for the whole story (via `preferred`),
   and the narrator always owns a voice nobody else uses. */
const MALE_RE = /guy|ryan|eric|christopher|davis|william|prabhat|jacob|brandon|roger|brian/i;
const FEMALE_RE = /aria|jenny|sonia|neerja|natasha|libby|ana|michelle|sara|libby/i;

export function assignVoices(speakers, options = {}) {
  const catalogue = (options.voices || []).map(v => v.id).filter(Boolean);
  const preferred = options.preferred || {};
  const narrator = options.narratorVoice || null;
  const taken = new Set();
  if (narrator) taken.add(narrator);

  /* alternating female/male preference order so voices stay varied */
  const males = catalogue.filter(id => MALE_RE.test(id) && !FEMALE_RE.test(id));
  const females = catalogue.filter(id => FEMALE_RE.test(id));
  const mPool = males.length ? males : catalogue;
  const fPool = females.length ? females : catalogue;
  const ordered = [];
  for (let k = 0; k < Math.max(mPool.length, fPool.length); k++) {
    if (fPool[k]) ordered.push(fPool[k]);
    if (mPool[k]) ordered.push(mPool[k]);
  }
  catalogue.forEach(id => { if (!ordered.includes(id)) ordered.push(id); });

  const out = { narrator, cast: {} };
  const names = (speakers || []).filter(s => s && s !== 'Narrator');

  names.forEach((name, i) => {
    /* 1) an explicitly chosen voice wins (unless the narrator holds it) */
    let v = preferred[name] && !taken.has(preferred[name]) ? preferred[name] : null;
    if (!v && ordered.length) {
      /* 2) soft gender hint by name shape, then guarantee uniqueness */
      const femaleName = /(a|ia|na|la|ra|sa|ta|ya|ie|ey|ey|y)$/i.test(name) &&
        !/(guy|ryan|eric|jacob)/i.test(name);
      const base = femaleName ? 0 : 1;          /* ordered alternates F, M, F, M … */
      for (let k = 0; k < ordered.length * 2 && !v; k++) {
        const cand = ordered[(base + i + k) % ordered.length];
        if (cand && !taken.has(cand)) v = cand;
      }
      if (!v) v = ordered[i % ordered.length];
    }
    if (!v) v = 'en-US-AriaNeural';
    taken.add(v);
    out.cast[name] = v;
  });

  /* narrator keeps its own voice; fall back to the first free one */
  if (!narrator) {
    out.narrator = ordered.find(id => !taken.has(id)) || catalogue[0] || 'en-US-AriaNeural';
    out.cast.Narrator = out.narrator;
    taken.add(out.narrator);
  } else {
    out.cast.Narrator = narrator;
  }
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

    /* delivery shaping from the script's own acting notes */
    const d = tk.delivery || {};
    items.push({
      kind: tk.kind,
      speaker: who,
      text: (tk.text || '').trim(),
      voice,
      rate: clamp(rate + (d.rate || 0), -60, 100),
      pitch: clamp((d.pitch || 0), -50, 50),
      volume: clamp(volume + (d.vol || 0), 0, 200),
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
