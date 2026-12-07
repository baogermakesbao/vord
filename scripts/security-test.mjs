// Hostile-input tests for everything that turns feed data into a link or UI.
// Usage: node scripts/security-test.mjs
import { readFileSync } from "node:fs";
import { cleanMarket, cleanMarkets, safeMarketUrl, MAX_MARKETS } from "../lib/venues.js";
import { mapWorldEvent } from "../lib/world.js";
import { snapshotMarkets } from "../lib/catalog.js";
import { emptyProfile, record, score } from "../lib/engine.js";

let fails = 0;
const ok = (name, cond) => {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
};

const good = { id: "m1", title: "Will SOL close above $200?", venue: "world", url: "https://world.xyz/event/KXBTC-26DEC", yes: 0.4, volume: 1000 };

const BAD_URLS = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "http://world.xyz/event/KXBTC-1",
  "https://world.xyz.evil.com/event/KXBTC-1",
  "https://evil.com/https://world.xyz/event/KXBTC-1",
  "https://world.xyz@evil.com/event/KXBTC-1",
  Object.assign(new URL("https://world.xyz/event/KXBTC-1"), { username: "u", password: "p" }).href,
  "https://world.xyz/wallet/withdraw",
  "https://world.xyz/event/",
  "https://world.xyz/event/KXBTC-1/../../wallet",
  "https://world.xyz/event/%2e%2e%2fwallet",
  'https://world.xyz/event/KXBTC-1"><img src=x onerror=alert(1)>',
  "https://world.xyz:8443/event/KXBTC-1",
  "//world.xyz/event/KXBTC-1",
  "https://world.xyz/event/" + "A".repeat(600),
  "https://www.world.xyz/event/KXBTC-1",
  "https://jup.ag/prediction/POLY-1",
  null,
  42,
  { toString: () => "https://world.xyz/event/KXBTC-1" },
];

for (const url of BAD_URLS) {
  ok(`rejects link ${JSON.stringify(String(url)).slice(0, 70)}`, safeMarketUrl(url, "world") === null && cleanMarket({ ...good, url }) === null);
}
ok("accepts a real World event link", safeMarketUrl(good.url, "world") === good.url);
ok("a venue other than World is dropped", cleanMarket({ ...good, venue: "jupiter", url: "https://jup.ag/prediction/POLY-1" }) === null);
ok("unknown venue is dropped", cleanMarket({ ...good, venue: "evil" }) === null);

const c = cleanMarket({
  ...good,
  title: "x".repeat(5000),
  subtitle: { $gt: 1 },
  tags: ["a", 1, null, "b".repeat(100), ...Array(50).fill("t")],
  yes: "0.5",
  volume: -1,
  closeTime: "soon",
  extra: "<script>",
  __proto__: { polluted: true },
});
ok("strings are bounded", c.title.length === 300);
ok("non-string fields become empty", c.subtitle === "");
ok("tags are strings, bounded, capped", c.tags.length <= 12 && c.tags.every((t) => typeof t === "string" && t.length <= 40));
ok("non-numeric price is dropped", c.yes === null);
ok("negative volume is zeroed", c.volume === 0);
ok("bad close time is dropped", c.closeTime === null);
ok("unknown fields are dropped", !("extra" in c) && !("polluted" in c));
ok("control characters are stripped", !/[\u0000-\u001f]/.test(cleanMarket({ ...good, title: "a\u0000b\u001bc\nd" }).title));
ok("market count is capped", cleanMarkets(Array(MAX_MARKETS + 50).fill(good)).length === MAX_MARKETS);
ok("non-array feed is empty", cleanMarkets({ length: 5 }).length === 0 && cleanMarkets(null).length === 0);

const ev = (ticker) => ({
  ticker,
  title: "Test",
  markets: [{ ticker: "M-1", status: "active", yesBid: "0.48", yesAsk: "0.52" }],
});
ok("World event with a hostile id is skipped", mapWorldEvent(ev("../../wallet")).length === 0 && mapWorldEvent(ev("a b")).length === 0);
ok("World event with a normal id is kept", mapWorldEvent(ev("KXBTC-26DEC")).length === 1);

const TRAP = "constructor toString valueOf hasOwnProperty __proto__ prototype Solana firedancer";
let prof = emptyProfile();
let threw = false;
try {
  for (let i = 0; i < 3; i++) prof = record(prof, { action: "like", text: TRAP }).profile;
  prof = record(prof, { action: "constructor", text: TRAP }).profile;
} catch {
  threw = true;
}
ok("object-prototype words in posts are plain terms", !threw && Object.values(prof.terms).every(Number.isFinite));
ok("no prototype pollution from post text", ({}).firedancer === undefined && Object.getPrototypeOf(prof.terms) === Object.prototype);
const trapMarket = { ...good, title: "Constructor championship: will Solana win?" };
const sc = score(prof, trapMarket, { context: TRAP });
ok("a market titled with such words scores as a number", Number.isFinite(sc.score));

const snap = snapshotMarkets(0);
ok("every snapshot market passes the filter", cleanMarkets(snap).length === snap.length);

// The card refuses to render a link the background would not have produced.
const content = readFileSync(new URL("../extension/content/content.js", import.meta.url), "utf8");
const MARKET_URL = new RegExp(content.match(/const MARKET_URL = \/(.+)\/;/)[1]);
ok("card accepts a tracked market link", MARKET_URL.test(`${good.url}?utm_source=vord&utm_medium=extension&utm_campaign=sol`));
ok("card rejects every hostile link", BAD_URLS.filter((u) => typeof u === "string" && !u.startsWith("https://world.xyz/")).every((u) => !MARKET_URL.test(u)));
ok("card output escapes markup", /const esc = /.test(content) && !/\$\{c\.(title|reason|venue)\}/.test(content));

console.log(`\nsecurity ${fails ? `${fails} failures` : "all passed"}`);
process.exit(fails ? 1 : 0);
