// The market feed the extension reads from /api/markets: live World markets,
// the last good World feed if the API is down, then a captured World snapshot.
import { SNAPSHOT_AT, snapshotMarkets } from "./catalog.js";
import { fetchWorldMarkets } from "./world.js";
import { cleanMarkets } from "./venues.js";

const TTL = 60_000;
const RETRY = 30_000;
const MAX_AGE = 6 * 3600_000;

// Next.js can load separate copies of this module (instrumentation vs. route).
const world = (globalThis.__vordWorld ??= { feed: null, tried: 0, pending: null });

function refresh(now) {
  const key = process.env.WORLD_API_KEY;
  if (!key || world.pending || now - world.tried < RETRY) return world.pending;
  if (world.feed && now - world.feed.updatedAt < TTL) return null;
  world.tried = now;
  world.pending = fetchWorldMarkets(key)
    .then((raw) => {
      const markets = cleanMarkets(raw);
      if (markets.length < 20) throw new Error(`World returned ${markets.length} markets`);
      world.feed = { source: "live", venue: "world", updatedAt: Date.now(), count: markets.length, markets };
    })
    .catch((err) => console.error("[feed] World:", err))
    .finally(() => {
      world.pending = null;
    });
  return world.pending;
}

function snapshot(now) {
  const markets = cleanMarkets(snapshotMarkets(now));
  return { source: "snapshot", venue: "world", updatedAt: SNAPSHOT_AT, count: markets.length, markets };
}

export async function getFeed() {
  const now = Date.now();
  const pending = refresh(now);
  // Only the very first request waits; later ones get the last good feed while it refreshes.
  if (!world.feed && pending) await pending;
  if (world.feed && now - world.feed.updatedAt < MAX_AGE) {
    const markets = world.feed.markets.filter((m) => !m.closeTime || m.closeTime > now);
    return { ...world.feed, count: markets.length, markets };
  }
  return snapshot(now);
}

export function warmFeed() {
  refresh(Date.now());
}
