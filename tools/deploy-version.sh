#!/usr/bin/env bash
set -euo pipefail

VERSION=${1:-}
VERSION_TAG=${2:-}

# Rewrites package.json through a temp file, keeping jq's multi-line formatting.
update_package_json() {
    local tmp
    tmp=$(mktemp)
    jq "$@" package.json >"$tmp"
    cat "$tmp" >package.json
    rm -f "$tmp"
}

if [ "${VERSION}" != "" ]; then
    # echo "tamam"
    VERSION_BRANCH="v$VERSION"
    update_package_json --arg VERSION "$VERSION" '.version=$VERSION'
    if [ "${VERSION_TAG}" != "" ]; then
        update_package_json --arg VERSION_TAG "$VERSION_TAG" '.iksir.childrenVersionTag=$VERSION_TAG'
    fi
    git add .
    # Re-running the same version leaves nothing to commit; that is not an error.
    git diff --cached --quiet || git commit -m "Version upgrade to $VERSION"
    git push
    # git switch -c $VERSION_BRANCH
    # git push --set-upstream origin $VERSION_BRANCH
    npm run xr publish-libs
    "$(dirname "${BASH_SOURCE[0]}")/release-all-apps.sh"

else
    echo "Version is needed"
    exit 1
fi
# git switch master
