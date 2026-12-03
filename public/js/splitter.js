/* ============================================================
   splitter.js — turns your story/script into scenes
   • understands "Scene 1:", "Chapter 3", "# Heading" markers
   • otherwise splits by paragraphs and sentence groups
   • picks matching backgrounds & characters from keywords
   • auto-calculates how long each scene should last
   ============================================================ */
window.ToonSplit = (function () {

  const BG_RULES = [
    [/\b(space|planet|rocket|astronaut|galaxy|aliens?|starship|cosmos|orbit)\b/i, 'space'],
    [/\b(ocean|sea|wave|waves|ship|shipwreck|boat|sail|beach|mermaid|pirate|fish|harbor)\b/i, 'ocean'],
    [/\b(snow|winter|ice|icy|frost|arctic|blizzard|polar|christmas)\b/i, 'winter'],
    [/\b(forest|trees?|jungle|woods|garden|camp|glade)\b/i, 'forest'],
    [/\b(desert|dunes?|cactus|sahara|oasis)\b/i, 'desert'],
    [/\b(city|street|town|building|traffic|school|office|market|metropolis)\b/i, 'city'],
    [/\b(night|midnight|moon|stars|dark|sleep|dream|storm|cave|cavern|underground)\b/i, 'night'],
    [/\b(sunset|dusk|evening|golden hour|twilight)\b/i, 'sunset'],
    [/\b(rainbow|party|birthday|celebrate|festival)\b/i, 'rainbow'],
    [/\b(meadow|fields?|grass|hill|valley|flowers?)\b/i, 'meadow']
  ];
  const DEFAULT_BGS = ['meadow', 'sunset', 'forest', 'rainbow', 'meadow'];

  const CHAR_RULES = [
    [/\b(dragons?|dinosaur|dino|t-rex|monsters?)\b/i, 'dragon'],
    [/\b(robots?|android|cyborg|machine|gizmo|beep)\b/i, 'robot'],
    [/\b(cats?|kitten|kitty|felines?)\b/i, 'cat'],
    [/\b(princess|queen|girl|lady|mother|sister|daughter|she|her)\b/i, 'girl'],
    [/\b(prince|king|boy|gentleman|father|brother|son|he|him)\b/i, 'boy']
  ];

  const MARKER_RE = /^(?:#{1,6}\s+\S.*|scene\s*\d+\s*[:.\-–—].*|scene\s*[:.\-–—].*|chapter\s*\d+\s*[:.\-–—]? .*|act\s+[ivx123]+\s*[:.\-–—].*|part\s*\d+\s*[:.\-–—].*|beat\s*\d+\s*[:.\-–—].*)$/i;

  const words = (s) => (s.match(/[\w'’]+/g) || []).length;

  function splitSentences(text) {
    // keep abbreviations & decimal numbers together, then split
    const t = text.replace(/\s+/g, ' ').trim();
    if (!t) return [];
    const parts = t.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g) || [t];
    return parts.map((s) => s.trim()).filter(Boolean);
  }

  function pickBackground(text, index) {
    for (const [re, bg] of BG_RULES) if (re.test(text)) return bg;
    return DEFAULT_BGS[index % DEFAULT_BGS.length];
  }

  function pickCharacter(text) {
    for (const [re, ch] of CHAR_RULES) if (re.test(text)) return ch;
    return 'none';
  }

  function cleanTitle(s) {
    return s
      .replace(/^#+\s*/, '')
      .replace(/^(scene|chapter|act|part|beat)\s*\d+\s*[:.\-–—]\s*/i, '')
      .replace(/^["'“‘]|["'”’]$/g, '')
      .trim();
  }

  function titleFrom(text, maxWords) {
    const ws = text.replace(/[^\w'’ ]/g, ' ').split(/\s+/).filter(Boolean);
    let t = ws.slice(0, maxWords || 6).join(' ');
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (ws.length > (maxWords || 6)) t += '…';
    return t || 'Scene';
  }

  /* ---- pack sentences into scenes of ~4–16 seconds ---- */
  function packScenes(sentences, sourceTitle) {
    const TARGET_MAX_SEC = 16;   // longest a scene should be
    const MIN_WORDS = 4;         // don't make scenes tinier than this
    const WPS = 2.6;             // words per second (voice-over speed)

    const scenes = [];
    let cur = { text: '', title: sourceTitle };

    const push = () => {
      const text = cur.text.trim();
      if (!text) return;
      scenes.push({ text, title: cur.title || titleFrom(text, 6) });
      cur = { text: '', title: '' };
    };

    for (const sentence of sentences) {
      const candidate = (cur.text + ' ' + sentence).trim();
      const sec = words(candidate) / WPS + 1.8;
      if (cur.text && sec > TARGET_MAX_SEC) {
        push();
        cur.text = sentence;
        cur.title = sourceTitle && !scenes.length ? sourceTitle : titleFrom(sentence, 6);
        // very long single sentence → hard split
        if (words(sentence) / WPS + 1.8 > TARGET_MAX_SEC) {
          const ws = sentence.split(/\s+/);
          const chunk = Math.max(MIN_WORDS, Math.floor(TARGET_MAX_SEC * WPS));
          let acc = [];
          for (const w of ws) {
            acc.push(w);
            if (acc.length >= chunk) { cur.text = acc.join(' '); push(); acc = []; }
          }
          if (acc.length) cur.text = acc.join(' ');
        }
      } else {
        cur.text = candidate;
        if (!cur.title) cur.title = sourceTitle && scenes.length === 0 ? sourceTitle : (scenes.length === 0 ? sourceTitle : titleFrom(sentence, 6));
      }
    }
    push();
    return scenes;
  }

  function estimateDuration(text) {
    const sec = words(text) / 2.6 + 1.8;
    return Math.max(4, Math.min(18, Math.round(sec * 10) / 10));
  }

  let uid = 0;
  function makeScene(partial) {
    const text = (partial.text || '').trim();
    return {
      id: 'scene_' + (++uid) + '_' + Math.random().toString(36).slice(2, 7),
      title: partial.title || titleFrom(text, 6),
      narration: text,
      subtitle: partial.subtitle !== undefined ? partial.subtitle : text,
      background: partial.background || 'meadow',
      animation: partial.animation || 'fade',
      character: partial.character || 'none',
      duration: partial.duration || estimateDuration(text),
      voice: partial.voice || 'en-US-AriaNeural',
      voiceOn: partial.voiceOn !== undefined ? partial.voiceOn : true,
      subtitlesOn: partial.subtitlesOn !== undefined ? partial.subtitlesOn : true
    };
  }

  const ANIMS = ['fade', 'slide', 'bounce', 'zoom', 'float'];

  function splitStory(text) {
    const raw = String(text || '').replace(/\r/g, '').trim();
    if (!raw) return [];

    const lines = raw.split('\n');

    // 1) explicit scene / chapter markers?
    const blocks = [];
    let markerFound = false;
    let curBlock = null;
    for (const line of lines) {
      if (MARKER_RE.test(line.trim()) && line.trim().length > 2) {
        markerFound = true;
        if (curBlock) blocks.push(curBlock);
        curBlock = { title: cleanTitle(line), lines: [] };
      } else if (curBlock) {
        curBlock.lines.push(line);
      } else {
        curBlock = { title: '', lines: [line] };
      }
    }
    if (curBlock) blocks.push(curBlock);

    // 2) no markers → paragraphs
    if (!markerFound) {
      const paragraphs = raw.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      blocks.length = 0;
      if (paragraphs.length > 1) {
        for (const p of paragraphs) blocks.push({ title: '', lines: [p] });
      } else {
        blocks.push({ title: '', lines: [raw] }); // one big block → sentence packing
      }
    }

    // 3) pack each block into scenes
    const packed = [];
    for (const b of blocks) {
      const body = b.lines.join(' ').replace(/\s+/g, ' ').trim();
      if (!body) continue;
      const sentences = splitSentences(body);
      packed.push(...packScenes(sentences, b.title));
    }
    if (!packed.length) return [];

    // 4) build final scene objects
    return packed.map((p, i) => makeScene({
      text: p.text,
      title: p.title,
      background: pickBackground(p.text, i),
      character: pickCharacter(p.text),
      animation: ANIMS[i % ANIMS.length],
      duration: estimateDuration(p.text)
    }));
  }

  return { splitStory, splitSentences, makeScene, estimateDuration, titleFrom, pickBackground, pickCharacter, ANIMS, DEFAULT_BGS };
})();
