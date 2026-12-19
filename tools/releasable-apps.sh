#!/usr/bin/env bash
# Prints the apps that get released as Docker images, one per line.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

for APP_DIR in apps/*/; do
    basename "$APP_DIR"
done
