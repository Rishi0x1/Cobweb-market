#!/bin/sh
set -eu
PATH="$PATH:/usr/bin:/bin"
cd "$(dirname "$0")"
mode=${1:-auto}
case "$mode" in
  auto|--offline|--check|--notify|--update) ;;
  *) echo "Usage: start [--check|--offline|--notify|--update]" >&2; exit 2 ;;
esac

repo=https://github.com/Rishi0x1/Cobweb-market
valid() {
  case "$1" in *[!0-9.]*|'') return 1 ;; esac
  printf '%s\n' "$1" | grep -Eq '^(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})$'
}

newer() {
  awk -v a="$1" -v b="$2" 'BEGIN {
    split(a,x,"[.]"); split(b,y,"[.]")
    for (i=1;i<=3;i++) if (x[i]+0 != y[i]+0) exit !(x[i]+0 > y[i]+0)
    exit 1
  }'
}

# The first release that includes this launcher. Keep a known version for
# first runs when GitHub is unavailable but the images are already cached.
base=1.3.0
current=$base
if [ -f .cobweb/version ]; then
  current=$(cat .cobweb/version)
  valid "$current" || { echo "Invalid .cobweb/version. Expected a version like $base." >&2; exit 1; }
fi
target=$current
available=
if [ "$mode" != --offline ]; then
  # Only accept a numeric tag on this repository. Never run downloaded scripts.
  url=$(curl -fsSL --proto '=https' --max-time 12 -o /dev/null -w '%{url_effective}' "$repo/releases/latest") || url=
  case "$url" in "$repo"/releases/tag/v*) available=${url#"$repo"/releases/tag/v} ;; esac
  if valid "$available"; then
    echo "Latest release: $repo/releases/tag/v$available"
    if newer "$available" "$current"; then target=$available; fi
  else
    echo "Cannot confirm a stable release. Keeping v$current." >&2
    available=
    case "$mode" in --check|--update) exit 1 ;; esac
  fi
fi
echo "Local selection: v$current"
if [ "$mode" = --check ]; then exit 0; fi
if [ "$mode" = --notify ]; then target=$current; fi
docker info >/dev/null 2>&1 || { echo "Start Docker Desktop or the Docker engine first." >&2; exit 1; }
mkdir -p .cobweb
mkdir .cobweb/lock 2>/dev/null || { echo "Another launch is in progress. Check .cobweb/lock." >&2; exit 1; }
trap 'rmdir .cobweb/lock' EXIT
trap 'exit 1' HUP INT TERM
# A second invocation may have finished during the release check.
if [ -f .cobweb/version ] && [ "$(cat .cobweb/version)" != "$current" ]; then
  echo "Version changed during launch. Run again." >&2
  exit 1
fi

compose() {
  docker compose -f docker-compose.yml "$@"
}
launch() {
  export COBWEB_VERSION="$1" COBWEB_AVAILABLE="$available"
  echo "Starting Cobweb Market v$1"
  # Pull the entire set before replacing a running container.
  if [ "$2" = online ]; then
    compose pull --policy missing || return 1
  fi
  compose up -d --wait --wait-timeout 120 --no-build --pull never || return 1
  printf '%s\n' "$1" > .cobweb/version.tmp && mv -f .cobweb/version.tmp .cobweb/version
}
access=online
if [ "$mode" = --offline ]; then access=offline; fi
if ! launch "$target" "$access"; then
  if [ "$current" = "$target" ]; then
    echo "Startup failed. Check Docker Compose logs and the README." >&2
    exit 1
  fi
  echo "Update failed. Restoring cached v$current." >&2
  launch "$current" offline || { echo "Recovery failed. Check docker compose logs." >&2; exit 1; }
  if [ "$mode" = --update ]; then exit 1; fi
fi
address=$(compose port app 3000)
echo "Open http://$address"
echo "Stop with docker compose down (keeps your data)."
