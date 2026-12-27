# Sketcher 27: troubleshooting for developers and AI assistants

Read this first when the app stopped working. It was written with version 1.0.0 (December 2026), when everything worked. The owner's own guide, in Hebrew, is `public/help.html`.

## The owner, and what must not break
- Works only from an iPhone, without a Mac or a terminal, and does not write code. **Reply in Hebrew.** You run every command; give exact taps for anything on GitHub or the phone.
- **The owner's work exists only in the browser storage of the installed app.** Storage belongs to the address (origin) and, for an app on the home screen, to that icon. So:
  - Never tell the owner to delete the icon, to clear Safari's data, or to "reinstall", before a rescue file is safely in the Files app.
  - Never change `the IndexedDB `loopsketch` with its stores `samples`, `files` and `state`, or the backup formats, without code that reads the old ones.
  - Keep the address `https://tzahor-rgb.github.io/loopsketch/`. Renaming the repository changes it. A new address starts empty and needs a rescue file from the old one.
- The names are historical: Sketcher 27 was called LoopSketch until 1.0.0. The repository, the storage keys, the package names and the `format` or `app` field in files keep the old name **on purpose**.
- The repository is public. Never commit the owner's files, screenshots or recordings.
- Chromium is not Safari. Never say that something works on the iPhone before the owner confirms it.

## First ten minutes
1. Ask for the report: in the app, **Loops**, at the bottom of the list > **Rescue** > **Copy the report**. When the app does not start, its splash offers the same page after at most 10 seconds. Or open `…/loopsketch/rescue.html` inside the installed app. In Safari the page works too, but Safari has a storage of its own and will not see the work.
2. Ask the owner to save the work there (step 1 on that page) **before** any repair.
3. Read the report with the table below. Ask what changed: an iOS update, a new version of the app, a full phone?
4. Look at the last runs under *Actions* and at the last commits. If a new version broke it, revert that commit and push: the old version is live again in about two minutes.
5. `npm ci && npm test && npm run build && node checks/run.mjs`. If all of it passes, the fault is most likely in Safari, on the server or in the owner's data, not in the logic.

| The report says | It means | Do |
|---|---|---|
| Version on the server is newer than the copy on the phone | The update did not arrive | Close the app fully and open it twice. Then **Load a new copy** |
| Version on the server: answered 404 | GitHub Pages is off, or the repository was renamed, made private or deleted | "The site is gone" below |
| Files on the server: some are not there | A half-finished or damaged deploy | *Actions* > last run > Re-run all jobs, or push an empty commit |
| Copies kept for offline: none | iOS removed them, or the service worker could not be installed | **Load a new copy**. If one file of `FILES` is missing on the server, the whole installation fails |
| Last errors: `not loaded: …/assets/…js` | An old page asks for files that a deploy replaced | **Load a new copy** |
| Last errors: `… is not a function`, `undefined …` | Code or a browser feature. File, line and column are of the built file | Build the same commit with `build.sourcemap: true`, or search the text in `src` |
| A feature is MISSING | iOS removed or renamed it, Lockdown Mode is on, or the page is not on HTTPS | Look at who uses it below |
| Making sound without a speaker: SILENT or FAILED | Web Audio itself changed | See the sound section |
| localStorage FAILED, Storage used near its limit | The phone is full, or a private window | Free space. Rescue first |
| Work found: none, but there was some | Other icon, Safari instead of the app, or iOS removed the data | Try every icon and Safari. After that only backups help |

## How it is built
- Plain TypeScript, no framework, no server. `src/main.ts` holds the screens and connects everything, `src/ui/` the sheets, `src/lib/` pure functions with tests, `src/store.ts` the storage.
- Sound: `src/engine/session.ts` decides what is played, `stretch.worker.ts` renders every loop in the tempo and key of the project, `player.worklet.ts` with `core.ts` plays, `export.worker.ts` with `render.ts` writes WAV files. `analyze.ts` guesses tempo and key when the file name does not say them.
- A loop is always rendered to a whole number of bars. When the tempo is the same as in the file, the audio is not touched.
- `index.html` holds the splash, a note of the last ten errors (`loopsketch:errors` in localStorage) and a guard: `main.ts` sets `data-started` on `<html>` **in its last line**. Without it the splash turns into "The app did not start".
- `src/rescue.html` is a template that `vite.config.ts` fills in. It must not use any code of the app. When a storage format changes, change this page too.
- `src/sw.js` is the service worker, also a template. It keeps every file of one version in one cache (`loopsketch-<version>-<commit>`). Pages come from the network first (3 seconds, then the cache), everything else from the cache first. A new version takes over at the next start.
- Building needs Node 22 or newer. Nothing is loaded from other sites at run time.

## What the app needs from Safari
Checked on the owner's iPhone with iOS Safari 27.2. The build target is Safari 16 (`vite.config.ts`).

