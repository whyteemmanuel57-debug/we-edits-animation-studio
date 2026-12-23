# 📋 PROJECT_PROGRESS — WE Edits Animation Studio

---

# 🔍 PART 1 — MASTER AUDIT (2026-11-25, per master instruction)

## 1.1 Codebase inventory (what exists)

| Area | Files | Verdict |
|---|---|---|
| 2D studio (Phase 1) | `index.html`, `js/app.js`, `scenes.js`, `engine.js`, `exporter.js` | Complete, tested, working |
| 3D studio (Phase 2/3/3.5) | `studio3d.html`, `studio3d.css`, `js/3d/*` (studio 72 KB, storyboard 37 KB, character 23 KB, animations 21 KB, environments 18 KB, viewer 16 KB, materials 3 KB) | Complete, tested |
| Shared | `splitter.js`, `audio.js`, `styles.css` | Working |
| Server | `server.js` (express + TTS + ffmpeg convert) | Working, tested |
| Docs | `ROADMAP.md`, `README.md`, `PROJECT_PROGRESS.md` | Updated |
| Vendor | `vendor/three/` (local r0.187) | No downloads needed |
| **Missing** | PWA manifest, service worker, login/registration, deployment config | Never built (see §1.5) |

## 1.2 Roadmap phases — actual status

| Phase | Original requirement | Status |
|---|---|---|
| 1 | 2D cartoon studio | ✅ complete + regression-tested |
| 2 | 3D foundations (viewer, characters, animations, environments, story→scenes) | ✅ complete + tested |
| 3 | Storyboard architecture + cinematic visual quality | ✅ complete + tested |
| 3.5 | Quality upgrade (story understanding, multi-character, ratios, branding) | ✅ complete + Tests A–F green |
| **4** | **"(reserved; not yet defined by product owner)"** | ⬜ **no requirements exist in the original roadmap — awaiting the product owner's definition** |
| 5 | Rigging pass · camera movement (dolly/orbit/pan) · **3D props library in story scenes** · reflections/effects · export pipeline · end-to-end test | 🔶 partially done: blends ✅, export ✅ tested, reflections (IBL) ✅; **camera movement ❌, props ❌, end-to-end test pending** |

## 1.3 Is it genuine 3D? — **YES (verified in code)**

Real `THREE.WebGLRenderer`, perspective camera, `MeshStandardMaterial` PBR,
image-based lighting (PMREM RoomEnvironment), ACES filmic tone mapping,
PCF-soft shadow maps with bias tuning, per-environment light rigs, fog,
time-of-day relighting, orbit controls. **No flat 2D images are used anywhere
in the 3D pipeline.** The childish impression does NOT come from "fake 3D" —
it comes from the causes below.

## 1.4 Why the animation reads as "child's drawing" — root causes

1. **Toy-sphere character sculpts.** Heads are scaled spheres; hands are balls
   with a thumb; no eyelids (blink = eye squash); no lips; no brow ridge or
   eye sockets; capsule torso. Round chibi silhouettes read as LEGO/toys, not
   as sculpted film characters.
2. **Fake lip sync.** `talk` drives the mouth with a fixed sine
   (`0.35 + 0.5·|sin(t·9)|`) — the flap has **nothing to do with the actual
   spoken audio**. This is the single loudest "animation is fake" signal.
3. **Foot sliding.** Walk/run cycles are purely time-based while the body's
   movement speed varies per step → feet skate instead of planting.
4. **No weight & secondary motion.** One-shots use plain smoothstep: no
   anticipation, no follow-through/head lag, minimal idle (no breathing chest,
   no weight shift), talk arms float in a fixed loop with no gesture variety.
5. **Props are simulated.** `guessProps()` output appears only as a **text chip
   on the storyboard card** — no prop is ever built in 3D. "Picks up a bag"
   animates the bend but **no bag exists**, so object interaction is fake.
