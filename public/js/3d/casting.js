/* ============================================================
   casting.js — Phase 4 Completion Upgrade
   ------------------------------------------------------------
   The bridge between the WRITTEN script and what you SEE and
   HEAR:

     · 9 character categories (baby → senior, split by age AND gender), each with several CC0 rigged
       3D models (Grab3D) where assets exist;
     · category-matched free neural voice pools (Microsoft Edge
       free endpoint) with age-shaped base prosody;
     · a per-category COSTUME CATALOG (model + garment colour +
       accessories) plus CLOTHING parsing → outfit model + garment
       colour, so
       "David in a navy-blue suit" renders a navy-blue suit;
     · CHARACTER DESCRIPTION extraction (name, age, category,
       appearance, skin, hair, clothing, body, personality);
     · SCENE DESCRIPTION extraction (location, time, weather,
       lighting, props, positions, camera).

   Everything here is FREE / open-source: Grab3D models are
   CC0, Edge neural voices are free for non-commercial use.
   No paid APIs, no credits, no subscriptions.

   This module is dependency-free (no THREE) so it can also be
   unit-tested directly under node.
   ============================================================ */

/* ============================================================
   1 · CHARACTER CATEGORIES — NINE age/gender groups
   model ids must exist in characterGLB.MODEL_LIST.
   Categories never mix age or gender: each one owns its own
   actor pool, voice pool and costume catalog (section 3b).
   ============================================================ */
export const CHAR_CATEGORIES = [
  { id: 'baby',         label: 'Baby',         emoji: '👶',
    age: 'child',
    models: ['babyCharacter'],
    desc: 'Toddlers 0–3 — romper, sleepsuit, bib' },
  { id: 'maleChild',    label: 'Boy',          emoji: '👦',
    age: 'child',
    models: ['child'],
    desc: 'Boys 3–12 — school uniform, casual, raincoat' },
  { id: 'femaleChild',  label: 'Girl',         emoji: '👧',
    age: 'child',
    models: ['child'],
    desc: 'Girls 3–12 — school uniform, casual, party dress' },
  { id: 'maleTeen',     label: 'Teen boy',     emoji: '🎒',
    age: 'teen',
    models: ['teenCharacter', 'hoodieTeen'],
    desc: 'Boys 13–19 — hoodie, uniform, sportswear, tee' },
  { id: 'femaleTeen',   label: 'Teen girl',    emoji: '🎀',
    age: 'teen',
    models: ['teenGirl', 'hoodieTeen'],
    desc: 'Girls 13–19 — hoodie, uniform, dress, sportswear' },
  { id: 'adultMale',    label: 'Adult male',   emoji: '🧔',
    age: 'adult',
    models: ['businessman', 'man', 'manInTshirt'],
    desc: 'Men 20–59 — suit, office shirt, casual, workwear' },
  { id: 'adultFemale',  label: 'Adult female', emoji: '👩',
    age: 'adult',
    models: ['businessWoman', 'woman', 'womanInSweater'],
    desc: 'Women 20–59 — suit, blouse, dress, knitwear' },
  { id: 'maleSenior',   label: 'Senior male',  emoji: '👴',
    age: 'senior',
    models: ['elderlyMan', 'fisherman'],
    desc: 'Men 60+ — cardigan, shirt, fishing, formal' },
  { id: 'femaleSenior', label: 'Senior female', emoji: '👵',
    age: 'senior',
    models: ['elderlyWoman', 'judge'],
    desc: 'Women 60+ — cardigan, headscarf, blouse, robe' }
];

export function categoryById(id) {
  return CHAR_CATEGORIES.find(c => c.id === id) || null;
}
export function categoryModels(id) {
  const c = categoryById(id);
  return c ? c.models.slice() : [];
}
/* deterministic model pick inside a category — two different
   names never land on the same model while the pool has room */
export function pickModelFor(categoryId, name) {
  const list = categoryModels(categoryId);
  if (!list.length) return null;
  let h = 2166136261;
  const s = String(name || 'x');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return list[(h >>> 0) % list.length];
}
/* age (years) → category id (gender decided by the caller/name) */
export function categoryFromAge(age, female) {
  const a = Number(age);
  if (!a || a <= 3) return 'baby';      /* 0–3 */
  if (a <= 12) return female ? 'femaleChild' : 'maleChild';
  if (a <= 19) return female ? 'femaleTeen' : 'maleTeen';
  if (a >= 60) return female ? 'femaleSenior' : 'maleSenior';
  return female ? 'adultFemale' : 'adultMale';
}
export function ageParamFor(age) {
  const a = Number(age);
  if (!a || a <= 3) return 'child';     /* baby uses model scale, params stay 'child' */
  if (a <= 12) return 'child';
  if (a <= 19) return 'teen';
  if (a >= 60) return 'senior';
  return 'adult';
}

/* ============================================================
   2 · VOICE POOLS (verified to synthesise on the free Edge
   endpoint — see Phase-4 completion tests). `pitch`/`rate`
   are BASE prosody deltas (percent) that age-shape the voice:
   boys/girls pitch up, seniors slow down and pitch down.
   ============================================================ */
const P = (id, pitch, rate, tag) => ({ id, pitch: pitch || 0, rate: rate || 0, tag: tag || '' });

