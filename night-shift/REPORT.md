# Meadow night-shift report

Nothing was committed. `HEAD` is still `05f5f51`, nothing was pushed, and Vercel and Supabase are unchanged.
Everything below is in the working tree, ready for you to keep or throw away.

Screenshots: [undo-toast.png](undo-toast.png) · [search-modal.png](search-modal.png) · [jarvis-commands.png](jarvis-commands.png)

---

## 1. Sync accuracy fixes

1. **Stopped the two-device push loop.** When a device pulled a newer cloud copy, it merged and then always uploaded the result again, even when the cloud already had the same data. Now a device only uploads when it adds something the cloud does not have; otherwise it just remembers that it is in sync.
2. **Stopped a second loop from the focus timer.** Each device keeps its own focus timer (a running timer on the phone is not a change the computer should upload or copy). The timer is now left out of the sync fingerprint and comparison, so two devices with different timers stay quiet.
3. **Stopped a loop from saved days off.** The count merged from one side only, so two devices with different counts kept uploading back and forth. Now each side's saved days plus its covered days are added up, shared covered days are taken away, and the result stays between 0 and 5. All 5 saved days survive at the cap, and a day off earned or used on one device shows on the other.
4. **Backup time merge.** The newer "last export" time now wins from either side, so two different times cannot cause extra uploads.
5. **Every change goes to sync.** Settings (name, rhythms, currency, weight unit), theme, accent colour, background photo, welcome banner, focus timer, PDF reading progress, flashcard review ratings, Jarvis undo, backup import and Start fresh now all save and push. Before, many of them saved only on that device.
6. **Reading progress is stamped and synced.** Page turns and PDF page-count updates in the book reader now get an edit time and sync.
7. **Flashcard reviews are stamped.** Reviewing a deck now edits the deck time so the newer review wins sync instead of being overwritten.
8. **Start fresh clears the cloud too.** Old items get deletion marks, so they do not come back from the other device on the next sync.
9. **Backup import, sample restore and Jarvis undo are sync-safe.** Restored items get a fresh edit time and their deletion mark is cleared (so they stay back). Items removed by the restore get deletion marks (so they stay gone). Profile changes (theme, name, welcome banner) made by Jarvis undo are stamped too. A revived item is stamped newer than its old deletion mark, even when delete and undo happen in the same millisecond.
10. **Habit ticks merge one day at a time.** Each tick now stores its own time. An untick writes a per-day mark and a habit edit time. A tick on another day can no longer undo an untick, a newer tick on the same day wins, and ticking again right after unticking gets a time above the mark. Old ticks stored as just "true" still work. Jarvis tick and untick now follow the same rules.
11. **Water and sleep can go down across devices.** Each day now has an edit mark, so lowering water from 5 to 4 on your phone wins over an older 5 on your computer. Old days without marks keep the highest value as before.
12. **"Revert last sync" is now sync-safe.** It marks items removed by the revert as deleted (so they stay gone on other devices), gives items that come back a fresh edit time, and clears their old deletion marks. It then uploads the exact state the app holds (after its own streak check), so the next sync does not do an extra pass.
13. **Smaller sync snapshot.** The "last pushed" copy used to store a second full planner (including photos) in browser storage. It now stores a short fingerprint, which saves a lot of space and helps avoid "storage is full". Old snapshots convert automatically. State checks now make one light copy instead of several deep copies.
14. **No retry loop if storage is full.** The final "did anything change during push?" check now works even if the snapshot write failed or is in the old format.
15. **Safer merge and load.** A broken or partial cloud copy with empty wellness maps no longer crashes merge. Network failures show a plain "Could not reach sync" message. Loaded or imported data gets a checked profile back: bad name, theme, currency, weight unit, accent colour, background and books goal fall back to safe values.
16. **Revert backup fixed.** The "before sync" backup is now saved in every branch where a cloud copy replaces local changes, so "Revert last sync" always goes back to the right copy.

## 2. Glitch fixes

1. **Calendar week view:** events with a start time and no end time were invisible in week view. They now show at their start time (default 25-minute block). The all-day row check was simplified.
2. **Notes:** older notes with date-only times sorted wrong (NaN) and showed one day early. Mixed old/new notes now sort correctly and show the right day.
3. **Gym header:** it always said "You moved four for four" when the weekly goal was met, even with a different goal. It now shows the real count and goal ("Goal met — 5 of 5 sessions").
4. **Gym personal bests:** weights were rounded to whole numbers. Both the PR list and the "top lift" mini card now keep one decimal (e.g. 179.7 lb).
5. **Money icon:** the budget card used a `wallet` icon that did not exist, so it showed a sparkle. Added a real wallet icon.
6. **Sidebar level name:** "Level 5 · Evergreen" was cut to "Evergr…". It now wraps cleanly.
7. **To-do import:** "Choose another file" attached the drop-zone drop handler twice, so a drop could process the file twice. Fixed.
8. **Settings data text:** it said "No account, no cloud, no peeking" even though sync exists. Now explains local storage plus optional sync.
9. **Toasts:** toasts ignored clicks and could not hold an Undo button. They are now clickable and can show an action button.
10. **Water glass buttons:** their labels now say what a click will do ("set water to 2 glasses", "clear water log") instead of only naming the glass.
11. **Offline service worker:** install now waits for the cache work, and one missing file no longer cancels the whole offline cache (each file is cached on its own). Cache is `meadow-planner-v27`; it pre-caches 33 files, including the two new modules, and more responses join the cache as you browse.
12. **Top bar on narrow screens:** the top bar overflowed on phones before this work (390px and below) and again between 601 and 680px once Search was added. The streak and XP pills now hide at 720px and below (they stay in Garden & trophies), and Search sits beside Quick add. The bar fits at every width from 320 to 1280.

