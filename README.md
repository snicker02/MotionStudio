# Motion Studio v1.1.0

Turn a still photo into a seamless animated loop, in the browser. No build step, no uploads: everything runs on the GPU in WebGL.

**Live:** https://snicker02.github.io/MotionStudio/

## What it does

Every motion runs a whole number of cycles per loop, so a recorded loop joins up with no seam.

- **Flow warp:** noise and wave motion for water, cloud and smoke.
- **Mask:** paint the parts that should move and leave the rest still. Soft brush and eraser, plus all on, all off and invert.
- **Depth parallax:** a camera that orbits, pans or drifts over a depth map. Generate the map from a preset (vertical, radial, luminance, detail, warm/cool, horizon) or paint it by hand.
- **Puppet pins:** place up to 8 pins that bend the picture around a point (breathing, swaying, nodding), each with its own radius and strength.
- **Relief lighting:** a moving light that rakes across the depth map.
- **Particles, fog, light rays, glitch:** dust, snow, rain and embers; drifting fog; light rays; and RGB split, block tearing, scanlines and noise.
- **10 presets:** Gentle drift, Rippling water, Snowfall, Rainy night, Morning fog, Sun rays, Campfire embers, Dream swirl, Moving light and VHS memory.

## Simple, My setup and Full

Three buttons in the top bar decide how much of the app you see. Your photo and its movement stay the same whichever you pick.

- **Simple** (the default, never changes): Your photo, Looks, More like this, Evolve, Surprise me, Pause and Reset view on the picture; Save (video or picture), undo/redo, theme, Shelf, fullscreen and help in the top bar.
- **My setup**: starts as a copy of Simple. **Add or remove** lets you tick any other setting in the app.
- **Full**: everything, including the Mask, Depth and Pins modes.

**Looks** shows 24 ready-made movements playing on your own photo. **More like this** shows eight moving variations. **Evolve** changes the movement a little, and **Surprise me** makes a new one. A depth map you painted by hand is always kept, and so is the mask; otherwise a look that needs depth makes a map from the photo.

## Export

- **Still:** PNG, JPG or WebP, up to 8192 px, from the Export menu.
- **Loop:** MP4 or WebM, rendered frame by frame at the size, frame rate and length set in the Video section. Recording is deterministic and does not drop frames. MP4 uses WebCodecs H.264 where the browser supports it; WebM uses MediaRecorder.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Zoom | Wheel | Pinch |
| Pan | Drag in View mode, or right/middle drag | One-finger drag in View mode |
| Reset view | Double-click | Double-tap |
| Paint mask / depth | Mask or Depth mode, then drag | Same |
| Place / move pins | Pins mode, click or drag | Same |
| Undo / redo | Ctrl+Z / Ctrl+Y | Top bar |
| Play / pause | Space | Top bar |
| Modes | 1–4, M toggles the mask overlay | Top bar |

Your settings, pins and the guide's "seen" state are saved in the browser.

## Shelf

Motion Studio is on the snicker02 shelf: it can take an image from another app, and it can send the current frame on to the next one.

## Files

- `index.html`, `style.css`
- `main.js`: the app (renderer, maps, input, history, export).
- `kit-glue.js`: the snicker-kit desktop and phone UI.
- `video.js`: MP4 muxer.
- `snicker-ui.js`: shared theme and download naming.

## Changelog

- **1.1.0** — Three setups: **Simple** has the few buttons most people need, **My setup** shows only the settings you tick, and **Full** is the whole app.
  - **Looks**: 24 ready-made movements, shown playing on your own photo.
  - **More like this**, **Evolve** and **Surprise me** make new movements.
  - Save in Simple gives you the looping video or a still picture with one press.
  - A new photo keeps the movement you had, depth included.
  - Fix: presets that need depth (parallax, moving light) now make a depth map from the photo when there is none, instead of doing nothing.
- **1.0.0** — First release on GitHub, ported from the single-file version.
  - snicker-kit UI with a phone layout, touch pinch-zoom and pan, and the shelf.
  - Undo/redo covers settings, pins, mask and depth paint.
  - The mask and depth maps match the photo's shape instead of a fixed 512 square, and lighting follows the map's resolution.
  - Loop export is frame-exact (MP4 and WebM), and stills can be exported up to 8192 px.
  - Settings are saved between visits.

Created with help from Claude AI.

## License

MIT
