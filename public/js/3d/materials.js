/* ============================================================
   WE Edits Animation Studio · materials.js
   ------------------------------------------------------------
   The shared stylized-PBR material factory.

   Phase 2 used flat MeshToonMaterial (no gradients, no
   reflections) which read as "flat 2D". Phase 3 upgrades every
   surface to MeshStandardMaterial so that:
   - image-based lighting (IBL) gives soft, rounded volume
   - roughness/metalness give real material contrast
     (skin ≠ cloth ≠ hair ≠ chrome)
   - shadows shade smoothly instead of in hard bands

   makeMat(hex, kind) → THREE.MeshStandardMaterial
   Kinds: skin | cloth | hair | shoe | metal | eye | glow | dark | prop
   ============================================================ */
import * as THREE from 'three';

export function makeMat(hex, kind = 'prop') {
  const color = new THREE.Color(hex);
  switch (kind) {
    case 'skin':
      /* soft, slightly waxy — classic stylized-film skin */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.66, metalness: 0.0, envMapIntensity: 0.35
      });
    case 'cloth':
      /* matte fabric that eats light */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.93, metalness: 0.0, envMapIntensity: 0.22
      });
    case 'hair':
      /* anisotropic-ish sheen faked with lower roughness */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.42, metalness: 0.04, envMapIntensity: 0.6
      });
    case 'shoe':
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.5, metalness: 0.06, envMapIntensity: 0.5
      });
    case 'metal':
      /* robots & appliances — real reflections from the IBL */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.27, metalness: 0.88, envMapIntensity: 1.0
      });
    case 'eye':
      /* wet, glossy eyeball */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.15, metalness: 0.0, envMapIntensity: 1.0
      });
    case 'glow':
      /* self-lit surfaces: lamp shades, screens, robot pupils, eye glints */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.5, emissive: color.clone(),
        emissiveIntensity: 0.85, envMapIntensity: 0.15
      });
    case 'dark':
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.4
      });
    case 'floor':
      /* gently reflective ground — catches the environment light */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.5, metalness: 0.04, envMapIntensity: 0.5
      });
    default: /* 'prop' — environment furniture */
      return new THREE.MeshStandardMaterial({
        color, roughness: 0.8, metalness: 0.02, envMapIntensity: 0.3
      });
  }
}
