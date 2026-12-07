Changed: yes

# The 2026-12-05/06 code review, checked at master (2026-12-07)

The review list (Daren's project files,
`models/neon-review-2026-12-05/findings-2026-12-05.md`, Dice Roller section)
doesn't name a commit. Its line numbers match the old master, 69b4262:
- `useStorage.ts:52-58` is the old `saveConfig` that saved inside the state
  updater;
- `backup.ts:63` and `:67` are the old version guard and `keep`.

At today's master (d8781fd, release 103, merged 2 December) those lines are
different code. So each finding was checked again at d8781fd.

Tests: `src/test/neonFixes20261207.test.tsx` (4 tests). Browser checks:
`scripts/undo-settings-check.cjs` (new) and `scripts/two-tabs-check.cjs`.
Screenshots: `dice-roller/2026-12-07/undo-settings/` (`before-1`, `before-2`,
`after-1`, `after-2`).

| # | Finding | Verdict at d8781fd | Fix | Proof |
|---|---|---|---|---|
| 1 | High: Undo while a die's settings are open blanks the whole app | **Real.** Load a game from Games, which offers Undo. Open a die's settings, then tap Undo. Undo puts the old dice back, the open die no longer exists, and the settings screen reads a missing die. Result: a blank page, with the error "Cannot read properties of undefined (reading 'id')" | When the open die is gone, its settings close. The app stays on screen with the old dice back | Browser check, 390px: master FAIL (blank page, `before-2-after-undo.png`), fixed PASS (`after-2-after-undo.png`). Test: "Undo of a loaded game, with a die from it open, closes its settings and keeps the app on screen" (fails before the fix) |
| 2 | Medium: a second tab wipes games saved in the first | **Not real at master.** Fixed by the 23 November change, in release 103 | None | `scripts/two-tabs-check.cjs`: PASS. Tab A saves "Catan night". Tab B is switched to and away, hidden and shown, then closed. The game is still in storage, in both tabs' lists, and after a reload. Test: "the app's own autosave on hide keeps a game another tab saved after this one opened" |
| 3 | Low: a backup with no default dice erases this device's default dice | **Real.** Export backup writes `defaultSet: []` when there is no default. The restore wrote that empty list over this device's default | A restore only writes default dice when the backup has some | Tests: "leaves this device's default dice as they are" (fails before the fix), and "a backup that has default dice still brings them" |
| 4 | Low: an oversize backup is half imported | **Not real at master.** Fixed 23 November (writes are rolled back) | None | Existing tests: "stops at the first refused write and puts back what it had written" (`neonFixes20261123`), and "leaves the games as they were, and the next autosave keeps them" (`neonFixes20261130`) |
| 5 | Low: any JSON with `version` imports and resets the dice size | **Not real at master.** Fixed 23 November (only "1.0", "1.1" and the like count) | None | Existing tests: "a package.json-like file is refused and changes nothing" (`neonFixes20261123`), and "is refused and leaves the dice size alone" (`neonFixes20261130`) |
| 6 | Low: a game named `__proto__` disappears on reload | **Not real at master.** Fixed 23 November | None | Existing tests: "survives a reload" and "comes in from a backup" (`neonFixes20261123`) |

All existing tests pass at master (vitest 779/779 with this change).

## What changes for people

- Tapping Undo while a die's settings are open no longer blanks the app.
  The settings close and the dice from before come back.
- Importing a backup from a device without default dice keeps your own
  default dice.

Nothing changes in how the app looks.

## Standards applied

- Undo | Die settings | Before: Undo of a loaded game while a die's settings were open blanked the app | After: the settings close and the old dice come back (`src/test/neonFixes20261207.test.tsx`)
- No lost work | Import backup | Before: a backup with no default dice erased this device's default dice | After: this device's default dice stay (`src/test/neonFixes20261207.test.tsx`)

## Suggested next goals

None new. Dice Roller is in Maintain.
