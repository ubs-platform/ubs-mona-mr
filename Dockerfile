# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:22-alpine

# Images are built with docker-bake.hcl (tools/release-apps.sh): one target per
# app, all sharing the stages below. Only the final stage depends on APP_NAME,
# so BuildKit runs dependency installs and the build once per platform for all
# apps. Do not declare APP_NAME in an earlier stage: a declared ARG becomes
# part of every later RUN's cache key, which would split the shared stages per app.

# Build stage runs on the native host platform (no QEMU).
# npm install + TypeScript compilation are platform-agnostic so this is safe.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.docker.json ./package.json
COPY package-lock.json ./
RUN --mount=type=cache,target=/root/.npm,id=npm-build \
    npm ci --legacy-peer-deps --no-audit --no-fund
COPY . .
# Space-separated list of the apps to compile, identical for every bake target.
ARG APPS
RUN test -n "${APPS}"
RUN for app in ${APPS}; do npm run build -- "$app" || exit 1; done

# Runtime deps stage runs on the TARGET platform so native addons
# get the correct platform-specific binaries. App-independent.
FROM ${NODE_IMAGE} AS runtime-deps
WORKDIR /app
COPY package.docker.json ./package.json
COPY package-lock.json ./
ARG TARGETPLATFORM
RUN --mount=type=cache,target=/root/.npm,id=npm-runtime-${TARGETPLATFORM} \
    npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund && \
    npm cache clean --force

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-deps /app/package.json /app/package.json
COPY --from=runtime-deps /app/node_modules /app/node_modules
ARG APP_NAME
RUN test -n "${APP_NAME}"
COPY --from=build /app/dist/apps/${APP_NAME} /app
CMD ["node", "/app/main.js"]
