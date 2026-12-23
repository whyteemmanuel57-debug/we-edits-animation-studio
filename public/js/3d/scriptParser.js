/* ============================================================
   scriptParser.js — Phase 4
   ------------------------------------------------------------
   Turns a full screenplay / story into a structured token
   stream so the studio can tell SPOKEN text (dialogue +
   narration that must reach the voice engine) apart from
   NON-SPOKEN stage directions (animation instructions that
   must NEVER be sent to TTS).

   Accepted direction formats:
     [Mary walks slowly into the living room.]
     (John looks up, sighs and turns towards Mary.)
     ACTION: Mary sits beside him.
     CAMERA: slow push-in on John.
     STAGE DIRECTION — Mary holds his hand.
     MARY walks slowly into the living room.   (ALL-CAPS name + action)
     "Mary walks slowly into the living room." (quoted action line)

   Accepted dialogue formats:
     MARY: John, where have you been?
     Mary: (whispering) I'm here.
     Ben said: "Look at this balloon!"      (quote pulled out of prose)
     "Look at this balloon!" said Ben.

   Narration = prose with no speaker → the narrator reads it,
   still minus any bracketed directions inside it.

   Every token carries `spoken: boolean`. TTS must only ever
   receive tokens with spoken === true.
   ============================================================ */

const DIRECTIVE_LABELS = /^(stage\s*direction|direction|action|beat|camera|shot|sfx|sound|note|note to animator|anim|transition|cut to|meanwhile|voiceover|vo|narration)\s*[:\-–—.]/i;

/* emotion words that can be lifted straight out of a direction
   and mapped onto a facial expression / body beat */
const EMOTION_WORDS = [
  ['angry', 'angry'], ['furious', 'angry'], ['shout', 'angry'], ['yell', 'angry'],
  ['happy', 'happy'], ['smile', 'happy'], ['grin', 'happy'], ['laugh', 'happy'], ['giggl', 'happy'],
  ['sad', 'sad'], ['cry', 'sad'], ['sob', 'sad'], ['frown', 'sad'], ['tear', 'sad'], ['sorr', 'sad'],
  ['surprised', 'surprised'], ['gasps', 'surprised'], ['gasp', 'surprised'],
  ['shocked', 'surprised'], ['stunned', 'surprised'],
  ['afraid', 'surprised'], ['fear', 'surprised'], ['scared', 'surprised'], ['tremble', 'surprised'],
  ['nervous', 'sad'], ['worried', 'sad'], ['anxious', 'sad'],
  ['calm', 'neutral'], ['sighs', 'neutral'], ['sigh', 'neutral'], ['breathes', 'neutral'],
  ['excited', 'happy'], ['thrilled', 'happy'],
  ['sleepy', 'sleepy'], ['yawn', 'sleepy'], ['tired', 'sleepy'],
  ['love', 'happy'], ['gently', 'happy'], ['warmly', 'happy']
];

/* whisper / shout / slow delivery → voice prosody hints */
const DELIVERY_WORDS = [
  { re: /\b(whisper(s|ed|ing)?|softly|quietly|mumble[sd]?)\b/i, rate: -10, pitch: -2, vol: -35 },
  { re: /\b(shout(s|ed|ing)?|yell(s|ed|ing)?|scream(s|ed|ing)?|cries out)\b/i, rate: 5, pitch: 4, vol: 25 },
  { re: /\b(slowly|drawl(s|ing)?|pause[sd]?|hesitat(e|es|ing))\b/i, rate: -18, pitch: -1, vol: 0 },
  { re: /\b(quickly|rapidly|hurrie[sd]|blurts|interrupts)\b/i, rate: 20, pitch: 2, vol: 5 },
  { re: /\b(happily|excitedly|eagerly)\b/i, rate: 8, pitch: 4, vol: 8 },
  { re: /\b(sadly|sorrowfully|gently|tenderly)\b/i, rate: -12, pitch: -3, vol: -6 }
];

