# Meadow Planner

Meadow is a calm, offline-first life planner that runs entirely in the browser with no build step. Open `index.html` (or the deployed site) and your data is saved in this browser's localStorage; PDF books live in IndexedDB.

- **Today** — a gentle overview of your schedule, rituals, to-dos, mood, movement and focus, with a full-hero living illustration that moves and responds to your pointer and taps behind your greeting, rhythm and actions. Pick **Living meadow**, **Aurora sky**, **Star map** or **Daily orbit** in **Settings → Today illustration** (or tap the **Switch** chip in the hero's top-right corner; the scene name sits beside it). A small **Momentum** chip beside Today's rhythm shows the score and jumps to it. The **daily productivity score** adds up Focus, Movement, Habits, To-dos, Reading and Reflection out of 100, shows a tier and week strip, and suggests your next best move for a few more points (the focus move starts a 25-minute timer). Tap **Customize** in the hero (or open **Settings → Today page widgets**) to turn any of the nine widgets below the hero on or off — Big 3, score, schedule, rituals, garden, gym, focus, to-dos and mood — with **Show all** to restore them. The hero and greeting always stay.
- **Calendar** — month and week views with events, drag-to-move and a day panel.
- **To-dos** — natural quick capture: `Organic chem review tomorrow at 5pm #study !high`. Open a to-do and set **Repeats** (every day, weekday, week, month or year) to make it recurring: when you finish it, the next one is added with the next date.
- **Goals** — track progress toward bigger aims.
- **Habits & wellness** — daily rituals, water, sleep and a breathing exercise.
- **Gym** — workout log, program import and personal records.
- **Study** — focus timer (countdown or count up) with a **Full screen** room: a clean, minimal view with a big ring and timer, Reset, Pause and Exit, and an animated meadow-night backdrop (slow aurora glow, twinkling stars, drifting fireflies and dark hills). It asks the browser for full screen where supported, keeps the timer running the same way as the Study page, uses Space to start or pause and Esc (or Exit) to leave, and respects reduced-motion settings. Manual study logs and flashcard decks with spaced repetition.
- **Journal** — daily prompts, mood and gratitude notes.
- **Books** — shelf with reading progress, PDF upload and a full-screen reader.
- **Money** — expenses, categories and a monthly budget.
- **Notes** — bigger note cards with colours and pinning. Reading notes sit in their own larger **Reading notes** section first, with book, page and paper styling, and pills filter All notes, Reading notes and Pinned.
- **Web** — a calm launcher for the websites you open for school and study, such as Schoology, your notes or a graphing calculator. Each site is a card with a coloured tile, its address, a note, a category (School, Study, Tools, Fun or Other) and a pin. Search or filter by category, add and edit sites in a modal, and remove with Undo. Every link opens in a new tab, because many sites (Schoology included) block being shown inside another page, so Meadow stays open beside them. Sites are saved in your planner, sync with your account, appear in Search, and can be managed by Jarvis.
- **Jarvis assistant** — tap the glowing logo in the corner to start voice input straight away (the chat stays closed), or tap **Jarvis** to open the chat and type. It speaks in a calm JARVIS-style British butler voice: Auto picks the closest British male voice installed on your device (for example Daniel, Google UK English Male or Microsoft Ryan), tuned to a lower pitch (0.82) and measured pace (0.96×), and you can pick any English voice in the **Voice** bar at the top of the chat. **Volume** starts at 85% and has a 0–100 slider in the same bar. Say “set volume to 70”, “volume up”, “quieter by 15”, “max volume”, “volume off”, “change your voice”, “use a British voice”, “use voice Daniel”, “what’s your volume?” or “reset your voice”. It adds, edits, moves and deletes to-dos and events; renames notes, goals, books, habits, workouts, expenses, decks and cards; creates, reviews and deletes flashcards and decks; logs study, water, sleep, workouts and journal pages; changes settings and the focus timer; answers questions about your planner; handles compound requests like “add task call mom and log 2 glasses of water”; asks which type to use when unsure; and can undo its last action. It also manages the Today page: “what widgets are on today?”, “hide the score widget”, “hide the gym and mood cards”, “show the mood widget”, “show all today widgets”, “customize today”, plus the hero animation: “what illustration is on today?”, “switch the animation”, “set today’s art to aurora / star map / orbit / living meadow”. It also runs your **Web** page: “open Schoology”, “open google drive”, “open schoology.com” (opens in a new tab), “add website Schoology at schoology.com”, “list my websites”, “what study sites do I have?”, “pin website Google Drive”, “unpin website Google Drive” and “remove website Schoology”. It can also open books from your shelf (“open the book Plant Bio”, “open up the book The Overstory”) — a book with a PDF opens in the reader. With a real AI it answers general questions and acts on requests in your own words: the AI picks a Jarvis command and the app runs it safely here, with undo. **Free AI (no key)** works out of the box with several free public services tried in turn (Kilo Gateway first, then ApiAiFree, OVHcloud and Pollinations as backups), so it answers far more often than once a minute; in **Settings → Jarvis AI** you can switch to Google Gemini, Groq or OpenRouter with your own free API key, pick a model, choose whether to send a short planner summary, or turn AI off. Planner commands still run locally and never use the AI.
- **PDF book reader** — in **Books → Upload PDF**, add a PDF book (large files are fine) and it opens straight in a calm, minimal full-screen reader. Pages scroll continuously like a normal PDF: pinch with your trackpad (or hold Ctrl/⌘ and scroll) to zoom, scroll or drag to pan around, and use the zoom buttons, page slider, page jump or arrow keys when you like. The reading timer is the same timer as **Study**: pick a preset from 10 to 60 minutes, any time from 1 to 600 minutes, or count up; start or pause it from either screen, and the timer keeps going when you close the book. Completed sessions count as study sessions. The PDF stays in this browser’s own storage (IndexedDB), works offline once loaded, and pages read are added to your progress. You can also attach or replace a PDF on any shelf book with **Edit book → Choose PDF**.
- **Reading notes** — tap **Note** in the reader to open a small note card you can drag anywhere on the screen. Type while you read and press **Save note** (or Ctrl/⌘+Enter): the note goes into **Notes** and remembers the page it came from. The reader stays minimal and does not show older notes; open **Notes** to read, edit or delete them. There each reading note has a book and page tag and appears in the larger **Reading notes** section (with **All notes / Reading notes / Pinned** filters), and **Read p. 12** opens the PDF at that page without counting skipped pages as read.

## Settings and backups

- **Settings** holds your name, weekly rhythms, themes, accent colour, background photo, **Today illustration** (the four living Today scenes), **Today page widgets** (choose what shows below the hero) and **Jarvis AI** (free no-key AI that tries several free services in turn, or your own free Gemini, Groq or OpenRouter key; the key stays in this browser only and is never synced or exported).
- **Export everything** saves a JSON backup and **Import a backup** restores it. PDF books stay on the device and are not in the backup.

## Jarvis AI answers and actions (free)

Jarvis uses a real AI for free-form questions and for requests in your own words. Planner commands that Jarvis already knows run locally and never touch the AI. When Jarvis does not recognise a request (for example “could you pull up the Plant Bio book for me?”), the AI chooses a Jarvis command and the app runs it locally with the normal checks, undo snapshot and follow-up questions. The AI cannot run code or edit the planner directly: it can only pick from Jarvis commands (open a book, view or note; add tasks, events, notes, habits and goals; log study, spending, pages and water; start a focus timer or breathing; change themes and widgets; and more), and any command outside that list is refused before it runs. Say “undo” if an action is not what you wanted. Questions still work too — just ask (“why is the sky blue?”, “explain photosynthesis simply”) or start with “ask ai …” (“ask ai to open the book The Overstory”).

Pick one of these in **Settings → Jarvis AI**:

- **Free AI (no key)** — on by default. Tries free public AI services in order: Kilo Gateway (about 200 replies an hour), ApiAiFree (about one reply a second, 10,000 a day), OVHcloud AI Endpoints (about two a minute) and Pollinations (about one every 45 seconds) as the last backup. When one is busy, slow or at its limit, the next one is tried, so it answers much more often than once a minute. These are public free services and more than one may see the prompt if the earlier one is busy, so keep private questions for your own key.
- **Google Gemini (free key)** — make a free API key at https://aistudio.google.com/app/apikey; the default model is `gemini-3.8-flash`. Google may use free-tier prompts to improve its products.
- **Groq or OpenRouter (free key)** — keys from https://console.groq.com/keys or https://openrouter.ai/settings/keys; the default models are `openai/gpt-oss-120b` and `openrouter/free`. Free daily limits apply.

Paste the key in **Settings → Jarvis AI**, tick or untick the planner summary box, and press **Test AI** to check it. You can also edit the model name for a keyed service. Your question, recent chat turns and (when the box is ticked) a short planner summary (to-dos, events, habits, books, note titles and study) go directly from your browser to the AI service. The AI replies with a short answer or one to three Jarvis commands; commands run through the same local Jarvis engine as typed commands, and anything that changes the planner can be undone. The key is saved only in this browser's localStorage: it is never synced, exported or sent anywhere else. Turn AI off any time; planner commands still run locally and never use the AI.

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