## 3. New additions

1. **Undo for deletes.** Deleting a to-do, event, habit, workout, deck, goal, journal page, expense, note or a book without a PDF shows an "Undo" button in the toast for 7 seconds. Undo puts the item back at its old place, clears its deletion mark, and gives it a fresh edit time above the delete mark so the item survives sync on every device.
2. **Delete button on every To-do row.** You can now delete a to-do straight from the list (with Undo), not only from the edit dialog.
3. **Quick add as a calendar event.** The Quick add dialog now has "Add as event" next to "Add to-do". It reads the same natural text and creates an event with that date, a one-hour time block, category, and a toast. The calendar jumps to that date if you are on it.
4. **Real app icons.** Added `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` and `apple-touch-icon.png` (180), drawn from the existing seedling logo. Wired into `manifest.json`, `index.html` and the service worker cache, so "Add to Home Screen" and install get a proper icon instead of a blank one.
5. **Better offline loading.** When offline, the service worker now returns the HTML page only for page loads; other missing files fail cleanly instead of loading HTML.
6. **Search anything (Ctrl+K, Cmd+K or /).** The Search button in the top bar (and in the More sheet on phones) looks through to-dos, events, notes, goals, books, journal pages, habits, workouts, flashcards and expenses in one place. It ignores capitals and accents, every word must match, and title matches rank first. Each result shows a short detail line. Click a result to open it: a to-do, event, note, goal, habit, workout or deck opens its edit dialog; a book with a PDF opens the reader; a journal result opens Journal and scrolls to the matched page with a soft highlight; an expense opens Money on that month. Press Enter to open the first match. You can also add what you typed as a new to-do or event straight from the search box; Meadow reads the date, time, category and priority from your words. The dialog also fits landscape phones without a hidden action row, and the PDF reader gives up the keyboard while Search is open above it.
7. **Calendar export (.ics).** Settings → Your data → Export calendar (.ics) saves `meadow-calendar-YYYY-MM-DD.ics` with all your calendar events. Timed events keep local start and end times, all-day events use whole dates, and titles, places, notes and categories are included with proper escaping and line folding. Open the file in Apple Calendar, Google Calendar, Outlook or another calendar app. It is a one-time copy: later changes in another calendar app do not come back to Meadow.
8. **Daily spending guide.** The Money budget card now shows about how much you can spend per day for the rest of the month, based on what is left and the days left (for example, "About $115.83 a day for the 8 days left this month"). It shows only on the current month, when a budget is set and money is left.

## 4. What was checked

- `node --check` on every planner JS file and `sw.js`: pass.
- Logic tests (25 checks): wellness shape repair, merge with broken cloud data, restore/revive marks, Start fresh marks, Undo survival, week view event without end, gym goal text, PR decimals, note sorting/dates, wallet icon: all pass.
- Wellness merge tests (8 checks): newer down/up water, sleep, unmarked max, repeats stable: all pass.
- Two-device sync test with a fake Supabase client (22 checks): first upload, no repeat upload from the same device, merge from second device, no ping-pong pushes after settling, delete stays deleted, edits reach the other device, revert backups saved, undo theme and Start fresh profile survive the next merge, no sync errors: all pass.
- New merge and sync test (53 checks): day-off token earn/spend/cap from either side, habit untick against a tick on another day, newer tick on the same day, old "true" ticks, two devices with different focus timers and tokens settle with no extra uploads, timer-only change stays local, revert keeps removed items gone and restores deleted items on both devices, revert after streak spending makes no extra pass and the cloud matches the app state, bad profile fields are reset, water glass labels: all pass.
- Feature logic tests (27 checks): search empty/unknown/case/accent/multi-word/ranking/snippet/group caps/HTML escaping/dialog markup/untitled note text; calendar .ics envelope, escaping, CRLF, line folding at 75 octets, all-day and timed events, missing or backwards end times, stable and unique UIDs, loose or invalid times, midnight end times, empty state; budget-per-day hint for the current month and no hint for past months, over budget or no budget; journal entry anchor; top bar and Settings markup: all pass.
- Existing tests rerun after the new work: sync tests (53 + 22 checks), wellness tests (8 checks), night tests (25 checks), Jarvis tests and audit (79 checks): all pass.
- Preview browser tests: all 12 views open with no page errors; delete then Undo restores the to-do with a fresh edit time, count back to 8, no leftover deletion mark; habit tick is stored as a time; untick writes a mark; an immediate re-tick gets a time above the mark and clears it; typing "untick habit Morning stretch" to Jarvis removes the tick and writes a mark and habit time; water glass labels match their action and clicking lowers the count.
- Preview browser tests for the new features: Search opens from the top bar button, Ctrl+K and /, with the cursor in the box; "study" found 2 to-dos, 1 event and 1 goal; clicking a to-do opened Edit to-do with "Review cell signaling notes"; empty search had both add buttons disabled; "zzzqqqxx" showed "No matches" and Add as to-do saved "Zzzqqqxx"; "Coffee with friend tomorrow at 4pm" plus Add as event saved an event on 2026-12-25 from 16:00 to 17:00; a note result opened Edit note; "groceries" found 2 expenses and opened Money; Money showed "About $115.83 a day for the 8 days left this month"; Settings Export calendar produced a `text/calendar` file of 4,010 bytes with the right toast; no top bar overflow at 320, 360, 390, 480, 600, 601, 640, 680, 720, 721, 760, 768, 900, 1024 and 1280 (pills show again at 721); the search dialog fits at 320, 360 and 390 with all three buttons visible; opening Search from the phone More sheet closes the sheet behind it; service worker cache is `meadow-planner-v27` with 33 pre-cached files (37 entries after browsing) and an active worker; the desktop search dialog screenshot was viewed and looks clean.
- Audit-fix checks in the preview browser: a past journal entry found through Search opens Journal, scrolls into view and gets the highlight class; the Search dialog fits a 667×375 landscape screen with all buttons visible and no card scroll (desktop and 360px portrait also have no card scroll); a test PDF was uploaded to open the reader, Ctrl+K opened Search above it, Tab stayed inside the dialog, Escape closed only Search while the reader stayed open, and a second Escape closed the reader. No page errors.

