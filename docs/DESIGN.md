# Eklavya: design

What it looks like, how it moves, how you use it. Screens were drawn in Doop first; this file holds the reasons and the rules.

| Start | Lesson |
|---|---|
| ![Start](screens/app-start.webp) | ![Lesson](screens/app-lesson.webp) |
| ![The first page at night](screens/app-night.webp) | ![Quiz](screens/app-quiz.webp) |

## 1. The idea

**A blank sheet, and someone who knows.** The page belongs to the lesson. Interface appears when it is needed and leaves again. If a screenshot of a lesson shows more interface than drawing, it is wrong.

**The orb is the eye of a peacock feather.** Feathers carry an arrow straight, and Eklavya was an archer. Seen from the front, the feather's eye is already an orb: indigo heart, turquoise ring, bronze ring, green barbs. Ours is made of hundreds of fine barbs that move with sound. It is the only richly coloured thing on the screen, so it is always clear where the teacher is.

We avoid: glowing gradient balls, purple AI haze, glass cards on everything, sparkle icons, mascots, clay-and-cream "heritage" styling.

## 2. Colour

Two grounds, one set of pens.

| Token | Day | Night | Use |
|---|---|---|---|
| `ground` | `#FCFDFD` | `#111917` | Canvas |
| `raised` | `#FFFFFF` | `#1A2421` | Drawers, menus |
| `ink` | `#14201D` | `#EEF3F0` | Text, main pen |
| `ink-2` | `#5B6965` | `#9BABA5` | Secondary text |
| `line` | `#E1E7E5` | `#2A3733` | Hairlines, dot grid |

| Pen | Day | Night | Meaning on the board |
|---|---|---|---|
| `ink` | `#14201D` | `#EEF3F0` | The main statement |
| `peacock` | `#0B6E86` | `#5CC6DB` | Things and names |
| `leaf` | `#2F7D4F` | `#7CCB97` | What goes in, what is right |
| `turmeric` | `#A56B00` | `#EBBE58` | Energy, emphasis, highlighter |
| `sindoor` | `#C2412D` | `#F08A75` | Warnings, common mistakes, what comes out |
| `jamun` | `#6B3FA0` | `#B99AE6` | A second group |

Buttons are ink, not coloured. Colour in the interface only ever comes from the orb. On the website one button is peacock blue: the download. All pens have at least 4.5:1 contrast on their ground. Colour is never the only sign: right and wrong also differ in icon and word.

## The logo

A peacock feather whose eye is a speech bubble: the bird of the name's forest, and a teacher one talks with. Two shapes and a dot, ink on paper or white on land blue, and it still reads at 16 pixels. The first sketches came from Gemini (`design/assets/raw/logo-feather-1.jpg`); the mark itself is drawn as a clean vector.

## 3. Type

**Rozha One** by Indian Type Foundry for headlines: a fat, sharp display face drawn for Latin and Devanagari together. Noto Serif stands in for the other scripts.

**Anek** by Ek Type in Mumbai, for the whole interface. It is one family drawn for Latin and all ten Indian scripts we speak, so Tamil and English sit together as equals and not as a fallback. Variable weight and width: wide and light for large lines, normal for text.

**The teacher's hand:** Kalam for Latin and Devanagari, by Indian Type Foundry, drawn from real handwriting. For the other scripts, the closest open handwriting face; where none is good enough, Anek at a light weight. Formulas in KaTeX, code in a monospaced face.

Interface sizes: 13, 15, 18, 24, 40, 72. Line height 1.5 for reading, 1.0 for display. Indic scripts get 1.65 because of marks above and below.

## 4. The three moments

### Before
The first page is a place, not an empty sheet: a lotus lake with cranes and a peacock, printed in dots of ink by the same shader as the landing page. Only the peacock has colour, only the reeds move, and nothing follows the pointer. The orb floats above it, with one question, "What shall we learn?", the field, and three suggestions. The library lies below, one scroll away. Anything can be dropped anywhere.

- **Somebody new** finds a weaver bird building its nest where the library will be, with an offer to put three example lessons there.
- **Somebody who comes back** finds the last lesson and the waiting cards first.
- **The library** is a list of sessions with the subjects at the left. A session opens in place and shows its board and everything made from it, each thing as a small picture of itself: notes are a sheet, cards a stack, a podcast has its sleeve. The pictures of boards are drawn from the stored lesson, never from screenshots. One search field looks through everything.

### During
**A conversation, not a lecture.** The teacher gives the core in a few sentences and asks what is needed. The answer changes the plan. With a file, the talk begins while the pages are still being read.

The orb moves down to the edge and becomes 76 px: the same object travelling, not a new one. Above it, the current sentence as a caption, spoken words in ink and coming words in grey. To its sides quiet buttons: microphone, pen, picture, type, add material, study kit. While the student speaks, the orb grows to 124 px and its outline follows three bands of the voice. One bar at the top holds the mark, the lesson's name, the credit that is left, day and night, settings and language. In the Windows app it is the title bar. On the left edge short ticks for the sections of the lesson, with names on hover. After three seconds without the mouse everything but orb and caption fades to 0.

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

