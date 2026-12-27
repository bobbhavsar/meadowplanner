// Meadow Planner — the full Jarvis command guide for AI actions.
// Every area of the planner has command shapes here. jarvis-ai.js shows the shapes
// to the AI and tests run the matching concrete examples through the local engine.
export const AI_COMMAND_GROUPS = [
  {
    title: 'Open pages, the focus room and appearance',
    items: [
      ['open <today|calendar|to-dos|goals|habits|gym|study|journal|books|music|money|notes|web|insights|settings|garden>', 'open money'],
      ['open the book <book title>', 'open the book The Overstory'],
      ['open note <note title>', 'open note Gift ideas'],
      ['open <saved website name> or open <web address>', 'open Schoology'],
      ['open focus room or start full-screen timer', 'open focus room'],
      ['hide the <widget name> widget or show the <widget name> widget', 'hide the score widget'],
      ['show all today widgets or hide all widgets', 'show all today widgets'],
      ['customize today', 'customize today'],
      ['set today\'s art to <art name> or switch the animation', 'set today\'s art to aurora'],
      ['set theme to <cream|sage|plum|mocha|midnight> or change the theme', 'set theme to midnight'],
      ['set accent to <colour name or hex> or reset accent', 'set accent to sage'],
      ['start breathing or start weekly reset', 'start weekly reset']
    ]
  },
  {
    title: 'To-dos and Today’s Big 3',
    items: [
      ['add task <title> [today|tomorrow|on <weekday>] [at <time>] [priority high]', 'add task Study biology tomorrow at 5pm'],
      ['remind me to <task> [today|tomorrow|on <weekday>] [at <time>]', 'remind me to call the dentist tomorrow at 10am'],
      ['add task <title> every day|every weekday|every week|every month|every year [at <time>]', 'add task Take vitamins every day at 8am'],
      ['add tasks <title 1>, <title 2>, <title 3>', 'add tasks buy milk, call mom, study math'],
      ['complete task <title> or mark <title> as done', 'complete task Call Grandma'],
      ['reopen task <title> or uncheck task <title>', 'reopen task Email professor about lab shift'],
      ['set due date of <task> to <day>', 'set due date of Call Grandma to tomorrow'],
      ['clear due date of <task>', 'clear due date of Call Grandma'],
      ['set time of <task> to <time> or clear time of <task>', 'set time of Call Grandma to 6pm'],
      ['raise priority of <task> or lower priority of <task>', 'raise priority of Call Grandma'],
      ['set priority of <task> to <high|medium|low>', 'set priority of Call Grandma to high'],
      ['change category of <task> to <study|gym|health|personal|admin>', 'change category of Call Grandma to personal'],
      ['add note to task <task>: <text>', 'add note to task Call Grandma: bring insurance card'],
      ['clear notes on <task>', 'clear notes on Call Grandma'],
      ['move task <task> to <day> [at <time>] or postpone <task> by <number> days', 'move task Call Grandma to Friday at noon'],
      ['make <task> repeat <every day|every weekday|every week|every month|every year>', 'make Call Grandma repeat every week'],
      ['set repeat on <task> to <every day|every weekday|every week|every month|every year>', 'set repeat on Call Grandma to every month'],
      ['stop <task> from repeating or clear repeat on <task>', 'stop Call Grandma from repeating'],
      ['duplicate task <task>', 'duplicate task Call Grandma'],
      ['focus on task <task>', 'focus on task Call Grandma'],
      ['delete task <task>', 'delete task Call Grandma'],
      ['complete all tasks due today', 'complete all tasks due today'],
      ['move all overdue tasks to today', 'move all overdue tasks to today'],
      ['postpone all tasks due today to tomorrow', 'postpone all tasks due today to tomorrow'],
      ['how many tasks are due <today|tomorrow|this week|this weekend>?', 'how many tasks are due today?'],
      ['what\'s my most important task?', 'what\'s my most important task?'],
      ['clear all completed tasks', 'clear all completed tasks'],
      ['add task <task> to my big 3', 'add task Call Grandma to my big 3'],
      ['remove <task> from my big 3', 'remove Review cell signaling notes from my big 3'],
      ['clear my big 3', 'clear my big 3'],
      ['what\'s my big 3?', 'what\'s my big 3?']
    ]
  },
  {
    title: 'Calendar events',
    items: [
      ['schedule <event> on <day> from <time> to <time>', 'schedule Lunch with Sam on Friday from 12 to 1pm'],
      ['add event <event> on <day> at <time>', 'add event Biology review on Friday at 5pm'],
      ['set location of <event> to <place>', 'set location of Lunch with Sam to Campus cafe'],
      ['set duration of <event> to <minutes> minutes', 'set duration of Lunch with Sam to 90 minutes'],
      ['extend <event> by <minutes> minutes', 'extend Lunch with Sam by 30 minutes'],
      ['set start time of <event> to <time>', 'set start time of Lunch with Sam to 1pm'],
      ['change category of <event> to <study|class|gym|health|personal|admin>', 'change category of Lunch with Sam to study'],
      ['add note to event <event>: <text>', 'add note to event Lunch with Sam: bring notes'],
      ['clear note on event <event>', 'clear note on event Lunch with Sam'],
      ['move event <event> to <day> [at <time>]', 'move event Lunch with Sam to tomorrow at 1pm'],
      ['duplicate event <event>', 'duplicate event Lunch with Sam'],
      ['delete event <event>', 'delete event Lunch with Sam']
    ]
  },
  {
    title: 'Habits and wellness',
    items: [
      ['add habit <name> every day or <number> days a week', 'add habit Stretch before bed every day'],
      ['complete habit <name> or I did <habit> yesterday', 'complete habit Read before bed'],
      ['uncheck habit <name> for today', 'uncheck habit Morning stretch for today'],
      ['complete all my habits for today', 'complete all my habits for today'],
      ['clear my habit ticks for today', 'clear my habit ticks for today'],
      ['set target of habit <name> to <number> days a week', 'set target of habit Morning stretch to 5 days a week'],
      ['delete habit <name>', 'delete habit Morning stretch'],
      ['log a breathing session', 'log a breathing session'],
      ['I drank <number> glasses of water or set water to <number>', 'I drank 2 glasses of water'],
      ['reset my water today', 'reset my water today'],
      ['I slept <hours> hours or I slept from <time> to <time>', 'I slept from 11pm to 7am'],
      ['log mood as <low|tender|okay|good|bright or 1-5>', 'log mood as good'],
      ['log energy as <1-5 or low|medium|high>', 'log energy as high'],
      ['grateful for <thing> or add <thing> to my gratitude', 'grateful for morning coffee'],
      ['clear today\'s gratitude', 'clear today\'s gratitude'],
      ['write in my journal: <text>', 'write in my journal: today felt calm'],
      ['replace today\'s journal with: <text>', 'replace today\'s journal with: a calmer start today'],
      ['read my journal or what did I write yesterday?', 'read my journal'],
      ['delete today\'s journal entry', 'delete today\'s journal entry']
    ]
  },
  {
    title: 'Study, focus timer and flashcards',
    items: [
      ['log <number> minutes of <subject> study', 'log 30 minutes of biology study'],
      ['start a <number> minute focus timer on <subject>', 'start a 25 minute focus timer on math'],
      ['start deep work for <number> minutes on <subject>', 'start deep work for 50 minutes on chemistry'],
      ['start a break', 'start a break'],
      ['start count up timer on <subject>', 'start count up timer on biology'],
      ['pause the timer or resume timer', 'pause the timer'],
      ['reset the timer', 'reset the timer'],
      ['set timer to <number> minutes', 'set timer to 40 minutes'],
      ['set timer subject to <subject>', 'set timer subject to chemistry'],
      ['switch to <focus|deep work|break> mode', 'switch to break mode'],
      ['finish the timer', 'finish the timer'],
      ['add <number> minutes to my timer', 'add 5 minutes to my timer'],
      ['create a deck called <deck name>', 'create a deck called Biology'],
      ['add a card to <deck>: <front> | <back>', 'add a card to Cell biology: What is ATP? | Energy currency of the cell'],
      ['set the back of card <front> to <back>', 'set the back of card What is apoptosis? to Programmed cell death'],
      ['set the front of card <front> to <new front>', 'set the front of card What is apoptosis? to What is programmed cell death?'],
      ['rename deck <deck> to <new name>', 'rename deck Cell biology to Biology'],
      ['review <deck> or quiz me', 'review Cell biology'],
      ['delete card <front> from <deck>', 'delete card What is apoptosis? from Cell biology'],
      ['delete deck <deck>', 'delete deck Spanish travel phrases']
    ]
  },
  {
    title: 'Gym and workouts',
    items: [
      ['log workout <name> <minutes> minutes with <exercise> <sets>x<reps> <weight>kg', 'log workout push day 45 minutes with bench press 4x8 50kg'],
      ['I did <activity> for <minutes> minutes', 'I did yoga for 30 minutes'],
      ['add <exercise> <sets>x<reps> <weight>kg to my last workout', 'add bench press 4x8 60kg to my last workout'],
      ['set duration of last workout to <minutes> minutes', 'set last workout duration to 40 minutes'],
      ['set <exercise> weight to <weight>kg', 'set bench press weight to 60kg'],
      ['set sets of <exercise> in my last workout to <number>', 'set sets of Bench Press in my last workout to 4'],
      ['set reps of <exercise> in my last workout to <number>', 'set reps of Bench Press in my last workout to 10'],
      ['set last workout type to <Strength|Cardio|Mobility|Sports|Other>', 'set last workout type to Strength'],
      ['set date of last workout to <day>', 'set date of last workout to yesterday'],
      ['add a note to my last workout: <text>', 'add a note to my last workout: felt strong'],
      ['remove <exercise> from my last workout', 'remove Bench Press from my last workout'],
      ['rename workout <name> to <new name>', 'rename workout Lower body strength to Lower body'],
      ['delete workout <name>', 'delete workout Lower body strength']
    ]
  },
  {
    title: 'Money, expenses and bills',
    items: [
      ['spent $<amount> on <what> [today|yesterday]', 'spent $12 on lunch yesterday'],
      ['log expense <what> <amount> category <category>', 'log expense groceries 40 category groceries'],
      ['change amount of <expense> expense to <amount>', 'change amount of Flat white & croissant expense to 10'],
      ['change category of <expense> expense to <category>', 'change category of Flat white & croissant expense to eating'],
      ['change date of <expense> expense to <day>', 'change date of Flat white & croissant expense to yesterday'],
      ['rename expense <expense> to <new name>', 'rename expense Flat white & croissant to Coffee'],
      ['delete expense <expense>', 'delete expense Metro card top-up'],
      ['delete last expense', 'delete last expense'],
      ['set budget to <amount>', 'set budget to 1200'],
      ['increase my budget by <amount> or decrease my budget by <amount>', 'increase my budget by 100'],
      ['remove my budget', 'remove my budget'],
      ['add bill <name> $<amount> due day <1-31> [category <category>]', 'add bill Rent $900 due day 1'],
      ['add subscription <name> <amount> due day <1-31> category <category>', 'add subscription Netflix 15.99 due day 5 category fun'],
      ['set amount of bill <name> to <amount>', 'set amount of bill Phone plan to 40'],
      ['set due day of bill <name> to <1-31>', 'set due day of bill Phone plan to 12'],
      ['set category of bill <name> to <category>', 'set category of bill Gym membership to wellness'],
      ['add note to bill <name>: <text>', 'add note to bill Phone plan: auto-pays from checking'],
      ['mark bill <name> paid', 'mark bill Phone plan paid'],
      ['mark bill <name> as unpaid', 'mark bill Gym membership as unpaid'],
      ['rename bill <name> to <new name>', 'rename bill Phone plan to Mobile plan'],
      ['delete bill <name>', 'delete bill Music subscription'],
      ['what bills do I have?', 'what bills do I have?'],
      ['what bills are due?', 'what bills are due?'],
      ['when is bill <name> due?', 'when is bill Phone plan due?'],
      ['is bill <name> paid this month?', 'is bill Phone plan paid this month?']
    ]
  },
  {
    title: 'Notes, goals, books and websites',
    items: [
      ['add note <title>: <text>', 'add note Gift ideas: a scarf for Mom'],
      ['read note <title> or read my journal', 'read note Gift ideas'],
      ['add <text> to my note <title>', 'add milk to my note Grocery list'],
      ['replace the note <title> with: <text>', 'replace the note Essay thoughts with: a new outline'],
      ['pin note <title> or unpin note <title>', 'pin note Gift ideas'],
      ['duplicate note <title>', 'duplicate note Gift ideas'],
      ['clear the note <title>', 'clear the note Essay thoughts'],
      ['rename note <title> to <new name>', 'rename note Gift ideas to Presents'],
      ['delete note <title>', 'delete note Gift ideas'],
      ['search my notes for <text>', 'search my notes for scarf'],
      ['add goal <title> <number> <unit>', 'add goal Walk 30 miles'],
      ['add <number> <unit> to my <goal> goal', 'add 2 workouts to my gym goal'],
      ['set target of <goal> goal to <number>', 'set target of Save for a spring trip to 2000'],
      ['set deadline of <goal> to <day>', 'set deadline of reading goal to December 31'],
      ['set why for goal <goal> to: <text>', 'set why for goal Save for a spring trip to: keep me steady'],
      ['set progress on <goal> goal to <number>', 'set progress on reading goal to 9'],
      ['reduce progress on my <goal> goal by <number> or reset progress on my <goal> goal', 'reduce progress on my gym goal by 1'],
      ['reopen goal <goal>', 'reopen goal Read 12 books this year'],
      ['complete goal <goal>', 'complete goal Read 12 books this year'],
      ['set category of goal <goal> to <study|gym|books|money|wellness|personal>', 'set category of goal Study 120 hours this semester to wellness'],
      ['delete goal <goal>', 'delete goal Save for a spring trip'],
      ['start reading <book> by <author>', 'start reading Dune by Frank Herbert'],
      ['read <number> pages of <book>', 'read 20 pages of The Overstory'],
      ['I finished reading <book>', 'I finished reading The Overstory'],
      ['set pages of <book> to <number>', 'set pages of The Overstory to 600'],
      ['set current page of <book> to <number>', 'set current page of The Overstory to 250'],
      ['mark <book> as reading', 'mark Piranesi as reading'],
      ['mark <book> as want to read', 'mark Piranesi as want to read'],
      ['set the author of <book> to <author>', 'set the author of Piranesi to Susanna Clarke'],
      ['delete book <book>', 'delete book Atomic Habits'],
      ['add website <name> at <web address> [in <study|school|tools|fun|other>]', 'add website Example at example.com in study'],
      ['pin website <name> or unpin website <name>', 'pin website Notion'],
      ['rename website <name> to <new name>', 'rename website Notion to Notes'],
      ['set website <name> address to <web address>', 'set website Notion address to notion.so/notes'],
      ['set category of website <name> to <study|school|tools|fun|other>', 'set category of website Notion to fun'],
      ['add note to website <name>: <text>', 'add note to website Schoology: Classes and grades'],
      ['clear the note on website <name>', 'clear the note on website Schoology'],
      ['remove website <name>', 'remove website Desmos']
    ]
  },
  {
    title: 'Music room and YouTube',
    items: [
      ['open music', 'open music'],
      ['play <YouTube link> or play YouTube <link>', 'play https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
      ['play music or resume music', 'play music'],
      ['pause music or pause YouTube', 'pause music'],
      ['next song or previous song', 'next song'],
      ['stop music or stop YouTube', 'stop music'],
      ['play the demo mix or stop the demo', 'play the demo mix'],
      ['set music volume to <0-100>', 'set music volume to 40'],
      ['raise music volume or lower music volume', 'raise music volume'],
      ['mute music or unmute music', 'mute music'],
      ['what is playing? or what song is this?', 'what is playing?']
    ]
  },
  {
    title: 'USABO Biology course (inside Study)',
    items: [
      ['open my biology course or open usabo', 'open my biology course'],
      ['continue my biology course', 'continue my biology course'],
      ['start my next biology lesson', 'start my next biology lesson'],
      ['start the lesson <lesson title>', 'start the lesson Cell Theory'],
      ['start my biology review', 'start my biology review'],
      ['start the biology checkpoint or start the unit <number> biology checkpoint', 'start the unit 2 biology checkpoint'],
      ['open the biology guidebook or open the unit <number> guidebook', 'open the biology guidebook'],
      ['read the biology guidebook for <lesson title>', 'read the biology guidebook for DNA Structure & Replication'],
      ['set my biology daily goal to <10-200> XP', 'set my biology daily goal to 50 XP'],
      ['turn biology sounds on or turn biology sounds off', 'turn biology sounds off'],
      ['how is my biology course going?', 'how is my biology course going?'],
      ['what\'s my next biology lesson?', 'what\'s my next biology lesson?'],
      ['what unit am I on in biology?', 'what unit am I on in biology?'],
      ['what lessons are in biology unit <number>?', 'what lessons are in biology unit 2?'],
      ['what\'s my biology streak? or how much biology XP do I have?', 'what\'s my biology streak?'],
      ['how many biology questions are due for review?', 'how many biology questions are due for review?'],
      ['how many biology questions have I answered?', 'how many biology questions have I answered?'],
      ['how many days until the USABO exam? or when is the USABO exam?', 'how many days until the USABO exam?'],
      ['jump ahead to unit <number> in biology or unlock unit <number> in biology', 'unlock unit 2 in biology']
    ]
  },
  {
    title: 'Rename, remove recent items and ask questions',
    items: [
      ['rename task <task> to <new name>', 'rename task Call Grandma to Call Grandma about Sunday'],
      ['rename event <event> to <new name>', 'rename event Lunch with Sam to Lunch with Maya'],
      ['rename habit <habit> to <new name>', 'rename habit Morning stretch to Morning mobility'],
      ['rename goal <goal> to <new name>', 'rename goal Save for a spring trip to Spring trip fund'],
      ['rename book <book> to <new title>', 'rename book Piranesi to Piranesi novel'],
      ['rename card <front> to <new front>', 'rename card What is apoptosis? to What is programmed cell death?'],
      ['delete last <note|task|expense|workout|study session|journal entry|deck|goal|book|habit>', 'delete last study session'],
      ['what should I do next? or brief me', 'what should I do next?'],
      ['what\'s on today? or what are my tasks?', "what's on today?"],
      ['what\'s overdue? or what\'s on my calendar today?', "what's overdue?"],
      ['what do I have on Friday? or what\'s my next event?', 'what do I have on Friday?'],
      ['how much did I spend today? or how much did I spend on food this month?', 'how much did I spend on food this month?'],
      ['where did my money go? or how much is left in my budget?', 'where did my money go?'],
      ['what\'s my streak for <habit>? or is <habit> done today?', "what's my streak for Morning stretch?"],
      ['which habits are left today?', 'which habits are left today?'],
      ['how much <subject> have I studied this week?', 'how much biology have I studied this week?'],
      ['what page am I on in <book>?', 'what page am I on in The Overstory?'],
      ['how many days until <weekday>? or how many days until <event>?', 'how many days until Friday?'],
      ['what are my personal records? or what\'s my last workout?', 'what are my personal records?'],
      ['how many workouts did I do this week?', 'how many workouts did I do this week?'],
      ['how many flashcards are due today? or what cards are in <deck>?', 'what cards are in Cell biology?'],
      ['what are my goals? or what\'s my level?', 'what are my goals?'],
      ['what websites do I have?', 'what websites do I have?'],
      ['what have I finished today? or what have I finished this week?', 'what have I finished this week?'],
      ['how many days until the weekend?', 'how many days until the weekend?'],
      ['what\'s the date tomorrow? or what date is <weekday>?', 'what\'s the date tomorrow?']
    ]
  },
  {
    title: 'Settings and data',
    items: [
      ['call me <name> or set my name to <name>', 'call me Sam'],
      ['set currency to <USD|EUR|GBP|INR|CAD|AUD>', 'set currency to EUR'],
      ['set weight unit to <kg|lb>', 'set weight unit to lb'],
      ['set weekly gym goal to <number>', 'set weekly gym goal to 4'],
      ['set study goal to <minutes or hours>', 'set study goal to 6 hours'],
      ['set reading goal to <number> books', 'set reading goal to 20 books'],
      ['export my data', 'export my data'],
      ['export my calendar', 'export my calendar']
    ]
  }
];

/** Flattened command shape lines for the system prompt. */
export const AI_COMMAND_SHAPES = AI_COMMAND_GROUPS.flatMap((group) => [
  `${group.title}:`,
  ...group.items.map(([shape]) => `• ${shape}`)
]);

/** Concrete example for every shape, run through the local engine by the tests. */
export const AI_EXAMPLE_COMMANDS = AI_COMMAND_GROUPS.flatMap((group) => group.items.map(([, example]) => example));
