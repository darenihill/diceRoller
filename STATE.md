Next: Large text, zoom and keyboard pass; Recently deleted and the Undo bar inside open dialogs are built, waiting for the release 105 pull request (Daren merges); the 2026-12-05/06 code review's fixes are live since release 104: Undo with a die's settings open no longer blanks the app, and a backup with no default dice keeps yours (reviews/2026-12-07-neon-fixes.md); the 2026-11-28/29 code review's fixes are live since release 103; so are the 2026-11-21 code review's six findings: two open tabs no longer wipe saved games, landing pages carry their own description, a backup that doesn't fit changes nothing, plus three small ones (reviews/2026-11-23-neon-fixes.md); the 2026-11-14 polish pass is done and live since release 102 (the Roll button's last total fades while the dice tumble); the 2026-11-14 deep review is done (stories, Kano, trunk test: saving a roll under a name already in use now says "Replaced Sword (was 2d6+3)" with Undo), its fix live since release 102; DECISIONS.md's Idea choices refreshed from the hub (2026-11-14); Daren's own step: in Google Analytics keep data 2 months and turn Google signals off (Send Google less); the 2026-11-11 deep review is done (stories, STRIDE, privacy: Custom Faces shows one face card a row until two fit, Color/Icons/Text and the phone menu tiles keep their words whole at 200% text, and the Privacy page still matches what is sent), its fixes live since release 101; release 99 landed the phone bottom sheets, Send Google less, the Privacy page with the Page metrics switch, Erase everything, the first visit's die buttons and Catan's Robber note.

# State

