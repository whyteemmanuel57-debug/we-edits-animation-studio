# 🗺️ WE Edits Animation Studio — Development Roadmap

*This is the authoritative development roadmap. Updated 2026-11-25.*
*(Project was renamed from "ToonForge" to **WE Edits Animation Studio** in Phase 3.5;
internal schema/storage IDs such as `toonforge.sceneSpec.v1` stay unchanged so old
saved projects keep loading.)*

## Phase 1 — 2D Animation Studio ✅ COMPLETE (tested)
Story → scenes → SVG cartoon playback → voice → music → MP4 export.
Files: `public/index.html`, `public/js/app.js`, `scenes.js`, `engine.js`, `exporter.js`.
**Status: finished and regression-tested; must keep working in every future phase.**

## Phase 2 — 3D Studio Foundations ✅ COMPLETE (tested)
Delivered as 5 internal build stages (sub-steps of Phase 2, *not* separate phases):
1. 3D viewer (Three.js renderer, orbit camera)
2. Character library + customizer (7 presets, skin/hair/clothes/body/age/expression)
3. 10 procedural animations (idle, walk, run, sit, wave, talk, laugh, cry, point, dance)
4. 9 environments + scene composer (place/move/rotate/resize, camera, duration)
5. Story → 3D scenes, playback, subtitles, voice-over, MP4 export, localStorage/JSON storage

Files: `public/studio3d.html`, `studio3d.css`, `public/js/3d/*`, `public/vendor/three/*`.

## Phase 3 — Storyboard Architecture + Genuine 3D Visual Quality ✅ COMPLETE (tested 2026-11-24)
Goal: professional, cinematic, stylized 3D look — **not** flat 2D cartoons.
- [x] `ROADMAP.md` (this file) documenting the phases
- [x] Stylized-PBR material system (replaces flat toon shading) — `materials.js` `makeMat()`
- [x] Cinematic renderer: ACES filmic tone mapping, RoomEnvironment image-based
      lighting, PCF soft shadows (2048, normalBias), per-environment light presets,
      time-of-day moods (day/dawn/dusk/night), atmospheric fog for outdoor sets
- [x] Richer character models: facial structure (jaw/cheeks/ears/nose), detailed eyes
      (sclera + iris + pupil + catch-light, 7-color palette), rounded hair volume,
      clothing depth (neck/waist/belt/sleeve cuffs/shoulder caps/shoe soles + toes),
      teeth & tongue mouth cavity — all original rig names preserved
- [x] `storyboard.js`: story → structured storyboard → **versioned scene spec
      (`toonforge.sceneSpec.v1`)** that the 3D renderer consumes (environment +
      time-of-day lighting, camera shot, cast with actions/expressions/transforms,
      props, timing, mood, audio)
- [x] Working storyboard panel in the Story tab — one card per beat; **click a beat
      to preview its 3D scene** (environment + lighting + camera + actors)
- [x] Backward compatibility: Phase-2 saves auto-migrate to sceneSpec v1 on load
      (verified by injecting a spec-less legacy scene)
- [x] Preserve the existing Three.js installation (vendor/ copy, never re-downloaded)
- [x] **Export aspect-ratio selector: 16:9 / 9:16 / 1:1** — the viewport previews
      the exact framing, the export canvas and GL buffer switch to native output
      pixels while recording (no soft upscaling); saved with the project

**Test evidence:** zero console errors on both pages; 7/7 character presets build
(60 meshes); 6/6 expressions change the face; story→storyboard→3 scenes with
dawn/day/night lighting beats; playback + subtitles + scene transitions; MP4
exports verified with ffmpeg at **9:16 → 720×1280** and **1:1 → 960×960**
(H.264 High + AAC 44.1 kHz); localStorage persistence + legacy migration;
Phase 1 regression (story → scenes → SVG → playback) clean.

## Phase 3.5 — Quality Upgrade: Story Understanding, Multi-Character & Free-Access ✅ COMPLETE (tested 2026-11-25)
In-place upgrade of the working Phase 3 studio (no rebuild, Phases 1–3 untouched):
- [x] **Story understanding** — proper-noun cast detection with a **stable cast**
      (the same name always maps to the same character in every scene); speaker /
      listener / doer resolved per sentence (incl. tricky dialogue like
      "Mia waved at Ben and said hello"); quoted fragments merge into one voiced
      line; ordered action sequences split from compound sentences
      ("entered, picked up the bag and sat down" → enter → pickup → sitdown steps)
