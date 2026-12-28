#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  install) command=(npm ci --ignore-scripts --no-audit --no-fund) ;;
  lint) command=(npm run lint) ;;
  types) command=(./node_modules/.bin/tsc --noEmit --incremental false) ;;
  tests) command=(npm test) ;;
  build) command=(npm run build) ;;
  *) exit 2 ;;
esac

# No host credentials, .git, runner control files, or Docker socket in the container.
# Suppress Actions workflow commands in untrusted process logs.
marker="$(cat /proc/sys/kernel/random/uuid)"
echo "::stop-commands::$marker"
trap 'echo; echo "::$marker::"' EXIT
docker run --rm --init --cap-drop ALL --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" --pids-limit 512 \
  --mount "type=bind,source=$RUNNER_TEMP/app,target=/work" --workdir /work \
  -e HOME=/tmp -e CI=true -e NEXT_TELEMETRY_DISABLED=1 \
  -e NEXT_PUBLIC_FIREBASE_API_KEY=ci-prerender-only \
  -e NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-cricket-ci \
  node:24-bookworm "${command[@]}"
