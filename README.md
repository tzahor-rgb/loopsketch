# LoopSketch

A sketchbook for loop-based tracks. Installable web app for iPhone Safari. Audio stays on the device.

`npm test` runs the timing and bar-math tests. A push to `main` tests, builds and publishes to GitHub Pages.

## Third-party licenses

| Component | Use | License |
|---|---|---|
| Signalsmith Stretch 1.3.2 | Time-stretching (shipped, in `vendor/`) | MIT |
| Vite, Vitest | Build and tests only | MIT |
| TypeScript | Build only | Apache-2.0 |

Audio samples must never be committed. `.gitignore` blocks the common formats.