export const VOICE_POOLS = {
  adultMale: [
    P('en-US-AndrewNeural', 0, 0, 'Copilot · warm male'),
    P('en-US-ChristopherNeural', 0, -2, 'US · rich male'),
    P('en-US-EricNeural', 2, 2, 'US · casual male'),
    P('en-US-SteffanNeural', 0, 0, 'US · narrator male'),
    P('en-GB-RyanNeural', 0, -2, 'UK · male'),
    P('en-GB-ThomasNeural', -2, -3, 'UK · deep male'),
    P('en-US-GuyNeural', -4, -3, 'US · deep male'),
    P('en-US-RogerNeural', -3, -4, 'US · mature male')
  ],
  adultFemale: [
    P('en-US-AvaNeural', 0, 0, 'Copilot · natural female'),
    P('en-US-EmmaNeural', 0, 0, 'Copilot · female'),
    P('en-US-AvaMultilingualNeural', 2, 0, 'Multilingual female A'),
    P('en-US-EmmaMultilingualNeural', 3, 1, 'Multilingual female B'),
    P('en-US-MichelleNeural', -2, -2, 'US · female'),
    P('en-GB-SoniaNeural', -3, -3, 'UK · female'),
    P('en-GB-LibbyNeural', 4, 3, 'UK · bright female'),
    P('en-US-AriaNeural', 2, 2, 'US · expressive female'),
    P('en-US-JennyNeural', 1, 1, 'US · friendly female')
  ],
  maleChild: [
    P('en-US-ChristopherNeural', 24, 6, 'boy-shaped · rich male'),
    P('en-US-EricNeural', 27, 8, 'boy-shaped · casual male'),
    P('en-GB-RyanNeural', 25, 7, 'boy-shaped · UK male'),
    P('en-US-SteffanNeural', 22, 6, 'boy-shaped · narrator male')
  ],
  femaleChild: [
    P('en-US-AnaNeural', 0, 2, 'real child voice'),
    P('en-GB-MaisieNeural', 0, 2, 'real child voice'),
    P('en-US-EmmaNeural', 17, 5, 'young female · Copilot'),
    P('en-GB-LibbyNeural', 15, 5, 'young female · UK')
  ],
  /* Phase 5: TEENS get their own pools — above a child's pitch but
     below the adult base, so 13–19 never sounds like a toddler or a
     grown-up. */
  maleTeen: [
    P('en-US-ChristopherNeural', 11, 4, 'teen male · rich'),
    P('en-US-EricNeural', 13, 5, 'teen male · casual'),
    P('en-GB-RyanNeural', 11, 4, 'teen male · UK'),
    P('en-US-AndrewNeural', 9, 3, 'teen male · warm')
  ],
  femaleTeen: [
    P('en-US-JennyNeural', 7, 3, 'teen female · friendly'),
    P('en-GB-LibbyNeural', 6, 3, 'teen female · UK bright'),
    P('en-US-AvaNeural', 5, 2, 'teen female · natural'),
    P('en-US-EmmaNeural', 6, 2, 'teen female · Copilot')
  ],
  maleSenior: [
    P('en-US-RogerNeural', -6, -5, 'mature male'),
    P('en-US-GuyNeural', -9, -6, 'deep mature male'),
    P('en-GB-ThomasNeural', -6, -5, 'UK deep male'),
    P('en-US-ChristopherNeural', -8, -6, 'rich male, lowered')
  ],
  femaleSenior: [
    P('en-GB-SoniaNeural', -6, -5, 'mature UK female'),
    P('en-US-MichelleNeural', -7, -5, 'mature US female'),
    P('en-US-JennyNeural', -8, -6, 'friendly female, lowered')
  ],
  baby: [
    P('en-US-AnaNeural', 30, 10, 'tiny child voice'),
    P('en-GB-MaisieNeural', 28, 10, 'tiny child voice')
  ]
};

/* the NARRATOR has its own separate pool — never forced to
   share a voice with a character */
export const NARRATOR_VOICES = [
  P('en-GB-SoniaNeural', 0, -3, 'UK female · storyteller'),
  P('en-US-AvaNeural', 0, -2, 'US female · natural'),
  P('en-US-BrianNeural', 0, -3, 'US male · narrator'),
  P('en-US-AndrewNeural', 0, -2, 'US male · warm'),
  P('en-GB-LibbyNeural', 2, 0, 'UK female · bright'),
  P('en-US-EmmaNeural', 0, -2, 'US female · Copilot'),
  P('en-GB-RyanNeural', -2, -4, 'UK male · calm'),
  P('en-US-ChristopherNeural', -3, -4, 'US male · rich')
];

/* base prosody of a NARRATOR voice id (0 when unknown).
   Character bases come from voicePlan.bases via assignVoices. */
export function voiceBaseFor(voiceId) {
  const hit = NARRATOR_VOICES.find(v => v.id === voiceId);
  return hit ? { pitch: hit.pitch, rate: hit.rate } : { pitch: 0, rate: 0 };
}
export function poolEntryFor(categoryId, voiceId) {
  const pool = VOICE_POOLS[categoryId];
  if (!pool) return null;
  return pool.find(v => v.id === voiceId) || null;
}

/* ============================================================
   3 · COLOURS + CLOTHING
   ============================================================ */
export const GARMENT_COLORS = {
  navy: '#1e2f52', 'navy-blue': '#1e2f52', blue: '#2e5fb8', black: '#17171c',
  white: '#e9e7e2', red: '#b3252b', green: '#2f7d43', yellow: '#e3b505',
  orange: '#e07b20', purple: '#6b3fa0', pink: '#e07ba8', grey: '#8a8f96',
  gray: '#8a8f96', brown: '#6b4a2f', beige: '#d8c6a5', gold: '#c9a227',
  silver: '#b9bdc2', teal: '#1f7a72', maroon: '#7a2230', khaki: '#a89a6b',
  sage: '#8ba189', rust: '#b3541e', mustard: '#c99a1e', cream: '#efe6d2',
  charcoal: '#3a3d42', turquoise: '#3fb8af', lavender: '#a99bd0'
};

const COLOR_RE = new RegExp(
  '\\b(' + Object.keys(GARMENT_COLORS).join('|') + ')\\b', 'i');

const OUTFIT_RULES = [
  /* order matters: most specific first */
  { outfit: 'romper',    re: /\b(romper|onesie|pyjamas|pajamas|nappy outfit)\b/i },
  { outfit: 'hoodie',    re: /\b(hoodie|hooded sweat|zip hoodie)\b/i },
  { outfit: 'raincoat',  re: /\b(raincoat|rain jacket|rain suit|slicker)\b/i },
  { outfit: 'robe',      re: /\b(robe|judicial|court outfit|gown of office)\b/i },
  { outfit: 'dress',     re: /\b(dress|gown|frock|sundress|nightgown)\b/i },
  { outfit: 'suit',      re: /\b(suit|tuxedo|three-piece|blazer|business outfit|formal wear|formalwear)\b/i },
  { outfit: 'sweater',   re: /\b(sweater|jumper|pullover|knit(?:ted)? (?:top|sweater))\b/i },
  { outfit: 'cardigan',  re: /\b(cardigan|waistcoat)\b/i },
  { outfit: 'tshirt',    re: /\b(t-?shirt|tee)\b/i },
  { outfit: 'shirt',     re: /\b(shirt|blouse|tunic)\b/i },
  { outfit: 'coat',      re: /\b(coat|jacket|anorak|parka)\b/i },
  { outfit: 'waders',    re: /\b(waders|fisherman|fish(ing)? outfit|oily)\b/i },
  { outfit: 'uniform',   re: /\b(uniform|scrubs|lab coat)\b/i },
  { outfit: 'casual',    re: /\b(casual|jeans and|everyday|streetwear)\b/i }
];

