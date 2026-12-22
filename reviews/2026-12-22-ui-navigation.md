Changed: no

# Polish: Where am I (2026-12-22)

This lens was walked today as part of the deep review (reviews/2026-12-22-stories.md,
stories 1, 4, 5 and 10, and the three newcomers in reviews/2026-12-22-fresh-eyes.md),
at 360, 390 and 1470 px on master e1d5f47. Screenshots are under
`dice-roller/2026-12-22/review57/` in Daren's project files.

Compared one flow at a time: closing a bottom sheet (Google Maps, Apple Music:
drag down, tap outside, or the button that opened it), and getting back after
a restore (Gmail's "Undo" and Google Photos' Trash › Restore, which return you
to where you were with the item shown).

## Where a user can tell where they are

- Every sheet and dialog names itself at the top (Games, History with its tabs,
  Customize, Recently deleted), and the selected tab is underlined and colored.
- The main sections (Roll, add a die, the menu) are one tap from every screen;
  each sheet closes by its ×, dragging down, tapping above it, Escape or Back.

## Where it falls short (not fixed: each changes a flow, so they are ideas)

- **The ☰ button that opened the menu sits under the menu sheet,** so it can't
  close it. Two of three newcomers looked for it. Maps and Music close a sheet
  from the button that opened it. Idea: keep ☰ above the sheet as its close.
  Effort S, impact low, confidence 60.
- **After Restore, Recently deleted stays open saying "Nothing here",** and
  Escape closes everything rather than going back to Games or History. Photos
  and Gmail go back with the item shown. Idea: return to the sheet it was
  opened from, with the restored item lit. Effort S, impact low, confidence 50.

Dice Roller is in Maintain, so these are listed here and not sent to the Desk.

## Design tweaks built

None this pass.

## Standards applied

None this pass.
