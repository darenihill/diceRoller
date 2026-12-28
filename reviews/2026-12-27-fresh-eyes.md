Changed: yes

# Fresh eyes: newcomers try it blind (2026-12-27)

Three helpers who read no files or history used release 111:

- **Amara, on a phone (390 px),** first Dungeons & Dragons night, arriving on
  the d20 page.
- **Joel, on a laptop with the keyboard only,** designing a board game.
- **Mei, on a small phone (360 px), English as a second language,** opening a
  chore-dice link from their sister.

Mei reached every goal. Amara couldn't roll with advantage, which the page they
landed on promises. Joel couldn't make a blank face. What pleased them: Roll is
obvious, dice are still there next time, "Your dice are back", Recently deleted.
Pictures: `dice-roller/2026-12-27/review69/fresh1`, `fresh2`, `fresh3`.

They asked 41 questions. A separate helper with DECISIONS.md, DESIGN.md and
GOAL.md open sorted them; each is in `reviews/fresh-eyes-asked.md`.

| Kind | Count | Examples |
|---|---|---|
| Decided and clear | 13 | ADV and +2 stay set, DROPPED stamp, color opens first |
| Decided but unclear | 7 | R with a button selected, backup in Help |
| Bug | 15 | below; all fixed |
| Never thought of | 6 | below, as ideas |

## Bugs fixed

1. **The d20 and D&D pages promised something ADV doesn't do.** "With advantage
   you roll two d20s", but each page has one d20, and ADV with one die changed
   nothing and said nothing: 80 rolls averaged 9.9, against 14.8 for typed
   `d20 adv`. Both pages now say to type `d20+5 adv`, and ADV or DIS with no pair
   says "Advantage needs two of the same die. Add one with +."
2. **"Opened your default dice" and "Opened shared dice" were cut** to "Opened
   your…" on phones 360 to 375 px wide. The bar kept clear of a menu button
   that moved long ago.
3. **Typing in the roll box joined on to the last roll:** "d8" after "2d6+3"
   rolled five dice. A tap now selects what is there.
4. **A dropped 1 glowed red**, and a dropped 20 gold, as if it counted.
5. **A saved roll's text was cut:** "d20+5 adv" read "d20+5".
6. **"roll with" was read back as "rollwith"** when the box can't read it.
7. **Keyboard:** Tab left the open menu for dice behind it; More icons dropped
   focus to the top; a focused icon, or the box being typed in, sat hidden under
   Remove, Copy and Done; the ring on the two tabs was cut to a line.
8. **Dice with words but no name** were "d6" when removed and "Custom dice" in
   Recently deleted. They go by their words: "Dishes, Trash, Vacuum…".
9. **Help** named a Roll button by the box that is a + now.

## Made clear

- A first visit by a link says "Opened shared dice".
- Add with an empty box says "Type a word for the face first", and a face whose
  words you empty says it keeps them until you type.
- Help: R works while no other button is selected; a line on backups.

Tests: `src/test/review20261227.test.tsx`.

## Never thought of (ideas, not built: Dice Roller is on Maintain)

- **ADV puts out the second d20 by itself.** Today you add one or type it.
- A blank face, for board game designers.
- History naming the saved roll used (asked on 2026-12-22 too).
- A die that hasn't been rolled yet not showing 1.
- Fewer Tab stops per die (five today).
- Games saved mid-turn opening with no dice held.
- Long words not cut in the list of faces, or shrinking the die's other words.

## Design tweaks built

- The message bar is as wide as its words need on every phone, up to the full
  width. It was capped to clear a menu button that isn't there any more.

## Standards applied

- Say what happened | RPG mode, ADV and DIS | Before: with one d20 they changed nothing and said nothing | After: "Advantage needs two of the same die. Add one with +." | Pictures: 06d4c38420ca1827703f2cdd3ecd6e7d aeeb17be1250057ecb5e38e3c08f8358
- Say what happened | Message above Roll, 360 px phone | Before: "Opened your…" | After: "Opened your default dice" | Pictures: 042099ab5907492f454dc25aba6a220e cd1e307c0d6d5dc53d1bbcc7390f1a38
- Text input and the keyboard | RPG mode, roll box and saved rolls | Before: a new roll joined on to the last, and "d20+5 adv" was cut | After: a tap selects the last roll, and the button shows it whole | Pictures: effcf434438ab1608aa17d27f58050dc 7fd50b4350a021b62e4990d4b428cb8e

## Suggested next goals

- **Advantage in one tap:** ADV with a single d20 puts out the second one, with
  Undo. It changes how the button works, so it is Daren's to pick.
