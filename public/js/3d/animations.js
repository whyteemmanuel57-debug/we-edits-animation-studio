/* ============================================================
   WE Edits Animation Studio · animations.js
   ------------------------------------------------------------
   10 reusable cartoon animations, all calculated with math
   from a single time value — so they are perfectly seekable
   (we can scrub or export any frame instantly) and cost
   almost nothing in memory.

   Usage each frame:
     applyExpression(rig, expr);        // face first
     applyAnimation(name, rig, t);      // then the body
   ============================================================ */

export const ANIMATION_LIST = [
  { id: 'idle',    label: '🧍 Idle' },
  { id: 'walk',    label: '🚶 Walk' },
  { id: 'run',     label: '🏃 Run' },
  { id: 'sit',     label: '🪑 Sit' },
  { id: 'wave',    label: '👋 Wave' },
  { id: 'talk',    label: '💬 Talk' },
  { id: 'laugh',   label: '😂 Laugh' },
  { id: 'cry',     label: '😢 Cry' },
  { id: 'point',   label: '👉 Point' },
  { id: 'dance',   label: '💃 Dance' },
  /* ---- Phase 3.5: storytelling motions for story-accurate scenes ---- */
  { id: 'look',     label: '👀 Look' },
  { id: 'turn',     label: '🔄 Turn' },
  { id: 'nod',      label: '✅ Nod' },
  { id: 'shrug',    label: '🤷 Shrug' },
  { id: 'listen',   label: '👂 Listen' },
  { id: 'gesture',  label: '🗣️ Gesture' },
  { id: 'pickup',   label: '🧎 Pick up' },
  { id: 'handover', label: '🎁 Hand over' },
  { id: 'surprise', label: '😲 Surprise' },
  { id: 'standup',  label: '🧍 Stand up' },
  { id: 'sitdown',  label: '🪑 Sit down' }
];

/* one-shot motions play once over their duration, then HOLD the
   final pose (so a timeline step like "picks up the bag" stays
   readable until the next step starts). */
export const ONE_SHOT = new Set(['turn', 'pickup', 'handover', 'surprise', 'standup', 'sitdown']);
const HOLD = { turn: 1.2, pickup: 2.2, handover: 1.8, surprise: 1.6, standup: 1.4, sitdown: 1.4 };

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, k) => a + (b - a) * k;

/* deterministic blink: quick close every ~2.4 s */
function blinkFactor(t, seed = 0) {
  const ph = ((t + seed) % 2.4) / 2.4;
  return ph < 0.05 ? 1 - Math.sin((ph / 0.05) * Math.PI) : 0; // 0 = open, 1 = closed
}
function applyBlink(rig, t, seed) {
  const lid = blinkFactor(t, seed);
  if (lid <= 0.01) return;
  if (rig.lidUL) {
    /* real eyelids: upper lid sweeps from its expression rest angle down
       to 1.75 rad (fully shut); the lower lid rises to meet it.
       Falls back to the old eye-squash only for rigs without lids. */
    const rest = rig._lidRestU != null ? rig._lidRestU : -0.47;
    const u = lerp(rest, 1.75, lid);
    rig.lidUL.rotation.x = u;
    rig.lidUR.rotation.x = u;
    rig.lidLL.rotation.x = 0.5 * lid;
    rig.lidLR.rotation.x = 0.5 * lid;
  } else {
    rig.eyeL.scale.y *= (1 - 0.92 * lid);
    rig.eyeR.scale.y *= (1 - 0.92 * lid);
  }
}

/* reset every animated joint to rest pose (positions included) */
function reset(rig) {
  rig.hips.position.y = rig.base.hipsY;
  rig.hips.position.x = 0;
  rig.hips.rotation.set(0, 0, 0);
  rig.spine.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.shL.rotation.set(0, 0, 0);
  rig.shR.rotation.set(0, 0, 0);
  rig.elL.rotation.set(0, 0, 0);
  rig.elR.rotation.set(0, 0, 0);
  rig.hipL.rotation.set(0, 0, 0);
  rig.hipR.rotation.set(0, 0, 0);
  rig.knL.rotation.set(0, 0, 0);
  rig.knR.rotation.set(0, 0, 0);
}

