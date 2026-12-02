Changed: yes

# The 2026-11-28/29 code review, checked at the release branch head (2026-11-30)

The reviewers (Gemini, checked by Opus) read master at 69b4262. The
2026-11-23 fixes (reviews/2026-11-23-neon-fixes.md) are only on the
release branch, waiting in release 103, so each finding was checked against
the branch head (eda9fe4). Reports are in Daren's project files under
`models/neon-review-2026-11-28/` (part 1, the Dice Roller section; part 2,
the Dice Roller 2026-11-29 section).

Tests: `src/test/neonFixes20261130.test.tsx` (6 tests), and the two-tab
browser check `scripts/two-tabs-check.cjs`.

| # | Finding | Verdict at branch head | Fix | Proof |
|---|---|---|---|---|
| 1 | High: a second tab wipes games saved in the first; just switching tabs is enough | **Already fixed by 7e7b8e9.** Real on master, not at the branch head. Every save starts from what storage holds now, so a hidden tab's autosave keeps the other tab's games | None needed | Browser check, one browser, two tabs: tab A saves "Catan night", then tab B is brought to the front and back, hidden and shown, and closed. Master: the game is gone from storage and missing from tab B's list (FAIL). Branch head: the game is in storage, listed in both tabs, and still there after a reload (PASS). Vitest: the app's own autosave on hide keeps a game another tab saved (fails with master's `useStorage.ts`, passes at head) |
| 2 | A save storage refuses says "Saved", and the game vanishes on reload. A refused game kept in memory makes later autosaves fail too | **Real at the branch head.** The 2026-11-23 fix still kept refused games on screen and in every later save | A refused save or delete changes nothing on screen and returns false. Save game closes without "Saved" and without naming the game on the top line, and the storage-full message shows. Delete offers no "Deleted … Undo" when storage refused it. The old rule ("a refused game stays on screen", in `storageFull.test.tsx` and the 2026-11-23 two-tab test) is replaced by this one | 2 tests: storage-full message, no "Saved", game not listed; a refused game isn't kept, and the next save works without it |
| 3 | A too-big restore half-imports, and the next autosave undoes the games (no `freezeSaves` on 'full') | **Already fixed by 7e7b8e9.** The import stops at the first refused write and puts back what it wrote, so storage is as it was. An autosave writing the page's games then matches storage, so freezing isn't needed | None needed | Test: after a refused restore, the next autosave leaves exactly the old games |
| 4 | Any JSON with a "version" imports and resets the dice size | **Already fixed by 7e7b8e9.** Only a backup version like "1.0" or "1.1", or a games list, counts | None needed | Test: a file with version "2.4.1" is refused and the dice size is unchanged |
| 5 | A game from a hand-edited backup can't be deleted when its key and name differ | **Real at the branch head** | Its key is now its name when saved games are read, so the Games list (which deletes by the name it shows) deletes it | Test: a game stored as "Catan" with name "Catan night" deletes |

## What changes for people

- With storage full, Save game no longer says "Saved" for a game that
  won't be there after a reload. The storage-full message with Export backup
  shows instead, and the game isn't listed.
- A game whose name a hand-edited backup changed now shows under the name
  it is stored by, and its bin deletes it.

Nothing changes in how the app looks.

## Standards applied

- Say what happened | Save game, storage full | Before: said "Saved" and listed a game that was gone after a reload | After: the storage-full message shows and the game isn't listed (`src/test/neonFixes20261130.test.tsx`)
- Undo | Games list | Before: a game from a hand-edited backup couldn't be deleted | After: its bin deletes it, with Undo as for any game (`src/test/neonFixes20261130.test.tsx`)

## Suggested next goals

None new. Dice Roller is in Maintain.
