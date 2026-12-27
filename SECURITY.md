# Security

Eklavya handles your voice, your books and your Sarvam key, so they have to be safe with it.

## Report a problem

Please don't describe a security problem in public. Use **Report a vulnerability** on the [Security page](https://github.com/B-Bazinga/Eklavya/security/advisories/new). Only the maintainers can read it.

Only the newest version gets fixes.

## What matters most

- **Your key.** Any way for a key to reach a page, a log, an error, an exported file or anyone but Sarvam. In the Windows app the page never sees the key.
- **The free demo.** A way through [`gateway.ts`](api/gateway.ts) to its key, to calls that are not on its list, or past the daily allowance.
- **What comes from outside.** A web page, picture, book or model answer that makes Eklavya run code or do something the student did not ask for.
- **Your lessons.** Any way for a website or another person to read what is stored on your device.

## What Eklavya does not promise

- What you say, write and upload goes to Sarvam to be processed. Eklavya cannot take it back.
- On the website, your own key is kept in your browser. On a computer you share, use the Windows app or remove the key afterwards.
- A model can teach something wrong. That is a problem worth reporting, but in a normal issue.
