#!/usr/bin/env bash
# Build, serve and run every browser test. Usage: bash tests/e2e/run_all.sh [suite ...]
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."
cd "$ROOT" && npx vite build >/dev/null && VITE_ALLOW_GUEST=1 npx vite build --outDir dist-test >/dev/null || exit 1
bash "$HERE/serve.sh"; cd "$HERE"; mkdir -p shots
SUITES=${*:-"cloud safe site keep fees bills sess adm big full new ctsp ctsp_admin mist ind guide scroll alt fit wide today errs report twostep hindi shuffle kdwrap early clock mobnav course admedit"}
bad=0
for t in $SUITES; do
  out=$(timeout 400 python3 -W ignore "$t.py" 2>&1); f=$(echo "$out" | grep -c '^FAIL \|Traceback')
  if [ "$f" = 0 ]; then echo "ok    $t"; else echo "FAIL  $t"; echo "$out" | grep '^FAIL \|Error' | head -5; bad=1; fi
done
exit $bad
