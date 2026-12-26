# Battle Mesh

![Battle Mesh gameplay](docs/screenshot.png)

A 3D battle sandbox for the browser. Battles run live in a procedural valley — click to drop units, hold to stream troops, press Pause anytime, and watch thousands of independent creatures sort it out. Inspired by [Battle Draw](https://neal.fun/battle-draw/).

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
| Click | Drop 1 unit at the pointer |
| Hold click | Stream troops continuously from that spot |
| Drag (Erase / Land) | Erase units or shape the land |
| Wheel / Pinch | Zoom in and out |
| Space | Pause or resume |
| `,` and `.` | Slower, faster |
| 1 to 4 | Faction |
| `[` and `]` | Spread / brush size |
| X | Erase units |
| U | Hide interface |
| Backspace | Reset armies |
| Ctrl+Z | Undo last drop |

## How it works

- `src/sim/` runs in a Web Worker at 30 Hz: flat typed arrays, three uniform grids for neighbour queries, one flow field per faction, and a separate brain for each of the twelve unit types.
- `src/battle.js` interpolates the snapshots and hands them to the renderer.
- `src/render/crowd.js` draws every unit with instancing. Skeletal poses are baked once into a texture and blended in the vertex shader, with three levels of detail per creature.
- `src/render/` also holds the terrain, water, GPU grass, sky, trees and particles, all written in TSL so one source compiles for both WebGPU and WebGL.
- `src/shared/` is the world and unit data that the worker and the page both use. Terrain edits are deterministic, so only the edit is sent.

Sizes are roughly true to life, with one cheat: ants are 40 cm long, because real ones would be invisible. The simulation holds up to 14,000 units.

`models.html` (development only) is a viewer for creatures and animation clips, for example `/models.html?t=10&clip=9`.
