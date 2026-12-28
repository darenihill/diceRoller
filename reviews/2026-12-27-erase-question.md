# Erase question names everything it takes (2026-12-27)

Raised by the hub from a read of the code, and confirmed: "Erase all" empties
everything the app keeps on the device except the metrics switch, but its
question named only games, rolls, pictures, Recently deleted and stats.

- It now also names the dice on screen, your default dice, saved rolls and
  your settings. Parts that are empty are still left out.
- Any saved value the question has no words for counts as a setting, so one
  added later can't be missed.
- What gets erased is unchanged.
- Left for the wording standard: Help's "Erase everything" line leaves out
  saved rolls, default dice and the dice on screen.

Tests: src/test/eraseEverything.test.tsx.

Pictures (390 px phone): 67dcaf50814bff727b6d5dd5cd2ff266 215b0fe5f169be5822899cd7e222745b
