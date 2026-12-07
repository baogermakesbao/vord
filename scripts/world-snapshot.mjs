// Refresh lib/snapshot.json, the offline fallback feed, from World.
// Usage: WORLD_API_KEY=... node scripts/world-snapshot.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fetchWorldMarkets } from "../lib/world.js";
import { cleanMarkets } from "../lib/venues.js";
import { enrich, TOPICS } from "../lib/engine.js";

const now = Date.now();
if (!process.env.WORLD_API_KEY) throw new Error("set WORLD_API_KEY");
const markets = cleanMarkets(await fetchWorldMarkets(process.env.WORLD_API_KEY));
if (markets.length < 50) throw new Error(`only ${markets.length} markets`);

const out = fileURLToPath(new URL("../lib/snapshot.json", import.meta.url));
writeFileSync(out, JSON.stringify({ capturedAt: now, markets }));

const per = Object.fromEntries(TOPICS.map((t) => [t.id, 0]));
for (const m of markets) for (const id of Object.keys(enrich(m)._topics)) per[id]++;
console.log(`${markets.length} markets → ${out}`);
console.log(per);
