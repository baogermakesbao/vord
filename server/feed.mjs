// Standalone market feed for the extension: GET /api/markets.
// Usage: node server/feed.mjs   (PORT, JUP_API_KEY, WORLD_API_KEY optional)
import { createServer } from "node:http";
import { getFeed, warmFeed } from "../lib/feed.js";

const PORT = Number(process.env.PORT || 3000);
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type",
};

createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (req.method === "OPTIONS") return res.writeHead(204, CORS).end();
  if (req.method !== "GET" || path !== "/api/markets") {
    return res.writeHead(404, { "content-type": "application/json", ...CORS }).end('{"error":"not found"}');
  }
  try {
    const feed = await getFeed();
    res.writeHead(200, {
      "content-type": "application/json",
      "cache-control": "public, max-age=20, stale-while-revalidate=60",
      ...CORS,
    });
    res.end(JSON.stringify(feed));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "content-type": "application/json", ...CORS }).end('{"error":"feed unavailable"}');
  }
}).listen(PORT, () => {
  console.log(`Vord feed on http://localhost:${PORT}/api/markets`);
  warmFeed();
});