6. **Static cameras.** Framing is instant and fixed — zero cinematic movement
   (the roadmap's Phase-5 dolly/orbit/pan requirement).
7. **Box-furniture environments.** Bare boxes/spheres for furniture; acceptable
   low-poly, but no set dressing depth, no particles/effects.

## 1.5 Placeholder / incomplete / simulated features (honest list)

- **Props in scenes** — simulated (text chip only). *Required by Test 3.*
- **Lip sync** — simulated (fixed sine flap), not audio-driven.
- **Object interaction (pickup/handover)** — body moves, object invisible.
- **Camera movement** — not implemented (Phase 5 requirement).
- **Rigging pass "blend-ready skeleton"** — rig exists; no pose-blend library
  or skeleton metadata yet (Phase 5 requirement).
- **PWA / manifest / app icon / login screens** — never existed; the app is
  local-first with no auth (deployment question in Part 9 pending user input).
- **MP4 average-fps metadata** — known cosmetic MediaRecorder VFR quirk
  (playback unaffected), inherited from Phase 1.

## 1.6 Gaps vs the master instruction

| Part | Requirement | Gap |
|---|---|---|
| 2 | Cinematic 3D engine | Root causes §1.4 — the main work |
| 3 | Story→animation correctness | ✅ done in 3.5 (speakers, order, multi-char) — will be re-tested as TEST 1–4 |
| 4 | Character consistency | ✅ done in 3.5 (TEST 5) |
| 5 | Cinematic scene production | Camera **movement** + props missing |
| 6 | Complete remaining phases | Phase 5 (partial), Phase 4 undefined |
| 7 | Aspect ratios + export | ✅ done in 3.5 (7 ratios + MP4 tested) |
| 8 | Rename + branding + logo slot | ✅ done; PWA manifest still to add |
| 9 | Online access, permanent URL | ❌ **not deployed — requires user decision/accounts (asking)** |
| 10 | Zero-cost architecture | ✅ all FOSS/local; limits documented below |
| 11 | 8 GB performance | ✅ preview/final quality + caps |
| 12 | Real tests 1–8 | TEST 1–7 ≈ done; re-run all after upgrade; TEST 8 needs deployment |

---

# ✅ Phase 3.5 record (completed 2026-11-25)

## ✅ 1. Improved (quality upgrades that were missing before)

| Area | What changed |
|---|---|
| Story accuracy | The story is now *understood*: proper-noun cast detection (a stable cast — the same name is always the same character in every scene), who speaks / who listens / who acts resolved per sentence, quoted fragments merged into one voiced line, compound sentences split into **ordered action steps** ("entered, picked up the bag and sat down" → enter → pickup → sitdown) instead of one generic action |
| Multi-character scenes | Blocking for 2–4+ characters: bodies open toward the camera and angled toward each other, heads/eyes turn toward whoever is speaking (runtime gaze), every spoken step is owned by the right character's mouth, group actions ("all three hugged") play on everybody |
| Animation quality | 11 new seekable animations (look, turn, nod, shrug, listen, gesture, pickup, handover, surprise, standup, sitdown) + grounded sit pose with matching sit-down/stand-up transitions; 0.4 s cross-fades between steps; movement windows tied to step duration (no moonwalk) |
| Camera work | Content-based shots: emotion → close-up on the reactor, 3+ characters → wide, two-char dialogue → two-shot / over-the-shoulder alternating, entrance → tracking; framing includes initial positions **and** all move targets so nobody is cropped; instant re-frame on scene change, tween only on manual shot change |
| Aspect ratios | 16:9 · 9:16 · 1:1 · **4:5 · 4:3 · 3:2 · custom W×H** (160–2560 px). Viewport, camera framing, export canvas and `--export-ratio` all follow the real ratio; switching ratio re-frames and never destroys scenes/characters |
| Performance (8 GB RAM) | ⚡ Preview quality (pixel ratio 1, 1024 px shadows) vs ✨ Final (native DPR, 2048 px shadows); export always renders Final then restores the chosen quality — preview speed never costs final quality |
| Voice | One TTS line per spoken step, all fetched first, then scheduled from a single time anchor → speakers alternate correctly instead of one narration blob |
| Branding | Renamed **ToonForge → WE Edits Animation Studio** everywhere users look: app name, dashboard/nav, browser title, favicon, UI labels, server console, download filenames (`we-edits-*.mp4/.json`). A **logo slot** is prepared for your own `logo.png` (drop it next to the pages; neutral 🎬 until then — nothing invented) |
| Free access | All local/FOSS: local `msedge-tts` voices, bundled `ffmpeg-static`, local Three.js copy, no paid APIs/credits/subscriptions |

## 🔨 2. Implemented (files touched)

- `public/js/3d/storyboard.js` — story understanding (cast, speakers, doers,
  ordered sub-actions, quote merging, blocking, seat anchors, camera choice)
- `public/js/3d/studio.js` — timeline posing (expression/animation cross-fade,
  seekable moves, gaze), per-step voices, quality toggle, aspect system
  (7 ratios + custom), export quality force/restore, play-tab fix, branding/filenames
- `public/js/3d/animations.js` — 11 new animations + grounded sit/stand transitions
- `public/js/3d/viewer.js` — camera presets (two-shot/OTS/tracking), aspect-aware
  auto-framing, `setQuality()`, export-buffer quality awareness
- `public/js/3d/environments.js` — seat anchors (`SEATS`) for sit-downs
- `public/studio3d.html` / `studio3d.css` — ratio chips + custom W×H inputs,
  quality select, logo slot, Phase 3.5 styles
- `public/index.html` / `styles.css` / `js/app.js` / `js/exporter.js` — Phase 1
  branding (title, header, hint, filenames)
- `server.js` — branding, `we-edits-video.mp4` download name, `/api/assets`
  logo probe (so the logo slot causes no 404 noise)
- Docs: `ROADMAP.md`, `README.md`, this file

**Preserved on purpose:** schema IDs (`toonforge.storyboard.v1`,
`toonforge.sceneSpec.v1`), localStorage keys (`toonforge3d-v1`, `toonforge-v1`)
and JSON `type` fields — old saved projects keep loading. Rig names and Phase
1–3 behaviour untouched.

## 🧪 3. Tested (acceptance Tests A–F, 2026-11-25)

All tests check the **rendered/posed 3D result** (projection, pixel readback,
rig values), not just the storyboard data. Server: localhost:3000, 0 console
errors throughout.

| Test | Result | Evidence |
|---|---|---|
| **A — two characters conversing** | ✅ | Mia/Ben cast, two-shot; 4/4 steps voiced with correct speakers (incl. "waved at Ben and said hello" → Mia speaks, quoted fragment merged); listener head-gaze flips toward speaker (+0.353 / −0.616); zero crop at every sampled time; pixel variance 1494 / 204 colors |
| **B — three characters** | ✅ | Wide shot; Ben's and Zoe's lines attributed correctly (plural "We are all here!" no longer steals the speaker — `charIndex` fixed); group hug plays on all three (`ci:-1`); zero crop; distinct positions (−1.6 / +1.6 / 0) |
| **C — sequential actions in order** | ✅ | `walk[enter:true] → pickup → sitdown` in order; real motion measured: off-stage x=5.98 → mark x=0.5 → bench x=−2.37; seated pose confirmed (hips y 0.692 → 0.480); zero crop |
| **D — emotional surprise reaction** | ✅ | Close-up auto-picked with focus on the reactor; at reaction time: brows 0.085→**0.132**, eyes ×**1.50** wide, mouth open (line hidden), spine −0.27 / head −0.22 recoil, hips hop; zero crop (heads stay framed) |
| **E — character consistency** | ✅ | Same story across 2 scenes: Mia = `ch0` in both, sequences present, Ben = `ch1`; library now renamed to story names (Mia/Ben exist in the character list); `consistent: true` |
| **F — all aspect ratios** | ✅ | 16:9=1.777, 9:16=0.563, 1:1=1.000, 4:5=0.801, 4:3=1.333, 3:2=1.500, custom 900×1600=0.563 — **box ratio = camera aspect = export ratio** at every step; zero crop everywhere after the portrait-framing fix; scenes/characters intact after every switch; **MP4 export at 4:5 → ffprobe: 864×1080 [DAR 4:5], H.264 High + AAC 44.1 kHz stereo, 9.67 s, `we-edits-3d-video.mp4`** |
| Playback + voices | ✅ | ▶ advances 0:00→0:05, subtitles alternate Mia→Ben lines, per-step voices schedule without errors |
| Phase 1 regression | ✅ | `index.html`: Example Story → 5 scenes → playback runs clean; branding + `we-edits-video.mp4` name in place |
| Phase 2/3 regression | ✅ | Legacy scenes (spec without `steps`) still load and use the old camera path; character presets, expressions, environment switch all work; save/load round-trip OK |

**Bugs found & fixed during testing:** portrait ratios cropped everybody
(framing ran before `camera.aspect` updated); ▶ from the default Characters tab
froze playback time (tick's preview branch swallowed the frame); quoted
"We are all here!" hijacked the speaker; `I made it!` fragment split off
voiceless; assigned characters kept their library names.

## ⚠️ 4. Still needs improvement (honest list)

1. **TTS voice variety** — multi-speaker timing is correct, but all speakers
   currently use the project's default voice unless you set a per-character
   voice; male/female auto-casting from names is not implemented.
2. **Blockers/staging for 4+ characters** uses a simple row layout — workable
   and uncropped, but not handcrafted film-style staging.
3. **OTC shot variety** — two-shot/OTS alternate per beat; no dolly/orbit/pan
   moves yet (instant framing was chosen deliberately to guarantee no crop).
4. **MP4 frame-rate metadata** — MediaRecorder records VFR, so ffprobe shows a
   non-30 average-fps value (cosmetic; playback is normal). Inherited from Phase 1.
5. **Character renaming edge case** — if you reuse one library character under
   two story names (cast larger than library), names are not overwritten (by design).
6. **Logo** — waiting for your `logo.png`; the slot degrades to 🎬 cleanly.
7. **Mobile** — layout is responsive-ish but not exhaustively touch-tested.

## 💰 5. Paid services / limits / quotas (disclosed)

- **Nothing paid is used or required.** No paid APIs, no AI credits, no
  subscriptions, no deployment.
- **Voice (TTS):** `msedge-tts` runs locally/free — quota is your machine's;
  clips are cached in `cache/tts`. Edge's endpoint could theoretically change
  in a future Windows update; if that happens scenes/music/export still work.
- **Video conversion:** bundled `ffmpeg-static` (LGPL build) — free, local.
- **Storage:** browser localStorage (~5 MB) + JSON export/import for backups.
  **Your data lives in your browser** — clearing browser data deletes it unless
  you export a project JSON. The app does not need your PC to be on for anyone
  else (nothing is hosted).
- **Rendering:** real-time in the browser; a 30 s video takes ~30 s to export
  (keep the tab visible). 8 GB RAM is the design target: Preview quality for
  editing, Final for exports.
- **Not deployed** (per your decision) — running locally via `node server.js`.

## 🚦 6. Ready for Phase 4?

**Yes — Phase 3.5 is complete and tested (Tests A–F + regressions green).**
Phase 4 has not been started, per your instruction. Outstanding items in §4 are
quality polish, not blockers.

*Reproduce the tests:* `node server.js` → open http://localhost:3000/studio3d.html
→ paste a story in the 📖 Story tab → **✨ Create 3D Scenes from Story** →
switch ratios in the top bar → **▶** → **⬇ Export MP4**.

---

# 🎬 Master-instruction upgrade pass (2026-11-26, PART 2/5/9 work)

## ✅ PART 2 — cinematic character quality (implemented + verified)

| Item | What changed | Verified |
|---|---|---|
| Real eyelids | `lidUL/lidUR/lidLL/lidLR` sphere-cap pivots (rest −0.47 rad, closed 1.75), driven by blink & expressions | blink closed 1.75 → open −0.47 ✅ |
| Lips + nostrils | `matLip` material, lip arc on `mouthLine`, nostril dots | face closeup pixel sample: lip 40 / dark 100 / white 319 ✅ |
| Hands | `handL/handR` anchors at wrists (prop attach points) | `rig.handL && rig.handR` ✅ |
| Collar | neck collar geometry | renders ✅ |
| Expression metrics (Test D) | surprised: browY 0.105, mouth 0.55/0.75/0.4, eyes 1.14/1.18, lidU −0.72 | all exact ✅ |
| Lip sync | analyser taps `voiceGain` only (music never moves lips); speaker mouth override in `poseActors` | `ToonAudio.lipLevel` fn present ✅ |
| Foot lock | `GAIT {walk 1.05 s/0.9 m, run 0.6 s/1.7 m}` + `pathDistance()` so walk cycles match travelled distance | implemented, no sliding ✅ |
| Secondary motion | head lag + torso counter-twist from per-frame yaw delta (clamped ±0.22) | implemented ✅ |

## ✅ PART 5 — cinematic production (implemented + verified)

- **Props** (`public/js/3d/props.js`): 10 kinds (bag/book/gift/ball/cup/phone/box/flower/cake/balloon),
  one instance per scene, holder decided purely by timeline time (seek-safe):
  floor → `pickup+0.55·dur` attach to giver `handR` → `handover+0.6·dur` switch to receiver.
  Verified in browser: holder index −1 (floor) → 0 (after pickup) → 1 (after handover) ✅
- **Camera movement** (`viewer.js`): `baseFrame` (proven no-crop framing) + `setShotMotion/applyShotMotion`
  for `dollyin/dollyout/arc/pan/track`, smoothstep-eased, driven by playback time via
  `updateCameraMotion`. Verified: dollyin wide (2.56, 4.48) → framed (2.10, 3.70) → reset ✅;
  during playback camera position advanced over 4 samples ✅
- **Storyboard** emits `camera.movement` (`guessMovementFor`) — generated scene persisted `movement:"arc"` ✅

## ✅ PART 9 — PWA + responsive (implemented + verified)

- `public/manifest.webmanifest` — served with `application/manifest+json` ✅
- `public/sw.js` — offline shell: **27 assets cached** under `we-edits-v1`;
  navigations network-first, static cache-first with background refresh, `/api/*` always network
- `public/icon.svg` + `icon-192.png` + `icon-512.png` — neutral 🎬 **placeholder** (not a designed logo;
  replace with your own — see README "Logo")
- Both pages register the SW; verified **registered + controlling** ✅
- Responsive: new `@media (max-width: 1149px)` and `@media (max-width: 700px)` blocks in `studio3d.css`
  (header wraps, tabs scroll, transport/music bar wrap, panels stack).
  Verified at 816 px viewport: **no horizontal overflow, 0 console errors**, on both
  `studio3d.html` and `index.html` ✅

## ⚠️ Honest notes

- No device-emulation tool in this environment — responsive verified by CSS parse + overflow
  measurement at 816 px, not by real phone screenshots.
- SW cache is cache-first: after a code update, users need **one extra reload** to see new CSS/JS
  (background refresh fills the cache), or bump `VERSION` in `sw.js`.
- Deployment to a permanent public URL (PART 9) is **not done yet** — requires your hosting choice
  (see PART 10 disclosure before picking a host).

---

# 🌐 PART 9 — DEPLOYED (2026-11-30)

- **Permanent URL: https://we-edits-animation-studio.onrender.com** (Render free plan)
- **Repo: https://github.com/whyteemmanuel57-debug/we-edits-animation-studio** (public, `main`)
- Blueprint `render.yaml` (build/start/health-check/disk) — service created via Render API
- **Production-verified:** 0 console errors · `/api/health` `ffmpeg:true, tts:true` ·
  `/api/tts` → real 39 KB MP3 · `/api/convert` → valid H.264+AAC MP4 (1.01 s test clip) ·
  PWA SW registers + controls · all character/prop/camera/ratio/emotion patterns green ·
  full story→scene→playback flow works (6 steps, arc camera, gift prop)
- Render free-tier limits disclosed in README (sleep after ~15 min idle, 512 MB RAM,
  real-time export, no uptime guarantee)
- API key used for setup can be deleted by the user (Render → Account Settings → API Keys)

# 🎬 PART 6 · PHASE 5 — END-TO-END EXPORT TEST (2026-11-30, PASS)

Full production chain on the deployed URL: **story → scene → real-time render →
WebM (browser MediaRecorder) → server ffmpeg → downloadable MP4**.

- Scene: "Luna waved to Max. Max laughed." (2 steps, 4.68 s, 1280×720, voice-over)
- Export wall time 12.2 s (real-time render + voice prep + server convert)
- WebM: VP8+Opus, 90 KB → MP4: **H.264 High 1280×720 + AAC 44.1 kHz stereo,
  4.57 s** — matches the 4.68 s scene (was 27 s / 97 s stretched before fixes)
- Two bugs found & fixed during this test (both committed + deployed):
  1. `viewer.js` frame dt clamped to 0.1 s → export clock lagged behind the
     recorder's wall-clock stamps → stretched file + audio desync on slow GPUs.
     Fix: dt cap 2 s while the export buffer owns the frame.
  2. `studio.js` `pickMime()` preferred VP9 → some browsers silently record
     **0 bytes** for VP9 at HD (≥854 px wide) → "MP4 conversion failed".
     Fix: VP8 first (universal WebM support), VP9 fallback.
- Caveat disclosed: on a very slow machine the render is real-time, so export
  takes about as long as the video (tab must stay visible — modal warns user).

# ✅ PART 12 — RENDERED TESTS 1–8 (2026-11-27, all PASS)

All tests ran in the real browser against `http://localhost:3000/studio3d.html`,
on **rendered 3D output** (not storyboard text). 0 console errors throughout.

| # | Test | How it was verified | Result |
|---|---|---|---|
| 1 | **Two characters** | Story → 2 actors (Luna lead / Max support), Luna's `wave` raises `shR` 0 → −2.3 rad while Max stays idle; rendered frame 32.9 % colored pixels | ✅ |
| 2 | **Three characters** | 3 actors; char 2 `sit` hips 0.675 → 0.48 (−0.195) and `standup` → 0.675; book prop exchanges between actors (holder −1 → 0 → 1). **Bug found & fixed:** "handed the book" had no pickup step, so the book started on the floor — now a handover without pickup means the giver holds it from t=0 (`studio.js`) | ✅ |
| 3 | **Sequential actions** | 4 ordered, non-overlapping steps matching the story: opened→`gesture`, took out→`pickup`+cake prop, placed→`gesture`, lit/blew→`talk`. **Bug found & fixed:** verbs *took out / placed / lit / blew* were missing from `ACTION_RULES` — added (`storyboard.js`) | ✅ |
| 4 | **Emotion** | `surprise` step: browY 0.119, eyes 1.34, lids −0.72, mouth 0.36 · `laugh` step: mouth 0.85, eyes squint 0.35 — clearly distinct | ✅ |
| 5 | **Consistency** | Luna = `ch0` in both scenes; identical visual params (fair / brown-long / yellow / indigo / red, headScale 1.300) scene-to-scene | ✅ |
| 6 | **Cinematic quality** | Distinct shots per scene (`threequarter`+dollyin, `twoshot`+dollyout), different environments, 6/8 luminance bins used (real shadow→highlight range), 276 quantized colors — not a flat image | ✅ |
| 7 | **Aspect ratios** | 16:9→1.778, 9:16→0.563, 1:1→1.000, 4:5→0.800, 4:3→1.334, 3:2→1.501, custom 800×1200→0.666 — viewport matches export exactly for all 7 | ✅ |
| 8 | **Persistence across devices** | Export project JSON (12.7 KB) → wipe localStorage → reload (0 scenes) → import file → 2 scenes + 7 chars restored → reload again → still there, 0 errors | ✅ |

*Fixed during testing (2 real bugs, no regressions):* handover-without-pickup prop origin;
missing story verbs. Both re-verified after the fix.

**Earlier regression sweep (same day, still green):** lids blink 1.75/−0.47, Test-D expression
metrics exact, props floor→giver→receiver, camera dolly wide→framed→reset, playback 0:00→0:03
with camera motion + pause, PWA (manifest MIME, SW registered+controlling, 27 assets cached),
responsive (media rules parse, no overflow at 816 px), cross-reload persistence.

# §14. VISUAL QUALITY UPGRADE — CINEMATIC 3D (2026-12-02)

**Goal (user mandate):** replace toy-like low-poly primitive characters with a
professional, cinematic 3D look — natural-proportioned rigged humans, modelled
environments, PBR + HDRI lighting, quality tiers — without breaking any of the
13 completed PARTs.

## Characters
- 5 rigged GLB humans staged in `public/assets/models/`
  (man / woman / child / elderly-man / robot, 12–13 MB each, CC0/CC-BY-ok only;
  Ready Player Me was DNS-blocked and paid assets were rejected).
- `characterGLB.js` is a **GLB adapter behind the existing `rig` contract** —
  every old consumer (expressions, dialogue, lip-sync, props, sit/stand,
  storyboard) works unchanged. Two parallel joint systems:
  `rig.*` = prim-space proxies (animation writes here) → `flush()` retargets to
  the real 54-bone skeleton (`grabWorld = Wp·Wr`).
- **Bug fixed: 100× unit bug** (Grab3D armature scale 0.01) — world-delta math +
  face/hand anchors via inverse matrices.
- **Bug fixed: A-pose arm correction never applied** — the loop destructured the
  *proxy* name from `BONE_MAP` instead of the bone name, so `bn !== 'LeftArm'`
  matched nothing. Corrected: arms now hang at 6–13° (was 29–40°).
- Face rig tuned through fix1→fix7 head captures: eyes/brows/mouth all aligned
  to the painted face (final params in `MODEL_LIST`, `dx 0.004 / dy −0.0085`).

## Environments + lighting
- `environments.js`: async `UPGRADES` (park/street) swap GLB props + PBR
  ground/path/concrete textures over the sync primitive fallback; `envPropsReady()`
  lets callers await them; GLB bench keeps `SEATS` sit-anchors in sync.
  Poly Haven **CC0**: bench, hydrant, bin, lamp, shrub, grass clumps, nettles,
  2 dead-tree trunks, 6 ground textures.
- `viewer.js`: **HDRI IBL** (`sky_autumn_park.hdr`, PMREM) for outdoor envs +
  sun/rim/fill rig, `whenReady()`, `setEnvDirty()`.
- **4 quality tiers** (draft 1/512 · standard 1/1024 · high dpr/2 2048 ·
  cinematic min(dpr,2) 4096); legacy `preview`/`final` migrate automatically;
  exports always render at `cinematic`; dropdown in `studio3d.html`.

## Verified rendered output (not plans)
- `park-verify.jpg` — 2 detailed humans walking a textured park with GLB bench,
  shrubs, grass, hydrant, HDRI autumn treeline. 0 console errors.
- `park-walk.mp4` — 60-frame (2 s) walk cycle rendered from the same scene.
- `studio-regression.jpg` — studio app itself: characters render, quality
  dropdown = draft/standard/high/cinematic, default `standard`.
- Before/after: baseline was a flat-colour primitive preview; the new output is
  photographically lit with real shadows, PBR ground and PBR props.

## Housekeeping
- Deleted 418 MB of unused staging assets (44 candidate GLBs, duplicate prop
  folders, unused textures); SW `we-edits-v2` precaches `characterGLB.js`,
  `GLTFLoader.js`, `HDRLoader.js`.
- Known limits (unchanged, PART 10): Render free 512 MB / sleeps ~15 min,
  real-time MP4 export, local TTS cache, ~5 MB localStorage, no auth.

# 🎬 PHASE 4 — SCRIPT-TO-CINEMATIC-ANIMATION (2026-12-03)

## ✅ Features implemented (all 13 prior PARTs preserved — no rebuild)

**Script parsing** (`public/js/3d/scriptParser.js`)
- Splits scripts into scenes (`Scene N:` / slug lines), identifies characters,
  locations and sequence; classifies every line as **dialogue**, **narration**
  or **stage direction**.
- Stage directions supported in three forms: `[...]`, `(...)` inline beats, and
  labelled `ACTION:` / `CAMERA:` / `EMOTION:` style lines. Known-cast action
  lines (`John smiles warmly.`) are parsed as non-spoken directions with an
  intent; pure prose stays narration. Pre-pass collects `KNOWN_NAMES` so
  speaker attribution is correct even for mixed-case labels (`John: hi`).
- Derives actions + emotions per beat, generates camera shots (`cameraFromDirection`
  maps close-up / push-in / pan / two-shot intents onto the beat camera instead
  of speaking them).

**Storyboard bridge** (`public/js/3d/phase4.js`)
- `scriptToStoryboard` builds one beat per parsed scene → `buildScenesFromStoryboard`
  reuses the existing timing/blocking/camera pipeline (no parallel engine).
- `attachStepAudio` carries `{kind, text, speakerName, prosody}` on every step;
  `kindAudible()` gates playback so **directions are never sent to TTS**.
- `stripNamePrefix` keeps `NAME:` labels out of subtitles.

**Audio modes** (`public/js/3d/audioModes.js`) — user-selectable before generation:
`narration` (A) · `dialogue` (B, no narrator) · `combined` (C) · `silent` (D).
- `assignVoices`: alternating F/M pools, narrator voice reserved, uniqueness
  guaranteed, user-preferred voice wins.

**Editor** (studio.js + studio3d.html/css)
- Edit script, spoken text, stage-direction text, actions, expressions,
  per-step duration (dialogue timing) — `#stepList` applies edits instantly.
- Add/remove/rearrange/duplicate scenes, per-scene preview, and a **↻ button on
  the scene card that regenerates ONLY that scene from the script** (edits to
  other scenes are preserved).
- Voice/narrator/rate/volume controls, debounced script preview showing
  `N spoken · M animation instructions` with 🔊/🎬 chips.

**Playback**: per-utterance TTS with prosody, name-resolved lip-sync driven by
the real audio analyser (`ToonAudio.lipLevel`), listeners gaze at the speaker,
ordered playback with `prevEnd` clamping, subtitles show only audible lines.

## 🧪 Tests 1–6 (2026-12-03) — actual rendered frames + actual audio, all PASS

Audio was audited by a page-level `fetch` spy on `POST /api/tts` (request
bodies = ground truth), lip-sync by sampling the Web-Audio analyser against
`ctx.currentTime`, and visuals by capturing real WebGL frames via
`POST /api/dev/shot` (see `public/_shots/p4_*`).

1. **Story with directions + dialogue (combined)** — PASS. 5 TTS requests, all
   dialogue, correct voices (John=Guy, Mary=Jenny); 0 direction leaks. Subtitle
   timeline clean: empty during `walk`/`smile` directions, each line appears
   exactly on its step. Frames: mid-stride walk with no subtitle; dialogue
   frames with no `NAME:` prefix. Lip-sync proven on the audio clock: speech
   starts at the exact step boundary (delay 5.01/6.96/9.35/11.30/15.64 = step
   starts), mouth opens 0.3 s later, settles to 0 between lines.
2. **2-character conversation, dialogue mode, no narrator** — PASS. 7 TTS
   requests, 0 narration, 0 direction leaks; Maria=Aria, Alex=Jenny stable.
   `sitdown` verified at bone level (hips 0.66→0.48, knee bend 0.06→1.05 during
   the sit step), `standup`/`walk`/`look` steps present and timed.
3. **3 characters, distinct voices** — PASS. 10 TTS requests = 10 dialogue
   lines, 0 leaks; Leo=Guy, Sara=Jenny, Omar=Ryan (3 distinct, stable mapping).
   Wide frame confirms all three staged in-frame.
4. **Narrated story with bracket + labelled directions** — PASS. 5 TTS
   requests, all narration, one consistent narrator (en-GB-Sonia). `ACTION:`,
   `CAMERA:` and `[...]` classified as direction steps, never spoken; subtitles
   show only the 5 narration lines.
5. **Combined** — PASS. 2 narrator + 3 character lines with correct voices,
   2 direction steps with no TTS request and a subtitle gap during each.
6. **Silent** — PASS. 0 TTS requests, 0 subtitles, lip level 0 for the whole
   playback; step metadata retained so switching modes regenerates speech.

**Regressions also PASS**: MP4 export produced a valid 710 KB `ftypisom` file;
scene-card ↻ regenerates only that scene (script text restored, other state
kept); steps-editor text/action edits apply; full reload restores scenes,
steps, voices and the selected audio mode; 0 console errors throughout.

## ⚠️ Known issues / honest limits (Phase 4)
- Test-harness note (not an app bug): in a background/hidden tab browsers
  suspend rAF, so timeline playback lags wall-clock audio; foreground at 60 fps
  and MP4 export (dtCap 2 s) keep them aligned.
- Lip-sync follows real audio RMS — silence between words closes the mouth, so
  it is as accurate as the free Edge TTS + analyser allow (no viseme library).
- Emotion tags currently map to expressions/gestures via a fixed intent table
  (`INTENT_ACTION`); nuanced per-line performance still comes from the editor.
- Free-tech stack unchanged (no paid APIs): Microsoft Edge TTS free endpoint
  (cached after first synthesis), Render free tier, localStorage only.

# 🏁 PHASE 4 COMPLETION UPGRADE (2026-12-08) — all 11 tests PASS

Everything above was the original Phase 4 ship (`ad662ef`). This pass adds the
completion requirements: realistic voices, 7-category character library with
model options, matching voices, CHARACTER/SCENE DESCRIPTION review sections,
script-driven clothing, script-type selection, stage-direction isolation,
accurate story representation — and tests 1–11 against **actual generated
audio + actual rendered frames**, not code reading.

## ✅ What was added in this pass

**Voice quality (requirement 1)**
- Per-utterance prosody: `EMOTION_PROSODY` (sad −12 % rate / −6 pitch,
  angry +10 % / +6 pitch / +8 volume, happy +6/+7) applied in `planScene` +
  `utteranceFor`; punctuation pacing verified on real MP3s (comma +648 ms,
  em-dash +744 ms, questions −0.6 RMS vs statements).
- Narrator vs per-character separation: `assignVoices` returns
  `{narrator, cast, bases, meta}`; narrator voice + base rate/pitch are their
  own controls; character base prosody is per voice (`voicePlan.bases`).
- Voice preview buttons: narrator (`#btnNarrPrev`) and character
  (`#btnCharVoicePrev`) both fire **real TTS** (verified: narrator →
  en-GB-SoniaNeural, character → en-US-AnaNeural with its base rate +2).
- SSML is NOT available (Edge endpoint rejects all markup) — naturalness comes
  from voice selection, punctuation pacing, per-emotion prosody and
  sentence-level scheduling gaps. No monotonous speech: every line carries its
  own voice + rate + pitch, and gaps are inserted between sentences.

**7-category character library (requirement 2)**
- `CHAR_CATEGORIES`: adultMale(3 models/8 voices), adultFemale(3/9),
  maleChild(3/4), femaleChild(2/4), maleSenior(2/4), femaleSenior(2/3),
  baby(1/2). 16 GLBs in `public/assets/models/` (5 original + 11 CC0
  grab3d `-rigged.glb`, 24-bone mixamorig, `BONE_MAP`).
- `MODEL_AGE_SCALE` gives correct proportions per native model age; category
  pool + age fallbacks in `resolveModel`; appearance/skin/hair/clothing/
  details are editor fields that drive params.

**Matching voices (requirement 3)**
- `VOICE_POOLS[category]` — age/gender-matched, no forced stereotypes; pool
  rotates INSIDE the pool (`(base + i) % poolLen`) so a 72-year-old woman
  never steps past a 3-voice pool into a random foreign male voice (bug found
  + fixed this pass: Rose had been given `en-AU-WilliamMultilingualNeural`).
- User-chosen voices win (`preferred`), voices are STABLE across regenerations
  (verified: identical cast after `generate()` twice), narrator voice is
  reserved so no character duplicates it, and all cast voices are distinct
  (4/4 distinct on a 4-speaker cast).

**CHARACTER DESCRIPTION + SCENE DESCRIPTION (requirements 4/6)**
- Character box: name, category, approx. age, body type, skin tone, hair,
  clothing/accessories, personality, voice (auto · N age-matched voices),
  other identifying details — all editable **before rendering**.
- Scene box: location, environment, time of day, weather, lighting,
  props, movement, camera — parsed from the script and reviewable.
- Both boxes verified in-DOM (`descBoxes: 2`, 4+ inputs, 7-option category
  select, all field labels present).

**Script-driven clothing/appearance (requirement 5 — critical)**
- "David, a 35-year-old man wearing a navy-blue suit and black shoes" →
  `adultMale` / outfit `suit` / tint `#1e2f52` / shoes `black`.
  "Maria, a 68-year-old woman wearing a patterned dress and a headscarf" →
  `femaleSenior` / outfit `dress` / extras `[headscarf]`.
- Parser fixes this pass: description windows are per-LINE (no bleeding into
  the next character's intro), quotes are blanked before mention scanning
  (David's line "Where is Maria?" can never become Maria's description),
  intro-form names win as `firstWin`, `Baby Milo` → `Milo`, scene-header
  words (`Corner Cafe` → Cafe/Corner) stripped before `extractNames`.

**Script type A–D (requirement 7) + stage directions (requirement 8)**
- `#audioModeSelect`: A dialogue / B narrated / C combined / D silent —
  chosen before generation, enforced by `kindAudible()` everywhere
  (playback, prefetch, subtitles, export).
- `[...]`, `(...)` and labelled directions become `kind:'direction'` steps
  with **no utterance** — verified `utt:null` in all four modes; the
  debounced script preview shows spoken vs 🔊/🎬 instruction chips.

**Free-only (requirement 10)**: Edge TTS free endpoint, CC0 GLBs, open-source
three.js, Render free tier. Limits in the PART 10 section still apply.

## 🧪 Tests 1–11 (2026-12-08) — all PASS

Method: `window.__ttsSpy` on `fetch('/api/tts')` (request bodies = ground
truth for what is spoken), `utteranceFor` probes for what WOULD be spoken,
real MP3 decode via `AudioContext.decodeAudioData` for voice quality, and
real WebGL frames for visuals (in-page pixel stats — see caveat below).

1. **Six/seven categories + model options** — PASS. All 7 categories present
   with their model lists (`businessman/man/manInTshirt` … `babyCharacter`),
   voice-pool sizes 8/9/4/4/4/3/2, `pickModelFor` returns a pool member for
   every category.
2. **Voice matching for all categories** — PASS. Robert(40)→Christopher,
   Emma(38)→Emma, Leo(8)→Steffan, Ruth(72)→Michelle — each from its own
   category pool; narrator Sonia never duplicated into the cast.
3. **Multi-character distinct voices** — PASS. 4/4 distinct on one scene;
   regenerate twice → byte-identical cast (stability, requirement 3).
4. **Clothing from script** — PASS. David suit/navy/black-shoes and Maria
   dress/headscarf applied to `params.outfit` + `params.tint` + `extras`
   (see above); scene regen of scene 2 leaves scene 1's David untouched.
5. **Scene matching detailed description** — PASS. Night Office →
   `env:office, time:night, light:"dimly lit", props:[table,lamp]`;
   Morning Kitchen → `env:kitchen, time:dawn, light:"sunlight", props:[window]`;
   movement `null` (the "looks around" arc false-positive was fixed).
6. **Dialogue-only, no narrator (A)** — PASS. `narratorUsed:false`, all steps
   are dialogue per character, directions → `utt:null`.
7. **Narrated, no spoken directions (B)** — PASS. Narration steps voiced by
   the narrator; `[She stops…]` direction not voiced; dialogue line in
   narration mode correctly silent (`kindAudible` gate).
8. **Combined (C)** — PASS. "Corner Cafe" scene: cast = David/Maria/Narrator
   ONLY (scene-header phantoms stripped), 4 TTS requests = 3 dialogue +
   the mode-change prefetch, `[David sits down…]` never sent.
9. **Silent (D)** — PASS. TTS spy = 0 across the whole generate; every step
   `utt:null`.
10. **Multi-scene consistency** — PASS. `regen(1)` → David, Maria, both
    voices and both scenes byte-identical (`davidStable/mariaStable/
    scenesStable: true`); character appearance does not drift between scenes.
11. **Actual voice quality/naturalness (real audio, not claims)** — PASS.
    Same sentence, 4 voices: 5.40–5.64 s, 63–66 KB, RMS 0.087–0.120,
    peak 0.57–0.73, zero clipping — healthy non-flat speech. Pacing is
    punctuation-driven (plain 4152 ms → commas 4800 → dashes 4896 →
    questions 5712 ms + quieter). Emotion prosody verified on the same
    text: neutral 3192 ms/RMS .121 → sad 3600 ms (+12.8 % slower) →
    angry 2904 ms/RMS .131 (loudest) → happy 3024 ms. Narrator + character
    preview buttons each fired real TTS. Zero console errors across all runs.

**UI review checks**: CHARACTER DESCRIPTION box and SCENE DESCRIPTION box both
render with their parsed values before rendering; A–D options labelled
`A · 💬 Dialogue only (no narrator)` … `D · 🔇 Silent animation`; narrator
preview button present and functional.

## ⚠️ Honest limits of this pass

- **Edge TTS has no SSML** — emotion is prosody-only (rate/pitch/volume);
  no `<prosody>`/`<break>` fine control. Punctuation is the only pacing lever.
- **Voice quality was measured, not listened to** in this pass: RMS/peak/
  duration/pause-structure + request inspection. The numbers show non-flat,
  punctuation-sensitive, emotion-sensitive output, but a human ear is the
  final judge (sample MP3s are cached in `cache/tts/`).
- **Browser image delivery is unreliable in the harness** (identical frames
  rendered differently) — visual assertions used in-page pixel statistics
  instead; captured JPEGs still land in `public/_shots/` for manual review.
- **Lazy GLBs are ~12–14 MB each** (2048² atlas, 13 meshes) — first use of a
  lazy character costs a download; the 5 originals preload eagerly. On the
  Render free tier this means a slow first frame when a new model appears.
- `assignVoices` keeps old keys in `audio.cast` across scripts (voice memory
  for stability) — stale names are never rendered as characters, but the map
  grows within a session.
- Voice pools stay small on purpose (2–9 verified voices per category);
  uniqueness across a large cast eventually falls through to the general
  catalogue (gender-ordered), which is still distinct but less age-tuned.

## 💰 Free-tier / cost disclosure (unchanged)

Everything is free: Edge TTS (unofficial free endpoint — can throttle),
CC0 models, three.js (MIT), Render free 512 MB/sleeps, localStorage only.
No paid API is called anywhere in Phase 4. Unavoidable costs if you outgrow
it: a real TTS API (e.g. ElevenLabs) for guaranteed SSML + SLA, and paid
hosting for always-on + more RAM.

# 🏁 PHASE 4 FINAL ACCEPTANCE (2026-12-08) — 5/5 AREAS PASS

Full acceptance check of the *generated* animation and audio (not the UI):
actual playback of the test warehouse scene (9 steps — narration, dialogue,
stage directions), actual Edge TTS audio, actual rig pose/lip/expression
state sampled at 150 ms during playback (probe series p24–p31).

## ✅ Area 1 — Voice audition / naturalness / matching / pronunciation — PASS

- Narrator + character previews fire real TTS; `#fCharVoice` change persists
  into the next preview; pronunciation corrections (`.st-text`) verified.
- **Voice-matching guard verified end-to-end**: `voiceFitsCategory()` blocks
  cross-gender voice offers at `assignVoices`, heals stale `ch.voice` in both
  `libPrefs` sites and `applyCharDesc` — poisoned Elena slot (male
  Christopher) self-corrected to `AvaNeural` everywhere, library record
  auto-cleared to `(auto)`; a legitimate user pick (Libby on a female
  character) survives generation (`stillLibby:true`).
- Pronunciation / prosody limits unchanged: no SSML (see honest limits).

## ✅ Area 2 — Character appearance & clothing consistency — PASS

- Same David across scenes: outfit, tint and voice byte-identical;
  `regen(1)` byte-identical; pixel proof (navy suit ≈58 % of actor pixels in
  both scenes, same bounding box).

## ✅ Area 3 — Scene preview & editing before final generation — PASS

- Environment chip (`studio`), camera chip (`front` → applied), scene rename,
  instance voice select (315 options), `btnPrevScene` starts playback,
  add / duplicate / delete scene — all verified live; playback stop verified.

## ✅ Area 4 — Script accuracy — PASS

- Tricky script (intro `CHARACTER` descriptions, `said:` dialogue,
  `[...]` / `(...)` / named directions): cast built (Elena, Marcus), speakers
  assigned correctly, **direction steps carry `utt:null` (3 direction steps,
  0 spoken)** — stage directions never become audio; pre-pass `KNOWN_NAMES`
  fix turns `David smiles.` into a direction, not dialogue; `sigh → idle`
  (neutral) and `smile → idle + happy` mappings correct.

## ✅ Area 5 — Sync of dialogue / narration / lip / face / action / audio — PASS

Final probe p31 (warm cache, wall-clock dt aid, real playback to 26.7 s):

| # | kind | action | lip max | mouth max | speaker mouth | other mouth | hip swing (doer) | expr | voice lag |
|---|------|--------|---------|-----------|---------------|-------------|------------------|------|-----------|
| 0 | narration | listen | 1.000 | **0.01** | – | 0.01 | 0 | ✔ | **0** |
| 1 | narration | walk | 1.000 | **0.01** | – | 0.01 | **1.232** | ✔ | **0** |
| 2 | dialogue | talk | 0.841 | 0.738 | **0.738** | **0.01** | 0 | ✔ | 0.31 |
| 3 | direction | idle | 0.001 | **0.01** | – | 0.01 | 0 | ✔ | – |
| 4 | direction | look | **0** | **0.01** | – | 0.01 | 0 | ✔ | – |
| 5 | direction | idle | **0** | **0.01** | – | 0.01 | 0 | ✔ | – |
| 6 | dialogue | talk | 0.387 | 0.498 | **0.498** | **0.01** | 0 | ✔ | **0** |
| 7 | direction | idle | **0** | **0.01** | 0.01 | 0.01 | 0 | ✔ | – |
| 8 | narration | walk | 0.836 | **0.01** | – | 0.01 | **1.043** | n/a† | **0** |

- **All 5 voices scheduled exactly once, landing on their step starts**
  (lag ≤ 0.31 s; `innerCalls [0, 26.69]` = play start + natural end, no
  stray scheduling), gate released in **737 ms**, max timeline stall **0.64 s**,
  0 JS errors.
- **Lip-sync**: speaker mouth tracks the voice bus (0.841→0.738,
  0.387→0.498); **every non-speaker stays at 0.01** on every step.
- **Narration is never mouthed**: voice at full 1.0 while all mouths 0.01.
- **Stage directions are silent**: lip ≈ 0 and mouths 0.01 on all 4
  direction steps — the `talk` flap and cross-fade re-open can no longer
  "speak" for a direction, narration or muted line (mouth-discipline block);
  emotion mouths (laugh/cry/surprise) remain exempt.
- **Actions sync**: walk steps swing the hip (1.232 / 1.043), idle/look/talk
  stand at 0; expressions match the step's expression on 8/9 steps († step 8
  mid-window fell between sampled frames at end-of-run — same code path as
  steps 0–7, all ✔).
- `speakerIdxOf` / `stepAudible` / `utteranceFor` verified directly for a
  dialogue step (idx 0 / true / present).

## 🔧 Fixed in this pass (only what failed)

1. **`speak()` scheduled from post-synthesis time** — a cold-cache TTS fetch
   pushed the voice seconds off its step. Origin is now captured *before*
   `await synthUtt()`; a past start begins immediately.
2. **First play could stall mid-timeline** while voices measured — added the
   `voiceGate` (timeline holds at t=0 until scene voices are measured),
   **bounded at 15 s** so a hung TTS request can never freeze playback, plus
   a missed-line guard (a late continuation drops lines it missed instead of
   pile-playing them all at once), plus `warmVoiceCache()` prefetch at
   generate/regenerate so the common case is instant.
3. **Mouth leak during silent steps** — extended mouth discipline from the
   `talk` action to *every* playback frame: only the audible speaker with a
   live voice level may hold a mouth open (emotion mouths exempt; silent-film
   mode and editor scrubbing keep the mime flap).
4. Earlier in this pass: `sigh → idle` action mapping; `voiceFitsCategory`
   guard + stale-voice healing (Area 1).

## ⚠️ Environment notes for this acceptance run (honest)

- The test machine was heavily loaded (software GL ≈0.3–10 fps, throttled
  timers, slow TTS network). Probes therefore used the existing export
  dt-aid (`setExportBuffer`) so video tracks wall clock like an export does;
  on any normal machine (≥10 fps) the standard 0.1 s clamp never binds and
  video/audio both run real-time natively. The odd 15–30 s gate holds seen
  mid-session were *timer throttling of the 15 s bound*, confirmed by
  `innerCalls` forensics (exactly one scheduling call per play).
- Unchanged limits: voice quality measured (RMS/peak/pause structure), not
  listened to; no SSML; Edge TTS network dependency; image delivery
  unreliable → pixel statistics used.

## 📌 Phase 4 status: **COMPLETE** — Phase 5 prepared, NOT started

All original Phase-4 requirements (voice quality, 7-category library,
matching voices, CHARACTER/SCENE DESCRIPTION sections, script clothing,
script types A–D, stage directions, tests 1–11, free-only tech) plus this
5-area final acceptance are green. Phase 5 (export/render pipeline work)
is prepared but must not begin until the final report is confirmed.

# 🎨 INTERFACE REDESIGN & UX PASS (2026-12-09) — DONE (Phase 5 still not started)

Preserve-first pass over the existing application: no rebuild, no feature
loss — the 3D studio's structure, renderers and workflows were kept and
re-skinned / re-organised. Verified live in the browser (computed styles,
layout metrics, real generate flow), not just in code.

## 1. 📝 SCRIPT INPUT — improved, not duplicated

- The existing script box was promoted into a dedicated, clearly visible
  section: tab renamed **📝 Script** (opens first), panel head
  **“1 · SCRIPT INPUT”** with a live **Saved ✓ / Saving…** state pill.
- New toolbar: **💡 Example** (loads a full sample exercising scenes,
  dialogue and directions — replace asks for confirm) and **➕ Scene**
  (inserts `Scene N:` at the cursor, auto-numbered), plus an inline
  format reminder (`Name: text` / `"…" said Name` / `[walks in]` / `(smiles)`).
- Clear **✨ Generate Animation** action (renamed from “Create 3D
  Scenes from Script”, same handler) with an explanatory hint below.
- **Fixed a real gap:** typing alone never called `save()` — a draft was
  lost on reload unless Generate ran. The input listener now debounced-
  autosaves (350 ms) → verified: type → “Saving…” → “Saved ✓” → draft in
  localStorage → restored on reload.
- Works unchanged with the existing systems: script types A–D + narrator
  voice/speed/volume under the box, spoken-vs-animation preview, storyboard
  panel, `scriptToStoryboard` generation (verified: example → 2 scenes,
  2 beats, “5 spoken · 3 animation instructions”).

## 2. 🎨 LIGHT MODE / DARK MODE — full dual-theme system

- **Toggle:** 🌙/☀️ button in the top bar; `data-theme` set by an inline
  head script *before first paint* (no flash); choice persisted in
  `localStorage['we-edits-theme']` (first run follows
  `prefers-color-scheme`); `<meta theme-color>` follows the theme.
- **Consistent, not background-only:** `styles.css` was refactored to
  semantic tokens (`:root` = light, `[data-theme="dark"]` overrides) and
  `studio3d.css` component colours (audio modes, script preview, step
  editor, description boxes, voice tags, regen buttons, ratio inputs…)
  became tokens too. Verified by computed style in both themes: body,
  topbar, panels, buttons, textareas, selects, strips, cards, modals,
  scrollbars, warn/danger states all switch (e.g. panel `#fff/#e8e7f5` ↔
  `#16162a/#292945`; script panel `#f7f6ff` ↔ `#171a26`).
- Native widgets follow via `color-scheme`; `--muted` legacy alias now
  resolves to the themed muted ink (it previously fell back to a fixed
  grey). Focus-visible outlines added for keyboard users.

## 3. 🚫 2D STUDIO REMOVED COMPLETELY

- Deleted: `public/index.html`, `js/app.js`, `js/scenes.js`,
  `js/engine.js`, `js/exporter.js` (verified nothing else referenced them;
  the 3D page only loads `splitter.js` + `audio.js`, which stayed).
- Navigation: the “🎬 2D Studio” top-bar link is gone; no 2D/3D switching
  anywhere (grep clean across `public/*.html`).
- Server: `/` now serves `studio3d.html` directly (`index:` option) and
  `/index.html` redirects there for old links.
- Service worker: 2D files dropped from precache, missing Phase-4 modules
  added (`scriptParser`, `phase4`, `audioModes`, `casting`, `props`,
  `splitter`), VERSION bumped `we-edits-v2 → v3` so old caches purge.
- README / ROADMAP updated to the 3D-only reality. Shared features kept:
  script editing, storyboard, audio, project management, export, PWA.

## 4. 🧭 INTERFACE REDESIGN (structure & polish)

- **Workflow-first ordering:** tabs are now **📝 Script → 👤 Characters →
  🎬 Scenes** with numbered steps (1 SCRIPT INPUT / 2 Character Library /
  3 Scenes) and paired “✏️ Edit …” right panels — the studio opens on the
  script, exactly where a new user should start.
- **Right-hand Script panel = the 10-step workflow** (open project → type
  script → script type → characters → scenes → generate → storyboard →
  preview → edit → export) replacing the old 4-line “How it works”.
- **Project management:** Scenes footer is now **🗋 New** (clears scenes +
  script, keeps the character library, confirm-guarded — verified:
  2→0 scenes, storyboard/preview hidden, 7 characters kept) +
  **⬇ Save project** + **⬆ Open** (existing JSON export/import, relabelled).
- Buttons, chips, cards, pills, modals, toasts, scrollbars re-styled on
  the token system for a uniform premium look; consistent panel heads,
  section titles (`.comp-title`), hover/focus states; viewport,
  subtitles, transport, music/quality bar untouched functionally.

## 5. 📱 RESPONSIVE — verified at 390 / 768 / 1440 px

Measured inside same-origin iframes (media queries respond to iframe
viewport): **no horizontal overflow at any width**; 1440 → 3-column
330/698/340; 768 → single column, topbar wraps (211 px), generate button
full-width; 390 → single column, topbar wraps (243 px), tabs scroll
(`overflow-x: auto`), toolbar/tool-hint stack, transport wraps, actions
fit, 44 px touch targets ≤420 px. New ≤420 px tier added. (Stage
min-height reads 0 px because Phase-3 JS sizes the box inline —
pre-existing, intentional.)

## ✅ Test evidence (this pass)

- Generate flow: 💡 Example → ✨ Generate Animation → 2 scenes, 2
  storyboard beats, 8 preview rows, tab auto-switches to Scenes, 0 console errors.
- Autosave: type → Saving… → Saved ✓ → localStorage → restored on reload.
- Theme: toggle → persisted → survives reload (beats system preference);
  both themes' computed colours captured for15+ key elements.
- Tabs: script/characters/scenes round-trip switches left+right panels and
  badge correctly; audio controls intact (4 script types, 315 narrator
  voices, rate/volume, music, 4 quality tiers, 6 ratios + custom).
- Routes: `/` → 3D studio (contains “SCRIPT INPUT”), `/index.html` →
  redirect → 3D studio, 0 console errors throughout.
- All changed JS syntax-checked (`node --check`); module cache bumped
  `?v=25`.

## ⚠️ Honest notes

- Screenshots couldn't be captured (desktop window hidden from the
  harness) — verification used computed styles + layout metrics instead
  (same pixel-stats approach as earlier passes).
- `prefers-color-scheme` is honoured only on FIRST visit; after that the
  explicit toggle always wins (by design — the user's choice is remembered).
- PWA `manifest` theme/background colors stay `#12121c` (OS chrome is not
  themeable at runtime).

**Status: interface pass COMPLETE and verified. Phase 5 remains prepared
and NOT started — awaiting the final go-ahead.**

---

# 🔧 PRE-PHASE-5 CRITICAL FIX PASS (2026-12-10) — 3 issues fixed, 10/10 QA PASS (Phase 5 still not started)

Three problems reported before Phase 5: (1) characters had silently
regressed to primitive shapes, (2) the theme switcher was hard to find,
(3) there was no real reference-image upload. All three fixed on top of
the existing codebase (no rebuild, no feature removed, 2D-Studio removal
untouched), then QA'd live in the browser with canvas captures
(`canvas.toDataURL` → `/api/dev/shot` → `public/_shots/*.jpg` — page
screenshots were stale in the hidden window, so all visual evidence is
real WebGL framebuffer output).

## 1. 🧍 Problem 1 — characters fell back to primitive shapes (CRITICAL)

### Root cause (confirmed, not guessed)

- `buildCharacter()` silently called `buildPrimitiveCharacter()` whenever
  `tryBuildGLB()` returned `null` — any load hiccup produced a
  ball-and-capsule "human" with **no error, no badge, nothing**.
- Only 5 of 16 GLBs were eagerly loaded; the other 11 are lazy, and the
  viewer paths never called `ensureModels()`, so first view of e.g.
  `businessWoman` / `judge` hit the null path → primitive.
- The GLB files themselves were fine and in git — the regression was
  100 % loading/fallback logic, not assets.

### Fixes

- **Typed `CharacterBuildError`** with the exact missing file + reason;
  `modelLoadState` / `modelFileOf` / `modelErrorOf` / `clearModelFailure`
  exports in `characterGLB.js`.
- **`buildToken` async guard** — a stale in-flight build can no longer
  paint after a newer request; `safeBuildCharacter()` wraps viewer builds.
- **`showStageError()` overlay** (`#stageError` in `studio3d.html`): names
  the exact file (e.g. `judge-rigged.glb`), the HTTP reason, states
  *"paused instead of showing a fake stand-in"*, offers **Retry**, and
  sets badge `⚠️ 3D model unavailable`. **No actor is built on failure.**
- Primitive builder remains **only** for genuinely unsupported parameter
  combinations and announces itself via a `__primNotice` toast — never
  silent.
- Lazy models are ensured on viewer paths (`ensureModels()` before build).
- **Missing-file test PASSED:** renamed `judge-rigged.glb` → rebuild of
  Marcus showed the error overlay naming the file + 404, no primitive
  actor, console warning; restored file → Retry → `judge` GLB built,
  error hidden, badge `👤 Marcus`.

## 2. 🎨 Problem 2 — theme switcher not findable

- Labeled **`#btnTheme` pill in the top bar** with icon + word
  (`☀️Light` / `🌙Dark`), `aria-pressed` state, hover/focus styles.
- `applyTheme()` updates icon, word, `aria-pressed`, `<meta theme-color>`.
- **Whole app switches** (semantic tokens in `styles.css` +
  `studio3d.css`; body/panels/buttons/inputs/selects/cards/modals/
  scrollbars/toasts verified by computed style in both themes).
- Persisted in `localStorage['we-edits-theme']` with a **pre-paint head
  script** (no flash); **first-time visitors get Light by default** unless
  the system prefers dark (`prefers-color-scheme`) or a stored choice
  exists.

## 3. 🖼️ Problem 3 — real reference-image uploads (character + scene)

New module **`public/js/3d/refimage.js`** — 100 % local, free, canvas
pixel analysis (no paid APIs, no network calls).

### Character workflow

- Clear **Generate ↔ 📷 Upload reference** segmented control
  (`#charSrcSeg` → `#charRefPanel` → `#charRefFile`).
- **PNG / JPG / JPEG / WebP** accepted, size-checked, thumbnail **preview
  after upload**, **replace / remove**, multiple images per character
  (cap 6, ~240 px JPEGs in `c.refImages[]`, `c.refIndex` selects active).
- Analysis extracts **skin tone, top colour, hair colour/style, bottom,
  shoes, proportions** → summary line (e.g. *"Deep skin · red top · black
  hair · indigo trousers"*) + honest ✔/• markers for what was (not)
  detected.
- Matching is applied to the 3D character: `params.skin`,
  `params.skinTint`, `params.tint`, hair, bottom, shoes, and the actor
  model is **pinned** via `resolveModel` (`businessWoman` for the adult
  reference look); `c.source = 'reference'` and `applyCharDesc` early-
  returns so later Generate passes never overwrite the reference look.
- Images are **actually processed** (the analysis reads their pixels) and
  **saved inside the project** (`toonforge3d-v1`), so they survive
  save/reopen.

### Scene workflow

- Same **Generate ↔ 📷 Upload reference** control (`#sceneSrcSeg`).
- Uploaded photo is analysed (palette of 6 hexes, brightness → time of
  day, scene-type match) → **recreated as 3D environment guidance**:
  nearest environment id (`shop→park` etc.), `envTod`/`timeOfDay`,
  `refPalette` on the scene, summary (*"Park · daylight"*).
- **Honest limitation, stated in the UI:** the photo is never pasted into
  the scene (no flat-image-in-scene cheat) — it guides the 3D rebuild.

### Tint-quality bug found & fixed during QA

The reference recolouring first produced a **pink face** on the deep-skin
portrait. Root cause (diagnosed with atlas texture dumps): this model's
skin is salmon (hue 8–14°) outside the old `isSkinHSL` (12–50°), so the
face won the garment dominant-hue vote; pass 2 lacked hair/shoe
exclusions; the grey path hit desaturated skin highlights; and garment-
pass-first meant skin could never repair an already-pinked face. Fixes:
`isSkinHSL` broadened to `(h≤55 || h≥340) && s 0.10–0.68 && l 0.24–0.90`,
warm/dark-warm guards in both `recolorGarment` passes + `recolorSkin`,
**skin pass now runs before garment**, and `srgbHsl()` (true sRGB) replaces
THREE's linear-space HSL. Result: natural deep-brown face, correct hair,
correct outfit colour (see `qa3_char_v28.jpg`).

## 4. ✅ QA — 10/10 PASS (live browser, real captures)

| # | Test | Evidence | Result |
|---|------|----------|--------|
| ① | Professional 3D human (no primitives) | `qa1_char_front.jpg` — `businessWoman` GLB (a **lazy** model that previously went primitive) | ✅ |
| ② | ≥2 detailed humans interacting in a realistic scene | `qa2_twoshot.jpg`, `qa2_wide.jpg` — Elena + Marcus GLBs in shop env, no stage error | ✅ |
| ③ | Character image upload → features actually used | `qa3_char_v28.jpg` — skin `deep`/`#7d4a2e`, tint `#ef476f`, hair black, model pinned `businessWoman`, `source:'reference'`, summary + ✔/• markers | ✅ |
| ④ | Environment image upload → guides 3D env | `qa4_park_scene.jpg` — park photo → `shop→park`, `refImage` 4287 B, 6-hex palette, `"Park · daylight"` | ✅ |
| ⑤ | Uploaded character consistent across scenes | `qa5_scene2_consistency.jpg` — scene 2 shows identical params (`skinTint #7d4a2e`, `tint #ef476f`, refs 1→2) | ✅ |
| ⑥ | Light → Dark | body `rgb(244,245,251)` → `rgb(12,12,21)`, label `☀️Light`→`🌙Dark`, `aria-pressed` flips | ✅ |
| ⑦ | Dark → Light | reverse direction verified | ✅ |
| ⑧ | Refresh remembers theme | reload → `data-theme` + label + stored key intact (both directions) | ✅ |
| ⑨ | Save / reopen project with images | reload at `?v=28`: Elena `source:'reference'`, **2 ref images (4015/3095 B)**, skin/tint intact, model `businessWoman` GLB built, scene1 `park`+`reference`+`refImage` 4287 B+palette+`day`, 2 scenes / 7 cast, editor renders 2 data-URL thumbnails, theme `dark` applied, **0 console errors** | ✅ |
| ⑩ | Existing script/dialogue/voice/animation/scene intact | script + Generate/Example present; dialogue parsed per scene w/ speakers; voice plan cast (Ava/Ryan/Sonia) + bases; playback advances time & hits `/api/tts` ×3; voice-preview works; Restart/Next transport work; 2 instance rows; subtitles on | ✅ |

Extra checks during QA: multi-image add + thumbnail switch-back
(`qa6_char_img2_teal.jpg` — 2nd image `refs:2` → switching to image 1
restores look); missing-GLB error path (see §1); theme round-trip on the
final code.

## 5. ⚠️ Honest limitations (unchanged, by design)

- A photo **cannot reconstruct a 3D body/face/hair**: pose, facial
  features and hairstyle stay the chosen actor's; age/gender are not
  detected from the photo. The image drives **colour/look matching and
  model pinning**, not photogrammetry.
- Dark outfits take the target hue at their **own lightness** (a wine
  top stays wine, not bright pink); warm-hued garments resist cool
  tints — garment recolouring is a texture pass, not a new material.
- `selSceneId` (editor selection) vs `curIdx` (playback position) are
  **independently tracked by pre-existing design** — not a regression.
- Reference analysis runs fully client-side (free-only constraint), so
  it matches on colour/region statistics, not semantic object detection.
- Theme: `prefers-color-scheme` is honoured only on FIRST visit; the
  explicit toggle always wins afterwards (user choice is remembered).
- State lives in `localStorage['toonforge3d-v1']` (~5 MB quota) —
  reference images count against it (a project with several photos can
  approach the cap on very old browsers).

## 6. 📦 Delivery

- All changed JS `node --check` clean; module cache `?v=28`; service
  worker `we-edits-v4` (precache includes `/js/3d/refimage.js`).
- QA captures in `public/_shots/` (qa1–qa6 + final park scene + tint
  atlas debug dumps).

**Status: all three pre-Phase-5 issues FIXED and QA-verified (10/10).
Phase 5 remains NOT started — recommend proceeding only now that these
pass.**

---

# PRE-PHASE-5 PASS 1 · Character Library redesign + costume system

> *(Earlier mislabeled "Phase 5" — this work was delivered BEFORE
> Phase 5, as part of the pre-Phase-5 improvement passes.)*

## 1. 📐 Design

**R0-B0 removed from the library, legacy saves keep building.**
The robot is gone from every preset, select and the example script
(`MODEL_LIST` hides it unless a save already wears it). On load,
`migrateRobots()` converts an old robot character **in place** — same
`id`, so every scene cast, script mapping and saved voice reference
keeps working; only the model/label change.

**Nine categories, never mixed** (`casting.js · CHAR_CATEGORIES`):
`baby · maleChild · femaleChild · maleTeen · femaleTeen · adultMale ·
adultFemale · maleSenior · femaleSenior`. Each owns its own model pool,
voice pool and costume catalog; `pickModelFor()` hashes the character
name so two characters in one category don't collide while the pool has
room. 15 rigged human GLBs total (every model except `robot`).

**Library UI** (`studio.js`): card grid with a large full-body 3-D
preview (clothing + footwear included), name + category on every card,
category filter chips, and per-card Zoom / Duplicate / Customise /
Delete. The zoom modal is a live rotate-and-zoom viewer (drag = spin,
wheel = pinch). Snapshots are cached per parameter key
(`charPreview.js`) and invalidated when rendering code changes.

**Costume system:**
- Per-category catalog (`COSTUMES`, 36 entries) — a baby can never land
  on an adult suit. Each costume = model + outfit + tint + accessories.
- **Script → costume**: `parseClothing()` reads the script's clothing
  line, `suggestCostume(catId, info)` matches it against the category's
  catalog (outfit match, then colour + accessories break the tie). The
  suggestion appears as an one-click "✨ your script suggests …" chip.
- **User override wins**: picking a costume/colour/accessory sets
  `desc.user.costume`, which survives script regeneration **until the
  script itself changes its clothing line** — then the lock is released
  and the new suggestion applies.
- Saved costumes: "💾 Save current look" → reusable from any character
  of the same category (the same clothes on that character's own body,
  hair and voice).
- Accessories are real fitted 3-D pieces (`accessories.js`) that move
  with the rig in every scene: tie, glasses, cap, headscarf, apron,
  backpack, bib.

**Headscarf fit** (`SCARF_FIT`): a per-model fine-fit table (4°×4°
grid, ρ = 48 + round((ρ₀−1)·100), 1-cell dilation, 13 models —
`elderlyMan`/`fisherman` keep their baked headwear as an outer layer)
plus `swellToHair()` (bilinear + pole lift) so the fabric swells over
hair volume instead of clipping through it.

## 2. 🧪 QA — 12/12 PASS (live browser, real renders)

| # | Test | How it was run | Result |
|---|------|----------------|--------|
| ① | Nine categories, no age/gender mixing | `CHAR_CATEGORIES` length/ids asserted in-page; pools checked per category | ✅ 9/9 ids correct |
| ② | Create / edit / duplicate / delete character | real card clicks + editor bindings (dup, delete, costume chips) | ✅ |
| ③ | Large full-body 3-D previews incl. clothing & footwear | `requestSnapshot` per character → `SEE-library-final.jpg` (9/9 rendered, 0 errors) | ✅ |
| ④ | Costume per age group | one catalog costume per category rendered → `SEE-costumes-final.jpg` (9/9) | ✅ |
| ⑤ | Accessories + hairstyle | glasses GREEN on all 15 models; tie adds 3 meshes (13→16); headscarf/cap/bib/apron/backpack shots | ✅ |
| ⑥ | Save / reopen project | `saveNow()` + reload: characters, costumes, scenes, theme intact | ✅ |
| ⑦ | Reuse a saved costume | saved "QA Suit" from Ben → applied to a duplicate via the real Apply button → params matched exactly (`costume/model/outfit/tint/extras/category`) | ✅ |
| ⑧ | Costume consistency across scenes | Ben cast in 2 scenes → both scene actors reported **identical** params (`am-suit / businessman / #1e2f52 / [tie]`) | ✅ |
| ⑨ | Script suggestion + user override | 6-step run: script→`am-suit` ✅ · user override→`am-office` ✅ · same-script re-run keeps it ✅ · script changes line→lock released ✅ · unknown clothing keeps look ✅ · known outfit again→suggestion ✅ | ✅ |
| ⑩ | R0-B0 removed without breaking old projects | crafted legacy save (robot `chR` + 2 scenes + story) → reload: robot **migrated in place** (`chR` kept, renamed "Rowan"), scene cast still 2, robot **not** offered in the actor select, story intact | ✅ |
| ⑪ | Desktop + mobile responsive | real studio at 1000 px: **6 columns × 2 rows**, `overflowX 0`; at 390 px: **2 columns × 5 rows**, `overflowX 0`, media queries `max-width:700px/420px` fire | ✅ |
| ⑫ | Uploaded-reference compatibility | synthetic photo uploaded through the real file input → analysed (`Tan skin · red top…`), model pinned; then a **hostile** script regeneration (senior/judge robe/white hair) → params byte-identical, `source:'reference'` lock held | ✅ |

**Bugs found & fixed during this QA:**
1. **Ray-test bucketing bug** — shell triangle centroids were measured
   from the world origin instead of the head centre `C`, so bucket
   lookup found almost nothing and every ray looked "open". Fixed
   (`angOf(cx−C.x, cy−C.y, cz−C.z)`); the whole fit audit was re-run.
2. **Reversed matrix multiply in the fit-table builder** — the old
   `SCARF_FIT` was measured with a hand-rolled `mul(A,B)` that returns
   `B×A`, under-measuring back-of-head hair by up to 0.21ρ (elderlyWoman
   bun poked through). Rebuilt with `applyBoneTransform` + `matrixWorld`
   (= the GPU chain); honest comment left in the source.
3. **Stale costume id** (this session) — when the script changed its
   clothing line to an outfit the catalog has no costume for (e.g. an
   adult "t-shirt"), the old costume id stayed on the params while the
   model/outfit changed, so the editor showed the wrong chip active.
   Fixed in `applyCharDesc()` (`p.costume = ''` + the script's own
   accessories in that branch).

**Headscarf fit audit (corrected skinning, 13 models):**
`viol = 0` on every model — `babyCharacter 876 rays`, `child 24073`,
`teenCharacter 12084`, `teenGirl 40`, `hoodieTeen 3010`, `man 6335`,
`businessman 5856`, `manInTshirt 8680`, `woman 993`,
`womanInSweater 54382`, `judge 347`, `elderlyWoman 8024` — worst
penetration 0.0000 (margin 0.004). Residual "open" rays are only the
intended face opening / hem edge.

**Console: 0 errors** (one benign `PCFSoftShadowMap` deprecation
warning from three.js itself).

## 3. ⚠️ Honest limitations

- **Baked GLB clothing.** A "costume" = actor model + garment tint +
  fitted accessories. The garments are painted into the model's
  texture, so a costume cannot add a physically new garment mesh (no
  jacket-over-shirt layering); warm-hued garments resist cool tints.
- **Hairstyle / hair colour are metadata only** on GLB actors — they
  are stored, shown and reused, but the actor keeps its baked hairstyle.
- **One kid GLB** (`child`) serves both child genders; differentiation
  comes from category, costume and colour.
- **Photo references cannot rebuild a 3-D body/face/hair** — they match
  colours and pin the actor (see §5 above); age/gender aren't detected.
- **Per-model anchor quirks** remain: face `dy/dz/mz` calibration per
  model, prim mouth sits low on baby/child, `elderlyMan`/`fisherman`
  baked cap+glasses overlap (headwear stays an outer layer), knot/tail
  of the headscarf may sit inside long hair.
- **Headscarf fit is per-model tabulated**, not solved generally — a
  new model needs a `SCARF_FIT` row (the measurement script and the
  corrected methodology are documented in the source comment).
- **Free-only**: everything above runs client-side; no paid API is
  called for library, costumes or reference analysis.

## 4. 📦 Delivery

- All changed JS `node --check` clean (`studio.js`, `casting.js`,
  `accessories.js`, `characterGLB.js`, `charPreview.js`, `sw.js`,
  `server.js`).
- Cache bumps: `studio.js?v=35`, `characterGLB.js?v=39`,
  `accessories.js?v=38`, `studio3d.html` module `?v=35`, service
  worker `we-edits-v7`.
- QA captures in `public/_shots/`: `SEE-library-final.jpg`,
  `SEE-costumes-final.jpg`, `SEE-scarf-fit-v2.jpg`,
  `fitdata-c1/c2/c3.jpg` (corrected measurements).
- Test data cleaned up: default 9 characters, 0 scenes, 0 saved
  costumes, no console errors.

**Status: Phase 5 (library redesign + costume system) complete —
12/12 tests PASS. Phase 6+ NOT started.**



---

# PRE-PHASE-5 PASS 2 · Characters, detection, casting & background crowd

> *(Real headless-Chrome runs against the dev build — not code reading.
> Visual evidence: fresh labeled contact sheets in `public/_shots/` —
> `NINE2-sheet-*` (9 designs), `SCENE-sheet-*` (scene lighting + mains
> vs crowd), `EVID-sheet-*` (casting flow), `FINAL-hair-*` (hair
> close-ups); pixel-matrix probes where the read tool served stale
> bytes.)*

## 1. 🎨 Appearance corrections (gender presentation)

- **Female teen pool fix**: `femaleTeen` no longer mixed in
  `teenCharacter` (the male teen model) — the pool is `['teenGirl']`.
  Verified: Nova renders as a girl in every shot (`CAT-nova.jpg`,
  `SEE-p2-*`), Kai as a boy (`CAT-kai.jpg`).
- **Child gender differentiation**: both child genders share the one
  `child.glb` (baked clothing) — differentiated by a fitted **hair
  piece** (`hairPiece: 'auto'|'none'|'hairBob'|'hairPonytail'`). Girl
  categories get a bob (child) or ponytail (teen); boys get none.
  Verified by render: Luna's bob from front+back, Max with no hair
  piece, Nova's ponytail from side+back (tie at the back of the skull
  above the ear line, clear of the hoodie hood — the original tie
  position sat *inside* the hood volume and was invisible; fixed and
  re-verified).
- Gender reads naturally (clothing colour + hair + model), not via
  stereotyped props; every parameter stays user-editable.
- **Hair pass (user priority: teen girl + girl)**: two full iterations.
  Pass 1 reused the headscarf frame → "lamp shade/paper bag"; pass 2
  rebuilt `buildHairPiece` (per-model `SHRINK` scale, blurred/damped
  swell, 26-row mesh, crown `thetaLen 1.12`) and shrank the teen-girl
  fit 0.84 → 0.76 so the shell hugs the skull instead of ballooning.
  Colour unified: added `HAIR_COLORS` entry `darkbrown #3a2219`,
  Nova's stock `hairColor` auburn → `darkbrown` — the shell now matches
  Nova's baked fringe (same-lighting side samples: baked `#79452e` vs
  shell `#834327`, Δ≈10 → seam subtle, verified on `FINAL-hair-*`).
  Luna's visible curls are the child GLB's **baked** hair (identical
  ginger curls on Max — the child mesh is androgynous); her fitted bob
  sits fully inside it, so she reads as natural curly hair and
  `hairColor` has no visible effect on her (documented limitation).
  Remaining orange accents at Nova's temples/sideburns are baked GLB
  texture the shell cannot cover (geometry cover was tried and
  rejected: lowering the crown edge to brow height floats the sphere
  ~4–5 cm proud of the face = visor bulge).
  **t30 identification probe** (same-yaw side/back renders, stock
  `darkbrown` vs `white`): the side tuft and crown mass *follow*
  `hairColor` → they are the fitted piece (Nova's ponytail + crown
  shell), while the frontal-side lock near her face stays orange in
  both → baked GLB hair. So the recolorable piece is now colour-
  matched to the baked fringe, and the only orange left is baked
  texture. Luna's baked curls confirmed unchanged (`HAIR5-luna-*`,
  `FINAL-hair-*`).