Tap space: microphone on or off. Hold space: talk (for noisy rooms). Ctrl, Shift and E in the Windows app: up from any program, listening. Escape: stop the teacher; pressed again, it closes the drawer. The microphone has its own button beside the orb. Ctrl and the full stop show the measured delays and the cost of the lesson.

## 6. The board

- A board is as large as a screen, 1640 x 740 board units in three columns, and is read like a magazine: down a column, then on to the next. Large drawings stand across two or three columns. Thin lines separate columns and sections. A title never stands alone; it goes along with its drawing.
- Titles 38, text 25, labels 22 board units. Nothing smaller than 18, so everything is readable at normal zoom.
- One main idea per section, with a mix of drawing, passage and points.
- **A drawing makes a point.** Its form follows the thought: a cycle for what returns, a balance for what weighs, a path for what travels. Processes and relations are Mermaid diagrams in the interface's own typeface and colours.
- **Things look like themselves.** Eighty small ink drawings (sun, eye, cell, coins ...) stand where a box with a word would stand.
- Lines are brush strokes: they swell, thin out and never quite close. Nodes sit a little off the grid and arrows swoop.
- Colour is a loose wash that does not meet its outline. Shadows are hatched.
- The pen tip is visible while it writes: a small dot in the pen's colour. No drawn hand.
- Pictures have no frame. A caption by hand and their maker in small type stand below. They appear like a print in its bath, from faint to clear.
- The student can add pictures from the web or the device, or have one drawn, and move, resize and remove any of them.
- What is being talked about gets a mark that suits it: a line under words, a ring or a box around a part of a drawing.

## 7. Study kit

Five parts: **Notes, Cards, Quiz, Podcast, Sources.** During a lesson they are in a drawer of 520 px beside the board. From the library they open as a page of their own, with the parts and their state at the left. What one can do with a part (translate, download) always stands above it.

- **Notes** are typeset, not handwritten, with the board's drawings placed inside. Clicking a paragraph plays that part of the lesson.
- **Cards** come in four kinds: a question with a small drawing, a gap, a drawing from the board with one word under a dab of yellow, and a picture. Each has one strong colour that always stays its own. They lie in a pile, turn with a short 3D flip, and can be thrown to the right (known) or left (again).
- **Podcast** is a player: a sleeve with the drawing of the lesson on its own colour, a line divided into parts on which one can jump, ten seconds back and forward, the parts as a list, and what can be heard next. The text stands beside it at 16 px, and the words darken as they are spoken.
- **Quiz**: one question at a time, with letters A to D and a ring that burns down (30 s for a choice, 20 s for true or false, 45 s for an order; it can be turned off). Green and red are always joined by a tick or a cross. A wrong answer says what is mistaken in it, then what is right.
- **Sources**: page or site, what was taken from it, and who made each picture.
- **Practise** takes the waiting cards of all lessons, one after another, with a thin line for how far one is.

### Settings

A pop-up over whatever is open, 880 x 620, the whole screen on phones. Parts on the left, one at a time on the right: Sarvam key, Teacher, Look, Search, Keyboard, Your data. It opens at the key when a key is what is missing. Deleting everything asks once more.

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
| Insufficient credits | The Sarvam credit is used up. Add credit, then ask again. |

## 10. Landing page

One idea: show the teacher at work, once and properly.

1. **Teach yourself anything**, in front of a banyan and a peacock. The painting is printed live in dots of ink (an ordered dither, in WebGL, one dot for each point of the screen). The scene is printed in a soft grey green, never in black: the words come first, then the bird. Only the peacock has colour, and the leaves move a little. Nothing follows the pointer. The landscape runs on behind the headline and fades only around the small line below it. All of it begins on one line, the T of the headline included.
2. **A teacher that draws while it talks**: the application itself in a window, running in a loop with a pointer of its own: ask, interrupt, bring your page, keep it. In the second the visitor can interrupt too.
3. **No question is too small to ask**: under the pointer the letters run through all eleven scripts and settle in the next language.
4. **What you learn stays with you**: cards, quiz, podcast and notes, each the real part of the app and ready to try.
5. **Questions**, answered in a line or two.
6. **The end**: every page ends on a sheet of deep blue: the question and the download on the left, the links on the right, then the name across the whole width, half below the edge, thinning out into dots. No picture there, so it can rest.

The artwork is nature in ink, in the manner of old natural history plates: birds, trees, water, no people in the main scenes.

**Day and night** follow the computer until one is chosen. The change grows in a circle out of what was pressed.

**Docs** live at `/docs`: contents on the left with a search field ("/" jumps there), one page in the middle, "On this page" on the right, "Next" at the end. They are for people who learn, not for programmers. The last page lists what is new in each version.

Artwork is generated with Gemini from the prompts in `design/assets/PROMPTS.md` and traced with `tools/ink.mjs`, `tools/doodles.mjs` and `tools/sentences.mjs`. The lessons on this page are written in advance and silent.

## 11. Sizes and access

- Wide (1200 and up): as described. Tablet: drawer covers half. The library goes from four columns to one, and its shelves scroll sideways on phones. Phone (360 and up): drawer from below, orb 64 px, panels one column wide.
- All of it works by keyboard, with visible focus. Captions are always available. Screen readers can read the words on the board, and the notes hold the whole lesson as text.
- Touch targets 44 px. Text at least 13 px.
