# Security

Eklavya handles your voice, your books and your Sarvam key, so they have to be safe with it.

## Report a problem

Please don't describe a security problem in public. Use **Report a vulnerability** on the [Security page](https://github.com/B-Bazinga/Eklavya/security/advisories/new). Only the maintainers can read it.

Only the newest version gets fixes.

## What matters most

- **Your key.** Any way for a key to reach a page, a log, an error, an exported file or anyone but Sarvam. The page of the app never sees it, only the Rust part does.
- **The website.** It only shows pages: no lessons, no accounts, no forms, no server code, no keys. Anything that changes that is a problem.
- **What comes from outside.** A web page, picture, book or model answer that makes Eklavya run code or do something the student did not ask for.
- **Your lessons.** Any way for a website or another person to read what is stored on your device.

## What Eklavya does not promise

- What you say, write and upload goes to Sarvam to be processed. Eklavya cannot take it back.
- On a computer you share, anybody who uses your Windows account can learn with your key. Remove it afterwards.
- A model can teach something wrong. That is a problem worth reporting, but in a normal issue.
