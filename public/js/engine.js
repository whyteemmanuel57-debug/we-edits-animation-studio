/* ============================================================
   engine.js — playback engine
   One playhead over the whole video. Scenes render into an
   SVG stage and animate in real time. Works for single-scene
   preview, full-video preview and MP4 export alike.
   ============================================================ */
window.ToonEngine = (function () {
  let scenes = [];
  let stageEl = null;
  let refs = null;
  let time = 0;            // playhead in seconds (whole video)
  let playing = false;
  let stopAt = null;       // auto-stop point (scene preview) or null
  let raf = null, startWall = 0, baseTime = 0;
  let renderedIdx = -1;
  const opts = { subtitles: true };
  const listeners = {};

  const on = (ev, cb) => { (listeners[ev] = listeners[ev] || []).push(cb); };
  const off = (ev, cb) => { listeners[ev] = (listeners[ev] || []).filter((f) => f !== cb); };
  const emit = (ev, data) => (listeners[ev] || []).forEach((cb) => { try { cb(data); } catch (e) { console.error(e); } });

  const total = () => scenes.reduce((s, x) => s + (x.duration || 0), 0);

  function sceneAt(t) {
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      const d = scenes[i].duration || 0;
      if (t < acc + d || i === scenes.length - 1) return { index: i, local: Math.max(0, Math.min(t - acc, d)), start: acc };
      acc += d;
    }
    return { index: 0, local: 0, start: 0 };
  }
  function startOf(i) {
    let acc = 0;
    for (let k = 0; k < i && k < scenes.length; k++) acc += scenes[k].duration || 0;
    return acc;
  }

  /* ---------------- rendering ---------------- */
  function ensureRendered() {
    if (!stageEl || !scenes.length) return;
    const { index } = sceneAt(time);
    if (index !== renderedIdx) {
      renderedIdx = index;
      refs = ToonScenes.build(stageEl, scenes[index], opts);
      emit('scenechange', { index, scene: scenes[index] });
      if (playing && sceneAt(time).local < 1.0) {
        ToonAudio.playVoice(scenes[index], 0.22);
      }
    }
  }

  function render() {
    if (!stageEl) return;
    if (!scenes.length) { stageEl.innerHTML = ''; refs = null; renderedIdx = -1; emit('tick', { time: 0, total: 0, index: 0 }); return; }
    ensureRendered();
    const { index, local } = sceneAt(time);
    if (refs) {
      // while paused, show the scene already "entered" so editing feels alive
      const renderT = playing ? local : Math.max(local, 0.92);
      refs.tick(renderT, scenes[index], opts);
    }
    emit('tick', { time, total: total(), index, local, scene: scenes[index] });
  }

  function loop(ts) {
    if (!playing) return;
    // wall-clock based so playback stays real-time even if the browser
    // throttles requestAnimationFrame (background tab, busy machine…)
    time = baseTime + (ts - startWall) / 1000;
    const T = total();
    if (stopAt !== null && time >= stopAt) {
      time = Math.min(stopAt, T);
      hardPause();
      render();
      emit('end');
      return;
    }
    if (time >= T) {
      time = T;
      hardPause();
      render();
      emit('end');
      return;
    }
    render();
    raf = requestAnimationFrame(loop);
  }

  function hardPause() {
    playing = false;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    ToonAudio.stopMusic();
    ToonAudio.stopVoice();
    emit('statechange', { playing: false });
  }

  /* ---------------- public controls ---------------- */
  function play(o = {}) {
    if (!scenes.length) return;
    ToonAudio.resume();
    if (o.stopAt !== undefined) stopAt = o.stopAt;
    if (time >= total() - 0.02) { time = 0; renderedIdx = -1; }
    if (playing) return;
    playing = true;
    baseTime = time;
    startWall = performance.now();
    ToonAudio.startMusic();
    emit('statechange', { playing: true });
    render();
    const { local } = sceneAt(time);
    if (local < 1.0) ToonAudio.playVoice(scenes[sceneAt(time).index], 0.22);
    raf = requestAnimationFrame(loop);
  }

  function pause() {
    if (!playing) return;
    hardPause();
    render();
  }

  function toggle() { playing ? pause() : play({ stopAt: null }); }

  function seek(t) {
    const T = total();
    time = Math.max(0, Math.min(t, T));
    if (playing) { baseTime = time; startWall = performance.now(); }
    ToonAudio.stopVoice();
    render();
    if (playing) {
      const { index, local } = sceneAt(time);
      if (local < 0.6) ToonAudio.playVoice(scenes[index], 0.12);
    }
    emit('seek', { time });
  }

  function seekScene(i) {
    if (!scenes.length) return;
    i = Math.max(0, Math.min(i, scenes.length - 1));
    seek(startOf(i));
  }
  function nextScene() { seekScene(sceneAt(time).index + 1); }
  function prevScene() {
    const { index, local } = sceneAt(time);
    seekScene(local > 1.2 ? index : index - 1);
  }

  /* preview exactly one scene, then stop */
  function previewScene(i) {
    if (!scenes.length) return;
    i = Math.max(0, Math.min(i, scenes.length - 1));
    seek(startOf(i));
    play({ stopAt: startOf(i) + scenes[i].duration });
  }

  /* preview the whole video from the start */
  function previewAll() {
    if (!scenes.length) return;
    seek(0);
    play({ stopAt: null });
  }

  /* ---------------- wiring ---------------- */
  function setStage(el) {
    stageEl = el;
    renderedIdx = -1; refs = null;
    render();
  }
  function setScenes(arr) {
    scenes = arr || [];
    if (time > total()) time = total();
    renderedIdx = -1; refs = null;
    render();
  }
  function rebuildCurrent() {
    renderedIdx = -1;
    render();
  }
  function setSubtitles(b) { opts.subtitles = !!b; rebuildCurrent(); }

  return {
    on, off, total, sceneAt, startOf,
    setStage, setScenes, setSubtitles, rebuildCurrent,
    play, pause, toggle, seek, seekScene, nextScene, prevScene,
    previewScene, previewAll,
    get time() { return time; },
    get playing() { return playing; },
    get index() { return scenes.length ? sceneAt(time).index : 0; },
    get refs() { return refs; },
    get stageEl() { return stageEl; }
  };
})();