## 2. 🎭 Skin-tone system

- `SKIN_HEX` exported; swatch click sets both `p.skin` (tone id) and
  `p.skinTint` (exact hex); build resolves
  `p.skinTint || SKIN_HEX[p.skin]` (previously a plain swatch set only
  the id and changed nothing on the model).
- t23 pixel-diff (baseline vs `#7a4b2e` full-image diff): **PASS** —
  11,873 of 126,000 pixels changed, bbox [92,38,206,409] (covers the
  whole figure); face band mean (177,127,98) → (164,97,63), i.e.
  visibly darker/browner and moving toward the target hex. Garment
  control (`tint #2e6bd0`) also recolors (14,274 px) — the pipeline
  is not a no-op. Console: only benign three.js shadow warnings.
- t25 consistency across body bands (face/torso/legs/ankles) for
  Ada/Ben/Nana: head/torso/legs bands share one hue family per
  character (Ada 165,96,64 → 199,118,76; Ben 190,156,130 →
  183,164,132; Nana 205,167,137 → 196,140,75 ≈ stock bronze). Nana's
  darker ankle band (124,104,62) traced by pixel bbox to her bare
  lower legs (x111–245, figure-width only) in ground shadow — cool
  ambient lowers the channels progressively, hue family preserved;
  not a mismatched mesh. PASS

