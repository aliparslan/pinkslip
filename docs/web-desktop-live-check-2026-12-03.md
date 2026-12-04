# Desktop website live check · Dec 3, 2026

A click-through of localhost:3002 at 1440×900, signed in as the local test
account (12 applications, all Applied): Jobs, a job, Today, Tracker and an
application, Search, Companies, Profile, Settings and ⌘K, in light and dark.

| # | Where | What's wrong | Fix | Status |
| --- | --- | --- | --- | --- |
| 1 | Tracker → a row | Opens `/applications/:id` inside the Today split: Today's list on the left, and the rail lights both Today and Tracker. You leave the Tracker by opening something from it. | Open it in the Tracker's own context, with the Tracker to go back to and J/K through its rows. | Fixed: `/tracker/:id` route, rail marks Tracker, Back, K/J and Esc |
| 2 | Today, nothing due | The list says "You're all caught up" while the reading pane says "Pick something to see it here." | With an empty list, leave the reading pane empty. | Fixed: blank when Today is empty |
| 3 | Application open from Today | The list pane looks dimmed. | Check whether that's deliberate; if not, remove it. | Not a fault: the empty note fading in |
| 4 | Job page, Coinbase Money Movement | Pay reads "$152K–$179300K". The posting itself says "$179,300,152". The reader also took "excluding equity and bonus" as a place. | Pay reader: reject a range whose top is far above its bottom, and skip parentheticals that aren't places. | Fixed in the reader (ranges over 10× dropped, pay notes skipped); stored jobs update when re-read |
| 5 | Jobs filter chips | The last chip ("Pinkslip can send") is cut at the pane edge with no fade, so it looks broken rather than scrollable. | Fade the edge while more chips are hidden. | Fixed: a 40 fade at the edge |
| 6 | Jobs list at 1440 | Titles cut after about 20 characters; the can-send icon and age take the rest. | Look at the default list width on wide screens and where the can-send icon sits. | Left: the title fade is deliberate; raise with your batch if it bothers you |
| 7 | Job page, network | `/apply/sends` asked for when sends are off for the account (404 in the console); a job's viewed mark is sent three times per open. | Ask only when sends are on; send the viewed mark once. | Fixed: sends asked for only when the account can send; viewed sent once a visit |
| 8 | Tracker, first load | Blank page for about two seconds, no shape while loading. | Check on in-app navigation; give it the table's shape while loading. | Not a fault: the route loading in development |
| 9 | Application page | Notes is a heavy filled grey box, unlike the rest of the page. | Quieter field, in line with the page. | Fixed: the compact field |
| 10 | Data | "San Francisco, Ca" in a location. | Location casing for two-letter states. | Left: data, for a backend session |
| 11 | Companies | The phone screen on a wide window: Back to You, centred, from the old kit | Desktop frame: Tracker's 48 toolbar with the title, the list in the reading column | Fixed |
| 12 | ⌘K closing | The list flips to "Nothing matches" while the palette fades out | Keep the list it opened with | Fixed |
| 13 | Search, no query | The reading pane says "Pick a job… press J" with no list | Blank, as Today | Left (small) |
| 14 | Settings → Account, signed out (owner, Dec 4, screenshots) | The email row looks wrong: a narrow field shoved to the right edge, a thick pink focus ring around it, and the field taller than Send code beside it. The page as a whole reads as a phone: four separate cards for one line each (Name, "Browsing as a guest", Email, Start over), the guest card is only words, Start over looks like a plain row. | Redesign the signed-out Account page as one sign-in block (Apple, then email and code) with Name and Start over below it; field and button the same height, the field filling the row. | Fixed: one sign-in card, then Name and Start over in one; compact fields focus with a fine edge and soft halo |
| 15 | Jobs list, long titles (owner, Dec 4) | The fade on a cut title stays full until the title fits, then vanishes at the last pixel. | Scale the fade to how much is hidden. | Fixed: full from 40 hidden, easing to none; re-measured once the web font loads |