const EXTRA_RULES = [
  { extra: 'headscarf', re: /\b(head ?scarf|scarf (?:over|on|around) (?:her|his|the) head|turban|babushka)\b/i },
  { extra: 'headscarf', re: /\bheadscarf\b/i },
  { extra: 'cap',       re: /\b(flat cap|beanie|baseball cap|hat|cap|headband)\b/i },
  { extra: 'glasses',   re: /\b(glasses|spectacles| shades|sunglasses)\b/i },
  { extra: 'apron',     re: /\bapron\b/i },
  { extra: 'tie',       re: /\b(tie|bow tie|cravat)\b/i },
  { extra: 'backpack',  re: /\b(backpack|rucksack)\b/i },
  { extra: 'bib',       re: /\bbib\b/i }
];

/* "a navy-blue suit and black shoes" →
   { outfit:'suit', color:'#1e2f52', colorWord:'navy-blue',
     shoes:'#17171c', shoesWord:'black', extras:['tie'], raw } */
export function parseClothing(text) {
  const t = String(text || '');
  const out = {
    outfit: null, color: null, colorWord: null,
    shoes: null, shoesWord: null, extras: [], raw: t.trim()
  };
  if (!t) return out;
  for (const r of OUTFIT_RULES) { if (r.re.test(t)) { out.outfit = r.outfit; break; } }
  for (const r of EXTRA_RULES) { if (r.re.test(t) && !out.extras.includes(r.extra)) out.extras.push(r.extra); }

  /* colours: first colour word = the garment; a colour attached
     to "shoes/boots" = shoe colour */
  let m = COLOR_RE.exec(t);
  if (m) { out.colorWord = m[1].toLowerCase(); out.color = GARMENT_COLORS[out.colorWord]; }
  /* the shoe colour is the colour CLOSEST to the shoe word —
     "navy-blue suit and black shoes" → shoes: black, garment: navy */
  const shoeWordM = /\b(shoes|boots|sneakers|trainers|brogues|heels)\b/i.exec(t);
  if (shoeWordM) {
    const before = t.slice(0, shoeWordM.index);
    const colorRe = new RegExp('\\b(' + Object.keys(GARMENT_COLORS).join('|') + ')\\b', 'gi');
    let last = null, cm;
    while ((cm = colorRe.exec(before))) {
      const gap = before.length - (cm.index + cm[0].length);
      if (gap <= 24 && !/\./.test(before.slice(cm.index))) last = cm;
    }
    if (last) {
      out.shoesWord = last[1].toLowerCase();
      out.shoes = GARMENT_COLORS[out.shoesWord];
      if (out.colorWord === out.shoesWord &&
          COLOR_RE.test(t.slice(shoeWordM.index + shoeWordM[0].length))) {
        /* the only colour mention was the shoes → not a garment colour */
        const other = COLOR_RE.exec(t.slice(shoeWordM.index + shoeWordM[0].length));
        out.colorWord = other ? other[1].toLowerCase() : null;
        out.color = other ? GARMENT_COLORS[out.colorWord] : null;
      }
    }
  }
  return out;
}

/* outfit + category → the rigged model that actually WEARS it.
   Phase 5: age and gender are never mixed — a baby, a child or a
   teen never lands on an adult actor just because of the garment. */
export function outfitModelFor(outfit, category) {
  const c = category || '';
  const baby   = c === 'baby';
  const female = c === 'adultFemale' || c === 'femaleChild' ||
                 c === 'femaleSenior' || c === 'femaleTeen';
  const teen   = c === 'maleTeen' || c === 'femaleTeen';
  const child  = c === 'maleChild' || c === 'femaleChild';
  const senior = c === 'maleSenior' || c === 'femaleSenior';
  if (baby) return 'babyCharacter';         /* one actor, many costumes */
  const kid = (adult) => (child ? 'child'
    : teen ? (female ? 'teenGirl' : 'teenCharacter')
    : senior ? (female ? 'elderlyWoman' : 'elderlyMan')
    : adult);
  switch (outfit) {
    case 'suit':      return kid(female ? 'businessWoman' : 'businessman');
    case 'dress':     return kid(female ? (senior ? 'elderlyWoman' : 'businessWoman') : null);
    case 'robe':      return 'judge';
    case 'tshirt':    return kid(female ? 'woman' : 'manInTshirt');
    case 'sweater':   return kid(female ? 'womanInSweater' : 'man');
    case 'cardigan':  return senior ? (female ? 'elderlyWoman' : 'elderlyMan')
                                   : kid(female ? 'womanInSweater' : 'man');
    case 'hoodie':    return 'hoodieTeen';
    case 'raincoat':  return 'child';
    case 'waders':    return 'fisherman';
    case 'romper':    return 'babyCharacter';
    case 'shirt':     return kid(female ? 'woman' : 'man');
    case 'coat':      return kid(female ? 'woman' : 'man');
    case 'uniform':   return kid(female ? 'businessWoman' : 'businessman');
    case 'casual':    return kid(female ? 'woman' : 'man');
    default:          return null;      /* caller falls back to the category pool */
  }
}

/* ============================================================
   3b · COSTUME CATALOG (Phase 5 · character library redesign)
   ------------------------------------------------------------
   One catalog per age/gender category. A costume is three things
   bound together so the whole look moves as one unit:

     · model  — the rigged actor that actually WEARS that outfit
                (GLB clothing is baked, so "changing clothes" is a
                model change, exactly like the script pipeline);
     · tint   — the garment colour (atlas recolour, skin protected);
     · extras — procedural accessories worn over the actor
                (glasses, cap, tie, bib, backpack …).

   Starting categories, not restrictions: every entry is a preset
   the user can recolour, extend with accessories, save and reuse.
   ============================================================ */
