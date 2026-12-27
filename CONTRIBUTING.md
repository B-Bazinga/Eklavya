# Contributing to Eklavya

Thank you for being here. Small fixes can go straight to a pull request. For something larger, open an issue first, so nobody builds a thing twice.

## Ways to help

| | Needs |
|---|---|
| **Report a problem** | What you asked, what happened, what you expected. Leave out private things |
| **Check a lesson in your language** | Eleven languages are a lot to judge. Tell us what sounds wrong, stiff or untrue |
| **Correct a wrong fact** | The question, the sentence, and a source |
| **Add a way of teaching** | One text file in [`skills`](skills) |

## Set up

You need [Node.js](https://nodejs.org) 24, [pnpm](https://pnpm.io) 10 and a key from [Sarvam](https://indus.sarvam.ai). New accounts get free credit.

```sh
pnpm install
pnpm dev
```

Open the address it prints with `/learn` behind it, and add your key in the settings. Or copy `.env.example` to `.env` and put it there. Never commit it.

| Command | What you get |
|---|---|
| `pnpm check` | Types, tests and the built website |
| `node tools/site.ts` | The built website with its gateway. Without a key, a stand-in teaches, so you can work for free |
| `pnpm desktop` | The Windows app |
| `pnpm installer` | The Windows installer |
| `pnpm check:desktop` | The tests of the Windows app |

The Windows app needs [Rust](https://rustup.rs) and the C++ build tools of Visual Studio. None of the tests needs a key. The tools in `tools/live` do: they use real models and cost a few rupees.

## Before you open a pull request

Run `pnpm check`, and `pnpm check:desktop` if you touched the Windows app. GitHub runs them too.

If you change how something looks, check it by day and by night, on a phone, with the keyboard, and in a script that is not Latin. [DESIGN.md](docs/DESIGN.md) says how things should look, [ARCHITECTURE.md](docs/ARCHITECTURE.md) how they are put together.

## Rules that don't bend

1. **Voice and pen share one clock.** Something is drawn while it is said, never after.
2. **The student can always interrupt.** Voice and pen stop at once, and the lesson knows where it was.
3. **The key stays where it belongs.** Never in a log, an error, an exported file or a commit.
4. **Nothing phones home.** No accounts and no tracking.
5. **Pictures have a maker.** What comes from the web keeps its credit and its licence.

## Commits

One step per commit, small enough to read in a few minutes. The first line says what is different now, in plain words. A change and its test belong in the same commit. What people will notice goes into [CHANGELOG.md](CHANGELOG.md) too.

By joining in you agree to the [code of conduct](CODE_OF_CONDUCT.md), and that your work is shared under the [MIT licence](LICENSE).
