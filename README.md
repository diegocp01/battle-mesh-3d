# Battle Mesh

![Battle Mesh gameplay](docs/screenshot.png)

A 3D battle sandbox for the browser. Opens to an empty sunlit valley in **Free-for-All** mode by default — drop any mix of troops and each creature type automatically fights every other type (Gorillas vs Legionaries vs Zombies vs Ants, while same-species stay allied). Toggle **Teams** anytime for custom colored alliances, or pick a preset battle from the **Battles** menu. Inspired by [Battle Draw](https://neal.fun/battle-draw/).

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
| `L` (Line) + Drag | Deploy a battle rank across the terrain (Spread sets row depth) |
| `R` (Rally) + Click | Plant or remove a faction rally banner |
| Minimap | Click or drag to focus the battlefield view |
| Drag (Erase / Land) | Erase units or shape the land |
| Wheel / Pinch | Zoom in and out |
| Space | Pause or resume |
| `,` and `.` | Slower, faster |
| `Free-for-All` / `Teams` | Default species Free-for-All vs optional colored alliances |
| 1 to 4 | Switch to Teams mode & pick Crimson, Azure, Gold, or Violet |
| `[` and `]` | Spread / brush size |
| X | Erase units |
| U | Hide interface |
| Backspace | Reset armies |
| Ctrl+Z | Undo last drop |

## Units

15 procedural unit types across 4 factions: **Legionaries**, **Archers**, **Cavalry**, **War Elephants**, **Giant Ants**, **Giant Spiders**, **Wolves**, **Gorillas**, **Giants**, **Zombies**, **Dragons**, **Wizards**, **Catapults** (blazing pitch artillery), **Ballistas** (heavy armor-piercing siege bolts), and **Standards** (golden eagle banner-bearers rallying nearby allies).

## How it works

- `src/sim/` runs in a Web Worker at 30 Hz: flat typed arrays, three uniform grids for neighbour queries, one flow field per faction (steered by optional rally banners), and a separate brain for each of the fifteen unit types.
- `src/battle.js` interpolates the snapshots, tracks per-unit-type/fire/blast stats, and hands frames to the renderer.
- `src/render/crowd.js` draws every unit with instancing. Skeletal poses are baked once into a texture and blended in the vertex shader, with three levels of detail per creature.
- `src/render/` also holds the terrain (with drifting cloud shadows and packed-earth Roman crossroads), shockwaves, heat distortion, arterial blood stains, GPU grass, sky, destructible trees, destructible Roman valley landmarks, single-pass batched unit portraits, and volumetric particles, all written in TSL so one source compiles for both WebGPU and WebGL.
- `src/ui/` and `src/storage.js` provide the tactical minimap, hover unit inspector, floating Titan/Siege HP bars, post-battle force-strength sparkline summary, and local Save/Load plus `#battle=` URL sharing for custom battles.
- `src/shared/` is the world and unit data that the worker and the page both use. Terrain edits are deterministic, so only the edit is sent.

Sizes are roughly true to life, with one cheat: ants are 40 cm long, because real ones would be invisible. The simulation holds up to 14,000 units.

`models.html` (development only) is a viewer for creatures and animation clips, for example `/models.html?t=10&clip=9`.
