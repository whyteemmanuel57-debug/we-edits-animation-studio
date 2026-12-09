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

/* always revalidate code assets (ETag → cheap 304s) so an edited
   .js/.css/.html is never served stale from the browser cache */
/* the 3D studio is the ONLY workspace: / and /index.html both lead there */
app.get('/index.html', (req, res) => res.redirect('/studio3d.html'));
app.use(express.static(path.join(ROOT, 'public'), {
  index: 'studio3d.html',
  setHeaders(res, filePath) {
    if (/\.(js|mjs|cjs|css|html)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.raw({ type: ['video/webm', 'application/octet-stream'], limit: '500mb' }));

/* ---------------- voices offered in the UI ----------------
   Phase 4 completion: the free Edge endpoint publishes its FULL
   neural catalogue (300+ voices, no key / no quota). We fetch it
   once, cache it to disk (cache/voices.json · 7-day TTL) and serve
   it English-first with gender / locale / personality metadata so
   the character voice pickers can offer age- and style-appropriate
   options. The original hand-picked 13 remain as the offline
   fallback. Shape stays [{ id, label, … }] for old clients. */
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

const VOICES_FILE = path.join(ROOT, 'cache', 'voices.json');
const VOICES_TTL = 7 * 24 * 3600 * 1000;
let voicesMem = null;
let voicesReq = null;

function prettyVoiceName(short) {
  const n = String(short || '').replace(/Neural$/i, '').split('-').pop() || String(short);
  return n.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}
function shapeVoice(v) {
  const locale = v.Locale || '';
  const region = locale.split('-')[1] || (/^en/i.test(locale) ? 'EN' : locale);
  const female = /female/i.test(v.Gender || '');
  let personalities = '';
  if (v.VoiceTag && Array.isArray(v.VoiceTag.VoicePersonalities)) {
    personalities = v.VoiceTag.VoicePersonalities.join(', ');
  }
  return {
    id: v.ShortName,
    label: prettyVoiceName(v.ShortName) + ' · ' + region + ' ' + (female ? 'female' : 'male'),
    gender: female ? 'female' : 'male',
    locale,
    localeName: v.LocaleName || '',
    friendly: v.FriendlyName || '',
    personalities
  };
}
function sortVoices(list) {
  const seen = new Set();
  const out = [];
  for (const v of list) { if (v && v.id && !seen.has(v.id)) { seen.add(v.id); out.push(v); } }
  const rank = (v) => (/^en-/i.test(v.locale || '') ? 0 : 1);
  out.sort((a, b) => rank(a) - rank(b) ||
    String(a.locale).localeCompare(String(b.locale)) ||
    a.gender.localeCompare(b.gender) ||
    a.label.localeCompare(b.label));
  return out;
}

async function loadVoices() {
  if (voicesMem) return voicesMem;
  if (voicesReq) return voicesReq;
  voicesReq = (async () => {
    let disk = null;
    try {
      const j = JSON.parse(fs.readFileSync(VOICES_FILE, 'utf8'));
      if (j && Array.isArray(j.voices) && j.voices.length) disk = j;
    } catch (e) { /* no cache yet */ }
    if (disk && Date.now() - (disk.at || 0) < VOICES_TTL) {
      voicesMem = disk.voices;
      return voicesMem;
    }
    try {
      const { MsEdgeTTS } = require('msedge-tts');
      const raw = await new MsEdgeTTS({ connectionTimeoutMs: 8000 }).getVoices();
      const list = sortVoices((Array.isArray(raw) ? raw : [])
        .filter((v) => v && v.ShortName && v.Status !== 'Deprecated')
        .map(shapeVoice));
      if (!list.length) throw new Error('empty catalogue');
      voicesMem = list;
      fs.writeFile(VOICES_FILE, JSON.stringify({ at: Date.now(), voices: list }),
        () => { /* best-effort cache */ });
      return voicesMem;
    } catch (e) {
      console.warn('[voices] live catalogue failed:', e.message);
      if (disk) { voicesMem = disk.voices; return voicesMem; }   /* any age */
      voicesMem = VOICES.slice();                                /* hand-picked 13 */
      return voicesMem;
    }
  })();
  return voicesReq;
}

app.get('/api/voices', async (req, res) => {
  try { res.json(await loadVoices()); }
  catch (e) { res.json(VOICES); }
});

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

async function synthesize(text, voice, pro = {}) {
  const proKey = `${pro.rate || 0}|${pro.pitch || 0}|${pro.volume == null ? 100 : pro.volume}`;
  const key = crypto.createHash('sha1').update(voice + '|' + proKey + '|' + text).digest('hex');
  const file = path.join(TTS_DIR, key + '.mp3');
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;

  const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 60000 });
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

  /* delivery shaping: speed / pitch / volume (percent, clamped) */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
  const rate = clamp(pro.rate, -60, 100);
  const pitch = clamp(pro.pitch, -50, 50);
  const volume = clamp(pro.volume == null ? 100 : pro.volume, 0, 200);
  const opts = {
    rate: rate === 0 ? 1.0 : (rate > 0 ? '+' + rate + '%' : rate + '%'),
    pitch: pitch === 0 ? '+0Hz' : (pitch > 0 ? '+' + pitch + '%' : pitch + '%'),
    volume
  };

  const tmp = file + '.part';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TTS timed out')), 70000);
    try {
      const { audioStream } = tts.toStream(xmlEscape(text), opts);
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
  const src = req.method === 'POST' ? (req.body || {}) : (req.query || {});
  const text = src.text || '';
  const voice = src.voice || 'en-US-AriaNeural';
  const pro = {
    rate: src.rate != null ? Number(src.rate) : 0,
    pitch: src.pitch != null ? Number(src.pitch) : 0,
    volume: src.volume != null ? Number(src.volume) : 100
  };
  if (!text.trim()) return res.status(400).json({ error: 'No text given' });
  if (text.length > 1500) return res.status(400).json({ error: 'Text too long (max 1500 characters)' });
  try {
    const file = await synthesize(text.slice(0, 1500), voice, pro);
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
