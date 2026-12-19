#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(dirname "${BASH_SOURCE[0]}")

for APP in $("$SCRIPT_DIR/releasable-apps.sh"); do
    echo "Publishing manifest for $APP"
    "$SCRIPT_DIR/publish-app-manifest.sh" "$APP"
done