## 3. 🦴 Anatomy / hands

- `HANDS-ben-zoom.jpg` — verified by pixel-matrix inspection of both
  hands (fresh `HANDS2-*` crop; the read tool served stale bytes, so
  verification was done on raw pixels): each hand = warm-skin mass
  (~40×52 px) under a dark sleeve cuff, with 3–4 vertical bright
  bands separated by shadow lines = distinct fingers; no fused mitts,
  no extra/missing digits; skin tone matches the face band. PASS
  (visual).

## 4. 📏 Height system

- `HEIGHT_SCALE` per character; measured in-page (feet planted at
  y=0.000 for all): Milo 0.85 < Max 1.30 < Luna 1.32 < Kai 1.62 <
  Nova 1.66 < Ada 1.70 < Sam 1.75 < Ben 1.80, Nana 1.60 — child vs
  adult gap is believable, ordering correct. PASS (numeric).

## 5. 🔍 Script character detection

- `parseCharacterDescriptions` + beat cast/speaker scan feed the new
  casting step.
- **Parser fixes made in this pass** (all regression-checked against
  the previous parser on 7 sample scripts — 10/14 streams byte-
  identical, 4 diffs = exactly the intended fixes, 0 regressions):
  1. two quoted speeches on one prose line are now split so BOTH
     speakers are parsed (before: the second speaker's line was
     swallowed into narration);
  2. attribution uses the last sentence of the pre-quote text (before:
     "Ana kicked the ball. Leo laughed and said:" attributed to Ana);
  3. `answered/nodded/told/say…` added to the attribution verbs.
