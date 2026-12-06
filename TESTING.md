# Testing BuildersPro

## Quick check (about 1 second, no browser)

    python3 tools/quick_check.py

- Every inline script in `index.html`, `desktop.html` and `beta/index.html` parses. A typo that would
  stop the app from starting fails here and shows the line number.
- All three apps have the same version number (`check_versions.sh`).
- The Supabase sync logic unit test (`test_v6937_supabase_logic.js`) passes.

Run it after every edit. The full run below also starts with it.

## Full browser suite

    bash tools/run_all_tests.sh              # everything
    bash tools/run_all_tests.sh 4 scout rent # only tests with "scout" or "rent" in the name, 4 at a time

- Runs in a scratch copy, so nothing in the repo changes.
- Runs 2 tests per CPU core at once (at least 4). The tests mostly wait on timers, not the CPU.
- A test that fails gets one more run by itself. If it passes then, it shows as **FLAKY**, which is a
  timing slip and not a bug. If it fails again it shows as **FAIL**, with its first failing checks.
- Ends with the slowest tests and a total.

Setup (once): `pip install playwright pillow && python3 -m playwright install chromium`

Settings:
- `BP_BOOT_MS=4000 bash tools/run_all_tests.sh` sets how long tests wait after a page loads. The
  default is 2.7 s. The page is ready in under 1 s, but the app's last start-up timer (autoPull) fires
  at 2.5 s and can redraw what a test just set up, so the wait must stay above that.
- `BP_FIT_PAR=1` makes the layout audit (`test_fit_audit.py`) check its 15 screen sizes one at a
  time instead of 4 at once.

## Writing a test for a new version

- Compare the version with `CUR_VERSION` (read from `index.html`) instead of typing `'6.9.70'`. Then
  a release never needs test edits.
- After `goto(...)` wait `BP_BOOT_MS`, not 3–6 seconds.
- When a feature is changed on purpose, update the old test or move it to `tests_retired/` and add
  a line to its README saying why. A failing test should always mean something is really broken.

## On GitHub

`.github/workflows/tests.yml` runs the quick check on every push. The full browser suite runs when
`index.html`, `desktop.html`, `beta/`, a test or `tools/` changed. You can also start it from the
Actions tab with Run workflow.
