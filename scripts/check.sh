#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later

# Keep the familiar entry point; the step list lives in scripts/auto.mjs.
#
#   ./scripts/check.sh            # every offline gate, same set as CI
#   ./scripts/check.sh --quiet    # no step headers
#
# Why a wrapper: the checks used to be bash, so a Windows box without Git Bash could not
# run them at all. `node scripts/auto.mjs check` is the same list on every host; this file
# exists so CI, AGENTS.md and muscle memory keep working.
set -euo pipefail

cd "$(dirname "$0")/.."
exec node scripts/auto.mjs check "$@"
