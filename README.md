# 🎬 WE Edits Animation Studio

Turn any story into a cinematic 3D animated video — no animation skills needed.

Type or paste a script → WE Edits splits it into scenes → each scene becomes a
**3D animated shot** with rigged characters, environments, camera work, neural
voice-over, lip-sync and background music → preview → export as an MP4.

**One studio, exclusively 3D** — the 2D studio was removed in the interface
redesign pass: `/` now opens the 3D workspace directly. You build reusable 3D
characters (skin, hair, clothes, body, age, expression, script-driven
outfits), animate them with the built-in animations, place them in low-poly
environments, compose scenes from your script and export 3D videos as MP4.

**🎨 Light & Dark mode** — a theme toggle in the top bar switches the whole
application (panels, forms, cards, editors, modals) between professionally
designed light and dark themes; the choice is remembered across visits.

**📝 SCRIPT INPUT** — a dedicated, clearly visible script section: type or
paste your full script, add dialogue (`Name: text` / `"…" said Name`),
non-spoken directions (`[walks in]` / `(smiles)`), split it into scenes with
`Scene 1:` markers, autosave drafts and resume editing later, then press
**✨ Generate Animation**.

**🎬 Cinematic 3D quality + storyboards (Phase 3)** — the 3D studio now
renders with film lighting (ACES tone mapping, image-based light, soft shadows,
fog), richer faces (detailed eyes with iris & catch-light, jaw, nose, teeth),
and turns your story into a **structured storyboard** (mood, time of day, action,
camera, props per beat) that feeds versioned scene specs into the renderer.

**✨ Phase 3.5 — story understanding + multi-character scenes** — the studio now
reads your story: a **stable cast** (the same name is the same character in every
scene), **who speaks / who listens / who acts** per sentence, **ordered action
sequences** ("entered, picked up the bag and sat down" plays as enter → pick up →
sit), bodies blocked toward each other with **heads and eyes turning to the
speaker**, and **content-based camera work** (two-shot, over-the-shoulder,
close-up on a reaction, wide for 3+ characters) that never crops anybody.
Pick from **7 export shapes: 16:9 · 9:16 · 1:1 · 4:5 · 4:3 · 3:2 · custom W×H**,
choose ⚡ Preview or ✨ Final render quality (8 GB RAM friendly), and drop your
own `logo.png` next to the pages to brand the header.

> 🔤 Note: the app was renamed from "ToonForge" to **WE Edits Animation Studio**
> in Phase 3.5. Old saved projects still load — internal IDs were kept for
> compatibility.

## ✨ Features

1. **SCRIPT INPUT** — type or paste your complete script; edit and format it,
   add dialogue and non-spoken movement/expression directions, split scenes
   with `Scene 1:` markers; drafts autosave and resume on your next visit
2. **✨ Generate Animation** — one clear action turns the script into scenes,
   cast, storyboard, timings and voices
3. **Script types A–D** — dialogue only, narrated, combined, or silent
4. **Character library** — 7 presets + unlimited custom characters with
   script-driven descriptions, clothing and category-matched voices
5. **Scene editor** — environment, camera, time of day, characters, steps,
   narration and subtitles for every scene
6. **Storyboard review** — every beat visible before/after generation
7. **Neural voice-over + lip-sync** — 300+ free voices, emotion prosody,
   speaker-accurate assignment
8. **Background music** — 3 built-in tracks generated live (no files, no copyright)
9. **Full video preview** — play the whole timeline with subtitles
10. **Export MP4** — recorded with MediaRecorder + converted with ffmpeg,
    7 aspect ratios including custom W×H
11. **🎨 Light / Dark theme** — one toggle, applied consistently everywhere,
    remembered between visits
12. **Responsive** — works on desktops, laptops, tablets and phones

### 🧊 Phase 2 — 3D studio features

- **3D character library** — 7 presets + unlimited custom characters; every one can
  have its own skin tone, hair style & color, outfit colors, body type, age and
  facial expression. Characters are saved and reused across scenes and stories.
- **Interactive viewer** — drag to rotate, scroll to zoom, right-drag to pan,
  smooth camera presets (¾, front, side, close-up, wide, hero).
- **10 animations** — idle, walk, run, sit, wave, talk, laugh, cry, point, dance
  (all procedural: seekable, tiny, free).
- **9 environments** — studio, bedroom, living room, kitchen, office, school,
  street, shop, park (low-poly, built for 8 GB RAM computers).