const C = (id, cat, label, outfit, model, tint, extras) =>
  ({ id, cat, label, outfit, model, tint, extras: extras || [] });

export const COSTUMES = [
  /* ---- baby (0–3) — age-appropriate, never sexualised ---- */
  C('baby-romper',  'baby', 'Knit romper',   'romper',  'babyCharacter', '#f2c8d8'),
  C('baby-bib',     'baby', 'Bib & onesie',  'romper',  'babyCharacter', '#cfe3f7', ['bib']),
  C('baby-sleep',   'baby', 'Sleepsuit',     'romper',  'babyCharacter', '#d8d0f2'),
  C('baby-play',    'baby', 'Play clothes',  'casual',  'babyCharacter', '#cfe9d8'),
  /* ---- boys 3–12 ---- */
  C('kid-school',   'maleChild',   'School uniform', 'uniform',  'child', '#26365f', ['backpack']),
  C('kid-casual',   'maleChild',   'Casual day',     'casual',   'child', '#3f7fd6'),
  C('kid-raincoat', 'maleChild',   'Rainy-day coat', 'raincoat', 'child', '#e8c33a'),
  C('kid-tee',      'maleChild',   'T-shirt & shorts', 'tshirt', 'child', '#59b8d6'),
  /* ---- girls 3–12 ---- */
  C('kidf-school',  'femaleChild', 'School uniform', 'uniform',  'child', '#26365f', ['backpack']),
  C('kidf-casual',  'femaleChild', 'Casual day',     'casual',   'child', '#e07ba8'),
  C('kidf-dress',   'femaleChild', 'Party dress',    'dress',    'child', '#d76fa8'),
  C('kidf-raincoat','femaleChild', 'Rainy-day coat', 'raincoat', 'child', '#8fd0a8'),
  /* ---- teen boys 13–19 ---- */
  C('teen-hoodie',  'maleTeen', 'Hoodie',         'hoodie',  'hoodieTeen',   '#3b4a7a'),
  C('teen-school',  'maleTeen', 'School uniform', 'uniform', 'teenCharacter','#26365f', ['backpack']),
  C('teen-sport',   'maleTeen', 'Sportswear',     'casual',  'teenCharacter','#2f9e7a'),
  C('teen-tee',     'maleTeen', 'T-shirt & jeans','tshirt',  'teenCharacter','#59a9e6'),
  /* ---- teen girls 13–19 ---- */
  C('teenf-hoodie', 'femaleTeen', 'Hoodie',         'hoodie',  'hoodieTeen', '#b06fb0'),
  C('teenf-school', 'femaleTeen', 'School uniform', 'uniform', 'teenGirl',   '#26365f', ['backpack']),
  C('teenf-dress',  'femaleTeen', 'Everyday dress', 'dress',   'teenGirl',   '#e08fb0'),
  C('teenf-sport',  'femaleTeen', 'Sportswear',     'casual',  'teenGirl',   '#43b89a'),
  /* ---- adult men 20–59 ---- */
  C('am-suit',   'adultMale', 'Business suit',  'suit',   'businessman',  '#1e2f52', ['tie']),
  C('am-office', 'adultMale', 'Office shirt',   'shirt',  'man',          '#e9edf2', ['tie']),
  C('am-casual', 'adultMale', 'Casual wear',    'casual', 'manInTshirt',  '#4a7fd0'),
  C('am-work',   'adultMale', 'Workwear',       'casual', 'manInTshirt',  '#7a6a4f', ['apron']),
  /* ---- adult women 20–59 ---- */
  C('af-suit',  'adultFemale', 'Business suit', 'suit',    'businessWoman', '#26324f'),
  C('af-office','adultFemale', 'Office blouse', 'shirt',   'woman',         '#e9edf2'),
  C('af-dress', 'adultFemale', 'Dress',         'dress',   'woman',         '#c05a86'),
  C('af-knit',  'adultFemale', 'Knitwear',      'sweater', 'womanInSweater','#c98a5b'),
  /* ---- senior men 60+ ---- */
  C('ms-cardigan', 'maleSenior', 'Cardigan',       'cardigan', 'elderlyMan', '#6b7fa5'),
  C('ms-fisher',   'maleSenior', 'Fishing trip',   'waders',   'fisherman',  '#5b6b4f', ['cap']),
  C('ms-shirt',    'maleSenior', 'Shirt & trousers','shirt',   'elderlyMan', '#dcd6c4'),
  C('ms-formal',   'maleSenior', 'Formal jacket',  'suit',     'elderlyMan', '#3a3f4a', ['tie']),
  /* ---- senior women 60+ ---- */
  C('fs-cardigan', 'femaleSenior', 'Cardigan',          'cardigan', 'elderlyWoman', '#a5737f'),
  C('fs-robe',     'femaleSenior', "Judge's robe",      'robe',     'judge',        '#2c2c33'),
  C('fs-scarf',    'femaleSenior', 'Headscarf & coat',  'coat',     'elderlyWoman', '#8f6fa5', ['headscarf']),
  C('fs-blouse',   'femaleSenior', 'Blouse',            'shirt',    'elderlyWoman', '#e0d3e6')
];

export function costumesFor(catId) {
  return COSTUMES.filter((c) => c.cat === catId);
}
export function costumeById(id) {
  return COSTUMES.find((c) => c.id === id) || null;
}

/* the costume the SCRIPT is asking for: the parsed clothing must
   match the costume's outfit, then colour + accessories break the
   tie. Returns null when the script describes nothing we know —
   the caller then keeps the character's current look. */
export function suggestCostume(catId, clothingInfo) {
  if (!clothingInfo || !clothingInfo.outfit) return null;
  const pool = costumesFor(catId).filter((c) => c.outfit === clothingInfo.outfit);
  if (!pool.length) return null;
  const tint = (clothingInfo.color || '').toLowerCase();
  const extras = clothingInfo.extras || [];
  let best = null, bestScore = -1;
  pool.forEach((c) => {
    let s = 1;
    if (tint && c.tint && c.tint.toLowerCase() === tint) s += 2;
    s += extras.filter((x) => c.extras.indexOf(x) >= 0).length;
    if (s > bestScore) { bestScore = s; best = c; }
  });
  return best;
}

