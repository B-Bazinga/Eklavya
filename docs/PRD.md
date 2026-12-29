# Eklavya: product requirements

Version 1, 26 December 2026. Sarvam Year-End Hackathon, track "Learn a New Skill".

## 1. Why this exists

In the Mahabharata, Eklavya teaches himself. He shapes a teacher out of clay, practises in front of it every day, and becomes one of the finest archers of his age. The wish to learn was enough. What he could not do was ask his teacher a question.

Most students in India are in the same place. A good teacher does something no video, chatbot or textbook does: stands at a board, draws while talking, notices the confused face, goes back, and says it again in your language. That is expensive, and it does not scale. Eklavya is that teacher for anyone with a laptop.

**In one sentence:** you say what you want to understand, and a teacher starts talking and drawing on a whiteboard, in your language, and stops the moment you interrupt.

## 2. Who it is for

| Person | Situation | What they need |
|---|---|---|
| Asha, 16, Nashik | State board, thinks in Marathi, textbook in English | The idea in Marathi, the exam terms in English |
| Imran, 21, engineering student | Has a paper to present on Monday and does not follow section 3 | Someone who has read the paper and explains it from zero |
| Lakshmi, 34, switching careers | Learns at night, 25 minutes at a time | Short lessons, and something to revise from on the bus |

## 3. What makes it different

1. **The drawing and the voice are one act.** A mark appears while its sentence is being spoken. Tools that generate a picture first and then talk about it feel like slides. This has to feel like a person with a pen.
2. **You can interrupt.** Speak and the teacher stops, mid-word and mid-line, answers on the same board, and picks the lesson up where it was.
3. **It is made for Indian languages from the start.** Voice, handwriting and notes work in 11 languages, and mixing English terms into Hindi or Tamil is normal, not an error.
4. **It checks whether you understood.** The teacher asks, listens to your explanation, and decides what to repeat.
5. **The lesson does not vanish.** Every lesson leaves notes, flashcards, a podcast and a quiz made from what was really taught.

Reference points: NotebookLM has excellent secondary material but no teacher at a board. Khan Academy has the board but it cannot hear you. Voice assistants hear you but have no board.

## 4. Scope

### Must work (version 1)

| # | Requirement | Done when |
|---|---|---|
| R1 | Talk to it. The orb reacts to your voice and the teacher's | Orb follows the real audio level; states are recognisable without text |
| R2 | A live lesson: voice and board in step | Marks for a sentence are drawn while that sentence plays |
| R3 | Detailed, structured board: headings, notes, formulas, flow diagrams, cycles, timelines, tables, graphs, code, labelled sketches | Each type drawn without overlaps, readable at normal zoom |
| R4 | Interrupt at any time, by voice or text | Sound stops within 200 ms of detected speech; the lesson resumes afterwards |
| R5 | You can draw too: circle something and ask "what is this?" | The teacher's answer refers to what was circled |
| R6 | Upload PDF, photo of a page, or text; be taught from it | Claims taken from the material carry a page reference |
| R7 | Web search when the topic needs it | Sources are listed and open the original page |
| R8 | 11 languages, changeable in the middle of a lesson | Next sentence is in the new language; notes can be translated |
| R9 | Study kit: notes, flashcards with spaced repetition, two-voice podcast, quiz | Made from the lesson and sources; can be exported |
| R10 | Library: lessons are stored on the device and can be replayed with board and voice | Works after restart; replay costs no API calls |
| R11 | Windows desktop app, and a website that shows it, from one codebase | The installer does R1 to R10; the website shows it and leads to the download |
| R12 | Landing page and docs | Explain the product by showing it, on any screen size |
| R13 | First page with a library: every lesson and everything made from it, each reachable directly | Notes, cards, quiz, podcast and drawings open with one click; search finds words that were said |
| R14 | Real pictures on the board, and the student's own | A fitting free picture appears with its maker, or a drawing if there is none |
| R15 | The student adds pictures from the web or the device, or has one drawn, and arranges them | Placed, moved, resized and removed; still so after a restart |
| R16 | A lesson begins as a conversation | The core and one question come before any longer explanation |
| R17 | "Teach me this" with a file starts at once | The teacher speaks before the file has been read |