- **Scene composer** — add characters, move / rotate / resize them, pick the
  environment, camera and duration, add dialogue + subtitles, save scenes.
- **Story → 3D scenes** — the same story box assigns environment, character,
  action, expression and camera to every scene automatically.
- **Free video production** — animation, editing and MP4 export need no AI
  credits; voice-over uses the bundled offline voice service.
- **Storage** — everything auto-saves in the browser; export/import characters
  or the whole project as JSON files.

### 🎬 Phase 3 — cinematic quality + storyboard features

- **Cinematic rendering** — ACES filmic tone mapping, image-based lighting
  (procedural room environment), soft 2048px shadows, atmospheric fog and a
  lighting preset per environment; every environment also supports a
  **time of day** (☀️ day / 🌅 dawn / 🌇 dusk / 🌙 night) that re-lights the set.
- **Stylized-PBR materials** — skin, cloth, hair, metal and glow surfaces with
  real highlights and reflections instead of flat toon shading.
- **Detailed faces & bodies** — iris + pupil + catch-light eyes with 7 eye
  colors, jaw/cheeks/ears/nose, a mouth cavity with teeth and tongue, rounded
  hair styles, belt, sleeve cuffs, thumbs and shoe soles.
- **Story → storyboard → scenes** — your story first becomes a structured
  **storyboard** (one card per beat showing environment, time of day, mood,
  action, camera and props), then versioned **scene specs
  (`toonforge.sceneSpec.v1`)** the renderer consumes. Click any beat to preview
  its 3D scene. Older saved projects migrate automatically.
- **Export aspect ratio** — `16:9`, `9:16`, `1:1`, `4:5`, `4:3`, `3:2` or a
  **custom W×H** in the top bar. The viewport changes to the exact framing
  (the camera re-fits so nobody is cropped) and the video is rendered at
  native output resolution while recording.
- **8 GB RAM friendly** — pixel ratio capped, one-time environment map,
  procedural everything; no downloads, no AI credits.

## 🚀 How to launch (simple steps)

Open **PowerShell** and run these commands:

```powershell
cd "C:\Users\Eno\Downloads\Write Promo Video Script_files\ai-animation-studio"
node server.js
```

Then open your browser at: **http://localhost:3000** — it opens the 3D
studio directly (the old `/index.html` redirects there too).

> Already installed for you: Node.js, express, ffmpeg, Three.js (local copy)
> and the voice service. Everything runs offline — no subscriptions, no credits.

## 🖱️ How to use it

1. **📝 Script tab** (opens first) — type or paste your script into
   **SCRIPT INPUT** (💡 Example fills a sample). Use `Scene 1:` markers to
   split scenes, `Name: text` or `"…" said Name` for dialogue and
   `[walks in]` / `(smiles)` for non-spoken directions. Your draft autosaves
2. **Choose the script type** (A dialogue · B narration · C combined ·
   D silent) and the narrator voice, speed and volume
3. **👤 Characters tab** — click a character, change skin / hair / clothes /
   body / age / expression with one click; press **+ New** or **⧉ Duplicate**
   to build your cast; pick a **🎬 Preview animation** to watch it move
4. **✨ Generate Animation** — the script becomes scenes plus a **storyboard**
   (one card per beat: environment, time of day, mood, action, camera, props).
   The script is *understood*, not just split: characters keep their identity
   across scenes, every spoken line gets its own speaker and timing, stage
   directions stay non-spoken, compound actions play in order, and the camera
   picks a shot that fits the moment
5. **🎬 Scenes tab** — review every scene: environment, 🎥 camera, ☀️ time of
   day, characters, ordered steps, narration/subtitles, per-character voices;
   click a storyboard beat to preview that scene in 3D
6. Pick the export shape in the top bar — **16:9 · 9:16 · 1:1 · 4:5 · 4:3 · 3:2**
   or type a **custom width × height** — the viewport shows the exact framing
   of your video; switching ratios never touches your scenes
7. Choose the render **Quality** next to the music bar (Draft/Standard are
   light while editing; exports always render in Cinematic quality)
8. Press **▶ Preview** to watch the whole video, then **⬇ Export MP4**
   (keep the tab visible — rendering runs in real time)
