# 🎬 WE Edits Animation Studio

Turn any story into an animated cartoon video — 2D or 3D — no animation skills needed.

Type a story → WE Edits splits it into scenes → each scene becomes an animated
2D cartoon (SVG + JavaScript) with backgrounds, characters, subtitles, neural
voice-over and background music → preview → export as an MP4.

**🧊 Free 3D cartoon studio** — build reusable 3D characters
(skin, hair, clothes, body, age, expression), animate them with the built-in
animations, place them in 9 low-poly environments, compose scenes from your
story and export 3D videos as MP4. Open it with the **🎬 3D Studio** button.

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

1. **Story box** — paste or type any story / script / idea
2. **Automatic scene splitting** — understands `Scene 1:` markers, chapters and paragraphs
3. **Cartoon scenes** built with HTML, CSS, SVG and JavaScript (10 backgrounds, 5 characters)
4. **Colorful 2D visuals** — clouds, stars, waves, cars, rockets, blinking characters…
5. **Preview each scene** — ▶ button on every scene card
6. **Edit anything** — duration, title, narration, subtitle, background, animation, character
7. **Subtitles + voice-over** — 13 neural voices (server-side synthesis)
8. **Background music** — 3 built-in tracks generated live (no files, no copyright)
9. **Full video preview** — play the whole timeline
10. **Export MP4** — recorded with MediaRecorder + converted with ffmpeg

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

Then open your browser at: **http://localhost:3000** (2D studio)
or **http://localhost:3000/studio3d.html** (3D studio).

> Already installed for you: Node.js, express, ffmpeg, Three.js (local copy)
> and the voice service. Everything runs offline — no subscriptions, no credits.

## 🖱️ How to use it (2D)

1. Press **✨ Example Story** (or paste your own story in the box)
2. Press **✨ Create Scenes from Story** — scenes appear on the left with thumbnails
3. Click a scene to select it, then edit it on the right:
   - title, narration (what the voice says), subtitle text
   - duration slider, background, animation style, character
   - turn voice-over / subtitle on or off, preview the voice (🔊 Play)
4. Press **▶** or `Space` to play · `←` `→` to jump between scenes
5. Pick **🎵 Background music** and its volume at the bottom
6. Press **▶ Full Preview** to watch the entire video
7. Press **⬇ Export MP4** — keep the tab visible while it renders, then the
   file downloads automatically as `we-edits-video.mp4`

## 🖱️ How to use it (3D) — open with the 🧊 3D Studio button

1. **👤 Characters tab** — click a character, change skin / hair / clothes /
   body / age / expression with one click; press **+ New** or **⧉ Duplicate**
   to build your cast; pick a **🎬 Preview animation** to watch it move
2. **🎬 Scenes tab** — press **+ Add**, choose the 🌍 environment and 🎥 camera,
   press **+ Add character**, then drag the sliders to move / turn / resize it,
   choose its 😊 animation, 🗣 narration and 💬 subtitle
3. **📖 Story tab** — paste a story (use `Scene 1:` markers or paragraphs) and
   press **✨ Create 3D Scenes from Story** — a **storyboard** appears with one
   card per beat (environment, time of day, mood, action, camera, props).
   The story is *understood*, not just split: characters keep their identity
   across scenes, every spoken line gets its own speaker and timing, compound
   actions play in order, and the camera picks a shot that fits the moment
   (two-shot / over-the-shoulder for dialogue, close-up for a reaction, wide
   for 3+ characters). Click a beat to preview that scene in 3D
4. Pick the export shape in the top bar — **16:9 · 9:16 · 1:1 · 4:5 · 4:3 · 3:2**
   or type a **custom width × height** — the viewport shows the exact framing
   of your video; switching ratios never touches your scenes
5. Choose ⚡ **Preview** or ✨ **Final** quality next to the music bar
   (Preview is light on 8 GB RAM; exports always render in Final quality)
6. Press **▶ Preview** to watch the whole video, then **⬇ Export MP4**
   (keep the tab visible — rendering runs in real time)
7. **Storage** — your work auto-saves; use **⬇ Export JSON** to back up
   characters or the entire project as files
8. **Your logo** — put a `logo.png` next to `index.html` / `studio3d.html`
   and it replaces the 🎬 header icon automatically (nothing is generated for you)

## 📁 Project layout

```
ai-animation-studio/
├── server.js            # Express server: app + voice (TTS) + MP4 conversion
├── package.json         # deps: express, ffmpeg-static, msedge-tts, three
├── cache/tts/           # generated voice clips (auto-created)
└── public/
    ├── index.html       # the 2D studio interface
    ├── studio3d.html    # the 3D studio interface
    ├── styles.css       # shared theme
    ├── studio3d.css     # 3D studio styles
    ├── vendor/three/    # local Three.js copy (no internet needed)
    └── js/
        ├── splitter.js  # story → scenes (shared by 2D & 3D)
        ├── scenes.js    # SVG backgrounds, characters, animations (2D)
        ├── audio.js     # music generator + voice-over player (shared)
        ├── engine.js    # playback engine (2D preview & export)
        ├── exporter.js  # records 2D video → WebM → MP4
        ├── app.js       # 2D UI wiring
        └── 3d/
            ├── character.js     # parametric rigged 3D characters
            ├── animations.js    # 21 procedural animations (Phase 2 + 3.5)
            ├── environments.js  # 9 low-poly environments + lighting presets
            ├── materials.js     # stylized-PBR material factory (Phase 3)
            ├── storyboard.js    # story → storyboard → sceneSpec v1 (Phase 3 → 3.5: cast, speakers, ordered actions, blocking, camera)
            ├── viewer.js        # WebGL renderer + camera + controls
            └── studio.js        # 3D UI wiring, composer, export, storage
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

