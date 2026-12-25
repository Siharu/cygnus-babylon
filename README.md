# Beyond the Veil — Three.js r187

A standalone HD-2D isometric survival/exploration prototype. The previous Babylon.js project is preserved intact under [legacy/](./legacy/).

## Run locally

```sh
npm install
npm run dev
``

Open the Vite URL shown in the terminal. Build with `npm run build`.

## Controls

- WASD / arrows: move
- F / left click: resonance pulse
- Space: dodge roll
- E: interact / gather / restore relay
- 1–4: quick slots; 4 toggles the lantern
- I: inventory; Esc: pause/settings
- Q / R: rotate camera; mouse wheel: zoom
- T: cycle weather; 2: use a wild berry

## Implemented systems

Pixel-resolution rendering and nearest-neighbour upscale, palette grading and dithering, billboard character maps, orthographic isometric camera, procedural terrain and foliage, animated water, weather and fog, cloud shadows, particles, dynamic lighting, lantern, movement and dodge roll, pulse combat, enemy pursuit, pickups, inventory, minimap, objective tracking, generated WebAudio ambience, settings, fullscreen, autosave, and touch controls.

This is a vertical slice, not a finished implementation of every system in the original wishlist. See the in-game settings and controls for the current playable scope.
