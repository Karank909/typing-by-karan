#!/usr/bin/env bash
# Serves the two builds the tests use: dist on :8765 and dist-test (guest mode) on :8766.
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
for pp in "dist 8765" "dist-test 8766"; do set -- $pp
  python3 -c "import socket,sys;s=socket.socket();sys.exit(s.connect_ex(('localhost',$2))==0)" && (cd "$ROOT/$1" && setsid nohup python3 -m http.server $2 >/dev/null 2>&1 &)
done; sleep 1
