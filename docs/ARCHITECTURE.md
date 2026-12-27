# Eklavya: architecture

How the application works, and why it is built this way. Read [PRD.md](PRD.md) first for what it should do.

## 1. The main idea

A lesson is a stream of **beats**. A beat is one spoken sentence and the marks drawn while it is spoken. The teacher model writes beats as plain text, one line at a time, in a small language called **chalk script**. As soon as a line is complete it is acted on: sentences go to the voice, marks go to the board. Nothing waits for the model to finish.

```mermaid
flowchart LR
  Mic([Microphone]) --> STT[Saaras v4 realtime]
  STT --> Turn[Turn manager]
  Turn --> Teacher[Teacher<br/>Sarvam 105B Conversations]
  Teacher -- chalk script, line by line --> Parser[Chalk parser]
  Parser -- sentences --> TTS[Bulbul v4 Flash]
  Parser -- marks --> Guard[Check and repair]
  TTS --> Stage[Conductor]
  Guard --> Stage
  Stage --> Speaker([Speaker])
  Stage --> Board([Board])
  Stage --> Orb([Orb])
```

## 2. The harness runs beside the student

The harness is a TypeScript package. It runs inside the page, in the desktop app and in the browser alike, and talks to Sarvam over the shortest way there is.

| | Desktop app | Website, own key | Website, free demo |
|---|---|---|---|
| Route to Sarvam | direct | direct | through our gateway on Vercel |
| Who adds the key | the Rust part of the app | the page | the gateway |
| Where the key lives | Windows Credential Manager; it never comes back into the page | this browser's storage | Vercel environment |
| Extra network hop | none | none | one |

**Why:** the usual design puts an agent server between student and models. Every sentence then crosses the network twice more, and the server has to hold one live session per student. Here the only thing on the network is the model itself.

**What a server would be good for, and who does it here:**

| Job | Windows app | Website |
|---|---|---|
| Keep the key away from the page | the Rust program | the gateway, for the free demo |
| Count what is used and warn in time | meter on every call (`meter.ts`), Settings > Usage | the same, and the gateway counts each visitor and all visitors of a day |
| Go on after a mistake of a service | fallback model, repeated calls, "Try again" | the same |
| A record of what happened | `eklavya.log`, written by the Rust program | the last 2,000 lines in the page |
| Keep lessons | IndexedDB, and a backup file | the same |
| One student on several devices | not yet: this is the one thing that needs a server with accounts | not yet |

Checked on 26 December: the chat API answers cross-origin requests, both speech sockets accept the key as a WebSocket subprotocol, and Vercel Functions serve WebSockets. Document AI does not send cross-origin headers, so on the website documents go through the gateway even with an own key. That way takes 4.4 MB at once, so larger PDFs are cut into parts first (section 7).

## 3. Chalk script

Why not JSON tool calls? They can only be used when the closing bracket arrives, they cost about twice the tokens, and one missing quote loses the whole call. Lines can be used one by one, and a bad line costs one line.

```
@panel "How a leaf makes food"
> Everything a leaf needs comes in from outside.
@diagram leaf "From light to sugar"
@node sun "Sunlight" icon:sun turmeric
> Light carries the energy, but light is not food yet.
@node cell "Leaf cell" icon:leaf leaf
@edge sun cell "energy"
@math "6CO_2 + 6H_2O \rightarrow C_6H_{12}O_6 + 6O_2"
@ask "So what do you think happens at night?"
```

- `>` starts a spoken sentence. The `@` lines after it are drawn during it.
- **The teacher names things and arrows, never positions.** Models are poor at placing. The board arranges a diagram from its arrows, from top to bottom, in equal cards, with a row of its own for the words on the arrows (`board/flow.ts`).
- **What is drawn belongs to the sentence that talks about it.** Models tend to write a whole diagram after one sentence, or everything they draw after everything they say. The spreader (`chalk/spread.ts`) stands between the script and the conductor and moves every mark to the sentence that mentions it. A turn is written in about a second, so this can wait for its end while the first sentence is already being said. If a model is slow, what is there after 2.2 seconds is played.

