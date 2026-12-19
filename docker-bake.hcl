# One image per app from the shared Dockerfile stages. Normally driven by
# tools/release-apps.sh, which fills these variables from package.json.
#
#   APPS="payment" IMAGE_REPO_PREFIX=hcangunduz/ubs-mona- IMAGE_TAG_SUFFIX=10.0.1 \
#     docker buildx bake --push

# Space-separated app names; every target compiles the same list so the build
# stage is shared between them.
variable "APPS" {
  default = ""
}

# Image repository prefix, e.g. hcangunduz/tk-postral- (app name is appended).
variable "IMAGE_REPO_PREFIX" {
  default = ""
}

# Tag after the colon, e.g. 5.6.0, 5.6.0-beta or 5.6.0-linux-arm64.
variable "IMAGE_TAG_SUFFIX" {
  default = "dev"
}

variable "PLATFORMS" {
  default = "linux/amd64,linux/arm64"
}

# Registry cache shared by all apps. Empty disables the registry cache.
variable "CACHE_REF" {
  default = ""
}

# App whose target exports the registry cache; defaults to the first app. Set
# it to one of the targets actually being built.
variable "CACHE_EXPORT_APP" {
  default = ""
}

function "app_list" {
  params = []
  result = compact(split(" ", APPS))
}

group "default" {
  targets = app_list()
}

target "app" {
  name       = app
  matrix     = { app = app_list() }
  context    = "."
  dockerfile = "Dockerfile"
  target     = "runtime"
  platforms  = split(",", PLATFORMS)
  args = {
    APPS     = join(" ", app_list())
    APP_NAME = app
  }
  tags       = ["${IMAGE_REPO_PREFIX}${app}:${IMAGE_TAG_SUFFIX}"]
  cache-from = CACHE_REF == "" ? [] : ["type=registry,ref=${CACHE_REF}"]
  # The shared stages are identical for every app, so only one target exports
  # the cache; several targets writing one ref would race.
  cache-to = CACHE_REF != "" && app == (CACHE_EXPORT_APP != "" ? CACHE_EXPORT_APP : app_list()[0]) ? ["type=registry,ref=${CACHE_REF},mode=max"] : []
}
