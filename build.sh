#!/usr/bin/env bash
# Thursday-VR build (Linux/macOS). Usage: ./build.sh [verify|web|run|quest|apk|all]
set -euo pipefail
cd "$(dirname "$0")"
CMD="${1:-all}"
need() { command -v "$1" >/dev/null 2>&1 || { echo "ERROR: '$1' not found. $2"; exit 1; }; }
need node "Install Node 18+ from https://nodejs.org"

verify() { echo "== verify"; node scripts/verify.mjs; }
web() {
  echo "== web build -> dist/"
  rm -rf dist && mkdir -p dist
  cp -r index.html manifest.webmanifest sw.js js vendor assets dist/
  # Windows-only blue folder icon files are still copied; harmless elsewhere.
  (cd dist && node -e "const fs=require('fs');let n=0;(function w(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=d+'/'+f.name;f.isDirectory()?w(p):n++}})('.');console.log(n+' files in dist')")
  if command -v zip >/dev/null; then (cd dist && zip -qr ../Thursday-VR-web.zip .) && echo "zip: Thursday-VR-web.zip"; fi
}
run() { echo "== serving http://localhost:8080  (Ctrl+C to stop)"; node scripts/serve.mjs 8080 ..; }
quest() {
  need adb "Install Android platform-tools and enable Developer Mode on the Quest."
  adb reverse tcp:8080 tcp:8080
  echo "Quest: open Quest Browser -> http://localhost:8080/  (localhost counts as a secure context, so WebXR works)"
  run
}
apk() {
  : "${HOSTED_URL:?Set HOSTED_URL to where you deployed dist/ over HTTPS, e.g. HOSTED_URL=https://you.github.io/thursday-vr/}"
  need java "Install JDK 17."
  [ -n "${ANDROID_HOME:-}${ANDROID_SDK_ROOT:-}" ] || echo "NOTE: ANDROID_HOME not set; bubblewrap will offer to download the SDK on first run."
  mkdir -p apk-build && cd apk-build
  npx --yes @bubblewrap/cli init --manifest="${HOSTED_URL%/}/manifest.webmanifest"
  npx --yes @bubblewrap/cli build
  echo "APK: $(pwd)/app-release-signed.apk   install: adb install -r app-release-signed.apk"
}
case "$CMD" in
  verify) verify ;; web) verify; web ;; run) run ;; quest) quest ;; apk) apk ;;
  all) verify; web ;;
  *) echo "usage: $0 [verify|web|run|quest|apk|all]"; exit 1 ;;
esac
