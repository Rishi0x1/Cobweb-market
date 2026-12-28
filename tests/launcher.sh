#!/bin/sh
# Run the actual launcher against fake release responses and Docker commands.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -f "$work"/.cobweb/version "$work"/start.sh "$work"/docker "$work"/curl "$work"/calls; rmdir "$work"/.cobweb "$work"' EXIT
cp start.sh "$work/"
cd "$work"
export PATH="$work:$PATH"
cat > curl <<'END'
#!/bin/sh
echo check >> calls
test "$RELEASE" != offline || exit 1
echo "https://github.com/Rishi0x1/Cobweb-market/releases/tag/v$RELEASE"
END
cat > docker <<'END'
#!/bin/sh
echo "${COBWEB_VERSION:-none} $*" >> calls
case "$*" in
  info) test "${FAIL:-}" != engine ;;
  *pull*) if [ "$4" = pull ] && [ "${FAIL:-}" = pull ]; then exit 1; fi ;;
  *port*) echo 127.0.0.1:3000 ;;
esac
if [ "${FAIL:-}" = health ] && [ "${COBWEB_VERSION:-}" = "$RELEASE" ] && [ "$4" = up ]; then exit 1; fi
END
chmod +x curl docker
export RELEASE=1.3.0
run() {
  : > calls
  sh ./start.sh "$@" > /dev/null 2>&1
}
reject() {
  if run "$@"; then echo "Unexpected success: $*"; exit 1; fi
}
version() { test "$(cat .cobweb/version)" = "$1"; }
run --check
test "$(cat calls)" = check
run
version 1.3.0
RELEASE=1.10.0
run --notify
version 1.3.0
run --offline
if grep -Eq 'check|yml pull' calls; then exit 1; fi
export FAIL=pull
run
version 1.3.0
grep -q '^1.3.0 .*yml up' calls
FAIL=health
reject --update
grep -q '^1.10.0 .*yml up' calls
grep -q '^1.3.0 .*yml up' calls
version 1.3.0
unset FAIL
run --update
version 1.10.0
RELEASE=1.9.9
run
version 1.10.0
for RELEASE in offline 2.0.0-rc1 1.2.3/v99.0.0 2.0 ''; do
  reject --check
  run
  version 1.10.0
done
reject --unknown
mkdir .cobweb/lock
reject --offline
rmdir .cobweb/lock
echo invalid > .cobweb/version
reject
echo "Launcher checks passed"