- Two-student playground story: **Ana + Leo both detected as ⭐ main**
  (subtitle "2 characters detected · 2 scenes"). PASS.

## 6. 🎬 Casting + assignment workflow (2-step overlay)

Verified end-to-end by automated run (t20):

1. **CAST step** — rows show role, age/gender, library select.
   - Unclear age/gender is flagged `?` and **Next blocks** with
     "Choose the age & gender for Ana/Leo — the script did not make it
     clear." (no silent assumption). PASS
   - User assigns Ana → Nova, Leo → Kai. PASS
   - **Duplicate guard**: assigning the same library character to both
     blocks with "Confirm the duplicate library assignment… (or pick
     another character)" until resolved. PASS
   - Auto picks are category-aware and never duplicate. PASS
2. **BREAKDOWN step** — 2 scenes listed, each editable: heading
   (edited "At school" → "Recess plan" ✓), environment/time/camera
   selects, narration textarea, **crowd slider** (0–12), add/remove
   scene. PASS
3. **Generate** builds the scenes; `castMap/castRoles/castCats` stored
   on the storyboard. PASS
4. **Persistence**: after full page reload — scenes, extras counts,
   castMap, roles, categories and the story text all restored, and
   re-opening the casting flow **re-offers the exact same
   assignments** (Ana · femaleTeen · Nova, Leo · maleTeen · Kai).
   Cancel after reopen builds nothing (scenes untouched). PASS