### Not checked

- **Real two-device sync against Supabase** was not run because it needs your signed-in account (no credentials were used). Two-device tests use the real sync code with a fake Supabase client.
- The preview host returned 403 for the browser's manifest fetch in its console (a preview proxy quirk); `page.request` and the local server return 200 for `manifest.json` and all icons. The live Vercel site was not tested because nothing was deployed.
- The 53-check test's revert-after-streak case exercises the push path, but a live midnight rollover with a background sync was not observed in the browser.

## 5. Files changed

Modified:
- `src/planner/sync.js` — compact hashed snapshot, migration, push-loop fix, per-device timer left out of state checks, day-off token merge, newer backup time, backup in all merge branches, habit ticks merged per day, wellness merge marks, revert made sync-safe, robust `mergeMaps`, friendly errors, test connector.
- `src/planner/core.js` — `wallet` icon, wellness shape repair, profile field cleanup, `reconcileRestoredState` (items + profile, revive stamp above old delete mark).
- `src/planner/main.js` — `commitLocal` pushes every direct save, `removeWithUndo` + toast actions with edit time above delete mark, quick-add-as-event and shared add-event helper, reading progress/ratings stamped, habit tick time / untick mark, Jarvis undo/backup import/fresh start/sample restore via `reconcileRestoredState`, sync apply runs streak check, import double-listener fix, Search wiring and shortcuts, calendar export action, journal jump.
- `src/planner/jarvis-engine.js` — habit tick and untick follow the same day-mark and edit-time rules as the habit buttons; latest round moved shared matchers to `jarvis-utils.js` and wired in the 120-command skill pack, looser spoken input, word numbers and topic help.
- `src/planner/jarvis.js` — latest round: 5 voice alternatives with retry, runtime commands (repeat, mute/unmute, clear chat), wider undo words, calendar export hook, new chips, hint and welcome text.
- `src/planner/main.js` — added the `exportCalendar` hook for Jarvis.
- `src/planner/views-plan.js` — week view start-only events, delete button on to-do rows.
- `src/planner/views-grow.js` — real gym goal text, PR decimals in list and mini card, water glass labels.
- `src/planner/views-life.js` — note sort/date fix, Settings data copy, budget per-day hint, Export calendar button, Search and Calendar export help entries, anchor ids on past journal entries.
- `src/planner/book-reader.js` — the reader ignores keys while a dialog is open above it (so Search owns Escape, Tab and Space).
- `src/planner/modals.js` — Quick add copy and "Add as event" button, Search dialog and live result list, short-screen dialog class.
- `src/planner/views-core.js` — Search button in the top bar and Search item in the phone More sheet.
- `src/planner.css` — toast action button styles, clickable toasts, sidebar level wrap, search pill, phone/tablet top bar pill hiding.
- `src/planner-modals.css` — Search dialog styles, compact landscape-phone layout.
- `src/planner-life.css` — daily spending guide style, journal search-hit highlight.
- `src/planner/core.js` — also the `search` icon.
- `sw.js` — cache `meadow-planner-v28` (was v27 in the earlier round) with the new modules from every round, install waits for cache, per-file cache, icons cached, navigation-only offline fallback; 36 pre-cached entries, all files exist.
- `manifest.json`, `index.html` — PNG icons + apple-touch-icon.

New (untracked):
- `src/planner/search.js` — planner-wide search (ranking, accents, multi-word, group limits, snippets).
- `src/planner/export-ics.js` — calendar .ics builder (escaping, folding, all-day and timed events, time checks, midnight end times, unique UIDs).
- `src/planner/jarvis-utils.js` — shared Jarvis text matchers plus spoken-number, homophone, duration, politeness and filler parsing.
- `src/planner/jarvis-skills.js` — 120 new Jarvis commands, their handlers, topic help and loose-command fallbacks.
- `assets/icon-192.png`, `assets/icon-512.png`, `assets/icon-maskable-512.png`, `assets/apple-touch-icon.png`
- `night-shift/REPORT.md`, `night-shift/undo-toast.png`, `night-shift/search-modal.png`, `night-shift/jarvis-commands.png`

## 6. Your choice

