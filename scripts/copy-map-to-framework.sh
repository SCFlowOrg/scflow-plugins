#!/usr/bin/env bash
#
# One-shot copy of the map view engine (plugins/map + packages/map-core)
# into the sibling scflow-app-framework repository.
#
# Layout expected (repos side by side):
#   <parent>/scflow-plugin        (this workspace)
#   <parent>/scflow-app-framework
#
# Usage: ./scripts/copy-map-to-framework.sh [--parent <dir>]
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PARENT="$(dirname "$ROOT")"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --parent) PARENT="$(cd "$2" && pwd)"; shift 2 ;;
    *) echo "Usage: $0 [--parent <dir>]" >&2; exit 1 ;;
  esac
done

TARGET="$PARENT/scflow-app-framework"
if [ ! -d "$TARGET" ]; then
  echo "error: $TARGET not found." >&2
  exit 1
fi

DEST="$TARGET/import/map"
echo "==> Copying map engine into $DEST"
rm -rf "$DEST"
mkdir -p "$DEST/packages" "$DEST/plugin" "$DEST/tests"

cp -r "$ROOT/packages/map-core" "$DEST/packages/"
cp -r "$ROOT/plugins/map/." "$DEST/plugin/"
[ -f "$ROOT/tests/map-core.test.ts" ] && cp "$ROOT/tests/map-core.test.ts" "$DEST/tests/"
[ -d "$ROOT/plugins/map-sample" ] && cp -r "$ROOT/plugins/map-sample" "$DEST/map-sample"

echo "==> Done. Copied files:"
find "$DEST" -type f | sed "s|$TARGET/||"
echo
echo "Next: in scflow-app-framework, ask to integrate import/map as the built-in"
echo "\"map\" view engine (Leaflet), then delete import/map."
