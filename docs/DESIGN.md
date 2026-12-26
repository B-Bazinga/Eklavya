# Eklavya: design

What it looks like, how it moves, how you use it. Screens were drawn in Doop first; this file holds the reasons and the rules.

| Start | Lesson |
|---|---|
| ![Start](screens/app-start.webp) | ![Lesson](screens/app-lesson.webp) |
| ![Stopped in the middle](screens/app-stopped.webp) | ![Study kit](screens/app-study-kit.webp) |

## 1. The idea

**A blank sheet, and someone who knows.** The page belongs to the lesson. Interface appears when it is needed and leaves again. If a screenshot of a lesson shows more interface than drawing, it is wrong.

**The orb is the eye of a peacock feather.** Feathers carry an arrow straight, and Eklavya was an archer. Seen from the front, the feather's eye is already an orb: indigo heart, turquoise ring, bronze ring, green barbs. Ours is made of hundreds of fine barbs that move with sound. It is the only richly coloured thing on the screen, so it is always clear where the teacher is.

We avoid: glowing gradient balls, purple AI haze, glass cards on everything, sparkle icons, mascots, clay-and-cream "heritage" styling.

## 2. Colour

Two grounds, one set of pens.

| Token | Paper | Slate | Use |
|---|---|---|---|
| `ground` | `#FCFDFD` | `#111917` | Canvas |
| `raised` | `#FFFFFF` | `#1A2421` | Drawers, menus |
| `ink` | `#14201D` | `#EEF3F0` | Text, main pen |
| `ink-2` | `#5B6965` | `#9BABA5` | Secondary text |
| `line` | `#E1E7E5` | `#2A3733` | Hairlines, dot grid |

| Pen | Paper | Slate | Meaning on the board |
|---|---|---|---|
| `ink` | `#14201D` | `#EEF3F0` | The main statement |
| `peacock` | `#0B6E86` | `#5CC6DB` | Things and names |
| `leaf` | `#2F7D4F` | `#7CCB97` | What goes in, what is right |
| `turmeric` | `#A56B00` | `#EBBE58` | Energy, emphasis, highlighter |
| `sindoor` | `#C2412D` | `#F08A75` | Warnings, common mistakes, what comes out |
| `jamun` | `#6B3FA0` | `#B99AE6` | A second group |

Buttons are ink, not coloured. Colour in the interface only ever comes from the orb. All pens have at least 4.5:1 contrast on their ground. Colour is never the only sign: right and wrong also differ in icon and word.

## 3. Type

**Anek** by Ek Type in Mumbai, for the whole interface. It is one family drawn for Latin and all ten Indian scripts we speak, so Tamil and English sit together as equals and not as a fallback. Variable weight and width: wide and light for large lines, normal for text.

**The teacher's hand:** Kalam for Latin and Devanagari, by Indian Type Foundry, drawn from real handwriting. For the other scripts, the closest open handwriting face; where none is good enough, Anek at a light weight. Formulas in KaTeX, code in a monospaced face.

Interface sizes: 13, 15, 18, 24, 40, 72. Line height 1.5 for reading, 1.0 for display. Indic scripts get 1.65 because of marks above and below.

## 4. The three moments

### Before
A blank canvas with a faint dot grid. The orb in the middle, about 220 px. Under it one line, "What shall we learn?", which changes language every few seconds. Three handwritten suggestions near the lower edge. Anything can be dropped anywhere.

### During
The orb moves down to the edge and becomes 84 px: the same object travelling, not a new one. Above it, the current sentence as a caption, spoken words in ink and coming words in grey. To its sides four quiet buttons: microphone, type, pen, add material. Top left the mark and the lesson's name. Top right language and study kit. On the left edge short ticks for the sections of the lesson, with names on hover. After three seconds without the mouse everything but orb and caption fades to 0.

### After
The view moves out until the whole board is visible. The orb says one sentence. The study kit slides in from the right with notes and cards already there.

