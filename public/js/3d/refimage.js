/* ============================================================
   WE Edits Animation Studio · refimage.js (FIX 3)
   ------------------------------------------------------------
   Reference-image support — 100% LOCAL and FREE: images are read
   with a <canvas> in the visitor's own browser. Nothing is
   uploaded, no server endpoint and no paid API is involved.

   • analyzeCharacterImage(img) → skin / hair / clothing colours,
     mapped to the studio's palette entries, plus a display palette.
   • analyzeSceneImage(img)     → the closest BUILT-IN 3D
     environment + time-of-day lighting, from colour/brightness
     statistics. The photo is never turned into geometry and never
     pasted into the scene.

   Both analysers return { ok:false, why } when the pixels cannot
   support a real conclusion — the UI shows that message instead of
   pretending an image was used.
   ============================================================ */
import { SKIN_TONES, HAIR_COLORS, TOP_COLORS, BOTTOM_COLORS, SHOE_COLORS } from './character.js?v=28';
import { ENVIRONMENTS } from './environments.js';

export const REF_MAX_MB = 8;
export const REF_MAX_IMAGES = 6;
export const REF_ACCEPT = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
export const REF_STORE_PX = 240;          /* stored thumb long edge */

const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/* ---------------- file helpers ---------------- */
export function validateRefFile(file) {
  if (!file) return 'No file selected ✗';
  if (file.type && OK_TYPES.indexOf(file.type) < 0) {
    return 'Unsupported file type “' + file.type + '” — use PNG, JPG or WebP ✗';
  }
  if (!file.type && !/\.(png|jpe?g|webp)$/i.test(file.name || '')) {
    return 'Unsupported file — use PNG, JPG or WebP ✗';
  }
  if (file.size > REF_MAX_MB * 1024 * 1024) {
    return 'That image is ' + (file.size / 1048576).toFixed(1) + ' MB — max ' + REF_MAX_MB + ' MB ✗';
  }
  return null;
}

export function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error('file could not be read'));
    r.readAsDataURL(file);
  });
}

export function loadImageFromDataURL(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('image could not be decoded'));
    img.src = url;
  });
}

/* downscale to a small JPEG dataURL so a reference survives the
   ~5 MB localStorage budget and stays inside the project JSON */
export function shrinkToStore(img) {
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (!w || !h) return '';
  const scale = Math.min(1, REF_STORE_PX / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, cw, ch);
  return c.toDataURL('image/jpeg', 0.72);
}

/* ---------------- pixel sampling ---------------- */
function rgbToHsl(r, g, b, out) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  out.l = l;
  if (mx === mn) { out.h = 0; out.s = 0; return out; }
  const d = mx - mn;
  out.s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  out.h = h * 60;
  return out;
}
const _h = { h: 0, s: 0, l: 0 };

function toRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}
function hexOfRgb(r, g, b) {
  const t = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return '#' + t(r) + t(g) + t(b);
}
/* human-weighted RGB distance (green matters most) */
function dist2(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return 2 * dr * dr + 3 * dg * dg + 2 * db * db;
}
function nearestEntry(list, r, g, b) {
  let best = null, bd = Infinity;
  for (const e of list) {
    const c = e.hex && e.hex.length >= 7 ? toRgb(e.hex) : null;   /* skips 'none' */
    if (!c) continue;
    const d = dist2(r, g, b, c.r, c.g, c.b);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/* centre-cropped square grid of pixels (Uint8ClampedArray RGBA) */
function sampleGrid(img, size) {
  try {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const side = Math.min(w, h);
    const sx = (w - side) / 2, sy = (h - side) / 2;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    return g.getImageData(0, 0, size, size).data;
  } catch (e) {
    return null;                    /* tainted/undecodable canvas */
  }
}

/* top-N colours of a quantised histogram, as hex */
function paletteOf(px, n) {
  const bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const key = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);
    bins.set(key, (bins.get(key) || 0) + 1);
  }
  const sorted = [...bins.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  return sorted.map(([key]) => hexOfRgb(
    ((key >> 10) & 31) << 3, ((key >> 5) & 31) << 3, (key & 31) << 3));
}

function isSkinRgb(r, g, b) {
  rgbToHsl(r, g, b, _h);
  return _h.h >= 8 && _h.h <= 55 && _h.s >= 0.13 && _h.s <= 0.68 && _h.l >= 0.24 && _h.l <= 0.9;
}

/* ============================================================
   CHARACTER — colours of the person in the photo
   ============================================================ */
export function analyzeCharacterImage(img) {
  const size = 80;
  const px = sampleGrid(img, size);
  if (!px) return { ok: false, why: 'Couldn’t read that image’s pixels ✗' };

  /* background ≈ average of the four corners (8×8 blocks) */
  let br = 0, bg_ = 0, bb = 0, bn = 0;
  const corner = (ox, oy) => {
    for (let y = oy; y < oy + 8; y++) for (let x = ox; x < ox + 8; x++) {
      const i = (y * size + x) * 4;
      br += px[i]; bg_ += px[i + 1]; bb += px[i + 2]; bn++;
    }
  };
  corner(0, 0); corner(size - 8, 0); corner(0, size - 8); corner(size - 8, size - 8);
  br /= bn; bg_ /= bn; bb /= bn;

  /* is there actually a subject in the middle of the frame? */
  let subject = 0, centerN = 0;
  for (let y = Math.round(size * 0.1); y < size * 0.9; y++) {
    for (let x = Math.round(size * 0.2); x < size * 0.8; x++) {
      const i = (y * size + x) * 4;
      centerN++;
      if (dist2(px[i], px[i + 1], px[i + 2], br, bg_, bb) > 45 * 45) subject++;
    }
  }
  if (!centerN || subject / centerN < 0.12) {
    return { ok: false, why: 'Couldn’t find a subject in the centre of that image — try a photo with one person clearly in frame ✗' };
  }

  const bandAvg = (x0, x1, y0, y1, filter) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = Math.round(size * y0); y < size * y1; y++) {
      for (let x = Math.round(size * x0); x < size * x1; x++) {
        const i = (y * size + x) * 4;
        const pr = px[i], pg = px[i + 1], pb = px[i + 2];
        if (filter) { if (!filter(pr, pg, pb)) continue; }
        r += pr; g += pg; b += pb; n++;
      }
    }
    return n ? { r: r / n, g: g / n, b: b / n, n } : null;
  };
  const notBg = (r, g, b) => dist2(r, g, b, br, bg_, bb) > 40 * 40;

  /* --- skin: skin-hued pixels in the face band, else globally --- */
  const faceBand = bandAvg(0.34, 0.66, 0.14, 0.34, (r, g, b) => notBg(r, g, b) && isSkinRgb(r, g, b));
  let skinBand = faceBand;
  if (!skinBand || skinBand.n < 25) {
    skinBand = bandAvg(0.2, 0.8, 0.05, 0.6, (r, g, b) => notBg(r, g, b) && isSkinRgb(r, g, b));
  }
  if (!skinBand || skinBand.n < 25) {
    return { ok: false, why: 'Couldn’t detect a person’s skin tone in that image — try a clearer photo of one person ✗' };
  }

  /* --- hair: non-skin, non-background pixels above the face --- */
  const hairBand = bandAvg(0.3, 0.7, 0.02, 0.2,
    (r, g, b) => notBg(r, g, b) && !isSkinRgb(r, g, b));
  /* --- clothing --- */
  const torso = bandAvg(0.26, 0.74, 0.36, 0.58, (r, g, b) => notBg(r, g, b));
  const legs = bandAvg(0.3, 0.7, 0.62, 0.86, (r, g, b) => notBg(r, g, b));
  const feet = bandAvg(0.34, 0.66, 0.88, 0.99, (r, g, b) => notBg(r, g, b));

  const skin = nearestEntry(SKIN_TONES.filter(s => s.id !== 'robot'), skinBand.r, skinBand.g, skinBand.b);
  const top = torso ? nearestEntry(TOP_COLORS, torso.r, torso.g, torso.b) : null;
  const bottom = legs ? nearestEntry(BOTTOM_COLORS, legs.r, legs.g, legs.b) : null;
  const hair = (hairBand && hairBand.n >= 20)
    ? nearestEntry(HAIR_COLORS.filter(h => h.id !== 'none'), hairBand.r, hairBand.g, hairBand.b) : null;
  let shoes = null;
  if (feet && feet.n >= 10) {
    const cand = nearestEntry(SHOE_COLORS, feet.r, feet.g, feet.b);
    const c = cand && toRgb(cand.hex);
    if (c && dist2(feet.r, feet.g, feet.b, c.r, c.g, c.b) < 95 * 95) shoes = cand;   /* only if close */
  }

  const parts = [];
  if (skin) parts.push(skin.label + ' skin');
  if (top) parts.push(top.id + ' top');
  if (hair) parts.push(hair.id + ' hair');
  if (bottom) parts.push(bottom.id + ' trousers');

  return {
    ok: true,
    skin: skin ? { id: skin.id, hex: skin.hex, label: skin.label } : null,
    top: top ? { id: top.id, hex: top.hex } : null,
    bottom: bottom ? { id: bottom.id, hex: bottom.hex } : null,
    hair: hair ? { id: hair.id, hex: hair.hex } : null,
    shoes: shoes ? { id: shoes.id, hex: shoes.hex } : null,
    palette: paletteOf(px, 6),
    summary: parts.join(' · ')
  };
}

