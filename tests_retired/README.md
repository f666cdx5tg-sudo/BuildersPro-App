# Retired tests (Oct 26 2026, v6.2.1)

These 36 tests were written for earlier versions and no longer describe how BuildersPro
should behave. Stan retired them so that a failing test always means a real problem.

Why each one is out of date:
- 34 check a specific old version number (e.g. "version is 4.43") and/or a screen that
  was later redesigned on purpose (punch status cells you tap, the shopping list without
  cells, the Subs | Clients phone-book switch, the Job Sections menu, the silent sync pill).
  Every other check in them passed on v6.2.0 before they were retired.
- test_v343 flagged the invisible tap area over Punch "Status" cells as an overlap —
  that cell-is-the-button design was asked for (Oct 2026).
- test_v383 was a one-off investigation script, not a pass/fail test.

They are kept here (not deleted) for reference. They do not run.

# Retired Dec 6 2026 (v6.9.69)

15 more tests were moved here after a full run. Each was checked by hand against the current
app; none points to a broken feature.

- test_continuity, test_v616, test_v6119, test_v6120: written for the old CloudKit record sync
  and its GitHub-token sync bar. Since v6.9.0 the apps share one iCloud Drive file
  (state-shared.json). In a plain browser the old sync call does nothing, so these could
  never pass again. The new sync is covered by test_v670_drive_sync, test_v690_one_file
  and test_v6933_sync_page.
- test_v631_versions_money, test_v641_home_still: expected Money Left on Home with pennies
  ($9,293.90). Since v6.9.43 the three On Site tiles always stay on one row, so a big figure
  shows short (-$9,294 / $49.9K) and tapping it shows the full amount. That change was on purpose.
- test_v346, v347, v348, v358, v382, v399, v424, v425, v611: v3.x and v4.x checks of screens
  that were later redesigned on purpose (old shopping confirm sheet, 3-icon rows, Edit+Send
  menu, Spaces button, old ••• option buttons, Subs | Clients switch). They fail because
  the old buttons are gone, not because anything broke.
