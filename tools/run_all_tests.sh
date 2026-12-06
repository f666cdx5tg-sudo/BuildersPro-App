#!/bin/bash
# Runs every active test (test_*.py in the repo root) — several at a time, each on its own port,
# in a scratch copy so nothing in the repo is touched. Prints one line per test and a total.
#
# Usage:  bash tools/run_all_tests.sh [parallel] [name ...]
#   parallel  how many at once (default: 2 per CPU core, at least 4 — the tests mostly wait on timers,
#             and a timing slip from running many at once is caught by the solo retry below)
#   name      only run tests whose file name contains this, e.g.  bash tools/run_all_tests.sh 2 scout rent
#
# Steps:  1. quick checks (about 1 s): every app script parses, versions match, Supabase logic test
#         2. the browser tests, in parallel
#         3. any test that failed runs once more on its own: pass = FLAKY (timing), fail again = FAIL
# Env:    BP_BOOT_MS  wait after each page load in ms (default 2700: just past the app's last start-up timer at 2.5 s)
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CORES=$(getconf _NPROCESSORS_ONLN 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)
DEF=$((CORES * 2)); [ "$DEF" -lt 4 ] && DEF=4
P="${1:-$DEF}"; [ $# -gt 0 ] && shift
python3 "$ROOT/tools/quick_check.py" || { echo "Quick checks failed — fix these first (browser tests skipped)."; exit 1; }

WORK="$(mktemp -d)"
# copy everything except git history and the old native exports (not needed by the web tests)
tar -C "$ROOT" --exclude=.git --exclude=native-legacy-export -cf - . | tar -C "$WORK" -xf -
cd "$WORK"
python3 tools/make_test_fixtures.py >/dev/null
ls test_*.py | sort -V > all.txt
if [ $# -gt 0 ]; then pat=$(printf '%s|' "$@"); grep -E "${pat%|}" all.txt > list.txt; else cp all.txt list.txt; fi
[ -s list.txt ] || { echo "No tests match: $*"; exit 1; }
python3 - <<'PY'
import re
for i, f in enumerate(open('all.txt').read().split()):
    s = open(f).read(); new = str(9500 + i)
    ports = set(re.findall(r"http\.server['\"],\s*['\"](\d{4})['\"]", s)) | set(re.findall(r"localhost:(\d{4})", s)) | set(re.findall(r"PORT\s*=\s*(\d{4})", s))
    for p in ports:
        s = re.sub(r"(http\.server['\"],\s*['\"])" + p + r"(['\"])", r"\g<1>" + new + r"\g<2>", s)
        s = s.replace('localhost:' + p, 'localhost:' + new); s = re.sub(r"(PORT\s*=\s*)" + p, r"\g<1>" + new, s)
    if ports and not re.search(r"http\.server", s):   # tests that expect a server already running
        s = ("import subprocess as _sp, time as _t, os as _os, atexit as _ae\n_srv=_sp.Popen(['python3','-m','http.server','" + new +
             "','--directory',_os.path.dirname(_os.path.abspath(__file__))],stdout=_sp.DEVNULL,stderr=_sp.DEVNULL); _t.sleep(1); _ae.register(_srv.terminate)\n" + s)
    open(f, 'w').write(s)
PY
mkdir -p logs; : > logs/summary.txt
T0=$(date +%s)
echo "Running $(wc -l < list.txt) tests, $P at a time…"
xargs -P "$P" -I{} bash -c 's=$(date +%s); timeout 600 python3 {} > logs/{}.log 2>&1; echo "$? {} $(( $(date +%s) - s ))" >> logs/summary.txt' < list.txt

# a failure gets one more try on its own (no other tests competing for the CPU)
: > logs/retry.txt
awk '$1!=0 {print $2}' logs/summary.txt | sort -V | while read t; do
  if timeout 600 python3 "$t" > "logs/$t.retry.log" 2>&1; then echo "$t" >> logs/retry.txt; fi
done

pass=0; flaky=0; fail=0; skip=0
while read rc t secs; do
  if grep -q '^SKIPPED' "logs/$t.log"; then echo "SKIP  $t"; skip=$((skip+1))
  elif [ "$rc" = 0 ]; then echo "PASS  $t  (${secs}s)"; pass=$((pass+1))
  elif grep -qx "$t" logs/retry.txt; then echo "FLAKY $t  (failed with others running, passed alone)"; flaky=$((flaky+1))
  else echo "FAIL  $t"; grep -E '^\s*FAIL |Error:' "logs/$t.retry.log" 2>/dev/null | head -3 | cut -c1-160 | sed 's/^/        /'; fail=$((fail+1)); fi
done < <(sort -k2 -V logs/summary.txt)
total=$(wc -l < logs/summary.txt)
echo
echo "Slowest tests:"; sort -k3 -n -r logs/summary.txt | head -8 | awk '{printf "  %4ss  %s\n", $3, $2}'
echo
echo "$((pass+flaky+skip)) of $total tests pass ($flaky flaky, $skip skipped, $fail failing) in $(( $(date +%s) - T0 ))s   (logs: $WORK/logs)"
[ "$fail" -eq 0 ]