/* ============================================================
   SCENE — closest built-in 3D environment + time of day
   ============================================================ */
/* feature vectors: [green, blue, warm, neutral, bright, saturation] */
const ENV_ARCH = {
  park:       [0.45, 0.08, 0.15, 0.25, 0.72, 0.35],
  street:     [0.08, 0.28, 0.10, 0.42, 0.78, 0.18],
  office:     [0.04, 0.16, 0.10, 0.55, 0.65, 0.12],
  school:     [0.06, 0.24, 0.12, 0.44, 0.80, 0.16],
  kitchen:    [0.05, 0.08, 0.32, 0.38, 0.82, 0.20],
  shop:       [0.05, 0.08, 0.48, 0.30, 0.70, 0.30],
  livingroom: [0.06, 0.12, 0.42, 0.34, 0.55, 0.24],
  bedroom:    [0.04, 0.22, 0.22, 0.35, 0.34, 0.20],
  studio:     [0.03, 0.10, 0.12, 0.55, 0.60, 0.10]
};
const ENV_W = [3, 1.5, 1.5, 1, 1.5, 1];

export function analyzeSceneImage(img) {
  const size = 64;
  const px = sampleGrid(img, size);
  if (!px) return { ok: false, why: 'Couldn’t read that image’s pixels ✗' };

  const n = size * size;
  let green = 0, blue = 0, warm = 0, neutral = 0;
  let lumaSum = 0, lumaSq = 0, satSum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    rgbToHsl(r, g, b, _h);
    const s = _h.s, h = _h.h;
    if (s > 0.15 && h >= 70 && h <= 170) green++;
    else if (s > 0.15 && h >= 190 && h <= 265) blue++;
    else if (s > 0.2 && (h < 60 || h > 330)) warm++;
    else if (s <= 0.12) neutral++;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    lumaSum += y; lumaSq += y * y;
    satSum += s;
  }
  const brightness = (lumaSum / n) / 255;
  const variance = lumaSq / n - (lumaSum / n) * (lumaSum / n);
  if (variance < 64) {               /* stddev < 8 → flat/blank image */
    return { ok: false, why: 'That image looks blank — there’s no scene detail to analyse ✗' };
  }
  const f = [green / n, blue / n, warm / n, neutral / n, brightness, satSum / n];

  let best = null, bd = Infinity;
  for (const id of Object.keys(ENV_ARCH)) {
    if (!ENVIRONMENTS.some(e => e.id === id)) continue;
    const a = ENV_ARCH[id];
    let d = 0;
    for (let i = 0; i < 6; i++) { const df = f[i] - a[i]; d += ENV_W[i] * df * df; }
    if (d < bd) { bd = d; best = id; }
  }
  const environment = best || 'studio';
  const timeOfDay = brightness < 0.30 ? 'night' : brightness < 0.52 ? 'dusk' : 'day';
  const envName = (ENVIRONMENTS.find(e => e.id === environment) || {}).label || environment;
  const todName = { day: 'daylight', dawn: 'dawn', dusk: 'dusk', night: 'night' }[timeOfDay] || 'daylight';

  return {
    ok: true,
    environment,
    timeOfDay,
    brightness: Math.round(brightness * 100) / 100,
    palette: paletteOf(px, 6),
    summary: String(envName).replace(/^\S+\s*/, '') + ' · ' + todName
  };
}
