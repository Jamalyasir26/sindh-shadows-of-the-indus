# Sindh: Shadows of the Indus — Phase 1

Web adaptation of the supplied GDD (Unreal Engine 5 design → browser). Story, characters and mechanics kept; "Eagle Vision" renamed **Nazar-e-Batin**; anachronisms removed (no matchlocks — period weapons only: shamshir, khanjar, composite recurve bow).

## Plan
- **Phase 1 (this build):** Serendib, Zubair, Sequence 1 missions 1.1–1.5 — sailing/docking, social-stealth follow + crowd blending, white-stallion calming QTE, non-lethal parry/riposte combat + blunt bow, minaret parkour + synchronization, save system, installable offline PWA.
- Phase 2: Khalid + character switching, Sequences 2–3.
- Phase 3: Debal + naval combat, Sequences 4–5.
- Phase 4: Brahmanabad and Aror, Sequences 6–7.
- Phase 5: Sequences 8–9, side quests, moral choices, polish.

## File structure
```
index.html                  UI, HUD, touch controls, menu
src/main.ts                 Engine + world + AI + missions (single module, Phase 1)
public/manifest.webmanifest PWA manifest (landscape fullscreen)
public/sw.js                Service worker (offline after first load)
public/icons/               192px + 512px icons (original, generated)
vite.config.ts              Relative base — works on GitHub Pages / Netlify / any static host
```

## Run / build
```
npm install
npm run dev      # local development
npm run build    # type-check + production build into dist/ (~0.56 MB total)
npm run preview  # serve the production build
```

## Controls
WASD / left stick / gamepad move · drag camera · Shift sprint · Space jump/climb ·
J or double-click sword · K parry (then J to riposte) · F blunt bow · C sneak/blend ·
V Nazar-e-Batin · E interact · R monsoon rain · P pause/save.
Touch: virtual joystick + on-screen buttons; drag right side for camera.

## Deploy from a phone only (beginner)
Option A — Netlify Drop (easiest):
1. Get the `dist` folder as a zip (ask Muse for `sindh-phase1-dist.zip`) and unzip it in your phone's Files app.
2. Open https://app.netlify.com/drop in your phone browser, sign in (free).
3. Choose/upload the unzipped `dist` folder. Netlify gives you a live HTTPS link in seconds.
4. Open the link, tap **Begin Sequence 1**, rotate to landscape. Browser menu → "Add to Home screen" installs the PWA; after first load it plays offline.

Option B — GitHub Pages:
1. Create a free GitHub account and a new public repository, e.g. `sindh-game`.
2. Upload the **contents** of `dist/` to the repo root (Add file → Upload files).
3. Repo Settings → Pages → Branch: `main`, folder `/ (root)` → Save.
4. Your link appears as `https://<username>.github.io/sindh-game/` within a minute or two.

## Honest simplifications in Phase 1
- Renderer is WebGL2 (Three.js). WebGPU was not used: Three's WebGPU path is still experimental and would risk breaking on mid-range Android; the visual features (PBR materials, soft shadows, fog, animated water shader, day/night, monsoon rain) run on WebGL2 today.
- Physics is a lightweight custom AABB/platform solver, not Rapier; AI uses state machines + direct steering with collision push-out, not a baked navmesh. Both were cut to keep first load at ~0.56 MB (limit was 50 MB) and 30+ FPS realistic on a mid-range phone. They can be added in Phase 2+ if desired.
- All art is original and procedural (canvas textures, code-built characters/buildings/dhow/horse). No Poly Haven/ambientCG/Quaternius/Kenney/Mixamo assets are used yet, so there are no third-party asset licences to list — see LICENSES.md. Realistic scanned assets would blow the phone load budget; stylized PBR was chosen deliberately.
- One island region (Serendib harbour/market/mosque/stables), not a 150 km² seamless world; region streaming arrives with later phases.
- Dialogue is text toasts (no voice acting); the stallion "mini-boss" is a timing QTE; combat is non-lethal posture-breaking as the GDD's Full Sync requires.
