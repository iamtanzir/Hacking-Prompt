#!/usr/bin/env sh
# Launcher for macOS and Linux: works from any cwd, no install step.
#   ./run.sh stats
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$here/hp.mjs" "$@"
