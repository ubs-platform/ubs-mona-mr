#!/usr/bin/env bash
# Releases a single app. Kept for existing callers; see tools/release-apps.sh.
set -euo pipefail

if [ "${1:-}" = "" ]; then
    echo "APP_NAME (first argument) is required."
    exit 1
fi

exec "$(dirname "${BASH_SOURCE[0]}")/release-apps.sh" "$1"
