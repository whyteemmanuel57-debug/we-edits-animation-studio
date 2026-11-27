/* ============================================================
   scenes.js — builds colorful 2D cartoon scenes as SVG
   and animates them smoothly with JavaScript (time-based,
   so every frame can be rendered, previewed and exported).
   ============================================================ */
window.ToonScenes = (function () {
  const SVGNS = 'http://www.w3.org/2000/svg';
  const W = 1280, H = 720;
  let seq = 0;

  /* ---------- tiny helpers ---------- */
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
  const easeOutBack = (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  const easeOutBounce = (p) => {
    const n1 = 7.5625, d1 = 2.75;
    if (p < 1 / d1) return n1 * p * p;
    if (p < 2 / d1) { p -= 1.5 / d1; return n1 * p * p + .75; }
    if (p < 2.5 / d1) { p -= 2.25 / d1; return n1 * p * p + .9375; }
    p -= 2.625 / d1; return n1 * p * p + .984375;
  };
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function lg(defs, id, colors) {
    const g = el('linearGradient', { id, x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, defs);
    colors.forEach((c, i) => el('stop', { offset: (i / (colors.length - 1) * 100) + '%', 'stop-color': c }, g));
    return g;
  }
  function wrapText(text, maxChars, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = []; let cur = '';
    for (const w of words) {
      if (!cur) cur = w;
      else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      const out = lines.slice(0, maxLines);
      out[maxLines - 1] = out[maxLines - 1].replace(/\s*\S*$/, '') + '…';
      return out;
    }
    return lines;
  }

  /* ---------- reusable props ---------- */
  function cloud(x0, y0, s, speed) {
    const g = el('g', { transform: `translate(${x0},${y0}) scale(${s})` });
    const c = { fill: '#ffffff', opacity: .93 };
    el('rect', { x: -46, y: 4, width: 132, height: 34, rx: 17, ...c }, g);
    el('circle', { cx: -14, cy: 4, r: 26, ...c }, g);
    el('circle', { cx: 24, cy: -8, r: 34, ...c }, g);
    el('circle', { cx: 58, cy: 6, r: 24, ...c }, g);
    return { g, tick(t) { const x = ((x0 + t * speed) % (W + 320)) - 160; g.setAttribute('transform', `translate(${x},${y0}) scale(${s})`); } };
  }
  function bird(x0, y0, scale, speed) {
    const g = el('g', { transform: `translate(${x0},${y0}) scale(${scale})` });
    const p = el('path', { d: 'M0,0 q10,-11 20,0 q10,-11 20,0', fill: 'none', stroke: '#2f2a4f', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
    return { g, tick(t) { const x = ((x0 + t * speed) % (W + 240)) - 120; const flap = Math.sin(t * 6 + x0) * 5; p.setAttribute('d', `M0,0 q10,${-11 + flap} 20,0 q10,${-11 - flap} 20,0`); g.setAttribute('transform', `translate(${x},${y0 + Math.sin(t * 1.4 + x0) * 8}) scale(${scale})`); } };
  }
  function flower(x, y, s, color) {
    const g = el('g', { transform: `translate(${x},${y}) scale(${s})` });
    el('path', { d: 'M0,0 L0,-26', stroke: '#3f8f3a', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
    el('ellipse', { cx: -7, cy: -14, rx: 7, ry: 4, fill: '#3f8f3a', transform: 'rotate(-30 -7 -14)' }, g);
    for (let i = 0; i < 5; i++) el('circle', { cx: Math.cos(i * 1.2566) * 9, cy: -26 + Math.sin(i * 1.2566) * 9, r: 7, fill: color }, g);
    el('circle', { cx: 0, cy: -26, r: 6, fill: '#ffd93d' }, g);
    return { g, tick(t) { g.setAttribute('transform', `translate(${x},${y}) rotate(${Math.sin(t * 2 + x) * 5}) scale(${s})`); } };
  }
  function starField(g, rnd, count, u, sizeMin, sizeMax) {
    const stars = [];
    for (let i = 0; i < count; i++) {
      const x = rnd() * W, y = rnd() * 560, r = sizeMin + rnd() * (sizeMax - sizeMin);
      const s = el('circle', { cx: x, cy: y, r, fill: '#fff' }, g);
      stars.push({ s, ph: rnd() * 6.28 });
    }
    return (t) => stars.forEach((o, i) => o.s.setAttribute('opacity', (0.35 + 0.65 * Math.abs(Math.sin(t * 1.8 + o.ph))).toFixed(2)));
  }
  function tree(x, y, s, rnd) {
    const g = el('g', { transform: `translate(${x},${y}) scale(${s})` });
    el('rect', { x: -13, y: -95, width: 26, height: 100, rx: 8, fill: '#7a4b2a' }, g);
    const greens = ['#2f9e58', '#39b568', '#278a4c'];
    el('circle', { cx: 0, cy: -135, r: 66, fill: greens[0] }, g);
    el('circle', { cx: -44, cy: -104, r: 48, fill: greens[1] }, g);
    el('circle', { cx: 44, cy: -108, r: 50, fill: greens[2] }, g);
    el('circle', { cx: 6, cy: -176, r: 44, fill: greens[1] }, g);
    if (rnd() < .5) el('circle', { cx: -30, cy: -150, r: 6, fill: '#ff5c8a' }, g);
    return g;
  }
  function pine(x, y, s) {
    const g = el('g', { transform: `translate(${x},${y}) scale(${s})` });
    el('rect', { x: -9, y: -40, width: 18, height: 44, rx: 5, fill: '#7a4b2a' }, g);
    const tiers = [[0, -130, 62], [0, -92, 76], [0, -50, 88]];
    tiers.forEach(([cx, cy, r]) => {
      el('path', { d: `M${cx - r},${cy + 46} L${cx},${cy - 46} L${cx + r},${cy + 46} Z`, fill: '#2f7d54' }, g);
      el('path', { d: `M${cx - r * .45},${cy - 4} L${cx},${cy - 46} L${cx + r * .45},${cy - 4} Z`, fill: '#eaf7ff', opacity: .9 }, g);
    });
    return g;
  }
  function sunRays(g, r1, r2, n, color) {
    const rays = el('g', {}, g);
    for (let i = 0; i < n; i++) el('rect', { x: -3, y: -r1, width: 6, height: r1 - r2, rx: 3, fill: color, transform: `rotate(${i * 360 / n})` }, rays);
    return rays;
  }

  /* ================= BACKGROUNDS ================= */
  const BACKGROUNDS = {

    meadow(defs, rnd, u) {
      lg(defs, u + 'sky', ['#7ec8f7', '#bfe7ff', '#e9f9ff']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const sun = el('g', { transform: 'translate(1075,125)' }, g);
      el('circle', { r: 74, fill: '#ffe27a', opacity: .35 }, sun);
      const rays = sunRays(sun, 74, 50, 12, '#ffd93d');
      el('circle', { r: 46, fill: '#ffd93d' }, sun);
      const clouds = [cloud(60, 95, 1, 10), cloud(420, 160, .7, 14), cloud(760, 80, 1.25, 8)];
      clouds.forEach(c => g.appendChild(c.g));
      el('path', { d: 'M0,470 Q220,370 470,455 T980,430 T1280,460 L1280,720 L0,720Z', fill: '#a8dc86' }, g);
      el('path', { d: 'M0,545 Q260,455 560,530 T1100,515 T1280,540 L1280,720 L0,720Z', fill: '#83c963' }, g);
      el('path', { d: 'M0,612 Q320,562 640,602 T1280,597 L1280,720 L0,720Z', fill: '#5fb84e' }, g);
      const cols = ['#ff5c8a', '#ffd93d', '#ffffff', '#c77dff', '#ff8fab'];
      const flowers = [];
      for (let i = 0; i < 12; i++) { const f = flower(30 + rnd() * (W - 60), 645 + rnd() * 62, .7 + rnd() * .7, cols[i % cols.length]); g.appendChild(f.g); flowers.push(f); }
      const bfly = [];
      for (let i = 0; i < 2; i++) { const b = butterfly(200 + rnd() * 700, 300 + rnd() * 160); g.appendChild(b.g); bfly.push(b); }
      return { root: g, tick(t) { rays.setAttribute('transform', `rotate(${t * 14})`); clouds.forEach(c => c.tick(t)); flowers.forEach(f => f.tick(t)); bfly.forEach(b => b.tick(t)); } };
    },

    sunset(defs, rnd, u) {
      lg(defs, u + 'sky', ['#ff7e5f', '#ffb26b', '#ffe3a8']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const sun = el('g', { transform: 'translate(640,565)' }, g);
      el('circle', { r: 130, fill: '#fff3b8', opacity: .35 }, sun);
      el('circle', { r: 88, fill: '#fff0a3' }, sun);
      const clouds = [cloud(100, 120, 1.1, 9), cloud(620, 90, .8, 13), cloud(950, 200, 1.3, 7)];
      clouds.forEach((c, i) => { c.g.querySelectorAll('rect,circle').forEach(n => n.setAttribute('fill', i % 2 ? '#ffc2cf' : '#ffd9e2')); g.appendChild(c.g); });
      const birds = [bird(150, 240, 1.1, 26), bird(500, 180, .8, 33), bird(880, 300, .9, 22)];
      birds.forEach(b => g.appendChild(b.g));
      el('path', { d: 'M0,540 Q200,470 430,530 T900,515 T1280,545 L1280,720 L0,720Z', fill: '#8a4f9e', opacity: .85 }, g);
      el('path', { d: 'M0,610 Q300,545 640,600 T1280,595 L1280,720 L0,720Z', fill: '#5d3377' }, g);
      return { root: g, tick(t) { clouds.forEach(c => c.tick(t)); birds.forEach(b => b.tick(t)); sun.setAttribute('transform', `translate(640,${565 + Math.sin(t * .4) * 6})`); } };
    },

    night(defs, rnd, u) {
      lg(defs, u + 'sky', ['#0c1238', '#1c2564', '#343a80']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const twinkle = starField(g, rnd, 70, u, 1, 2.6);
      const moon = el('g', { transform: 'translate(1055,130)' }, g);
      el('circle', { r: 96, fill: '#f6f1c9', opacity: .12 }, moon);
      el('circle', { r: 54, fill: '#f6f1c9' }, moon);
      el('circle', { cx: -16, cy: -10, r: 9, fill: '#e6dfae' }, moon);
      el('circle', { cx: 14, cy: 14, r: 6, fill: '#e6dfae' }, moon);
      const shot = el('g', { opacity: 0 }, g);
      el('line', { x1: 0, y1: 0, x2: 70, y2: 34, stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round' }, shot);
      el('circle', { cx: 70, cy: 34, r: 4, fill: '#fff' }, shot);
      el('path', { d: 'M0,505 Q240,430 520,495 T1030,480 T1280,510 L1280,720 L0,720Z', fill: '#141a45' }, g);
      el('path', { d: 'M0,590 Q320,530 660,585 T1280,580 L1280,720 L0,720Z', fill: '#0e1236' }, g);
      const flies = [];
      for (let i = 0; i < 7; i++) flies.push({ c: el('circle', { cx: rnd() * W, cy: 480 + rnd() * 200, r: 4, fill: '#ffe66d' }, g), ph: rnd() * 6.28, x0: rnd() * W, y0: 480 + rnd() * 200 });
      return { root: g, tick(t) { twinkle(t); flies.forEach(f => { f.c.setAttribute('cx', f.x0 + Math.sin(t * .8 + f.ph) * 40); f.c.setAttribute('cy', f.y0 + Math.cos(t * .6 + f.ph) * 24); f.c.setAttribute('opacity', (.25 + .75 * Math.abs(Math.sin(t * 2.4 + f.ph))).toFixed(2)); }); const p = (t % 9) / 9; if (p < .12) { shot.setAttribute('opacity', (1 - p / .12).toFixed(2)); shot.setAttribute('transform', `translate(${180 + p / .12 * 620},${60 + p / .12 * 260})`); } else shot.setAttribute('opacity', 0); } };
    },

    ocean(defs, rnd, u) {
      lg(defs, u + 'sky', ['#7ec8f7', '#c9ecff']);
      lg(defs, u + 'sea', ['#37b6e6', '#1a7cc0']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: 440, fill: `url(#${u}sky)` }, g);
      const sun = el('g', { transform: 'translate(1080,120)' }, g);
      el('circle', { r: 70, fill: '#ffe27a', opacity: .3 }, sun);
      el('circle', { r: 44, fill: '#ffd93d' }, sun);
      const clouds = [cloud(90, 110, .9, 11), cloud(560, 70, .7, 15)];
      clouds.forEach(c => g.appendChild(c.g));
      el('rect', { x: 0, y: 430, width: W, height: H - 430, fill: `url(#${u}sea)` }, g);
      const waves = [];
      for (let i = 0; i < 3; i++) {
        const w = el('path', { d: 'M0,0 q40,-14 80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0', fill: 'none', stroke: '#bfeaff', 'stroke-width': 6, opacity: .55 - i * .12, transform: `translate(0,${470 + i * 78})` }, g);
        waves.push({ w, y: 470 + i * 78, sp: 26 + i * 14 });
      }
      const boat = el('g', { transform: 'translate(430,455)' }, g);
      el('path', { d: 'M-70,10 L70,10 L48,48 L-48,48 Z', fill: '#8b5a2b' }, boat);
      el('rect', { x: -4, y: -120, width: 7, height: 130, fill: '#6b4423' }, boat);
      el('path', { d: 'M6,-116 L74,4 L6,4 Z', fill: '#fff' }, boat);
      el('path', { d: 'M-6,-116 L-58,4 L-6,4 Z', fill: '#ff6b6b' }, boat);
      el('circle', { cx: 6, cy: -124, r: 8, fill: '#ff5c8a' }, boat);
      const birds = [bird(200, 160, .9, 24), bird(700, 120, .7, 30)];
      birds.forEach(b => g.appendChild(b.g));
      const bubbles = [];
      for (let i = 0; i < 6; i++) bubbles.push({ c: el('circle', { cx: 0, cy: 0, r: 4 + rnd() * 5, fill: '#fff', opacity: .5 }, g), ph: rnd() * 8, x: 120 + rnd() * 1000 });
      return { root: g, tick(t) { clouds.forEach(c => c.tick(t)); birds.forEach(b => b.tick(t)); waves.forEach(o => o.w.setAttribute('transform', `translate(${-((t * o.sp) % 80)},${o.y})`)); boat.setAttribute('transform', `translate(430,${455 + Math.sin(t * 1.3) * 7}) rotate(${Math.sin(t * 1.1) * 4})`); bubbles.forEach(b => { const p = ((t * .35 + b.ph) % 1); b.c.setAttribute('cx', b.x + Math.sin(t + b.ph) * 14); b.c.setAttribute('cy', 700 - p * 300); b.c.setAttribute('opacity', (.5 * (1 - p)).toFixed(2)); }); } };
    },

    forest(defs, rnd, u) {
      lg(defs, u + 'sky', ['#8fd8ff', '#dff6e9']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const rays = el('g', { opacity: .22 }, g);
      for (let i = 0; i < 4; i++) el('path', { d: `M${140 + i * 260},0 L${260 + i * 260},0 L${420 + i * 260},640 L${250 + i * 260},640 Z`, fill: '#fffbe0' }, rays);
      const trees = [];
      const xs = [60, 300, 560, 830, 1080, 1240];
      xs.forEach((x, i) => { const t = tree(x, 640 - (i % 3) * 26, .8 + rnd() * .5, rnd); g.appendChild(t); trees.push(t); });
      el('path', { d: 'M0,600 Q320,560 640,595 T1280,590 L1280,720 L0,720Z', fill: '#3f9e5a' }, g);
      const leaves = [];
      const lcols = ['#ffb703', '#ff7b00', '#e63946', '#8ac926'];
      for (let i = 0; i < 10; i++) leaves.push({ e: el('ellipse', { rx: 9, ry: 5, fill: lcols[i % 4] }, g), ph: rnd() * 8, x: rnd() * W, sp: 30 + rnd() * 30 });
      return { root: g, tick(t) { rays.setAttribute('transform', `translate(${Math.sin(t * .5) * 18},0)`); leaves.forEach(l => { const y = ((t * l.sp + l.ph * 90) % 820) - 80; l.e.setAttribute('cx', l.x + Math.sin(t * 1.2 + l.ph) * 46); l.e.setAttribute('cy', y); l.e.setAttribute('transform', `rotate(${t * 90 + l.ph * 57})`); }); } };
    },

    city(defs, rnd, u) {
      lg(defs, u + 'sky', ['#ff9a3c', '#ffd18a', '#ffe9c0']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      el('circle', { cx: 640, cy: 330, r: 95, fill: '#fff0a3' }, g);
      const wins = [];
      let x = -10;
      while (x < W + 40) {
        const bw = 90 + rnd() * 80, bh = 210 + rnd() * 260;
        const col = ['#332e63', '#3d3670', '#2a2555'][Math.floor(rnd() * 3)];
        el('rect', { x, y: 640 - bh, width: bw, height: bh, fill: col, rx: 6 }, g);
        for (let wx = x + 14; wx < x + bw - 20; wx += 30) {
          for (let wy = 640 - bh + 18; wy < 620; wy += 38) {
            const lit = rnd() < .45;
            if (lit) wins.push({ r: el('rect', { x: wx, y: wy, width: 15, height: 20, rx: 3, fill: '#ffd93d' }, g), ph: rnd() * 6.28 });
            else el('rect', { x: wx, y: wy, width: 15, height: 20, rx: 3, fill: '#4a4380' }, g);
          }
        }
        x += bw + 12;
      }
      el('rect', { x: 0, y: 640, width: W, height: 80, fill: '#2b2b3d' }, g);
      for (let d = 0; d < W; d += 90) el('rect', { x: d, y: 678, width: 44, height: 6, rx: 3, fill: '#ffd93d', opacity: .8 }, g);
      function car(x0, color, speed, lane) {
        const c = el('g', { transform: `translate(${x0},${lane})` });
        el('rect', { x: -46, y: -26, width: 92, height: 26, rx: 10, fill: color }, c);
        el('rect', { x: -22, y: -42, width: 46, height: 20, rx: 9, fill: color }, c);
        el('rect', { x: -16, y: -38, width: 34, height: 13, rx: 6, fill: '#cfeaff' }, c);
        el('circle', { cx: -26, cy: 0, r: 10, fill: '#171432' }, c);
        el('circle', { cx: 26, cy: 0, r: 10, fill: '#171432' }, c);
        return { c, tick(t) { const M = W + 200; const p = (((x0 + t * speed) % M) + M) % M; c.setAttribute('transform', `translate(${p - 100},${lane})`); } };
      }
      const cars = [car(-60, '#ff5c8a', 150, 700), car(400, '#2ec8d8', -120, 665)];
      const birds = [bird(200, 130, .8, 26), bird(760, 90, .6, 33)];
      birds.forEach(b => g.appendChild(b.g));
      return { root: g, tick(t) { cars.forEach(c => c.tick(t)); birds.forEach(b => b.tick(t)); wins.forEach(o => o.r.setAttribute('opacity', (.55 + .45 * Math.abs(Math.sin(t * .9 + o.ph))).toFixed(2))); } };
    },

    space(defs, rnd, u) {
      lg(defs, u + 'sky', ['#0d0630', '#241056', '#3b1470']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      el('ellipse', { cx: 950, cy: 560, rx: 420, ry: 240, fill: '#7c5cff', opacity: .16 }, g);
      el('ellipse', { cx: 260, cy: 180, rx: 320, ry: 190, fill: '#ff5ca8', opacity: .13 }, g);
      const twinkle = starField(g, rnd, 90, u, .8, 2.8);
      const planet = el('g', { transform: 'translate(1040,190)' }, g);
      const ring = el('ellipse', { rx: 140, ry: 34, fill: 'none', stroke: '#ffd93d', 'stroke-width': 12, opacity: .85, transform: 'rotate(-18)' }, planet);
      el('circle', { r: 84, fill: '#ff7ab6' }, planet);
      el('ellipse', { cy: -24, rx: 68, ry: 15, fill: '#ff9cc9', opacity: .6 }, planet);
      el('circle', { cx: -30, cy: 34, r: 15, fill: '#e8659f' }, planet);
      el('circle', { cx: 26, cy: -46, r: 10, fill: '#e8659f' }, planet);
      el('circle', { cx: 220, cy: 90, r: 38, fill: '#5ad1ff' }, g);
      const rocket = el('g', {}, g);
      el('path', { d: 'M0,0 C26,-16 40,-46 40,-78 C40,-96 24,-108 0,-108 C-24,-108 -40,-96 -40,-78 C-40,-46 -26,-16 0,0 Z', fill: '#f2f4ff' }, rocket);
      el('circle', { cx: 0, cy: -70, r: 17, fill: '#2ec8d8', stroke: '#7c5cff', 'stroke-width': 5 }, rocket);
      el('path', { d: 'M-40,-30 L-66,4 L-40,4 Z', fill: '#ff5c8a' }, rocket);
      el('path', { d: 'M40,-30 L66,4 L40,4 Z', fill: '#ff5c8a' }, rocket);
      const flame = el('path', { d: 'M-16,4 Q0,52 16,4 Z', fill: '#ffd93d' }, rocket);
      return { root: g, tick(t) { twinkle(t); ring.setAttribute('transform', `rotate(${-18 + Math.sin(t * .5) * 4})`); const x = -180 + ((t * 95) % (W + 400)); rocket.setAttribute('transform', `translate(${x},${430 + Math.sin(t * 1.4) * 40}) rotate(${8 + Math.sin(t * 1.4) * 6})`); flame.setAttribute('transform', `scale(1,${(.7 + Math.abs(Math.sin(t * 18)) * .7).toFixed(2)})`); } };
    },

    winter(defs, rnd, u) {
      lg(defs, u + 'sky', ['#cfeeff', '#f2fbff']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const sun = el('g', { transform: 'translate(1100,120)' }, g);
      el('circle', { r: 66, fill: '#fff7c2', opacity: .5 }, sun);
      el('circle', { r: 40, fill: '#fff7c2' }, sun);
      const clouds = [cloud(80, 110, 1, 9), cloud(600, 70, .75, 13)];
      clouds.forEach(c => { c.g.querySelectorAll('rect,circle').forEach(n => { n.setAttribute('fill', '#ffffff'); n.setAttribute('opacity', .98); }); g.appendChild(c.g); });
      const pines = [pine(140, 620, 1), pine(360, 655, .8), pine(980, 645, .95), pine(1180, 615, 1.15)];
      pines.forEach(p => g.appendChild(p));
      el('path', { d: 'M0,590 Q260,545 540,585 T1080,575 T1280,595 L1280,720 L0,720Z', fill: '#ffffff' }, g);
      el('path', { d: 'M0,655 Q340,620 700,650 T1280,645 L1280,720 L0,720Z', fill: '#eaf6ff' }, g);
      const man = el('g', { transform: 'translate(760,600)' }, g);
      el('circle', { cy: -70, r: 46, fill: '#fff' }, man);
      el('circle', { cy: -6, r: 62, fill: '#fff' }, man);
      el('circle', { cx: -14, cy: -80, r: 5, fill: '#241f47' }, man);
      el('circle', { cx: 14, cy: -80, r: 5, fill: '#241f47' }, man);
      el('path', { d: 'M0,-72 L22,-64 L0,-58 Z', fill: '#ff8c42' }, man);
      el('rect', { x: -34, y: -140, width: 68, height: 14, fill: '#241f47' }, man);
      el('rect', { x: -24, y: -172, width: 48, height: 34, rx: 5, fill: '#241f47' }, man);
      const flakes = [];
      for (let i = 0; i < 30; i++) flakes.push({ c: el('circle', { r: 2 + rnd() * 3.5, fill: '#fff' }, g), ph: rnd() * 8, x: rnd() * W, sp: 26 + rnd() * 34 });
      return { root: g, tick(t) { clouds.forEach(c => c.tick(t)); flakes.forEach(f => { const y = ((t * f.sp + f.ph * 95) % 800) - 60; f.c.setAttribute('cx', f.x + Math.sin(t + f.ph) * 26); f.c.setAttribute('cy', y); }); } };
    },

    desert(defs, rnd, u) {
      lg(defs, u + 'sky', ['#ffcf7a', '#ffeed2']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const sun = el('g', { transform: 'translate(240,140)' }, g);
      el('circle', { r: 86, fill: '#ff9f43', opacity: .3 }, sun);
      el('circle', { r: 54, fill: '#ff9f43' }, sun);
      const clouds = [cloud(560, 100, .8, 12), cloud(1000, 170, 1.1, 8)];
      clouds.forEach(c => { c.g.querySelectorAll('rect,circle').forEach(n => n.setAttribute('fill', '#fff6e5')); g.appendChild(c.g); });
      el('path', { d: 'M0,470 Q240,400 520,465 T1040,450 T1280,480 L1280,720 L0,720Z', fill: '#f4b860' }, g);
      el('path', { d: 'M0,560 Q300,485 640,555 T1280,550 L1280,720 L0,720Z', fill: '#eaa952' }, g);
      el('path', { d: 'M0,650 Q400,595 800,645 T1280,640 L1280,720 L0,720Z', fill: '#e09b47' }, g);
      const cac = el('g', { transform: 'translate(980,640)' }, g);
      el('rect', { x: -16, y: -150, width: 32, height: 155, rx: 16, fill: '#3f9e5a' }, cac);
      el('path', { d: 'M-16,-95 q-42,0 -42,-42 v-16', fill: 'none', stroke: '#3f9e5a', 'stroke-width': 26, 'stroke-linecap': 'round' }, cac);
      el('path', { d: 'M16,-118 q42,0 42,-46 v-14', fill: 'none', stroke: '#3f9e5a', 'stroke-width': 26, 'stroke-linecap': 'round' }, cac);
      const cactus2 = el('g', { transform: 'translate(180,690) scale(.7)' }, g);
      el('rect', { x: -16, y: -150, width: 32, height: 155, rx: 16, fill: '#37904f' }, cactus2);
      el('path', { d: 'M16,-100 q40,0 40,-40 v-12', fill: 'none', stroke: '#37904f', 'stroke-width': 26, 'stroke-linecap': 'round' }, cactus2);
      const birds = [bird(500, 200, .8, 26), bird(820, 140, .6, 32)];
      birds.forEach(b => g.appendChild(b.g));
      return { root: g, tick(t) { clouds.forEach(c => c.tick(t)); birds.forEach(b => b.tick(t)); sun.setAttribute('transform', `translate(240,${140 + Math.sin(t * .5) * 5})`); } };
    },

    rainbow(defs, rnd, u) {
      lg(defs, u + 'sky', ['#6ec6ff', '#bfe7ff', '#e6f7ff']);
      const g = el('g');
      el('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${u}sky)` }, g);
      const cols = ['#ff4d6d', '#ff9f1c', '#ffe600', '#2ec8d8', '#7c5cff', '#c77dff'];
      const cx = 640, cy = 780;
      cols.forEach((c, i) => {
        const r = 600 - i * 30;
        el('path', { d: `M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`, fill: 'none', stroke: c, 'stroke-width': 26, opacity: .72 }, g);
      });
      const sun = el('g', { transform: 'translate(1075,135)' }, g);
      el('circle', { r: 78, fill: '#ffe27a', opacity: .4 }, sun);
      const rays = sunRays(sun, 76, 52, 10, '#ffd93d');
      el('circle', { r: 48, fill: '#ffd93d' }, sun);
      el('circle', { cx: -15, cy: -8, r: 5.5, fill: '#241f47' }, sun);
      el('circle', { cx: 15, cy: -8, r: 5.5, fill: '#241f47' }, sun);
      el('path', { d: 'M-16,12 q16,16 32,0', fill: 'none', stroke: '#241f47', 'stroke-width': 5, 'stroke-linecap': 'round' }, sun);
      const clouds = [cloud(80, 120, 1, 10), cloud(520, 90, .7, 14)];
      clouds.forEach(c => g.appendChild(c.g));
      el('path', { d: 'M0,620 Q320,575 640,612 T1280,607 L1280,720 L0,720Z', fill: '#6cc56a' }, g);
      const cols2 = ['#ff5c8a', '#ffd93d', '#ffffff', '#c77dff'];
      const flowers = [];
      for (let i = 0; i < 9; i++) { const f = flower(50 + rnd() * (W - 100), 655 + rnd() * 55, .7 + rnd() * .6, cols2[i % 4]); g.appendChild(f.g); flowers.push(f); }
      const balloons = [];
      const bcol = ['#ff5c8a', '#2ec8d8', '#ffd93d'];
      for (let i = 0; i < 3; i++) {
        const b = el('g', {}, g);
        el('path', { d: 'M0,0 L-16,52 L16,52 Z', fill: bcol[i] }, b);
        el('ellipse', { cy: -30, rx: 30, ry: 38, fill: bcol[i] }, b);
        el('ellipse', { cx: -9, cy: -42, rx: 7, ry: 12, fill: '#fff', opacity: .5 }, b);
        el('path', { d: 'M0,22 L0,80', stroke: '#5b5680', 'stroke-width': 2.5 }, b);
        balloons.push({ b, ph: i * 2.6 });
      }
      return { root: g, tick(t) { rays.setAttribute('transform', `rotate(${t * 12})`); clouds.forEach(c => c.tick(t)); flowers.forEach(f => f.tick(t)); balloons.forEach(o => { const y = 760 - ((t * 34 + o.ph * 260) % 900); o.b.setAttribute('transform', `translate(${200 + o.ph * 320 + Math.sin(t + o.ph) * 30},${y})`); }); } };
    }
  };

  /* ================= CHARACTERS ================= */
  const SKIN = '#ffd9b8', INK = '#241f47';

  function face(g, eyeY) {
    const eyes = [];
    [46, 76].forEach((x) => {
      const e = el('ellipse', { cx: x, cy: eyeY, rx: 5.5, ry: 7.5, fill: INK }, g);
      eyes.push(e);
      el('circle', { cx: x + 2, cy: eyeY - 2.5, r: 2, fill: '#fff' }, g);
    });
    el('ellipse', { cx: 28, cy: eyeY + 14, rx: 8, ry: 5, fill: '#ff9fb8', opacity: .55 }, g);
    el('ellipse', { cx: 94, cy: eyeY + 14, rx: 8, ry: 5, fill: '#ff9fb8', opacity: .55 }, g);
    el('path', { d: `M52,${eyeY + 16} q14,13 28,0`, fill: 'none', stroke: INK, 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
    return eyes;
  }
  const blinkTick = (eyes, t) => {
    const open = (t % 3.4) < 0.13 ? 1.2 : 7.5;
    eyes.forEach(e => e.setAttribute('ry', open.toFixed(1)));
  };

  const CHARACTERS = {

    boy() {
      const g = el('g');
      el('rect', { x: 30, y: 168, width: 24, height: 48, rx: 10, fill: '#3b4a8f' }, g);
      el('rect', { x: 66, y: 168, width: 24, height: 48, rx: 10, fill: '#3b4a8f' }, g);
      el('ellipse', { cx: 40, cy: 218, rx: 18, ry: 9, fill: INK }, g);
      el('ellipse', { cx: 80, cy: 218, rx: 18, ry: 9, fill: INK }, g);
      el('rect', { x: 22, y: 104, width: 76, height: 76, rx: 24, fill: '#ff6b6b' }, g);
      const armL = el('rect', { x: 6, y: 108, width: 22, height: 60, rx: 11, fill: '#ff6b6b' }, g);
      el('circle', { cx: 17, cy: 170, r: 12, fill: SKIN }, g);
      const armR = el('g', { transform: 'rotate(0 104 116)' }, g);
      el('rect', { x: 96, y: 100, width: 22, height: 58, rx: 11, fill: '#ff6b6b' }, armR);
      el('circle', { cx: 107, cy: 96, r: 13, fill: SKIN }, armR);
      el('circle', { cx: 60, cy: 64, r: 44, fill: SKIN }, g);
      el('path', { d: 'M17,52 a44,44 0 0 1 86,-6 q-14,-20 -44,-18 q-30,2 -42,24 Z', fill: '#3a2b1f' }, g);
      el('path', { d: 'M18,50 q-8,18 2,30 q-6,-20 4,-32 Z', fill: '#3a2b1f' }, g);
      const eyes = face(g, 66);
      return { root: g, tick(t) { g.setAttribute('transform', `translate(0,${(Math.sin(t * 2.2) * 5).toFixed(1)})`); blinkTick(eyes, t); armR.setAttribute('transform', `rotate(${(-55 + Math.sin(t * 5.5) * 20).toFixed(1)} 104 116)`); armL.setAttribute('transform', `rotate(${(Math.sin(t * 2.2) * 6).toFixed(1)} 20 116)`); } };
    },

    girl() {
      const g = el('g');
      el('rect', { x: 34, y: 178, width: 20, height: 40, rx: 9, fill: '#ffd9b8' }, g);
      el('rect', { x: 66, y: 178, width: 20, height: 40, rx: 9, fill: '#ffd9b8' }, g);
      el('ellipse', { cx: 42, cy: 219, rx: 16, ry: 8, fill: '#c22a6f' }, g);
      el('ellipse', { cx: 78, cy: 219, rx: 16, ry: 8, fill: '#c22a6f' }, g);
      el('path', { d: 'M60,96 L104,186 L16,186 Z', fill: '#ff9ff3' }, g);
      el('path', { d: 'M60,96 L104,186 L60,186 Z', fill: '#f784e0' }, g);
      const armR = el('g', { transform: 'rotate(0 100 116)' }, g);
      el('rect', { x: 92, y: 104, width: 20, height: 54, rx: 10, fill: '#ff9ff3' }, armR);
      el('circle', { cx: 102, cy: 100, r: 12, fill: SKIN }, armR);
      const armL = el('rect', { x: 8, y: 108, width: 20, height: 54, rx: 10, fill: '#ff9ff3' }, g);
      el('circle', { cx: 18, cy: 166, r: 12, fill: SKIN }, g);
      el('circle', { cx: 60, cy: 64, r: 44, fill: SKIN }, g);
      el('path', { d: 'M16,64 q0,-52 44,-52 q44,0 44,52 q0,10 -4,20 q-6,-30 -40,-30 q-34,0 -40,30 q-4,-10 -4,-20 Z', fill: '#59341f' }, g);
      el('circle', { cx: 20, cy: 78, r: 16, fill: '#59341f' }, g);
      el('circle', { cx: 100, cy: 78, r: 16, fill: '#59341f' }, g);
      el('path', { d: 'M8,64 l14,-10 l6,14 Z', fill: '#ff5c8a' }, g);
      el('path', { d: 'M112,64 l-14,-10 l-6,14 Z', fill: '#ff5c8a' }, g);
      const eyes = face(g, 66);
      return { root: g, tick(t) { g.setAttribute('transform', `translate(0,${(Math.sin(t * 2 + 1) * 5).toFixed(1)})`); blinkTick(eyes, t); armR.setAttribute('transform', `rotate(${(-50 + Math.sin(t * 5.2) * 20).toFixed(1)} 100 116)`); armL.setAttribute('transform', `rotate(${(Math.sin(t * 2 + 1) * 6).toFixed(1)} 20 116)`); } };
    },

    cat() {
      const g = el('g');
      const tail = el('g', { transform: 'rotate(0 120 190)' }, g);
      el('path', { d: 'M120,190 q46,-10 40,-58 q-4,-30 -30,-32', fill: 'none', stroke: '#ff9f43', 'stroke-width': 18, 'stroke-linecap': 'round' }, tail);
      el('path', { d: 'M30,150 q0,-56 46,-56 q46,0 46,56 q0,40 -18,54 l-56,0 q-18,-14 -18,-54 Z', fill: '#ff9f43' }, g);
      el('ellipse', { cx: 76, cy: 186, rx: 44, ry: 26, fill: '#ff9f43' }, g);
      el('ellipse', { cx: 76, cy: 192, rx: 28, ry: 16, fill: '#ffe0bd' }, g);
      el('circle', { cx: 76, cy: 96, r: 50, fill: '#ff9f43' }, g);
      el('path', { d: 'M36,64 L30,20 L66,44 Z', fill: '#ff9f43' }, g);
      el('path', { d: 'M116,64 L122,20 L86,44 Z', fill: '#ff9f43' }, g);
      el('path', { d: 'M38,58 L35,32 L56,46 Z', fill: '#ffb8d0' }, g);
      el('path', { d: 'M114,58 L117,32 L96,46 Z', fill: '#ffb8d0' }, g);
      el('path', { d: 'M58,74 h10 M84,74 h10', stroke: '#e07f28', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
      const eyes = [];
      [58, 94].forEach((x) => { const e = el('ellipse', { cx: x, cy: 96, rx: 6, ry: 8, fill: INK }, g); el('circle', { cx: x + 2, cy: 93, r: 2.2, fill: '#fff' }, g); eyes.push(e); });
      el('path', { d: 'M70,110 h12 l-6,7 Z', fill: '#ff6b9d' }, g);
      el('path', { d: 'M76,117 q-8,8 -14,2 M76,117 q8,8 14,2', fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
      [[30, 104, -8], [30, 114, 4], [122, 104, 8], [122, 114, -4]].forEach(([x, y, r]) => el('line', { x1: x, y1: y, x2: x + (x < 60 ? -24 : 24), y2: y + r, stroke: INK, 'stroke-width': 2.5, 'stroke-linecap': 'round' }, g));
      return { root: g, tick(t) { g.setAttribute('transform', `translate(0,${(Math.sin(t * 2.4) * 4).toFixed(1)})`); blinkTick(eyes, t); tail.setAttribute('transform', `rotate(${(Math.sin(t * 3) * 16).toFixed(1)} 120 190)`); } };
    },

    robot() {
      const g = el('g');
      el('rect', { x: 34, y: 160, width: 26, height: 54, rx: 10, fill: '#8f9bb8' }, g);
      el('rect', { x: 80, y: 160, width: 26, height: 54, rx: 10, fill: '#8f9bb8' }, g);
      el('rect', { x: 18, y: 92, width: 104, height: 84, rx: 22, fill: '#b8c4d9' }, g);
      el('rect', { x: 34, y: 112, width: 72, height: 40, rx: 10, fill: '#2b3550' }, g);
      const led = el('circle', { cx: 70, cy: 132, r: 11, fill: '#2ec8d8' }, g);
      const armR = el('g', { transform: 'rotate(0 126 108)' }, g);
      el('rect', { x: 120, y: 96, width: 20, height: 52, rx: 10, fill: '#8f9bb8' }, armR);
      el('circle', { cx: 130, cy: 92, r: 12, fill: '#6c7899' }, armR);
      el('rect', { x: 8, y: 100, width: 20, height: 52, rx: 10, fill: '#8f9bb8' }, g);
      el('circle', { cx: 18, cy: 156, r: 12, fill: '#6c7899' }, g);
      el('rect', { x: 24, y: 16, width: 92, height: 74, rx: 22, fill: '#b8c4d9' }, g);
      el('line', { x1: 70, y1: 16, x2: 70, y2: 0, stroke: '#6c7899', 'stroke-width': 5 }, g);
      const antenna = el('circle', { cx: 70, cy: -4, r: 9, fill: '#ff5c8a' }, g);
      const eyes = [];
      [48, 92].forEach((x) => { eyes.push(el('rect', { x: x - 12, y: 40, width: 24, height: 20, rx: 7, fill: '#2ec8d8' }, g)); });
      el('rect', { x: 46, y: 70, width: 48, height: 7, rx: 3.5, fill: '#2b3550' }, g);
      return { root: g, tick(t) { g.setAttribute('transform', `translate(0,${(Math.sin(t * 2.6) * 4).toFixed(1)})`); const blink = (t % 3) < 0.12 ? .2 : 1; eyes.forEach(e => e.setAttribute('opacity', blink)); antenna.setAttribute('opacity', (t % 1.2) < .6 ? 1 : .35); led.setAttribute('r', (10 + Math.sin(t * 4) * 2).toFixed(1)); armR.setAttribute('transform', `rotate(${(-60 + Math.sin(t * 5) * 18).toFixed(1)} 126 108)`); } };
    },

    dragon() {
      const g = el('g');
      const tail = el('g', { transform: 'rotate(0 130 170)' }, g);
      el('path', { d: 'M130,170 q40,4 44,-34 q3,-26 -18,-36', fill: 'none', stroke: '#4ad66d', 'stroke-width': 20, 'stroke-linecap': 'round' }, tail);
      el('path', { d: 'M156,104 l16,-14 l2,22 Z', fill: '#2fae52' }, tail);
      const wing = el('g', { transform: 'rotate(0 96 120)' }, g);
      el('path', { d: 'M96,120 q54,-46 86,-12 q-18,4 -26,26 q-16,-14 -34,-4 Z', fill: '#2fae52' }, wing);
      el('path', { d: 'M100,118 q40,-30 66,-10', fill: 'none', stroke: '#248a42', 'stroke-width': 4 }, wing);
      el('ellipse', { cx: 78, cy: 170, rx: 54, ry: 42, fill: '#4ad66d' }, g);
      el('ellipse', { cx: 70, cy: 182, rx: 34, ry: 26, fill: '#a8f0be' }, g);
      el('rect', { x: 40, y: 196, width: 24, height: 26, rx: 11, fill: '#2fae52' }, g);
      el('rect', { x: 92, y: 196, width: 24, height: 26, rx: 11, fill: '#2fae52' }, g);
      el('circle', { cx: 62, cy: 96, r: 44, fill: '#4ad66d' }, g);
      el('ellipse', { cx: 40, cy: 106, rx: 26, ry: 20, fill: '#a8f0be' }, g);
      el('circle', { cx: 30, cy: 104, r: 3.5, fill: INK }, g);
      el('path', { d: 'M56,52 l8,-20 l10,16 Z M84,54 l12,-18 l6,20 Z', fill: '#2fae52' }, g);
      const eyes = [];
      [54, 84].forEach((x) => { const e = el('ellipse', { cx: x, cy: 88, rx: 6, ry: 8, fill: INK }, g); el('circle', { cx: x + 2, cy: 85, r: 2.2, fill: '#fff' }, g); eyes.push(e); });
      el('path', { d: 'M34,118 q12,8 22,0', fill: 'none', stroke: INK, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, g);
      return { root: g, tick(t) { g.setAttribute('transform', `translate(0,${(Math.sin(t * 2.3) * 5).toFixed(1)})`); blinkTick(eyes, t); wing.setAttribute('transform', `rotate(${(Math.sin(t * 6) * 16).toFixed(1)} 96 120)`); tail.setAttribute('transform', `rotate(${(Math.sin(t * 2.8) * 12).toFixed(1)} 130 170)`); } };
    }
  };

  function butterfly(x0, y0) {
    const g = el('g', { transform: `translate(${x0},${y0})` });
    const wl = el('ellipse', { cx: -14, cy: 0, rx: 14, ry: 10, fill: '#ff5c8a' }, g);
    const wr = el('ellipse', { cx: 14, cy: 0, rx: 14, ry: 10, fill: '#ffd93d' }, g);
    el('ellipse', { rx: 4, ry: 12, fill: INK }, g);
    return { g, tick(t) { const x = x0 + Math.sin(t * .8 + x0) * 80; const y = y0 + Math.sin(t * 1.7 + x0) * 30; const f = .35 + Math.abs(Math.sin(t * 11)) * .65; wl.setAttribute('transform', `scale(${f},1)`); wr.setAttribute('transform', `scale(${f},1)`); g.setAttribute('transform', `translate(${x},${y}) rotate(${Math.sin(t * 2) * 12})`); } };
  }

  /* ================= SCENE ASSEMBLY ================= */
  const STYLE = `text{font-family:'Segoe UI',Verdana,Arial,sans-serif}
.toon-title{font-weight:800;stroke:#241f47;stroke-width:9;stroke-linejoin:round;paint-order:stroke fill}
.toon-sub{font-weight:600;fill:#ffffff}`;

  function build(container, scene, opts = {}) {
    container.innerHTML = '';
    const uid = 'u' + (++seq) + '_';
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, xmlns: SVGNS, 'xmlns:xlink': 'http://www.w3.org/1999/xlink', preserveAspectRatio: 'xMidYMid slice' }, container);
    const style = document.createElementNS(SVGNS, 'style');
    style.textContent = STYLE;
    svg.appendChild(style);
    const defs = el('defs', {}, svg);

    const rnd = seeded(hashStr(scene.background + '|' + scene.id));
    const bg = (BACKGROUNDS[scene.background] || BACKGROUNDS.meadow)(defs, rnd, uid);
    svg.appendChild(bg.root);

    // foreground group (character + title) gets the entrance animation
    const fg = el('g', {}, svg);
    let char = null;
    if (scene.character && scene.character !== 'none' && CHARACTERS[scene.character]) {
      const holder = el('g', { transform: 'translate(935,368) scale(1.62)' }, fg);
      char = CHARACTERS[scene.character]();
      holder.appendChild(char.root);
    }

    let titleG = null;
    if (!opts.thumb && scene.title) {
      titleG = el('g', {}, fg);
      const lines = wrapText(scene.title, 19, 2);
      lines.forEach((ln, i) => {
        const tx = el('text', { x: 84, y: 150 + i * 78, class: 'toon-title', 'font-size': 66, fill: '#ffffff' }, titleG);
        tx.textContent = ln;
      });
    }

    // subtitle caption (its own layer, stays steady)
    let subG = null, subRect = null, subLines = [];
    if (!opts.thumb && scene.subtitle && (scene.subtitlesOn !== false)) {
      subG = el('g', { opacity: 0 }, svg);
      const lines = wrapText(scene.subtitle, 44, 3);
      const lineH = 42;
      const boxH = lines.length * lineH + 26;
      const widest = Math.max(...lines.map(l => l.length), 8);
      const boxW = Math.min(1120, Math.max(320, widest * 17.4 + 60));
      const top = 706 - boxH;
      subRect = el('rect', { x: 640 - boxW / 2, y: top, width: boxW, height: boxH, rx: 16, fill: '#0f0c28', opacity: .72 }, subG);
      lines.forEach((ln, i) => {
        const tx = el('text', { x: 640, y: top + 34 + i * lineH, class: 'toon-sub', 'font-size': 30, 'text-anchor': 'middle' }, subG);
        tx.textContent = ln;
        subLines.push(tx);
      });
    }

    const refs = {
      svg, bg, char, fg, titleG, subG, sceneId: scene.id, opts,
      tick(t, sc, o) {
        bg.tick(t);
        if (char) char.tick(t);
        // entrance animation
        const dur = 0.9;
        const p = clamp(t / dur, 0, 1);
        const anim = sc.animation || 'fade';
        let tr = '', op = 1;
        if (anim === 'fade') { tr = `translate(0,${((1 - easeOutCubic(p)) * 26).toFixed(1)})`; op = p; }
        else if (anim === 'slide') { tr = `translate(${(-(1 - easeOutCubic(p)) * 460).toFixed(1)},0)`; op = clamp(p * 1.7, 0, 1); }
        else if (anim === 'bounce') { tr = `translate(0,${(-880 * (1 - easeOutBounce(p))).toFixed(1)})`; op = 1; }
        else if (anim === 'zoom') { const s = 0.25 + 0.75 * easeOutBack(p); tr = `translate(640,360) scale(${s.toFixed(3)}) translate(-640,-360)`; op = clamp(p * 4, 0, 1); }
        else if (anim === 'float') { tr = `translate(0,${(Math.sin(t * 1.6) * 11).toFixed(1)})`; op = p; }
        fg.setAttribute('transform', tr);
        fg.setAttribute('opacity', op.toFixed(3));
        // subtitle fade
        if (subG) {
          const show = (o && o.subtitles === false) ? 0 : clamp((t - 0.25) / 0.5, 0, 1);
          subG.setAttribute('opacity', show.toFixed(3));
        }
      }
    };
    refs.tick(0.001, scene, opts);
    return refs;
  }

  function thumbnail(container, scene) {
    const refs = build(container, scene, { thumb: true });
    refs.tick(1.1, scene, { thumb: true });
    return refs;
  }

  return {
    build, thumbnail, W, H,
    BACKGROUNDS: [
      { id: 'meadow', label: 'Meadow', emoji: '🌿', color: '#7ec8f7' },
      { id: 'sunset', label: 'Sunset', emoji: '🌇', color: '#ff9a3c' },
      { id: 'night', label: 'Night', emoji: '🌙', color: '#1c2564' },
      { id: 'ocean', label: 'Ocean', emoji: '🌊', color: '#37b6e6' },
      { id: 'forest', label: 'Forest', emoji: '🌲', color: '#2f9e58' },
      { id: 'city', label: 'City', emoji: '🏙️', color: '#3d3670' },
      { id: 'space', label: 'Space', emoji: '🚀', color: '#241056' },
      { id: 'winter', label: 'Winter', emoji: '❄️', color: '#cfeeff' },
      { id: 'desert', label: 'Desert', emoji: '🏜️', color: '#f4b860' },
      { id: 'rainbow', label: 'Rainbow', emoji: '🌈', color: '#a45cff' }
    ],
    CHARACTERS: [
      { id: 'none', label: 'No character', emoji: '·' },
      { id: 'boy', label: 'Boy', emoji: '👦' },
      { id: 'girl', label: 'Girl', emoji: '👧' },
      { id: 'cat', label: 'Cat', emoji: '🐱' },
      { id: 'robot', label: 'Robot', emoji: '🤖' },
      { id: 'dragon', label: 'Dragon', emoji: '🐉' }
    ],
    ANIMATIONS: [
      { id: 'fade', label: 'Fade in' },
      { id: 'slide', label: 'Slide in' },
      { id: 'bounce', label: 'Bounce' },
      { id: 'zoom', label: 'Zoom in' },
      { id: 'float', label: 'Gentle float' }
    ]
  };
})();