const SCENE_MARK = /^\s*(scene|sc[eè]ne|act|part|chapter)\s*([0-9]+|[ivxlcdm]+)?\s*[:.\-–—]\s*(.*)$/i;
const SCREENPLAY_MARK = /^\s*(int|ext|int\.\s*ext|est)[.\s]/i;
const LABELLED_SPEAKER = /^\s*([A-ZÀ-Þ][A-ZÀ-Þ' .\-]{0,28}?)\s*[:]\s*(.*)$/;
const CAPS_SUBJECT = /^\s*([A-ZÀ-Þ][A-ZÀ-Þ' .\-]{0,28}?)\s+(?=[a-z(])/;

/* mixed-case single-word label: "John: hi there" (screenplays often
   arrive lower-cased from docs). Conservative exclusions below. */
const MIXED_LABEL = /^\s*([A-ZÀ-Þ][a-zà-ÿ'’]{1,20})\s*[:]\s+(.*)$/;
const SPEECH_VERBS = /^(said|says|say|asked|asks|reply|replies|replied|answered|shouts|shouted|whispers|whispered|muttered|mutters|added|continued|went|yelled|cried|exclaimed|smiled|nodded)\b/i;
const NOT_A_LABEL = /^(he|she|it|we|i|you|they|my|your|his|her|their|our|this|that|these|those|there|later|then|meanwhile|after|before|however|so|yes|no|but|and|or|if|when|while|now|next|first|second|third|note|todo|ps|eg|ie|example|chapter|part|act|scene|line|option|plan|idea|reason|way|point)\b/i;

/* speakers discovered in a pre-pass over the raw script — lets us tell
   "John smiles warmly." (a stage direction for a known cast member) apart
   from ordinary prose. Reset at the start of every parseScript() call. */
let KNOWN_NAMES = new Set();

/* "John smiles warmly." — present-tense NAME + action = stage direction.
   Used BOTH to end dialogue continuations and to classify the line. */
const NAME_ACTION = /^\s*([A-ZÀ-Þ][A-Za-zÀ-ÿ'’]{1,28})(?:\s+[a-zà-ÿ'’][\w'’]*){0,3}\s+(walks?|runs?|turns?|looks?|sits?|stands?|picks?|takes?|holds?|opens|closes|nods|shakes|waves?|jumps|falls|laughs?|cries?|sighs?|enters?|exits?|moves?|leans?|grabs?|points?|kneels?|comes|goes|reaches|stares|smiles?|frowns?|grins?|gasps?|claps?|hugs?|kisses?|stares?|whispers|shouts|yells?|watches?|follows?|stops?|waits?|begins|reaches?|steps?|jumps?|slides?|climbs?|crawls?|runs?|races?|spins?|bows?|salutes?)\b/;

function stripWrappers(s) {
  let t = s.trim();
  /* outer quotes only */
  if ((t.startsWith('\u201C') || t.startsWith('"')) && (t.endsWith('\u201D') || t.endsWith('"'))) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

function extractEmotion(text) {
  const low = ' ' + text.toLowerCase() + ' ';
  for (const [word, emo] of EMOTION_WORDS) {
    if (low.includes(word)) return emo;
  }
  return null;
}

function extractDelivery(text) {
  for (const d of DELIVERY_WORDS) if (d.re.test(text)) return d;
  return null;
}

/* "Ben said: \"Look!\"" / "\"Look!\" said Ben" → quote + speaker */
const ATTR_VERBS = ['said', 'says', 'say', 'reply', 'replies', 'replied', 'ask', 'asks', 'asked',
  'shout', 'shouts', 'shouted', 'whisper', 'whispers', 'whispered', 'cry', 'cries', 'cried',
  'add', 'adds', 'added', 'continue', 'continues', 'continued', 'mutter', 'mutters', 'muttered',
  'call', 'calls', 'called', 'exclaim', 'exclaims', 'exclaimed', 'beg', 'begs', 'begged',
  'sigh', 'sighs', 'sighed', 'yell', 'yells', 'yelled', 'groan', 'groans', 'groaned',
  'laugh', 'laughs', 'laughed', 'smile', 'smiles', 'smiled', 'note', 'notes',
  'answer', 'answers', 'answered', 'nod', 'nods', 'nodded', 'tell', 'tells', 'told'];
const verbRe = new RegExp('^(?:' + ATTR_VERBS.join('|') + ')$', 'i');
function pullQuoted(line) {
  const m = line.match(/["\u201C]([^"\u201C\u201D]{2,240})["\u201D]/);
  if (!m) return null;
  const before = line.slice(0, m.index).trim();
  const after = line.slice(m.index + m[0].length).trim();
  let speaker = null, narrBefore = before, narrAfter = after;

  /* form 1: "Mia met Ben. Ben said:" — the attribution lives in the
     LAST sentence of the pre-quote text. Using the whole line would
     mis-attribute to an earlier sentence's subject ("Ana kicked the
     ball. Leo laughed and said:" → must be Leo, not Ana). */
  const scope = before.split(/(?<=[.!?…])\s+/).pop() || before;
  const head = before.slice(0, Math.max(0, before.length - scope.length));
  const bStrip = scope.replace(/\s*[:]?\s*$/, '');
  const bVerb = bStrip.match(/^(.*?)\b([A-Za-zÀ-þ]+)$/);
  if (bVerb && verbRe.test(bVerb[2])) {
    let namePart = bVerb[1].replace(/\s*[:]?\s*$/, '').trim();
    let nm = namePart.match(/([A-ZÀ-Þ][\w'\-]*(?:\s+[A-ZÀ-Þ][\w'\-]*){0,2})$/);
    if (!nm || !nm[0] || NOT_A_NAME.test(nm[0])) {
      /* description between the name and the tag
         ("Robert, a 40-year-old man wearing a grey jacket, said:")
         → the sentence SUBJECT is the speaker */
      const lead = namePart.match(/^([A-ZÀ-Þ][\w'\-]*(?:\s+[A-ZÀ-Þ][\w'\-]*){0,2})(?=[\s,])/);
      if (lead && lead[0] && !NOT_A_NAME.test(lead[0]) &&
          !/^(?:a|an|the|and|but|then|so|when|while|after|before|there|here)$/i.test(lead[0])) {
        nm = lead;
        /* the whole subject+appositive+tag is not narration */
        namePart = '';
      }
    }
    if (nm && nm[0] && !NOT_A_NAME.test(nm[0])) {
      speaker = titleCase(nm[0]);
      narrBefore = (head + namePart.slice(0, nm.index)).trim();
    }
  } else {
    /* form 2: "\"Look!\" said Ben." */
    const aVerb = after.match(/^\s*([A-Za-zÀ-þ]+)\s*,?\s*([A-ZÀ-Þ][\w'\-]{1,20})?\s*[.!?]?(.*)$/);
    if (aVerb && verbRe.test(aVerb[1])) {
      if (aVerb[2] && !NOT_A_NAME.test(aVerb[2])) {
        speaker = titleCase(aVerb[2]);
        narrAfter = (aVerb[3] || '').trim();
      } else {
        narrAfter = '';
      }
    }
  }
  return { quote: m[1].trim(), speaker, rest: [narrBefore, narrAfter].filter(s => s && s.length).join(' ').trim() };
}

/* ============================================================
   parseScript(text) → { scenes, speakers, tokens }
   ============================================================ */
export function parseScript(text) {
  const rawLines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  /* ---- Phase 4 completion: INLINE stage directions ----
     "[ David walks to the desk ] He looks around anxiously" and
     "(She smiles warmly) They laugh together" put the direction in
     the MIDDLE of a prose line, so the line-anchored rules below
     would miss it and the voice would read the brackets aloud.
     Pull each [ .. ] / ( .. ) onto its own line first (never from
     inside a quoted line) so it becomes a real direction token. */
  const expandInline = (line) => {
    const s = line.trim();
    if (!s || s.startsWith('[') || /^\([^)]+\)$/.test(s)) return [line];
    if (SCENE_MARK.test(s) || SCREENPLAY_MARK.test(s)) return [line];
    /* TWO quoted speeches on one prose line
       ("Ana said: "…" Leo answered: "…") → one line per speech so
       every speaker is parsed instead of only the first. Only split
       when the tail is itself an attributed speech — a narrative
       continuation ("…?" Then Ana left.) stays on its line. */
    if (/["“”]/.test(s)) {
      let depth = 0, last = 0;
      const segs = [];
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch !== '"' && ch !== '“' && ch !== '”') continue;
        depth ^= 1;
        if (depth) continue;                 /* opening quote */
        const tail = s.slice(i + 1).match(/^\s+([^"“]{0,160}?)["“]/);
        if (!tail) continue;
        const pre = tail[1].replace(/\s+$/, '');
        const attr =
          /(^|\s)[A-ZÀ-Þ][\w'’]*(?:\s+[A-ZÀ-Þ][\w'’]*){0,2}\s*:\s*$/.test(pre) ||
          /\b(?:said|says|say|asked|asks|ask|replied|replies|reply|shouted|shouts|whispered|whispers|muttered|mutters|added|continued|yelled|cried|exclaimed|smiled|nodded|nod|nods|laughs|laughed|laugh|answers|answer|answered|called|exclaims|exclaimed|told|tells)\s*:?\s*$/i.test(pre);
        if (attr) { segs.push(s.slice(last, i + 1)); last = i + 1; }
      }
      if (segs.length) {
        segs.push(s.slice(last));
        return segs.map((p) => p.trim()).filter(Boolean).flatMap((p) => expandInline(p));
      }
    }
    const labelled = LABELLED_SPEAKER.test(s) || MIXED_LABEL.test(s);
    if (!/\[[^\]]{1,300}\]/.test(s) &&
        !(labelled === false && /\([^)]{1,160}\)/.test(s))) return [line];
    const inQuote = (idx) => {
      const before = s.slice(0, idx);
      return ((before.match(/["“”]/g) || []).length % 2) === 1;
    };
    const re = /\[[^\]]{1,300}\]|\([^)]{1,160}\)/g;
    const out = [];
    let last = 0, mm;
    while ((mm = re.exec(s))) {
      /* parentheticals stay in dialogue quotes and after "NAME said:" */
      if (mm[0][0] === '(' && (labelled || inQuote(mm.index))) continue;
      if (inQuote(mm.index)) continue;
      if (mm.index > last) {
        const prose = s.slice(last, mm.index).trim();
        if (prose) out.push(prose);
      }
      out.push(mm[0]);
      last = mm.index + mm[0].length;
    }
    if (!out.length) return [line];
    const tail = s.slice(last).trim();
    if (tail) out.push(tail);
    return out;
  };
  const lines = [];
  rawLines.forEach((l) => expandInline(l).forEach((x) => lines.push(x)));
  rawLines.length = 0;
  lines.forEach((l) => rawLines.push(l));
  const scenes = [];
  let cur = null;
  let pendingQuote = null;   /* multi-line [ direction still open */

  const pushScene = (title, location) => {
    cur = { index: scenes.length + 1, title: title || ('Scene ' + (scenes.length + 1)), location: location || '', tokens: [] };
    scenes.push(cur);
    return cur;
  };
  pushScene('Opening', '');

  /* ---- pre-pass: who speaks in this script? (used to classify
     mixed-case action lines and to attribute names) ---- */
  KNOWN_NAMES = new Set();
  rawLines.forEach((raw) => {
    const s = raw.trim();
    if (!s) return;
    let m = s.match(LABELLED_SPEAKER);
    if (m && !/^(scene|sc[eè]ne|act|int|ext|est|camera|action|stage\s*direction|note|sfx|sound|transition|voiceover|vo|narrator|narration)\s*:/i.test(s)) {
      KNOWN_NAMES.add(titleCase(m[1].trim()));
      return;
    }
    m = s.match(MIXED_LABEL);
    if (m && !NOT_A_LABEL.test(s) && !SPEECH_VERBS.test(m[2]) &&
        !DIRECTIVE_LABELS.test(s) && !SCENE_MARK.test(s)) {
      KNOWN_NAMES.add(titleCase(m[1]));
      return;
    }
    /* "David said: …" / '"Hi," said David.' — attribution without a
       bare NAME: label. Without this the cast never gets learned and
       "David smiles." falls through to spoken narration. */
    m = s.match(/^\s*([A-ZÀ-Þ][a-zà-ÿ'’]{1,20}(?:\s+[A-ZÀ-Þ][a-zà-ÿ'’'’]{1,20}){0,2})\s+(?:said|says|say|asked|asks|ask|replied|replies|reply|shouted|shouts|shout|whispered|whispers|whisper|muttered|mutters|added|continued|yelled|cried|exclaimed|nodded|smiled|answered|answers|went)\b/);
    if (m && !NOT_A_LABEL.test(m[1]) && !DIRECTIVE_LABELS.test(s)) {
      KNOWN_NAMES.add(titleCase(m[1].trim()));
      return;
    }
    m = s.match(/\b(?:said|says|asked|asks|replied|replies|shouted|shouts|whispered|whispers|muttered|added|continued|yelled|cried|exclaimed|nodded|smiled|answered)\s+([A-ZÀ-Þ][a-zà-ÿ'’]{1,20})\b/);
    if (m && !NOT_A_LABEL.test(m[1])) { KNOWN_NAMES.add(titleCase(m[1])); return; }
    /* "Robert, a 35-year-old man …" — intro form also marks the cast */
    m = s.match(/^\s*([A-ZÀ-Þ][a-zà-ÿ'’]{1,20}(?:\s+[A-ZÀ-Þ][a-zà-ÿ'’'’]{1,20}){0,2})\s*,\s*(?:a|an|the)?\s*\d{1,2}\s*[- ]\s*year[- ]old/);
    if (m) { KNOWN_NAMES.add(titleCase(m[1].trim())); return; }
    /* "JOHN SMILES" in caps also marks a cast member */
    const cap = s.match(CAPS_SUBJECT);
    if (cap && cap[1] === cap[1].toUpperCase() && cap[1].length <= 24 &&
        cap[1].indexOf(' ') < 0) KNOWN_NAMES.add(titleCase(cap[1]));
  });

  for (let li = 0; li < rawLines.length; li++) {
    const line = rawLines[li];
    const t = line.trim();

    /* ---- multi-line bracketed direction ---- */
    if (pendingQuote !== null) {
      pendingQuote.text += ' ' + t.replace(/\]$/, '').trim();
      if (t.includes(']')) {
        const d = makeDirection(pendingQuote.text.replace(/\]$/, ''), '[');
        cur.tokens.push(d);
        pendingQuote = null;
      }
      continue;
    }
    if (!t) { cur.tokens.push({ kind: 'blank' }); continue; }

    /* ---- scene markers ---- */
    const sm = t.match(SCENE_MARK);
    if (sm) {
      const loc = sm[3] || '';
      const isLoc = /^(int|ext|int\.\s*ext|est)\b/i.test(loc);
      if (cur.tokens.filter(x => x.kind !== 'blank').length === 0 && cur.index === scenes.length) {
        cur.title = loc || sm[0];
        if (isLoc) cur.location = loc;
      } else {
        pushScene(sm[3] || ('Scene ' + (scenes.length + 1)), isLoc ? loc : '');
      }
      continue;
    }
    if (SCREENPLAY_MARK.test(t)) {
      if (cur.tokens.filter(x => x.kind !== 'blank').length > 0) pushScene(t, t);
      else { cur.title = t; cur.location = t; }
      continue;
    }

    /* ---- [ square-bracketed direction ---- */
    if (t.startsWith('[')) {
      if (t.includes(']')) { cur.tokens.push(makeDirection(t.slice(1, t.lastIndexOf(']')), '[')); }
      else pendingQuote = { text: t.slice(1) };
      continue;
    }

    /* ---- ( parenthetical direction ) ---- */
    if (/^\([^)]+\)$/.test(t)) { cur.tokens.push(makeDirection(t.slice(1, -1), '(')); continue; }

    /* ---- labelled directions: ACTION:/CAMERA:/STAGE DIRECTION — ---- */
    const lbl = t.match(DIRECTIVE_LABELS);
    if (lbl) {
      const rest = t.slice(lbl[0].length).trim();
      if (rest) cur.tokens.push(makeDirection(rest, 'label'));
      continue;
    }

    /* ---- quoted action line: "Mary sits." ---- */
    if (/^["\u201C][^"\u201D]{3,200}["\u201D][.!?]?$/.test(t) && !/[:]\s*["\u201C]/.test(t)) {
      cur.tokens.push(makeDirection(stripWrappers(t), 'quote'));
      continue;
    }

    /* ---- NARRATOR: / VO: lines are narration (narrator's voice) ---- */
    const narr = t.match(/^\s*(narrator|narration|voiceover|vo|voice-over)\s*:\s*(.*)$/i);
    if (narr && narr[2]) {
      cur.tokens.push({
        kind: 'narration', spoken: true, speaker: 'Narrator',
        text: cleanDialogue(narr[2]), raw: t, emotion: extractEmotion(narr[2])
      });
      continue;
    }

    /* ---- dialogue: NAME: line (may carry a leading (acting note) ) ---- */
    const d = t.match(LABELLED_SPEAKER);
    if (d && !/^(scene|act|int|ext|camera|action|stage direction|note|sfx|sound|transition)\s*:/i.test(t)) {
      const speaker = d[1].trim();
      let body = d[2].trim();
      let delivery = null;
      const inline = body.match(/^\(([^)]{1,80})\)\s*/);
      if (inline) { delivery = inline[1]; body = body.slice(inline[0].length); }
      /* the rest of this paragraph (indented continuation) joins the line */
      while (li + 1 < rawLines.length && rawLines[li + 1].trim() &&
             !/^\s*$/.test(rawLines[li]) && isContinuation(rawLines[li + 1])) {
        li++; body += ' ' + rawLines[li].trim();
      }
      if (body) {
        cur.tokens.push({
          kind: 'dialogue',
          spoken: true,
          speaker: titleCase(speaker),
          text: cleanDialogue(body),
          raw: t,
          emotion: extractEmotion(body) || extractEmotion(delivery || ''),
          delivery: delivery ? { label: delivery, ...extractDelivery(delivery) } : extractDelivery(body)
        });
      } else {
        cur.tokens.push({ kind: 'direction', spoken: false, text: '', raw: t, speaker: titleCase(speaker) });
      }
      continue;
    }

    /* ---- mixed-case label: "John: hi there" (lower-cased screenplays) ---- */
    const dl = t.match(MIXED_LABEL);
    if (dl && dl[2] && KNOWN_NAMES.has(titleCase(dl[1])) &&
        !NOT_A_LABEL.test(dl[1]) && !SPEECH_VERBS.test(dl[2]) &&
        !DIRECTIVE_LABELS.test(t) && !/^(scene|act|int|ext|est)\b/i.test(t)) {
      const speaker = dl[1].trim();
      let body = dl[2].trim();
      let delivery = null;
      const inline = body.match(/^\(([^)]{1,80})\)\s*/);
      if (inline) { delivery = inline[1]; body = body.slice(inline[0].length); }
      while (li + 1 < rawLines.length && rawLines[li + 1].trim() &&
             isContinuation(rawLines[li + 1])) {
        li++; body += ' ' + rawLines[li].trim();
      }
      cur.tokens.push({
        kind: 'dialogue', spoken: true,
        speaker: titleCase(speaker),
        text: cleanDialogue(body), raw: t,
        emotion: extractEmotion(body) || extractEmotion(delivery || ''),
        delivery: delivery ? { label: delivery, ...extractDelivery(delivery) } : extractDelivery(body)
      });
      continue;
    }

    /* ---- prose: narration, possibly containing quoted dialogue ---- */
    const q = pullQuoted(t);
    if (q && q.quote) {
      if (q.rest.replace(/["\u201C\u201D]/g, '').trim().length > 0) {
        const narr = q.rest.replace(/\s*[:]?\s*$/, '').trim();
        if (narr.length > 2) cur.tokens.push(makeNarration(narr, t));
      }
      cur.tokens.push({
        kind: 'dialogue', spoken: true,
        speaker: q.speaker ? titleCase(q.speaker) : null,
        text: q.quote, raw: t,
        emotion: extractEmotion(q.quote),
        delivery: extractDelivery(q.quote)
      });
      continue;
    }

    /* ---- ALL-CAPS name + action = character action (not spoken) ---- */
    const cap = t.match(CAPS_SUBJECT);
    if (cap && cap[1].length <= 24 && cap[1] === cap[1].toUpperCase() && /\b(walks?|runs?|turns?|looks?|sits?|stands?|picks?|takes?|holds?|opens|closes|nods|shakes|waves?|jumps|falls|laughs?|cries?|sighs?|enters?|exits?|moves?|leans?|grabs?|points?|kneels?|lies?|comes|goes|reaches|stares|smiles?)\b/i.test(t)) {
      cur.tokens.push(makeDirection(t, 'caps'));
      continue;
    }

    /* ---- mixed-case "John smiles warmly." for a KNOWN cast member =
       stage direction (drives the animation, never spoken) ---- */
    const na = t.match(NAME_ACTION);
    if (na && !/[:]/.test(t) && t.split(/\s+/).length <= 18 &&
        KNOWN_NAMES.has(titleCase(na[1])) && !NOT_A_LABEL.test(na[1])) {
      cur.tokens.push(makeDirection(t, 'action'));
      continue;
    }

    /* ---- plain prose = narration ---- */
    cur.tokens.push(makeNarration(t, t));
  }

  if (pendingQuote) cur.tokens.push(makeDirection(pendingQuote.text, '['));

  /* drop empty leading scene if the script never used markers and we
     already pushed content elsewhere */
  const speakers = [];
  const locations = [];
  for (const sc of scenes) {
    for (const tk of sc.tokens) {
      if (tk.kind === 'dialogue' && tk.speaker && !speakers.includes(tk.speaker)) speakers.push(tk.speaker);
      if (tk.kind === 'direction' && tk.speaker && !speakers.includes(tk.speaker)) speakers.push(tk.speaker);
    }
    if (sc.location && !locations.includes(sc.location)) locations.push(sc.location);
  }
  const useful = scenes.filter(s => s.tokens.some(x => x.kind !== 'blank'));
  return {
    scenes: useful.length ? useful : scenes,
    speakers,
    locations,
    totalSpoken: countSpoken(scenes),
    totalDirections: countDirections(scenes)
  };
}

/* ---------------- helpers ---------------- */
function isContinuation(line) {
  const t = line.trim();
  if (!t) return false;
  if (/^\[/.test(t)) return false;
  if (/^\([^)]+\)$/.test(t)) return false;
  if (SCENE_MARK.test(t) || SCREENPLAY_MARK.test(t)) return false;
  if (DIRECTIVE_LABELS.test(t)) return false;
  if (LABELLED_SPEAKER.test(t)) return false;   /* a new NAME: line starts a new speech */
  if (MIXED_LABEL.test(t) && !NOT_A_LABEL.test(t)) return false;  /* "John: …" */
  /* "John smiles warmly." — a NAME + action line ends the speech:
     it is an action beat, never part of the previous dialogue */
  const na = t.match(NAME_ACTION);
  if (na && !NOT_A_LABEL.test(na[1])) return false;
  return true;
}

function makeDirection(text, format) {
  const clean = String(text || '').replace(/[\]\)]+$/, '').trim();
  return {
    kind: 'direction',
    spoken: false,            /* ★ NEVER goes to TTS */
    text: clean,
    raw: clean,
    format,
    speaker: subjectOf(clean),
    emotion: extractEmotion(clean),
    intent: describeIntent(clean)
  };
}

function makeNarration(text) {
  return {
    kind: 'narration',
    spoken: true,             /* narrator reads prose (never the directions inside it) */
    speaker: null,
    text: String(text || '').trim(),
    raw: String(text || '').trim(),
    emotion: extractEmotion(String(text || ''))
  };
}

function cleanDialogue(s) {
  return stripWrappers(String(s).replace(/\s+/g, ' '))
    .replace(/^["\u201C]+/, '').replace(/["\u201D]+$/, '')
    .replace(/\s+([.,!?;:])/g, '$1').trim();
}

function titleCase(s) {
  return String(s || '').toLowerCase().replace(/(^|[\s'\-])([a-zà-þ])/g, (m, a, b) => a + b.toUpperCase());
}

/* "Mary walks into the room" → Mary ; "He sighs" → null */
const NOT_A_NAME = /^(he|she|they|it|we|i|me|him|her|them|the|a|an|camera|scene|stage|sound|music|and|but|then|as|after|before|meanwhile|suddenly|finally|there|now|one|two|someone|everyone|nobody)$/i;
function subjectOf(text) {
  const m = String(text).match(/^\s*([A-ZÀ-Þ][\w'\- ]{0,24}?)\s+(walks?|runs?|turns?|looks?|sits?|stands?|picks?|takes?|holds?|opens|closes|nods|shakes|waves?|jumps|falls|laughs?|cries?|sighs?|enters?|exits?|moves?|leans?|grabs?|points?|kneels?|lies?|comes|goes|reaches|stares|smiles?|gazes?|steps|sinks|buries|glances?|lights?|climbs?|watches?)/);
  if (!m) return null;
  const n = m[1].trim();
  /* only accept a proper name: Capitalised word(s), max 3, no verbs inside */
  if (!/^[A-ZÀ-Þ][\w'\-]*(\s+[A-ZÀ-Þ][\w'\-]*){0,2}$/.test(n)) return null;
  if (NOT_A_NAME.test(n)) return null;
  return titleCase(n);
}

/* short machine-readable intent used by the action mapper */
function describeIntent(text) {
  const s = String(text).toLowerCase();
  const has = (re) => re.test(s);
  const slow = /\b(slowly|gently|softly|carefully|quietly)\b/.test(s);
  const fast = /\b(runs?|quickly|rushes|sprints|hurries)\b/.test(s);
  if (has(/\b(enters?|comes in|walks? in|walks? into|steps in|steps into|comes into|walks? through|enters)\b/)) return { action: 'enter', slow };
  if (has(/\b(exits?|leaves?|walks? out|goes out|walks? away)\b/)) return { action: 'exit', slow };
  if (has(/\b(sits?|sits? down|takes a seat|settles)\b/)) return { action: 'sit', slow };
  if (has(/\b(stands? up|gets up|rises|stands)\b/)) return { action: 'stand', slow };
  if (has(/\b(runs?|sprints|rushes)\b/)) return { action: 'run' };
  if (has(/\b(walks?|steps|moves?|crosses)\b/)) return { action: 'walk', slow, fast };
  if (has(/\b(turns?|turning towards|faces?|pivots?)\b/)) return { action: 'turn' };
  if (has(/\b(looks? (up|down|over|at|towards)|gazes|stares|watches|glances)\b/)) return { action: 'look' };
  if (has(/\b(nods)\b/)) return { action: 'nod' };
  if (has(/\b(shakes (his|her|their)? ?head)\b/)) return { action: 'shakeHead' };
  if (has(/\b(waves?|greets?)\b/)) return { action: 'wave' };
  if (has(/\b(gestures?|points?|indicating|emphasizing)\b/)) return { action: 'gesture' };
  if (has(/\b(picks? up|takes?|grabs?|picks up|lifts?)\b/)) return { action: 'pickup' };
  if (has(/\b(holds? (his|her|their)? ?hand|holds? hands|takes? (his|her|their) hand)\b/)) return { action: 'holdHands' };
  if (has(/\b(hugs?|embraces?)\b/)) return { action: 'hug' };
  if (has(/\b(hands? over|passes?|gives?|offers?|hands it to)\b/)) return { action: 'give' };
  if (has(/\b(puts? down|places?|sets?)\b/)) return { action: 'putDown' };
  if (has(/\b(sighs?)\b/)) return { action: 'sigh' };
  if (has(/\b(laughs?|chuckles|giggles)\b/)) return { action: 'laugh' };
  if (has(/\b(cries?|sobs|weep)\b/)) return { action: 'cry' };
  if (has(/\b(gasps?|startles?)\b/)) return { action: 'gasp' };
  if (has(/\b(hugs?|kisses?)\b/)) return { action: 'hug' };
  if (has(/\b(camera|push[- ]?in|pull[- ]?back|close[- ]?up|tracking|dolly|pans?|tilts?|over[- ]?the[- ]?shoulder|wide shot|medium shot)\b/)) return { action: 'camera' };
  if (has(/\b(smiles?|grins?)\b/)) return { action: 'smile' };
  if (has(/\b(sits? beside|sits? next to|moves closer|leans in|approaches)\b/)) return { action: 'approach', slow };
  return { action: 'emote' };
}

export function countSpoken(scenes) {
  let n = 0;
  for (const s of scenes) for (const t of s.tokens) if (t.kind !== 'blank' && t.spoken) n++;
  return n;
}
export function countDirections(scenes) {
  let n = 0;
  for (const s of scenes) for (const t of s.tokens) if (t.kind === 'direction') n++;
  return n;
}

/* flat ordered list of ONLY the spoken tokens — the sole input
   that may ever be handed to the voice engine */
export function spokenTokens(scenes) {
  const out = [];
  for (const s of scenes) for (const t of s.tokens) if (t.kind !== 'blank' && t.spoken) out.push({ scene: s, token: t });
  return out;
}

export const __internals = { makeDirection, makeNarration, extractEmotion, extractDelivery, describeIntent };
