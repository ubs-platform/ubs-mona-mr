#!/usr/bin/env bash
# Releases every app listed by tools/releasable-apps.sh in one bake run.
set -euo pipefail

exec "$(dirname "${BASH_SOURCE[0]}")/release-apps.sh"
