/* ============================================================
   WE Edits Animation Studio · storyboard.js   (Phase 3 → 3.5)
   ------------------------------------------------------------
   The architecture layer between RAW STORY TEXT and 3D SCENES:

     story text ──split──▶ beats[] ──enrich──▶ STORYBOARD v1
     STORYBOARD v1 ──▶ SCENE SPEC v1   (pure data — no Three.js)
     SCENE SPEC v1 ──▶ legacy scene shape (keeps the current UI
                       and every old saved project working)

   Phase 3.5 adds STORY UNDERSTANDING:
   • proper-noun detection → a STABLE cast (the same name always
     maps to the same character in every scene — consistency)
   • speaker / listener / doer resolved per sentence
   • ordered ACTION SEQUENCES split out of compound sentences
     ("entered, picked up the bag and sat down" → 3 steps)
   • blocking: the cast is positioned and angled so everybody
     faces the conversation and the camera never crops anybody
   • content-based camera choice (two-shot / OTS / close-up)
   • sit-anchors so "sat on the sofa" actually sits ON the sofa

   The renderer consumes only SCENE SPEC v1 fields, so every old
   saved project keeps working (specs without steps fall back to
   the Phase-3 single-pose behaviour).
   ============================================================ */
import { SEATS } from './environments.js';
import { propKindFor, fallbackProp } from './props.js';

export const SCHEMA_STORYBOARD = 'toonforge.storyboard.v1';
export const SCHEMA_SPEC = 'toonforge.sceneSpec.v1';

/* ---------- keyword tables ---------- */
export const ENV_MAP = {
  meadow: 'park', forest: 'park', garden: 'park', rainbow: 'park', grass: 'park',
  night: 'bedroom', dream: 'bedroom', home: 'livingroom', house: 'livingroom',
  sunset: 'street', city: 'street', street: 'street',
  school: 'school', class: 'school', office: 'office', work: 'office',
  store: 'shop', shop: 'shop', market: 'shop', bakery: 'shop',
  kitchen: 'kitchen', cook: 'kitchen',
  space: 'studio', ocean: 'studio', desert: 'studio', winter: 'studio'
};

export const CAM_CYCLE = ['threequarter', 'front', 'closeup', 'side', 'wide', 'low'];