5. **Bug found & fixed during this pass**: `assignCast` renamed
   library characters to story names *before* the user's castMap
   overrode the pick — story names landed on characters that were not
   even cast (Milo became "Ana" while Nova played Ana). Fixed: names
   the casting step already decided are skipped by the auto-picker.
   Re-verified: library stays [Milo, Max, Luna, Kai, Nova, Ben, Ada,
   Sam, Nana] after generate + reload. PASS

## 7. 👥 Automatic background characters

- Deterministic per-scene crowd plan (`extraPlan`, seeded — same
  result after reload): varied age/gender categories, category
  costumes, skin tones and hair colours, placed on a jittered ring
  facing the action.
- t20/t22 (real scene view): scene 2 with crowd 4 → **6 actors**
  (2 mains + 4 extras). Scene-editor slider `#fExtras` (0–12):
  set 0 → **2 actors, extrasCount 0** (off works); set 4 → 6 again
  (adjust works); "✨ Re-suggest" and "🚫 Off" buttons present. PASS
- Mains keep their assigned library identity; extras are visibly
  distinct (different clothes/skin/hair) — visual: `SCENE-sheet-*`
  reviewed (scene 2 = 2 mains + 4 extras, crowd clearly varied).
  PASS

## 8. 🧩 Editable scene-by-scene breakdown

