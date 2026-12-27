# Eklavya

**Teach yourself anything.**

Say what you want to understand. Eklavya talks, draws on the board as it talks, and stops the moment you interrupt. In eleven languages.

![A lesson being drawn on the board](docs/screens/app-lesson.webp)

## What you can do

- **Have a conversation, not a lecture.** The teacher gives you the core of the matter first, asks what you need, and goes on from your answer.
- **Ask by voice or by typing**, in English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi or Odia. Mixing two languages is fine.
- **Interrupt.** The voice stops, the pen stops. You get your answer on the same board, and the lesson goes on from where it was.
- **See the real thing.** A free picture from the web goes on the board, with its maker, or an isometric figure is built for exactly your question.
- **Make the board yours.** Add pictures from the web or your device, or have a figure built for you. Move, resize or remove any of them.
- **Draw on the board yourself.** Circle something and ask "what is this?"
- **Bring your own book.** Drop in a PDF, a photo of a page or a text file and say "teach me this". The talk starts while the pages are still being read, up to 100 of them.
- **Look things up.** For recent facts the teacher searches the web and lists its sources.
- **Keep what you learned.** Everything is made from the lesson you had, and can be exported.
  - **Cards** with pictures, gaps, and drawings from your board where one word is covered. They come back before you forget them.
  - **A quiz** against the clock, with choices, true or false, and steps to put in order. A wrong answer is explained at once.
  - **A podcast** for two voices. Read along word by word, and jump to any line.
  - **Notes** with the drawings in place, and every part written out in full: derivations, worked examples, practice questions.
- **Find everything again.** Your library keeps every lesson, note, card, quiz, podcast, drawing and book on your device. Replay a lesson, go on where you stopped, or practise the cards that are waiting.

![The library with its shelves](docs/screens/app-library.webp)

![A quiz question with its explanation](docs/screens/app-quiz.webp)

![The podcast, with the words as they are spoken](docs/screens/app-podcast.webp)

*The pictures show the app with an example lesson.*

## Get it

Download the [Windows app](https://github.com/B-Bazinga/Eklavya/releases/latest/download/Eklavya-Setup.exe) and open it. You need a key from [Sarvam](https://indus.sarvam.ai); new accounts get free credit. Windows may warn you, because the app is new and not signed.

## Build it yourself

You need [Node.js](https://nodejs.org) 24, [pnpm](https://pnpm.io) and a key from [Sarvam](https://indus.sarvam.ai). New accounts get free credit.

```
pnpm install
pnpm dev
```

Open the address it prints with `/learn` behind it, and add your key in the settings.

For the Windows app from the code, `pnpm desktop` starts it and `pnpm installer` builds the installer. Both need [Rust](https://rustup.rs) and the C++ build tools of Visual Studio.

| Key | Does |
|---|---|
| Just type | Ask in writing |
| Ctrl + M | Microphone on or off, also while you type |
| Tap space | The same |
| Hold space | Talk while you hold it |
| Ctrl + Shift + E | Talk from any other program (Windows app) |
| Escape | Stop the teacher |

## Your data

Lessons, files and your key stay on your device. In the Windows app the key is encrypted by Windows. What you say, write and upload goes to Sarvam to be processed, search words go to the search service, and words for pictures to Wikipedia. There are no accounts and no tracking.

## How it works

The teacher model does not write an answer that is then read out. It writes a script, line by line: one spoken sentence, then what the hand draws during it. Each line is used the moment it is complete, so the voice starts while the model is still writing, and voice and pen share one clock.

```
> Air is made of tiny molecules, and they push light sideways.
@heading "Scattering" peacock
@underline air
```

| Sarvam model | Its part |
|---|---|
| Saaras V4 | Hears you, and hears when you interrupt |
| Sarvam 105B Conversations | Teaches: speaks and draws. Plans the lesson, writes notes, cards, quiz and podcast |
| Sarvam Prism | Decides in a moment: a question, or just "hmm"? |
| Bulbul V4 Flash | Speaks |
| GLM 5.3 Flash on Sarvam | Builds figures, checks solutions, looks at your drawings and chooses pictures |
| EmbeddingGemma 2 on Sarvam | Finds the right place in your book |
| Document AI | Reads PDFs, scans and photos |
| Sarvam Translate | Translates your notes |

More: [what it should do](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), [design](docs/DESIGN.md), [build plan](docs/PLAN.md).

## The name

Eklavya, in the Mahabharata, wanted to master the bow. So he shaped a teacher out of clay, stood it in the forest and practised in front of it every day, until few archers could match him. This project is for everyone who learns like that. Only this teacher answers.

Built for the Sarvam Year-End Hackathon. [MIT license](LICENSE).

## Thanks

The isometric figures follow the approach of [Anatomy](https://github.com/wheresryan22/anatomy) by Ryan, MIT licence.
