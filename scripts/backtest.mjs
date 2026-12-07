// Feed sanity checks + per-topic recommendation backtest.
// Usage: node scripts/backtest.mjs [feed origin]   (default http://localhost:3000)
import { emptyProfile, record, recommend, pickForced, score, enrich, markShown, classify, TOPICS } from "../lib/engine.js";

const BASE = (process.argv[2] || process.env.FEED_URL || "http://localhost:3000").replace(/\/$/, "");
const res = await fetch(`${BASE}/api/markets`, { headers: { "user-agent": "Mozilla/5.0 vord-backtest" } });
if (!res.ok) {
  console.log(`FAIL  feed loads  — HTTP ${res.status} from ${BASE}/api/markets`);
  process.exit(1);
}
const feed = await res.json();
const now = Date.now();
let fails = 0;
const ok = (name, cond, info = "") => {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`);
};

const ms = feed.markets;
const VENUE_URL = { world: /^https:\/\/world\.xyz\/event\/[\w-]+$/ };
ok("feed loads", Array.isArray(ms) && ms.length > 0, `${feed.source} · ${feed.venue} · ${feed.count} markets`);
ok("count matches", feed.count === ms.length);
ok("unique market ids", new Set(ms.map((m) => m.id)).size === ms.length);
ok("every link opens its own market page", ms.every((m) => VENUE_URL[m.venue]?.test(m.url)));
ok("prices within 2..98%", ms.every((m) => m.yes >= 0.02 && m.yes <= 0.98));
ok("nothing expired", ms.every((m) => !m.closeTime || m.closeTime > now));
ok("titles and volumes present", ms.every((m) => m.title?.trim().length > 3 && Number.isFinite(m.volume)));

const enriched = ms.map(enrich);
const POSTS = {
  sol: ["Solana firedancer is live on mainnet", "Phantom wallet just shipped a new update for Solana", "Jito and Backpack volume on Solana is insane"],
  btc: ["Bitcoin just broke out, saylor buying more btc", "The bitcoin ETF flows are huge today", "Satoshi coins moving would be wild for btc"],
  eth: ["Ethereum staking yields after the pectra upgrade", "Vitalik on rollups and layer 2 scaling", "ETH is finally waking up"],
  macro: ["The Fed will cut rates at the next FOMC", "CPI inflation came in hot, powell is stuck", "Recession odds rising, treasury yields falling"],
  ai: ["OpenAI just shipped a new frontier model", "This new LLM is the best coding model yet", "Gemini tops the AI benchmark again"],
  nfl: ["Mahomes and the Chiefs look unstoppable in the NFL", "Josh Allen and the Bills are Super Bowl bound", "Lamar Jackson MVP season for the Ravens"],
  nba: ["Wembanyama is a generational NBA talent", "Jokic triple double again, Nuggets rolling", "Thunder and SGA are the NBA favorites"],
  soccer: ["Arsenal are winning the Premier League this year", "Haaland scores again for Man City", "Real Madrid in the Champions League final"],
  politics: ["Trump and Congress fight over the shutdown", "The 2028 election primary polls are moving", "The Senate vote on the bill is tomorrow"],
  culture: ["GTA 6 trailer just dropped", "Taylor Swift new album breaks records", "This movie will win at the Oscars"],
  space: ["SpaceX Starship launch was incredible", "Elon Musk says Tesla robotaxi is coming", "NASA Mars mission update"],
};

// Like three posts on a topic, then ask for up to five picks in a row. A topic
// passes when the first picks are all on topic and from different events, as
// many as the venue lists mainly about that topic (up to five).
let hits = 0;
for (const t of TOPICS) {
  let p = emptyProfile();
  for (const text of POSTS[t.id]) p = record(p, { action: "like", text }).profile;
  let state = {};
  const picks = [];
  for (let i = 0; i < 5; i++) {
    const r = recommend(p, enriched, state, { context: POSTS[t.id][i % 3], cooldownMs: 0, now });
    if (!r) break;
    picks.push(r);
    state = markShown(state, r.market, now);
  }
  const available = new Set(enriched.filter((m) => (m._topics[t.id] || 0) >= 0.5).map((m) => m.url)).size;
  const want = Math.min(5, available);
  const first = picks.slice(0, want);
  const onTopic = first.filter((r) => (r.market._topics[t.id] || 0) > 0).length;
  const events = new Set(first.map((r) => r.market.url)).size;
  if (!available) {
    ok(`${t.label}: nothing open on this topic right now`, true, "skipped");
    continue;
  }
  const good = first.length === want && onTopic === want && events === want;
  if (good) hits++;
  ok(`${t.label}: ${want} picks, on topic, ${want} different events`, good, `${onTopic}/${first.length} on topic · ${available} events on topic · e.g. ${first[0]?.market.title.slice(0, 50) ?? "none"}`);
}
// "Show a market now", pressed 8 times: every pick stays on the user's topic,
// cycling through what is open instead of jumping to unrelated markets.
const offTopic = [];
for (const t of TOPICS) {
  let p = emptyProfile();
  p = record(p, { action: "like", text: POSTS[t.id][0] }).profile;
  let state = {};
  const open = enriched.some((m) => (m._topics[t.id] || 0) >= 0.5);
  for (let i = 0; i < 8; i++) {
    const r = pickForced(p, enriched, state, { context: POSTS[t.id][0], now });
    if (!r) break;
    if (open ? (r.market._topics[t.id] || 0) < 0.5 : !r.reason.startsWith(`No ${t.label} market open right now`))
      offTopic.push(`${t.label}: ${r.market.title.slice(0, 40)} · ${r.reason}`);
    state = markShown(state, r.market, now + i);
  }
}
ok("8 forced picks per topic stay on topic", offTopic.length === 0, offTopic.slice(0, 3).join(" | "));

// A header-style post ("S O L A N A") still reads as its topic.
const spaced = classify("Good things grow here.\n\nS O L A N A🍆");
ok("letter-spaced words are read", spaced.sol === 1, JSON.stringify(spaced));

// A real mixed profile: four Tech & Space likes, three Bitcoin, one Solana, one
// AI, plus one football post read in passing. Pressing "Show a market now" 16
// times on a post with no topic must stay on the main interests, never cycle
// into the topic the user only glanced at.
let mixed = emptyProfile(now - 3600e3);
for (const t of ["space", "space", "space", "btc", "btc", "btc", "sol", "ai"]) {
  mixed = record(mixed, { action: "like", text: POSTS[t][mixed.events % 3], now: now - 1800e3 }).profile;
}
mixed = record(mixed, { action: "like", text: POSTS.space[0] + " again", now: now - 1800e3 }).profile;
mixed = record(mixed, { action: "dwell", text: POSTS.soccer[0], now: now - 1700e3 }).profile;
const mainTop = Math.max(...Object.values(mixed.topics));
const glanced = [];
let mstate = {};
for (let i = 0; i < 16; i++) {
  const r = pickForced(mixed, enriched, mstate, { context: "Good things grow here.", now: now + i * 1000 });
  if (!r) break;
  if (!mixed.counts[r.topic] && (mixed.topics[r.topic] || 0) / mainTop < 0.25) glanced.push(`${i + 1}: ${r.market.title.slice(0, 40)} · ${r.reason}`);
  mstate = markShown(mstate, r.market, now + i * 1000, r.topic);
}
ok("16 forced picks stay on the user's main topics", glanced.length === 0, glanced.slice(0, 3).join(" | "));

// Handles, plurals and the "reposted" line carry the topic too.
const seeker = classify("$16K+ up for grabs for anyone shipping a @solanamobile app > 5 winners > $6,250 USDC + Seekers");
ok("@solanamobile / Seekers post reads as Solana", seeker.sol === 1, JSON.stringify(seeker));
const traps = ["HOU Rockets vs LA Clippers", "Fashion models in Paris", "Bills vs Patriots"].map((t) => [t, classify(t)]);
ok("team names don't leak into other topics", !traps.some(([, c]) => c.space || c.ai), JSON.stringify(traps));

// Rotation follows the interest mix: a Bitcoin-led profile with one NBA like,
// 20 presses on a post with no topic. Bitcoin leads; NBA stays rare.
let led = emptyProfile(now - 3600e3);
for (const t of ["btc", "btc", "btc", "btc", "space", "space", "ai", "sol", "nba"]) {
  led = record(led, { action: "like", text: POSTS[t][led.events % 3], now: now - 1800e3 }).profile;
}
const tally = {};
let lstate = {};
for (let i = 0; i < 20; i++) {
  const r = pickForced(led, enriched, lstate, { context: "one week left, submit by Dec 15", now: now + i * 1000 });
  if (!r) break;
  tally[r.topic] = (tally[r.topic] || 0) + 1;
  lstate = markShown(lstate, r.market, now + i * 1000, r.topic);
}
// Each topic's share of picks should track its weight among the topics that
// have a market open right now (within three picks).
const ledOpen = Object.keys(led.counts).filter((id) => enriched.some((m) => (m._topics[id] || 0) >= 0.5));
const ledSum = ledOpen.reduce((s, id) => s + led.topics[id], 0);
const expected = Object.fromEntries(ledOpen.map((id) => [id, +((20 * led.topics[id]) / ledSum).toFixed(1)]));
const drift = ledOpen.filter((id) => Math.abs((tally[id] || 0) - expected[id]) > 3);
ok("20 forced picks follow the interest mix", drift.length === 0, `got ${JSON.stringify(tally)} · expected ${JSON.stringify(expected)}`);

// The hourly gap: crypto up/down rounds close on the hour and the next one
// lists a couple of minutes later. An Ethereum post then gets another crypto
// market, labelled as such, even for a user whose interests are elsewhere.
const gap = enriched.filter((m) => !/up or down/i.test(m.title));
let pol = emptyProfile(now - 3600e3);
for (const text of [...POSTS.politics, POSTS.space[0]]) pol = record(pol, { action: "like", text, now: now - 1800e3 }).profile;
const cryptoOpen = gap.some((m) => ["btc", "sol", "eth"].some((id) => (m._topics[id] || 0) >= 0.5));
const gapPicks = [];
let gstate = {};
for (let i = 0; i < 4; i++) {
  const r = pickForced(pol, gap, gstate, { context: "JUST IN: BitMine buys another 8,623 Ethereum, now holds 6.1M $ETH", now: now + i });
  if (!r) break;
  gapPicks.push(r);
  gstate = markShown(gstate, r.market, now + i, r.topic);
}
const gapOk = gapPicks.length === 4 && gapPicks.every((r) => /^No Ethereum market open right now/.test(r.reason) && (!cryptoOpen || ["btc", "sol"].includes(r.topic)));
ok("Ethereum post in the hourly gap gets a crypto market", gapOk, gapPicks.map((r) => `${r.topic}: ${r.market.title.slice(0, 30)} · ${r.reason}`).slice(0, 2).join(" | "));

// A post that names a game or a person gets that market first. Fixed markets
// are added to the live list so the check doesn't depend on today's schedule.
const fixture = (title, ev, tags) => enrich({ id: `${ev}-${title}`, title, tags, yes: 0.5, volume: 500, closeTime: now + 864e5, status: "active", venue: "world", url: `https://world.xyz/event/${ev}` });
const withGames = [
  ...enriched,
  fixture("BOS Celtics vs ATL Hawks — BOS Celtics", "T-BOSATL", ["basketball", "nba"]),
  fixture("BOS Celtics vs ATL Hawks — ATL Hawks", "T-BOSATL", ["basketball", "nba"]),
  fixture("MIA Heat vs IND Pacers — IND Pacers", "T-MIAIND", ["basketball", "nba"]),
  fixture("MIA Heat vs IND Pacers — MIA Heat", "T-MIAIND", ["basketball", "nba"]),
  fixture("Elon Musk's Net Worth at Year-End 2026 — More than $1.4T", "T-MUSK", ["tech"]),
];
const named = [
  ["The @emirates NBA Cup Semifinals begin TUESDAY NIGHT 🏆 BOS/ATL, 7:00pm/et. Four teams remain. NBA @NBA", "T-BOSATL", "BOS Celtics vs ATL Hawks"],
  ["It's gameday in Indy‼️ Let's keep it rolling 💪 Miami HEAT @MiamiHEAT MIA IND Today", "T-MIAIND", "MIA Heat vs IND Pacers — MIA Heat"],
  ["Sam Altman reacts to Elon Musk's prediction that money won't matter in 2036.", "T-MUSK", "Elon Musk's Net Worth"],
].map(([post, , side]) => {
  const r = pickForced(emptyProfile(now), withGames, {}, { context: post, now });
  const good = !!r?.market.title.startsWith(side) && /^Matches the/.test(r.reason);
  return { good, got: `${r?.market.title.slice(0, 40)} · ${r?.reason}` };
});
ok("posts that name a game or person get that market", named.every((n) => n.good), named.filter((n) => !n.good).map((n) => n.got).join(" | "));
const emirates = classify("The @emirates NBA Cup");
ok("handles don't leak topics (@emirates is not Macro)", !emirates.macro && emirates.nba === 1, JSON.stringify(emirates));

// Crypto in general ("digital assets", "stablecoins") without naming a chain
// still gets a crypto market, even for a user whose top interest is macro.
let macroLed = emptyProfile(now - 3600e3);
for (const text of [...POSTS.macro, POSTS.btc[0]]) macroLed = record(macroLed, { action: "like", text, now: now - 1800e3 }).profile;
const anyCrypto = enriched.some((m) => ["btc", "eth", "sol"].some((id) => (m._topics[id] || 0) >= 0.5));
const generic = ["JUST IN: UK to expand use of digital assets into its financial markets", "Crypto market is bleeding today", "Tokenized treasuries hit $10B onchain"].map((post) => {
  const r = pickForced(macroLed, enriched, {}, { context: post, now });
  return { post, good: !anyCrypto || (["btc", "eth", "sol"].includes(r?.topic) && r.reason === "Matches the crypto post you're looking at"), got: `${r?.topic}: ${r?.market.title.slice(0, 30)}` };
});
ok("general crypto posts get a crypto market", generic.every((g) => g.good), generic.filter((g) => !g.good).map((g) => `${g.post.slice(0, 25)} → ${g.got}`).join(" | "));

// A card's reason never claims an interest the user doesn't have.
const fresh = record(emptyProfile(), { action: "like", text: POSTS.btc[0] }).profile;
const claims = enriched.filter((m) => !(m._topics.btc > 0)).map((m) => score(fresh, m, { now }).reason).filter((r) => /you /i.test(r));
ok("reasons only cite real engagement", claims.length === 0, claims.slice(0, 2).join(" | "));

console.log(`\nbacktest ${hits}/${TOPICS.length} topics · ${fails} failures`);
process.exit(fails ? 1 : 0);