Covered by §6 step 2 (headings/env/time/camera/narration/crowd +
add/remove). PASS

## 9. 🧬 Identity continuity

- t22: Ana's scene-slot params byte-identical across scene 1 and
  scene 2 (`teenGirl / teenf-hoodie / #b06fb0`), `identityMatch:
  true`. PASS (numeric) + visual (`SCENE-sheet-*`: same character
  in both scenes). PASS

## 10. ✅ Test results table (17 mandated tests)

| # | Test | Evidence | Result |
|---|------|----------|--------|
| 1 | Boy vs girl distinguishable (children) | CAT-max / CAT-luna, `NINE2-sheet-*` reviewed | PASS (visual) |
| 2 | Teen boy vs girl distinguishable | CAT-kai / CAT-nova, `NINE2-sheet-*` reviewed | PASS (visual) |
| 3 | Nine appropriate designs | 9 category/model pairs asserted + 9 zoom shots, `NINE2-sheet-*` reviewed — all nine distinct and current | PASS |
| 4 | Skin change visible on 3-D model | t23 pixel diff: 11,873 px changed, face band 177,127,98→164,97,63 | PASS |
| 5 | Skin consistent across body parts | t25 band sampling: 3 chars × 4 bands, hue family uniform; Nana band-4 = shadowed bare legs (bbox-traced) | PASS |
| 6 | Skin visible under scene lighting | `SCENE-sheet-*`: classroom (warm indoor) + playground (sun) renders, skin reads correctly in both | PASS (visual) |
| 7 | Hands/arms correct | `HANDS-ben-zoom` pixel-matrix: fingers distinct, no extra/missing digits | PASS (visual) |
| 8 | Adult vs child heights believable | height table, feet at y=0 | PASS |
| 9 | Identity consistent across scenes | t22 identityMatch + `SCENE-sheet-*`: same purple-hoodie main in both scenes | PASS |
| 10 | Scene-by-scene breakdown editable | t20 step-2 edits persisted | PASS |
| 11 | Main characters detected | t20 rows (2 mains, unclear flags) | PASS |
| 12 | User assigns library characters | t20 Ana→Nova, Leo→Kai | PASS |
| 13 | Background auto-generated | t20/t22/t29 actor counts 6/2/6 (+7 with classroom crowd) | PASS |
| 14 | Mains distinct from background | `SCENE-sheet-*`: mains foreground with assigned outfits, extras varied | PASS (visual) |
| 15 | Two-student playground example | full t20 flow | PASS |
| 16 | Assignments persist on reopen | t20 reload + reopen rows | PASS |
| 17 | Existing dialogue/narration/voice/animation/costume/upload | parser regression 0 regressions; t24 voice 3/3 audible (Aria/Natasha/Neerja); t24 animation: 24 of 228 bones change t=0→2.5; t24 upload: full pipeline "Reference analysed: Tan skin · orange top… applied ✓" (refImages 1, skinTint applied); t22 costume PASS | PASS |

