# Battle Mesh

A 3D battle sandbox for the browser. Paint armies onto a procedural valley, press Fight, and watch thousands of independent creatures sort it out. Inspired by [Battle Draw](https://neal.fun/battle-draw/).

Everything you see and hear is generated in code: terrain, creatures, animation, textures, particles, sound. There are no image, model or audio files. The one bundled asset is the Marcellus typeface used for headings.

## Run it

```sh
npm install
npm run dev      # development server
npm run build    # static site in dist/
npm test         # simulation tests
```

It uses WebGPU where the browser has it and falls back to WebGL 2. Add `?webgl` to force the fallback.

## Controls

| Input | Action |
| --- | --- |
| Drag | Paint units, erase, or shape the land |
| Right drag | Orbit |
| Shift drag or middle drag | Pan |
| Wheel | Zoom toward the pointer |
| WASD, Q, E | Move and turn |
| Space | Fight, pause, resume |
| `,` and `.` | Slower, faster |
| 1 to 4 | Faction |
| `[` and `]` | Brush size |
| F, C, U | Follow a unit, director camera, hide interface |
| Touch | One finger paints, two fingers orbit, turn and zoom |

## How it works

- `src/sim/` runs in a Web Worker at 30 Hz: flat typed arrays, three uniform grids for neighbour queries, one flow field per faction, and a separate brain for each of the twelve unit types.
- `src/battle.js` interpolates the snapshots and hands them to the renderer.
- `src/render/crowd.js` draws every unit with instancing. Skeletal poses are baked once into a texture and blended in the vertex shader, with three levels of detail per creature.
- `src/render/` also holds the terrain, water, GPU grass, sky, trees and particles, all written in TSL so one source compiles for both WebGPU and WebGL.
- `src/shared/` is the world and unit data that the worker and the page both use. Terrain edits are deterministic, so only the edit is sent.

Sizes are roughly true to life, with one cheat: ants are 40 cm long, because real ones would be invisible. The simulation holds up to 14,000 units.

`models.html` (development only) is a viewer for creatures and animation clips, for example `/models.html?t=10&clip=9`.
