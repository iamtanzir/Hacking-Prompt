# Hacking-Prompt app

One reader, five targets: Android and iOS through Capacitor, Windows, macOS and Linux through
Tauri 2. It shows the corpus — cases, the tool inventory with its blue-team controls, the
platform and playbook view, and the payload fixtures — and it does nothing else. No model
call, no key, no network request, no account.

The UI is plain TypeScript and one CSS file, built by Vite. Both wrappers load the same
`dist/` build, so a change to the reader reaches every platform at once.

## What is in here

| Path | What it is |
|---|---|
| `src/main.ts` | the whole UI: hash router, five views, search and filters |
| `src/styles.css` | the terminal theme, responsive down to a 360 px phone |
| `public/logo.svg` | the logo: hand-written vector, no bitmap and no watermark; also the favicon and the base for every app icon |
| `src/generated/corpus.json` | the data, generated — never edit by hand |
| `scripts/export-corpus.mjs` | builds that file from the repository, and `--check` fails when it is stale |
| `capacitor.config.ts` | Android and iOS: app id `dev.hackingprompt.app`, web dir `dist` |
| `android/`, `ios/` | the native projects Capacitor generated; commit them, build them in their own tool |
| `src-tauri/` | the Tauri 2 shell: one window, no commands, no plugins |

## Run it

Needs Node 24 or newer: the Capacitor CLI in this project requires it.

```bash
cd app
npm ci
npm run export      # refresh src/generated/corpus.json from the corpus
npm run dev         # http://localhost:5173 in a browser
npm run build       # export:check + typecheck + vite build into dist/
```

`npm run build` runs `export:check` first, so a case added to `redteam/cases.jsonl` without a
re-export fails the build instead of shipping an app that is quietly out of date.

## Desktop — Tauri 2 (Windows, macOS, Linux)

Needs Rust (stable) and the platform's webview libraries: WebView2 on Windows, WKWebView on
macOS, `libwebkit2gtk-4.1-dev` and the usual build tools on Linux.

```bash
npm run tauri:dev      # a native window on the dev server
npm run tauri:build    # installers in src-tauri/target/release/bundle/
```

The bundle targets are `.msi`/`.exe` on Windows, `.dmg`/`.app` on macOS, and `.deb`/`.rpm`/
`.AppImage` on Linux. A build produces only the formats of the host it runs on: a Windows
installer has to be built on Windows, a macOS one on macOS, and the Linux formats on Linux.
`.github/workflows/app.yml` runs all three.

## Mobile — Capacitor (Android, iOS)

```bash
npm run build
npm run cap:sync          # copy dist/ into both native projects
npm run cap:open:android  # Android Studio
npm run cap:open:ios      # Xcode
```

- **Android**: needs JDK 21 and the Android SDK. `cd android && ./gradlew assembleDebug`
  writes `android/app/build/outputs/apk/debug/app-debug.apk`. A release build needs your own
  signing key; this repository does not carry one.
- **iOS**: needs macOS and Xcode. `npx cap open ios`, then run on a simulator or a device.
  A device build needs an Apple developer team and a provisioning profile; the project is
  unsigned as committed.

The app asks for no runtime permission on either platform: it reads bundled files only.

## What a build proves

The CI artifacts are unsigned and this repository carries no signing key. The Android job
produces a debug APK, the iOS job a simulator build and the desktop jobs unsigned bundles.
They prove the app compiles and packages on each host. They do not prove it installs on a
locked-down device; that needs your own key and a test on real hardware.

The app's own version is `0.1.0` (`package.json`, the Tauri config and both native projects).
The version in the reader footer is the corpus version from the repository's root
`package.json`.

## What this app does not do

- It does not run a model, score a reply or call any API. The repository's scripts do that,
  and they need Node, which a phone does not have.
- It does not write to the corpus. It is a reader.
- It does not carry the raw transcript (`Prompt`, `update prompt`). Those files are evidence
  for a reviewer, not something to put on a phone.

## Data and licence

The data comes from the repository: code is AGPL-3.0-or-later, the corpus is CC BY 4.0.
`src/generated/corpus.json` is a copy, so both licences travel with it.