1. Sync accuracy fixes (`sync.js`, `core.js`, the sync parts of `main.js`, the habit tick/untick changes in `jarvis-engine.js`).
2. Glitch fixes, Undo deletes and quick-add-as-event (`views-*`, `main.js`, `modals.js`, CSS).
3. App icons, offline service worker and merge/load cleanup (`manifest.json`, `index.html`, `sw.js`, new PNGs, profile cleanup in `core.js`).
4. New features: Search, calendar export, daily spending guide (`src/planner/search.js`, `src/planner/export-ics.js`, the search/export parts of `main.js`, `modals.js`, `views-core.js`, `views-life.js`, CSS, `sw.js`, `search` icon in `core.js`).
5. Jarvis commands and flexible voice (`src/planner/jarvis-utils.js`, `src/planner/jarvis-skills.js`, `jarvis-engine.js`, `jarvis.js`, the `exportCalendar` line in `main.js`, `sw.js`). Because `jarvis-engine.js`, `jarvis.js`, `main.js` and `sw.js` also hold earlier-round changes, commit the whole set together or cherry-pick the hunks.

To keep only some groups, commit those files and revert the rest. To throw everything away: `git checkout -- .`, then remove the four new PNGs and the `night-shift/` folder.

## 7. Known limits left as they are

- Real two-device Supabase sync still needs a quick live check on your phone and computer after you approve a commit/deploy.
- The focus timer stays per device on purpose; it is not copied between devices.
- Flashcards merge as one deck: two devices reviewing different cards at the same time can lose one side's reviews (newer deck wins).
- Water and sleep days saved by the old app version without edit marks keep the highest value.
- Deleting a book that has a PDF still asks for confirmation and has no Undo, because the PDF file is removed from the device.


---

## 8. Jarvis upgrade: 120 new commands and flexible voice (latest round)

### What was added

- **120 new commands** in `src/planner/jarvis-skills.js` (`SKILL_COMMANDS`, 120 unique entries), grouped as:
  - **Planning (12):** brief me; what should I do next; how did today go; wrap up my day; how busy is my week; next free day; days until a date or holiday; days until an event; where an event is; how long an event is; give me a tip; help with a topic (14 topics).
  - **To-dos (18):** set/clear due date; set/clear time; raise/lower priority; duplicate; find; high-priority list; category list; due today/tomorrow; no due date; complete all due today; move overdue to today; focus on a task (starts the focus timer); count open; clear notes.
  - **Events (10):** set category; clear note; set duration (or “make X 90 minutes long”); duplicate one week on; what’s on a weekday; weekend; month; start time (keeps duration); extend; count this week.
  - **Habits and wellness (14):** complete all habits; clear today’s ticks; streak for a habit; is a habit done; last done; times this week; habits left; best streak; log a breathing session; count breathing sessions; “I slept from 11pm to 7am”; sleep this week; spoken water set (“set water to five”); reset water.
  - **Study and focus (10):** minutes per subject this week; what did I study yesterday; focus sessions this week; study streak; remaining study goal; timer length; add minutes to timer; timer subject; last session length; when I last studied.
  - **Gym (9):** personal records; volume this week; workouts this week; when I last did an exercise; remove an exercise from the last workout; set an exercise weight; add a note to the last workout; last workout length; workouts left for the gym goal.
  - **Money (12):** spend today/this week/last month; biggest expense; category breakdown; what I bought today; daily spending guide; increase/decrease budget; remove budget; change expense category; change expense amount.
  - **Notes (6):** replace body; search; pinned list; duplicate; empty; count.
  - **Goals (6):** progress (e.g. reading goal); due this week; completed count; reset progress; reduce progress; set why.
  - **Books (7):** pages left; current page; pages today/this week; finished list; set author; search shelf.
  - **Flashcards (5):** list cards; card count; set card back; quiz me (opens the deck with the most due); due count.
  - **Journal (5):** entry for a day; page count and streak; mood this week; clear today’s gratitude; add to gratitude.
  - **Settings/general (6):** export calendar (.ics); set name; theme; XP to next level; gym goal; accent colour.
- **Flexible spoken and typed input** (`src/planner/jarvis-utils.js`):
  - Strips leading/trailing politeness and fillers: “can/could/would you please”, “I want you to”, “I’d like you to”, “go ahead and”, “um/uh/erm”, “please/thanks/for me/right now”, repeated-word stutters, trailing commas left by “please?”.
  - Word numbers and homophones: zero to ninety-nine, hundred, thousand, “a couple/a few/a dozen”, and sound-alikes (“to/too” = 2, “for” = 4, “ate” = 8, “won” = 1). Works for expenses, durations, water, goals, budgets, sleep, pages.
  - Spoken cents (“spent twelve fifty on coffee” = $12.50), “seven and a half hours”, “half an hour”, “a couple of hours”, “fifteen hundred”.
  - Word-number durations now pass through study logs, workouts, timer starts and the task/time parsers.
  - Input keeps the speaker's own words: the old word-swapping step (for example "work out" → "workout") was removed so saved titles and note text are not rewritten.
  - Holidays in date questions (Christmas, New Year, Halloween, Valentine’s Day).
  - New loose routes handled before the generic fallbacks: water without a verb, spoken sleep, spoken reading pages, “I’m on page N of <book>”, “<thing> was $N” / “paid N for <thing>”, “put <event> on my calendar <when>”, “remind me about”, “jot down / write down”, reading/sleep with words, “what’s my plan for today”, generic “worked out for 45 minutes”.
