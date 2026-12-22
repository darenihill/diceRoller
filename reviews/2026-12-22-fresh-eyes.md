Changed: yes

# Fresh eyes: newcomers try it blind (2026-12-22)

Three helpers who read no files or history used a build of master e1d5f47:

- **A grandparent, 68, on a phone (390 px),** playing Yahtzee with the
  grandkids because the real dice are lost.
- **A math teacher on a laptop (1470 px), keyboard first,** projecting a
  probability lesson and making a word die of student names.
- **A D&D player on a small Android phone (360 px), tapping fast,** rolling a
  d20 with advantage +5, a longsword and a fireball, and keeping them.

All three got there. What pleased them: big readable faces, the HELD tag with
a word and a padlock, "d20 adv +5" typed in just working, the DROPPED label,
saved roll buttons that survive a reload, the fair-dice marks, a comma list
turning into faces, and plain Help. Screenshots are under
`dice-roller/2026-12-22/review57/fresh1`, `fresh2` and `fresh3`.

They asked 55 questions between them. Merged where two asked the same thing,
that is 21, which I sorted with DECISIONS.md, DESIGN.md and GOAL.md open (no
separate sorter helper; this session has that context). Each is one row in
`reviews/fresh-eyes-asked.md`.

| Kind | Count | Examples |
|---|---|---|
| Decided and clear | 7 | the total on the Roll button, tapping a die doesn't hold it, "Yatzee" |
| Decided but unclear | 6 | the ☰ button hidden under its own sheet, the menu staying open after a switch, "tap" and "this phone" on a laptop |
| Bug | 3 | below, all fixed |
| Never thought of | 5 | below, as ideas |

## Bugs fixed

1. **Word dice in Frequency** (teacher): 30 rolls of Red/Blue/Green showed
   one bar, "Total 0: 12x". Frequency now says these dice have words, not
   numbers, so there's no total to count, and points to History.
2. **"Furthest from fair" of a count that matched fair** (teacher): only
   said now when a total is at least one roll away from fair.
3. **Save this roll at 360 px** (D&D player): the name box was a 26 px sliver,
   Cancel ran off the screen and the page widened to 373 px. On phones the
   name box takes its own line, with Save and Cancel side by side under it
   (`save-roll-360-before.png`, `save-roll-360-after.png`).

Tests: `src/test/review20261222.test.tsx`. Browser checks at 360, 390 and
1470 px.

## Ideas (Maintain: listed here, not sent to the Desk)

- **Roll 10 / 100 times** for a probability lesson, straight into Frequency. Teacher. Effort M, impact medium for classrooms, confidence 50.
- **Frequency counts faces for word dice** (Red 6, Blue 4, Green 5). Teacher. Effort S, confidence 60.
- **Show Frequency full screen** for a projector. Teacher. Effort S, confidence 40.
- **The ☰ button closes the menu too,** by leaving it above the sheet. Grandparent and D&D player both missed it. Effort S, confidence 60.
- **A Yahtzee score sheet** and three-rolls-a-turn count. Grandparent. Effort L, confidence 30.
- **History names the saved roll used** ("Attack: 16"). D&D player. Effort S, confidence 50.
- **The dropped advantage die stays marked after a reload.** D&D player. Effort S, confidence 40.
- **Help and Stats say "click" and "this device" on a laptop.** Teacher. Effort S, confidence 60.

Covers: trunk-test, laws-of-ux, empty-states
