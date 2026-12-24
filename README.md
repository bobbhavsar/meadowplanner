# Meadow — life, gently tended

A calm, aesthetic, all-in-one planner that runs entirely in your browser.

## What's inside

- **Today** — a gentle overview of your schedule, rituals, to-dos, mood, movement and focus.
- **Calendar** — month and week views. Add, edit and drag events between days.
- **To-dos** — natural quick capture: `Organic chem review tomorrow at 5pm #study !high`. Open a to-do and set **Repeats** (every day, weekday, week, month or year) to make it recurring: when you finish it, the next one is added with the next date.
- **Goals** — track progress toward the things you are growing toward.
- **Habits & wellness** — weekly habit grid, soft streaks with saved days off, water, sleep and a 60-second breathing reset.
- **Gym** — log workouts, attach photos, upload workout history (CSV, JSON or TXT), see PRs and an 8-week volume chart.
- **Study** — focus timer (countdown or count up), manual study logs and flashcard decks with spaced repetition.
- **Jarvis assistant** — tap the glowing logo in the corner to start voice input straight away (the chat stays closed), or tap **Jarvis** to open the chat and type. It adds, edits, moves and deletes to-dos and events; renames notes, goals, books, habits, workouts, expenses, decks and cards; creates, reviews and deletes flashcards and decks; logs study, water, sleep, workouts and journal pages; changes settings and the focus timer; answers questions about your planner; handles compound requests like “add task call mom and log 2 glasses of water”; asks which type to use when unsure; and can undo its last action.
- **Journal, Books, Money, Notes** — mood journal, reading shelves and page logging, monthly budget and expenses, sticky notes.
- **PDF book reader** — in **Books → Upload PDF**, add a PDF book (large files are fine) and it opens straight in a calm, minimal full-screen reader. Pages scroll continuously like a normal PDF: pinch with your trackpad (or hold Ctrl/⌘ and scroll) to zoom, scroll or drag to pan around, and use the zoom buttons, page slider, page jump or arrow keys when you like. The reading timer is the same timer as **Study**: pick a preset from 10 to 60 minutes, any time from 1 to 600 minutes, or count up; start or pause it from either screen, and the timer keeps going when you close the book. Completed sessions count as study sessions. The PDF stays in this browser’s own storage (IndexedDB), works offline once loaded, and pages read are added to your progress. You can also attach or replace a PDF on any shelf book with **Edit book → Choose PDF**.
- **Reading notes** — tap **Note** in the reader to open a small note card you can drag anywhere on the screen. Type while you read and press **Save note** (or Ctrl/⌘+Enter): the note goes into **Notes** and remembers the page it came from. The reader stays minimal and does not show older notes; open **Notes** to read, edit or delete them. There each note has a book and page tag, and **Read p. 12** opens the PDF at that page without counting skipped pages as read.
- **Garden & trophies** — XP, levels and 17 trophies that grow as you show up.
- **Settings** — five themes, custom accent, optional background photo, rhythm targets, backup export/import and sample data.

## Run it

```bash
python3 server.py 3456
```

Open `http://localhost:3456`. No build step or install is needed.

## Workout upload

In **Gym → Upload workouts**, drop a file or browse:

- **Hevy / Strong CSV exports** — grouped into workouts automatically; `lbs` is converted to `kg`.
- **Spreadsheet CSV** — columns such as `Date, Workout Name, Exercise Name, Set Order, Weight, Reps, Notes`.
- **JSON** — an array of workouts, or `{ "workouts": [...] }`.
- **Plain text** — lines like `Bench Press 3x8 60kg`, grouped under a title such as `Push Day - 2026-12-20`.

You can download a sample CSV from the upload dialog.

## Your data

Planner data is saved in this browser's `localStorage`, and uploaded book PDFs are saved in this browser's IndexedDB so large files fit. Nothing is sent to a server. Use **Settings → Export everything** for a backup and **Import a backup** to restore it. Exported backups do not include the PDF files themselves; they stay on this device.

The first visit loads a sample week so you can explore. Choose **Start fresh** to begin with a blank planner, or **Restore sample week** at any time.
