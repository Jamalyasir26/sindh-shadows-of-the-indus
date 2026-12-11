# Licences

Every asset in Phase 1 is original and generated in code at runtime (canvas textures,
procedural geometry, shader water, generated icons). No third-party models, textures,
audio, or fonts are shipped, so no Poly Haven / ambientCG / Quaternius / Kenney /
Mixamo licences apply to this build.

Software dependencies:
- Three.js — MIT License (https://github.com/mrdoob/three.js/blob/dev/LICENSE)
- Vite — MIT License (build tool only, not shipped)
- TypeScript — Apache License 2.0 (build tool only, not shipped)

If free-licensed assets are added in later phases, each one will be listed here with
its source URL and licence before it ships.

## Visuals Step 1 (branch `visuals-step1-zubair`)

- **Zubair character** (`assets/zubair.glb`, reconstructed at build from
  `src/assets/zubair.glb.b64`): generated with Ara 3D Gen from the MakeHuman /
  MPFB dataset. MakeHuman base mesh, morph targets, skin, clothing and hair
  assets are **CC0 1.0**; Ara 3D Gen states exports are CC0 and may be used
  commercially with no attribution. Animations (Idle, Walk, Run, Jump, Sword
  idle, Sword slash, Sword block, Crouch idle) are Ara 3D Gen's bundled
  CC0/free-mocap clips. No Mixamo assets are used (Mixamo forbids raw-file
  redistribution, so it cannot ship in this public repo).
  Optimised with glTF-Transform (Meshopt compression, 512px textures):
  19.8 MB → 4.73 MB.
- **HDRI sky** (`assets/sky.hdr`, from `src/assets/sky.hdr.b64`):
  "Kloofendal 48d Partly Cloudy (Pure Sky)" by Greg Zaal (original) and
  Jarod Guest (sky edits), Poly Haven, **CC0 1.0**, 1K HDR (1.44 MB).
  https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky
  (Replaced "Autumn Field (Pure Sky)" in the Step 1 fix: the old HDRI is a
  pale, nearly cloudless sky and read flat even at full intensity.)
- Binary assets are stored in git as base64 text only because the GitHub
  connector cannot push binary files; the exact original bytes are
  reconstructed by the Vite build. No file is anywhere near GitHub's
  100 MB limit (largest repo file ≈ 6.3 MB of base64 text).