## 5. The orb's states

| State | What you see | What drives it |
|---|---|---|
| Idle | Barbs breathe slowly | 6 s wave |
| Listening | Barbs lean outward, heart opens | Microphone level |
| Thinking | A slow turn travels through the rings | Time |
| Speaking | Ripples run from the heart outward | Teacher's voice, three frequency bands |
| Held | Barbs fold in, everything still | Interruption |
| Muted | Colour drains to ink | Microphone off |
| Trouble | One ring breaks, with a sentence that says what happened | Error |

Hold space: talk (for noisy rooms). Escape: stop the teacher; pressed again, it closes the drawer. The microphone has its own button beside the orb. Ctrl and the full stop show the measured delays and the cost of the lesson.

## 6. The board

- Panels sit side by side, 1120 x 720 board units, like a long blackboard. Two columns, 56 units of air between blocks.
- Titles 44, text 26, labels 22 board units. Nothing smaller than 18, so everything is readable at normal zoom.
- One main idea per panel. A new idea gets a new panel.
- Lines are slightly rough (roughness 0.8 to 1.2). Enough to feel drawn, not enough to look messy.
- Fills are light hatching or a flat tint at 10 %.
- The pen tip is visible while it writes: a small dot in the pen's colour. No drawn hand.
- What is being talked about gets a highlighter stroke that fades after the sentence.

## 7. Study kit

One drawer, 440 px, five parts: **Notes, Cards, Podcast, Quiz, Sources.**

- **Notes** are typeset, not handwritten, with the board's drawings placed inside. Clicking a paragraph plays that part of the lesson.
- **Cards** turn with a short 3D flip. Again, Hard, Good, Easy, with the next date on each.
- **Podcast**: two names, a waveform, the transcript follows. Speed, skip, download.
- **Quiz** marks answers with a reason, and offers to draw the explanation.
- **Sources**: page or site, and what was taken from it.

## 8. Movement

- Motion (Framer Motion) for interface, GSAP for camera and landing page.
- One spring for objects that travel (stiffness 260, damping 30). 160 ms fades for everything else.
- Nothing moves while the student reads, except what is being drawn.
- With `prefers-reduced-motion` drawings appear in one piece, the camera cuts, and the orb changes only in brightness.

## 9. Words

Short, warm, no exclamation marks. The teacher is "the teacher", never "AI assistant".

| Instead of | We write |
|---|---|
| Generating flashcards... | Writing your cards |
| Error: permission denied | I can't hear you. Allow the microphone, or type instead. |
| Insufficient credits | The free lessons for today are used up. Add your own key to go on. |

## 10. Landing page

One page that behaves like the product.

1. **First screen**: the canvas. A real lesson draws itself as soon as the page opens. Headline: **"A teacher for everyone who was turned away."** One button: Download for Windows.
2. **Interrupt it**: a lesson running in the page; pressing one of three questions stops it and gets an answer on the same board.
3. **Eleven languages**: the same sentence written in each script by hand, one after another.
4. **Bring your own book**: a page goes in, its figure is redrawn on the board.
5. **What stays**: notes, cards, podcast, quiz, taken from the lesson above.
6. **The story of Eklavya**: one large illustration, five sentences.
7. **Made in India**: which Sarvam model does which part.
8. One last question to the visitor, then the footer: free, open source, lessons stay on the device.

Artwork is generated with Gemini and listed in `design/assets/PROMPTS.md`. The lessons on this page are written in advance and silent, and the first one says that it is an example.

## 11. Sizes and access

- Wide (1200 and up): as described. Tablet: drawer covers half. Phone (360 and up): drawer from below, orb 64 px, panels one column wide.
- All of it works by keyboard, with visible focus. Captions are always available. Screen readers can read the words on the board, and the notes hold the whole lesson as text.
- Touch targets 44 px. Text at least 13 px.
