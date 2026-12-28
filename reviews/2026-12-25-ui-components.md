Changed: yes

# Polish: standard components (2026-12-25)

Lens: which screens hand-build something a standard component already does, or
bend DESIGN.md's colors, type or spacing? Third pass, after 2026-10-07 and
2026-10-19. This one looked at every window in all four themes at 390 px, then
at one and a half and double text size, and at 360 and 320 px. Pictures are in
the project files under `dice-roller/2026-12-25/review67/` (`before/`, `after/`).

## Found

| Screen | Bent | Should be |
|---|---|---|
| History, Frequency (Clean Light) | the bars' empty track was see-through white: invisible on light, so a row with no rolls was a mark on nothing | the outline-variant color |
| Custom Faces (Clean Light) | the picture button had no circle, and a white face had no edge on its white row | surface-variant fill, outline-variant edge |
| Add D&D die (Clean Light) | the card's edge was see-through white | outline-variant |
| Every text box | typed words and examples showed in the browser's own font (Arial), not Roboto | the app's font (DESIGN.md §1) |
| Every window, at large text | headings and lines grew, but the shared buttons, game names, theme names and History's small dice stayed small | text sizes that follow the browser's (the rule in `textSize.test.ts`) |
| Nine boxes | corners typed as 8 or 12 px | the shape tokens |

## Done

All of the above. At normal text size nothing moved, except Remove, Copy and
Done on a 320 px phone, which are now as wide as their words need. What looks
different there: the font in text boxes, and the bar tracks and picture button
edges, which are a little clearer on every theme and most of all on Clean Light
and Casino Felt.

Growing words needed room at large text. A second agent walked the first version
and found names cut off on small phones, and another (2026-12-27) found saved
names cut beside their bin, so:

- Games and themes go one to a row when a card gets too narrow for its longest
  word (large text on a small phone). Otherwise they stay two to a row. Saved
  games share their card with the bin, so they go one to a row sooner.
- Remove, Copy and Done drop their pictures, keep whole words, and stay one row
  of the same height.
- The Undo bar's words stop growing at 16 px, and on a phone they don't grow, so
  they say as much as they did before.
- In Recently deleted, Restore goes under a name it would otherwise squeeze.
- In RPG mode, Save and Cancel by a roll's name stop growing at 20 px;
  bigger words cut "Cancel" on a 360 px phone.

On a phone held sideways (640, 740 and 844 px wide, at one and a half and double
text size) nothing in die settings, Games, Recently deleted, Customize or RPG
mode was cut, and the windows keep the room they had (2026-12-27). The main menu
was already broken there, on the live site too: it opened above its button, so
on a phone 320 px tall its top row (Donate, Customize, Set default) was partly
off the screen, and at large text it couldn't be tapped at 360 px either. It now opens
beside the button, and scrolls when text is large.

`src/test/textSize.test.ts` now holds the shared button, the card rows, the text-box
font, the Undo bar's words on a phone, and no see-through white in these
windows, so none comes back (standard 19). It reads the styles; what fits was
measured in a browser, at 320 to 768 px with 16 to 32 px text.

## Compared with other apps

Google Keep, the Android Settings app and Gmail were the measure, from general
knowledge rather than a fresh walk: their buttons grow with the phone's text
size, and their light themes draw a visible track and edge. The web's own rule
says the same for text:
[WCAG 1.4.4](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), up
to double size with nothing lost.

## Left as is

- The main screen's bar, chips and top line keep fixed sizes: the bottom bar has
  fixed room, and the dice size setting covers the dice. Its shared buttons
  (Add die, Games, Save, Cancel) follow the text size, and on wider screens so do
  its messages.
- At double text size, History's third tab slides under the edge; the row
  scrolls, and choosing a tab brings it in.
- At normal text size on phones up to 360 px, the longest saved names
  ("Warhammer 40k") still lose their last letters beside the bin, as before: two
  to a row there is the owner's choice (2026-11-07).
- At 360 px, Color, Icons and Text take two rows without pictures.
- Theme cards keep their raw colors on purpose (DESIGN.md §9).

- On phones up to 390 px, "Loaded Warhammer 40k" ends in … beside Undo, as it did
  before; the game is on screen by then.

## Design tweaks built

- Text boxes use Roboto, like the rest of the app.

## Standards applied

- Accessibility | Every window, buttons and game names | Before: they stayed small while the words around them grew | After: they follow the browser's text size
- Accessibility | History, Frequency on Clean Light | Before: the bars' empty part couldn't be seen | After: it shows on every theme
- Accessibility | Menu, phone held sideways | Before: its top row was off the screen, out of reach at large text | After: it opens beside the button and scrolls | Pictures: 97a8de237c453178d26a1af346fd171a e5b602176b2191fdca239aa28e6d957c
- Can't come back | Styles | Before: nothing stopped a fixed text size or see-through white | After: a test does

## Suggested next goals

- **The main screen's words follow the text size too**, with room made for them
  in the bottom bar. It would change the layout, so it is an idea (Dice Roller
  is on Maintain).