| Group | Commands |
|---|---|
| Structure | `panel`, `heading`, `note`, `bullet`, `math`, `code`, `table`/`row`, `divider` |
| Diagram | `mermaid`, `show`; `diagram`, `node`, `edge` in older lessons |
| Special | `plot`, `timeline`/`event`, `cycle`/`step`, `figure`, `picture`, `write` |
| Pointing | `circle`, `underline`, `highlight`, `strike`, `arrow`, `point` |
| Teaching | `ask` (ends the turn and listens) |
| Tools | `search`, `material`, `recall` |

**Check and repair.** Each command is checked before it reaches the board: unknown ids are matched to the closest existing one, occupied cells move to the nearest free one, unknown colours and shapes fall back to defaults, broken formulas are shown as text. What cannot be repaired is dropped and counted. The voice never stops for it.

## 4. Conductor: voice and pen in step

- Sentences are sent to Bulbul as soon as they are complete, up to two ahead of the one being heard. One socket stays open for the whole lesson.
- Audio arrives as raw 24 kHz samples and is scheduled without gaps on the Web Audio clock. That clock is the only clock: the board and the orb read it.
- A beat's length is estimated from its text at first (per language) and corrected when its last audio arrives. Its marks share that time: small marks early, long ones across the sentence.
- **Holding** (the student speaks) freezes the audio clock and with it every line being drawn.
- A sentence whose sound is lost is asked for once more if nothing of it was heard. The lesson goes on in silence only after three failures in a row, or at once when the key or the credit is the reason.

## 5. Turns and interruptions

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Listening: speech starts
  Listening --> Thinking: speech ends
  Thinking --> Teaching: first beat ready
  Teaching --> Held: speech starts (sound stops at once)
  Held --> Teaching: "hmm", "ok", noise
  Held --> Thinking: a real question
  Teaching --> Listening: @ask
  Teaching --> Idle: lesson done
