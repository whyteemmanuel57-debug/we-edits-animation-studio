/* ============================================================
   app.js — user interface for WE Edits Animation Studio
   Wires the story box, scene list, preview player, scene
   editor, music controls, and the MP4 export dialog together.
   ============================================================ */
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  const Engine = window.ToonEngine;

  /* ---------------- state ---------------- */
  const DEFAULT_MUSIC = { track: 'happy', volume: 0.55, on: true };
  let project = {
    story: '',
    scenes: [],
    music: { ...DEFAULT_MUSIC },
    subtitles: true
  };
  let selected = 0;
  let editorSceneId = null;
  let lastActiveIdx = -1;
  let saveTimer = null;
  let measureTimer = null;
  let cancelExport = null;

  let VOICES = [
    { id: 'en-US-AriaNeural', label: 'Aria · US female' },
    { id: 'en-US-JennyNeural', label: 'Jenny · US female' },
    { id: 'en-US-GuyNeural', label: 'Guy · US male' },
    { id: 'en-US-AnaNeural', label: 'Ana · US child' },
    { id: 'en-GB-SoniaNeural', label: 'Sonia · UK female' },
    { id: 'en-GB-RyanNeural', label: 'Ryan · UK male' },
    { id: 'en-IN-NeerjaNeural', label: 'Neerja · India female' },
    { id: 'es-ES-ElviraNeural', label: 'Elvira · Español' },
    { id: 'fr-FR-DeniseNeural', label: 'Denise · Français' },
    { id: 'de-DE-KatjaNeural', label: 'Katja · Deutsch' },
    { id: 'pt-BR-FranciscaNeural', label: 'Francisca · Português' },
    { id: 'ja-JP-NanamiNeural', label: 'Nanami · 日本語' },
    { id: 'zh-CN-XiaoxiaoNeural', label: 'Xiaoxiao · 中文' }
  ];

  const EXAMPLE = `Scene 1: The Little Girl
One sunny morning, a curious little girl named Luna found a tiny robot lying in the meadow. "Hello there!" she said with a big smile. The robot blinked its blue eyes and beeped happily.

Scene 2: Through the Dark Forest
Together they set off through the dark forest, where fireflies lit the path and an old owl hooted softly. Luna was a little scared, but her new robot friend held her hand.

Scene 3: The Dragon's Cave
Deep inside a cave they met a friendly green dragon who had lost his way home. The three of them became best friends and promised to help each other.

Scene 4: A Journey Through Space
They built a shiny rocket and flew all the way through space, past colorful planets and sparkling stars, laughing the whole way.

Scene 5: Home Again
At sunset they reached the ocean and watched a rainbow appear over the waves. Luna waved goodbye and whispered: "Every day is a new adventure!"`;

  /* ---------------- helpers ---------------- */
  function fmt(t) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return m + ':' + String(s).padStart(2, '0');
  }
  function toast(msg, kind) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    $('toasts').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; }, 2600);
    setTimeout(() => el.remove(), 3100);
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        project.story = $('storyInput').value;
        localStorage.setItem('toonforge-v1', JSON.stringify(project));
      } catch (e) {}
    }, 350);
  }
  function load() {
    try {
      const raw = localStorage.getItem('toonforge-v1');
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && Array.isArray(p.scenes)) {
        project = Object.assign(project, p);
        project.music = Object.assign({ ...DEFAULT_MUSIC }, p.music || {});
        if (project.story) $('storyInput').value = project.story;
      }
    } catch (e) {}
  }

  /* ================= scene list ================= */
  function bgMeta(id) { return ToonScenes.BACKGROUNDS.find((b) => b.id === id) || ToonScenes.BACKGROUNDS[0]; }
  function charMeta(id) { return ToonScenes.CHARACTERS.find((c) => c.id === id) || ToonScenes.CHARACTERS[0]; }
  function animMeta(id) { return ToonScenes.ANIMATIONS.find((a) => a.id === id) || ToonScenes.ANIMATIONS[0]; }

  function renderSceneList() {
    const list = $('sceneList');
    list.innerHTML = '';
    $('sceneCount').textContent = project.scenes.length;
    if (!project.scenes.length) {
      list.innerHTML = '<div class="empty-state">Your scenes will appear here.<br>Enter a story above to begin.</div>';
      lastActiveIdx = -1;
      return;
    }
    project.scenes.forEach((sc, i) => {
      const card = document.createElement('div');
      card.className = 'scene-card' + (i === selected ? ' active' : '');
      card.dataset.i = i;
      card.innerHTML = `
        <div class="thumb"><span class="num">${i + 1}</span><div class="thumb-canvas"></div></div>
        <div class="meta">
          <strong></strong>
          <small class="sub"></small>
          <div class="badges"></div>
        </div>
        <div class="quick">
          <button class="q-play" title="Preview this scene">▶</button>
          <button class="q-del" title="Delete this scene">✕</button>
        </div>`;
      card.querySelector('strong').textContent = sc.title || 'Scene ' + (i + 1);
      card.querySelector('.sub').textContent = (sc.duration || 0).toFixed(1) + 's · ' + (sc.narration || 'Empty scene').slice(0, 46) + ((sc.narration || '').length > 46 ? '…' : '');
      const badges = card.querySelector('.badges');
      const bg = bgMeta(sc.background);
      const b1 = document.createElement('span'); b1.className = 'badge'; b1.textContent = bg.emoji + ' ' + bg.label;
      badges.appendChild(b1);
      if (sc.character && sc.character !== 'none') {
        const ch = charMeta(sc.character);
        const b2 = document.createElement('span'); b2.className = 'badge'; b2.textContent = ch.emoji + ' ' + ch.label;
        badges.appendChild(b2);
      }
      card.addEventListener('click', (e) => {
        if (e.target.closest('.q-del')) { deleteScene(i); return; }
        if (e.target.closest('.q-play')) { selectScene(i, false); Engine.previewScene(i); return; }
        selectScene(i, true);
      });
      list.appendChild(card);
      // thumbnail
      const holder = card.querySelector('.thumb-canvas');
      try { ToonScenes.thumbnail(holder, sc); } catch (e) { console.error(e); }
    });
    lastActiveIdx = -1;
    highlightActive(Engine.index);
  }

  function refreshCard(i) {
    const card = $('sceneList').children[i];
    const sc = project.scenes[i];
    if (!card || !sc) return;
    card.querySelector('strong').textContent = sc.title || 'Scene ' + (i + 1);
    card.querySelector('.sub').textContent = (sc.duration || 0).toFixed(1) + 's · ' + (sc.narration || 'Empty scene').slice(0, 46) + ((sc.narration || '').length > 46 ? '…' : '');
    const badges = card.querySelector('.badges');
    badges.innerHTML = '';
    const bg = bgMeta(sc.background);
    const b1 = document.createElement('span'); b1.className = 'badge'; b1.textContent = bg.emoji + ' ' + bg.label;
    badges.appendChild(b1);
    if (sc.character && sc.character !== 'none') {
      const ch = charMeta(sc.character);
      const b2 = document.createElement('span'); b2.className = 'badge'; b2.textContent = ch.emoji + ' ' + ch.label;
      badges.appendChild(b2);
    }
    try { ToonScenes.thumbnail(card.querySelector('.thumb-canvas'), sc); } catch (e) {}
  }

  function highlightActive(i) {
    if (i === lastActiveIdx) return;
    const list = $('sceneList');
    if (list.children[lastActiveIdx]) list.children[lastActiveIdx].classList.remove('active');
    if (list.children[i]) {
      list.children[i].classList.add('active');
      if (Engine.playing) list.children[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    lastActiveIdx = i;
  }

  function updateMarkers() {
    const wrap = $('scrubMarkers');
    wrap.innerHTML = '';
    const T = Engine.total();
    if (!T) return;
    let acc = 0;
    for (let i = 0; i < project.scenes.length - 1; i++) {
      acc += project.scenes[i].duration || 0;
      const m = document.createElement('i');
      m.style.left = (acc / T * 100) + '%';
      wrap.appendChild(m);
    }
  }

  /* ================= scene editor ================= */
  function renderEditor() {
    const sc = project.scenes[selected];
    const body = $('editorBody');
    if (!sc) {
      editorSceneId = null;
      $('editingLabel').textContent = '–';
      body.innerHTML = '<div class="empty-state">Select a scene to edit it.</div>';
      return;
    }
    editorSceneId = sc.id;
    $('editingLabel').textContent = '#' + (selected + 1);

    const chips = (items, current, extra) => items.map((it) =>
      `<button class="chip${it.id === current ? ' active' : ''}" data-v="${it.id}">${extra || ''}${it.emoji ? it.emoji + ' ' : ''}${it.label}</button>`
    ).join('');

    body.innerHTML = `
      <div class="field">
        <label>Scene title</label>
        <input type="text" id="fTitle" maxlength="70" placeholder="Give this scene a title">
      </div>
      <div class="field">
        <label>Narration <span style="text-transform:none;font-weight:600">· read aloud</span></label>
        <textarea id="fNarr" placeholder="What should the narrator say?"></textarea>
      </div>
      <div class="field">
        <label>Voice</label>
        <div class="voice-row">
          <select id="fVoice">${VOICES.map(v => `<option value="${v.id}">${v.label}</option>`).join('')}</select>
          <button class="btn small" id="btnVoicePrev" title="Preview the voice">🔊 Play</button>
        </div>
      </div>
      <div class="field">
        <label>Subtitle text</label>
        <textarea id="fSub" placeholder="Caption shown at the bottom of the scene"></textarea>
      </div>
      <div class="field">
        <label>Duration</label>
        <div class="duration-row">
          <input type="range" id="fDur" min="2" max="30" step="0.5">
          <span class="duration-chip" id="durChip">0s</span>
        </div>
      </div>
      <div class="field">
        <label>Background</label>
        <div class="chips" id="fBg">${chips(ToonScenes.BACKGROUNDS, sc.background)}</div>
      </div>
      <div class="field">
        <label>Animation</label>
        <div class="chips" id="fAnim">${chips(ToonScenes.ANIMATIONS, sc.animation)}</div>
      </div>
      <div class="field">
        <label>Character</label>
        <div class="chips" id="fChar">${chips(ToonScenes.CHARACTERS, sc.character)}</div>
      </div>
      <div class="field">
        <label>Extras</label>
        <div class="toggles">
          <label class="toggle-card"><input type="checkbox" id="fVoiceOn"> 🔊 Voice-over</label>
          <label class="toggle-card"><input type="checkbox" id="fSubsOn"> 💬 Subtitle</label>
        </div>
      </div>
      <div class="editor-actions">
        <button class="btn ghost" id="btnPrevScene" title="Preview this scene">▶ Preview</button>
        <button class="btn ghost" id="btnDup" title="Duplicate scene">⧉ Copy</button>
        <button class="btn ghost" id="btnUp" title="Move up">↑</button>
        <button class="btn ghost" id="btnDown" title="Move down">↓</button>
        <button class="btn danger" id="btnDel" title="Delete scene">🗑</button>
      </div>`;

    // fill values
    $('fTitle').value = sc.title || '';
    $('fNarr').value = sc.narration || '';
    $('fSub').value = sc.subtitle || '';
    $('fVoice').value = sc.voice || VOICES[0].id;
    $('fDur').value = sc.duration || 5;
    $('durChip').textContent = (sc.duration || 5).toFixed(1) + 's';
    $('fVoiceOn').checked = sc.voiceOn !== false;
    $('fSubsOn').checked = sc.subtitlesOn !== false;

    const commit = (fn, { visual = true, thumb = false } = {}) => {
      fn();
      if (visual) Engine.rebuildCurrent();
      if (thumb) refreshCard(selected);
      updateMarkers();
      save();
    };

    $('fTitle').addEventListener('input', (e) => commit(() => { sc.title = e.target.value; }, { visual: true, thumb: true }));
    $('fSub').addEventListener('input', (e) => commit(() => { sc.subtitle = e.target.value; }, { visual: true }));
    $('fNarr').addEventListener('input', (e) => {
      sc.narration = e.target.value;
      ToonAudio.clearVoice(sc);
      Engine.rebuildCurrent();
      refreshCard(selected);
      updateMarkers();
      save();
      // make the scene long enough for the voice-over
      clearTimeout(measureTimer);
      measureTimer = setTimeout(async () => {
        if (!sc.voiceOn || !sc.narration.trim()) return;
        const dur = await ToonAudio.measureVoice(sc);
        if (dur && dur + 1 > (sc.duration || 0) && sc === project.scenes[selected]) {
          sc.duration = Math.min(30, Math.ceil((dur + 1.2) * 2) / 2);
          $('fDur').value = sc.duration;
          $('durChip').textContent = sc.duration.toFixed(1) + 's';
          refreshCard(selected); updateMarkers(); save();
          toast('Scene extended to ' + sc.duration.toFixed(1) + 's to fit the narration', 'ok');
        }
      }, 700);
    });
    $('fVoice').addEventListener('change', (e) => {
      sc.voice = e.target.value;
      ToonAudio.clearVoice(sc);
      save();
    });
    $('btnVoicePrev').addEventListener('click', async () => {
      $('btnVoicePrev').textContent = '…';
      const d = await ToonAudio.previewVoice(sc);
      $('btnVoicePrev').textContent = '🔊 Play';
      if (ToonAudio.fallbackUsed) toast('Using browser voice (server voice unavailable)', 'err');
      else if (d) toast('Voice is ' + d.toFixed(1) + 's long', 'ok');
    });
    $('fDur').addEventListener('input', (e) => {
      sc.duration = parseFloat(e.target.value);
      $('durChip').textContent = sc.duration.toFixed(1) + 's';
      Engine.rebuildCurrent();
      refreshCard(selected);
      updateMarkers();
      save();
    });
    $('fVoiceOn').addEventListener('change', (e) => commit(() => { sc.voiceOn = e.target.checked; }));
    $('fSubsOn').addEventListener('change', (e) => commit(() => { sc.subtitlesOn = e.target.checked; }));

    const bindChips = (id, key, needsThumb) => {
      $(id).addEventListener('click', (e) => {
        const btn = e.target.closest('.chip');
        if (!btn) return;
        $(id).querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        commit(() => { sc[key] = btn.dataset.v; }, { thumb: needsThumb });
      });
    };
    bindChips('fBg', 'background', true);
    bindChips('fAnim', 'animation', false);
    bindChips('fChar', 'character', true);

    $('btnPrevScene').addEventListener('click', () => Engine.previewScene(selected));
    $('btnDup').addEventListener('click', () => duplicateScene(selected));
    $('btnUp').addEventListener('click', () => moveScene(selected, -1));
    $('btnDown').addEventListener('click', () => moveScene(selected, 1));
    $('btnDel').addEventListener('click', () => deleteScene(selected));
  }

  function selectScene(i, seek) {
    if (!project.scenes.length) return;
    i = clamp(i, 0, project.scenes.length - 1);
    const changed = i !== selected || editorSceneId !== project.scenes[i].id;
    selected = i;
    // update list highlight without rebuilding
    const list = $('sceneList');
    [...list.children].forEach((c) => c.classList.toggle('active', +c.dataset.i === i));
    lastActiveIdx = i;
    if (changed) renderEditor();
    if (seek) Engine.seekScene(i);
  }

  /* ================= scene operations ================= */
  function structureChanged() {
    Engine.setScenes(project.scenes);
    renderSceneList();
    renderEditor();
    updateMarkers();
    updateEmpty();
    save();
  }
  function updateEmpty() {
    $('stageEmpty').classList.toggle('hidden', project.scenes.length > 0);
  }
  function deleteScene(i) {
    project.scenes.splice(i, 1);
    selected = clamp(i, 0, project.scenes.length - 1);
    structureChanged();
    toast('Scene deleted');
  }
  function duplicateScene(i) {
    const copy = JSON.parse(JSON.stringify(project.scenes[i]));
    copy.id = 'scene_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    project.scenes.splice(i + 1, 0, copy);
    selected = i + 1;
    structureChanged();
    toast('Scene duplicated', 'ok');
  }
  function moveScene(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= project.scenes.length) return;
    const arr = project.scenes;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    selected = j;
    structureChanged();
  }
  function addScene() {
    const sc = ToonSplit.makeScene({
      text: 'Your new scene…',
      title: 'New Scene',
      background: ToonSplit.DEFAULT_BGS[project.scenes.length % ToonSplit.DEFAULT_BGS.length],
      animation: ToonSplit.ANIMS[project.scenes.length % ToonSplit.ANIMS.length],
      character: 'none'
    });
    project.scenes.push(sc);
    selected = project.scenes.length - 1;
    structureChanged();
    const list = $('sceneList');
    if (list.children[selected]) list.children[selected].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    toast('Scene added — now type your story for it', 'ok');
  }

  async function prefetchVoices(scenes) {
    let ok = 0, fail = 0;
    await Promise.all(scenes.map(async (sc) => {
      if (!sc.voiceOn || !sc.narration.trim()) return;
      const d = await ToonAudio.measureVoice(sc).catch(() => 0);
      if (d) {
        ok++;
        if (d + 1 > sc.duration) {
          sc.duration = Math.min(30, Math.ceil((d + 1.2) * 2) / 2);
        }
      } else fail++;
    }));
    updateMarkers();
    renderSceneList();
    selectScene(clamp(selected, 0, scenes.length - 1), false);
    save();
    if (ok) toast('Voice-over ready for ' + ok + ' scene(s)' + (fail ? ' · ' + fail + ' failed' : ''), fail ? undefined : 'ok');
    else if (fail) toast('Voice-over service unreachable — scenes still work', 'err');
  }

  /* ================= generate ================= */
  function generate() {
    const text = $('storyInput').value.trim();
    if (!text) { toast('Type or paste your story first ✏️', 'err'); $('storyInput').focus(); return; }
    const scenes = ToonSplit.splitStory(text);
    if (!scenes.length) { toast('Could not split that story — try adding paragraph breaks', 'err'); return; }
    Engine.pause();
    project.scenes = scenes;
    selected = 0;
    structureChanged();
    Engine.seek(0);
    toast('✨ Created ' + scenes.length + ' scene' + (scenes.length > 1 ? 's' : '') + ' from your story!', 'ok');
    prefetchVoices(scenes);
  }

  /* ================= transport UI ================= */
  function bindTransport() {
    $('btnPlay').addEventListener('click', () => { Engine.toggle(); });
    $('btnPrev').addEventListener('click', () => Engine.prevScene());
    $('btnNext').addEventListener('click', () => Engine.nextScene());
    $('btnRestart').addEventListener('click', () => Engine.seek(0));
    $('btnPreviewAll').addEventListener('click', () => {
      if (!project.scenes.length) { toast('Create scenes first', 'err'); return; }
      Engine.previewAll();
    });

    // scrubber drag
    let dragging = false;
    const seekAt = (e) => {
      const r = $('scrubber').getBoundingClientRect();
      const frac = clamp((e.clientX - r.left) / r.width, 0, 1);
      Engine.seek(frac * Engine.total());
    };
    $('scrubber').addEventListener('pointerdown', (e) => {
      dragging = true;
      $('scrubber').setPointerCapture(e.pointerId);
      seekAt(e);
    });
    $('scrubber').addEventListener('pointermove', (e) => { if (dragging) seekAt(e); });
    $('scrubber').addEventListener('pointerup', () => { dragging = false; });

    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea, select')) return;
      if (e.target.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.code === 'Space') { e.preventDefault(); Engine.toggle(); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); Engine.nextScene(); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); Engine.prevScene(); }
    });
  }

  function bindEngine() {
    Engine.on('tick', (d) => {
      $('timeLabel').textContent = fmt(d.time) + ' / ' + fmt(d.total);
      const pct = d.total ? (d.time / d.total) * 100 : 0;
      $('scrubFill').style.width = pct + '%';
      $('scrubHead').style.left = pct + '%';
      if (project.scenes.length) {
        const sc = project.scenes[d.index];
        $('stageBadge').textContent = 'Scene ' + (d.index + 1) + ' / ' + project.scenes.length + ' · ' + (sc ? (sc.title || '') : '');
      }
      highlightActive(d.index);
    });
    Engine.on('statechange', (s) => {
      $('btnPlay').textContent = s.playing ? '⏸' : '▶';
      $('btnPlay').title = s.playing ? 'Pause (Space)' : 'Play (Space)';
    });
    Engine.on('scenechange', (d) => {
      // follow playback with the editor (unless the user is typing)
      const typing = document.activeElement && document.activeElement.matches('input, textarea, select');
      if (!typing) selectScene(d.index, false);
    });
    Engine.on('end', () => { $('btnPlay').textContent = '▶'; });
  }

  /* ================= music + subtitles ================= */
  function bindMusic() {
    $('musicSelect').addEventListener('change', (e) => {
      project.music.track = e.target.value;
      ToonAudio.setTrack(e.target.value);
      save();
    });
    $('musicVolume').addEventListener('input', (e) => {
      project.music.volume = e.target.value / 100;
      ToonAudio.setVolume(e.target.value / 100);
      save();
    });
    $('musicOn').addEventListener('change', (e) => {
      project.music.on = e.target.checked;
      ToonAudio.setOn(e.target.checked);
      if (!e.target.checked) ToonAudio.stopMusic();
      else if (Engine.playing) ToonAudio.startMusic();
      save();
    });
    $('subsOn').addEventListener('change', (e) => {
      project.subtitles = e.target.checked;
      Engine.setSubtitles(e.target.checked);
      save();
    });
  }

  /* ================= export ================= */
  function openExport() {
    if (!project.scenes.length) { toast('Create some scenes first 🎬', 'err'); return; }
    if (ToonExport.pickMime() === null) { toast('This browser cannot export video', 'err'); return; }
    const modal = $('exportModal');
    modal.classList.remove('hidden');
    $('exportBar').classList.add('working');
    $('exportBar').style.width = '0%';
    $('exportStatus').textContent = 'Starting…';
    $('exportTitle').textContent = 'Exporting your video…';
    $('btnDownload').classList.add('hidden');
    $('btnCancelExport').textContent = 'Cancel';
    $('btnCancelExport').disabled = false;

    ToonExport.run({
      canvas: $('exportCanvas'),
      scenes: project.scenes,
      registerCancel: (fn) => { cancelExport = fn; },
      onProgress: (pct, label) => {
        $('exportBar').style.width = pct + '%';
        if (label) $('exportStatus').textContent = label;
      },
      onStatus: (t) => { $('exportStatus').textContent = t; },
      onError: (msg) => {
        cancelExport = null;
        $('exportBar').classList.remove('working');
        $('exportTitle').textContent = 'Export failed';
        $('exportStatus').textContent = msg;
        $('btnCancelExport').textContent = 'Close';
        toast(msg, 'err');
      },
      onCancelled: () => {
        cancelExport = null;
        modal.classList.add('hidden');
        toast('Export cancelled');
      },
      onDone: (r) => {
        cancelExport = null;
        $('exportBar').classList.remove('working');
        $('exportBar').style.width = '100%';
        $('exportTitle').textContent = '✅ Your video is ready!';
        $('exportStatus').textContent = r.warning ? r.warning : 'Downloaded as ' + r.filename;
        const a = $('btnDownload');
        a.href = r.url;
        a.download = r.filename;
        a.classList.remove('hidden');
        a.click(); // auto-download
        $('btnCancelExport').textContent = 'Close';
        toast(r.warning ? 'Saved (WebM): ' + r.filename : '🎉 MP4 exported: ' + r.filename, r.warning ? 'err' : 'ok');
        if (r.voiceFails) toast(r.voiceFails + ' scene(s) exported without voice-over', 'err');
      }
    });
    cancelExport = cancelExport || null;
  }

  function bindExport() {
    $('btnExport').addEventListener('click', openExport);
    $('btnCancelExport').addEventListener('click', () => {
      if (cancelExport) { cancelExport(); return; } // still running → cancel
      $('exportModal').classList.add('hidden');
    });
  }

  /* ================= init ================= */
  function init() {
    load();

    Engine.setStage($('stage'));
    Engine.setScenes(project.scenes);
    Engine.setSubtitles(project.subtitles !== false);

    // restore control values
    $('musicSelect').value = project.music.track;
    $('musicVolume').value = Math.round(project.music.volume * 100);
    $('musicOn').checked = project.music.on !== false;
    $('subsOn').checked = project.subtitles !== false;
    ToonAudio.setTrack(project.music.track);
    ToonAudio.setVolume(project.music.volume);
    ToonAudio.setOn(project.music.on !== false);

    renderSceneList();
    renderEditor();
    updateMarkers();
    updateEmpty();

    $('btnGenerate').addEventListener('click', generate);
    $('btnAddScene').addEventListener('click', addScene);
    $('btnExample').addEventListener('click', () => {
      $('storyInput').value = EXAMPLE;
      save();
      toast('Example story loaded — press “Create Scenes from Story”', 'ok');
    });
    $('storyInput').addEventListener('input', save);

    bindTransport();
    bindEngine();
    bindMusic();
    bindExport();

    // fetch server voice list
    fetch('/api/voices').then(r => r.json()).then((v) => {
      if (Array.isArray(v) && v.length) { VOICES = v; if (editorSceneId) renderEditor(); }
    }).catch(() => {});

    if (project.scenes.length) selectScene(0, false);
    // push one frame so the time label / badge / scrubber start in sync
    Engine.rebuildCurrent();
  }

  init();
})();