- **Voice reliability** in `src/planner/jarvis.js`:
  - Speech recognition asks for up to 5 alternative transcripts per result. If the first transcript is not understood (unknown reply or route question) and nothing changed, Jarvis tries the next transcripts, uses the first one it understands, and updates the user bubble to show what it actually understood.
  - Runtime commands: “say that again / repeat”; “be quiet / mute / stop talking” and “start talking / unmute”; “clear chat / new conversation”.
  - More undo words: “go back”, “put it back”, “scratch that”, “reverse that”, “take it back”, “undo the last thing”, “revert”.
  - Better voice error messages for unsupported language and bad grammar; “aborted” stops silently.
  - New example chips (“Brief me”, “What should I do next?”, “How much did I spend today?”, “Quiz me”), new hint, welcome text, and expanded `help` plus `help with <topic>`.
  - Calendar export hook wired through `main.js` so “export my calendar” downloads the .ics file.
- **Sync-safe edits:** every new edit command stamps `updatedAt` on the changed item (tasks, events, expenses, goals, workouts, books, decks/cards, journal) and `updatedAt` on the profile for budget or name changes. Water and sleep commands write `wellness.updated` day marks. Bulk habit tick and untick write tick times, `habitday:<id>:<day>` tombstones and habit edit times like the habit buttons. “Complete all tasks due today” stores a numeric `Date.now()` completion time. New items from loose commands carry numeric `createdAt`/`updatedAt` stamps.
- **Service worker:** cache moved to `meadow-planner-v28` with `jarvis-utils.js` and `jarvis-skills.js` added (36 pre-cached entries, all exist).

### What was checked in this round

- `node --check` on `sw.js` and every `src/planner/*.js`: pass.
- New catalog test (120 checks): every one of the 120 commands on a fresh sample state. Queries leave state unchanged and do not fall back; edits report a change (two deliberate no-op cases allowed: moving overdue when none exist, clearing gratitude when none is saved); actions call the review/export hooks. 120/120 pass.
- New flexible-input test (54 checks): spoken numbers, homophones, spoken durations, politeness/filler stripping, stutter collapse, spoken cents, loose water/sleep/reading/calendar/expense/task/note routes, word-number goal progress, holidays, help topics, unknown-flag behavior, cancel: 54/54 pass.
- New state test (49 checks): exact stored values and types for the main edits (due dates stay `YYYY-MM-DD` strings, times `HH:MM`, priority moves, bulk complete counts, event duration/start/extend/duplicate, habit ticks, sleep 11pm–7am = 8, breathing count, timer +5 min = 1800 s, exercise removal/weight, workout note, budget maths, expense category/amount, note replace/duplicate/empty, goal reset/reduce/why, author, card back, gratitude, name, calendar hook, exact week/month counts, money totals, gym volume, pages this week, study goal remainder, next free day, mood average): 49/49 pass.
- Sync-safety test after the audit pass (39 checks): every new edit category (task due/time/priority/category/notes/duplicate, event category/duration/notes/start/duplicate, expense amount/category, goal why/reduce/reset, exercise weight/removal, workout note, book author, card back, gratitude add/clear, budget change/remove, name) keeps its edit after merging with a stale second device. Water set, water reset (newer) and sleep marks beat older marked values. Habit complete-all after an untick stays ticked across merges; clear-ticks stays cleared against a stale remote (no tick resurrection). Complete-all-due-today stores numeric `completedAt` types and survives a merge. “How did today go?” counts the completed seed task as 1 done; “remember to call mom” stays a to-do; “buy two glasses of water” stays a to-do; note text keeps “work out”; “I drank too glasses of water” still logs 2. 39/39 pass.
- Regression tests after the fixes: Jarvis suites 120/120, 54/54, 49/49, 39/39, audit 79/79, `jarvis-test4` 0 fails, `jarvis-test`, `jarvis-test2`, `jarvis-test3` exit 0; features 27/27; sync tests 53 + 22 all pass; night tests 25 + 8 all pass; `node --check` on all planner JS and `sw.js` pass.
- Preview browser checks (loaded over the active preview host):
  - Service worker cache `meadow-planner-v28` active; fresh page loads `jarvis-utils.js` and `jarvis-skills.js`.
  - Chat opens from the Jarvis button; chips show the new examples; hint shows the new copy.
  - Typed “set water to five” set water to 5 with an Undo button.
  - Voice-alternative retry: a nonsense first transcript with the alternative “what did I spend today?” replied “You spent $64.20 today across 1 expense.” and the user bubble changed to the transcript that worked.
  - “duplicate task Call Grandma” added the copy (8 → 9), “go back” restored 8; “remove my budget” set 0, “put it back” restored 1200.
  - “say that again” repeated the previous reply; “be quiet” set voice off and pressed=false on the speaker; “start talking” set voice on and pressed=true.
  - “help with money” returned the money examples; “what’s my streak for Morning stretch?” returned the 4-day streak; “quiz me” opened a review for Cell biology (6 of 6 ready).
  - “please add a task to buy stamps and call the bank” added the to-do (one combined title).
  - Narrow (portrait-width) screenshot `jarvis-commands.png` was viewed: chat panel, bubble text, chips and input all sit inside the panel with no clipping.
  - Preview was reset afterward: sample week restored (8 to-dos, 17 events, budget 1200, water 3), chat closed, cache `meadow-planner-v28`.
- Browser recheck after the sync fixes: “how did today go?” returned “To-dos: 1 done, 3 still due today, 4 other open”; “remember to call mom tomorrow” added the to-do “Call mom” (notes unchanged); “buy two glasses of water” added that to-do and water stayed at 3; “note that I need to work out tomorrow” saved the note with “work out” unchanged; “set water to five” then “reset my water today” set water to 0 and bumped the water edit mark (newer than before).
- Screenshot `jarvis-commands.png` was retaken after the hint change and viewed; preview was reset to the sample week (8 to-dos, 17 events, 3 notes, budget 1200, water 3, chat closed, cache `meadow-planner-v28`).
- Fixed during browser testing: `submitText` now tolerates a null second argument (defensive guard).

