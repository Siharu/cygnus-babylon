# A Different Sky — Babylon.js HD-2D Remake

Standalone **Babylon.js v7 + Vite** HD-2D 3D diorama vertical slice built from Cygnus assets.

## What's Different in This Remake
- **True 3D HD-2D Diorama:** Tilted perspective camera (`ArcRotateCamera`) with `Q`/`Z` orbiting, real PCF dynamic shadows, ACES Filmic tone mapping, bloom, optional Depth of Field, volumetric streetlamp cones, wet-ground PBR rain response, and custom sky dome shader.
- **Hot-Swappable 2.5D Sprites ↔ 3D GLBs:** Press **`M`** (or toggle in Settings `O`) to switch Shu, Bimo, and every City Husk between packed 8-direction pixel spritesheets and rigged animated 3D GLB models in real time.
- **Polished Vertical Slice:**
  - **WNCORE Station 01** (enemy-free hub with `wncore31.glb` Relay Tower + pulsing beacon, `maintenance_depot.glb`, 3D PBR Operator Cottage, Checkpoint Gate, clues, supply crate)
  - **Relay Control Room** (3D cutaway diorama interior with 88.7 FM radio console, warm briefing mugs, milk carton on table, First Aid Kit)
  - **Maintenance Depot** (3D cutaway workshop with Heavy Crowbar pickup, maintenance ledger, battery & water supplies)
  - **Silvan Forest Trail** (enemy-free forest parallax, rain shelter lean-to, dusk/night fireflies, dropped operator field kit)
  - **Unnamed City ("???")** (wet asphalt avenue, 3D PBR city blocks, flickering streetlamps, scripted `Ghuul Specimen B` distant sighting, 6 patrolling Husks — `Skoth`, `Jawie`, `Glowbub`, `Noire`, `Bloater` — and the **88.7 FM Signal Booster** climax)
- **Tighter Combat & Stealth:** Hold **`C`** to crouch (reduced noise & sightline + **2× ambush strike**), **`Space`** dodge roll with i-frames, **`F`** flashlight with real `SpotLight` shadows (draws `Glowbub`!), visible red ground-arc enemy telegraphs, hit-stop, and camera shake.
- **Clean Architecture & No Save Race:** Explicit `TITLE → INTRO → PLAYING` state machine; procedural Web Audio synthesizer (no MP3 dependencies).

## Run Locally
```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # production bundle in dist/
npm run preview # http://localhost:4173
```

## Controls
- `WASD` / Arrows: Move · `Shift`: Sprint · `C`: Crouch / Stealth · `Space`: Dodge Roll
- `E`: Interact · `F`: Flashlight · `Q` / `Z`: Orbit Camera · Scroll: Zoom
- `Left Click` / `J`: Quick Swing · `Right Click` / `K`: Heavy Smash
- `Tab`: Field Journal · `B`: Field Bag · `O`: Showcase / Settings
- `T`: Cycle Time of Day · `Y`: Cycle Weather · `M`: Toggle 2.5D Sprites / 3D GLBs

## Credits
Original world, story, and visual assets by Siharu / Haru Nexis Studio (*A Different Sky* / Cygnus Signal Series).
