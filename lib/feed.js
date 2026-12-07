// The market feed the extension reads from /api/markets.
// World when WORLD_API_KEY is set, otherwise live Jupiter Predict, with a
// captured Jupiter snapshot as the fallback.
import { SNAPSHOT_AT, snapshotMarkets } from "./catalog.js";
import { fetchJupiterMarkets } from "./jupiter.js";
import { fetchWorldMarkets } from "./world.js";
import { cleanMarkets } from "./venues.js";

const WORLD_TTL = 30_000;
const JUP_TTL = 5 * 60_000;
const JUP_RETRY = 60_000;
const JUP_MAX_AGE = 6 * 3600_000;

let worldCache = null;
// Next.js can load separate copies of this module (instrumentation vs. route).
const jup = (globalThis.__vordJup ??= { feed: null, tried: 0, pending: null });

async function world(key, now) {
  if (worldCache && now - worldCache.at < WORLD_TTL) return worldCache.feed;
  try {
    const markets = cleanMarkets(await fetchWorldMarkets(key));
    if (!markets.length) throw new Error("World API returned no active markets");
    const feed = { source: "live", venue: "world", updatedAt: now, count: markets.length, markets };
    worldCache = { at: now, feed };
    return feed;
  } catch (err) {
    console.error("[feed] World:", err);
    return null;
  }
}

// Keyless Jupiter is rate limited and a full refresh takes ~30s, so requests
// never wait on it: they get the last good feed (or the snapshot) while it runs.
function refreshJupiter(now) {
  if (jup.pending || now - jup.tried < JUP_RETRY) return;
  if (jup.feed && now - jup.feed.updatedAt < JUP_TTL) return;
  jup.tried = now;
  jup.pending = fetchJupiterMarkets({ key: process.env.JUP_API_KEY })
    .then((raw) => {
      const markets = cleanMarkets(raw);
      if (markets.length < 20) throw new Error(`Jupiter returned ${markets.length} markets`);
      jup.feed = { source: "live", venue: "jupiter", updatedAt: Date.now(), count: markets.length, markets };
    })
    .catch((err) => console.error("[feed] Jupiter:", err))
    .finally(() => {
      jup.pending = null;
    });
}

function snapshot(now) {
  const markets = cleanMarkets(snapshotMarkets(now));
  return { source: "snapshot", venue: "jupiter", updatedAt: SNAPSHOT_AT, count: markets.length, markets };
}

export async function getFeed() {
  const now = Date.now();
  const key = process.env.WORLD_API_KEY;
  if (key) {
    const feed = await world(key, now);
    if (feed) return feed;
  }
  refreshJupiter(now);
  if (jup.feed && now - jup.feed.updatedAt < JUP_MAX_AGE) {
    const markets = jup.feed.markets.filter((m) => !m.closeTime || m.closeTime > now);
    return { ...jup.feed, count: markets.length, markets };
  }
  return snapshot(now);
}

export function warmFeed() {
  if (!process.env.WORLD_API_KEY) refreshJupiter(Date.now());
}
