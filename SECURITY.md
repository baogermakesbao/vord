# Security

## Reporting a vulnerability

Please report security issues privately through [GitHub's private vulnerability reporting](https://github.com/baogermakesbao/vord/security/advisories/new), not in a public issue. Include the affected file or URL, steps to reproduce, and the impact you expect. You will get an acknowledgement within 72 hours.

In scope: the Chrome extension in `extension/`, the shared libraries in `lib/`, the feed server in `server/`, and the hosted feed at `https://vord.markets/api/markets`.

## Design

- **No user data leaves the device.** The extension's only request is `GET /api/markets`, sent without cookies. The interest profile stays in `chrome.storage.local`.
- **No keys, wallets or transactions.** Vord shows a link to a market; trading happens on Jupiter Predict.
- **Links are allow-listed.** Every market passes `cleanMarket` (`lib/venues.js`) on the server and again in the extension. A link must be `https://jup.ag/prediction/<id>` or `https://world.xyz/event/<id>`, where the id is letters, digits, `-` or `_`. The card checks the link a third time before rendering.
- **Untrusted text is never markup.** Card strings are escaped and rendered inside a closed shadow root; the popup uses `textContent`.
- **Narrow message surface.** The service worker accepts only a fixed set of message types from X tabs. Settings, data wipes and forced picks are limited to the extension's own pages.
- **Least privilege.** Permissions are `storage`, `alarms` and `scripting`, with host access to x.com, twitter.com and the feed origin only. The extension CSP is `script-src 'self'; object-src 'none'`, and no code is loaded remotely.
- **No dependencies.** The extension, libraries and feed server use only the platform and the Node standard library.
- **Feed server.** Read-only, `GET` only, security headers, request timeouts and per-IP rate limiting. API keys are read from the environment and never committed.

`node scripts/security-test.mjs` exercises these rules with hostile input, and CI runs it with CodeQL on every push.
