Changed: yes

# Nielsen's 10 usability heuristics (2026-12-25)

Scored per screen on the fixed build at 390 px, with the newcomers' trouble
counted in. Last scored 2026-10-26; everything that failed then now passes.
Pictures: `dice-roller/2026-12-25/review66/heur`. Pass = no problem found; ✗ = fails.

| Heuristic | Main | Menu | Die settings | Games, Save | History | Recently deleted | Customize | RPG, Table view |
|---|---|---|---|---|---|---|---|---|
| 1 Status visible | Pass | Pass | Fixed: the box for a tapped face came up off screen | Fixed: Save was off with no reason given | Pass | Pass | Pass | Pass |
| 2 Real-world words | Pass | ✗ "Set default" needs Help | Pass | Pass | Pass | Pass | ✗ "Bright rings" says little | Pass (table words) |
| 3 Undo, way out | Pass | Pass | Fixed: two edits had no Undo | Pass | Pass | Pass | Pass | Fixed: saved rolls |
| 4 Consistency | Pass | Pass | Pass | Fixed: "a save called" is now "a game called" | Fixed: tabs stay put | Pass | Pass | Pass |
| 5 Error prevention | Pass | Pass | ✗ 0 faces is put back without a word | Pass | Pass | Pass | Pass | Pass |
| 6 Recognition over recall | ✗ die buttons are pictures only | Pass | Fixed: a list of names is hinted | Pass | Pass | Pass | Pass | Pass |
| 7 Shortcuts | Pass (Space or R) | — | Pass (Enter adds) | — | Pass (tap a roll) | — | — | Pass (typed rolls) |
| 8 Minimal design | Pass | Pass | Pass | Pass | Pass (word dice lose the 0) | Pass | Pass | Pass |
| 9 Clear errors | Pass | — | Pass | Pass | — | Pass | Pass | Pass |
| 10 Help | Pass | — | Pass | Pass | — | Pass | Pass | Pass |

## What still fails, and why it stays

- **Set default, Bright rings:** the owner's names. Help explains Set default.
- **Die buttons:** the ring of pictures is the owner's pick (2026-10-28). Help
  now names the padlock and the gear, and small dice get buttons with words.
- **0 faces:** in the stories write-up, as a next goal.

## Design tweaks built

None.

## Standards applied

- Text input and the keyboard | Save | Before: Save went grey with no reason once the name was empty | After: "Type a name to save it."
- Plain names | Save, a taken name | Before: "You already have a save called" | After: "You already have a game called"

## Suggested next goals

- **Say what Bright rings does**, where it is switched on. An idea; Maintain.