| Feature | Used in | If it breaks |
|---|---|---|
| `AudioContext`, `AudioWorklet` | `src/engine/session.ts`, `audio.ts`, `player.worklet.ts` | No sound at all |
| WebAssembly in a worker | `src/engine/stretch.worker.ts`, `vendor/signalsmith-stretch-core.js` | Loops do not get ready. Loops in their own tempo need no stretching and are a good test |
| `OfflineAudioContext.decodeAudioData` | `src/engine/audio.ts` | Import fails. AIFF has its own reader in `src/lib/formats.ts` |
| Module workers | `src/engine/*.worker.ts` | Import, stretching and export fail |
| IndexedDB | `src/store.ts` | Nothing is kept. iOS can close it in the background; the code opens it again |
| Origin private file system | `src/engine/export.worker.ts` | Long exports. Without it the files are held in memory |
| `CompressionStream('gzip')` | `src/lib/live.ts` | Only the Live Set fails |
| Service worker, Cache Storage | `src/sw.js` | The app still works online |
| `navigator.share` with files, only right after a tap | exports, backups | The code must have the file ready **before** the tap. Fall back to a download link |
| `<dialog>` and `showModal` | all sheets | Dialogs lie above everything, the splash included |
| `navigator.storage.persist` | start | iOS may remove the data sooner |
| `100dvh`, `env(safe-area-inset-*)` | `style.css` | Buttons under the home bar or the notch. A fault of layout only |

### Sound on iOS, the part that breaks most
- An `AudioContext` may start only inside a tap, before any `await`.
- After the background, a call or another app, iOS can report `running` with a clock that stands still. Look at how `src/audio/player.ts` in Patterner 27 (`pattern-cloner`) handles it: a new context for every doubtful one, and a watch on the clock.
- The silent switch mutes Web Audio unless `navigator.audioSession.type = 'playback'` works.
- `decodeAudioData` needs its own copy of the bytes. MP3 files have silence at the start that some decoders keep.
- To find the fault without a Mac, add lines to the report on the rescue page (state of the context, `currentTime` twice, sample rate), publish, and ask for the report again. That is the only console there is.

## What the app needs from others
| What | Where it is written | When it is gone |
|---|---|---|
| GitHub Pages, from the branch `gh-pages` | *Settings > Pages* | "The site is gone" |
| GitHub Actions `checkout`, `setup-node`, runner `ubuntu-latest`, Node 22 | `.github/workflows/deploy.yml` | Raise the version numbers. The phone is not affected, only new versions are |
| npm packages, exact versions in `package-lock.json` | `package.json` | Unzip `…-build-tools-linux-x64.zip` from the release. All of them are for building and tests only |
| Signalsmith Stretch 1.3.2 | `vendor/`, in the repository | Nothing to do. `scripts/vendor-stretch.mjs` tells how it was made |
| Live Set writer from Patterner 27 (`pattern-cloner`) | `vendor/live-set/`, in the repository | Nothing to do. `scripts/vendor-live-set.mjs` is needed only for a newer one |
| Ableton Live reads .als | `vendor/live-set/`, templates of Live 10 | Take a new template from a set saved by the new Live. WAV files are the way out until then |

## The site is gone
Installed apps should go on from their cache. Get the rescue file first.
1. Take `Sketcher-27-v….zip` from the release page or from the owner. `site/` is the finished app: a static folder that runs on any HTTPS server, in any subfolder, without a build.
2. On GitHub again: make a public repository with the same owner and the **same name** `loopsketch`, push `history.bundle` or `source/` to `main`, let the action run once, then choose *Settings > Pages > Deploy from a branch > gh-pages, / (root)*. The address is the same as before, and the work on the phone is there again.
3. Elsewhere: the address is new and so the storage is empty. The owner restores the rescue file in the new app.

A release is made by the last step of `deploy.yml` for every new version number, by `scripts/archive.sh`. If the step fails, the app is live all the same.

## Publishing a repair
1. Change the code, add a test, and raise `version` in `package.json` (then `npm install --package-lock-only`). The number is on the splash, so the owner can see that the new version arrived.
2. `npm test && npm run build && node checks/run.mjs`, commit, push to `main`.
3. Wait about two minutes and check that `https://tzahor-rgb.github.io/loopsketch/sw.js` names the new version.
4. Ask the owner to close the app fully, open it, and look at the number on the splash. The first start may still show the old one.

## Data formats
- Backup and rescue file: an ordinary ZIP without compression, with `project.json` (`{ "app": "loopsketch", "format": 1, "project", "samples" }`) and the original audio under `loops/`. Read by `src/backup.ts`. Even without the app, the loops can be taken out of it.
- IndexedDB `loopsketch`, version 1: `samples` (settings of every loop, by `id`), `files` (the original bytes, by the same id), `state` (`project:<id>`, `current`, and `session` from before 0.6). The types are in `src/store.ts`.
- Rescue makes one ZIP for each project and one with the loops that no project uses. That one restores as a project without tracks.

## Known limits, not faults
- iPad and Mac work with the same address. Every device has its own storage. On a Mac the export is saved with "Save to this device". iPads say that they are a Mac, but have touch points.
- 8 tracks, 128 bars, 5 minutes for a file, and 500 MB of rendered loops together. More makes iOS close the app.
- A backup holds one project. There is none for all of them, except on the rescue page.
- The label under the icon stays what it was when the icon was added.
- iOS closes apps in the background when it needs memory. Then the splash appears although the owner did not close the app.