const re = (words) => new RegExp('\\b(' + words.join('|') + ')\\b', 'i');
const test = (rx, t) => rx.test(t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const deg = (rad) => Math.round((rad * 180) / Math.PI);

/* ---------------- enrichment guessers ---------------- */

/* the same environment mapping the Phase 2 studio used, now shared */
export function mapEnv(bgId, i) {
  if (bgId && ENV_MAP[bgId]) return ENV_MAP[bgId];
  if (bgId && ['studio', 'bedroom', 'livingroom', 'kitchen', 'office',
               'school', 'street', 'shop', 'park'].includes(bgId)) return bgId;
  return ['livingroom', 'park', 'bedroom', 'street', 'kitchen'][i % 5];
}

/* which library character plays this beat (role hints kept for growth) */
export function pickCharFor(role, i, characters) {
  if (!characters || !characters.length) return null;
  const humans = characters.filter(c => c.params.skin !== 'robot');
  const robots = characters.filter(c => c.params.skin === 'robot');
  const r = (role || '').toLowerCase();
  if (r === 'robot' && robots.length) return robots[i % robots.length].id;
  if (humans.length) return humans[(i + 1) % humans.length].id;
  return characters[i % characters.length].id;
}

/* ============================================================
   Phase 3.5 · CAST — who is in this story?
   ------------------------------------------------------------
   extractNames() pulls proper nouns out of the text (ignoring
   sentence-start words that are really common nouns), and
   assignCast() maps every name to a library character ONCE for
   the whole story, so Luna in scene 1 is still Luna in scene 5.
   ============================================================ */
const NAME_STOP = new Set([
  'The', 'A', 'An', 'And', 'But', 'Or', 'So', 'Yet', 'Nor', 'Both', 'Each',
  'Every', 'All', 'Some', 'Any', 'No', 'Not', 'Yes',
  'I', 'You', 'He', 'She', 'It', 'We', 'They', 'Me', 'Him', 'Her', 'Us',
  'Them', 'My', 'Your', 'His', 'Its', 'Our', 'Their', 'Mine', 'Yours', 'Hers',
  'This', 'That', 'These', 'Those', 'Who', 'Whom', 'Which', 'What', 'When',
  'Where', 'Why', 'How', 'Whose',
  'Then', 'Than', 'There', 'Here', 'Now', 'Next', 'Later', 'Soon', 'After',
  'Before', 'While', 'Until', 'Since', 'Once', 'Again', 'Always', 'Never',
  'Often', 'Sometimes', 'Because', 'Although', 'Though', 'However', 'Therefore',
  'Meanwhile', 'Anyway', 'Finally', 'Suddenly', 'Luckily', 'Unfortunately',
  'Eventually', 'Immediately', 'Quickly', 'Slowly', 'Yesterday', 'Today',
  'Tomorrow', 'Morning', 'Afternoon', 'Evening', 'Night', 'Midnight',
  'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'First', 'Second', 'Third', 'Last',
  'Mr', 'Mrs', 'Ms', 'Dr', 'Sir', 'Madam',
  'Scene', 'Chapter', 'Part', 'Act', 'Beat', 'Title',
  'In', 'On', 'At', 'To', 'From', 'With', 'For', 'Of', 'By', 'Into', 'Out',
  'Up', 'Down', 'Over', 'Under', 'About', 'As', 'Off', 'Through', 'Around',
  'Between', 'Along', 'Across', 'Behind', 'Inside', 'Outside', 'Near',
  'Is', 'Are', 'Was', 'Were', 'Be', 'Been', 'Being', 'Am', 'Do', 'Does',
  'Did', 'Have', 'Has', 'Had', 'Will', 'Would', 'Can', 'Could', 'Shall',
  'Should', 'May', 'Might', 'Must', 'If',
  'Something', 'Everything', 'Anything', 'Nothing', 'Someone', 'Everyone',
  'Anyone', 'Nobody', 'Somebody', 'Everybody', 'Anywhere', 'Everywhere',
  'Somewhere',
  'Home', 'School', 'Work', 'Park', 'City', 'Town', 'Street', 'Room',
  'Door', 'Window', 'House', 'World', 'Day', 'Week', 'Year', 'Time', 'Way',
  'Thing', 'Things', 'Just', 'Very', 'Really', 'Almost', 'Only', 'Also',
  'Even', 'Still', 'Too', 'Quite', 'Rather', 'Maybe', 'Perhaps', 'Please',
  'Thanks', 'Hello', 'Hi', 'Ok', 'Okay', 'Grandma', 'Grandpa'
]);

/**
 * Proper-noun candidates, ordered by first appearance.
 * A candidate is "strong" when it shows up mid-sentence or right
 * next to a dialogue verb; weak candidates (sentence-start only)
 * are kept too — but only when the story already has a strong
 * name, which filters out "The", "Yesterday", "Park" …
 */
export function extractNames(text) {
  const src = String(text || '');
  if (!src) return [];
  const cands = new Map();
  const rx = /\b([A-Z][A-Za-z0-9'’-]{1,19})\b/g;
  let m;
  while ((m = rx.exec(src))) {
    const w = m[1];
    const key = w.toLowerCase();
    if (NAME_STOP.has(w)) continue;
    if (/^\d/.test(w)) continue;
    if (w === w.toUpperCase() && w.length <= 3) continue;      /* TV, USA … */
    /* a word that also appears in lower case is a common noun */
    if (w !== key && new RegExp('\\b' + esc(key) + '\\b').test(src)) continue;

    let j = m.index - 1;
    while (j >= 0 && /\s/.test(src[j])) j--;
    const prevChar = j >= 0 ? src[j] : '';
    const sentenceStart = j < 0 || '.!?…:;'.indexOf(prevChar) >= 0;
    const before = src.slice(Math.max(0, m.index - 44), m.index);
    const after = src.slice(m.index + w.length, m.index + w.length + 34);
    const nearVerb =
      /\b(said|asked|replied|shouted|whispered|yelled|exclaimed|answered|called|muttered|told|cried|added|went)\s*,?\s*$/i.test(before) ||
      /^\s*,?\s*(said|asked|replied|shouted|whispered|yelled|exclaimed|answered|called|told)\b/i.test(after);

    let e = cands.get(key);
    if (!e) { e = { name: w, count: 0, mid: 0, verb: 0, pos: m.index }; cands.set(key, e); }
    e.count++;
    if (!sentenceStart) e.mid++;
    if (nearVerb) e.verb++;
  }

  const all = [...cands.values()];
  const strong = all.filter(e => e.mid > 0 || e.verb > 0 || e.count >= 2);
  const weak = all.filter(e => !(e.mid > 0 || e.verb > 0 || e.count >= 2));
  const score = (e) => e.mid + e.verb * 2 + (e.count > 1 ? 1 : 0);
  strong.sort((a, b) => score(b) - score(a) || a.pos - b.pos);
  weak.sort((a, b) => a.pos - b.pos);

  const picked = strong.slice(0, 4);
  if (picked.length) for (const w of weak) { if (picked.length >= 4) break; picked.push(w); }
  picked.sort((a, b) => a.pos - b.pos);
  return picked.map(e => e.name);
}

/**
 * name → character id, stable for the WHOLE story:
 * 1) names that match a library character win first (Luna→Luna)
 * 2) robot-flavoured names prefer robot characters
 * 3) everyone else takes the next unused character
 * Never returns undefined — with more names than characters the
 * least-used character is reused (better than dropping a role).
 */
export function assignCast(names, characters) {
  const map = {};
  if (!names || !names.length || !characters || !characters.length) return map;
  const used = new Set();
  const byName = new Map();
  characters.forEach(c => byName.set(String(c.name || '').toLowerCase(), c));

  names.forEach(n => {
    const hit = byName.get(n.toLowerCase());
    if (hit && !used.has(hit.id)) { map[n] = hit.id; used.add(hit.id); }
  });
  names.forEach(n => {
    if (map[n]) return;
    const wantRobot = /(r0|bot|rob|zero|unit|mech|cyber|iron)/i.test(n);
    const pool = (wantRobot
      ? characters.filter(c => c.params.skin === 'robot')
      : characters.filter(c => c.params.skin !== 'robot')).concat(characters);
    let chosen = pool.find(c => !used.has(c.id)) || characters.find(c => !used.has(c.id));
    if (!chosen) {
      const counts = {};
      Object.values(map).forEach(id => { counts[id] = (counts[id] || 0) + 1; });
      chosen = characters.slice()
        .sort((a, b) => (counts[a.id] || 0) - (counts[b.id] || 0))[0];
      map[n] = chosen.id;
      used.add(chosen.id);
      return;                       /* shared reuse — keep its name */
    }
    map[n] = chosen.id;
    used.add(chosen.id);
    /* the character list should tell the same story as the scenes:
       a freshly-assigned character becomes "Mia" everywhere, unless
       some other character already owns that name */
    const taken = characters.some(c => c !== chosen &&
      String(c.name || '').toLowerCase() === n.toLowerCase());
    if (!taken) chosen.name = n;
  });
  return map;
}

/* ============================================================
   Phase 3.5 · ACTION RULES — sentence → ordered sub-actions
   Ordered most-specific-first; scanning a sentence with all of
   them and sorting by position splits "walked in, picked up the
   bag and sat down" into three ordered steps (Test C).
   ============================================================ */
const ACTION_RULES = [
  [/\b(entered|enters|enter|arrived|arrives|came in|walked in|stepped in|ran in|walked up|approached|showed up|came through|burst in|came back)\b/i, 'walk', { enter: true }],
  [/\b(picked up|picks up|pick up|picked|grabbed|grabs|grab|lifted|lifts|bent down|stooped|reached down|took out|takes out|take out|removed|removes|pulled out|pulls out)\b/i, 'pickup', {}],
  [/\b(handed over|handed|gives|gave|give|offered|offers|passed it|hand over|held out)\b/i, 'handover', {}],
  [/\b(placed|places|place|put|puts|set down|laid down|laid|lay it down|rested it|laid it)\b/i, 'gesture', {}],
  [/\b(lit|lights|light|ignited|ignites|blew out|blows out|blow out|blew|blows|blew it out)\b/i, 'talk', {}],
  [/\b(stood up|stands up|stand up|rose to|got up|jumped up|leapt up)\b/i, 'standup', {}],
  [/\b(sat down|sits down|sit down|settled down|plopped down)\b/i, 'sitdown', {}],
  [/\b(sitting|sat|seated|rested|settled)\b/i, 'sit', {}],
  [/\b(turned around|turns around|turn around|spun around|whirled|turned|turns|turn)\b/i, 'turn', {}],
  [/\b(gasped|was shocked|shocked|startled|surprised|amazed|jaw dropped|wide-eyed|couldn't believe)\b/i, 'surprise', {}],
  [/\b(nodded|nods|nod|agreed|agrees|agree)\b/i, 'nod', {}],
  [/\b(shrugged|shrugs|shrug)\b/i, 'shrug', {}],
  [/\b(listened|listens|listen|heard|waits|waited|wait)\b/i, 'listen', {}],
  [/\b(looked|looks|look|glanced|glances|gazed|stared|checked|searched|examined|watched|watches|watch)\b/i, 'look', {}],
  [/\b(explained|explains|described|shows|showed|gestured|gestures|indicated|pointed at)\b/i, 'gesture', {}],
  [/\b(opened|opens|open|closed|closes|close|carried|carries|held|wrote|reads|read|cooked|ate|drank|painted|built|made)\b/i, 'gesture', {}],
  [/\b(kicked|threw|caught|tossed|rolled|pushed|pulled|threw)\b/i, 'gesture', {}],
  [/\b(danced|dances|dance|dancing|bounced|boogied)\b/i, 'dance', {}],
  [/\b(jumped|jumps|jump|hopped|leapt|skipped)\b/i, 'run', {}],
  [/\b(ran|runs|running|sprinted|sprint|dash)\b/i, 'run', {}],
  [/\b(walked|walks|walk|strolled|strolls|went|moving|headed|moved)\b/i, 'walk', {}],
  [/\b(laughed|laughs|laugh|giggled|chuckled|snickered)\b/i, 'laugh', {}],
  [/\b(cried|cries|cry|sobbed|wept|tears)\b/i, 'cry', {}],
  [/\b(pointed|points|point)\b/i, 'point', {}],
  [/\b(waved|waves|wave|greeted|greets|welcomed)\b/i, 'wave', {}],
  [/\b(said|says|say|asked|asks|ask|replied|replies|reply|shouted|shouts|shout|whispered|whispers|told|tells|spoke|speaks|talked|talks|yelled|exclaimed|answered|called|muttered|begged|insisted|joked)\b/i, 'talk', {}]
];

/* actions whose mouth moves (lip-sync window for the speaker) */
const MOUTHY = new Set(['talk', 'gesture', 'laugh', 'cry', 'dance']);

/* verbs that carry their own facial emotion — overrides the sentence
   emotion so "shocked, then laughed" doesn't stay shocked all along */
const ACTION_EXPRESSION = {
  surprise: 'surprised',
  laugh: 'happy',
  dance: 'happy',
  wave: 'happy',
  nod: 'happy',
  cry: 'sad'
};

/* rough duration each action needs to read clearly (seconds) */
const STEP_W = {
  walk: 3.4, run: 2.6, dance: 3.4, cry: 2.6, laugh: 2.4, wave: 2.2,
  point: 2.4, talk: 2.0, gesture: 2.6, look: 2.2, turn: 1.6, nod: 1.7,
  shrug: 2.0, listen: 2.2, pickup: 2.7, handover: 2.1, surprise: 2.1,
  standup: 1.8, sitdown: 1.8, sit: 2.4, idle: 2.0
};

/* all action hits in a sentence, in reading order, no overlaps */
function scanActions(sentence) {
  const hits = [];
  for (const [src, action, opts] of ACTION_RULES) {
    const rx = new RegExp(src.source, 'gi');
    let m;
    while ((m = rx.exec(sentence))) {
      hits.push({ pos: m.index, len: m[0].length, action, opts });
      if (m.index === rx.lastIndex) rx.lastIndex++;
    }
  }
  hits.sort((a, b) => a.pos - b.pos);
  const kept = [];
  let lastEnd = -1;
  for (const h of hits) {
    if (h.pos < lastEnd) continue;                       /* overlapping match */
    const prev = kept[kept.length - 1];
    if (prev && prev.action === h.action && h.pos - prev.pos < 48) continue;
    kept.push(h);
    lastEnd = h.pos + h.len;
  }
  return kept;
}

/* facial expression from keywords (Phase 3 + reaction words) */
export function guessExpression(text, i) {
  const t = (text || '').toLowerCase();
  if (test(re(['gasped', 'shocked', 'startled', 'surprised', 'amazed', 'jaw dropped', 'wide-eyed', "couldn't believe"]), t)) return 'surprised';
  if (test(re(['sad', 'cried', 'cry', 'tears', 'sobbed', 'lonely']), t)) return 'sad';
  if (test(re(['angry', 'shouted', 'yelled', 'furious']), t)) return 'angry';
  if (test(re(['slept', 'sleepy', 'tired', 'yawned']), t)) return 'sleepy';
  if (test(re(['happy', 'smiled', 'glad', 'joy', 'wonderful', 'laughed', 'laugh', 'cheered']), t)) return 'happy';
  return i % 3 === 2 ? 'neutral' : 'happy';
}

/* action from keywords → a rig animation (kept for compatibility) */
export function guessAction(text, i) {
  const hit = scanActions(text || '')[0];
  if (hit) return hit.action;
  const t = (text || '').toLowerCase();
  if (test(re(['danced', 'dance', 'dancing']), t)) return 'dance';
  if (test(re(['ran', 'running', 'sprint']), t)) return 'run';
  if (test(re(['walk', 'walked', 'walking', 'set off', 'went', 'stroll']), t)) return 'walk';
  if (test(re(['laugh', 'laughed', 'funny', 'joke', 'giggled']), t)) return 'laugh';
  if (test(re(['cried', 'cry', 'tears', 'sobbed', 'sad']), t)) return 'cry';
  if (test(re(['pointed', 'point', 'looked', 'look', 'see', 'watch']), t)) return 'point';
  if (test(re(['sat', 'sat down', 'rested']), t)) return 'sit';
  if (test(re(['waved', 'wave', 'hello', 'hi', 'goodbye', 'welcome']), t)) return 'wave';
  if (test(re(['said', 'told', 'spoke', 'asked', 'replied', 'talked']), t)) return 'talk';
  return ['idle', 'wave', 'talk', 'point', 'idle', 'dance'][i % 6];
}

/* emotional through-line of a beat: cheerful | calm | sad | tense */
export function guessMood(text) {
  const t = (text || '').toLowerCase();
  if (test(re(['angry', 'shouted', 'yelled', 'afraid', 'scared', 'chased', 'danger', 'monster']), t)) return 'tense';
  if (test(re(['cried', 'sad', 'tears', 'sobbed', 'lonely', 'lost', 'sorry']), t)) return 'sad';
  if (test(re(['calm', 'quiet', 'softly', 'gently', 'rested', 'peaceful', 'slowly', 'yawned']), t)) return 'calm';
  return 'cheerful';
}

/* lighting mood for the environment (drives viewer time-of-day) */
export function guessTimeOfDay(text) {
  const t = (text || '').toLowerCase();
  if (test(re(['night', 'midnight', 'moon', 'stars', 'dark', 'candle', 'owl']), t)) return 'night';
  if (test(re(['sunset', 'dusk', 'twilight', 'evening']), t)) return 'dusk';
  if (test(re(['sunrise', 'dawn', 'morning', 'woke', 'early']), t)) return 'dawn';
  return 'day';
}

/* objects mentioned in the beat — stored in the spec for the
   scene renderer (Phase 5 places them in 3D) */
const PROP_WORDS = {
  tree: ['tree', 'forest', 'oak', 'pine'], lamp: ['lamp', 'lamppost', 'streetlight'],
  bench: ['bench'], table: ['table'], chair: ['chair'], flower: ['flower', 'flowers', 'rose'],
  balloon: ['balloon'], cake: ['cake'], book: ['book', 'books'], ball: ['ball'],
  car: ['car', 'drove'], star: ['star', 'stars'], moon: ['moon'],
  cloud: ['cloud', 'clouds'], door: ['door'], gift: ['gift', 'present'],
  bag: ['bag', 'backpack', 'purse'], sofa: ['sofa', 'couch'], bed: ['bed']
};
export function guessProps(text) {
  const t = (text || '').toLowerCase();
  return Object.keys(PROP_WORDS).filter(p => PROP_WORDS[p].some(w => t.includes(w))).slice(0, 6);
}

/* ============================================================
   Phase 3.5 · SPEAKER / DOER detection
   ============================================================ */
const SPOKER_VERBS = 'said|asked|replied|shouted|whispered|yelled|exclaimed|answered|called|muttered|told|cried|added|insisted|begged|joked';

function speakerOf(sentence, castNames) {
  if (!castNames.length) return null;
  const names = castNames.slice().sort((a, b) => b.length - a.length).map(esc).join('|');
  let m = sentence.match(new RegExp('\\b(' + names + ')\\s*[,:]?\\s*(?:' + SPOKER_VERBS + ')\\b', 'i'));
  if (m) return canon(m[1], castNames);
  m = sentence.match(new RegExp('\\b(?:' + SPOKER_VERBS + ')\\s*[,:]?\\s*(?:to\\s+)?(' + names + ')\\b', 'i'));
  if (m) return canon(m[1], castNames);
  m = sentence.match(new RegExp('^\\s*(' + names + ')\\s*:\\s*'));          /* script format */
  if (m) return canon(m[1], castNames);
  if (/["“'‘]/.test(sentence)) {                                            /* quoted line */
    const q = sentence.search(/["“'‘]/);
    const before = sentence.slice(0, q).toLowerCase();
    for (const n of castNames) if (before.lastIndexOf(n.toLowerCase()) >= 0) return n;
    for (const n of castNames) if (sentence.includes(n)) return n;
  }
  return null;
}
function canon(found, castNames) {
  const hit = castNames.find(n => n.toLowerCase() === String(found).toLowerCase());
  return hit || found;
}

/* ============================================================
   Phase 3.5 · STEPS — a beat's narration → ordered action steps
   Returns groups: one per sentence, each with 1..n sub-actions.
   ============================================================ */
export function buildStepGroups(narration, castNames, splitter, seed) {
  const sentences = (splitter && splitter.splitSentences
    ? splitter.splitSentences(narration)
    : [String(narration || '')]).filter(s => s && s.trim());
  const groups = [];
  sentences.forEach((sent, si) => {
    const t = sent.trim();
    /* a quoted fragment that continues the previous line
       ("Hi Mia!" … "How are you?") joins the previous sentence, so
       it is read, subtitled and voiced as ONE line. The splitter
       often strips the opening quote, so look for either side.
       Quoted fragments are speech even when they contain action
       words ("I made it!") — the quote wins over scanActions. */
    if (si > 0 && groups.length &&
        /["“”'‘’]/.test(t) && !speakerOf(t, castNames) &&
        (t.startsWith('"') || t.startsWith('“') || t.endsWith('"') ||
         ((t.match(/["“”]/g) || []).length % 2) === 1)) {
      groups[groups.length - 1].text += ' ' + t;
      return;
    }
    let speaker = speakerOf(t, castNames);   /* inferred below for tricky dialogue */
    const mentioned = castNames.filter(n => new RegExp('\\b' + esc(n) + '\\b', 'i').test(sent));
    /* quoted speech must not make the whole sentence plural —
       "We are all here!" is ONE person talking, not everybody */
    const noQuote = sent.replace(/"[^"]*"|"[^"]*"|“[^”]*”/g, ' ');
    const plural = /\b(they|them|both|we|us|together|the (friends|two|kids|children|pair|group|couple))\b/i.test(noQuote);

    /* Who performs the action at character-offset pos?
       The nearest cast name mentioned BEFORE the verb is almost
       always the subject ("Mia danced while Ben watched" → right
       person for every verb). Names that are objects of a
       preposition are skipped ("waved at Ben" → Mia, not Ben).
       Fallbacks: the addressee of told/asked/to, then the
       speaker, then a name right after. */
    const PREP_OBJ = /^(?:at|to|with|from|for|on|near|by|behind|into|onto|under|over|about|than|after|before|without|across|along|around|between|through|inside|outside|next|toward|towards|off|against|per|via)$/i;
    const doerAt = (pos) => {
      if (plural) return 'all';
      let best = null, bestD = Infinity;
      castNames.forEach(n => {
        const rx = new RegExp('\\b' + esc(n) + '\\b', 'ig');
        let m;
        while ((m = rx.exec(sent))) {
          if (m.index >= pos) break;
          const head = sent.slice(0, m.index).replace(/\s+$/, '');
          const w = head.match(/([A-Za-z']+)$/);
          if (w && PREP_OBJ.test(w[1])) continue;   /* "waved at BEN" → skip */
          const d = pos - m.index;
          if (d < bestD) { bestD = d; best = n; }
        }
      });
      if (best) return best;
      const head2 = sent.slice(Math.max(0, pos - 44), pos);
      const addressee = head2.match(/\b(?:told|asked|said\s+to|to)\s+([A-Z][A-Za-z'’-]{0,19})\s*$/);
      if (addressee) {
        const c = canon(addressee[1], castNames);
        if (mentioned.indexOf(c) >= 0) return c;
      }
      if (speaker) return speaker;
      let after = null, aD = 30;
      castNames.forEach(n => {
        const i2 = sent.toLowerCase().indexOf(n.toLowerCase(), pos);
        if (i2 >= 0 && i2 - pos < aD) { aD = i2 - pos; after = n; }
      });
      return after || mentioned[0] || null;
    };

    const hits = scanActions(sent);
    const subs = hits.length
      ? hits.map(h => ({ action: h.action, enter: !!(h.opts && h.opts.enter), doer: doerAt(h.pos) }))
      : [{ action: speaker ? 'talk' : 'idle', enter: false,
           doer: plural ? 'all' : (speaker || mentioned[0] || null) }];
    /* dialogue that speakerOf couldn't parse ("Mia waved at Ben and
       said hello") still needs a speaker — otherwise the line is
       never voiced and the mouth moves on the wrong character */
    if (!speaker) {
      const tk = subs.find(s => s.action === 'talk');
      if (tk && tk.doer && tk.doer !== 'all') speaker = tk.doer;
    }
    groups.push({
      text: sent.trim(),
      speaker,
      doer: subs.map(s => s.doer).find(d => d) || null,
      expression: guessExpression(sent, seed + si),
      subs
    });
  });
  return groups;
}

function groupMin(g) {
  const words = (g.text || '').split(/\s+/).filter(Boolean).length;
  const talkW = words ? words / 2.6 + 0.6 : 0;
  const actW = g.subs.reduce((a, s) => a + (STEP_W[s.action] || 2), 0) * 0.85;
  return Math.max(talkW, actW, 1.6) + 0.25;
}

/* ============================================================
   Phase 3.5 · BLOCKING — where the cast stands
   Bodies open toward the camera, angled toward each other; heads
   and eyes do the rest (gaze is resolved at runtime). Nobody is
   ever placed outside the camera's safe area for their shot.
   ============================================================ */
export function blockCast(n) {
  if (n <= 1) return [{ x: 0.5, z: 0, yaw: -18 }];
  if (n === 2) return [
    { x: -1.15, z: -0.15, yaw: 50 },    /* left — angled toward the other */
    { x: 1.15,  z: 0.15,  yaw: -50 }    /* right — mirrored               */
  ];
  if (n === 3) return [
    { x: -1.6, z: -0.3, yaw: 45 },
    { x: 1.6,  z: -0.3, yaw: -45 },
    { x: 0,    z: 1.0,  yaw: 0 }
  ];
  if (n === 4) return [
    { x: -1.5, z: 0.5,  yaw: 40 },
    { x: 1.5,  z: 0.5,  yaw: -40 },
    { x: -1.5, z: -1.1, yaw: 25 },
    { x: 1.5,  z: -1.1, yaw: -25 }
  ];
  const out = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0.5 : k / (n - 1);
    out.push({
      x: -2.2 + 4.4 * t,
      z: -0.4 + (k % 2) * 1.0,
      yaw: Math.round(38 - 76 * t)
    });
  }
  return out;
}

/* camera for the beat's content (Phase 3.5) — exported for Phase 4 */
export function guessCameraFor(groups, n, i) {
  const hasTalk = groups.some(g => g.speaker);
  const hasEnter = groups.some(g => g.subs.some(s => s.enter));
  const emoIdx = groups.findIndex(g => g.expression === 'surprised' || g.expression === 'sad');
  if (emoIdx >= 0) return 'closeup';                       /* reaction moment */
  if (n >= 3) return 'wide';                               /* show the whole group */
  if (hasTalk && n >= 2) return i % 2 === 0 ? 'twoshot' : 'ots';
  if (hasEnter) return 'tracking';
  if (n === 2) return 'twoshot';
  return CAM_CYCLE[i % CAM_CYCLE.length];
}

/* Phase 5 · camera MOVEMENT matched to the shot's content.
   Every move is implemented on top of the safe framed shot
   (see viewer.setShotMotion), so nobody gets cropped.
   Exported for Phase 4. */
export function guessMovementFor(groups, shot, i) {
  const hasEnter = groups.some(g => g.subs.some(s => s.enter));
  const hasWalk = groups.some(g => g.subs.some(s => s.action === 'walk' || s.action === 'run'));
  const hasTalk = groups.some(g => g.speaker);
  if (hasEnter || hasWalk) return 'track';                  /* follow the mover   */
  if (shot === 'closeup' || shot === 'ots') return i % 2 ? 'dollyin' : 'pan';
  if (shot === 'wide') return i % 2 === 0 ? 'arc' : 'dollyout';
  if (hasTalk) return i % 2 ? 'pan' : 'dollyin';
  return i % 2 ? 'dollyout' : 'dollyin';
}

/* ============================================================
   storyboard builder
   ============================================================ */
export function storyToStoryboard(text, splitter) {
  const parts = splitter.splitStory(text);
  if (!parts || !parts.length) return null;

  const firstLine = (text.split('\n').find(l => l.trim()) || 'My Story')
    .replace(/^#+\s*/, '').replace(/^scene\s*\d+\s*[:\-]\s*/i, '').trim()
    .slice(0, 60) || 'My Story';

  /* story-level cast (stable across every scene) */
  const storyNames = extractNames(text);

  const beats = [];
  parts.forEach((part, i) => {
    const body = ((part.title || '') + ' ' + (part.narration || '')).trim();
    const namesHere = extractNames(body);
    const prev = i > 0 ? (beats[i - 1].cast || []) : [];

    /* ---- who is on stage in this beat ---- */
    let cast;
    if (namesHere.length) {
      const overlap = namesHere.some(n => prev.some(p => p.name === n));
      if (i > 0 && overlap) {
        /* continuing scene: keep everybody who was already there */
        const merged = namesHere.map(n => ({ name: n, role: 'hero' }));
        prev.forEach(p => { if (p.name && !merged.some(m => m.name === p.name)) merged.push(p); });
        cast = merged.slice(0, 4);
      } else {
        cast = namesHere.slice(0, 4).map(n => ({ name: n, role: 'hero' }));
      }
    } else if (prev.length) {
      cast = prev.slice(0, 4);                              /* nobody new → same cast */
    } else {
      const plural = /\b(they|them|both|friends|together|two|group|couple)\b/i.test(body);
      const fallback = storyNames.slice(0, plural ? 2 : 1);
      cast = fallback.length
        ? fallback.map(n => ({ name: n, role: 'hero' }))
        : [{ name: null, role: part.character || 'hero' }];
      if (!fallback.length && plural) {
        /* nameless group story → give the second actor a role too */
        cast.push({ name: null, role: part.character === 'girl' ? 'boy' : 'girl' });
      }
    }

    /* ---- ordered action steps from the sentences ---- */
    const groups = buildStepGroups(part.narration || '', cast.map(c => c.name).filter(Boolean), splitter, i);

    beats.push({
      index: i,
      heading: part.title || ('Scene ' + (i + 1)),
      narration: part.narration || '',
      subtitle: (part.subtitle || part.narration || '').trim(),
      setting: part.background || '',
      environment: mapEnv(part.background, i),
      mood: guessMood(body),
      timeOfDay: guessTimeOfDay(body),
      action: groups.length && groups[0].subs.length ? groups[0].subs[0].action : guessAction(body, i),
      expression: guessExpression(body, i),
      camera: 'threequarter',        /* replaced below once steps exist */
      props: guessProps(body),
      cast,
      steps: groups,                 /* Phase 3.5 — sentence groups */
      timing: { duration: Math.max(2, part.duration || 5) },
      audio: { voice: part.voice || null, voiceOn: part.voiceOn !== false }
    });
  });

  /* content-based camera now that steps + cast exist */
  beats.forEach((b, i) => {
    b.camera = guessCameraFor(b.steps || [], b.cast.length, i);
    b.movement = guessMovementFor(b.steps || [], b.camera, i);
  });

  return { schema: SCHEMA_STORYBOARD, title: firstLine, names: storyNames, beats };
}

/* ============================================================
   spec ⇄ scene conversions
   ============================================================ */
export function specToScene(spec, name, mkId) {
  const actors = (spec.actors && spec.actors.length) ? spec.actors : [{}];
  const chars = actors.map((a) => {
    const d = a.dialogue || {};
    const t = a.transform || {};
    return {
      charId: a.charId,
      x: t.x || 0, z: t.z || 0, yaw: t.yaw || 0, scale: t.scale || 1,
      animation: a.action || 'idle',
      expression: a.expression || 'happy',
      narration: d.narration || '',
      subtitle: d.subtitle || '',
      voiceOn: d.voiceOn !== false,
      voice: d.voice || null,
      /* Phase 3.5 (additive — old specs simply don't have these) */
      name: a.name || undefined,
      role: a.role || undefined,
      sequence: Array.isArray(a.sequence) && a.sequence.length ? a.sequence : undefined
    };
  });
  return {
    id: mkId ? mkId() : 'sc' + Math.random().toString(36).slice(2, 9),
    name: name || 'Scene',
    environment: spec.environment.id,
    camera: spec.camera.shot,
    cameraFocus: spec.camera.focus || 0,
    duration: spec.timing.duration,
    chars,
    spec
  };
}

/* Phase pre-5 · auto-suggested BACKGROUND CROWD size for one beat:
   busy public places get people, quiet rooms get none, and the
   script's own words (crowd / market / playground / classroom …
   vs alone / quiet / empty) override the environment default. */
export function suggestExtrasCount(b) {
  const env = b && b.environment || '';
  const text = (((b && b.narration) || '') + ' ' + ((b && b.action) || '') +
                ' ' + ((b && b.sceneDesc) || '')).toLowerCase();
  if (/\b(quiet|alone|empty|silent|by herself|by himself)\b/.test(text)) return 0;
  if (/\b(crowd|market|playground|classroom|party|audience|busy|students|shoppers)\b/.test(text)) return 5;
  switch (env) {
    case 'school':    return 3;
    case 'street':    return 3;
    case 'park':      return 3;
    case 'shop':      return 2;
    case 'office':    return 2;
    case 'livingroom':return 1;
    case 'kitchen':   return 1;
    default:          return 0;   /* studio / bedroom — nobody wanders in */
  }
}

export function buildScenesFromStoryboard(sb, { characters, mkId, castMap: userMap }) {
  /* one stable name→character map for the WHOLE story (Test E).
     Phase pre-5: the user's casting step (userMap) wins over the
     automatic pick — a name mapped to null means "background
     character": never a library actor on stage, it becomes part of
     the auto-generated crowd (extrasCount). */
  const names = [];
  (sb.names || []).forEach(n => names.push(n));
  (sb.beats || []).forEach(b => (b.cast || []).forEach(c => {
    if (c.name && names.indexOf(c.name) < 0) names.push(c.name);
  }));
  /* Phase pre-5: names the user's casting step already decided are
     NOT auto-assigned — assignCast both maps AND renames its picks
     ("Mia" lands on the library character), which would rename the
     wrong character once the userMap overrides the pick. */
  const autoNames = names.filter((n) =>
    !userMap || !Object.prototype.hasOwnProperty.call(userMap, n));
  const castMap = Object.assign(assignCast(autoNames, characters), userMap || {});

  return (sb.beats || []).map((b, i) => {
    const fullCast = (b.cast && b.cast.length) ? b.cast : [{ name: null, role: 'hero' }];
    const isBg = (c) => !!(c.name && userMap && userMap[c.name] === null);
    const bgN = fullCast.filter(isBg).length;
    const cast = fullCast.filter(c => !isBg(c));
    if (!cast.length) cast.push({ name: null, role: 'hero' });
    const n = cast.length;
    const block = blockCast(n);
    const seats = (SEATS[b.environment] || []).slice();
    const groups = (b.steps && b.steps.length)
      ? b.steps
      : [{ text: b.narration, speaker: null, doer: null, expression: b.expression,
           subs: [{ action: b.action || 'idle', enter: false }] }];
    const idxOf = (name) => cast.findIndex(c => c.name && c.name === name);

    /* ---------- timing: each sentence gets the time it needs ---------- */
    const mins = groups.map(groupMin);
    const sumMin = mins.reduce((a, v) => a + v, 0) || 1;
    const dur = Math.max(2, b.timing.duration || 5, sumMin);
    const scale = dur / sumMin;

    /* ---------- flatten groups → timed steps ---------- */
    const steps = [];
    let acc = 0;
    groups.forEach((g, gi) => {
      const gDur = mins[gi] * scale;
      const wSum = g.subs.reduce((a, s) => a + (STEP_W[s.action] || 2), 0) || 1;
      g.subs.forEach((sub, si) => {
        const sDur = gDur * ((STEP_W[sub.action] || 2) / wSum);
        let charIndex;
        const who = sub.doer || g.doer;
        /* a spoken line ALWAYS plays on the speaker, even when the
           sentence is plural ("We are all here!" → still one mouth) */
        const spIdx = (MOUTHY.has(sub.action) && g.speaker) ? idxOf(g.speaker) : -1;
        if (spIdx >= 0) charIndex = spIdx;
        else if (who === 'all') charIndex = -1;
        else {
          /* other steps belong to whoever is nearest to that verb */
          const nm = who || g.speaker;
          charIndex = nm ? idxOf(nm) : 0;
          if (charIndex < 0) charIndex = 0;
        }
        steps.push({
          text: si === 0 ? g.text : '',
          speaker: g.speaker || null,      /* voice + gaze use this */
          charIndex,
          action: sub.action,
          /* emotion follows the ACTION when the verb implies one
             ("…was shocked, then laughed" → surprised, then happy) */
          expression: ACTION_EXPRESSION[sub.action] || g.expression,
          enter: !!sub.enter,
          /* Phase 5 · Test 3 — which object does this step involve?
             (pickup / handover steps get a real 3D prop in the hand) */
          prop: (sub.action === 'pickup' || sub.action === 'handover')
            ? (propKindFor(g.text) || fallbackProp(b.props))
            : null,
          start: acc,
          dur: sDur,
          move: null,
          face: null,
          faceAt: 0
        });
        acc += sDur;
      });
    });

    /* ---------- per-actor moves: enter / sit / stand up ---------- */
    const initial = block.map(p => ({ x: p.x, z: p.z, yaw: p.yaw }));
    const seated = new Array(n).fill(null);
    let seatCursor = 0;
    steps.forEach((st) => {
      const k = st.charIndex;
      const isSit = st.action === 'sitdown' || st.action === 'sit';
      const isStand = st.action === 'standup';
      if (k >= 0 && isSit && seats.length) {
        const base = seats[seatCursor % seats.length];
        const overflow = Math.floor(seatCursor / seats.length);
        seatCursor++;
        /* extra sitters scoot to the right of the seat instead of stacking */
        const yawR = ((base.yaw || 0) * Math.PI) / 180;
        const sx = base.x + Math.cos(yawR) * 0.85 * overflow;
        const sz = base.z - Math.sin(yawR) * 0.85 * overflow;
        const seat = { x: sx, z: sz, yaw: base.yaw, T: base.T };
        st.move = { x: seat.x, z: seat.z, seatT: seat.T };
        st.face = seat.yaw;
        st.faceAt = 0.5;
        seated[k] = seat;
      } else if (k >= 0 && isStand && seated[k]) {
        /* stand up: step forward off the seat, feet on the floor */
        const s = seated[k];
        const fy = ((s.yaw || 0) * Math.PI) / 180;
        st.move = { x: s.x + Math.sin(fy) * 0.55, z: s.z + Math.cos(fy) * 0.55 };
        st.face = s.yaw;
        st.faceAt = 0.55;
        seated[k] = null;
      }
      if (k >= 0 && st.enter) {
        /* enter from off-stage on the near side, walk to the mark */
        const mark = block[k];
        const ex = mark.x >= 0 ? 6.0 : -4.6;
        initial[k] = {
          x: ex, z: mark.z,
          yaw: deg(Math.atan2(mark.x - ex, mark.z - mark.z || 0.001))
        };
        st.move = { x: mark.x, z: mark.z };
        st.face = mark.yaw;         /* arrive, then turn to face the others */
        st.faceAt = 0.62;
      }
    });

    /* ---------- characters + their personal sequences ---------- */
    const actors = cast.map((c, k) => {
      const charId = (c.name && castMap[c.name]) ||
        pickCharFor(c.role || 'hero', i + k, characters) ||
        (characters[0] && characters[0].id);
      const sequence = steps.map(st => {
        const mine = st.charIndex === k || st.charIndex < 0;
        return {
          action: mine ? st.action : (st.speaker ? 'listen' : 'idle'),
          expression: st.expression,
          move: mine && st.move ? { ...st.move } : null,
          face: mine && st.face != null ? st.face : null,
          faceAt: st.faceAt || 0
        };
      });
      const myLines = steps.filter(s => s.charIndex === k && s.text).map(s => s.text);
      const firstLine = myLines[0] || steps.find(s => s.text && s.charIndex < 0)?.text || '';
      const init = initial[k];
      const firstIdx = steps.findIndex(s => s.charIndex === k || s.charIndex < 0);
      return {
        charId,
        name: c.name || undefined,
        role: k === 0 ? 'lead' : 'support',
        action: (firstIdx >= 0 && sequence[firstIdx] && sequence[firstIdx].action) ||
                b.action || 'idle',
        expression: b.expression,
        transform: { x: init.x, z: init.z, yaw: init.yaw, scale: 1 },
        dialogue: {
          narration: myLines.join(' '),
          subtitle: firstLine,
          voiceOn: b.audio.voiceOn,
          voice: b.audio.voice
        },
        sequence
      };
    });

    /* ---------- camera + focus (content-driven) ---------- */
    let shot = b.camera || 'threequarter';
    let focus = 0;
    if (shot === 'closeup') {
      const emo = steps.findIndex(s => s.action === 'surprise' || s.expression === 'sad' || s.expression === 'angry');
      focus = emo >= 0 && steps[emo].charIndex >= 0 ? steps[emo].charIndex : 0;
    } else if (shot === 'ots') {
      const sp = steps.findIndex(s => s.speaker);
      const spIdx = sp >= 0 ? steps[sp].charIndex : 0;
      focus = n > 1 ? (spIdx + 1) % n : 0;      /* shoulder = listener */
    }

    const spec = {
      schema: SCHEMA_SPEC,
      storyboardIndex: b.index,
      mood: b.mood,
      environment: { id: b.environment, timeOfDay: b.timeOfDay },
      camera: { shot, movement: b.movement || 'static', focus },
      props: b.props,
      steps,
      actors,
      /* Phase 4 completion: the parsed SCENE DESCRIPTION rides along
         so the scene editor can show it for review */
      sceneDesc: b.sceneDesc || null,
      timing: { duration: dur }
    };
    const sc = specToScene(spec, b.heading, mkId);
    /* Phase pre-5 · background crowd: user-set beat count (breakdown
       step) or the environment/keyword suggestion, plus one crowd
       member per story character the user cast as background */
    const sug = (b.extrasCount != null) ? b.extrasCount : suggestExtrasCount(b);
    sc.extrasCount = Math.max(0, (sug | 0) + bgN);
    sc.extrasSeed = (i + 1) * 7919 + 13;
    return sc;
  });
}

/* migration: attach a v1 spec to a Phase-2 scene so the renderer
   always has one consistent data contract */
export function normalizeScene(scene) {
  if (scene && !scene.spec && Array.isArray(scene.chars)) {
    scene.spec = {
      schema: SCHEMA_SPEC,
      mood: 'calm',
      environment: { id: scene.environment || 'studio', timeOfDay: 'day' },
      camera: { shot: scene.camera || 'threequarter', movement: 'static', focus: 0 },
      props: [],
      actors: scene.chars.map(c => ({
        charId: c.charId,
        action: c.animation || 'idle',
        expression: c.expression || 'happy',
        transform: { x: c.x || 0, z: c.z || 0, yaw: c.yaw || 0, scale: c.scale || 1 },
        dialogue: {
          narration: c.narration || '',
          subtitle: c.subtitle || '',
          voiceOn: c.voiceOn !== false,
          voice: c.voice || null
        }
      })),
      timing: { duration: scene.duration || 5 }
    };
  }
  return scene;
}
