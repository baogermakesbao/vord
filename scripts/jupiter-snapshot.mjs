// Refresh lib/snapshot.json, the offline fallback feed, from Jupiter Predict.
// Usage: node scripts/jupiter-snapshot.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fetchJupiterMarkets } from "../lib/jupiter.js";
import { enrich, TOPICS } from "../lib/engine.js";

const now = Date.now();
const markets = await fetchJupiterMarkets({ key: process.env.JUP_API_KEY, now });
if (markets.length < 50) throw new Error(`only ${markets.length} markets`);

const out = fileURLToPath(new URL("../lib/snapshot.json", import.meta.url));
writeFileSync(out, JSON.stringify({ capturedAt: now, markets }));

const per = Object.fromEntries(TOPICS.map((t) => [t.id, 0]));
for (const m of markets) for (const id of Object.keys(enrich(m)._topics)) per[id]++;
console.log(`${markets.length} markets → ${out}`);
console.log(per);
