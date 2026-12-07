// Jupiter Predict (jup.ag/prediction) market source. Plain ES module so the
// server feed and scripts/jupiter-snapshot.mjs share one mapping.
import { SAFE_ID } from "./venues.js";

export const JUP_API = "https://api.jup.ag/prediction/v1";
export const JUP_APP = "https://jup.ag/prediction";

// Keyless access is limited to 0.5 req/s, so pages are fetched one at a time.
export const JUP_QUERIES = [
  "filter=trending&end=80",
  "sortBy=volume&end=100",
  "tags=nba&sortBy=volume&end=30",
  "tags=nfl&sortBy=volume&end=40",
  "tags=solana&sortBy=volume&end=30",
  "tags=ethereum&sortBy=volume&end=20",
  "tags=ai&sortBy=volume&end=40",
  "category=crypto&sortBy=volume&end=80",
  "category=sports&sortBy=volume&end=120",
  "category=economics&sortBy=volume&end=40",
  "category=finance&sortBy=volume&end=40",
  "category=tech&sortBy=volume&end=60",
  "category=culture&sortBy=volume&end=40",
  "category=politics&sortBy=volume&end=40",
];

const CATEGORY = { economics: "finance", "climate & science": "tech" };
const MICRO = 1e6;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Recurring series ("H100 rental price in March 2027?") collapse to one family.
const MONTHS = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g;
const family = (title = "") => title.toLowerCase().replace(MONTHS, "").replace(/[\d$.,%:_?-]+/g, " ").replace(/\s+/g, " ").trim();

function mid(p) {
  if (!p) return null;
  const b = p.sellYesPriceUsd;
  const a = p.buyYesPriceUsd;
  if (b > 0 && a > 0) return (a + b) / 2 / MICRO;
  return (a || b) ? (a || b) / MICRO : null;
}

export function mapJupiterEvent(e, now = Date.now()) {
  if (!SAFE_ID.test(e?.eventId || "")) return [];
  const meta = e.metadata || {};
  const open = (e.markets || []).filter((m) => {
    if (m.status !== "open") return false;
    if (m.closeTime && m.closeTime * 1000 < now) return false;
    const y = mid(m.pricing);
    return y != null && y >= 0.02 && y <= 0.98;
  });
  if (!open.length) return [];
  const multi = (e.markets || []).length > 1;
  const picked = [...open].sort((x, y) => mid(y.pricing) - mid(x.pricing) || (y.pricing?.volume || 0) - (x.pricing?.volume || 0)).slice(0, multi ? 2 : 1);
  const url = `${JUP_APP}/${encodeURIComponent(e.eventId)}`;
  const evVol = Number(e.volumeUsd || 0) / MICRO;
  const title = (meta.title || "").trim();
  return picked.map((m) => {
    const label = (m.title || "").trim();
    return {
      id: m.marketId,
      ticker: m.marketId,
      title: multi && label && label !== title ? `${title} — ${label}` : title,
      subtitle: meta.subtitle || "",
      series: e.subcategory || "",
      category: CATEGORY[e.category] || e.category || "all",
      tags: e.tags || [],
      yes: mid(m.pricing),
      volume: multi ? (m.pricing?.volume || 0) : evVol,
      closeTime: m.closeTime ? m.closeTime * 1000 : meta.closeTime ? Date.parse(meta.closeTime) : null,
      status: "active",
      venue: "jupiter",
      url,
    };
  });
}

/** @param {{ key?: string, now?: number, gapMs?: number, timeoutMs?: number }} [opts] */
export async function fetchJupiterMarkets({ key, now = Date.now(), gapMs, timeoutMs = 15000 } = {}) {
  const headers = { accept: "application/json", ...(key ? { "x-api-key": key } : {}) };
  const gap = gapMs ?? (key ? 1000 : 2100);
  const seen = new Set();
  const families = new Map();
  const out = [];
  let ok = 0;
  for (let i = 0; i < JUP_QUERIES.length; i++) {
    if (i) await sleep(gap);
    try {
      const r = await fetch(`${JUP_API}/events?includeMarkets=true&start=0&${JUP_QUERIES[i]}`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (!r.ok) throw new Error(`Jupiter API ${r.status}`);
      const { data } = await r.json();
      ok++;
      for (const e of data || []) {
        if (seen.has(e.eventId)) continue;
        seen.add(e.eventId);
        const fam = family(e.metadata?.title);
        const n = families.get(fam) || 0;
        if (n >= 2) continue;
        const mapped = mapJupiterEvent(e, now);
        if (mapped.length) families.set(fam, n + 1);
        out.push(...mapped);
      }
    } catch (err) {
      if (i === 0 && !ok) throw err;
    }
  }
  return out;
}
