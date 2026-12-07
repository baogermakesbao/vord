# Vord

**Your X feed, turned into prediction markets on Solana.**

Vord is a Chrome extension. It learns what you care about from what you like, repost and reply to on X, entirely on your device, and when a live prediction market matches, it slides a small card into the corner of the page. One tap opens that exact market on [Jupiter Predict](https://jup.ag/prediction).

- **Live demo:** [vord.markets](https://vord.markets) (try the engine in the browser, no install)
- **Install:** [vord-extension.zip](https://vord.markets/vord-extension.zip), or build it from this repo (below)
- Built for the [Solana Perps & Prediction Markets hackathon](https://hackathons.solana.com/hackathons/perps-and-prediction-markets), December 2026

<p>
  <img src="docs/card.png" width="420" alt="A Vord card on X: a live Solana market with its odds, why it was picked, and Open on Jupiter">
  <img src="docs/popup.png" width="260" alt="The Vord popup: interest mix, signal counts and the live feed status">
</p>

## Why

People already argue about outcomes all day on X. Every like is a small forecast and every repost is conviction, but there is nowhere to put it. Prediction markets on Solana are fast and cheap enough to trade on a whim, yet finding the right market means leaving the feed and searching. Vord brings the market to the moment you have the take.

## How it works

```mermaid
flowchart TB
  subgraph Browser["Your browser (nothing leaves it)"]
    X["x.com<br/>like · repost · reply"] -->|post text| CS["content script"]
    CS --> SW["service worker<br/>interest model (lib/engine.js)"]
    SW -->|best match| Card["card on the page"]
  end
  Feed["Market feed<br/>GET /api/markets<br/>(lib/feed.js)"] -->|open markets, no user data| SW
  Jup["Jupiter Predict API"] --> Feed
  Card -->|Open on Jupiter| Market["jup.ag/prediction/&lt;event&gt;"]
```

1. **Signals.** The content script watches the actions you take on X (like, repost, reply, bookmark, and the posts you stop to read) and hands the post text to the service worker.
2. **Interest model.** `lib/engine.js` maps text to 11 topics (Solana, Bitcoin, Ethereum, Macro, AI, NFL, NBA, Football, Politics, Culture, Tech & Space) with weighted keywords. Each action has a weight (a reply counts more than a like) and interests decay with a 72-hour half-life. The profile lives in `chrome.storage.local`.
3. **Matching.** Every open market is scored on interest fit, terms you engage with, the post you are looking at right now, liquidity and time to close. A card only appears above a confidence threshold, with a cooldown, a daily cap, and no repeats of an event you have already seen in the last 24 hours.
4. **Trading.** Each card links to that market's own page on Jupiter Predict, where it trades in USDC or JupUSD from any Solana wallet.

## Privacy

The extension makes one kind of network request: `GET /api/markets`, the list of open markets. It sends nothing about you. Your interest profile, signal history and settings stay in `chrome.storage.local`, and "Clear data" in the popup wipes them.

## Why Solana

The card is only useful if acting on it is instant and cheap: a $5 position on a take you had ten seconds ago. Jupiter Predict settles on Solana, where that is normal. Every market Vord shows is a real, open market with a direct link, fetched live from the [Jupiter Prediction Market API](https://developers.jup.ag/docs/prediction).

## Repository

| Path | What it is |
| --- | --- |
| `extension/` | The Chrome MV3 extension: service worker, content script, card UI, popup |
| `lib/engine.js` | Interest model and recommender. Pure ES module, no network, shared by the extension and the web demo |
| `lib/jupiter.js` | Jupiter Predict source: fetches events, keeps open markets priced 2–98%, collapses recurring series |
| `lib/feed.js` | The feed: live Jupiter with a 5-minute background refresh, snapshot fallback, World when `WORLD_API_KEY` is set |
| `lib/world.js` | [World](https://world.xyz) market source (optional) |
| `lib/snapshot.json` | Captured real Jupiter markets, used offline or before the first live refresh |
| `server/feed.mjs` | Zero-dependency HTTP server for `GET /api/markets` |
| `scripts/backtest.mjs` | Feed checks plus a recommendation backtest across all 11 topics |

## Run it locally

Requires Node 22 or newer. There are no npm dependencies.

```bash
# 1. Start the market feed on http://localhost:3000/api/markets
node server/feed.mjs

# 2. Build the extension against it
node scripts/build-extension.mjs http://localhost:3000

# 3. Chrome → chrome://extensions → Developer mode → Load unpacked → select extension/
```

Then open [x.com](https://x.com) and like a few posts about something you follow. The popup shows the topics Vord has picked up, and "Show a market now" forces a pick.

To use the hosted feed instead, skip step 1 and run `node scripts/build-extension.mjs` (defaults to `https://vord.markets`).

Optional environment variables for the feed: `JUP_API_KEY` (a free key from the [Jupiter Developer Platform](https://developers.jup.ag/portal) raises the rate limit), `WORLD_API_KEY` (serve World markets instead), `PORT`.

## Tests

```bash
node scripts/backtest.mjs                         # against your local feed
node scripts/backtest.mjs https://vord.markets    # against production
node scripts/jupiter-snapshot.mjs                 # refresh lib/snapshot.json
```

The backtest checks that every market links to its own page, that prices and close times are sane, and that for each of the 11 topics, liking three posts produces five on-topic picks from five different events.

## License

MIT
