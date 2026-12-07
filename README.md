<p align="center">
  <a href="https://vord.markets"><img src="docs/banner.png" width="100%" alt="Vord: your X feed, turned into prediction markets on Solana"></a>
</p>

<p align="center">
  <a href="https://vord.markets"><b>vord.markets</b></a> ·
  <a href="https://vord.markets/vord-extension.zip">Install the extension</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="https://github.com/baogermakesbao/vord/actions/workflows/ci.yml"><img src="https://github.com/baogermakesbao/vord/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/baogermakesbao/vord/actions/workflows/codeql.yml"><img src="https://github.com/baogermakesbao/vord/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <img src="https://img.shields.io/badge/Chrome-MV3-9945FF" alt="Chrome MV3">
  <img src="https://img.shields.io/badge/dependencies-0-14F195" alt="Zero dependencies">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-6d6880" alt="MIT license"></a>
</p>

Vord is a Chrome extension. It learns what you care about from what you like, repost and reply to on X, entirely on your device, and when a live prediction market matches, it slides a small card into the corner of the page. One tap opens that exact market on [World](https://world.xyz), the onchain prediction market on Solana.

Built for the [Solana Perps & Prediction Markets hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets), December 2026.

<p align="center">
  <img src="docs/vord-card.png" width="420" alt="A Vord card on X: a live Solana market with its odds, why it was picked, and Open on World">
  <img src="docs/vord-popup.png" width="260" alt="The Vord popup: interest mix, signal counts and the live feed status">
</p>

## Why

People already argue about outcomes all day on X. Every like is a small forecast and every repost is conviction, but there is nowhere to put it. Prediction markets on Solana are fast and cheap enough to trade on a whim, yet finding the right market means leaving the feed and searching. Vord brings the market to the moment you have the take.

## How it works

<img src="docs/how-it-works.png" width="100%" alt="Architecture: on x.com, a content script reads the post you acted on and the on-device interest engine picks the best open market, shown as a Vord card. Market data flows in from World through the Vord feed; nothing about you flows out. Open on World takes you to that market.">

1. **Signals.** The content script watches the actions you take on X (like, repost, reply, bookmark, and the posts you stop to read) and hands the post text to the service worker.
2. **Interest model.** `lib/engine.js` maps text to 11 topics (Solana, Bitcoin, Ethereum, Macro, AI, NFL, NBA, Football, Politics, Culture, Tech & Space) with weighted keywords. Each action has a weight (a reply counts more than a like) and interests decay with a 72-hour half-life. The profile lives in `chrome.storage.local`.
3. **Matching.** Every open market is scored on interest fit, terms you engage with, the post you are looking at right now, liquidity and time to close. A card only appears above a confidence threshold, with a cooldown, a daily cap, and no repeats of an event you have already seen in the last 24 hours.
4. **Trading.** Each card links to that market's own page on World, where it trades in CASH from Phantom and resolves through Chainlink.

## Privacy and security

The extension makes one kind of network request: `GET /api/markets`, the list of open markets. It sends nothing about you, and no cookies. Your interest profile, signal history and settings stay in `chrome.storage.local`, and "Clear data" in the popup wipes them.

Vord never touches a wallet, a key or a transaction. It only shows a link; trading happens on World. Because that link is the one thing that matters, it is checked three times:

- **Feed server.** Upstream events are mapped by `lib/world.js` and passed through `cleanMarket` in `lib/venues.js`: known fields only, bounded strings, numeric prices, and a link that must be `https://world.xyz/event/<id>` with a plain id.
- **Service worker.** The extension runs the same filter on everything it downloads, caps the feed size, and accepts messages from X tabs only for a fixed set of actions. Settings, data wipes and forced picks are reserved for the extension's own pages.
- **Card.** The content script re-checks the link before rendering, escapes every string, and draws inside a closed shadow root.

Other measures: minimal permissions (`storage`, `alarms`, `scripting`, and host access to x.com and the feed only), a strict extension CSP, no remote code, no npm dependencies, and a feed server with security headers, request timeouts and per-IP rate limiting. `scripts/security-test.mjs` runs hostile inputs (`javascript:` links, look-alike domains, credentials in URLs, path tricks, oversized and malformed fields) against every layer. See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Why Solana

The card is only useful if acting on it is instant and cheap: a $5 position on a take you had ten seconds ago. World runs fully onchain on Solana, where that is normal. Every market Vord shows is a real, open market with a direct link, fetched live from the [World API](https://docs.world.xyz).

## Repository

| Path | What it is |
| --- | --- |
| `extension/` | The Chrome MV3 extension: service worker, content script, card UI, popup |
| `lib/engine.js` | Interest model and recommender. Pure ES module, no network, shared by the extension and the web demo |
| `lib/venues.js` | Venue metadata and the market filter every feed passes through |
| `lib/feed.js` | The feed: live World markets refreshed in the background, the last good feed if the API is down, then the snapshot |
| `lib/world.js` | [World](https://world.xyz) market source: fetches active events with their markets and maps them to cards |
| `lib/snapshot.json` | Captured real World markets, used offline or when no API key is set |
| `server/feed.mjs` | Zero-dependency HTTP server for `GET /api/markets` |
| `scripts/backtest.mjs` | Feed checks plus a recommendation backtest across all 11 topics |
| `scripts/security-test.mjs` | Hostile-input tests for the market filter and the card |

## Run it locally

Requires Node 22 or newer. There are no npm dependencies.

```bash
# 1. Start the market feed on http://localhost:3000/api/markets
WORLD_API_KEY=your-key node server/feed.mjs

# 2. Build the extension against it
node scripts/build-extension.mjs http://localhost:3000

# 3. Chrome → chrome://extensions → Developer mode → Load unpacked → select extension/
```

Then open [x.com](https://x.com) and like a few posts about something you follow. The popup shows the topics Vord has picked up, and "Show a market now" forces a pick about the post on your screen, or about your topics if nothing on that post is open. When it has to fall back, the card says so.

To use the hosted feed instead, skip step 1 and run `node scripts/build-extension.mjs` (defaults to `https://vord.markets`).

Environment variables for the feed: `WORLD_API_KEY` (from [World](https://docs.world.xyz); without it the feed serves the bundled snapshot), `PORT`, and `HOST` (defaults to `127.0.0.1`). Keys are read from the environment only; never commit them.

## Tests

```bash
node scripts/security-test.mjs                    # hostile inputs against the filter and the card
node scripts/backtest.mjs                         # against your local feed
node scripts/backtest.mjs https://vord.markets    # against production
node scripts/world-snapshot.mjs                   # refresh lib/snapshot.json (needs WORLD_API_KEY)
```

The backtest checks that every market links to its own page, that prices and close times are sane, and that for each of the 11 topics, liking three posts produces on-topic picks from different events (five, or as many as World lists for that topic). It also presses "Show a market now" eight times per topic and checks every pick stays on topic, and that no card claims an interest the user never showed. CI runs both suites on every push, and CodeQL scans the code.

## License

[MIT](LICENSE)
