# Visuals audit — before Step 1 (live main, 2026-12-11)

Checked live at https://sindh-shadows-of-the-indus.vercel.app (browser inspection,
03:29 PKT). No black screen; the game loads and plays.

## What looks unrealistic

1. **Characters are blocky primitives**: Zubair is cylinders/spheres — green robe,
   gold torus turban, stub arms, no face, hands, fingers or cloth folds.
   Townspeople are the same primitives; no readable faces or clothing.
2. **Flat-shaded, textureless world**: solid-colour buildings, sand and sea;
   almost no surface detail, wear, or material variation.
3. **Palms are cones/umbrellas** on straight trunks (improved once to fronds,
   still stylised).
4. **Sky is a flat pale-blue gradient** with no clouds, sun disc visible only
   as a sphere, no HDRI lighting.
5. **Sea is a flat teal plane** with painted stripes; no reflections, foam
   (shore foam added), or waves.
6. **Harbour architecture is boxy** — flat roofs, few windows, no arches,
   carving, or period detailing.
7. **Lighting is one directional light + ambient**: no ambient occlusion,
   no bloom, no filmic tone mapping, soft shadows only.
8. **No LOD / streaming / compression**: everything is procedural in one
   0.55 MB JS bundle (fast, but that is why it looks simple).

## Step 1 changes (branch `visuals-step1-zubair`)

- Zubair replaced by a rigged MakeHuman/MPFB GLB (Ara 3D Gen, CC0):
  thobe, keffiyeh, waist sash, sandals, sword; Idle/Walk/Run/Jump/Sword
  idle/Sword slash/Sword block/Crouch idle with crossfade blending.
  Optimised 19.8 MB → 4.73 MB (Meshopt, 512 px textures).
- HDRI sky: Poly Haven "Autumn Field (Pure Sky)", CC0, 1K HDR (1.09 MB),
  used for background + environment lighting.
- Service worker: network-first for HTML, fresh cache version every build.
- Pause menu: Resume button that returns to the paused moment.
- First load: 6.3 MB dist (0.68 MB JS gzip ~182 KB + 4.73 MB Zubair GLB +
  1.09 MB HDRI + icons/HTML).

## Step 1 fix (branch `visuals-step1-zubair`, same branch, not merged)

Two defects the owner spotted in the Step 1 preview, fixed and verified in
a local headless-browser build of the exact pushed output:

1. **Sword invisible**: the sword was attached to `RightHand` with
   `rotation.x = PI/2.4`, which turned the blade sideways — on screen only
   the gold guard showed and the blade was a thin edge-on line. Fixed by
   attaching to the GLB's own `WeaponR` socket (child of `RightHand`) with
   the blade along the socket's local +Z (grip behind the guard, blade out
   past it, pointed tip). Verified numerically from the real animation
   data (three.js AnimationMixer sampling the GLB): in Idle the blade
   points 95% straight down from the fist; in Sword idle (guard) it
   points down-forward (down 0.84 / forward 0.54) with the hand raised —
   a low guard, clearly visible in screenshots of both poses. Blade
   shortened to 0.75 m so the tip stays just above the ground in Idle.
   (Note for screenshot readers: the thin horizontal silver blade in the
   guard-pose shot is a *bandit's* procedural sword, not Zubair's —
   bandits carry the old procedural sword; Zubair's is the wide grey-blue
   blade with the gold guard.)
2. **Flat sky**: "Autumn Field (Pure Sky)" is itself a pale, nearly
   cloudless sky, and `updateSky` was also capping `backgroundIntensity`
   at ~0.55 at load. Replaced with Poly Haven "Kloofendal 48d Partly
   Cloudy (Pure Sky)" (Greg Zaal / Jarod Guest, CC0, 1K HDR, 1.44 MB),
   brightened the HDRI intensity curve in `updateSky`
   (`backgroundIntensity` up to 1.1 at midday, `environmentIntensity`
   0.25 + glow*0.5, exposure 1.12 → 1.18), and hid the procedural
   clouds/sun: checked side-by-side, the procedural puffs read as flat
   white stickers pasted on the photographic clouds, so the HDRI sky now
   stands on its own. Verified in screenshots: real cumulus clouds across
   a blue sky at load (morning light).
- First load: 6.6 MB dist (0.68 MB JS gzip ~182 KB + 4.73 MB Zubair GLB +
  1.44 MB HDRI + icons/HTML) — still well under 50 MB.
- FPS measured 20–22 in a software-rendered headless browser
  (SwiftShader, quality auto-stepped to low) — that is the test rig, not
  the owner's phone; no phone FPS measured yet.

## Honest limits of Step 1 (updated)

- MakeHuman is **parametric, not photoscanned**: a real-looking human, not a
  photoreal one. At phone distance it reads as a realistic figure; close up,
  skin/cloth are hand-made textures, not scans.
- Only **Zubair** is replaced; Salma, bandits and townspeople are still the
  old primitives (later steps). Bandits still carry the old thin procedural
  sword — visibly different from Zubair's new one in the guard pose.
- The guard pose is a **low guard** (blade angled down-forward), because
  that is what the bundled "Sword idle (guard)" clip does with the hand;
  the sword itself follows the fist exactly in every pose.
- The sky HDRI is a **midday** photograph: the ~7-minute day/night cycle
  dims it through `backgroundIntensity` but cannot turn it into a real
  dusk or night sky; at night the clouds still read as a dimmed midday sky.
- No Mixamo: Mixamo's licence forbids redistributing raw files, and this repo
  is public — so its mocap clips cannot ship here. The bundled clips are
  Ara 3D Gen's CC0/free-mocap set.
- World, lighting (AO/bloom) and LOD/streaming are unchanged in Step 1;
  those are the later steps the owner ordered.
- Preview deployments are behind Vercel Deployment Protection: the owner
  must be signed in to Vercel (or the protection must be disabled) to open
  the preview link; the production link has no such gate.