- 2026-10-07: trunk-test review (Dispatch-Item custom-dice-roller/lens-trunk-test-1).
- 2026-10-07: standard-components polish (Dispatch-Item custom-dice-roller/polish-ui-components-1).
- 2026-10-22: four-lens review: stories, cognitive walk, Kano, trunk test (Dispatch-Item custom-dice-roller/lens-stories+cognitive-walk+kano+trunk-test-1).
- 2026-10-22: forms and input polish (Dispatch-Item custom-dice-roller/polish-ui-forms-1).
- 2026-10-23: four-lens re-walk after the new features; all 2026-10-22 must-haves closed (Dispatch-Item custom-dice-roller/lens-stories+cognitive-walk+kano+trunk-test-1).
- 2026-10-22: goal check, jobs + HEART + working backwards (Dispatch-Item custom-dice-roller/goal-check-goal-jtbd+goal-heart+goal-backwards-1). Goal stays.
- 2026-10-23: goal check again after the seven builds (Dispatch-Item custom-dice-roller/goal-check-goal-jtbd+goal-heart+goal-backwards-1). Goal stays.
- 2026-10-24: big table view, a Table view switch in the menu (Dispatch-Item custom-dice-roller/ask-2026-10-24-build-owner-2026-ab85e3).
- 2026-11-06: reorder custom faces: grip, drag, arrow keys, Undo (Dispatch-Item custom-dice-roller/ask-2026-11-05-build-owner-2026-152784).
- 2026-11-07: Sort dice after each roll, a Customize switch, off by default (Dispatch-Item custom-dice-roller/ask-2026-11-06-build-owner-2026-1cdb93).
- 2026-11-07: games in two columns; a sentence stays one face (Dispatch-Item custom-dice-roller/ask-2026-11-06-build-owner-2026-f8cad3).
- 2026-11-06: deep review, stories walk + STRIDE security + top apps, with fixes (Dispatch-Item custom-dice-roller/lens-stories+security+top-apps-30).
- 2026-11-06: feedback and motion polish, pressed look on every button (Dispatch-Item custom-dice-roller/polish-ui-feedback-9).
- 2026-11-08: phone menu groups with word, shape and tint (Dispatch-Item custom-dice-roller/ask-2026-11-02-build-owner-2026-66edb6).
- 2026-11-07: stories, security and SCAMPER review; backup keeps the newest switches, Usage Stats survives a damaged backup, metrics switch names Google Analytics (Dispatch-Item custom-dice-roller/lens-stories+security+scamper-30).
- 2026-11-08: one name per thing: word list in DESIGN.md §7, about 45 labels and messages, shorter Help, landing pages fixed (Dispatch-Item custom-dice-roller/ask-2026-11-08-build-owner-2026-561938).
- 2026-11-08: Save fills in a name, selected (Dispatch-Item custom-dice-roller/ask-2026-11-08-build-owner-2026-fa277a).
- 2026-11-08: tap a History roll to put its dice back out; typed rolls go back in the roll box (Dispatch-Item custom-dice-roller/ask-2026-11-08-build-owner-2026-91e7df).
- 2026-11-08: goal check, jobs + HEART + working backwards; goal stays (Dispatch-Item custom-dice-roller/goal-check-goal-jtbd+goal-heart+goal-backwards-7).
- 2026-11-08: stories, security, inversion review; share link in an open tab loads, Help and empty screen use the button words; 3 Focus ideas (Dispatch-Item custom-dice-roller/lens-stories+security+inversion-39).
- 2026-11-08: History shows each roll as small dice (Dispatch-Item custom-dice-roller/ask-2026-11-08-build-owner-2026-0bc531).
- 2026-11-09: stories, laws of UX and privacy review; metrics off fetches nothing from Google and clears its cookies, a backup can't turn metrics on, focus returns to the menu button (Dispatch-Item custom-dice-roller/lens-stories+laws-of-ux+privacy-42).
- 2026-11-09: stories, impaired, cognitive walk and top apps review; a double tap can't throw away Undo, games and dice removed in a row come back together, Remove picture has Undo (Dispatch-Item custom-dice-roller/lens-stories+impaired+cognitive-walk-45).
- 2026-11-10: stories, security and privacy review; Enter in Save keeps the menu shut, the Undo bar moves under an open dialog, die settings tabs wrap at large text, share-link names checked as they read (Dispatch-Item custom-dice-roller/lens-stories+security+privacy-48).
- 2026-11-11: Catan's Robber note: a 7 with Catan or Cities & Knights on the top line shows what to do above Roll, until the next roll (Dispatch-Item custom-dice-roller/ask-2026-11-11-build-owner-2026-37107e).
- 2026-11-11: first visit opens the first die's buttons, once per phone (Dispatch-Item custom-dice-roller/ask-2026-11-11-build-owner-2026-5e59b8).
- 2026-11-11: Erase everything at the bottom of Usage stats: asks first, counts what goes, keeps the metrics switch, opens like a first visit (Dispatch-Item custom-dice-roller/ask-2026-11-11-build-owner-2026-cb4c17).
- 2026-11-11: Privacy page, Help line and the Page metrics switch with a What's sent link (Dispatch-Item custom-dice-roller/ask-2026-11-11-build-owner-2026-e0ae89).
- 2026-11-11: Send Google less: rolls send dice count and mode only, no session_start, no second sender; Privacy page updated (Dispatch-Item custom-dice-roller/ask-2026-11-11-build-owner-2026-ddd619).
- 2026-11-11: deep review of stories, STRIDE and privacy; face cards one a row until two fit, Color/Icons/Text and phone menu tiles fit at 200% text, Privacy page checked true (Dispatch-Item custom-dice-roller/lens-stories+security+privacy-51).
- 2026-11-14: deep review of stories, Kano and the trunk test; a saved roll replaced under its name says so, with Undo (Dispatch-Item custom-dice-roller/lens-stories+kano+trunk-test-54).
- 2026-12-21: one Undo bar in every app: the bar sits inside an open dialog above its buttons, faces added or moved use it too, and Recently deleted keeps deleted games, cleared History and Clear all's dice for 30 days (Daren's card "Give every app the same Undo bar?").
