// Where a market trades. Every market carries `venue`; copy and links follow it.
export const VENUES = {
  jupiter: {
    name: "Jupiter",
    host: "jup.ag/prediction",
    home: "https://jup.ag/prediction",
    pay: "USDC · JupUSD",
    payout: "$1 per winning contract",
    // Markets may only link here.
    origin: "https://jup.ag",
    path: "/prediction/",
  },
  world: {
    name: "World",
    host: "world.xyz",
    home: "https://world.xyz",
    pay: "CASH · Phantom",
    payout: "Resolved by Chainlink",
    origin: "https://world.xyz",
    path: "/event/",
  },
};

export const venueOf = (m) => VENUES[m?.venue] || VENUES.jupiter;

// Venue event ids and tickers: letters, digits, dash, underscore.
export const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** The market's link if it points at a page on its own venue, else null. */
export function safeMarketUrl(url, venue = "jupiter") {
  const v = VENUES[venue];
  if (!v || typeof url !== "string" || url.length > 512) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.origin !== v.origin || u.username || u.password) return null;
  if (!u.pathname.startsWith(v.path) || !SAFE_ID.test(u.pathname.slice(v.path.length))) return null;
  return u.toString();
}

const str = (s, max) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const num = (n, lo, hi) => (typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi ? n : null);

/**
 * A market with only known fields, bounded strings and a link on its venue,
 * or null. Everything from the network goes through this before use.
 */
export function cleanMarket(m) {
  if (!m || typeof m !== "object") return null;
  const venue = VENUES[m.venue] ? m.venue : null;
  const id = str(m.id, 160);
  const title = str(m.title, 300);
  const url = venue && safeMarketUrl(m.url, venue);
  if (!venue || !id || !title || !url) return null;
  return {
    id,
    ticker: str(m.ticker, 160) || id,
    title,
    subtitle: str(m.subtitle, 300),
    series: str(m.series, 120),
    category: str(m.category, 40) || "all",
    tags: Array.isArray(m.tags) ? m.tags.map((t) => str(t, 40)).filter(Boolean).slice(0, 12) : [],
    yes: num(m.yes, 0, 1),
    volume: num(m.volume, 0, 1e13) ?? 0,
    closeTime: num(m.closeTime, 0, 8.64e15),
    status: "active",
    venue,
    url,
  };
}

export const MAX_MARKETS = 3000;

export const cleanMarkets = (list) =>
  (Array.isArray(list) ? list.slice(0, MAX_MARKETS) : []).map(cleanMarket).filter(Boolean);