/* ============================================================ */
export function applyAnimation(name, rig, t) {
  if (!rig) return;
  reset(rig);
  /* one-shot motions hold their final pose after the duration */
  if (HOLD[name] != null) t = Math.min(Math.max(0, t), HOLD[name]);

  switch (name) {

    /* ---------------- IDLE ---------------- */
    case 'idle': {
      const w = (t * TAU) / 4;
      rig.hips.position.y += Math.sin(w) * 0.012;
      rig.spine.rotation.x = 0.02 * Math.sin(w * 0.5);
      rig.shL.rotation.x = 0.06 * Math.sin(w);
      rig.shR.rotation.x = -0.06 * Math.sin(w);
      rig.elL.rotation.x = -0.12;
      rig.elR.rotation.x = -0.12;
      rig.head.rotation.y = 0.09 * Math.sin(w * 0.5);
      rig.head.rotation.x = 0.025 * Math.sin(w);
      applyBlink(rig, t, 0);
      break;
    }

    /* ---------------- WALK ---------------- */
    case 'walk': {
      const w = (t * TAU) / 1.05;
      const s = Math.sin(w), c = Math.cos(w);
      rig.hipL.rotation.x = 0.62 * s;
      rig.hipR.rotation.x = -0.62 * s;
      rig.knL.rotation.x = 0.75 * clamp01(-s);   // knee bends when leg is behind
      rig.knR.rotation.x = 0.75 * clamp01(s);
      rig.shL.rotation.x = -0.52 * s;
      rig.shR.rotation.x = 0.52 * s;
      rig.elL.rotation.x = -0.25 - 0.1 * Math.abs(s);
      rig.elR.rotation.x = -0.25 - 0.1 * Math.abs(s);
      rig.hips.position.y += Math.abs(Math.sin(w)) * 0.03;
      rig.spine.rotation.x = 0.07;
      rig.head.rotation.x = -0.03;
      applyBlink(rig, t, 0.7);
      break;
    }

    /* ---------------- RUN ---------------- */
    case 'run': {
      const w = (t * TAU) / 0.6;
      const s = Math.sin(w);
      rig.hipL.rotation.x = 0.95 * s;
      rig.hipR.rotation.x = -0.95 * s;
      rig.knL.rotation.x = 1.35 * clamp01(-s);
      rig.knR.rotation.x = 1.35 * clamp01(s);
      rig.shL.rotation.x = -0.95 * s - 0.35;
      rig.shR.rotation.x = 0.95 * s - 0.35;
      rig.elL.rotation.x = -1.5;
      rig.elR.rotation.x = -1.5;
      rig.hips.position.y += Math.abs(Math.sin(w)) * 0.05;
      rig.spine.rotation.x = 0.28;
      rig.head.rotation.x = -0.1;
      applyBlink(rig, t, 1.4);
      break;
    }

    /* ---------------- SIT ---------------- */
    case 'sit': {
      const br = Math.sin(t * 2.2); // breathing
      /* Phase 3.5: thighs angle down-forward (±1.05) so the feet rest
         ON THE FLOOR instead of dangling — butt stays at the tested
         Phase-3 height (base − 0.195) so seats keep lining up. */
      rig.hipL.rotation.x = -1.05;
      rig.hipR.rotation.x = -1.05;
      rig.knL.rotation.x = 1.05;
      rig.knR.rotation.x = 1.05;
      rig.hips.position.y = rig.base.hipsY - 0.195;   // sitting height (Phase 3 hip height)
      rig.spine.rotation.x = -0.06 + br * 0.02;
      rig.shL.rotation.x = -0.3;
      rig.shR.rotation.x = -0.3;
      rig.elL.rotation.x = -0.75;
      rig.elR.rotation.x = -0.75;
      rig.head.rotation.x = 0.05 + br * 0.02;
      applyBlink(rig, t, 2.1);
      break;
    }

    /* ---------------- WAVE ---------------- */
    case 'wave': {
      const w = (t * TAU) / 1.6;
      rig.shR.rotation.z = -2.3;               // right arm up
      rig.elR.rotation.z = -0.15 + 0.55 * Math.sin(w * 2); // hand waving
      rig.head.rotation.z = 0.07 * Math.sin(w);
      rig.head.rotation.y = -0.12;
      rig.shL.rotation.x = 0.05;
      rig.elL.rotation.x = -0.15;
      rig.spine.rotation.y = -0.06;
      rig.hips.position.y += Math.sin(w) * 0.01;
      applyBlink(rig, t, 0.3);
      break;
    }

    /* ---------------- TALK ---------------- */
    case 'talk': {
      const w = (t * TAU) / 2.4;
      rig.shL.rotation.x = -0.5 + 0.28 * Math.sin(w * 1.6);
      rig.elL.rotation.x = -0.85 + 0.3 * Math.sin(w * 2.1);
      rig.shR.rotation.x = -0.42 + 0.26 * Math.sin(w * 1.6 + 2.1);
      rig.elR.rotation.x = -0.8 + 0.3 * Math.sin(w * 1.9 + 1);
      rig.head.rotation.x = 0.06 * Math.sin(w * 1.2);
      rig.head.rotation.y = 0.11 * Math.sin(w * 0.8);
      rig.spine.rotation.y = 0.04 * Math.sin(w * 0.8);
      rig.hips.position.y += Math.sin(w * 2) * 0.008;
      /* fake lip-sync */
      rig.mouthOpen.scale.y = 0.35 + 0.5 * Math.abs(Math.sin(t * 9));
      rig.mouthLine.visible = false;
      applyBlink(rig, t, 1.1);
      break;
    }

    /* ---------------- LAUGH ---------------- */
    case 'laugh': {
      const w = (t * TAU) / 0.9;
      rig.spine.rotation.x = 0.1 + 0.09 * Math.abs(Math.sin(w * 2));
      rig.head.rotation.x = -0.16 + 0.1 * Math.sin(w * 2);
      rig.shL.rotation.x = -0.45;
      rig.shR.rotation.x = -0.45;
      rig.elL.rotation.x = -1.1;
      rig.elR.rotation.x = -1.1;
      rig.hips.position.y += Math.abs(Math.sin(w * 2)) * 0.025;
      rig.mouthOpen.scale.set(0.9, 0.85, 0.4);
      rig.mouthLine.visible = false;
      rig.eyeL.scale.y *= 0.35;   // squinting
      rig.eyeR.scale.y *= 0.35;
      rig.browL.position.y += 0.012;
      rig.browR.position.y += 0.012;
      applyBlink(rig, t, 3);
      break;
    }

    /* ---------------- CRY ---------------- */
    case 'cry': {
      const w = (t * TAU) / 1.2;
      const shake = Math.sin(w * 5);
      rig.hips.position.x = shake * 0.012;
      rig.spine.rotation.x = 0.22;
      rig.head.rotation.x = 0.18 + shake * 0.03;
      rig.shL.rotation.z = 1.55;  // hands up to the face
      rig.shR.rotation.z = -1.55;
      rig.shL.rotation.x = -0.5;
      rig.shR.rotation.x = -0.5;
      rig.elL.rotation.z = -1.5;
      rig.elR.rotation.z = 1.5;
      rig.mouthOpen.scale.y = 0.28 + 0.14 * Math.abs(Math.sin(w * 3));
      rig.mouthLine.visible = false;
      rig.browL.rotation.z = -0.5;
      rig.browR.rotation.z = 0.5;
      rig.browL.position.y += 0.015;
      rig.browR.position.y += 0.015;
      rig.eyeL.scale.y *= 0.5;
      rig.eyeR.scale.y *= 0.5;
      break;
    }

    /* ---------------- POINT ---------------- */
    case 'point': {
      const w = (t * TAU) / 2.8;
      rig.shR.rotation.x = -1.52;   // arm straight forward
      rig.elR.rotation.x = -0.05;
      rig.shR.rotation.z = -0.12;
      rig.spine.rotation.y = 0.16;
      rig.head.rotation.y = 0.24;
      rig.head.rotation.x = -0.04 + 0.03 * Math.sin(w);
      rig.shL.rotation.x = 0.06;
      rig.elL.rotation.x = -0.18;
      rig.hips.position.y += Math.sin(w) * 0.01;
      applyBlink(rig, t, 1.9);
      break;
    }

    /* ---------------- DANCE ---------------- */
    case 'dance': {
      const w = (t * TAU) / 0.85;
      const s = Math.sin(w), c = Math.cos(w);
      rig.hips.rotation.z = 0.16 * s;
      rig.hips.position.y += Math.abs(s) * 0.055;
      rig.spine.rotation.y = 0.14 * c;
      rig.spine.rotation.z = -0.08 * s;
      rig.shL.rotation.z = 1.25 + 0.45 * Math.sin(w * 2);
      rig.shR.rotation.z = -1.25 - 0.45 * Math.sin(w * 2 + Math.PI);
      rig.elL.rotation.z = -0.5;
      rig.elR.rotation.z = 0.5;
      rig.hipL.rotation.x = 0.32 * s;
      rig.hipR.rotation.x = -0.32 * s;
      rig.knL.rotation.x = 0.3 * clamp01(-s);
      rig.knR.rotation.x = 0.3 * clamp01(s);
      rig.head.rotation.z = 0.13 * s;
      rig.head.rotation.y = 0.12 * c;
      rig.mouthOpen.scale.set(0.7, 0.5, 0.4);
      rig.mouthLine.visible = false;
      applyBlink(rig, t, 2.6);
      break;
    }

    /* ---------------- LOOK (turn the head, scan around) ---------------- */
    case 'look': {
      const w = (t * TAU) / 3.2;
      const s = Math.sin(w);
      rig.head.rotation.y = 0.55 * s;
      rig.head.rotation.x = -0.05 + 0.06 * Math.sin(w * 0.5);
      rig.spine.rotation.y = 0.14 * s;
      rig.shL.rotation.x = 0.05;
      rig.shR.rotation.x = 0.05;
      rig.elL.rotation.x = -0.15;
      rig.elR.rotation.x = -0.15;
      rig.hips.position.y += Math.sin(w * 0.5) * 0.008;
      applyBlink(rig, t, 0.4);
      break;
    }

    /* ---------------- TURN (shuffle-turn in place) ---------------- */
    case 'turn': {
      const p = clamp01(t / 1.1);
      const e = smooth(p);
      const ang = e * Math.PI * 1.9;             /* ~about-face */
      rig.hips.rotation.y = ang * 0.45;
      rig.spine.rotation.y = ang * 0.35;
      rig.head.rotation.y = ang * 0.2 - 0.22 * Math.sin(p * Math.PI);
      /* little shuffle steps while turning */
      const sh = Math.sin(p * Math.PI * 3) * (1 - p);
      rig.hipL.rotation.x = 0.3 * sh;
      rig.hipR.rotation.x = -0.3 * sh;
      rig.knL.rotation.x = 0.35 * Math.abs(sh);
      rig.knR.rotation.x = 0.35 * Math.abs(sh);
      rig.hips.position.y += Math.abs(sh) * 0.02;
      rig.shL.rotation.x = -0.14 * sh;
      rig.shR.rotation.x = 0.14 * sh;
      applyBlink(rig, t, 1.6);
      break;
    }

    /* ---------------- NOD (yes / agreement) ---------------- */
    case 'nod': {
      const D = 1.6;
      const p = (t % D) / D;
      const amp = smooth(Math.min(1, t / 0.45));           /* ease in */
      const k = Math.sin(p * Math.PI * 2) * amp;
      rig.head.rotation.x = 0.24 * k;
      rig.spine.rotation.x = 0.05 * k;
      rig.shL.rotation.x = -0.08;
      rig.shR.rotation.x = -0.08;
      rig.elL.rotation.x = -0.2;
      rig.elR.rotation.x = -0.2;
      applyBlink(rig, t, 2.2);
      break;
    }

    /* ---------------- SHRUG (question / don't know) ---------------- */
    case 'shrug': {
      const w = (t * TAU) / 2.6;
      const up = 0.65 + 0.35 * Math.sin(w);                /* shoulders stay up */
      rig.shL.rotation.z = 0.5 * up;
      rig.shR.rotation.z = -0.5 * up;
      rig.elL.rotation.z = -0.3;
      rig.elR.rotation.z = 0.3;
      rig.elL.rotation.x = -1.0;                           /* forearms out, palms up */
      rig.elR.rotation.x = -1.0;
      rig.head.rotation.z = 0.08 * Math.sin(w);
      rig.head.rotation.x = -0.06;
      rig.spine.rotation.x = -0.05;
      rig.mouthOpen.scale.set(0.7, 0.16, 0.4);             /* flat "hmm" mouth */
      rig.browL.position.y += 0.02;
      rig.browR.position.y += 0.02;
      applyBlink(rig, t, 0.9);
      break;
    }

    /* ---------------- LISTEN (attentive, head tilted) ---------------- */
    case 'listen': {
      const w = (t * TAU) / 3.4;
      rig.head.rotation.z = 0.1 + 0.04 * Math.sin(w);
      rig.head.rotation.x = -0.02 + 0.05 * Math.max(0, Math.sin(w * 2)); /* small nods */
      rig.head.rotation.y = 0.12 * Math.sin(w * 0.5);
      rig.spine.rotation.x = 0.03;
      rig.shL.rotation.x = -0.05;
      rig.shR.rotation.x = -0.05;
      rig.elL.rotation.x = -0.18;
      rig.elR.rotation.x = -0.18;
      rig.hips.position.y += Math.sin(w) * 0.008;
      applyBlink(rig, t, 1.7);
      break;
    }

    /* ---------------- GESTURE (explaining while speaking) ---------------- */
    case 'gesture': {
      const w = (t * TAU) / 2.2;
      rig.shL.rotation.x = -0.75 + 0.3 * Math.sin(w);
      rig.elL.rotation.x = -1.0 + 0.35 * Math.cos(w);
      rig.shR.rotation.x = -0.6 + 0.32 * Math.sin(w + 1.4);
      rig.elR.rotation.x = -0.95 + 0.35 * Math.cos(w + 1.4);
      rig.shL.rotation.z = 0.15;
      rig.shR.rotation.z = -0.15;
      rig.spine.rotation.y = 0.07 * Math.sin(w * 0.8);
      rig.head.rotation.y = 0.1 * Math.sin(w * 0.8);
      rig.head.rotation.x = 0.05 * Math.sin(w * 1.3);
      rig.hips.position.y += Math.sin(w * 2) * 0.01;
      rig.mouthOpen.scale.y = 0.3 + 0.4 * Math.abs(Math.sin(t * 7.5));
      rig.mouthLine.visible = false;
      applyBlink(rig, t, 2.8);
      break;
    }

    /* ---------------- PICK UP (one-shot: bend → grab → rise) ---------------- */
    case 'pickup': {
      const p = clamp01(t / HOLD.pickup);
      const bend = p < 0.4 ? smooth(p / 0.4)
                 : p < 0.55 ? 1
                 : 1 - smooth((p - 0.55) / 0.45);
      const hold = p > 0.5 ? smooth((p - 0.5) / 0.3) : 0;  /* object at chest */
      rig.hips.position.y = rig.base.hipsY - 0.34 * bend;
      rig.spine.rotation.x = 0.85 * bend;
      rig.head.rotation.x = 0.3 * bend - 0.12 * hold;
      rig.hipL.rotation.x = -0.55 * bend;
      rig.hipR.rotation.x = -0.55 * bend;
      rig.knL.rotation.x = 1.0 * bend;
      rig.knR.rotation.x = 1.0 * bend;
      /* right arm: hangs to the floor while bending, folds to the chest after */
      rig.shR.rotation.x = lerp(-0.15 - 0.35 * bend, -1.0, hold);
      rig.elR.rotation.x = lerp(-0.1, -1.5, hold);
      rig.shR.rotation.z = -0.08;
      /* left arm counterbalances */
      rig.shL.rotation.x = 0.28 * bend - 0.1 * hold;
      rig.elL.rotation.x = -0.2 - 0.25 * hold;
      rig.hips.position.y += Math.sin(t * 2.4) * 0.008;
      applyBlink(rig, t, 1.3);
      break;
    }

    /* ---------------- HAND OVER (one-shot: extend → release → retract) ---------------- */
    case 'handover': {
      const p = clamp01(t / HOLD.handover);
      const ext = p < 0.45 ? smooth(p / 0.45)
                : p < 0.7 ? 1
                : 1 - smooth((p - 0.7) / 0.3);
      rig.shR.rotation.x = -0.35 - 1.15 * ext;
      rig.elR.rotation.x = -0.25 - 0.55 * ext;
      rig.shR.rotation.z = -0.1;
      rig.spine.rotation.y = 0.14 * ext;
      rig.head.rotation.y = 0.2 * ext;
      rig.head.rotation.x = -0.03;
      rig.shL.rotation.x = 0.05;
      rig.elL.rotation.x = -0.15;
      rig.hips.position.y += Math.sin(t * 2.4) * 0.008;
      applyBlink(rig, t, 1.2);
      break;
    }

    /* ---------------- SURPRISE (one-shot gasp reaction) ---------------- */
    case 'surprise': {
      const p = clamp01(t / HOLD.surprise);
      const shock = p < 0.22 ? smooth(p / 0.22)
                  : 1 - smooth((p - 0.22) / 0.78) * 0.55;   /* recoil then settle */
      rig.hips.position.y = rig.base.hipsY + 0.06 * shock;
      rig.hips.position.x = Math.sin(p * Math.PI) * 0.03;   /* tiny backward hop */
      rig.spine.rotation.x = -0.3 * shock;
      rig.head.rotation.x = -0.25 * shock;
      rig.shL.rotation.z = 1.15 * shock;
      rig.shR.rotation.z = -1.15 * shock;
      rig.elL.rotation.z = -1.15 * shock;
      rig.elR.rotation.z = 1.15 * shock;
      rig.shL.rotation.x = -0.35 * shock;
      rig.shR.rotation.x = -0.35 * shock;
      rig.mouthOpen.scale.set(0.75, 0.05 + 0.7 * shock, 0.45);
      rig.mouthLine.visible = shock < 0.3;
      rig.browL.position.y += 0.03 * shock;
      rig.browR.position.y += 0.03 * shock;
      rig.eyeL.scale.y *= 1 + 0.3 * shock;                 /* eyes go wide */
      rig.eyeR.scale.y *= 1 + 0.3 * shock;
      break;
    }

    /* ---------------- STAND UP (one-shot: seated → standing) ---------------- */
    case 'standup': {
      const e = smooth(clamp01(t / HOLD.standup));
      const rise = Math.sin(e * Math.PI);                  /* lean while rising */
      rig.hips.position.y = rig.base.hipsY - 0.195 * (1 - e);
      rig.hipL.rotation.x = -1.05 * (1 - e);
      rig.hipR.rotation.x = -1.05 * (1 - e);
      rig.knL.rotation.x = 1.05 * (1 - e);
      rig.knR.rotation.x = 1.05 * (1 - e);
      rig.spine.rotation.x = -0.06 * (1 - e) + 0.3 * rise;
      rig.shL.rotation.x = -0.3 * (1 - e) + 0.35 * rise;
      rig.shR.rotation.x = -0.3 * (1 - e) + 0.35 * rise;
      rig.elL.rotation.x = -0.75 * (1 - e) - 0.2;
      rig.elR.rotation.x = -0.75 * (1 - e) - 0.2;
      rig.head.rotation.x = 0.05 * (1 - e) - 0.15 * rise;
      applyBlink(rig, t, 2.4);
      break;
    }

    /* ---------------- SIT DOWN (one-shot: standing → seated) ---------------- */
    case 'sitdown': {
      const e = smooth(clamp01(t / HOLD.sitdown));
      const settle = Math.sin(e * Math.PI);
      rig.hips.position.y = rig.base.hipsY - 0.195 * e;
      rig.hipL.rotation.x = -1.05 * e;
      rig.hipR.rotation.x = -1.05 * e;
      rig.knL.rotation.x = 1.05 * e;
      rig.knR.rotation.x = 1.05 * e;
      rig.spine.rotation.x = -0.06 * e + 0.22 * settle;
      rig.shL.rotation.x = -0.3 * e - 0.15 * settle;
      rig.shR.rotation.x = -0.3 * e - 0.15 * settle;
      rig.elL.rotation.x = -0.75 * e - 0.15;
      rig.elR.rotation.x = -0.75 * e - 0.15;
      rig.head.rotation.x = 0.05 * e - 0.1 * settle;
      applyBlink(rig, t, 0.6);
      break;
    }

    /* ---------------- default: idle ---------------- */
    default:
      applyAnimation('idle', rig, t);
  }
}