- [x] **Multi-character blocking** — bodies open toward the camera and angled toward
      each other, heads/eyes turn toward whoever is speaking (runtime gaze),
      per-sentence step ownership so a line always plays on the speaker's mouth;
      camera framing includes initial positions **and** every move target
      (enter / sit / stand) so nobody is cropped at any ratio
- [x] **Camera work** — content-based shot choice: emotion → close-up on the
      reactor, 3+ characters → wide, two-char dialogue → two-shot / over-the-
      shoulder alternating, entrance → tracking; instant auto-frame on scene
      change (no live panning → guaranteed no crop), tween only on manual change
- [x] **11 new seekable animations** + grounded sit pose and matching
      stand-up / sit-down transitions (look, turn, nod, shrug, listen, gesture,
      pickup, handover, surprise, standup, sitdown); 0.4 s cross-fades between
      steps; head-gaze, talk-listen and object-interaction steps
- [x] **Aspect ratios** — `16:9 / 9:16 / 1:1 / 4:5 / 4:3 / 3:2` + **custom W×H**
      (160–2560 px, 8 GB RAM guard); the viewport, camera framing, export canvas
      and `--export-ratio` all follow the real ratio; changing ratio re-frames
      the scene and never destroys scenes/characters
- [x] **Quality toggle** — ⚡ Preview (pixel ratio 1, 1024px shadows) vs ✨ Final
      (native DPR, 2048px shadows); export always renders Final then restores
      the chosen quality (incl. cancel/failure paths)
- [x] **Multi-speaker voice timing** — one TTS line per spoken step, all fetched
      first then scheduled from a single anchor so speakers alternate correctly
- [x] **Branding: WE Edits Animation Studio** — app name, dashboard, browser
      title, favicon, PWA-less UI labels, download filenames
      (`we-edits-*.mp4/.json`) everywhere; **logo slot** prepared: drop your own
      `logo.png` next to `index.html` / `studio3d.html` and it appears
      automatically (neutral 🎬 until then — no invented logo)
- [x] **Free/online posture** — everything local & FOSS: local TTS
      (`msedge-tts`), bundled `ffmpeg-static`, local Three.js copy; no paid
      APIs/credits/subscriptions; `PROJECT_PROGRESS.md` discloses limits

**Test evidence (Tests A–F, 2026-11-25):** A) two characters conversing — 4/4
steps voiced with correct speakers, two-shot, listener head-gaze flips direction,
zero crop, rendered pixels verified. B) three characters — wide shot, Ben's and
Zoe's lines attributed correctly (plural "We are all here!" no longer hijacks the
speaker), group action on all three, zero crop. C) ordered actions —
enter → pickup → sitdown in sequence with real motion (off-stage → mark → bench)
and a seated pose (hips drop 0.21). D) surprise reaction — close-up on the
reactor; brows 0.085→0.132, eyes ×1.5, mouth open, spine/head recoil measured on
seek. E) consistency — same `charId` across scenes, library renamed to story
names. F) all 6 presets + custom 900×1600 — box ratio = camera aspect = export
ratio, zero crop at every ratio (portrait framing bug found & fixed), **MP4
exported at 4:5 → ffprobe: 864×1080 DAR 4:5, H.264 High + AAC 44.1 kHz**.
Playback regression: ▶ now auto-leaves the Characters tab (frozen-time bug found
& fixed), subtitles alternate speakers, 0 console errors; Phase 1 regression
(example story → 5 scenes → playback) clean.

## Phase 4 — (reserved; not yet defined by product owner)

## Phase 5 — Complete 3D Rendering & Animation Pipeline (PLANNED)
- [ ] Full character rigging pass (joints, blend-ready skeleton)
- [ ] Advanced animation: transitions/blends, camera movement (dolly/orbit/pan)
- [ ] 3D props library integrated into story scenes
- [ ] Reflections, environmental effects, cinematic camera angles
- [ ] Full video export pipeline completion + testing (voice, music, subtitles, MP4)
- [ ] End-to-end test: story → storyboard → 3D film → MP4

## Hard rules (from product owner)
1. **Do not sacrifice existing functionality** — Phase 1 and 2 must keep working.
2. **No paid services, credits, or subscriptions** — everything local & free.
3. **8 GB RAM computers** — efficient models, textures, lighting; smooth playback.
4. **Never claim full 3D support until implemented *and tested*.**
5. 3D quality is a **core requirement**, not an optional enhancement.