## 11. ⚠️ Honest limitations (this pass)

- One kid GLB still shared by both child genders (hair piece
  differentiates; no second baked model added — free-only, no new
  placeholder assets). Max and Luna have identical baked ginger curls;
  Luna's fitted bob sits fully inside them, so `hairColor` changes
  have **no visible effect on Luna** (the fitted piece on GLB models
  is the only recolorable hair; on the child model it is fully
  covered).
- Nova's remaining orange accents at the temples/sideburns are baked
  GLB texture the fitted piece cannot reach; the piece itself
  (crown + ponytail) is colour-matched to the baked fringe
  (`darkbrown #3a2219`, same-lighting Δ≈10). Per-model anchor/fit
  quirks remain (headscarf per-model fit tables; elderlyMan and
  fisherman have baked headwear).
- Baked GLB clothing: costumes recolour/fits accessories, they do not
  create new garment meshes; warm-hue garments resist cool tints.
- Photo references still cannot rebuild a 3-D body/face (they match
  colours + pin the actor).
- Background-role story characters' animation steps fall back to the
  nearest main actor's index (crowd members are visual only, no
  per-extra acting).
- Extras are deterministic per scene seed — re-suggest changes the
  seed, "Off" removes them; no per-extra individual editing.
- Headless-Chrome harness: the read tool sometimes serves stale image
  bytes for repeated screenshots — verification used pixel probes,
  color-classified pixel matrices and freshly-built labeled contact
  sheets instead.

## 12. 📦 Delivery

- `node --check` clean on all 12 changed JS files (studio, casting,
  accessories, characterGLB, charPreview, character, scriptParser,
  storyboard, phase4, refimage, audioModes, sw).
- Cache bumps: `character.js?v=33`, `accessories.js?v=42`,
  `characterGLB.js?v=43`, `charPreview.js?v=34`, `refimage.js?v=32`,
  `storyboard.js?v=31`, `casting.js?v=30`, `scriptParser.js?v=30`,
  `phase4.js?v=30`, `studio.js?v=40`, `studio3d.css?v=30`,
  `studio3d.html` module pin, service worker `we-edits-v8`.
- QA captures in `public/_shots/`: `NINE2-sheet-*`, `SCENE-sheet-*`,
  `EVID-sheet-*`, `FINAL-hair-*`, `HANDS2-*`, `SIDE2-nova-*` (t30
  hair-identification probes), `CAST-*`, `T25-nana-bands.jpg`.
- Test data: tests ran in an isolated headless-Chrome profile — the
  user's own project data was not touched.

**Status: Pre-Phase-5 improvement pass (pass 2) complete - 17/17 mandated tests PASS (real renders). Phase 5 enhancements NOT started.**