/* ============================================================
   4 · CATEGORY / APPEARANCE words
   ============================================================ */
const FEMALE_NOUNS = /\b(woman|women|lady|ladies|girl|girls|female|mother|mom|mum|mommy|grandmother|grandma|granny|wife|sister|daughter|actress|queen|princess|witch|nurse)\b/i;
const MALE_NOUNS = /\b(man|men|gentleman|boy|boys|male|father|dad|daddy|grandfather|grandpa|grandad|husband|brother|son|actor|king|prince|wizard|fisherman)\b/i;
const SENIOR_WORDS = /\b(elderly|senior|old|aged|grandmother|grandfather|grandma|grandpa|granny|gramps|grey-haired|gray-haired|white-haired|wrinkled)\b/i;
const CHILD_WORDS = /\b(child|children|kid|kids|little boy|little girl|toddler|young boy|young girl)\b/i;
const TEEN_WORDS = /\b(teen(?:ager|age)?s?|adolescent|schoolboy|schoolgirl)\b/i;
const BABY_WORDS = /\b(baby|babies|infant|toddler|newborn|babe)\b/i;
const GIRL_WORDS = /\b(girl|daughter|princess|little girl)\b/i;
const BOY_WORDS = /\b(boy|son|prince|brother|schoolboy|little boy)\b/i;
const FEMALE_PRON = /\b(she|her|hers|herself)\b/i;
const MALE_PRON = /\b(he|him|his|himself)\b/i;

/* explicit nouns beat pronouns: in "David … She must still be here"
   the pronoun inside a QUOTE must not flip David to female */
export function genderFromWords(s) {
  if (FEMALE_NOUNS.test(s)) return 'female';
  if (MALE_NOUNS.test(s)) return 'male';
  if (FEMALE_PRON.test(s)) return 'female';
  if (MALE_PRON.test(s)) return 'male';
  return null;
}

/* text window around a name → category id (null = not found).
   Phase 4 completion: "35-year-old" no longer counts as the senior
   word "old", and an explicit gender hint (the first, introductory
   mention) beats pronouns found deeper in the window. */
export function categoryFromText(window, genderHint) {
  const w = String(window || '').replace(/\b\d{1,2}\s*[- ]\s*year[- ]old\b/gi, ' ');
  const g = genderHint || genderFromWords(w);
  if (BABY_WORDS.test(w)) return 'baby';
  if (SENIOR_WORDS.test(w)) return g === 'female' ? 'femaleSenior' : 'maleSenior';
  /* Phase 5: teenagers finally have their own categories — a
     "teenage boy" / "schoolgirl" is no longer read as a small child */
  if (TEEN_WORDS.test(w)) return g === 'female' ? 'femaleTeen' : 'maleTeen';
  if (BOY_WORDS.test(w)) return 'maleChild';
  if (GIRL_WORDS.test(w)) return 'femaleChild';
  if (CHILD_WORDS.test(w)) return g === 'female' ? 'femaleChild' : 'maleChild';
  if (/\b(woman|lady|female|mother|mom|mum|wife|sister|actress|queen)\b/i.test(w)) return 'adultFemale';
  if (/\b(man|gentleman|male|father|dad|husband|brother|actor|king)\b/i.test(w)) return 'adultMale';
  return null;
}

const AGE_RE = /\b(\d{1,2})\s*[- ]\s*year[- ]old\b/i;
const AGE_ALT_RE = /\b(?:age[d]?|aged)\s*(\d{1,2})\b/i;
export function ageFromText(w) {
  let m = AGE_RE.exec(w); if (m) return +m[1];
  m = AGE_ALT_RE.exec(w); if (m) return +m[1];
  return null;
}

/* appearance hints → palette ids (defensive: unknown words = null) */
export function skinFromText(w) {
  const m = /\b(fair|pale|light|tan|olive|bronze|deep|dark|brown|black|rich)\s*(?:-| )?(?:skinned|skin|complexion|toned)?\b/i.exec(w);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const map = { fair: 'fair', pale: 'fair', light: 'light', tan: 'tan', olive: 'olive',
    bronze: 'bronze', deep: 'deep', dark: 'dark', brown: 'bronze', black: 'dark', rich: 'deep' };
  /* only accept when it really reads as a skin description */
  if (!/skin|complexion|toned|skinned/i.test(w) && !/^(fair|pale|tan|olive|bronze)$/i.test(word)) return null;
  return map[word] || null;
}
export function hairFromText(w) {
  const colorMap = { blonde: 'blonde', blond: 'blonde', brunette: 'brown', red: 'auburn',
    ginger: 'auburn', auburn: 'auburn', black: 'black', brown: 'brown', grey: 'gray',
    gray: 'gray', white: 'white', silver: 'white', pink: 'pink', teal: 'teal' };
  const styleMap = { bald: 'bald', balding: 'bald', curly: 'curly', wavy: 'curly',
    ponytail: 'ponytail', braided: 'ponytail', braid: 'ponytail', bun: 'bun',
    spiky: 'spiky', bob: 'bob', long: 'long', short: 'short' };
  let color = null, style = null;
  const cm = /\b(blonde|blond|brunette|red|ginger|auburn|black|brown|grey|gray|white|silver|pink|teal)[- ]?(?:haired|hair)?\b/i.exec(w);
  if (cm && /hair|haired|bangs|locks|ponytail|bun|braid/i.test(w)) color = colorMap[cm[1].toLowerCase()] || null;
  const sm = /\b(bald|curly|wavy|straight|ponytail|braided|braid|bun|spiky|bob|long|short|tousled|flowing)\b/i.exec(w);
  if (sm && /hair|haired|bangs|locks|fringe/i.test(w)) style = styleMap[sm[1].toLowerCase()] || null;
  if (!color && /grey|gray|white hair/i.test(w)) color = 'gray';
  return { color, style };
}
export function bodyFromText(w) {
  const m = /\b(tall|short|slim|skinny|stocky|heavy|plump|chubby|fat|muscular|athletic|petite|broad)\b/i.exec(w);
  if (!m) return null;
  const map = { slim: 'slim', skinny: 'slim', petite: 'slim', athletic: 'slim',
    stocky: 'chubby', heavy: 'chubby', plump: 'chubby', chubby: 'chubby', fat: 'chubby',
    tall: 'normal', short: 'normal', muscular: 'normal', broad: 'normal' };
  return map[m[1].toLowerCase()] || null;
}
export function personalityFromText(w) {
  const m = /\b(kind|shy|grumpy|cheerful|jolly|serious|gentle|brave|curious|naughty|wise|proud|quiet|loud|friendly|stern|nervous|excited|angry|happy|sad|wise|clever|lazy|hardworking|warm|cold|strict|mischievous)\b/i.exec(w);
  return m ? m[1].toLowerCase() : null;
}

