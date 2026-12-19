# Release and Version Notes

## NPM Library Publishing

`npm run xr -- publish-libs` builds PEER libraries and runs `npm stage publish`
for each package. Use an npm CLI that supports `npm stage` (check
`npm stage --help` locally; the release workflow installs npm 12.2.0).
Staging defers 2FA to approval and does
not make the packages publicly available. XR prints npm's output, including
stage IDs; review pending packages with `npm stage list` and publish them with
`npm stage approve <stage-id>` (requires 2FA).

Use `npm run xr -- publish-libs --direct` for the previous `npm publish` behavior.
The `xr:publish-libs` script also accepts `--direct` after `--`. Both modes retain
the configured tag/access and `XR_NPM_PROVENANCE=true` behavior. Existing release
workflows calling `publish-libs` now stage packages; approval must happen before
consumers can install those versions. Publishing errors exit XR with a nonzero
status; XR does not fall back to direct publishing.

After source changes, rebuild the checked-in CLI with `npm run rebuild-xr`
(with TypeScript 6, use
`npm run rebuild-xr -- --ignoreDeprecations 6.0 --strict false` to retain XR's
pre-TypeScript-6 non-strict defaults and allow its existing `baseUrl`).
Run the isolated, registry-free regression tests
with `node --test tools/publish-libs.test.js`.

## Multi-Architecture Images

Images are built by `docker buildx bake` from `docker-bake.hcl`, one target per app. `tools/release-apps.sh [app...]` drives it (`release-all-apps.sh` and `release-app.sh` are wrappers); `tools/releasable-apps.sh` is the single list of released apps. Only the Dockerfile's final stage depends on `APP_NAME`, so `npm ci`, the per-platform runtime install, and the build of every releasable app run once per platform and are shared by all targets. Keep `APP_NAME` out of the earlier stages: a declared `ARG` changes the cache key of every later `RUN`. All apps share one registry cache ref, `<first app>:buildcache`, written by one target. `sharp` is a production dependency, so the target-platform install already provides its native binary to every image.

The deploy-version workflow publishes `linux/amd64`, `linux/arm64`, and `linux/arm/v7` separately. Set `DOCKER_PUSH_BY_PLATFORM=1` for `tools/release-apps.sh`; `tools/publish-all-manifests.sh` then creates the canonical multi-platform image manifest. Platform-specific registry caches prevent concurrent builds from overwriting one shared cache.

## Docker Package Manifests

Release scripts create a temporary ignored `package.docker.json`, stripping version-related fields before the build. Dockerfiles copy that file so a version-only change does not invalidate the `npm ci` layer. The release script removes it on exit.

## Versions

Mongoose 9 uses MongoDB driver 7, which refuses servers older than MongoDB 4.4. Upgrade any Mongo server still on 4.2 before deploying images built with it; local compose files use `mongo:4.4`, the one-step upgrade from 4.2 data.

`tools/update-versions.sh` updates only `ENGINE5_VERSION` because this repository produces the `@ubs-platform` packages. When modifying dependencies, use exact package names collected from the relevant repository's `libs/*/package.json`, not a scope-wide match. Image tag suffix behavior is controlled by root `package.json` `iksir.childrenVersionTag`.