/* ============================================================
   Phase 3.5 · POSE BLENDING
   ------------------------------------------------------------
   Cross-fades between two animations so a timeline step change
   (walk → sit down → pick up …) never snaps. Cost: one extra
   pose capture per blend, a handful of lerps — negligible.
   ============================================================ */
const POSE_JOINTS = ['hips', 'spine', 'head', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR',
  /* eyelids blend too, so a blink mid-crossfade doesn't snap */
  'lidUL', 'lidUR', 'lidLL', 'lidLR'];

function snapPose(rig) {
  const p = { j: {}, mouth: [1, 1, 1], mouthVis: true, eyeL: 1, eyeR: 1 };
  for (const j of POSE_JOINTS) {
    const o = rig[j];
    if (!o) continue; /* older rigs may lack lids */
    p.j[j] = [o.position.x, o.position.y, o.position.z,
              o.rotation.x, o.rotation.y, o.rotation.z];
  }
  p.mouth = [rig.mouthOpen.scale.x, rig.mouthOpen.scale.y, rig.mouthOpen.scale.z];
  p.mouthVis = rig.mouthLine.visible;
  p.eyeL = rig.eyeL.scale.y;
  p.eyeR = rig.eyeR.scale.y;
  return p;
}

/**
 * Apply a mix of two animations (k = 0 → a, k = 1 → b).
 * Both are evaluated at their own time values, so a walk cycle
 * keeps striding while it fades into a sit-down.
 */
