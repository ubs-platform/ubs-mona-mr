#!/usr/bin/env bash
# Builds and pushes the images of the given apps (default: every releasable app)
# in one `docker buildx bake` run, so dependency installs and the build run once
# per platform instead of once per app. See docker-bake.hcl.
set -euo pipefail

# Platforms to build/push. Covers amd64 servers, 64-bit ARM (Apple Silicon, Raspberry Pi OS 64-bit)
# and 32-bit ARM (Raspberry Pi OS 32-bit / armhf).
PLATFORMS=${DOCKER_PLATFORMS:-linux/amd64,linux/arm64} # ,linux/arm/v7 yi sonra eklerim şu an elimde raspberry pi yok...
BUILDX_BUILDER_NAME=ubs-mona-multiarch-builder
DOCKER_PUSH_BY_PLATFORM=${DOCKER_PUSH_BY_PLATFORM:-0}
SCRIPT_DIR=$(dirname "${BASH_SOURCE[0]}")
PACKAGE_DOCKER_JSON=package.docker.json

normalize_platform() {
    printf '%s' "$1" | tr '/' '-'
}

create_stable_package_manifest() {
    jq 'del(.version) | .iksir.childrenVersionTag = null' package.json > "$PACKAGE_DOCKER_JSON"
}

cleanup_stable_package_manifest() {
    rm -f "$PACKAGE_DOCKER_JSON"
}

# Every target compiles the full releasable list, so releasing a single app
# still reuses (and refreshes) the cache of a full release.
ALL_APPS=$("$SCRIPT_DIR/releasable-apps.sh" | tr '\n' ' ')
if [ "$#" -gt 0 ]; then
    TARGET_APPS=("$@")
else
    read -r -a TARGET_APPS <<< "$ALL_APPS"
fi

for APP in "${TARGET_APPS[@]}"; do
    case " $ALL_APPS " in
        *" $APP "*) ;;
        *) echo "$APP is not a releasable app (see tools/releasable-apps.sh)."; exit 1 ;;
    esac
done

APP_NAME=${TARGET_APPS[0]}
source "$SCRIPT_DIR/project-info.sh"

TAG_SUFFIX="$VERSION$VERSION_TAG"
# One cache ref for all apps, kept in the first app's repository.
CACHE_REF="$DOCKER_ORGNAME/$IMG_PREFIX${ALL_APPS%% *}:buildcache"

if [ "$DOCKER_PUSH_BY_PLATFORM" = "1" ]; then
    if printf '%s' "$PLATFORMS" | grep -q ','; then
        echo "DOCKER_PUSH_BY_PLATFORM=1 requires a single platform in DOCKER_PLATFORMS."
        exit 1
    fi

    PLATFORM_SLUG=$(normalize_platform "$PLATFORMS")
    TAG_SUFFIX="${TAG_SUFFIX}-${PLATFORM_SLUG}"
    CACHE_REF="${CACHE_REF}-${PLATFORM_SLUG}"
fi

# Ensure a buildx builder capable of multi-platform builds exists (docker-container driver).
# docker/setup-buildx-action already provides one of these in CI; this is mainly for local use.
docker buildx inspect "$BUILDX_BUILDER_NAME" >/dev/null 2>&1 || docker buildx create --name "$BUILDX_BUILDER_NAME" --driver docker-container
docker buildx use "$BUILDX_BUILDER_NAME"

create_stable_package_manifest
trap cleanup_stable_package_manifest EXIT INT TERM

echo "start to build & push ${TARGET_APPS[*]} as :$TAG_SUFFIX for platforms: $PLATFORMS"
set -x
APPS="$ALL_APPS" \
IMAGE_REPO_PREFIX="$DOCKER_ORGNAME/$IMG_PREFIX" \
IMAGE_TAG_SUFFIX="$TAG_SUFFIX" \
PLATFORMS="$PLATFORMS" \
CACHE_REF="$CACHE_REF" \
CACHE_EXPORT_APP="${TARGET_APPS[0]}" \
    docker buildx bake --file docker-bake.hcl --push "${TARGET_APPS[@]}"
set +x
