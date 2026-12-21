# Thursday-VR-project  (build 0.0.7-wip, intentionally unfinished)

Playable horror VR game: WebXR + three.js, Gorilla-Tag style arm-pushing movement, 8 PS1-style zones,
procedural 256x256 textures, procedural distorted music. No external assets, nothing to install to play.

## Run it (exact commands)
```
node scripts/serve.mjs 8080        # or: build.bat run  /  ./build.sh run
```
Open http://localhost:8080/ , click once (wakes audio; menu music starts), then:
- **Desktop:** PLAY ON DESKTOP. Click to lock mouse. Q/LMB left arm, E/RMB right arm, Space = both arms slam (jump),
  WASD = debug crawl assist (F4 toggles), N next map, 1-8 jump to map, R respawn, F3 HUD.
- **Quest (no APK needed):** `adb reverse tcp:8080 tcp:8080`, then Quest Browser -> http://localhost:8080/ -> ENTER VR.
  (`build.bat quest` does both.) Push off any surface with your hands; release to launch.

## Build / verify
```
build.bat            (Windows)   or   ./build.sh
build.bat verify | web | run | quest | apk
node test/smoke.mjs  (needs Playwright; loads all 8 maps headless, screenshots, tests locomotion + portal)
```
`web` copies the game to `dist/` (styled with a blue folder icon on Windows) and zips it to `Thursday-VR-web.zip`.
Windows has no true folder colours: the script uses desktop.ini + `assets/blue-folder.ico`. It is untested on a real Windows box.

## APK: the truth
- A Quest `.apk` cannot be compiled in the Claude sandbox: it has no Android SDK, and the SDK download host is blocked.
- Quest Browser is the only WebXR runtime on the headset, so an APK must be a TWA wrapper that opens a **hosted HTTPS** copy.
  1. Upload `dist/` to any HTTPS host (GitHub Pages, Netlify).
  2. `set HOSTED_URL=https://your.host/path` then `build.bat apk` (uses Bubblewrap; needs JDK 17, accepts SDK download on first run).
  3. `adb install -r apk-build\app-release-signed.apk`
  PWABuilder (pwabuilder.com) can also package the hosted URL. These APK steps were not run here.

## Maps (all textures 256x256; `?tex=128|512` to compare)
1 Grassy field (gorillas, red-green figure, tiny creatures) / 2 Chunky rooms / 3 Red corridor + climbable tower /
4 Cliff ledge + red chunk / 5 Black & white (scribble crawler) / 6 777 Toys corridor (Russian text, blue creature, face) /
7 Void grid (coordinates, gold/black hands, black-square glitches) / 8 Library (portal loops back to 1).

## Things added beyond the brief
- Stalkers freeze when you look at them and move when you look away (maps 1-3, 5, 6, 8); gorillas/blue creature chase.
- "Echo": a delayed copy of your own movement follows you and vanishes when watched.
- Distortion slider (`?dist=0..1`): comfort control for flashing/warp. Fear drives audio distortion and visuals.
- Placeholder props, missing-texture cubes, wireframe portal frames and a debug HUD for the raw-build feel.

## Known gaps
Not tested on a real headset or Windows. Creatures ignore walls. Map 8 portal needs climbing the shelves.
Only desktop + headless Chromium were exercised here.

## Update 2: reworked from the two reference clips (watched every 0.5 s)
- Creatures: dense black/white scribble bodies with blank black egg heads, red meander glyph arms, clown / skull / grinning-gorilla / toothed-maw faces,
  extra arms, wet breathing, random head snaps (some turn fully backwards), faces stretch as they get close.
- Your arms are now the long flat pointed red-glyph blades from the video (no hands), gold/black in the void.
- Hard-cut colour grades (greyscale / red / blue), chunky macroblock smear, desktop camera roll (never in VR).
- New textures: rust + blood concrete, confetti ball pit, road-map carpet, teal tile void, strata cliff, camo ground, flesh.
- Wet squelches on every hand slap, rasping breath and throat growls that scale with fear.
- Captions reuse lines from your clips ("where's the other guy go", "it's behind you run", "toyman require toy", "Ему это нужно").

## Getting the APK without a local Android SDK (GitHub does the build)
1. Put this folder in a new GitHub repo (branch `main`). 2. Settings > Pages > Source = "GitHub Actions".
3. Actions tab > "Build APK" > Run workflow. 4. Download `Thursday-VR-apk` from the run, then `adb install -r app-release-signed.apk`.
The workflow (`.github/workflows/build-apk.yml`) was written but never executed in the authoring sandbox, so expect to fix a step or two.
It signs with a throwaway debug key; use your own keystore for a store release.

### APK note (Quest immersive apps)
The cloud build uses Meta's Bubblewrap fork and publishes the site as `<your-username>.github.io` (repo of that exact name), because Quest only launches an
immersive app when `https://<host>/.well-known/assetlinks.json` matches the APK signing key. The key is regenerated every build, so uninstall the old APK before installing a new one.
