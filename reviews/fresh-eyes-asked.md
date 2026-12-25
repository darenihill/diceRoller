# Questions newcomers asked, and where they stand

Kept so an answered question doesn't come back (deep review lens "fresh eyes").
Sorted with full context: DECISIONS.md and its Idea choices, DESIGN.md, GOAL.md.
Kinds: **decided** (and clear), **unclear** (decided, but the app doesn't say
so), **bug**, **new** (never thought of).

## 2026-12-25 (lunch picker on a phone; game night on a tablet; colorblind Risk player with large text)

| Question | Kind | Where it stands |
|---|---|---|
| Why did tapping my name show colors, not the words? | unclear | Color opens first: 2026-10-16 · Build. Words are under Text. Left |
| Why is the edit box far below the face I tapped? | bug | Fixed: it scrolls into view |
| Why must I tap Text before I can add another name? | decided | Faces show first (2026-10-28 · Build); the panels fold (owner, 2026-11-05) |
| What is the 0 box beside every name? | decided | Faces can count as a number (2026-10-12); explained above the list |
| Why does History show 0 for Sam and Pizza? | bug | Fixed: no total for word dice |
| Why is my die's name covered by a round button? | bug | Clears after 5 seconds; moving it is a redesign. Left |
| Where did a removed face go once Undo was gone? | unclear | Undo only for one face; two or more wait in Recently deleted |
| Why didn't my saved game pick up later changes? | unclear | A game is a snapshot (2026-10-22, safer saving). Help now says to Save again |
| Why does Save suggest other words than my game's name? | decided | Changed dice are named by what is in them (2026-11-08 · Build) |
| Why did the game's label go after a reload? | bug | Fixed for your saved games; a game from a link still loses it |
| Why isn't a shared game under the other person's Games? | unclear | A link opens dice, it saves nothing. Help now says to tap Save |
| What is Set default, against Save? | decided | Help has a line for each |
| Why are lunch dice under Games? | decided | Saved dice are called games (2026-11-08) |
| Why does the X keep my changes? | unclear | Edits are live; Text says "Changes save as you type". Left |
| Why is there no sign of a roll when the same face comes up? | decided | Dice shake and flicker; 3D was skipped (2026-11-07) |
| Why not type all six names at once? | unclear | You can. Fixed: the box says "Like Sam, Ana, Max" |
| Why can't I skip a face without deleting it? | new | Idea; outside Maintain |
| Why does History put dice back unrolled, with a faded total? | decided | 2026-11-08 · Build. The line now ends "ready to roll again" |
| Why does Roll show a faded 22 after loading Catan? | decided | 2026-10-25 · Build: the old total fades |
| Why did History's tabs move? | bug | Fixed: one height for all three |
| Why does the chart drop totals I never rolled? | decided | Only the dice out now get zero rows and fair marks |
| Why does "Catan (now)" count dice I made by hand? | decided | Games are grouped by faces only (owner, 2026-11-05) |
| Why does hold take two taps? | decided | 2026-10-22: tapping a die doesn't hold it |
| Where did the padlock go once held? | decided | It becomes the HELD tag, which releases (owner, 2026-11-06) |
| Does the total count held dice? | unclear | Yes. Fixed: Help says so |
| Why "Yatzee", not "Yahtzee"? | decided | 2026-11-07 · Skip (rename) |
| Why "this phone" on a tablet? | unclear | Fixed in the app: "this device". The Privacy page keeps the owner's words |
| Why do Table view's small dice lose their colors? | new | Idea; outside Maintain |
| Why does Roll forget the total after a reload? | new | Idea; outside Maintain |
| Why are the built-in games in that order? | new | Noted before in 2026-11-09-laws-of-ux.md |
| Why is Frequency inside History? | decided | Tabs, owner, 2026-11-05 |
| Why is it dark when my phone is light? | new | Dark is the default; following the phone is an idea |
| What do the pictures on a die's buttons mean? | unclear | Ring of pictures (2026-10-28). Help now names the padlock and gear |
| Why does Sort mix attackers and defenders? | decided | 2026-11-08 · Build: low to high, off by default |
| Why are attackers and defenders added together? | decided | Totals by color: watch for it (2026-10-23) |
| Why does Roll become a number? | decided | 2026-11-07 · Skip on a "Total" label |
| Why does History have no die names? | decided | Small dice instead (2026-11-08 · Build); screen readers hear names |
| Does Clear all delete my games? | unclear | No. Fixed: Help says so |
| Why did the Risk label go when I named a die? | decided | A changed set is your own (2026-10-12) |
| Why can I save as Risk beside the built-in Risk? | decided | Only your own games' names count as taken (2026-11-08) |
| Why is the Target hit example cut off? | bug | Fixed at large text |
| What are Bright rings? | unclear | Owner's name (2026-11-02). Noted in 2026-12-25-heuristics.md |
| Why is Google Analytics on by default? | decided | 2026-11-11 · Build: Privacy page, Help line and a switch |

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
