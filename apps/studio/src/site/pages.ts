/** The docs as data, so that they can be searched. Text knows **bold**, `code` and [links](/docs). */
export type Block =
  | { t: "p" | "note" | "code"; text: string }
  | { t: "steps" | "list"; items: string[] }
  | { t: "table"; rows: [string, string][] }
  | { t: "image"; src: string; w: number; h: number; text: string };
export type Page = { slug: string; title: string; group: string; intro: string; parts: { title: string; blocks: Block[] }[] };

const p = (text: string): Block => ({ t: "p", text });
const note = (text: string): Block => ({ t: "note", text });
const code = (text: string): Block => ({ t: "code", text });
const steps = (...items: string[]): Block => ({ t: "steps", items });
const list = (...items: string[]): Block => ({ t: "list", items });
const table = (...rows: [string, string][]): Block => ({ t: "table", rows });
const image = (src: string, text: string): Block => ({ t: "image", src: `/docs-img/${src}.webp`, w: 1440, h: 900, text });

const ISSUES = "https://github.com/B-Bazinga/Eklavya/issues";
const RELEASES = "https://github.com/B-Bazinga/Eklavya/releases/latest";

export const PAGES: Page[] = [
  {
    slug: "", title: "Getting started", group: "Start", intro: "Your first lesson takes one question. You don't need an account.",
    parts: [
      { title: "Your first lesson", blocks: [
        steps(`[Download Eklavya](${RELEASES}/download/Eklavya-Setup.exe) and open the file. It is a small app for Windows.`, "Paste your key when it asks for one. The next part says where to get it.", "Write what you want to understand. Or press the microphone in the field and say it, and it is written for you.", "Listen and watch. The teacher talks and draws at the same time.", "Interrupt whenever something is unclear. That is what it is for."),
        image("home", "The first page: ask here, scroll down for your library."),
      ] },
      { title: "Your own key", blocks: [
        p("To learn, you need a key of your own from [Sarvam](https://indus.sarvam.ai), the company in Bengaluru whose models do the hearing, thinking and speaking. A new account there comes with some free credit."),
        steps("Make an account at Sarvam and copy your key.", "Open **Settings** at the top right of Eklavya, then **Sarvam key**.", "Paste the key and press **Save**."),
        note("Windows keeps the key encrypted on your computer."),
      ] },
      { title: "Look around first", blocks: [p("If your library is still empty, press **Put three example lessons there**. You can open their boards, notes, cards and quizzes without a key.")] },
    ],
  },
  {
    slug: "talking", title: "Talk and interrupt", group: "Learn", intro: "You can speak, type, or do both in the same lesson.",
    parts: [
      { title: "Ways to ask", blocks: [
        table(["The microphone in the field", "Writes down what you say, in any of the languages. You can correct it before you send it."], ["Press the feather or **Talk**", "The microphone stays on, and you can talk at any time."], ["Ctrl + M or tap space", "The same, from the keyboard. Ctrl + M also works while you type."], ["Hold space", "You are heard only while you hold the key."], ["Ctrl + Shift + E", "Brings the teacher up from any other program, listening."], ["Just type", "The text field opens with your first letter."]),
        p("While you speak, the feather grows and moves with your voice, so you can see that you are heard."),
        p("The first time, Windows may ask whether Eklavya may use the microphone."),
      ] },
      { title: "How a lesson begins", blocks: [
        p("Not with a lecture. You get the heart of the matter in a few sentences, and then a question about what you need: the why, the how, or only what the exam wants. Your answer decides what comes next."),
      ] },
      { title: "Interrupting", blocks: [
        p("Ask something while the teacher talks. The voice stops and the pen too. You get your answer on the same board, and the lesson goes on from where it was."),
        p("Talk to somebody else in the room, or think aloud, and the teacher only gets a little quieter and goes on. For a few seconds you see what was ignored. If it was a question after all, press **It was**."),
        p("A short \"hmm\" or \"okay\" does not stop anything. Escape always does."),
        list("\"Slower, please.\"", "\"Why does it bend there?\"", "\"I still don't get it.\"", "\"Give me an example from cricket.\""),
      ] },
      { title: "When the teacher asks you", blocks: [p("A lesson ends with a question that shows whether you really understood. If your answer was not quite right, you hear why, and the question can come back another day on your first page.")] },
      { title: "Who teaches you", blocks: [p("There are five teachers. They know the same, but each tells it in another way. Choose one in **Settings**, under **Teacher**, where you can also hear them."), table(["Asha", "Warm and curious, like an older friend"], ["Kabir", "A storyteller"], ["Meera", "Calm and patient, one small step at a time"], ["Arjun", "Full of energy, a coach before the exam"], ["Tara", "Dry humour, and she loves odd facts"]), p("The speed of the voice is chosen there too.")] },
    ],
  },
  {
    slug: "board", title: "The board and its pictures", group: "Learn", intro: "Everything the teacher explains is written, drawn or shown on the board.",
    parts: [
      { title: "What goes on the board", blocks: [
        p("The board is as large as your screen and is read like a magazine: down a column, then on to the next one. A line separates the sections. When it is full, a new board begins below it."),
        p("In **Settings**, under **Board and notes**, you choose whether pictures or text lead, what the notes are like (**key points**, **full sentences** or **for an exam**), and whether they are in English, in your language or mixed. You can also just say it: \"Explain in Hindi, but write in English.\""),
        p("While the teacher talks, names, numbers and important facts are written down, so that you can read along and look back."),
        p("Handwritten notes, diagrams, charts, cycles, timelines, graphs, tables, formulas, code, figures and real pictures, and longer passages that are worth copying. The teacher chooses what explains the thing best."),
        image("board", "A lesson with a picture, seen as a whole."),
      ] },
      { title: "Moving around", blocks: [
        table(["Drag", "Moves the board."], ["Scroll, or two fingers", "Makes it larger or smaller."], ["Follow the teacher", "Takes you back to where the pen is."], ["The short lines on the left", "Jump to a part of the lesson."]),
      ] },
      { title: "Real pictures", blocks: [
        p("Some things have to be seen as they are. Then the teacher looks for a free picture on Wikipedia and Wikimedia Commons. A model looks at what was found and takes the one that fits, or none. If none fits, a figure is built instead. Machines, apparatus and landscapes are often built as a figure from the start, for exactly your question."),
        p("Who made a picture stands below it, and with a link under **Sources** in the study kit. If you prefer figures only, choose **Only figures** in **Settings**, under **Board and notes**."),
      ] },
      { title: "Add a picture yourself", blocks: [
        p("Press the picture button beside the feather. There are three ways:"),
        table(["From the web", "Write what you want to see and choose one of the free pictures that were found."], ["Build a figure", "What you describe is built from solid parts, with names, in a few seconds."], ["From your device", "A photo or a screenshot. You can also drop it on the board or paste it."]),
        p("The teacher knows what you added, and you can ask about it."),
      ] },
      { title: "Move, resize, remove", blocks: [
        p("Click a picture or a drawing. Drag it to where you want it, pull its corner to make it larger or smaller, or press **Remove**. It stays that way in your notes and when you open the lesson again."),
      ] },
      { title: "Draw yourself", blocks: [
        p("Press the pencil and draw. Circle a part and ask \"What is this?\", or draw your answer and ask whether it is right. Ctrl + Z takes back your last line."),
      ] },
    ],
  },
  {
    slug: "books", title: "Learn from your own book", group: "Learn", intro: "Bring the chapter you are stuck on, and be taught from it.",
    parts: [
      { title: "Bring it in", blocks: [
        steps("Drop the file anywhere on the page, or press the upload field.", "Write what you want from it, or just **Teach me this**, and send it. You don't have to wait.", "While the pages are being read, the teacher asks what you need it for.", "Then you get the core of it, and go on from there together."),
        p("PDFs, scans and photos of pages work, and so do Word, Excel and PowerPoint files, OpenDocument, EPUB books, web pages, Markdown, CSV and every other kind of text."),
        p("Everything except PDFs and photos is opened on your own computer, at once and without using credit. Office files from before 2007, and files with a password, have to be saved again first."),
        note("Up to 100 pages of a file are read. For more, bring the chapter you need."),
      ] },
      { title: "Every kind is taught in its own way", blocks: [
        list(
          "**Tables**, like Excel and CSV: you see your own rows, charts that compare them, how they develop, and what stands out. The app counts every number itself. Ask things like **Which month was best in each city?**",
          "**Papers, chapters and Word files**: their own figures come onto the board as they are printed, sentences are quoted word for word, and a drawing beside them makes the hard part simpler.",
          "**Slides**: the teacher gives the talk that belongs to them, and says what stands between the points.",
          "**Code**: the real lines, how the parts work together, and one run by hand.",
          "**A photo**, for example of your homework: the teacher points at what is on it, and gives hints before the solution.",
        ),
      ] },
      { title: "Page numbers", blocks: [p("When the teacher says something from your book, it names the page. **Sources** in the study kit lists the places.")] },
      { title: "Use it again", blocks: [p("The book stays in your library under **Documents**. Press **Learn from it** to ask something new. Put it into a subject, and every session of that subject can use it.")] },
    ],
  },
  {
    slug: "library", title: "Your library", group: "Keep", intro: "Every session and everything made from it, on the first page.",
    parts: [
      { title: "Sessions", blocks: [
        image("library", "A session that was opened in the library."),
        p("Press a session and it opens to show its board, notes, cards, quiz, podcast and drawings. Press one of them to go there. What does not exist yet can be made from here."),
        p("On its own page a session has its parts at the left and a button for the board."),
      ] },
      { title: "Go on or play again", blocks: [p("Open a lesson to see its board. **Play it again** gives you the lesson with voice and pen, as it was. If you stopped before the end, **Go on with the lesson** continues it. You can also simply ask something new.")] },
      { title: "Subjects", blocks: [
        p("A subject keeps sessions together, like a folder. Press **New subject** and give it a name."),
        list("Whatever you ask while a subject is open is kept in it.", "Documents you add to a subject are there for all of its sessions.", "An older session is moved with **Put into a subject**.", "If you delete a subject, its sessions and documents stay."),
      ] },
      { title: "Find something", blocks: [p("The search field looks through everything that was said, your notes and your cards.")] },
      { title: "Delete something", blocks: [p("Open a session and press the bin. Everything made from it is deleted with it.")] },
    ],
  },
  {
    slug: "study-kit", title: "The study kit", group: "Keep", intro: "What stays when the lesson ends.",
    parts: [
      { title: "Notes", blocks: [
        p("They are written when the lesson ends, with the drawings in place. Click a paragraph to hear that part of the lesson again. **In detail** opens each part written out in full, with every step, worked examples and practice questions. **Translate** turns notes and cards into any of 23 languages: all 22 languages of the Indian constitution, and English."),
        image("notes", "Notes on a page of their own."),
      ] },
      { title: "Cards", blocks: [
        p("Think of the answer, turn the card, and say how it went. Each card comes back shortly before you would forget it: after minutes at first, later after weeks."),
        table(["Question", "With a small drawing, so that you remember it by sight."], ["Gap", "A sentence from the lesson with one word missing."], ["Drawing", "A drawing from your own board. One word in it is covered."], ["Picture", "A picture that was on the board, with a question about it."]),
        p("You can also drag a turned card: to the right if you knew it, to the left if it should come again. **Practise** on the first page takes you through the waiting cards of all lessons."),
        image("cards", "A card made from the board of the lesson."),
      ] },
      { title: "Quiz", blocks: [
        p("Choices, true or false, and steps to put in order. The options are mixed anew each time. When an answer is wrong you see what is mistaken in it and what is right, and the teacher can draw it for you."),
        p("Turn **Against the clock** off before you start if you would rather take your time. At the end you can go through the missed questions once more."),
        image("quiz", "A wrong answer is explained at once."),
      ] },
      { title: "Podcast", blocks: [
        p("Two people talk the lesson through, in short parts that can be heard one by one. Making it takes about a minute, and then it is kept."),
        p("Click anywhere on the line to go there, or on a sentence in the text. After the last part comes the podcast of your next session."),
        image("podcast", "A podcast with its parts, and the text beside it."),
        p("Press **In another language** to make it once more in any of the eleven languages. All of them are kept, and you change between them above the player. **Share** gives the sound file to another app, or saves it so that you can send it."),
      ] },
      { title: "Class recordings", blocks: [
        p("When you leave a class, it is made into a video: the board as it was written, the voice, your questions and subtitles. That happens on your own computer and costs no credit. It takes a few minutes for a long class, and waits while a teacher is talking."),
        p("You find it under **Recording** in the session, and all of them under **Recordings** in the library. For an older session press **Record this class**. If you don't want recordings, turn them off in **Settings**, under **Files**."),
      ] },
      { title: "Where your files go", blocks: [
        p("Eklavya puts everything into the folder **Eklavya** in your downloads, with a folder for every session. Choose another place in **Settings**, under **Files**."),
        p("The name of a file says which session it belongs to, what it is and from when it is, for example **Why the sky is blue - Podcast (Hindi) - 2026-12-27.m4a**. The same is written inside the file, with the subject and what it is about."),
      ] },
      { title: "Download", blocks: [p("Every part has a **Download** button. The pages need neither Eklavya nor the internet, so you can also send them to a friend."), table(["Notes", "A page to read or print, or Markdown"], ["Cards", "A page on which you turn them, or a file for Anki"], ["Quiz", "A page with questions, answers and your score"], ["Podcast", "A sound file (M4A) for each language"], ["Recording", "A video (MP4)"], ["Board", "A picture, or a file for Excalidraw that you can edit"])] },
    ],
  },
  {
    slug: "languages", title: "Languages", group: "Keep", intro: "Ask in the language you think in.",
    parts: [
      { title: "The eleven languages it speaks", blocks: [p("English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia.")] },
      { title: "Twelve more to read", blocks: [p("Notes and cards can also be put into Assamese, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Nepali, Sanskrit, Santali, Sindhi and Urdu. Open them and press **Translate**. The first version is kept, so you can always go back.")] },
      { title: "How the language is chosen", blocks: [p("The teacher answers in the language you ask in. Mixing two, like Hindi with English words, is fine. To fix one language, choose it at the top right."), p("Technical terms stay in English where people usually say them in English, so that you recognise them in your book.")] },
    ],
  },
  {
    slug: "windows", title: "The Windows app", group: "Use it", intro: "A small program that waits until you have a question.",
    parts: [
      { title: "Install it", blocks: [steps(`[Download the newest version](${RELEASES}/download/Eklavya-Setup.exe).`, "Open the file and follow it.", "Paste your Sarvam key when the settings open."), note("Windows may warn you, because the app is new and not signed. Press **More info**, then **Run anyway**, if you downloaded it here.")] },
      { title: "Good to know", blocks: [list("It needs a key of your own from Sarvam.", "Windows keeps the key encrypted.", "When there is a new version, a button at the top says so. Press it, open the file, and your lessons and settings stay.", "Ctrl + Shift + E brings it up from any other program, listening.", "Your lessons stay on this computer. To move them, save them to a file in **Settings**, under **Your data**.")] },
    ],
  },
  {
    slug: "keys", title: "Keyboard", group: "Use it", intro: "You can do nearly everything without the mouse.",
    parts: [{ title: "All keys", blocks: [table(["Any letter", "Start typing a question"], ["Ctrl + M", "Microphone on or off, also while you type"], ["Space", "The same, or talk while you hold it"], ["Ctrl + Shift + E", "Talk to the teacher from any program"], ["Delete", "Remove the chosen picture"], ["Escape", "The teacher stops. On a page of the study kit: back to the library"], ["Ctrl + V", "Put a picture on the board"], ["Ctrl + Z", "Take back a pen line"], ["1 to 4", "Answer a card, or choose in a quiz"], ["A to D", "Choose in a quiz"], ["Enter", "Next question"], ["Ctrl + .", "Show delays and cost"])] }],
  },
  {
    slug: "your-data", title: "Your data", group: "Use it", intro: "What stays with you, and what has to leave.",
    parts: [
      { title: "What stays on your device", blocks: [p("Lessons, voices, recordings, notes, cards, books, pictures and your key. There are no accounts, no tracking and no advertising."), p("Eklavya also keeps a log of what it did, with times and prices, to find mistakes. It is a file on your computer. It is sent to nobody, never holds your key, and goes with **Delete everything**.")] },
      { title: "What is sent", blocks: [table(["To Sarvam", "What you say, type, draw and upload, so that it can be answered."], ["To Exa and Wikipedia", "Search words, when the teacher looks something up."], ["To Wikipedia and Wikimedia", "Words for a picture, when you or the teacher want one."]), p("Nothing passes through a server of ours, because there is none. This website only shows pages, and asks GitHub how many stars the project has.")] },
      { title: "What the teacher remembers", blocks: [p("Questions that were hard for you, so that they are explained with more care. You can read and remove them in **Settings**, under **Your data**. There you can also save everything except the recordings to a file, bring such a file to another computer, or delete everything on this device.")] },
    ],
  },
  {
    slug: "problems", title: "If something is wrong", group: "Help", intro: "The usual problems and what helps.",
    parts: [
      { title: "It does not hear me", blocks: [p("Look in the Windows settings, under **Privacy & security**, **Microphone**, whether desktop apps may use it. Then press the feather again. Until it works, you can type.")] },
      { title: "It hears itself", blocks: [p("Use headphones, or hold space while you talk.")] },
      { title: "There is no sound", blocks: [p("Look whether Eklavya is muted in the volume mixer of Windows. If the voice service does not answer, the lesson goes on in writing.")] },
      { title: "My credit runs out", blocks: [p("**Settings**, **Usage** shows what every day cost and for what. Sarvam does not tell apps how much credit is left, so write it there once. From then on you see at the top how many percent are left, and you are warned below ₹10.")] },
      { title: "The key is not accepted", blocks: [p("Copy it again, without spaces. If it still fails, look at Sarvam whether the key is active and has credit.")] },
      { title: "Something in the lesson is wrong", blocks: [p("Say so: \"Are you sure?\" The teacher checks and corrects itself. Models make mistakes, so compare important things with your book.")] },
      { title: "Something else", blocks: [p(`[Tell us what happened](${ISSUES}). Say what you did, what you expected, and which version you use.`)] },
    ],
  },
  {
    slug: "how-it-works", title: "How it works", group: "Behind it", intro: "Why the voice and the pen stay together.",
    parts: [
      { title: "A script, not an answer", blocks: [
        p("The teacher does not write a text that is then read out. It writes a script, line by line: one spoken sentence, then what the hand draws during it. Each line is used as soon as it is complete, so the voice starts while the rest is still being written."),
        code('> Air is made of tiny molecules, and they push light sideways.\n@heading "Scattering" peacock\n@underline air\n@picture sunset "red evening sky" "Evening light"'),
        p("Voice and pen share one clock. When you interrupt, that clock stops, and with it everything else."),
      ] },
      { title: "Who does what", blocks: [table(["Saaras V4", "Hears you, and hears when you interrupt"], ["Sarvam 105B Conversations", "Teaches: speaks and draws. Plans the lesson, writes notes, cards, quiz and podcast"], ["Sarvam Prism", "Decides whether you asked something or only said \"hmm\""], ["Bulbul V4 Flash", "Speaks"], ["GLM 5.3 Flash", "Prepares diagrams, builds figures, checks solutions, looks at your drawings and chooses pictures"], ["EmbeddingGemma 2", "Finds the right place in your book"], ["Document AI", "Reads PDFs, scans and photos"], ["Sarvam Translate", "Translates your notes"])] },
      { title: "Read the code", blocks: [p("Everything is [open source](https://github.com/B-Bazinga/Eklavya), under the MIT license.")] },
    ],
  },
  {
    slug: "whats-new", title: "What is new", group: "Behind it", intro: "Every version and what it brought.",
    parts: [
      { title: "0.11.2", blocks: [p("2 January 2027"), list("**Updates are easier to see**: when there is a new version, the first page says once what it brings. The button in the bar stays until you have it, and a lesson is never interrupted.", "**No update is missed**: without internet, or after the computer slept, Eklavya looks again soon instead of hours later.", "Eklavya 0.10.1 and older cannot tell you about new versions. If you have one of them, download this one once by hand.")] },
      { title: "0.11.1", blocks: [p("2 January 2027"), list("**More faithful to long documents**: the teacher now sees how every chapter begins, not only the few passages a search finds, so names, years and numbers come from the document, with their page.", "A question that you ask right after the opening is answered from your document, and aloud.", "**A podcast is finished** even when the voice gets stuck in one sentence.", "Small logos in a document are no longer shown as figures.")] },
      { title: "0.11.0", blocks: [p("2 January 2027"), list("**It teaches by what you bring.** A spreadsheet becomes an analysis, a paper is taught from its own figures and words, slides become the talk that belongs to them, and code is explained from its real lines.", "**Tables**: charts, comparisons, developments over time and the rows that matter, drawn by hand on the board. The app counts every number itself, so they are exact.", "**Papers and books**: the figures of your PDF, Word file or slides go on the board exactly as printed, with their page, and a drawing beside them makes them simpler. Sentences are quoted word for word, and only if they really stand there.", "**Lines go through their points**: a chart of numbers no longer rounds off its peaks.", "Recording a class no longer slows the app down, above all when there is a ₹ on the board.")] },
      { title: "0.10.3", blocks: [p("2 January 2027"), list("**Bring any document**: Word, Excel, PowerPoint, OpenDocument, EPUB, web pages, notebooks, Markdown, CSV and every other kind of text, next to PDFs and photos. They are opened on your own computer, at once and without using credit.", "Learning from your own documents works again. Sarvam had begun to send the text of a document compressed, and the app could not read that.")] },
      { title: "0.10.2", blocks: [p("29 December 2026"), list("**The app tells you when there is a new version**: a button at the top downloads it. Your lessons and settings stay.", "Links open in the browser again, like the one for getting a key.", "Pictures from Wikipedia appear on the board again.", "The installer has the new logo too.")] },
      { title: "0.10.1", blocks: [p("29 December 2026"), list("**A new logo**: the letter ए, drawn by a peacock.", "**Notes and cards in 23 languages**: every one of the 22 languages of the Indian constitution, and English. The teacher speaks eleven of them.", "**Long notes can be translated again**: many sentences travel in one request, and when the minute is used up, the app waits for the next one instead of giving up.")] },
      { title: "0.10.0", blocks: [p("27 December 2026"), list("**It writes while it talks**: names, numbers and important facts go on the board as they are said, so you can read along.", "**Better diagrams**: they are prepared before the teacher needs them, with signs, colours that mean something and one thing in the middle. There are charts too.", "**The first page of the app** is printed in dots of ink now, like the website.", "**Class recordings**: every class becomes a video with board, voice and subtitles, made on your own computer.", "**Podcasts in more languages**: make the same podcast in any of the eleven, and share it.", "**One folder for your files**, and you choose where it is. Every session has a folder of its own in it.", "**Files say what they are**: session, kind, language and date are in the name, and also inside the file.", "Podcasts are saved as M4A, which is much smaller.", "The teacher no longer reads the internal names of drawings aloud.")] },
      { title: "0.9.0", blocks: [p("27 December 2026"), list("**Say your question**: the microphone in the field writes down what you say, in any of the languages.", "**A board like a magazine**: sections stand beside each other in columns, with lines between them, and the whole screen is used.", "**Better diagrams**, drawn with Mermaid.", "**Five teachers** with a character of their own. Hear them and choose one in the settings.", "**More pictures or more text**: how the board is filled is a setting now, and no question at the beginning.", "**A real player for podcasts**: parts, a line to jump on, back and forward, and what to hear next.", "**Everything can be downloaded**: notes, cards and quizzes as pages that open in any browser.", "**Subjects** keep sessions together, with documents that all of them use.", "**The library** opens a session to show everything that was made from it.", "**Your credit in percent**, always in sight, and in the settings what it went to.", "The bar of the app is the bar of its window. The feather is smaller while you speak.")] },
      { title: "0.8.0", blocks: [p("27 December 2026"), list("**Drawn while it is said**: every part of a diagram appears with the sentence about it.", "**Tidy diagrams**: from top to bottom, with clear arrows, and the next one close by. The board grows downwards.", "**Your kind of notes**: key points, full sentences or for an exam, in English, in your language or mixed.", "**It knows when you do not mean it**: talk in the room no longer stops the lesson.", "**Mute** with a button or Ctrl + M.", "**A place to upload** with progress, on the first page and among your books.", "Real pictures from the web come first for everything with a complicated look.")] },
      { title: "0.7.0", blocks: [p("27 December 2026"), list("**A thorough teacher**: explains with every step, writes longer passages on the board, and answers as long as the question needs. Choose short, normal or thorough in the settings.", "**Notes in detail**: every part written out, with derivations, worked examples and practice questions.", "**Figures** of machines, apparatus and landscapes, built from solid parts in a few seconds. Free drawings are gone.", "**Better pictures**: labelled diagrams are found too.", "**Usage** in the settings: what each day cost, what is left, and a warning before it runs out.", "Plans, notes and quizzes no longer fail halfway.")] },
      { title: "0.6.0", blocks: [p("27 December 2026"), list("**Long books** are read in parts, up to 100 pages. Every part of a lesson looks up its own place in them.", "**Hindi in Latin letters** is understood as Hindi: write *samajh nahi aata* and get your lesson in Hindi.", "**About you**: say in the settings which class you are in and what you like.", "**Another subject** gets a lesson of its own.", "When something fails, **Try again** goes on from there. Nothing of the lesson is skipped.", "Quiz answers are checked a second time before you see them.", "Notes and cards learn what was said after they were made. What you have practised stays.", "A podcast is finished also when you leave the lesson.", "**Take everything with you** in one file, to another computer or into the Windows app.", "A key is tried when you save it.")] },
      { title: "0.5.0", blocks: [p("26 December 2026"), list("**A much smaller Windows app**, rewritten in Rust. The installer went from 120 MB to 8 MB, and the app takes about a quarter less memory.", "**The podcast birds talk to each other**: beaks move with the voice, and whoever listens nods.", "Lessons take about a tenth of the space they took before.", "A dropped connection no longer leaves the teacher waiting. Busy moments are tried again.", "Two quick remarks get one answer.", "Less work for your computer while the board is being drawn.")] },
      { title: "0.4.0", blocks: [p("26 December 2026"), list("**Cards** with pictures, gaps, and drawings from your board with one word covered. Drag them left or right.", "**Quizzes** against the clock, with three kinds of questions, mixed options and a reason for every wrong answer.", "**Podcasts** you can read along, word by word, with two birds on a wire that moves with the voice.", "Notes are set larger, with the main points by hand.", "A new logo.", "The landing page prints its valley in much finer dots and shows the whole app at work.")] },
      { title: "0.3.0", blocks: [p("26 December 2026"), list("**Lessons begin as a conversation**: the core first, then what you need.", "**Teach me this** starts at once, while your file is still being read.", "**Add pictures** from the web, have them drawn, and move or resize them on the board.", "**Better drawings**: brush lines, soft colour and eighty small ink pictures instead of boxes.", "The feather grows and moves with your voice. Tap space to talk, or press Ctrl + Shift + E in the Windows app.", "A new first page beside a lotus lake, with your library below it.", "A new landing page, with a lesson you can watch and interrupt.")] },
      { title: "0.2.0", blocks: [p("26 December 2026"), list("**A library** on the first page, with every lesson, note, card, quiz, podcast, drawing and book.", "**Real pictures** on the board, and your own when you drop or paste them.", "**Practise** goes through the waiting cards of all lessons.", "Notes, cards and quizzes open on a page of their own.", "A new look: drawings in one ink, lettering by hand, and the peacock feather as the logo.", "**Day and night**, which follow your computer until you choose one.", "Settings open in a window of their own, with the speed of the voice and the look.", "Three example lessons to look around in.", "These docs.")] },
      { title: "0.1.0", blocks: [p("26 December 2026"), list("The first version: a teacher that talks, draws, listens and stops when you interrupt.", "Eleven languages.", "Lessons from your own books, and web search with sources.", "Notes, cards, a podcast and a quiz from every lesson.", "The Windows app.")] },
    ],
  },
];

export const idOf = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const plainText = (b: Block) => (b.t === "table" ? b.rows.flat().join(" ") : "items" in b ? b.items.join(" ") : b.text).replace(/\*\*|`|\]\([^)]*\)|\[/g, "");