9. **🎨 Theme** — the 🌙/☀️ button in the top bar switches light/dark mode
10. **Storage** — your work auto-saves in the browser; **🗋 New** starts a
    fresh project (keeps your character library), **⬇ Save project** /
    **⬆ Open** move projects between computers as JSON files
11. **Your logo** — put a `logo.png` next to `studio3d.html`
    and it replaces the 🎬 header icon automatically (nothing is generated for you)

## 📁 Project layout

```
ai-animation-studio/
├── server.js            # Express server: app + voice (TTS) + MP4 conversion
├── package.json         # deps: express, ffmpeg-static, msedge-tts, three
├── cache/tts/           # generated voice clips (auto-created)
└── public/
    ├── studio3d.html    # THE studio interface (3D only — the 2D studio was removed)
    ├── styles.css       # base theme + light/dark design tokens
    ├── studio3d.css     # 3D studio styles (component tokens, responsive)
    ├── vendor/three/    # local Three.js copy (no internet needed)
    └── js/
        ├── splitter.js  # script → scenes/sentences (text utilities)
        ├── audio.js     # music generator + voice-over player
        └── 3d/
            ├── studio.js        # main UI wiring, tabs, theme, export, storage
            ├── scriptParser.js  # script → tokens (dialogue vs stage directions)
            ├── phase4.js        # script-to-animation bridge, script preview
            ├── audioModes.js    # script types A–D, voice fitting
            ├── casting.js       # categories, voice pools, descriptions
            ├── storyboard.js    # story → storyboard → sceneSpec v1
            ├── character.js     # parametric rigged 3D characters
            ├── characterGLB.js  # high-detail GLB actors + outfits
            ├── animations.js    # 21 procedural animations
            ├── environments.js  # 9 low-poly environments + lighting presets
            ├── materials.js     # stylized-PBR material factory
            ├── props.js         # scene props
            └── viewer.js        # WebGL renderer + camera + controls
```

## 🛠 Troubleshooting

- **Port busy?** run `$env:PORT=3001; node server.js` and open http://localhost:3001
- **Voice-over missing?** check the PowerShell window for `TTS failed` — the
  scenes, music and export still work without it
- **Export looks frozen?** keep the tab in the foreground — rendering runs in
  real time (a 30-second video takes ~30 seconds)
- **3D view black?** press F5 — WebGL needs an up-to-date browser (Edge/Chrome)
- **Your project auto-saves** in the browser (localStorage). Reopen the page and
  everything is still there. JSON export/import lets you move work between
  computers.

## ☁️ Going online (Render free tier)

The app is a plain static frontend + one tiny Node server (`server.js`), so it
fits free hosting. The chosen host is **Render.com** because `/api/voice`,
`/api/convert` (ffmpeg) and `/api/assets` need a real Node process — a plain
static host (GitHub Pages/Netlify) can only serve the editor, not voice or MP4
export.

**Repo:** https://github.com/whyteemmanuel57-debug/we-edits-animation-studio
**Permanent URL:** https://we-edits-animation-studio.onrender.com ✅ (deployed 2026-11-30)

**Deploy (already done — kept here for re-deploys):**
1. Push this repo to GitHub (`git push` from the project folder — Render auto-deploys on push)
2. Render service reads `render.yaml` (build `npm install`, start `npm start`,
   health check `/studio3d.html`, 1 GB disk, region Oregon)
3. Dashboard: https://dashboard.render.com/web/srv-dc6kqjt6e07s73e9vqvg

**Verified working in production:** page loads with 0 console errors, `/api/health`
→ `{"ok":true,"ffmpeg":true,"tts":true}`, `/api/tts` returns real MP3 audio,
`/api/convert` returns valid H.264+AAC MP4, PWA service worker registers.

**Honest free-tier limits (Render Free plan):**
- 512 MB RAM, shared CPU — fine for **one person** editing, not a crowd
- **Sleeps after ~15 min without traffic** — the first visit after sleep takes
  **30–60 s** to wake up (subsequent visits are instant)
- No uptime guarantee — free services restart occasionally
- MP4 export runs at **real-time speed** on the server (a 30 s video takes ~30 s),
  not instant GPU rendering
- Voice (msedge-tts) and subtitles work, but audio is generated server-side and
  cached per phrase

**Logo:** the header shows a neutral 🎬 placeholder. To brand it, drop your own
`logo.png` into `public/` (and optionally replace `public/icon.svg`,
`public/icon-192.png`, `public/icon-512.png`) — no logo was invented for you.

