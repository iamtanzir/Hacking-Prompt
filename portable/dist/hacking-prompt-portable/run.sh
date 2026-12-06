#!/usr/bin/env sh
# SPDX-License-Identifier: AGPL-3.0-or-later

# Launcher for macOS and Linux: works from any cwd, no install step.
#   ./run.sh stats
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$here/hp.mjs" "$@"
