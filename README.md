# Sketcher 27

Called LoopSketch until 1.0.0. The repository and its address keep that name, because the work of the user is stored under it.

A sketchbook for loop-based tracks. Installable web app for iPhone Safari. Audio stays on the device.

`npm test` runs the timing and bar-math tests. A push to `main` tests, builds and publishes to GitHub Pages.

`vendor/live-set/` writes the Ableton Live Set and is shared with [Patterner 27](https://github.com/tzahor-rgb/pattern-cloner). Change it there, then run `scripts/vendor-live-set.mjs`.

## When something breaks
- [Help for the user, in Hebrew](https://tzahor-rgb.github.io/loopsketch/help.html), also inside the app.
- [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) for developers and AI assistants.
- Every version is kept in [Releases](https://github.com/tzahor-rgb/loopsketch/releases): finished app, source, history and build tools.

## Third-party licenses

| Component | Use | License |
|---|---|---|
| Signalsmith Stretch 1.3.2 | Time-stretching (shipped, in `vendor/`) | MIT |
| als-parser 1.2.0 test set, by Shresth Agrawal | Template for the Ableton Live export (shipped, `vendor/live-set/`, personal data removed) | ISC |
| ableton-als | Checks the Live export (tests only) | MIT |
| Vite, Vitest | Build and tests only | MIT |
| TypeScript | Build only | Apache-2.0 |

Audio samples must never be committed. `.gitignore` blocks the common formats.
