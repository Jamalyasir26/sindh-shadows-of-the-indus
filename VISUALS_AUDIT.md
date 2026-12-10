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

## Honest limits of Step 1

- MakeHuman is **parametric, not photoscanned**: a real-looking human, not a
  photoreal one. At phone distance it reads as a realistic figure; close up,
  skin/cloth are hand-made textures, not scans.
- Only **Zubair** is replaced; Salma, bandits and townspeople are still the
  old primitives (later steps).
- No Mixamo: Mixamo's licence forbids redistributing raw files, and this repo
  is public — so its mocap clips cannot ship here. The bundled clips are
  Ara 3D Gen's CC0/free-mocap set.
- World, lighting (AO/bloom) and LOD/streaming are unchanged in Step 1;
  those are the later steps the owner ordered.
- Preview deployments are behind Vercel Deployment Protection: the owner
  must be signed in to Vercel (or the protection must be disabled) to open
  the preview link; the production link has no such gate.
