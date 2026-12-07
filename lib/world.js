// World (world.xyz) market source. Used only when WORLD_API_KEY is set.
import { SAFE_ID } from "./venues.js";

const API = process.env.WORLD_API_BASE || "https://api.world.xyz";
const APP = "https://world.xyz";

const num = (s) => {
  const v = s == null ? NaN : parseFloat(s);
  return Number.isFinite(v) ? v : null;
};

function price(m) {
  const b = num(m.yesBid);
  const a = num(m.yesAsk);
  if (b != null && a != null) return (b + a) / 2;
  return b ?? a;
}

function mapEvent(e) {
  if (!SAFE_ID.test(e?.ticker || "")) return [];
  const markets = (e.markets || []).filter((m) => m.status === "active" || m.status === "inactive");
  if (!markets.length) return [];
  const evVol = num(e.volumeFp) ?? e.volume ?? 0;
  const url = `${APP}/event/${encodeURIComponent(e.ticker)}`;
  const picked = markets.length === 1 ? markets : [...markets].sort((x, y) => (price(y) ?? 0) - (price(x) ?? 0)).slice(0, 2);
  return picked.map((m) => {
    const multi = markets.length > 1;
    const label = m.yesSubTitle || m.title;
    return {
      id: m.ticker,
      ticker: m.ticker,
      title: multi && label && label !== e.title ? `${e.title} — ${label}` : e.title,
      subtitle: e.subtitle || m.subtitle || "",
      series: e.seriesTicker,
      category: e.category || "all",
      tags: e.tags || [],
      yes: price(m),
      volume: num(m.volumeFp) ?? (multi ? m.volume ?? 0 : evVol),
      closeTime: m.closeTime ? m.closeTime * 1000 : null,
      status: "active",
      venue: "world",
      url,
    };
  });
}

export async function fetchWorldMarkets(key) {
  const headers = { "x-api-key": key, accept: "application/json" };
  const urls = [
    `${API}/api/v1/events?withNestedMarkets=true&status=active&limit=150&sortBy=volume24h`,
    `${API}/api/v1/events?withNestedMarkets=true&status=active&limit=100`,
  ];
  const results = await Promise.all(
    urls.map(async (u) => {
      const r = await fetch(u, { headers, signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (!r.ok) throw new Error(`World API ${r.status}`);
      return (await r.json()).events || [];
    }),
  );
  const seen = new Set();
  const out = [];
  for (const e of results.flat()) {
    if (seen.has(e.ticker)) continue;
    seen.add(e.ticker);
    out.push(...mapEvent(e));
  }
  return out;
}