### Later

Phone app, a class of several students on one board, teacher accounts, handwriting recognition of long student answers, syllabus packs.

### Not doing

Accounts, tracking, advertising, dashboards about "engagement". Doing the homework for the student: when asked for a bare answer to an exercise, the teacher works through it with them.

## 5. The lesson, step by step

1. The canvas is blank. The orb waits in the middle. "What shall we learn?"
2. "Mujhe Krebs cycle samajh nahi aata, exam hai kal."
3. Within about a second the teacher answers in Hindi, writes the title, and starts. Meanwhile a planner decides the route and a researcher checks sources. The student does not wait for either.
4. The board fills panel by panel. The view follows the pen. The student can look around freely and come back.
5. "Ruko, yeh FADH2 kahan se aaya?" The teacher stops, circles that spot, answers, and continues.
6. At the end of a section: "Now you tell me: what goes in, and what comes out?" The student explains. The teacher keeps, repeats or skips parts accordingly.
7. The lesson ends. Notes and flashcards are already there. The podcast can be made for the bus.

## 6. Quality bars

| Bar | Target | How it is measured |
|---|---|---|
| End of speech to first sound from the teacher | under 1.2 s median, 2 s at p95 | Timestamps in the engine, shown in the developer panel |
| Interrupt to silence | under 200 ms | Same |
| Silence between sentences | under 250 ms | Same |
| Board | 60 fps while drawing, on an ordinary laptop | Browser performance recording |
| Diagram validity | 98 % of commands draw correctly at the first try | Engine counts repaired and dropped commands |
| Facts | Every number taken from a source is linked to it | Checked by hand on ten lessons |
| Cost | Under ₹20 for a ten-minute lesson. Voice is most of it: ₹2 for 1,000 letters | Usage counter in the engine |

These are targets. The README will state the measured numbers, whatever they are.

## 7. Sarvam products and why each is there

| Product | Job in Eklavya |
|---|---|
| Saaras v4, realtime | Hears the student, finds the end of the sentence, notices interruptions |
| Sarvam 105B Conversations | The teacher: speaks and draws live. Also lesson planning, notes, flashcards, quiz, podcast script |
| Token Factory (GLM 5.3 Flash, EmbeddingGemma 2) | Isometric figures, checking solutions, reading images, searching uploaded material |
| Sarvam Prism | Fast decisions with a probability: is this an interruption or just "hmm"? does this need a web search? did the student understand? |
| Bulbul v4 Flash | The teacher's voice, and the two podcast hosts |
| Document AI | Reads uploaded PDFs, scans and photos of pages |
| Sarvam Translate | Notes and cards in another language |

A product that turns out not to help the student is removed, points or not.

## 8. Privacy

Lessons, uploads and keys stay on the device. Audio, text and uploaded documents go to Sarvam to be processed; search queries go to the search service, and words for pictures to Wikipedia and Wikimedia Commons. No accounts and no analytics. There is no server of ours in between: the website only shows pages.

## 9. Risks

| Risk | Answer |
|---|---|
| Model writes board commands that make no sense | Small vocabulary, grid positions instead of pixels, a repair step for every command, bad ones dropped without stopping the voice |
| Robots flood or copy the website | Still pages without functions, a firewall that checks visitors, limits per address |
| The teacher hears itself through the speakers | Echo cancellation, plus a decision step before an interruption counts |
| Wrong facts said confidently | Sources for lessons on specifics, teacher says when it is unsure |
| Four days | Every stage in [PLAN.md](PLAN.md) ends in something that works by itself |

## 10. Success for the hackathon

A judge opens the link, says one sentence in their own language, and within a few seconds is watching a lesson they can interrupt. Everything else is secondary to that moment.
