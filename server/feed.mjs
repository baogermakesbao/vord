// Standalone market feed for the extension: GET /api/markets.
// Usage: node server/feed.mjs   (PORT, HOST, JUP_API_KEY, WORLD_API_KEY optional)
import { createServer } from "node:http";
import { getFeed, warmFeed } from "../lib/feed.js";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const RATE = { windowMs: 60_000, max: 120 };

// Public, read-only data: any origin may read it, nobody may send credentials.
const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "cross-origin-resource-policy": "cross-origin",
};

// Keyed on the socket address: behind a reverse proxy every client shares one
// address, so rate-limit at the proxy instead.
const hits = new Map();
function limited(ip, now = Date.now()) {
  const h = hits.get(ip);
  if (!h || now - h.start > RATE.windowMs) {
    hits.set(ip, { start: now, n: 1 });
    return false;
  }
  return ++h.n > RATE.max;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, h] of hits) if (now - h.start > RATE.windowMs) hits.delete(ip);
}, RATE.windowMs).unref();

const json = (res, status, body, extra = {}) =>
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...HEADERS, ...extra }).end(body);

const server = createServer(async (req, res) => {
  let path;
  try {
    path = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    return json(res, 400, '{"error":"bad request"}');
  }
  if (req.method === "OPTIONS") return res.writeHead(204, HEADERS).end();
  if (req.method !== "GET" || path !== "/api/markets") return json(res, 404, '{"error":"not found"}');
  if (limited(req.socket.remoteAddress || "")) return json(res, 429, '{"error":"too many requests"}', { "retry-after": "60" });
  try {
    const feed = await getFeed();
    json(res, 200, JSON.stringify(feed), { "cache-control": "public, max-age=20, stale-while-revalidate=60" });
  } catch (err) {
    console.error("[feed]", err?.message || err);
    json(res, 500, '{"error":"feed unavailable"}');
  }
});

server.requestTimeout = 10_000;
server.headersTimeout = 5_000;
server.maxHeadersCount = 50;

server.listen(PORT, HOST, () => {
  console.log(`Vord feed on http://${HOST}:${PORT}/api/markets`);
  warmFeed();
});
