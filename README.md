<p align="center">
  <img src="docs/screens/banner.webp" width="960" alt="Eklavya talks to you, draws while it is talking, and stops when you have a question">
</p>

<h1 align="center">Teach yourself anything</h1>

<p align="center">
  <a href="https://github.com/B-Bazinga/Eklavya/releases/latest/download/Eklavya-Setup.exe"><img src="https://img.shields.io/badge/Download_for_Windows-0B6E8A?style=for-the-badge" alt="Download for Windows"></a>
  <a href="https://ask-eklavya.vercel.app/#demo"><img src="https://img.shields.io/badge/See_it_work-14201D?style=for-the-badge" alt="See it work"></a>
  <a href="https://ask-eklavya.vercel.app/"><img src="https://img.shields.io/badge/Website-14201D?style=for-the-badge" alt="Website"></a>
</p>

<p align="center">
  <a href="https://github.com/B-Bazinga/Eklavya/actions/workflows/checks.yml"><img src="https://github.com/B-Bazinga/Eklavya/actions/workflows/checks.yml/badge.svg" alt="Checks"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.11.1-B07A1E" alt="Version 0.11.1"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-2F7D4F" alt="MIT licence"></a>
</p>

**Eklavya** is a teacher you can talk to. Say what you want to understand. It explains out loud, draws on the board as it speaks, and stops the moment you interrupt. It speaks eleven languages, and is built on [Sarvam](https://www.sarvam.ai)’s models.

<img src="docs/screens/clip-board.webp" width="960" alt="The teacher explains how a large language model works. A flow chart, notes and a figure appear while it talks">

<p align="center"><sub>A real lesson, at its real speed. The page is empty until you ask.</sub></p>

## What it does

<table>
<tr>
<td width="50%"><img src="docs/screens/clip-ask.webp" alt="A spoken question is written into the field: How do large language models actually work?"><br><b>Ask, or bring your book</b><br>By voice or by typing. Or drop in a PDF, a Word, Excel or PowerPoint file, a photo of a page or a text and say “teach me this”. It begins while the pages are still being read. A table is analysed with charts, a paper is taught from its own figures.</td>
<td width="50%"><img src="docs/screens/clip-languages.webp" alt="Eleven languages in a ring around the logo. The greeting changes from English to Tamil and Bengali"><br><b>In your language</b><br>It speaks English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia, also mixed. The board can be in English while the voice is not.</td>
</tr>
<tr>
<td><img src="docs/screens/clip-practise.webp" alt="A flash card turns, then a quiz question is answered"><br><b>Practise</b><br>Cards that come back before you forget them, and a quiz that explains every wrong answer. Both are made from the lesson you had.</td>
<td><img src="docs/screens/clip-notes.webp" alt="A page of notes turns from English into Urdu and Sanskrit, beside the names of 23 languages"><br><b>Keep it</b><br>Full notes with the drawings in place. Read them and your cards in 23 languages: all 22 of the Indian constitution, and English. And a podcast in any language the teacher speaks.</td>
</tr>
</table>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/app-night.webp">
  <img src="docs/screens/app-lesson.webp" alt="A finished board in three columns with a picture, a diagram, notes and a table">
</picture>

<p align="center"><sub>A finished board. This one is an example lesson that comes with the app.</sub></p>

**A conversation, not a lecture.** You get the core of the matter first, then what you need. Interrupt at any time: you get your answer on the same board, and the lesson goes on from where it was. Talk in the room that isn’t meant for the teacher should not stop it.

**Watch the class again.** Every class becomes a video with the board, the voice and subtitles. It is made on your computer and stays there.

**Teachers with a character.** A storyteller, a patient one, a coach before the exam: hear them and choose one.

**Subjects.** Keep the sessions of a subject together, with documents that all of them use.

**It shows the real thing.** Real pictures from the web come with their maker’s name. For recent facts it searches the web and lists its sources. You can circle something on the board and ask “what is this?”

## Get it

1. Download [**Eklavya-Setup.exe**](https://github.com/B-Bazinga/Eklavya/releases/latest/download/Eklavya-Setup.exe) for Windows and open it.
2. Get a key from Sarvam at [Indus](https://indus.sarvam.ai). New accounts get free credit.
3. Put it into the settings, and ask your first question.

The app is new and not signed, so Windows may say “Windows protected your PC”. Choose **More info**, then **Run anyway**. Or [build it yourself](CONTRIBUTING.md#set-up).

| Key | Does |
|---|---|
| Just type | Ask in writing |
| Ctrl + M | Microphone on or off, also while you type |
| Hold space | Talk while you hold it |
| Ctrl + Shift + E | Talk from any other program |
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
| GLM 5.3 Flash, from the Token Factory | Prepares diagrams, builds figures, checks solutions, looks at your drawings and chooses pictures |
| EmbeddingGemma 2, from the Token Factory | Finds the right place in your book |
| Document AI | Reads PDFs, scans and photos |
| Sarvam Translate | Puts your notes and cards into any of 23 languages |

More: [what it should do](docs/PRD.md), [architecture](docs/ARCHITECTURE.md), [design](docs/DESIGN.md), [build plan](docs/PLAN.md).

## Good to know

- **It can be wrong.** Like every language model, the teacher sometimes gets a fact wrong. For an exam, check with your book.
- A lesson uses your Sarvam credit. You see how much is left, and what it went to.
- The Windows app is tested on Windows 11.

## Join in

Reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) gets you from a fresh copy to a running teacher. A good place to begin: try a lesson in your language, and tell us what sounds wrong.

## The name

Eklavya, in the Mahabharata, wanted to master the bow. So he shaped a teacher out of clay, stood it in the forest and practised in front of it every day, until few archers could match him. This project is for everyone who learns like that. Only this teacher answers.

## Licence and thanks

Eklavya is [MIT](LICENSE), and was built for the Sarvam Year-End Hackathon. Sarvam’s name belongs to Sarvam. Drawings were made with Google’s Gemini. The isometric figures follow the approach of [Anatomy](https://github.com/wheresryan22/anatomy) by Ryan, MIT licence.
