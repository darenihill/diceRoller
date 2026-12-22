# Questions newcomers asked, and where they stand

Kept so an answered question doesn't come back (deep review lens "fresh eyes").
Sorted with full context: DECISIONS.md and its Idea choices, DESIGN.md, GOAL.md.
Kinds: **decided** (and clear), **unclear** (decided, but the app doesn't say
so), **bug**, **new** (never thought of).

## 2026-12-22 (grandparent playing Yahtzee on a phone; math teacher on a laptop; D&D player on a 360 px phone)

| Question | Kind | Where it stands |
|---|---|---|
| Why does the Roll button show the total instead of "Roll"? | decided | The total sits on the button (2026-10-25 · Build: it fades once the dice change) |
| Why does the button still show the last total when new dice are out? | unclear | It fades, but faintly; it also fades while dice tumble since release 102 |
| Why did fast taps on Roll not all count? | decided | A roll in progress ignores taps; the dice are still tumbling |
| Why is there no "roll 100 times"? | new | Idea in 2026-12-22-fresh-eyes.md |
| Why does a word die's chart say "Total 0"? | bug | Fixed: Frequency says word dice have no total to count |
| Why "furthest from fair" when the count equals fair? | bug | Fixed: only said when a total is a roll or more away |
| Why does "Number of faces" say 6 with three word faces? | unclear | Left as is; noted |
| Why is the name box tiny and Cancel cut off (360 px)? | bug | Fixed: Save this roll's name box takes its own line on phones |
| Why doesn't tapping a die hold it? | decided | 2026-10-22 · Build: tapping a die shows its buttons |
| Why "Yatzee", not "Yahtzee"? | decided | 2026-11-07 · Skip (rename) |
| Why does the menu stay open after a switch (Table view)? | unclear | Not in DECISIONS; noted |
| Why can't the ☰ button close the menu? | unclear | The sheet covers it; tap above, drag down or Back. Noted |
| Why is Table view the same on a laptop? | unclear | Not checked further this pass; noted |
| Why is RPG mode (the type-a-roll box) in the menu? | decided | RPG mode is a menu switch |
| Why no score sheet for Yahtzee? | new | Idea; outside Maintain |
| Why dots, not numbers? | new | Idea; outside Maintain |
| Why do Help and Stats say "tap" and "this phone" on a laptop? | unclear | Noted |
| Why isn't the dropped advantage die marked after a reload? | new | Small; noted |
| Why doesn't History name the saved roll used (Attack)? | new | Idea |
| Why do dice stay held after coming back next day? | decided | Dice come back as they were left |
| Why does the + button only have a tooltip? | decided | Its title gives screen readers "Add a die" |
