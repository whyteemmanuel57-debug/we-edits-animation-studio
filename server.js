/* ============================================================
   WE Edits Animation Studio · server
   Serves the app + converts your recording to a real MP4 file
   + generates neural voice-over audio from your script.
   ============================================================ */
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

const app = express();
const PORT = process.env.PORT || 3000;

const ROOT = __dirname;
const TTS_DIR = path.join(ROOT, 'cache', 'tts');
const TMP_DIR = path.join(ROOT, 'cache', 'tmp');
fs.mkdirSync(TTS_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

app.use(express.static(path.join(ROOT, 'public')));
app.use(express.json({ limit: '2mb' }));
app.use(express.raw({ type: ['video/webm', 'application/octet-stream'], limit: '500mb' }));

/* ---------------- voices offered in the UI ---------------- */
const VOICES = [
  { id: 'en-US-AriaNeural',    label: 'Aria · US female' },
  { id: 'en-US-JennyNeural',   label: 'Jenny · US female' },
  { id: 'en-US-GuyNeural',     label: 'Guy · US male' },
  { id: 'en-US-AnaNeural',     label: 'Ana · US child' },
  { id: 'en-GB-SoniaNeural',   label: 'Sonia · UK female' },
  { id: 'en-GB-RyanNeural',    label: 'Ryan · UK male' },
  { id: 'en-IN-NeerjaNeural',  label: 'Neerja · India female' },
  { id: 'es-ES-ElviraNeural',  label: 'Elvira · Español' },
  { id: 'fr-FR-DeniseNeural',  label: 'Denise · Français' },
  { id: 'de-DE-KatjaNeural',   label: 'Katja · Deutsch' },
  { id: 'pt-BR-FranciscaNeural', label: 'Francisca · Português' },
  { id: 'ja-JP-NanamiNeural',  label: 'Nanami · 日本語' },
  { id: 'zh-CN-XiaoxiaoNeural', label: 'Xiaoxiao · 中文' }
];

app.get('/api/voices', (req, res) => res.json(VOICES));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, ffmpeg: Boolean(ffmpegPath), tts: true });
});

/* Phase 3.5: does the optional user-supplied logo.png exist?
   (the UI loads it only when present — no 404 noise in the console) */
app.get('/api/assets', (req, res) => {
  res.json({ logo: fs.existsSync(path.join(ROOT, 'public', 'logo.png')) });
});

/* dev helper: the asset inspector posts captured frames here so they can be
   reviewed as files (Chrome silently blocks repeated programmatic downloads) */
app.post('/api/dev/shot', express.raw({ type: 'image/jpeg', limit: '25mb' }), (req, res) => {
  const name = String((req.query && req.query.name) || 'shot').replace(/[^\w.-]/g, '_').slice(0, 80);
  const dir = path.join(ROOT, 'public', '_shots');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name + '.jpg'), req.body);
  res.json({ ok: true, file: name + '.jpg' });
});

/* ---------------- text → speech (MP3) ---------------- */
function xmlEscape(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

async function synthesize(text, voice) {
  const key = crypto.createHash('sha1').update(voice + '|' + text).digest('hex');
  const file = path.join(TTS_DIR, key + '.mp3');
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;

  const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 60000 });
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

  const tmp = file + '.part';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TTS timed out')), 70000);
    try {
      const { audioStream } = tts.toStream(xmlEscape(text));
      const out = fs.createWriteStream(tmp);
      audioStream.on('error', (e) => { clearTimeout(timer); reject(e); });
      out.on('error', (e) => { clearTimeout(timer); reject(e); });
      out.on('finish', () => { clearTimeout(timer); resolve(); });
      audioStream.pipe(out);
    } catch (e) { clearTimeout(timer); reject(e); }
  });
  fs.renameSync(tmp, file);
  return file;
}

async function ttsHandler(req, res) {
  const text = (req.method === 'POST' ? req.body && req.body.text : req.query.text) || '';
  const voice = (req.method === 'POST' ? req.body && req.body.voice : req.query.voice) || 'en-US-AriaNeural';
  if (!text.trim()) return res.status(400).json({ error: 'No text given' });
  if (text.length > 1500) return res.status(400).json({ error: 'Text too long (max 1500 characters)' });
  try {
    const file = await synthesize(text.slice(0, 1500), voice);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000');
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    console.error('TTS failed:', err.message);
    res.status(502).json({ error: 'Voice synthesis failed: ' + err.message });
  }
}
app.post('/api/tts', ttsHandler);
app.get('/api/tts', ttsHandler);

/* ---------------- WebM recording → MP4 ---------------- */
app.post('/api/convert', (req, res) => {
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!body.length) return res.status(400).json({ error: 'Empty upload' });

  const id = crypto.randomBytes(8).toString('hex');
  const inFile = path.join(TMP_DIR, id + '.webm');
  const outFile = path.join(TMP_DIR, id + '.mp4');
  fs.writeFileSync(inFile, body);

  const args = [
    '-y', '-i', inFile,
    // MediaRecorder WebMs have no duration/framerate metadata; without this
    // ffmpeg guesses 1000fps and duplicates thousands of frames (very slow)
    '-fps_mode', 'passthrough',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100',
    outFile
  ];
  const proc = spawn(ffmpegPath, args, { windowsHide: true });
  let errLog = '';
  const killTimer = setTimeout(() => { try { proc.kill(); } catch (e) {} }, 240000);
  proc.stderr.on('data', (d) => { errLog += d.toString(); if (errLog.length > 20000) errLog = errLog.slice(-20000); });
  proc.on('error', (e) => {
    clearTimeout(killTimer); cleanup();
    return res.status(500).json({ error: 'ffmpeg could not start: ' + e.message });
  });
  proc.on('close', (code) => {
    clearTimeout(killTimer);
    if (code !== 0 || !fs.existsSync(outFile)) {
      cleanup();
      return res.status(500).json({ error: 'Conversion failed', detail: errLog.split('\n').slice(-6).join('\n') });
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', 'attachment; filename="we-edits-video.mp4"');
    const stream = fs.createReadStream(outFile);
    stream.pipe(res);
    stream.on('close', cleanup);
    stream.on('error', cleanup);
  });

  function cleanup() {
    try { fs.unlinkSync(inFile); } catch (e) {}
    try { fs.unlinkSync(outFile); } catch (e) {}
  }
});

app.listen(PORT, () => {
  console.log('');
  console.log('  🎬 WE Edits Animation Studio is running!');
  console.log('  ➜  Open your browser and go to:  http://localhost:' + PORT);
  console.log('');
});
