# GEMINI.md — Karayip Sancakları (3D Pirate Naval Combat)

## Project Overview

**Karayip Sancakları** is a 3D open-world pirate naval combat game inspired by *Assassin’s Creed Pirates* and *Black Flag*, built as a browser-first PWA and packaged into an Android APK via Capacitor 8 and GitHub Actions.

- **Stack:** React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Three.js, Vite 8, `vite-plugin-pwa`, Capacitor 8 (CI packaging).
- **Primary Language (UI & Copy):** Turkish (`lang="tr"`).
- **Persistence:** Client-side `localStorage` (`karayip_sancaklari_save_v1` in `src/game/storage.ts`).

---

## Commands & Verification

```bash
npm install --legacy-peer-deps   # Install web dependencies
npm run dev                      # Dev server on port 3000
npm run lint                     # TypeScript type-check (tsc --noEmit)
npm run build                    # Production Vite + PWA bundle (dist/)
```

Always run `npm run lint` and `npm run build` after modifying TypeScript, React, Tailwind, or Three.js modules.

---

## Repository Architecture

### Core Engine & Simulation (`src/game/`)
- `NavalEngine.ts` — Main Three.js loop, renderer/composer post-processing, Gerstner buoyancy physics, AC Pirates naval combat (Broadside, Heavy, Mortar, Chain Shot, Brace & Perfect Parry, Weak Points, Enemy Telegraphs, Signature Ship Abilities), AI behaviors, loot drops, and HUD snapshot emission.
- `ocean.ts` — Custom Gerstner wave ocean shader (`OceanSystem`) and analytical wave height/normal sampler (`sampleGerstnerWave`).
- `skyWeather.ts` — Dynamic day/night sky dome, sun/moon lighting, fog, rain/storm particles, and lightning flashes.
- `shipBuilder.ts` — Procedural 3D composite ship meshes (`buildCompositeShip`) with masts, sails, cannons, rams, lanterns, and boss styling.
- `worldBuilder.ts` — Multi-biome archipelagos (tropical, volcanic, city, fortress, mesa, ruins, arctic/ice), islands, colliders, and floating loot crates.
- `shipsData.ts` — 15-ship catalog (standard + *Assassin’s Creed Pirates* / *Black Flag* Legendary Ships), upgrade curves, and graphics quality profiles (`auto`, `lowest`..`ultra`).
- `crewData.ts` — Ship-specific active signature abilities (`getShipAbility`), 6 Legendary Captains (`CAPTAINS_CATALOG`), 4-slot specialist crew (`gunner`, `helmsman`, `quartermaster`, `carpenter`), and ship–captain synergy math (`computeCrewBonuses`).
- `regions.ts` — World regions (`caribbean`, `nassau_havana`, `north_atlantic`, `rogue_seas`) with weather, sea palette, and enemy fleet scaling.
- `audio.ts` — Web Audio procedural naval SFX (cannon volleys, chain/mortar, brace parry, ability horn, hull impacts, ocean ambience).
- `textures.ts` — Procedural canvas PBR textures for wood, sails, stone, and terrain.
- `storage.ts` — Versioned `localStorage` persistence for ships, upgrades, captains, crew, region, graphics, and control preferences.

### UI Layer (`src/components/` & `src/App.tsx`)
- `App.tsx` — Mounts `NavalEngine`, synchronizes `PlayerProgress` to `localStorage`, and wires modal/HUD callbacks.
- `GameHUD.tsx` — Safe-area responsive combat HUD (helm wheel / rudder buttons / virtual joystick, sail selector, radar, target lock, incoming attack telegraph, signature ability trigger `V`, weapon bar, and atmosphere/graphics drawer).
- `ShipyardModal.tsx` — Fleet selection, ship purchase, 5-tier upgrades, and ship signature ability inspection.
- `CrewModal.tsx` — Legendary Captain selection/unlocking and 4-role specialist crew assignment.
- `WorldMapModal.tsx` — Interactive world atlas and fast-travel between regions.
- `PWAInstallButton.tsx` & `OfflineIndicator.tsx` — PWA install prompt and offline status indicator.

### Android & CI Packaging
- `capacitor.config.json` — Capacitor app config (`com.karayipsancaklari.game`, `webDir: "dist"`).
- `.github/workflows/build-android-apk.yml` — Automated Android Debug APK workflow using Node 22, Java 21, Android SDK 36, Capacitor 8, and multi-channel APK delivery (GitHub Artifacts with old-artifact cleanup, GitHub Releases, and optional folder-scoped Google Drive upload via secrets).

---

## Installed Agent Skills (`.agents/skills/`)

Game development agent skills from `gamedev-skills/awesome-gamedev-agent-skills` are installed in `.agents/skills/` (with Claude symlinks in `.claude/` and lockfile in `skills-lock.json`).

- **Start here for multi-system gamedev tasks:** `.agents/skills/router/SKILL.md`
- **Most relevant skills for this Three.js + Web/Mobile project:**
  - Three.js & Rendering: `threejs-scene-setup`, `threejs-materials-lighting`, `threejs-gltf-loading`, `shader-programming`, `game-visuals`
  - Combat, Feel & AI: `game-loop`, `game-feel`, `camera-systems`, `input-systems`, `physics-tuning`, `game-ai`, `ai-behavior-trees-utility-ai`
  - UI, Audio & Persistence: `game-ui-ux`, `audio-design`, `save-systems`, `performance-optimization`, `web-game-playtest`

Read the corresponding `SKILL.md` inside `.agents/skills/<skill-name>/SKILL.md` before making major architectural changes in that domain.

---

## Coding & Design Guidelines

1. **Performance & WebGL Discipline:**
   - Avoid per-frame heap allocations inside `NavalEngine` update loops; reuse module-level scratch vectors (`_v1`, `_v2`, `_v3`).
   - Keep `isLowSpec` / `isSoftwareGl` fallbacks working smoothly across mobile GPUs and lower quality tiers.
   - Dispose Three.js geometries, materials, textures, composer passes, and event listeners properly in `dispose()`.
2. **Mobile & HUD Layout:**
   - Keep the central 3D ship viewport unobstructed.
   - Ensure zero horizontal overflow down to 360px portrait screens and `>= 44px` touch targets on modal/action buttons.
   - Use `tabular-nums` (`font-mono-num`) for all live counters, cooldowns, HP, knots, and prices.
3. **Security & Environment:**
   - Never commit API keys, OAuth credentials, or keystore secrets into source files; `.github/workflows/build-android-apk.yml` reads Drive credentials exclusively from GitHub Actions Secrets (`GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`, `GDRIVE_FOLDER_ID`).
