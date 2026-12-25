Changed: yes

# Match the best apps: open a game, get something back (2026-12-24)

The main flow (roll, read, hold, roll again) was compared on 14 November and
has not changed, so this pass took the next most used one: Menu, Games, tap a
game; and the screen that grew most since then, Recently deleted. Walked at
390×844 with three saved games and four deleted things on the release 109
branch. Screenshots are in the project files under
`dice-roller/2026-12-24/top-apps/`.

## Compared with

| App | The same step there |
|---|---|
| Apple Photos | Deleted photos wait in Recently Deleted for 30 days, with Recover ([Apple](https://support.apple.com/en-us/104967)); the album also shows how many days each has left ([iDownloadBlog](https://www.idownloadblog.com/2020/04/20/number-days-left-deleted-photos/)) |
| Google Photos | Trash keeps an item 30 days, then it is gone for good ([Google](https://support.google.com/photos/answer/6128858?hl=en)) |
| Google Drive | Trash keeps files 30 days, and can be emptied by hand ([Google](https://support.google.com/drive/answer/2375102?hl=en)) |

## Step by step

| Step | Today | Against the best apps |
|---|---|---|
| Open Games | Your games first, then Popular games, two to a row (`before-1-games-top.png`) | Matches: your own things come first |
| Load one | One tap on the name; the bin is its own 48 px target | Matches |
| Find Recently deleted | At the bottom of Games, below 17 popular games (`before-2-games-bottom.png`); History has it too while cleared rolls wait there | Matches: a trash is a place you go to on purpose |
| Read a row | Name, what it was, how long ago (`before-3-deleted.png`) | Close: Photos says how long is left, ours how long ago. A row "29 days ago" goes tomorrow without saying so. Idea below |
| Restore | The die comes back lit, and "Dinner is back" shows (`before-4-restored.png`) | Matches: you see where it went |

## Fixed

- The empty screen said "What you delete or clear waits here", which left out
  replaced games and dice. It now says "What you delete, clear or replace waits
  here for 30 days."

## ui-check (DESIGN.md is DRAFT, so report only)

- Scope: `RecentlyDeletedModal.tsx`, one line of text. No new values, colors or
  components. No findings.

## Design tweaks built

None.

## Standards applied

None new.

## Suggested next goals

Dice Roller is on Maintain, so these stay here and are not on the Desk.

- **Say when a row is about to go**: "1 day left" on a row in its last three
  days. Confidence 60, effort S, impact low.
- **Delete one row now**, as Drive's trash allows (also in today's security
  write-up). Confidence 55, effort S, impact low.
