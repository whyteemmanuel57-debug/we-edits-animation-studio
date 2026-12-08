/* ============================================================
   audio.js — background music + voice-over
   • music is generated live with the Web Audio API (3 tracks)
   • voice-over is synthesized on the server (neural voices)
   • everything runs through one mixer so it can be recorded
     into the exported MP4
   ============================================================ */
window.ToonAudio = (function () {
  let ctx = null, master = null, musicGain = null, voiceGain = null;
  let noiseBuf = null;
  let streamDest = null;
  let lipAnalyser = null, lipBuf = null;   /* voice-level meter for lip sync */

  const music = { track: 'happy', on: true, volume: 0.55 };
  let timer = null, nextStepTime = 0, stepIndex = 0, musicPlaying = false;

  const voiceCache = new Map();
  let currentVoice = null;
  let activeVoices = [];   // all currently playing voice sources (3D scenes may chain several)
  let usedFallback = false;

  /* ---------------- setup ---------------- */
  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 1;
    musicGain = ctx.createGain(); musicGain.gain.value = music.on ? music.volume : 0;
    voiceGain = ctx.createGain(); voiceGain.gain.value = 1;
    musicGain.connect(master);
    voiceGain.connect(master);
    master.connect(ctx.destination);

    /* lip-sync meter: taps the VOICE bus only (music must not move lips) */
    lipAnalyser = ctx.createAnalyser();
    lipAnalyser.fftSize = 512;
    lipBuf = new Uint8Array(lipAnalyser.fftSize);
    voiceGain.connect(lipAnalyser);

    // white-noise buffer for percussion
    const len = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function resume() { ensureCtx(); if (ctx.state === 'suspended') ctx.resume(); }

  /* ---------------- recording hookup ---------------- */
  function attachStream(dest) {
    ensureCtx();
    try { master.connect(dest); streamDest = dest; } catch (e) {}
  }
  function detachStream(dest) {
    try { master.disconnect(dest); } catch (e) {}
    if (streamDest === dest) streamDest = null;
  }

  /* ---------------- little synth voices ---------------- */
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function tone(freq, time, dur, o = {}) {
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.value = freq;
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    const peak = o.gain != null ? o.gain : 0.2;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + (o.attack != null ? o.attack : 0.015));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    let node = osc;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.filter;
      osc.connect(f); node = f;
    }
    node.connect(g); g.connect(o.dest || musicGain);
    osc.start(time); osc.stop(time + dur + 0.05);
  }

  function noiseHit(time, dur, gain, freq, type = 'highpass') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(f); f.connect(g); g.connect(musicGain);
    src.start(time); src.stop(time + dur + 0.02);
  }

  function kick(time) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, time);
    o.frequency.exponentialRampToValueAtTime(45, time + 0.12);
    g.gain.setValueAtTime(0.5, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    o.connect(g); g.connect(musicGain);
    o.start(time); o.stop(time + 0.3);
  }

  /* ---------------- the three music tracks ---------------- */
  const TRACKS = {
    happy: {
      bpm: 112,
      chords: [[60, 64, 67], [59, 62, 67], [57, 60, 64], [53, 57, 60]],
      step(i, s, time, chord) {
        const arp = [0, 1, 2, 1][s % 4];
        tone(midi(chord[arp] + 12), time, 0.26, { type: 'triangle', gain: 0.16 });
        if (s % 2 === 0) tone(midi(chord[0] - 12), time, 0.42, { type: 'sine', gain: 0.3 });
        if (s === 0 || s === 4) kick(time);
        if (s % 2 === 1) noiseHit(time, 0.05, 0.06, 7000);
        if (s === 2 || s === 6) noiseHit(time, 0.12, 0.14, 1800, 'bandpass');
        // sparkle melody every other bar
        if (s === 0 && (Math.floor(i / 8) % 2 === 1)) {
          const mel = chord[(Math.floor(i / 8) % 3)] + 24;
          tone(midi(mel), time, 0.5, { type: 'sine', gain: 0.12 });
          tone(midi(mel + 7), time + 0.18, 0.4, { type: 'sine', gain: 0.1 });
        }
      }
    },
    dreamy: {
      bpm: 70,
      chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
      step(i, s, time, chord) {
        if (s === 0) {
          chord.forEach((n, k) => {
            tone(midi(n), time, 2.4, { type: 'sine', gain: 0.1, attack: 0.7, detune: k * 4 });
            tone(midi(n), time, 2.4, { type: 'triangle', gain: 0.05, attack: 0.9, detune: -k * 4 });
          });
          tone(midi(chord[0] - 12), time, 2.6, { type: 'sine', gain: 0.22, attack: 0.4 });
        }
        if (s === 2 || s === 6) {
          const bell = chord[(s / 2) % 3] + 24;
          tone(midi(bell), time, 1.1, { type: 'sine', gain: 0.12, attack: 0.01 });
          tone(midi(bell) * 2, time, 0.7, { type: 'sine', gain: 0.04, attack: 0.01 });
        }
        if (s === 4) noiseHit(time, 1.6, 0.02, 500, 'lowpass');
      }
    },
    adventure: {
      bpm: 122,
      chords: [[62, 65, 69], [58, 62, 65], [60, 65, 69], [60, 64, 67]],
      step(i, s, time, chord) {
        // driving bass
        tone(midi(chord[0] - 12), time, 0.2, { type: 'sawtooth', gain: 0.2, filter: 500, attack: 0.005 });
        if (s % 2 === 0) tone(midi(chord[0] - 12), time + 0.1, 0.12, { type: 'sawtooth', gain: 0.13, filter: 500 });
        // stabs
        if (s === 0 || s === 3 || s === 6) {
          chord.forEach(n => tone(midi(n + 12), time, 0.22, { type: 'sawtooth', gain: 0.05, filter: 2200, attack: 0.005 }));
        }
        if (s === 0 || s === 4) kick(time);
        if (s === 2 || s === 6) noiseHit(time, 0.16, 0.2, 1400, 'bandpass');
        if (s % 2 === 1) noiseHit(time, 0.04, 0.07, 8000);
        // heroic horn line every 2 bars
        if (Math.floor(i / 8) % 2 === 1 && (s === 0 || s === 4)) {
          const horn = chord[s === 0 ? 0 : 2] + 12;
          tone(midi(horn), time, 0.7, { type: 'square', gain: 0.05, filter: 1500, attack: 0.08 });
        }
      }
    }
  };

  function scheduleStep(i, time) {
    const tr = TRACKS[music.track];
    if (!tr) return;
    const s = i % 8;
    const chord = tr.chords[Math.floor(i / 8) % tr.chords.length];
    tr.step(i, s, time, chord);
  }

  function startMusic() {
    ensureCtx();
    if (!music.on || music.track === 'none' || !TRACKS[music.track]) return;
    stopMusic(false);
    musicPlaying = true;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(music.volume, ctx.currentTime, 0.08);
    const stepDur = 60 / TRACKS[music.track].bpm / 2; // eighth notes
    nextStepTime = ctx.currentTime + 0.08;
    stepIndex = 0;
    timer = setInterval(() => {
      if (!musicPlaying) return;
      while (nextStepTime < ctx.currentTime + 0.3) {
        scheduleStep(stepIndex, nextStepTime);
        nextStepTime += stepDur;
        stepIndex++;
      }
    }, 40);
  }

  function stopMusic(fade = true) {
    if (timer) { clearInterval(timer); timer = null; }
    musicPlaying = false;
    if (ctx && fade) musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
  }

  function setTrack(t) { music.track = t; if (musicPlaying) startMusic(); }
  function setVolume(v) {
    music.volume = v;
    if (ctx && music.on && music.track !== 'none') musicGain.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
  }
  function setOn(on) {
    music.on = on;
    if (!ctx) return;
    musicGain.gain.setTargetAtTime(on && music.track !== 'none' ? music.volume : 0.0001, ctx.currentTime, 0.05);
    if (on && musicPlaying && !timer) startMusic();
  }

  /* ---------------- voice-over ---------------- */
  function voiceKey(scene) { return (scene.voice || 'default') + '||' + (scene.narration || '').trim(); }

  function synth(scene) {
    const text = (scene.narration || '').trim();
    const voice = scene.voice || 'en-US-AriaNeural';
    if (!text) return Promise.resolve(null);
    return fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice })
    }).then(async (r) => {
      if (!r.ok) {
        let msg = 'Voice service unavailable';
        try { msg = (await r.json()).error || msg; } catch (e) {}
        throw new Error(msg);
      }
      const ab = await r.arrayBuffer();
      ensureCtx();
      return await ctx.decodeAudioData(ab);
    }).then((buffer) => ({ buffer, duration: buffer.duration }));
  }

  function getVoice(scene) {
    const text = (scene.narration || '').trim();
    if (!text) return Promise.resolve(null);
    const key = voiceKey(scene);
    if (!voiceCache.has(key)) {
      const p = synth(scene).catch((err) => {
        voiceCache.delete(key);
        throw err;
      });
      voiceCache.set(key, p);
    }
    return voiceCache.get(key);
  }

  function clearVoice(scene) { voiceCache.delete(voiceKey(scene)); }

  function stopVoice() {
    activeVoices.forEach((s) => { try { s.stop(); } catch (e) {} });
    activeVoices = [];
    currentVoice = null;
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }

  /* plays a scene's voice-over; falls back to browser speech if
     the server voice service is unreachable (preview only).
     opts.stop = false lets several voices overlap in a sequence
     (used by the 3D studio for dialogue) — default keeps the
     original single-voice behaviour. */
  async function playVoice(scene, delay = 0.25, opts = {}) {
    if (!scene.voiceOn || !(scene.narration || '').trim()) return 0;
    ensureCtx();
    if (opts.stop !== false) stopVoice();
    try {
      const rec = await getVoice(scene);
      if (!rec || !rec.buffer) return 0;
      const src = ctx.createBufferSource();
      src.buffer = rec.buffer;
      src.connect(voiceGain);
      src.start(ctx.currentTime + Math.max(0, delay));
      currentVoice = src;
      activeVoices.push(src);
      src.onended = () => {
        const i = activeVoices.indexOf(src);
        if (i >= 0) activeVoices.splice(i, 1);
        if (currentVoice === src) currentVoice = null;
      };
      return rec.duration;
    } catch (err) {
      // fallback: browser's built-in speech (not captured in export)
      usedFallback = true;
      try {
        const u = new SpeechSynthesisUtterance(scene.narration);
        u.rate = 1; u.pitch = 1;
        setTimeout(() => window.speechSynthesis.speak(u), delay * 1000);
      } catch (e) {}
      return 0;
    }
  }

  /* ---------------- Phase 4: per-utterance speech ----------------
     speak() takes ONE prepared utterance —
       { text, voice, rate, pitch, volume, gain }
     — synthesises it with the server voice engine and plays it.
     Stage directions never reach this function: the utterance
     plan (audioModes.js) is built only from spoken tokens. */
  const uttCache = new Map();
  const uttKey = (u) => [u.voice || 'default', u.rate || 0, u.pitch || 0,
    u.volume == null ? 100 : u.volume, (u.text || '').trim()].join('|');

  function synthUtt(u) {
    const key = uttKey(u);
    if (uttCache.has(key)) return uttCache.get(key);
    const p = fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: (u.text || '').trim(),
        voice: u.voice || 'en-US-AriaNeural',
        rate: u.rate || 0,
        pitch: u.pitch || 0,
        volume: u.volume == null ? 100 : u.volume
      })
    }).then((r) => {
      if (!r.ok) throw new Error('voice service: HTTP ' + r.status);
      return r.arrayBuffer();
    }).then((ab) => ensureCtx().decodeAudioData(ab))
      .then((buffer) => ({ buffer, duration: buffer.duration }));
    uttCache.set(key, p);
    p.catch(() => uttCache.delete(key));
    return p;
  }

  /* play one utterance; returns its duration in seconds (0 = failed) */
  async function speak(u, delay = 0.05) {
    if (!u || !(u.text || '').trim()) return 0;
    ensureCtx();
    /* anchor to the CALL moment: synthesis may take seconds on a cold
       cache, and the voice must still land on its step's start time */
    const origin = ctx.currentTime;
    try {
      const rec = await synthUtt(u);
      const src = ctx.createBufferSource();
      src.buffer = rec.buffer;
      const g = ctx.createGain();
      g.gain.value = u.gain == null ? 1 : u.gain;
      src.connect(g); g.connect(voiceGain);
      /* a past time starts immediately (synthesis overran the slot) */
      const when = origin + Math.max(0, delay);
      src.start(when);
      currentVoice = src;
      activeVoices.push(src);
      src.onended = () => {
        const i = activeVoices.indexOf(src);
        if (i >= 0) activeVoices.splice(i, 1);
        if (currentVoice === src) currentVoice = null;
      };
      return rec.duration;
    } catch (err) {
      usedFallback = true;
      return 0;
    }
  }

  /* duration only — used to size a scene before it is played */
  async function measureSpeak(u) {
    if (!u || !(u.text || '').trim()) return 0;
    try { return (await synthUtt(u)).duration; } catch (e) { return 0; }
  }

  /* preload a list of utterances (parallel) → Promise<totalSeconds> */
  async function prepareUtterances(list) {
    const rs = await Promise.all((list || []).map((u) => synthUtt(u).catch(() => null)));
    return rs.reduce((n, r) => n + (r ? r.duration : 0), 0);
  }

  async function previewVoice(scene) {
    resume();
    return playVoice(scene, 0.05);
  }

  /* ask the voice service how long a narration will take,
     so the scene can be made long enough to fit it */
  async function measureVoice(scene) {
    try {
      const rec = await getVoice(scene);
      return rec ? rec.duration : 0;
    } catch (e) { return 0; }
  }

  /* ---- lip-sync level: 0 (silent) … 1 (loud), sampled from the
     voice bus. Cheap: one byte-array read per frame. Smoothed so
     the mouth doesn't flicker on every transient. ---- */
  let lipSmooth = 0;
  function lipLevel() {
    if (!lipAnalyser || !activeVoices.length) {
      lipSmooth *= 0.8;                 /* nothing playing → mouth settles */
      return lipSmooth;
    }
    lipAnalyser.getByteTimeDomainData(lipBuf);
    let sum = 0;
    for (let i = 0; i < lipBuf.length; i++) {
      const v = (lipBuf[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / lipBuf.length);
    const lvl = Math.min(1, rms * 4.2); /* neural voices sit around 0.1–0.3 rms */
    lipSmooth = lvl > lipSmooth ? lvl : lipSmooth * 0.72 + lvl * 0.28;
    return lipSmooth;
  }

  return {
    resume, ensureCtx,
    attachStream, detachStream,
    startMusic, stopMusic, setTrack, setVolume, setOn,
    getVoice, playVoice, stopVoice, previewVoice, measureVoice, clearVoice,
    speak, measureSpeak, prepareUtterances,
    lipLevel,
    get fallbackUsed() { return usedFallback; },
    get context() { return ensureCtx(); }
  };
})();
