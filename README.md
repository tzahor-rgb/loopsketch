# LoopSketch

A sketchbook for loop-based tracks. Installable web app for iPhone Safari. Audio stays on the device.

`npm test` runs the timing and bar-math tests. A push to `main` tests, builds and publishes to GitHub Pages.

`vendor/live-set/` writes the Ableton Live Set and is shared with [Pattern Cloner](https://github.com/tzahor-rgb/pattern-cloner). Change it there, then run `scripts/vendor-live-set.mjs`.

## Third-party licenses

| Component | Use | License |
|---|---|---|
| Signalsmith Stretch 1.3.2 | Time-stretching (shipped, in `vendor/`) | MIT |
| als-parser 1.2.0 test set, by Shresth Agrawal | Template for the Ableton Live export (shipped, `vendor/live-set/`, personal data removed) | ISC |
| ableton-als | Checks the Live export (tests only) | MIT |
| Vite, Vitest | Build and tests only | MIT |
| TypeScript | Build only | Apache-2.0 |

Audio samples must never be committed. `.gitignore` blocks the common formats.