export function blendAnimation(a, b, rig, ta, tb, k) {
  if (!rig) return;
  k = clamp01(k);
  if (k <= 0.001) return applyAnimation(a, rig, ta);
  if (k >= 0.999) return applyAnimation(b, rig, tb);
  applyAnimation(a, rig, ta);
  const pa = snapPose(rig);
  applyAnimation(b, rig, tb);
  const pb = snapPose(rig);
  for (const j of POSE_JOINTS) {
    const A = pa.j[j], B = pb.j[j], o = rig[j];
    if (!A || !B || !o) continue;
    o.position.set(lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k));
    o.rotation.set(lerp(A[3], B[3], k), lerp(A[4], B[4], k), lerp(A[5], B[5], k));
  }
  rig.mouthOpen.scale.set(lerp(pa.mouth[0], pb.mouth[0], k),
                          lerp(pa.mouth[1], pb.mouth[1], k),
                          lerp(pa.mouth[2], pb.mouth[2], k));
  rig.mouthLine.visible = k < 0.5 ? pa.mouthVis : pb.mouthVis;
  rig.eyeL.scale.y = lerp(pa.eyeL, pb.eyeL, k);
  rig.eyeR.scale.y = lerp(pa.eyeR, pb.eyeR, k);
}

/* which animations make the mouth move (used by lip-sync hints) */
export const TALKY = new Set(['talk', 'laugh', 'cry', 'dance', 'gesture']);
