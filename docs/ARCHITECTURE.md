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

The harness is a TypeScript package with no server of its own. It runs inside the page, in the desktop app and in the browser alike, and talks to Sarvam directly.

| | Desktop app | Website, own key | Website, free demo |
|---|---|---|---|
| Route to Sarvam | direct | direct | through our gateway on Vercel |
| Who adds the key | Electron main process, to outgoing requests | the page | the gateway |
| Where the key lives | encrypted by Windows (`safeStorage`); the page never sees it | this browser's storage | Vercel environment |
| Extra network hop | none | none | one |

**Why:** the usual design puts an agent server between student and models. Every sentence then crosses the network twice more, and the server has to hold one live session per student. Here the only thing on the network is the model itself.

Checked on 26 December: the chat API answers cross-origin requests, both speech sockets accept the key as a WebSocket subprotocol, and Vercel Functions serve WebSockets. Document AI does not send cross-origin headers, so on the website it always goes through the gateway.

## 3. Chalk script

Why not JSON tool calls? They can only be used when the closing bracket arrives, they cost about twice the tokens, and one missing quote loses the whole call. Lines can be used one by one, and a bad line costs one line.

```
@panel "How a leaf makes food"
> Everything a leaf needs comes in from outside.
@diagram leaf 3x2
@node sun "Sunlight" 1,1 circle turmeric
@node leaf "Leaf cell" 2,1 box leaf
@edge sun leaf "energy"
> Light carries the energy, but light is not food yet.
@underline sun
@math "6CO_2 + 6H_2O \rightarrow C_6H_{12}O_6 + 6O_2"
@ask "So what do you think happens at night?"
```

- `>` starts a spoken sentence. The `@` lines after it are drawn during it.
- **Positions are grid cells, never pixels.** Models are poor at coordinates and good at "second column, first row". A diagram declares its grid size first, so its space is reserved and nothing jumps when parts are added.

| Group | Commands |
|---|---|
| Structure | `panel`, `heading`, `note`, `bullet`, `math`, `code`, `table`/`row`, `divider` |
| Diagram | `diagram`, `node`, `edge`, `group` |
| Special | `plot`, `timeline`/`event`, `cycle`/`step`, `sketch` |
| Pointing | `circle`, `underline`, `highlight`, `strike`, `arrow`, `point` |
| Teaching | `ask` (ends the turn and listens) |
| Tools | `search`, `material`, `recall` |

**Check and repair.** Each command is checked before it reaches the board: unknown ids are matched to the closest existing one, occupied cells move to the nearest free one, unknown colours and shapes fall back to defaults, broken formulas are shown as text. What cannot be repaired is dropped and counted. The voice never stops for it.

## 4. Conductor: voice and pen in step

- Sentences are sent to Bulbul as soon as they are complete, up to two ahead of the one being heard. One socket stays open for the whole lesson.
- Audio arrives as raw 24 kHz samples and is scheduled without gaps on the Web Audio clock. That clock is the only clock: the board and the orb read it.
- A beat's length is estimated from its text at first (per language) and corrected when its last audio arrives. Its marks share that time: small marks early, long ones across the sentence.
- **Pause** freezes the audio clock and with it every line being drawn.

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

When the student speaks during a lesson the sound is held immediately, before anyone knows what was said. Then Sarvam Prism decides from the transcript, with a probability for each option: agreement, question, answer, change of direction, or stop. Agreement continues the same word. A question is answered on the board, and the rest of the lesson plan is kept and resumed.

The end of a sentence is detected by Saaras after 550 ms of silence. Partial transcripts are used to prepare: when they stop changing, the uploaded material is searched before the final text arrives.

## 6. The harness

```mermaid
flowchart TB
  subgraph Live [Live, must answer in under a second]
    Teacher
    Prism[Prism decisions]
  end
  subgraph Background [In the background]
    Planner
    Researcher
    Illustrator
    Examiner
    Scribe
    Podcaster
  end
  Skills[(Skills)] --> Planner --> Teacher
  Skills --> Teacher
  Researcher --> Teacher
  Teacher -- "@sketch" --> Illustrator --> Board
  Teacher --> Examiner --> Teacher
  Teacher -- lesson record --> Scribe & Podcaster
  Hooks{{Hooks}} -.-> Live & Background
```

**Sub-agents.** Each has its own instructions, model, tools and budget, and returns one typed result.