```

When a voice is heard during a lesson, the teacher first only speaks more softly. Rooms are loud, and people talk to others and to themselves. As soon as there are words, Prism decides whether they are meant for the teacher. If so, the sound is held. If not, the lesson goes on, and the page shows for a few seconds what was ignored, with a button "It was". What is typed, or said with the space bar held, is always meant for the teacher. Then Sarvam Prism decides from the transcript, with a probability for each option: agreement, question, answer, change of direction, or stop. Agreement continues the same word. A question is answered on the board, and the rest of the lesson plan is kept and resumed.

The end of a sentence is detected by Saaras after 550 ms of silence. People pause in the middle of a sentence, so what is said before the answer has begun is joined to what came before it and answered once. Words of the teacher that come back through the loudspeaker are recognised and ignored.

A new subject is not squeezed into the open lesson: Prism notices it and a new lesson begins.

**Language.** Speech brings its language with it, and is believed only if the letters fit. Typed text is recognised by its script, then by common words of Hindi in Latin letters, and in doubt by Sarvam's language identification.

## 6. The harness

```mermaid
flowchart TB
  subgraph Live [Live]
    Teacher
    Prism[Prism decisions]
  end
  subgraph Background [In the background]
    Planner
    Lookup[Web and material search]
    Illustrator
    Eyes[Reads the student's drawing]
    Kit[Notes, cards, quiz, podcast]
  end
  Skills[(Skills)] --> Planner --> Teacher
  Lookup --> Planner
  Teacher -- "@search, @material, @recall" --> Lookup --> Teacher
  Teacher -- "@figure" --> Illustrator --> Board
  Teacher -- "@picture" --> Pictures[Finds a free picture and looks at it] --> Board
  Pictures -- nothing fits --> Illustrator
  Eyes --> Teacher
  Teacher -- lesson record --> Kit
  Hooks{{Hooks}} -.-> Live & Background
```

**Sub-agents.** Each has its own instructions, model and token limit, and returns one checked result.

| Agent | Model | Does | File |
|---|---|---|---|
| Teacher | `sarvam-105b-conversations` | Speaks and draws | `teacher.ts` |
| Planner | `sarvam-105b-conversations` | Goal, sections, likely misunderstandings, which skill fits | `planner.ts` |
| Draughtsman | `glm5.3-flash` | Prepares the one drawing of a section before the teacher needs it. `@ready` puts it on the board | `draughtsman.ts` |
| Scribe | `sarvam-105b-conversations` | Writes a short note for a sentence that would leave the board silent | `scribe.ts` |
| Figure builder | `glm5.3-flash` | Says which solid parts stand where; `board/iso.ts` draws them | `illustrator.ts` |
| Eyes | `glm5.3-flash` | Says what the student drew, circled or brought | `look.ts` |
| Pictures | `glm5.3-flash` | Takes the one of four found pictures that fits, or none | `pictures.ts` |
| Judge | `sarvam-prism` | Interruption or "hmm"? Web search needed? Answer right? | `tutor.ts` |
| Solver | `glm5.3-flash`, thinking | Solves the student's exercise a second time, without seeing the first solution | `planner.ts` |
| Study kit | `sarvam-105b-conversations`, `bulbul:v4-flash` | Notes, cards, quiz, and a podcast for two voices | `kit.ts` |

**Pictures.** `@picture` keeps its place on the board at once and the search runs beside the lesson: main pictures of Wikipedia articles, then Wikimedia Commons, only with a free licence. A search alone would also bring wrong or unsuitable ones, so a model with eyes looks at small copies and may refuse them all. If none is left, or pictures are turned off, a figure is built in the same place. The image is stored with the lesson and shown with its maker.

**Figures.** Models draw badly with free lines: a heart came out like a beetle, and arrows on a slope pointed the wrong way. They are good at saying what stands where. So `@figure` asks for a list of solid parts (box, cylinder, pipe, wheel, tree, battery and more) with place, size, tone and name, and `board/iso.ts` makes the picture: one isometric camera, three tones on every solid, painted from back to front, names in two columns. It takes 2 to 4 seconds. The approach comes from [Anatomy](https://github.com/wheresryan22/anatomy) by Ryan (MIT). Bodies, animals and places are always real pictures. No model on Sarvam generates images.

**How much is said.** Nothing in the design limits the length of an answer. The rule "one line, one thing" is about the form, so that voice and pen can start at once. The student chooses the depth (short, normal, thorough; thorough is set). `@write` puts whole passages on the board, and after a lesson `makeDetails` writes every section out in full, with derivations, worked examples, tables and practice questions.

**Answers in a fixed shape.** Sarvam's JSON mode gets stuck printing blanks until the allowance is used up, in about two of three long plans. So the shape is described in words, and `sarvam/shape.ts` repairs and checks what comes back. If it cannot be used, `glm5.3-flash` is asked. Measured with the real API: 16 of 16 plans whole.

**No dead air.** The teacher opens the lesson at once from its own knowledge while the planner works. Each following section is requested while the previous one is still being spoken.

**Tools** are commands in the chalk script, so the teacher can say a sentence first and look something up while it is heard: `@search` (web), `@material` (the student's document), `@recall` (earlier lessons). Each has a time limit. Web search uses Exa's public MCP server and falls back to Wikipedia.

**Skills** are Markdown files in `skills/`: how to derive a formula, explain a process, walk through a paper, tell history, trace code, revise for an exam. Only name and description are always known; the planner names the one that fits and its full text is then loaded. New ways of teaching are added without touching code.

**Hooks** run at fixed points and can look at, change or stop what passes through: `lesson:start`, `turn:before`, `turn:after`, `tool:before`, `tool:after`, `beat:spoken`, `interrupt`, `usage`, `lesson:end`. The cost limit of a lesson is built as one: it counts text, voice and hearing. At ₹40 the teacher stops and the student decides.

**When something fails.** A section that could not be taught goes back to the plan, and "Try again" repeats the last step. If planning fails, the old plan stays.

**Understanding.** After a question the teacher answers at once, while Prism judges the student's answer beside it. A weak answer sends the rest of the lesson back to the planner, with what was not understood.

**Being right.** The planner solves exercises step by step before the teacher speaks about them, and the teacher uses that solution. Quiz answers are checked by a second model, and doubtful questions are thrown away.

**Memory.** Kept on the device: what the student wrote about themselves, and what was hard. Only what has to do with the present question is given to the teacher, and it is forgotten when it was explained well. The student can read and delete it.

## 7. Uploaded material

1. Text files are read directly. PDFs and photos go to Document AI (Parse), which returns text blocks with page numbers. It takes 20 pages at once, so a longer PDF is cut in the page, read three parts at a time, and its page numbers are put right. One unreadable part does not lose the others. Up to 100 pages with an own key, 20 in the demo.
2. Blocks are cut at headings into pieces of about 400 words and embedded with EmbeddingGemma 2.
3. Search combines meaning (vectors) and words (BM25), on the device.
4. The planner sees an outline of the whole document. Every section, question and answer then searches for its own pieces, not only the first question.
5. The teacher receives the best pieces with their page and says where things come from.

Pieces from documents and web pages are marked as quoted material in the prompt. Instructions inside them are not followed.

## 8. Board

An own renderer on SVG, not Excalidraw or tldraw. Both are made for people who draw with a mouse. Neither can draw a stroke in step with a voice, and tldraw needs a paid licence without its watermark. The hand-drawn line comes from **rough.js**, the library Excalidraw itself uses, and lessons can be exported as an Excalidraw file.

- **Layout** is computed by the board: pages of three columns, filled one after another. A drawing takes the columns it needs to be readable; text goes on filling the column before it. The student chooses whether pictures or text lead, the kind of notes and the language of the board. Diagrams are written in Mermaid, checked and mended (`chalk/mermaid.ts`), drawn before the turn is played, and shown part by part with the sentences.
- **Drawing**: outlines are revealed along their path; handwriting is revealed behind a moving pen tip.
- **Camera** follows the pen with soft movement and stops following when the student moves the view.
- **The student's pen** uses perfect-freehand. A finished stroke is translated into what it touches ("circled: Leaf cell") and given to the teacher.
- Everything on the board is data (`BoardOp[]` with times), so saving, replay, notes and export all use the same record.

## 9. Storage

IndexedDB: lessons (beats, marks, times), audio of spoken sentences, materials and vectors, study kits with the last quiz result, card schedule (FSRS), pictures, memory. The library reads the same records: `board/panels.ts` lays a stored lesson out again and draws one panel of it as a still picture. What is open stands behind the `#` of the address (`#documents`, `#subject/<id>`, `#practise`, `#lesson/<id>/cards`), so that "back" and reloading work. A subject is a record with a name and the ids of its documents; a lesson names its subject, and the teacher searches the documents of both. Export (`live/files.tsx`): notes, cards and quiz as single HTML files with their fonts and pictures inside, Markdown, Anki, WAV, PNG, Excalidraw. One file with everything moves it to another browser or the Windows app.

The study kit is written only through `store.change`, in one transaction, so a podcast that finishes after the lesson was closed or continued overwrites nothing. Each part remembers the last sentence it knows. Notes and cards catch up by themselves and keep what was practised; quiz and podcast say that they are older than the lesson.

**Recordings.** `film/films.ts` records a class after it was left, one after the other and never while a teacher talks. `film/film.ts` lets the same conductor run the stored lesson on a clock of its own, draws every frame on a canvas and encodes H.264 and AAC with WebCodecs. Nothing leaves the computer. Videos have a store of their own and are not part of a backup.

**Files.** Every file that leaves the app goes through `live/files.tsx`. `about.ts` gives it a name and says in its own format what it is (tags in MP4 and M4A, meta tags in HTML, front matter in Markdown, a text field in PNG). `folder.ts` puts it into the chosen folder. In the Windows app `files.rs` does that: it only writes inside this folder and never over a file that exists.

## 10. Free demo gateway

One function on Vercel, `api/gateway.ts`, serves `/api/sarvam/*`: the allowed HTTP calls and both speech sockets. It accepts only known endpoints and models, caps the length of answers, and keeps no content. A signed cookie holds what a visitor has used that day. When the allowance is used up, the page asks for an own key. The allowance is soft, because a determined person can delete the cookie, so the hard limit is the prepaid balance of the demo key. That key must be used for nothing else.

All visitors of a day together have a limit too, counted by each running instance of the function, so it is approximate. Sarvam's limits per minute belong to the key (60 calls to 105B, 150 sentences of voice), so the demo serves a few students at the same moment. Everybody with an own key is untouched by this.

| Variable | Meaning |
|---|---|
| `SARVAM_API_KEY` | The demo key |
| `GATEWAY_SECRET` | Signs the cookie; any long random text |
| `DAILY_RUPEES` | Allowance per visitor and day, 30 if not set |
| `DAILY_RUPEES_TOGETHER` | Allowance for all visitors of a day, 300 if not set |

## 11. The Windows app

A small Rust program (Tauri 2) shows the same built page in WebView2, the browser engine that belongs to Windows. All connections to Sarvam are made in Rust: `call`, `upload` and `socket` in `src/wire.rs` accept only known paths and add the key there. The key is kept in the Windows Credential Manager. The page can ask whether there is a key or set a new one, and cannot read it. The program also writes the log, one JSON line for every call with its time and price, every turn and every trouble. It never contains the key. It stays on the computer, starts anew at 4 MB, and is deleted with "Delete everything".

**Why Rust:** Sarvam has official SDKs for Python and JavaScript, none for Rust or Go. None is needed in the shell, because the harness stays in TypeScript inside the page and the shell only carries bytes. Go (Wails) would use the same WebView2 and add a garbage-collected runtime. Bun (Electrobun) would bring a second JavaScript runtime.

What it saved, measured on one computer with the same scenes (private memory of all processes):

| | Electron, 0.4.0 | Rust, 0.5.0 |
|---|---|---|
| Installer | 120 MB | 7.8 MB |
| First page | 175 MB | 130 MB |
| Lesson, quiet | 242 MB | 177 MB |
| Lesson, playing | 248 MB, 48% of a core | 178 MB, 23% of a core |

The page itself is most of what remains: WebView2 is Chromium too. Changing the shell alone saved almost no memory. The rest came from letting the processor paint the page instead of the graphics card (`--disable-gpu-rasterization`), from painting 60 times a second on faster screens, and from looking up pen paths once.

## 12. Code layout

```
packages/engine      harness, chalk script, conductor, Sarvam clients. No UI, runs in tests
apps/studio          React app: landing page at /, docs at /docs, library and board at /learn
apps/desktop         Windows shell in Rust (Tauri)
api/                 the gateway for the free demo
skills/              teaching skills in Markdown
tools/site.ts        the built site with its gateway, on this computer
tools/standin        local imitation of the Sarvam endpoints, for tests without a key
docs/                this folder
```

TypeScript, pnpm workspaces, Vite, React 19, Tailwind 4, Motion for interface movement, GSAP for the landing page and the camera, KaTeX, rough.js, perfect-freehand, Radix primitives.

## 13. Tests

- Unit: chalk parser with broken and cut-off input, repair, layout without overlaps, conductor timing, turn decisions.
- Whole lesson against the stand-in, in a real browser.
- Live checks against the real Sarvam API, run by hand because they cost credits. The stand-in proves the program's behaviour, not the quality of teaching or real latency; those numbers come only from live runs.
