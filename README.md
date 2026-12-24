# Meadow Planner

Meadow is a calm, offline-first life planner that runs entirely in the browser with no build step. Open `index.html` (or the deployed site) and your data is saved in this browser's localStorage; PDF books live in IndexedDB.

- **Today** — a gentle overview of your schedule, rituals, to-dos, mood, movement and focus.
- **Calendar** — month and week views with events, drag-to-move and a day panel.
- **To-dos** — natural quick capture: `Organic chem review tomorrow at 5pm #study !high`. Open a to-do and set **Repeats** (every day, weekday, week, month or year) to make it recurring: when you finish it, the next one is added with the next date.
- **Goals** — track progress toward bigger aims.
- **Habits & wellness** — daily rituals, water, sleep and a breathing exercise.
- **Gym** — workout log, program import and personal records.
- **Study** — focus timer (countdown or count up), manual study logs and flashcard decks with spaced repetition.
- **Journal** — daily prompts, mood and gratitude notes.
- **Books** — shelf with reading progress, PDF upload and a full-screen reader.
- **Money** — expenses, categories and a monthly budget.
- **Notes** — quick notes with colours and pinning.
- **Jarvis assistant** — tap the glowing logo in the corner to start voice input straight away (the chat stays closed), or tap **Jarvis** to open the chat and type. It adds, edits, moves and deletes to-dos and events; renames notes, goals, books, habits, workouts, expenses, decks and cards; creates, reviews and deletes flashcards and decks; logs study, water, sleep, workouts and journal pages; changes settings and the focus timer; answers questions about your planner; handles compound requests like “add task call mom and log 2 glasses of water”; asks which type to use when unsure; and can undo its last action.
- **PDF book reader** — in **Books → Upload PDF**, add a PDF book (large files are fine) and it opens straight in a calm, minimal full-screen reader. Pages scroll continuously like a normal PDF: pinch with your trackpad (or hold Ctrl/⌘ and scroll) to zoom, scroll or drag to pan around, and use the zoom buttons, page slider, page jump or arrow keys when you like. The reading timer is the same timer as **Study**: pick a preset from 10 to 60 minutes, any time from 1 to 600 minutes, or count up; start or pause it from either screen, and the timer keeps going when you close the book. Completed sessions count as study sessions. The PDF stays in this browser’s own storage (IndexedDB), works offline once loaded, and pages read are added to your progress. You can also attach or replace a PDF on any shelf book with **Edit book → Choose PDF**.
- **Reading notes** — tap **Note** in the reader to open a small note card you can drag anywhere on the screen. Type while you read and press **Save note** (or Ctrl/⌘+Enter): the note goes into **Notes** and remembers the page it came from. The reader stays minimal and does not show older notes; open **Notes** to read, edit or delete them. There each note has a book and page tag, and **Read p. 12** opens the PDF at that page without counting skipped pages as read.

## Settings and backups

- **Settings** holds your name, weekly rhythms, themes, accent colour and background photo.
- **Export everything** saves a JSON backup and **Import a backup** restores it. PDF books stay on the device and are not in the backup.

## Sync across devices (optional)

Sync is off by default. It uses [Supabase](https://supabase.com) (a hosted database with email sign-in) and turns on only after you sign in on each device you want to sync.

To turn it on:

1. Create a free Supabase project at https://supabase.com/dashboard.
2. In **SQL Editor**, paste the contents of `supabase-schema.sql` and run it. This makes the `meadow_planner` table and row-level security so each user can read and write only their own row.
3. In **Project Settings → API**, copy the project URL and the `anon` public key.
4. Save them in a file named `sync-config.json` in the site root (beside `index.html`). This file is in `.gitignore`, so keep it on your computer or set it up on your host; it is not committed. Format:

   ```json
   { "url": "https://your-project.supabase.co", "anonKey": "your-anon-public-key" }
   ```

5. In **Settings → Sync across devices**, sign in with your email on your computer and again with the same email on your phone.

How it works: every change saves on the device first, then syncs to your signed-in account within a moment. When another device changes the planner, the app merges both copies (items are combined by id, so nothing from either side is lost). PDF books stay on the device where you uploaded them.

**Revert if something looks wrong**

- Before any remote change is applied, a backup of your local planner is saved. **Settings → Sync across devices → Revert last sync** puts it back and can be undone by reverting again.
- **Turn sync off** stops sync on this device without deleting anything; sign in again to resume.
- Before and after a sync, **Export everything** still gives you a manual backup file.

To remove sync completely, delete `src/planner/sync.js`, the sync card in Settings (`syncCardHtml` in `src/planner/views-life.js`), the sync import and actions in `src/planner/main.js`, and `supabase-schema.sql`.
