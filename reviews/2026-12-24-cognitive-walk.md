Changed: no

# Cognitive walkthrough: roll and hold, a word die, save and share (2026-12-24)

At each step: will they know what to do (**Know**), see the control (**See**),
connect it to the goal (**Link**), and see that it worked (**Done**)? Walked at
390×844 as a first visit, on release 108. ✓ yes, ~ mostly, ✗ no. Screenshots in
`dice-roller/2026-12-24/review63/cognitive/`.

**Short answer:** all three tasks can be finished. No step failed outright, so
nothing was built.

## 1. Roll, hold one, roll again

| Step | Know | See | Link | Done | Note |
|---|---|---|---|---|---|
| Open the site, tap Roll | ✓ | ✓ | ✓ | ✓ | Total lands on the button (`a1`, `a2`) |
| Hold a die | ~ | ~ | ✓ | ✓ | The first visit shows the die buttons; later visits need a tap on a die first (`a3`, `a4`) |
| Roll the rest, then Release | ✓ | ✓ | ✓ | ✓ | The held die stays, marked in words (`a5`, `a6`) |
| Add a die with + | ✓ | ✓ | ✓ | ✓ | `a7` |

## 2. Make a chore die

| Step | Know | See | Link | Done | Note |
|---|---|---|---|---|---|
| Tap a die, then Settings | ~ | ~ | ✓ | ✓ | Same hidden buttons as Hold (`b1`) |
| Custom Faces, type words, Add face | ✓ | ✓ | ✓ | ✓ | Each word appears as it is added (`b2`, `b3`) |
| Done, then Roll | ✓ | ✓ | ✓ | ~ | The word shows; with a number die beside it the Roll button says "1", the number die's total (`b4`, `b5`) |

## 3. Save, load, share

| Step | Know | See | Link | Done | Note |
|---|---|---|---|---|---|
| Menu, Save | ✓ | ✓ | ✓ | ✓ | The name is filled in (`c1`, `c2`, `c3`) |
| Menu, Games, tap Yatzee | ✓ | ✓ | ✓ | ✓ | "Loaded Yatzee" with Undo, and the name in the header (`c4`, `c5`) |
| Menu, Share | ✓ | ✓ | ✓ | ✓ | The Undo bar from the last step sits inside Share for a few seconds (`c6`) |

## Notes, not built

- Die buttons hidden behind a tap is the one step that isn't plain on a later
  visit. It was a deliberate choice, noted in earlier walks; no change.
- "Saved" covers the bottom of Games for a moment. It clears by itself.

## Suggested next goals

None new.

## Design tweaks built

None.

## Standards applied

None needed here.
