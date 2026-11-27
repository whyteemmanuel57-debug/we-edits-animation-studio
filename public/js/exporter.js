/* ============================================================
   exporter.js — exports your animation as a real MP4 file
   1. renders every frame to a canvas while the video plays
   2. records canvas + music + voice into a WebM stream
   3. sends it to the server, ffmpeg converts it to MP4
   ============================================================ */
window.ToonExport = (function () {

  function pickMime() {
    const options = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    if (typeof MediaRecorder === 'undefined') return null;
    return options.find((m) => MediaRecorder.isTypeSupported(m)) || null;
  }

  function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }

  /**
   * @param {object} o
   *  canvas        - target canvas (1280x720)
   *  scenes        - scene array
   *  onProgress(pct, label)
   *  onStatus(text)
   *  onDone({url, filename, warning})
   *  onError(message)
   *  onCancelled()
   *  registerCancel(fn) - lets the UI cancel the export
   */
  async function run(o) {
    const { canvas, onProgress, onStatus, onDone, onError, onCancelled, registerCancel } = o;
    const Engine = window.ToonEngine, Audio = window.ToonAudio;
    const scenes = o.scenes || [];
    const total = Engine.total();

    if (!scenes.length) return onError('Create some scenes first.');
    if (!total) return onError('Your video has no duration yet.');
    const mime = pickMime();
    if (!mime) return onError('This browser cannot record video (MediaRecorder is missing).');

    /* cancellation can arrive any time (even during preload) */
    let cancelled = false;
    let resolveEnd = null;
    let recorder = null;
    const donePromise = new Promise((res) => { resolveEnd = res; });
    if (registerCancel) {
      registerCancel(() => {
        cancelled = true;
        if (recorder && recorder.state !== 'inactive') {
          try { window.ToonEngine.pause(); } catch (e) {}
          try { recorder.stop(); } catch (e) {}
        }
        resolveEnd('cancelled');
      });
    }

    /* ---- 1. preload every voice-over before recording ---- */
    if (onStatus) onStatus('Preparing voice-over…');
    if (onProgress) onProgress(3, 'Preparing voice-over…');
    let voiceFails = 0;
    await Promise.all(scenes.map((s) => {
      if (!s.voiceOn || !(s.narration || '').trim()) return null;
      return Audio.getVoice(s).catch(() => { voiceFails++; });
    }));
    if (cancelled) { if (onCancelled) onCancelled(); return; }
    if (voiceFails && onStatus) {
      onStatus(voiceFails + ' scene(s) could not get voice-over — continuing without them…');
      await delay(800);
    }
    if (cancelled) { if (onCancelled) onCancelled(); return; }

    /* ---- 2. set up recording ---- */
    const ctx2d = canvas.getContext('2d');
    ctx2d.fillStyle = '#171432';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);

    const canvasStream = canvas.captureStream(30);
    const audioDest = Audio.context.createMediaStreamDestination();
    Audio.attachStream(audioDest);
    const recStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks()
    ]);

    try {
      recorder = new MediaRecorder(recStream, { mimeType: mime, videoBitsPerSecond: 8000000 });
    } catch (e) {
      Audio.detachStream(audioDest);
      return onError('Could not start recording: ' + e.message);
    }
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

    let drawing = false;
    let lastPct = 0;

    /* ---- 3. draw each engine frame onto the canvas ---- */
    async function drawFrame() {
      const svg = Engine.stageEl && Engine.stageEl.querySelector('svg');
      if (!svg) return;
      const str = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([str], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    const offTick = (d) => {
      if (drawing || cancelled || !d.time) return;
      drawing = true;
      drawFrame().catch(() => {}).finally(() => { drawing = false; });
      const pct = Math.min(88, 4 + (d.time / Math.max(0.01, total)) * 84);
      if (pct > lastPct) {
        lastPct = pct;
        if (onProgress) onProgress(pct, `Rendering… ${Math.floor(d.time)}s of ${Math.floor(total)}s`);
      }
    };
    const offEnd = () => resolveEnd('finished');
    Engine.on('tick', offTick);
    Engine.on('end', offEnd);

    const finish = () => {
      Engine.off('tick', offTick);
      Engine.off('end', offEnd);
      Audio.detachStream(audioDest);
      try { canvasStream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    };

    /* ---- 4. record the whole video in real time ---- */
    try { recorder.start(1000); } catch (e) {
      finish();
      return onError('Recording failed to start: ' + e.message);
    }
    if (onStatus) onStatus('Rendering your video — keep this tab visible…');
    Engine.seek(0);
    Engine.play({ stopAt: total });

    const endReason = await donePromise;

    if (endReason === 'cancelled' || cancelled) {
      finish();
      if (onCancelled) onCancelled();
      return;
    }

    const blob = await new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      try { recorder.stop(); } catch (e) { resolve(new Blob(chunks, { type: 'video/webm' })); }
    });

    if (!blob.size) {
      finish();
      return onError('Recording produced no data — please try again.');
    }
    const fallbackUrl = URL.createObjectURL(blob);

    /* ---- 5. convert WebM → MP4 on the server ---- */
    if (onProgress) onProgress(92, 'Converting to MP4…');
    if (onStatus) onStatus('Converting to MP4 with ffmpeg…');
    try {
      const res = await fetch('/api/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'video/webm' },
        body: blob
      });
      if (!res.ok) {
        let msg = 'Conversion failed';
        try { const j = await res.json(); msg = j.detail || j.error || msg; } catch (e) {}
        throw new Error(msg);
      }
      const mp4 = await res.blob();
      finish();
      if (onProgress) onProgress(100, 'Done!');
      if (onDone) onDone({ url: URL.createObjectURL(mp4), filename: 'we-edits-video.mp4', fallbackUrl, voiceFails });
    } catch (e) {
      finish();
      if (onProgress) onProgress(100, 'Finished (WebM)');
      if (onDone) onDone({
        url: fallbackUrl,
        filename: 'we-edits-video.webm',
        fallbackUrl,
        warning: 'MP4 conversion failed — saving WebM instead. ' + (e.message || '')
      });
    }
  }

  return { run, pickMime };
})();
