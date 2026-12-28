Changed: yes

# Inversion: how would we make Dice Roller as frustrating as possible? (2026-12-28)

Twenty-eight ways to madden a table, each tried on the app at 390 px, and at
360 px where size matters. It avoids most: no ads, sign-up, pop-ups, slow first
roll, surprise sounds or accidental clears. These it did a little.

| # | To make it maddening… | What Dice Roller did | What was done |
|---|---|---|---|
| 1 | Put invisible buttons on the dice | The first tap near a die's corner pressed a button nobody could see yet: remove, copy, settings or hold. With 50 dice, half of each die held it | Fixed: the first tap only shows the buttons |
| 2 | Wipe the game when the page reloads | With default dice set, a reload mid-game put all dice back to their first faces, with nothing said | Fixed: matching dice keep their faces and holds |
| 3 | Ignore what I typed and roll something else | "fireball" in the roll box: Roll rolled the old dice and said nothing | Fixed: it still rolls (owner, 2026-11-10), and says it can't read the roll |
| 4 | Carry one game's rules into the next | ADV and +5 stay on when Catan loads | Not changed: goal in the stories write-up |
| 5 | Change a die that says HELD | Held mid-roll, a die stopped on its old number, then jumped | Fixed: it shows what it rolled |
| 6 | Roll again over the result | A 2.5-second shake rolled three times | Fixed: one roll a shake |
| 7 | Put another button where Roll was | At 360 px a die's sheet covers Roll after Hold | Left: the sheet was Daren's pick (2026-11-10) |
| 8 | Open things while I scroll | A swipe over many dice opened a die's sheet | Fixed with 1 |
| 9 | Dead buttons | Saved rolls don't respond mid-roll. Roll with no dice did nothing | Roll now says "Add a die first". Saved rolls: idea |
| 10 | Move buttons under my finger | A second tap on the menu button lands on Install app | Idea |
| 11 | Throw a result away on an eager tap | A tap just after the dice land starts a new roll; the old one is in History | Idea |
| 12 | A blank page on a slow link | Blank until the script arrives | "Loading dice…" is still queued in GOAL.md |

The 2026-11-08 list, checked again: nine of its twelve rows are fixed or were
never true, hidden gestures are better (row 1 above was the hole left), an
import still has no Undo bar (what it replaces waits in Recently deleted), and
the blank page on a slow link remains.

**Why row 1 lasted since October:** the buttons woke when a finger touched the
die, before the same tap finished. Tests that click in code never touch first,
so they passed. The fix was checked with real taps: 7 dice, none pressed; 50
dice, none held.

## Suggested next goals

- **No tap wasted around a roll:** saved rolls work mid-roll as Roll does, and
  Roll ignores a tap in the third of a second after the dice land.

## Standards applied

- No lost work | Default dice after a reload | Before: faces and holds are reset | After: they stay
- Say what happened | A typed roll that can't be read | Before: the old dice roll, with no message | After: "Can't read "fireball"" with examples | Pictures: b704ad018f25af98d403436f6fba6421 951370f059d20ec57f5e9cf4e1e5fd04

Not tested: a real phone (touch, a real shake, pulling down to refresh), sound,
a phone held sideways, screen readers, light themes.
