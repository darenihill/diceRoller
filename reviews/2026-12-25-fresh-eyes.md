Changed: yes

# Fresh eyes: newcomers try it blind (2026-12-25)

Three helpers who read no files or history used the same build as the stories:

- **Priya, 31, on a phone (390 px),** making a die of names and a die of lunch
  places, keeping them for Friday and sending them to a coworker.
- **Tomás, 44, on a tablet (1180×820),** running a family game night.
- **Wen, 57, red-green colorblind, large text (412 px),** playing Risk.

Priya and Wen reached every goal; Tomás missed one, reading last game's
numbers. What pleased them: dice already out on opening, Enter adding a name
and keeping the box ready, Undo on every removal, "Keep both / Replace it", the
link opening for a coworker with no account, and states said in words, not only
in color. Pictures: `dice-roller/2026-12-25/review66/fresh1`, `fresh2`, `fresh3`.

They asked 43 questions. A separate helper with DECISIONS.md, DESIGN.md and
GOAL.md open sorted them; each is in `reviews/fresh-eyes-asked.md`.

| Kind | Count | Examples |
|---|---|---|
| Decided and clear | 21 | hold takes two taps, "Yatzee", the total on Roll |
| Decided but unclear | 11 | several names at once, held dice still count |
| Bug | 6 | below; 5 fixed, 1 left |
| Never thought of | 5 | below, as ideas |

## Bugs fixed

1. **History's tabs moved** as each tab had its own height, so a tap where Stats
   had been closed the panel. History now keeps one height.
2. **History gave word dice a 0** ("Sam, Pizza: 0"). Left out, as Roll and
   Frequency already do.
3. **Tapping a face with Text open seemed to do nothing**: its box was below the
   screen. It now scrolls into view.
4. **A saved game's name went after a reload**, with the same dice out. It comes
   back. A game opened from someone's link still loses it: that needs the name
   stored with the dice.
5. **The Target hit example was cut off** at large text.
6. **Removing one of two identical faces had no Undo.** The sorting helper found
   this one in the code, beside Priya's question about a removed face.

## Made clearer

The new-face box says "Like Sam, Ana, Max" (a list already made several faces,
but nobody could tell). Help names the padlock and the gear, says held dice
still count, that Clear all leaves games and History, and that Save is for a
changed game or one from a link. The app says "this device" everywhere it said
both "phone" and "device". The Privacy page keeps the owner's own words.
A test from 2026-11-08 kept "lock" and "gear" out of Help; it now allows them
in brackets after the button's name, since the buttons show only the picture.

## Left as is

- The round button covers the name on a tapped die. It clears after 5 seconds,
  and moving either is a visible redesign.
- Tapping a face opens Color, not its words: the owner's pick (2026-10-16).
- One removed face has Undo only: a word is quick to retype.
- On the tablet, two fingers landing together did nothing. Emulated touch only,
  not confirmed on a real one.

## Ideas, not built (Dice Roller is on Maintain)

Skip a face without deleting it; dice colors in Table view; keep the last total
after a reload; order the built-in games; follow the phone's light or dark.

## Design tweaks built

None.

## Standards applied

- Undo | Die settings, remove one of two identical faces | Before: it went with no Undo | After: Undo, as for any other face
- Plain names | Help and Stats | Before: "this phone" and "this device" for one thing | After: "this device"

## Suggested next goals

- **A game opened from a link keeps its name after a reload.** Small; it changes
  what is saved with the dice, so it wants its own pass.