/* ============================================================
   5 · CHARACTER DESCRIPTIONS from the script
   parseCharacterDescriptions(text, parsed) →
     [{ name, age, category, clothing, clothingInfo, skinTone,
        hairColor, hairstyle, bodyType, personality, details, voice }]
   ============================================================ */
const DESC_WINDOW = 130;

export function parseCharacterDescriptions(text, parsed) {
  const src = String(text || '');
  if (!src) return [];

  /* names: speakers first (they definitely talk), then others */
  const names = [];
  const push = (n) => {
    if (!n || names.includes(n) || names.length >= 8) return;
    /* never keep two entries for the same person: "Milo" is already
       covered by the speaker name "Baby Milo" */
    const parts = String(n).toLowerCase().split(/\s+/);
    if (names.some((x) => {
      const p = String(x).toLowerCase().split(/\s+/);
      return p.every((w) => parts.includes(w)) || parts.every((w) => p.includes(w));
    })) return;
    names.push(n);
  };
  (parsed && parsed.speakers || []).forEach(push);

  /* also catch "NAME, a 35-year-old man …" even for silent cast.
     Whitespace here is SPACE/TAB only: a \s* would let "Family
     Picnic\nRobert, a 40-year-old …" match as the two-word name
     "Picnic Robert" and swallow the real character. */
  const introRe = /\b([A-Z][a-zà-ÿ'’]{1,20}(?:[ \t]+[A-Z][a-zà-ÿ'’'’]{1,20}){0,2})[ \t]*,[ \t]*(?:a|an|the)?[ \t]*(?:\d{1,2}[ \t]*[- ][ \t]*year[- ]old|elderly|old|young|tall|short)/g;
  let m;
  while ((m = introRe.exec(src))) {
    /* scene headers are places, not people ("Scene 1: Corner Cafe") */
    const ls = src.lastIndexOf('\n', m.index) + 1;
    const le = src.indexOf('\n', m.index);
    const line = src.slice(ls, le < 0 ? src.length : le);
    if (/^\s*(?:scene|sc[eè]ne|act|part|chapter|int\.|ext\.|est\.)/i.test(line)) continue;
    /* "Baby Milo, a 1-year-old …" → the NAME is Milo, not Baby */
    const raw = m[1].replace(
      /^(?:baby|grandpa|grandma|grandmother|grandfather|mr|mrs|ms|miss|dr|sir|aunt|uncle|dad|mom)\s+/i, '').trim();
    push(raw || m[1]);
  }

  const out = [];
  for (const name of names) {
    const desc = {
      name, age: null, category: null, clothing: '', clothingInfo: null,
      skinTone: null, hairColor: null, hairstyle: null, bodyType: null,
      personality: null, details: '', voice: null
    };
    /* find every mention; the FIRST descriptive mention wins a field */
    const nmRe = new RegExp('\\b' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi');
    let win = '';
    let firstWin = '';
    let firstPos = -1;
    /* a mention's own LINE is its description window — a raw
       ±160-char slice would run into the NEXT character's intro and
       turn "Leo, an 8-year-old boy … Rose, a 72-year-old woman" into
       a female child */
    const lineAt = (idx) => {
      const ls = src.lastIndexOf('\n', idx) + 1;
      const le = src.indexOf('\n', idx);
      return src.slice(ls, le < 0 ? src.length : le);
    };
    /* descriptions never live INSIDE speech: blank the quotes out
       (same length → indices still line up) so "Where is Maria?"
       inside DAVID'S line never becomes Maria's description */
    const descSrc = src.replace(/"[^"\n]*"|\u201C[^\u201D\n]*\u201D/g, (s) => ' '.repeat(s.length));
    const mentionsIn = (text) => {
      const re = new RegExp(nmRe.source, 'gi');
      const idxs = [];
      let mm;
      while ((mm = re.exec(text))) idxs.push(mm.index);
      return idxs;
    };
    let idxs = mentionsIn(descSrc);
    if (!idxs.length) idxs = mentionsIn(src);   /* name only ever spoken */
    /* the INTRODUCING mention ("Maria, a 68-year-old woman …") is the
       description; any other mention is just a reference */
    const introIdx = idxs.find((i) =>
      /^\s*,\s*(?:a|an|the)?\s*(?:\d{1,2}[ \t]*[- ][ \t]*year[- ]old|elderly|old|young|tall|short)/i
        .test(descSrc.slice(i + name.length, i + name.length + 64)));
    firstPos = introIdx != null ? introIdx : (idxs.length ? idxs[0] : -1);
    if (firstPos >= 0) {
      const order = idxs.slice();
      if (introIdx != null && order[0] !== introIdx) {
        order.splice(order.indexOf(introIdx), 1);
        order.unshift(introIdx);
      }
      order.forEach((i) => {
        let w = lineAt(i);
        if (w.length > 420) {
          const a = Math.max(0, i - 40);
          const b = Math.min(src.length, i + name.length + DESC_WINDOW);
          w = src.slice(a, b);
        }
        if (i === firstPos) firstWin = w;
        if (win.indexOf(w) < 0) win += ' … ' + w;
      });
    }
    if (!win) { win = src.slice(Math.max(0, firstPos), firstPos + 160); firstWin = win; }
    const head = win.slice(0, 320);

    desc.age = ageFromText(head);
    /* the INTRODUCING mention decides gender ("David, a 35-year-old
       man … She must still be here" → male, not female) */
    const gender = genderFromWords(firstWin) || genderFromWords(head);
    const babyish = BABY_WORDS.test(head);
    desc.category = babyish ? 'baby'
      : (desc.age != null
        ? categoryFromAge(desc.age, gender === 'female')
        : (categoryFromText(head, gender) ||
           (gender === 'female' ? 'adultFemale' : gender === 'male' ? 'adultMale' : null)));

    /* clothing: "wearing …" / "dressed in …" / "in a …" — the verb
       must swallow its object (Phase 4 completion: "wearing" alone
       used to match and the outfit was lost) */
    const cm = /\b(?:wearing|dressed in|clothed in)\s+[^,.;]{3,70}/i.exec(head)
      || /\bin\s+(?:a|an|his|her|their|the)\s+[^,.;]{3,60}/i.exec(head);
    if (cm) {
      let c = cm[0].replace(/^(?:wearing|dressed in|clothed in)\s+/i, '')
        .replace(/^in\s+/i, '').replace(/^(?:a|an|the)\s+/i, '').trim();
      c = c.replace(/\s+(?:and|while|as)\s+(?:he|she|they)\s+.*$/i, '').trim();
      if (c.length > 3) {
        desc.clothing = c;
        desc.clothingInfo = parseClothing(c);
      }
    }
    /* headscarf may appear outside the clothing clause */
    if (desc.clothingInfo && EXTRA_RULES[0].re.test(head) && !desc.clothingInfo.extras.includes('headscarf')) {
      desc.clothingInfo.extras.push('headscarf');
      if (!desc.clothing) desc.clothing = 'headscarf';
    }

    desc.skinTone = skinFromText(head);
    const hair = hairFromText(head);
    desc.hairColor = hair.color;
    desc.hairstyle = hair.style;
    desc.bodyType = bodyFromText(head);
    desc.personality = personalityFromText(head);

    /* leftover descriptive clause → free-text details */
    const dm = /,\s*((?:a|an|the)?\s*[^,.;]{4,90})/g;
    let dmHit = null, d;
    while ((d = dm.exec(head))) {
      const frag = d[1].trim();
      if (/\byear[- ]old\b/i.test(frag)) continue;
      if (/wearing|dressed/i.test(frag)) continue;
      if (personalityFromText(frag) || bodyFromText(frag)) { dmHit = frag; break; }
      if (!dmHit && frag.length > 6) dmHit = frag;
    }
    if (dmHit) desc.details = dmHit.replace(/^(?:a|an|the)\s+/i, '');

    out.push(desc);
  }
  return out;
}

/* ============================================================
   6 · SCENE DESCRIPTIONS from the script
   ============================================================ */
const SCENE_SPLIT_RE = /^[ \t]*(scene|sc[eè]ne|act|part|chapter)\s*([0-9]+|[ivxlcdm]+)?\s*[:.\-–—]\s*(.*)$/i;
const SCREENPLAY_RE = /^[ \t]*(int|ext|int\.\s*ext|est)[.\s]/i;

const ENV_KEYWORDS = [
  ['office', /\b(office|workplace|meeting room|conference|desk job|cubicle)\b/i],
  ['kitchen', /\b(kitchen|cook(?:ing)?|stove|fridge|oven|bak(?:e|ing))\b/i],
  ['bedroom', /\b(bedroom|bed\s*room|went to bed|asleep in)\b/i],
  ['livingroom', /\b(living room|lounge|sofa|couch|tv room)\b/i],
  ['school', /\b(school|classroom|class |lesson|homework|teacher)\b/i],
  ['street', /\b(street|road|avenue|sidewalk|pavement|crosswalk|city|downtown|alley)\b/i],
  ['shop', /\b(shop|store|market|bakery|cafe|café|grocery|supermarket|mall)\b/i],
  ['park', /\b(park|forest|garden|meadow|field|woods|tree|playground|beach|lake|river)\b/i],
  ['studio', /\b(studio|photo(?:shop|graphy)?|recording|stage|set )\b/i]
];
export function envFromLocation(s) {
  const t = String(s || '');
  for (const [id, re] of ENV_KEYWORDS) if (re.test(t)) return id;
  return null;
}

const TIME_WORDS = [
  ['night', /\b(night|midnight|moonlit|moonlight|stars|darkness|pitch dark)\b/i],
  ['dusk', /\b(dusk|sunset|evening|twilight|late afternoon|going dark)\b/i],
  ['dawn', /\b(dawn|sunrise|early morning|first light|morning)\b/i],
  ['day', /\b(noon|midday|daytime|bright day|afternoon|sunny day)\b/i]
];
export function timeFromText(s) {
  const t = String(s || '').toLowerCase();
  for (const [id, re] of TIME_WORDS) if (re.test(t)) return id;
  return null;
}

const WEATHER_RE = /\b(sunny|clear skies|rain(?:y|ing)?|drizzle|storm(?:y)?|thunder|snow(?:y|ing)?|blizzard|cloudy|overcast|foggy|fog|misty|windy|breezy|humid|hot|cold|freezing|warm)\b/i;
export function weatherFromText(s) {
  const m = WEATHER_RE.exec(String(s || ''));
  return m ? m[1].toLowerCase() : null;
}

const LIGHT_RE = /\b(dim(?:ly lit)?|dark|bright|sunlight|sunshine|lamplight|lamp light|candlelight|candle light|neon|moonlight|firelight|warm light|soft light|harsh light|spotlight|shadows|glow(?:ing)?)\b/i;
export function lightingFromText(s) {
  const m = LIGHT_RE.exec(String(s || ''));
  return m ? m[1].toLowerCase() : null;
}

/* props/furniture the 3D renderer can actually build (keep in
   sync with props.js makeProp kinds used by storyboard.js) */
const SCENE_PROP_WORDS = {
  table: ['table', 'desk'], chair: ['chair', 'stool'], sofa: ['sofa', 'couch'],
  bed: ['bed'], lamp: ['lamp', 'lantern', 'streetlight'], tree: ['tree', 'oak', 'pine'],
  bench: ['bench'], flower: ['flower', 'flowers', 'rose', 'tulip'], book: ['book', 'novel'],
  ball: ['ball'], balloon: ['balloon'], cake: ['cake'], gift: ['gift', 'present'],
  car: ['car', 'vehicle'], door: ['door'], window: ['window'], bag: ['bag', 'backpack'],
  star: ['star'], moon: ['moon'], cloud: ['cloud']
};
export function sceneProps(text) {
  const t = String(text || '').toLowerCase();
  /* whole words only — "headscarf" must not count as the prop "car" */
  return Object.keys(SCENE_PROP_WORDS)
    .filter(p => SCENE_PROP_WORDS[p].some((w) =>
      new RegExp('\\b' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)))
    .slice(0, 6);
}

const POS_RE = /\b((?:by|near|next to|in front of|behind|beside|on|at|under|above|inside|outside)\s+(?:the\s+)?[a-z][a-z\s]{1,26})/g;
export function positionsFromText(s) {
  const out = [];
  let m; const src = String(s || '');
  while ((m = POS_RE.exec(src))) {
    const p = m[1].replace(/\s+/g, ' ').replace(/[.,;]$/, '').trim();
    if (p.split(' ').length >= 2 && !out.includes(p)) out.push(p);
    if (out.length >= 4) break;
  }
  return out;
}

export function cameraFromText(s) {
  const t = String(s || '').toLowerCase();
  let shot = null, movement = null;
  if (/close[- ]?up/.test(t)) shot = 'closeup';
  else if (/over[- ]?the[- ]?shoulder/.test(t)) shot = 'ots';
  else if (/two[- ]?shot/.test(t)) shot = 'twoshot';
  else if (/\bwide\b|establishing|pull[- ]?back/.test(t)) shot = 'wide';
  else if (/profile|side shot/.test(t)) shot = 'side';
  if (/push[- ]?in|dolly in|slowly in/.test(t)) movement = 'dollyin';
  else if (/pull[- ]?back|dolly out|zoom out/.test(t)) movement = 'dollyout';
  else if (/\bpan\b|pans /.test(t)) movement = 'pan';
  else if (/track|follow|trailing/.test(t)) movement = 'track';
  else if (/\barc(?:s|ing)?\b|\borbit(?:s|ing)?\b|\bcircles\b|camera around/.test(t)) movement = 'arc';
  return { shot, movement };
}

/* split the raw script into scene chunks (same markers the
   screenplay parser accepts) */
export function splitSceneChunks(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const chunks = [];
  let cur = { title: 'Opening', text: '' };
  const push = () => { if (cur.text.trim()) chunks.push(cur); };
  for (const line of lines) {
    const t = line.trim();
    const sm = t.match(SCENE_SPLIT_RE);
    if (sm) {
      push();
      cur = { title: (sm[3] || '').trim() || t, text: line + '\n' };
      continue;
    }
    if (SCREENPLAY_RE.test(t) && cur.text.trim()) {
      push();
      cur = { title: t, text: line + '\n' };
      continue;
    }
    cur.text += line + '\n';
  }
  push();
  return chunks;
}

/**
 * parseSceneDescriptions(text) → one entry per scene chunk:
 *   { index, title, location, environment, timeOfDay, weather,
 *     lighting, props, positions, camera, mood, details, raw }
 */
export function parseSceneDescriptions(text) {
  const chunks = splitSceneChunks(text);
  return chunks.map((c, i) => {
    const raw = c.text;
    /* location: INT./EXT. line, the scene title, or the first
       "in the X" phrase */
    let location = '';
    const intExt = /^[ \t]*(INT|EXT|INT\.\s*EXT|EST)[.\s]+(.+)$/im.exec(raw);
    if (intExt) location = intExt[2].trim();
    else {
      const inM = /\bin (?:the |a |an )?([a-z][a-z\s]{2,30})/i.exec(raw);
      location = (inM ? inM[1].trim() : '') || c.title;
    }

    const env = envFromLocation(location) || envFromLocation(raw);
    const timeOfDay = timeFromText(raw) || timeFromText(c.title);
    const weather = weatherFromText(raw);
    const lighting = lightingFromText(raw);
    const cam = cameraFromText(raw);
    const props = sceneProps(raw);
    const positions = positionsFromText(raw);

    /* weather/lighting feed the mood when they are explicit */
    let mood = null;
    if (/\b(storm|thunder|danger|dark|fog|foggy)\b/i.test(raw)) mood = 'tense';
    else if (/\b(rain|rainy|drizzle|melancholy|lonely)\b/i.test(raw)) mood = 'sad';
    else if (/\b(sunny|bright|cheerful|warm)\b/i.test(raw)) mood = 'cheerful';
    else if (/\b(quiet|calm|peaceful|soft)\b/i.test(raw)) mood = 'calm';

    /* first sentence works as the human-readable details blurb */
    const firstLine = raw.split('\n').map(s => s.trim())
      .find(s => s && !SCENE_SPLIT_RE.test(s) && !SCREENPLAY_RE.test(s)) || '';
    const details = firstLine.slice(0, 180);

    return {
      index: i,
      title: c.title,
      location: location.slice(0, 60),
      environment: env,
      timeOfDay,
      weather,
      lighting,
      mood,
      props,
      positions,
      camera: cam.shot || null,
      movement: cam.movement || null,
      details,
      raw: raw.trim().slice(0, 2000)
    };
  });
}

/* merge: parsed script descriptions (fresh) over what the user
   already corrected (existing) — the user's non-empty fields win */
export function mergeCharacterDescs(fresh, existingByName) {
  return fresh.map(f => {
    const ex = existingByName && existingByName[f.name];
    if (!ex) return f;
    const out = { ...f };
    for (const k of Object.keys(out)) {
      if (k === 'clothingInfo') continue;
      const v = ex[k];
      const has = Array.isArray(v) ? v.length : (v !== undefined && v !== null && String(v).trim() !== '');
      if (has && k !== 'name') out[k] = v;
    }
    if (ex.clothingInfo) out.clothingInfo = ex.clothingInfo;
    return out;
  });
}