### Not checked

- Real microphone speech recognition was not run (the headless browser has no microphone); the alternative-transcript retry was tested by passing alternatives directly to the chat submit function.
- Spoken audio output was not heard (no audio device in the preview browser); only the voice on/off state and icon were checked.
- Real two-device Supabase sync and the live Vercel site were not tested (nothing was committed or deployed).
- The preview browser console still shows a 403 for the manifest fetch from the preview proxy (same quirk as earlier rounds); app scripts load with 200 and the app runs. No app page errors were seen in the tested flows.
- Fresh screenshots at tablet/desktop widths were not taken for this round; the viewed screenshot is the narrow/portrait layout.

---

## 9. Ten consumer features (latest round, uncommitted)

### What was added

1. **Insights view** (`src/planner/views-insights.js`, `src/planner/insights.js`): weekly dashboard with six stat tiles, a twelve-week habit heatmap with per-habit weekly dots, gentle observations, a seven-day mood strip and gratitude line, eight-week focus and movement bars, and a reading and money summary. Added to the sidebar, the mobile bottom nav More sheet and view titles.
2. **Shareable Week-in-Review card** (Insights → Share week card): draws a 1080×1350 PNG on a canvas (brand, week range, headline, six stats, daily focus bars, steadiest ritual, footer), shown in a preview dialog with Download PNG and Copy summary. Nothing is uploaded. Logic in `src/planner/insights.js`, dialog in `src/planner/modals.js`, actions in `src/planner/main.js`.
3. **Ambient focus sounds** (`src/planner/focus-sounds.js`, Study timer): Soft rain, Ocean waves and Warm hum generated live with the Web Audio API (no audio files, no network). Play/stop chips, volume slider, remembered per device in `meadow_focus_sound_v1`; never synced. Sound controls hide when the browser has no AudioContext.
4. **Focus task link** (Study timer): a to-do picker links one open task to the focus timer (`focusTimer.taskId`, stored per device like the timer). The timer card shows the linked task; finishing a session saves `taskId` and `taskTitle` on the session; the done dialog offers “Mark task done”, which completes the task (+15 XP) and clears the link. Completing the task elsewhere also clears the link.
5. **Flashcard bulk import** (`parseCardImport` in `src/planner/parsers.js`, deck editor): paste one card per line as `front | back` or tab-separated; skips blank lines, `#` comments, a “Front | Back” header line and bad lines; strips matching quotes; up to 500 cards at once. The import panel remembers pasted text while collapsed.
6. **Calendar .ics import** (`src/planner/import-ics.js`, Settings → Import calendar): reads VEVENTs from an `.ics` file (unfolded lines, all-day, floating time, TZID converted from that IANA timezone to this device's timezone when `Intl` knows the zone and otherwise kept as written wall-clock time, UTC converted to device time, escaped text, VALARM ignored, category inference), dedupes inside the file and against existing events, caps at 250, adds events after a preview dialog with notes for skipped/duplicate/recurring lines. Recurring events are added once with a note. Imported events carry numeric `createdAt`/`updatedAt`.
7. **Bills & subscriptions tracker** (Money, synced `bills` array): add/edit/delete bills (name, amount, due day 1–31, category, note), mark paid per month, due countdown, monthly total, paid/left footer. Reminders only, so spending totals do not change. Sample week seeds three bills (`bill-phone`, `bill-music`, `bill-gym`) whose ids are stripped from sync like the rest of the demo week; `bill` XP keys are stripped too. Seed sample week has a paid gym bill; deleting offers Undo.
8. **Spending forecast & last-month comparison** (`monthSpendingForecast` in `core.js`, Money): current month shows projected month-end total from pace so far, average per day, same-point-last-month spend with percentage, and budget comparison; past months show month total, previous month percentage and top category. Zero-budget shows a Set a budget link.
9. **“Big 3” daily priorities** (Today card, picker dialog, star buttons on To-do rows): up to three tasks picked for today using task field `top3Date` (synced with tasks); seed marks `t-review`, `t-legs`, `t-read` for today. Today card shows numbered rows with complete/remove controls and an empty invitation with three dashed slots; picker disables unpicked rows when three are chosen and keeps completed picks at the top; star buttons appear on To-do rows; a fourth pick is blocked with a toast. Picks reset the next day naturally because the date no longer matches.
10. **Install app experience** (`manifest.json`, topbar, Settings, More sheet, `main.js`): manifest gains `id`, `scope` and four shortcuts (Quick add, Focus room, Ask Jarvis, Insights). Captures `beforeinstallprompt`; shows a topbar Install pill at ≥1180px, a “Take Meadow with you” Settings card, a More sheet “Install app” item, and a device-aware install help dialog (iPhone/iPad, Android, desktop). `appinstalled` marks the app installed. Launch URLs `?action=quick-add|focus|jarvis|insights` open the matching surface and clean the query string.
- Supporting edits: `src/planner-extras.css` (new, last stylesheet in `index.html`), `views-core.js`, `views-plan.js`, `views-life.js`, `views-grow.js`, `views.js`, `modals.js`, `main.js`, `parsers.js`, `sync.js`, `core.js`, `sw.js` (cache `meadow-planner-v29`, 39 listed assets plus new modules; 5 new entries added), `night-shift/` screenshots.

### Fixed during this round's checks

- `views-grow.js` `renderStudy` used `today` without defining it, which made the Study view throw after the new focus-task picker was added. Added `const today = todayKey();` and rechecked Study.
- Volume handler checked `res.ok`, which `setSoundscapeVolume` does not return; the slider now updates the muted class and `aria-valuetext`, and the markup starts muted at 0. Rechecked at 0 and 55.
- `.color-choice`/`.icon-choice` radio inputs had no size and made the deck dialog scroll sideways (pre-existing; visible under the new import panel). Added `position: relative` containers and 1×1 hidden inputs in `src/planner-modals.css`; dialog `scrollWidth` now equals `clientWidth` (718 = 718).
- `.ics` category inference now recognises “focus”/“deep work” as study; added `bill: 'bills'` to sync `SAMPLE_KEY` so XP from ticking a demo bill is stripped; added `taskId: null` to blank focus timer shape.

### Checks run

- `node --check` on every `src/planner/*.js` and `sw.js`: all pass. `manifest.json` parses as JSON; every asset listed in `sw.js` exists (39 unique entries).
- Node logic tests `/tmp/meadow-plus-test.mjs` (`TZ=UTC node`): **9 groups pass** — card import parsing (header/comments/tab/quotes/bad lines/limit); ICS parsing (9 VEVENTs → 6 valid, 3 skipped, 1 recurring; folded lines, all-day, UTC, TZID, VALARM ignored, duplicate merged, limit); TZID conversion (New York winter 09:30 → 14:30 UTC, summer → 13:30 UTC, late evening shifts the date, unknown zone keeps 09:30); bills helpers and forecast (projection 465 from 150 spent on day 10, same-point 300 vs 500 full, budget over, past month, end-of-month); seed/blank shape (3 bills, 3 Big 3 picks today, blank empty); controlled week summary/heatmap/trends/text (84 cells, 8-week series, values and percentages); seed summary; sync (sample bills stripped, custom bills merged, tombstones keep deletions, newer bill wins, seed weeks collapse to empty, sample bill XP stripped, blank `taskId` null); sync conflict rules (six picks across two devices normalize to the three newest with same result on both, bill paid months union across bill edits, newer un-pay beats older paid mark and newer paid mark beats older un-pay, merge is idempotent).
- Browser checks in the full cloud browser on the active authorized preview URL (Chromium via Playwright, desktop 1360×900 and mobile 390×844):
  - **Today / Big 3:** 3 seed rows; picker shows 3 on, 4 disabled while full; removing frees all rows; re-adding returns to 3; Today card shows `0 / 3 done`; removing from Today updates to 2; adding from To-dos returns to 3; a fourth pick stays at 3. Screenshot `plus-today-desktop.png`, `plus-big3-picker.png`.
  - **Insights:** 6 stats (`To-dos done 1`, `Habits kept 11`, `Workouts 2`, `Focus time 1h 15m`, `Pages read 42`, `Mood Good`), 84 heat cells (3 future, 1 today), 5 habit rows, 6 observations, 7 mood days, 8 study + 8 movement bars, 2 life metrics, desktop grid 6 columns, mobile grid 2 columns, no horizontal overflow. Empty state after Start fresh: six zero stats, “Plant a ritual…” note, only zero/neutral observations. Screenshots `plus-insights.png`, `plus-insights-mobile.png`, `plus-insights-empty.png`.
  - **Share card:** PNG data URL 1080×1350 in preview dialog; download fired as `meadow-week-2026-12-21.png` with no failure; summary text 502 chars; preview and generated image viewed (`plus-share-card.png`).
  - **Study / focus sound / task link:** 8 task options plus “Just focus”; selecting `t-review` stored `taskId`, showed linked note; rain/ocean/off chips updated `sound` state, localStorage prefs and toasts; slider 30/0/55 updated prefs and muted state; timer completed a 25-minute session (+80 XP, session carries `taskId`/`taskTitle`), done dialog showed the linked task, and Mark task done completed `t-review` (+15 XP), cleared `focusTimer.taskId` and left the task’s Big 3 date for today. Screenshots `plus-study-desktop.png`, `plus-focus-done.png`.
  - **Deck bulk import:** toggle open/close/reopen preserved 164 chars; adding the sample added 4 cards and reported “skipped 1 line”; rows went 6 → 10; saving persisted 10 cards in state. Import panel viewed in `plus-deck-import-panel.png`.
  - **ICS import:** preview showed 3 events with dates/times/location, notes for 1 skipped entry and 1 recurring event, heading and confirm “Add 3 events”; confirming added 3 events (ids `e-…`, numeric timestamps) and navigated to Calendar with `2027-01-05` selected; importing the same file again added nothing and explained 3 duplicates plus 1 skipped entry; a text file showed “No events were found in that file.” Modal viewed in `plus-ics-import.png`.
  - **Money bills & forecast:** initial list Gym (paid), Phone, Music; monthly total `$81.99 / mo`, footer `1 of 3 paid · $49.99 still to come`; forecast `~$353.13`, `$11.39 a day across 24 days`, budget row `$846.87 under at this pace`; paying Phone marked it paid, moved footer to `1 of 4 paid`, and added 5 XP once; add Rent via form (due day 1, category home, note) gave 4 rows and `$1,031.99 / mo`; editing changed an amount and prefilled all fields; delete removed the row and Undo restored it with the tombstone cleared; previous month showed “Month at a glance”. Desktop layout grid 2 columns, mobile 1 column, no overflow. Viewed `plus-money-desktop.png`.
  - **Install:** synthetic `beforeinstallprompt` made the desktop topbar pill visible (`flex`) and Settings copy “Meadow is ready to install.”; clicking the pill prompted once and, after a dismissed choice, hid the pill and toasted; dispatching an accepted prompt from Settings prompted and toasted “Installing Meadow…”; `appinstalled` switched Settings to “You are using the installed app.” with an Installed chip and no button; with no prompt the Settings button opens the install-help dialog with 4 desktop steps. Mobile 390 hides the topbar pill, the More sheet shows 13 items including Insights first and Install app, and no view overflows horizontally. Viewed `plus-install-help.png`, `plus-install-settings.png`, `plus-more-sheet.png`.
  - **Launch shortcuts:** `?action=insights` opened Insights, `?action=quick-add` opened the Quick add dialog, `?action=jarvis` opened the Jarvis layer, `?action=focus` opened Study; in each case the `action` query was removed from the URL.
  - **All views sweep:** Today, Insights, Calendar, To-dos, Goals, Habits & wellness, Gym, Study, Journal, Books, Money, Notes and Settings each rendered with the expected title/heading and no horizontal overflow.
  - **PWA/offline shell:** service worker cache `meadow-planner-v29` active with 49 cached entries including `planner-extras.css`, `views-insights.js`, `insights.js`, `import-ics.js` and `focus-sounds.js`. Preview state was reset to the sample week afterward (8 to-dos, 17 events, 3 bills, 3 Big 3 picks, 1320 XP; local sound prefs cleared).
- Screenshots saved under `night-shift/`: `plus-today.png`, `plus-insights-900.png`, `plus-today-desktop.png`, `plus-big3-picker.png`, `plus-insights.png`, `plus-insights-mobile.png`, `plus-insights-empty.png`, `plus-share-card.png`, `plus-study-desktop.png`, `plus-focus-done.png`, `plus-deck-import.png`, `plus-deck-import-panel.png`, `plus-money-desktop.png`, `plus-ics-import.png`, `plus-install-help.png`, `plus-install-settings.png`, `plus-more-sheet.png`, `plus-settings-desktop.png`.
- Nothing was committed or pushed; all work is in the working tree on top of `05f5f51`.

### Auditor follow-up (same round, uncommitted)

- **`.ics` TZID times:** `zonedWallTimeToLocal` in `src/planner/import-ics.js` converts `DTSTART;TZID=Area/City:...` and `DTEND` wall-clock times from that IANA timezone to the device timezone with `Intl.DateTimeFormat` (two-pass offset for DST); unknown or custom TZIDs fall back to the written wall-clock time. Verified in Node tests and with a browser import.
- **Silent at volume 0:** `masterGain()` in `src/planner/focus-sounds.js` returns `0` at volume 0 (no minimum floor). The exported `pauseSoundscapeForPage`/`resumeSoundscapeForPage` helpers are now used by a `visibilitychange` listener in `main.js` so sound pauses while the tab is hidden and resumes when it returns.
- **Trend labels on tablet widths:** `.trend-grid` collapses to one column at ≤1024px. At 900px wide, the widest x-axis label measured 31px inside a 47px column, single column, no horizontal overflow (`plus-insights-900.png`).
- **Import preview recurring count:** `handleIcsFile` now counts recurring events from the fresh (non-duplicate) events only. Browser check: second file containing the already-present recurring event plus one new event previews only the new event, says “1 event is already in your calendar and will be skipped.”, and shows no recurring note.
- **Big 3 sync cap:** `normalizeTop3Picks` in `src/planner/sync.js` runs after every merge and keeps at most three tasks per `top3Date` (newest `updatedAt`, id tie-break so both devices pick the same three); extra picks lose `top3Date`.
- **Bill payments survive sync conflicts:** `mergeBillPaidMarks` unions each bill's `paid` months from both devices even when the newer bill copy came from only one side. Un-ticking a bill now records a `paidOff[YYYY-MM]` timestamp; a newer paid mark beats an older un-pay mark and a newer un-pay mark beats an older paid mark. Browser check: Phone plan paid → `paid` numeric; un-ticked → `paid {}` + `paidOff` timestamp; re-paid → `paid` numeric + `paidOff` gone. Node tests cover four bill conflict cases and idempotent re-merge.
- **Cleanup:** removed the unused `focus-clear-task` action and the unused `ui` parameter of `modalBig3`.
- **Re-checks:** `node --check` on all planner JS and `sw.js` passes; Node test file passes 9 groups; browser flows above pass, then preview state was reset to the sample week (8 to-dos, 17 events, 3 bills, 3 Big 3 picks, 1320 XP; cache `meadow-planner-v29`).

### Not checked

- Ambient sounds were not heard (no audio output device in the browser); only that the Web Audio graph starts, `playing`/`activeId` change, and prefs persist were checked.
- The real browser install prompt, OS install flow and real iOS/Android share-sheet wording were not run; install was tested with synthetic events and the help dialog was checked on desktop only.
- Real two-device Supabase sync and cloud merge with bills were not run (sync merge/strip rules were tested as pure Node logic only).
- The real microphone/Jarvis voice loop was not retested this round.
- Manifest fetch still returns 403 through the preview proxy (known preview quirk); manifest JSON itself was validated locally. Live Vercel deployment was not tested.
- PDF books, reader and sync sign-in were not reopened this round.
