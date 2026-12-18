# CALIBRE 01 · WebGL studio

**English** · [简体中文](README.zh-CN.md)

**[Launch live demo](https://loaff123.github.io/calibre-01/)**

A hand-wound, 28,800 vph flyback chronograph built with Three.js 0.182.0, React 19, TypeScript and Vite 8. Every wheel, link, jewel, marking, light, surface texture and sound is generated locally. The 3D scene uses one perspective camera and a continuous physical assembly that can be viewed from either side.

[![Steel and obsidian in the studio](screenshots/studio-hero.png)](https://loaff123.github.io/calibre-01/)

## Run locally

Requires Node.js 22+ and pnpm 12. Run the following commands from the project directory.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite. Use a hardware-accelerated browser with WebGL 2 and `EXT_color_buffer_float`. If graphics are unavailable, the instrument controls remain accessible while the viewer offers a retry. Restoring the context rebuilds the scene and preserves the instrument and selected settings.

## Explore the movement

- Press **L** and **1** to watch a balance oscillation at 0.05×. The ruby pallets unlock alternating teeth. Use **3** for real time.
- Press **F**. The eight-pillar column wheel sits at the upper left of the exhibition back. Press **T** to index it, **R** for flyback, then **T** to stop.
- Press **K** to expose the train beneath the hands. Press **W** and follow the spring into the middle of the barrel. The two sliders independently control dial transparency and axial separation.
- Press **E** to separate the seven assemblies. Drag to orbit, right-drag to pan and scroll or pinch to zoom. Double-click a component to focus. Hover over exposed parts for identification. The instrument drawer shows more detail.
- Press **D** to read the tachymeter. Stop a one-kilometre run at 15 seconds and the centre lance points to **240 km/h** at three o'clock. The angle for a scale value `T` is `6 × 3600 / T` degrees clockwise from noon.

Choose Steel / Obsidian, Silver / Bauhaus or Rose Gold / Midnight in the header. All three accept the articulated bracelet, stitched leather or head-only configuration. Sound is opt-in. The operating system's reduced-motion preference disables idle drift and shortens camera transitions.

| Control | Action |
| --- | --- |
| Upper pusher · **Space** or **T** | Start or stop the chronograph |
| Lower pusher · **R** | Reset when stopped, fly back when running |
| Crown · **C** | Cycle through winding, quick date and time setting |
| Drag the crown vertically or scroll over it | Turn one or more detents |
| **W** | Seat the crown and wind one detent |
| **S**, **D**, **L**, **F**, **E** | Studio, Dial, Escapement, Caseback, Explode |
| **K** | Toggle the dial cutaway |
| **1** through **5** | 0.05×, 0.25×, 1×, 60×, 3600× |
| **N**, **M**, **H** | Night lume, sound, clean view |
| **?**, **Esc** | Show shortcuts, dismiss a panel, exit clean view or return to Studio |
| Arrow keys, **+** and **−** with the watch focused | Orbit and zoom |

Open the live readout for the timegrapher and keyboard-accessible pushers and crown. **↑** and **↓** turn the selected crown position when a position button has focus. Position 0 adds 1.8 hours per detent up to 48 hours. Position 1 changes the 31-day ring in either direction. Correct short months manually. Position 2 brakes the balance and advances or reverses time in five-minute steps. Crossing midnight also moves the date.

**Pause** freezes simulated time. **Sync time** restores local time and date, seats the crown, resumes the watch and adds 12 hours of reserve if empty. It retains the selected speed.

## How it works

[The engine](src/engine/) supplies the gear centres, angles, impulse timing, calendar, reserve and chronograph state. The 72/12, 60/8, 64/8 and 96/6 meshes step one barrel revolution every six hours up to 960 escape-wheel turns per hour. Fifteen teeth and two beats per tooth yield 28,800 beats per hour. The fourth arbor drives running seconds and the horizontal clutch. [One instrument clock](src/instrument.ts) drives the model, readouts and [Web Audio](src/audio/watchAudio.ts).

[The model](src/studio/model.ts) maps each engine centre to `(x, -y, z)` with the dial facing +Z. Its seven axial groups carry the rear ring, chronograph and bridges, going train and escapement, case and strap, dial and calendar, handset, and bezel with crystal. The [springs](src/studio/springs.ts) update their vertex buffers in place. A numerical arc-length constraint keeps the mainspring ribbon at the same length as the number of wraps changes.

[The studio](src/studio/lightbox.ts) uses a 32° lens, a procedural half-float PMREM atlas, 2048² directional shadows, multisampled HDR, GTAO, bloom and ACES output. Three r182 redirects the deprecated soft-shadow constant to filtered PCF, so the renderer selects PCF directly. The light tent specialises the pinned PMREM sampler at its fixed normal incidence to avoid an ANGLE shader warning. Check that guarded substitution when upgrading Three. The crystal combines a curved dielectric surface, Fresnel highlights and thin-film colour with a clear optical path. It omits screen-space refraction blur.

Two instances of a local [worker](src/studio/grain.worker.ts) prepare the exterior and movement textures in parallel with scene construction. During WebGL startup the browser shows a labelled preview captured from the same procedural scene. It selects the wide or tall WebP according to the viewport and removes the preview on the first live frame. The controls appear just after the initial image to reduce first-frame compositing cost. A 300 ms timeout lets startup continue if image decoding stalls.

The visible case, dial, handset, crystal and bracelet take priority. The reverse engraving and hidden movement are built over the following frames. An early cutaway or flip finishes the remaining work before showing it, with every wheel set to the current engine phase. The leather geometry is built on first selection and reused. Under sustained load the renderer can lower its internal resolution and suspend GTAO. The browser checks require GTAO to be active on every gallery image.

### Simulation limits

The engine caps frame intervals at 50 ms to avoid jumps after stalls or background tabs. Use Sync time after a long interruption. At 60× and 3600×, the exposed wheels follow a 2.5 Hz oscillator so the gear motion stays readable. At 3600× the seconds sweep is illustrative. Use the numerical timer, or stop the chronograph for the measured interval. The mechanical model is kinematic. Sampled clearances and spring lengths do not establish manufacturing tolerances or physical forces.

## Verification

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm build
pnpm verify:browser
```

The last command uses installed Chrome through Playwright, starts a private HTTP server at a temporary port under `/calibre-01/`, and closes it on exit. It checks hardware WebGL, choices made during loading, controls, a full orbit, responsive layouts, axe-core, graphics recovery, all 12 texture uploads, calendar rollover, depletion and winding. The gallery uses a controlled clock starting at 10:08:36 on 18 August. The 15-second check advances 300 frames of 50 ms and measures the blue hand in the rendered pixels. Startup and frame-rate samples use native browser timing.

The [ten PNGs](screenshots/) are desktop and mobile browser captures. Detailed results go to `.verification/v2/report.json`. For focused runs, pass `--gallery`, `--controls`, `--clock` or `--startup` to `node scripts/verify-browser.mjs`. To refresh the two loading frames after changing Studio, build once, run `node scripts/verify-browser.mjs --opening`, then rebuild.

Vite uses `base: './'` for relative asset and worker paths. Serve the contents of `dist/` over HTTP at the root or a repository subpath. The [Pages workflow](.github/workflows/deploy.yml) runs a frozen install, tests and a production build before deployment on a push to main or manual dispatch.
