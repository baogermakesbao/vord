// World (world.xyz) market source. Needs WORLD_API_KEY.
import { SAFE_ID } from "./venues.js";

const API = process.env.WORLD_API_BASE || "https://api.world.xyz";
const APP = "https://world.xyz";
const PAGE = 200;
const MAX_PAGES = 15;
// A card should still be tradable a while after it appears.
const MIN_OPEN_MS = 10 * 60_000;

const num = (s) => {
  const v = s == null || s === "" ? NaN : parseFloat(s);
  return Number.isFinite(v) ? v : null;
};

// Mid of the Yes book, or whichever side is quoted.
function price(m) {
  const b = num(m.yesBid);
  const a = num(m.yesAsk);
  if (b != null && a != null) return (b + a) / 2;
  return b ?? a;
}

const tradable = (p) => p != null && p >= 0.01 && p <= 0.99;
const question = (s) => typeof s === "string" && s.trim().endsWith("?");

export function mapWorldEvent(e, now = Date.now()) {
  if (!SAFE_ID.test(e?.ticker || "")) return [];
  const markets = (e.markets || []).filter(
    (m) => m.status === "active" && tradable(price(m)) && (!m.closeTime || m.closeTime * 1000 > now + MIN_OPEN_MS),
  );
  if (!markets.length) return [];
  const url = `${APP}/event/${encodeURIComponent(e.ticker)}`;
  const multi = (e.markets || []).length > 1;
  const picked = multi ? [...markets].sort((x, y) => price(y) - price(x)).slice(0, 2) : markets;
  const base = question(e.subtitle) && !multi ? e.subtitle.trim() : e.title;
  return picked.map((m) => {
    let title = base;
    if (multi) title = question(m.title) ? m.title : `${e.title} — ${m.title}`;
    return {
      id: m.ticker,
      ticker: m.ticker,
      title,
      subtitle: multi && question(e.subtitle) ? e.subtitle : "",
      series: e.seriesTicker,
      category: e.category || "all",
      tags: e.tags || [],
      yes: Math.round(price(m) * 1e4) / 1e4,
      volume: Math.round((num(m.volume) ?? 0) / 1e6),
      closeTime: m.closeTime ? m.closeTime * 1000 : null,
      status: "active",
      venue: "world",
      url,
    };
  });
}

export async function fetchWorldMarkets(key, { now = Date.now(), timeoutMs = 10000 } = {}) {
  const headers = { "x-api-key": key, accept: "application/json" };
  const events = [];
  let cursor = 0;
  for (let i = 0; i < MAX_PAGES; i++) {
    const r = await fetch(`${API}/api/v1/events?withNestedMarkets=true&status=active&limit=${PAGE}&cursor=${cursor}`, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!r.ok) throw new Error(`World API ${r.status}`);
    const j = await r.json();
    const page = Array.isArray(j.events) ? j.events : [];
    events.push(...page);
    if (!page.length || !Number.isInteger(j.cursor) || j.cursor <= cursor) break;
    cursor = j.cursor;
  }
  const seen = new Set();
  const out = [];
  for (const e of events) {
    if (!e || seen.has(e.ticker)) continue;
    seen.add(e.ticker);
    out.push(...mapWorldEvent(e, now));
  }
  return out;
}