| Agent | Model | Does |
|---|---|---|
| Teacher | `sarvam-105b-conversations` | Speaks and draws |
| Planner | `sarvam-105b` | Goal, sections, likely misunderstandings, which skill fits |
| Researcher | `sarvam-105b` | Searches the web and the material, returns facts with sources |
| Illustrator | `glm5.3` | Turns "cross-section of a heart, labelled" into strokes |
| Examiner | `sarvam-prism`, `sarvam-105b` | Judges an answer, writes the quiz |
| Scribe | `sarvam-105b` | Notes and flashcards |
| Podcaster | `sarvam-105b`, `bulbul:v4-flash` | Script for two hosts, then audio |

**No dead air.** The teacher opens the lesson at once from its own knowledge while planner and researcher work. Each following section is requested while the previous one is still being spoken.

**Tools** are typed functions with a schema, a time limit and a permission (`read`, `network`, `board`, `store`): `web_search`, `read_page`, `search_material`, `look_at_board`, `illustrate`, `make_notes`, `make_flashcards`, `make_podcast`, `make_quiz`, `translate`, `remember`.

**Skills** are Markdown files in `skills/`: how to derive a formula, explain a process, walk through a paper, tell history, trace code, revise for an exam. Only name and description are always known; the planner loads the full text of the one or two that fit. New ways of teaching are added without touching code.

**Hooks** run at fixed points and can change or stop what passes through: `lesson:start`, `turn:before`, `turn:after`, `tool:before`, `tool:after`, `board:before`, `beat:spoken`, `interrupt`, `lesson:end`. The built-in ones: board repair, cost limit, source tracking, latency log, saving, and starting the scribe at the end.

**Memory.** A short record per student, kept on the device: language, level, what was hard. The student can read and delete it.

## 7. Uploaded material

1. Text files are read directly. PDFs and photos go to Document AI (Parse), which returns text blocks with page numbers.
2. Blocks are cut at headings into pieces of about 400 words and embedded with EmbeddingGemma 2.
3. Search combines meaning (vectors) and words (BM25), on the device.
4. The teacher receives the best pieces with their page and says where things come from.

Pieces from documents and web pages are marked as quoted material in the prompt. Instructions inside them are not followed.

## 8. Board

An own renderer on SVG, not Excalidraw or tldraw. Both are made for people who draw with a mouse. Neither can draw a stroke in step with a voice, and tldraw needs a paid licence without its watermark. The hand-drawn line comes from **rough.js**, the library Excalidraw itself uses, and lessons can be exported as an Excalidraw file.

- **Layout** is computed by the board: panels side by side like a long blackboard, two columns in each, blocks from top to bottom.
- **Drawing**: outlines are revealed along their path; handwriting is revealed behind a moving pen tip.
- **Camera** follows the pen with soft movement and stops following when the student moves the view.
- **The student's pen** uses perfect-freehand. A finished stroke is translated into what it touches ("circled: Leaf cell") and given to the teacher.
- Everything on the board is data (`BoardOp[]` with times), so saving, replay, notes and export all use the same record.

## 9. Storage

IndexedDB: lessons (beats, marks, times), audio of spoken sentences, materials and vectors, study kits, card schedule (FSRS), memory. Export: Markdown, Anki (CSV), WAV, PNG/SVG, Excalidraw.

## 10. Free demo gateway

A small set of functions on Vercel: `/api/sarvam/*` for the allowed HTTP calls, `/api/live/*` for the two speech sockets, `/api/search` for search. It accepts only known endpoints and models, caps output length, and gives each visitor a signed allowance. When that is used up, the page offers the recorded lesson or your own key. Allowances per visitor are soft (a determined person can get a new one), so the hard limit is the prepaid credit balance of the demo key, which is separate from any other use.

## 11. Code layout

```
packages/engine      harness, chalk script, conductor, Sarvam clients. No UI, runs in tests
apps/studio          React app: landing page at /, the board at /learn
apps/desktop         Electron shell
api/                 gateway functions for the free demo
skills/              teaching skills in Markdown
tools/standin        local imitation of the Sarvam endpoints, for tests without a key
docs/                this folder
```

TypeScript, pnpm workspaces, Vite, React 19, Tailwind 4, Motion for interface movement, GSAP for the landing page and the camera, KaTeX, rough.js, perfect-freehand, Radix primitives.

## 12. Tests

- Unit: chalk parser with broken and cut-off input, repair, layout without overlaps, conductor timing, turn decisions.
- Whole lesson against the stand-in, in a real browser.
- Live checks against the real Sarvam API, run by hand because they cost credits. The stand-in proves the program's behaviour, not the quality of teaching or real latency; those numbers come only from live runs.
