// Vord interest engine. Pure ES module: runs in the website demo and in the
// extension service worker. No network, no globals, no storage.

export const TOPICS = [
  { id: "sol", label: "Solana", glyph: "◎", category: "crypto",
    keys: ["solana", "$sol", "sol", "phantom", "jupiter", "$jup", "jup", "firedancer", "helius", "bonk", "pump.fun", "memecoin", "memecoins", "seeker", "seekers", "skr", "$skr", "solana mobile", "saga", "anza", "backpack", "raydium", "jito", "breakpoint", "toly", "superteam", "pqc", "post-quantum", "heliusprivacy", "mert", "alpenglow", "agave", "txs"] },
  { id: "btc", label: "Bitcoin", glyph: "₿", category: "crypto",
    keys: ["bitcoin", "btc", "$btc", "sats", "saylor", "microstrategy", "halving", "satoshi", "hashrate", "ordinals", "spot etf", "bitcoin etf", "ibit", "strategy", "$strc", "strc", "$mstr", "mstr"] },
  { id: "eth", label: "Ethereum", glyph: "Ξ", category: "crypto",
    keys: ["ethereum", "eth", "$eth", "vitalik", "layer 2", "l2", "rollup", "base chain", "staking", "eigenlayer", "blob", "pectra", "fusaka"] },
  { id: "macro", label: "Macro", glyph: "%", category: "finance",
    keys: ["fed", "fomc", "powell", "rate cut", "rate cuts", "rates", "cpi", "inflation", "recession", "jobs report", "treasury", "yields", "s&p", "spx", "nasdaq", "stocks", "earnings", "nvda", "nvidia", "tesla", "tsla", "dow", "gdp", "tariff", "tariffs", "hike", "rate hike", "risk free rate", "warsh", "basis points", "bps"] },
  { id: "ai", label: "AI", glyph: "✳", category: "tech",
    keys: ["ai", "openai", "gpt", "chatgpt", "anthropic", "claude", "gemini", "deepmind", "llm", "agi", "agents", "grok", "xai", "sam altman", "altman", "model", "benchmark", "frontier", "inference", "gpu", "gpus", "sol and luna", "intelligence", "alignment"] },
  { id: "nfl", label: "NFL", glyph: "🏈", category: "sports",
    keys: ["nfl", "touchdown", "quarterback", "qb", "super bowl", "chiefs", "mahomes", "eagles", "hurts", "bills", "josh allen", "ravens", "lamar", "lions", "49ers", "niners", "cowboys", "packers", "steelers", "bengals", "burrow", "playoff", "sunday night football", "mnf", "rams", "week 14", "flex"] },
  { id: "nba", label: "NBA", glyph: "🏀", category: "sports",
    keys: ["nba", "lebron", "lakers", "celtics", "warriors", "curry", "wemby", "wembanyama", "spurs", "jokic", "nuggets", "giannis", "bucks", "knicks", "thunder", "sga", "hawks", "pacers", "grizzlies", "cavaliers", "cavs", "pistons", "raptors", "hornets", "76ers", "sixers", "clippers", "blazers", "mavericks", "timberwolves", "pelicans", "wizards", "nba cup", "miami heat", "orlando magic", "utah jazz", "sacramento kings", "phoenix suns", "brooklyn nets", "chicago bulls", "houston rockets", "doncic", "mavs", "triple double", "dunk"] },
  { id: "soccer", label: "Football", glyph: "⚽", category: "sports",
    keys: ["premier league", "epl", "champions league", "ucl", "arsenal", "liverpool", "man city", "manchester city", "man united", "chelsea", "tottenham", "real madrid", "barcelona", "barca", "psg", "bayern", "messi", "ronaldo", "haaland", "mbappe", "salah", "la liga", "serie a", "derby", "goal", "hat trick", "ballon d'or", "referee", "var", "penalty"] },
  { id: "politics", label: "Politics", glyph: "▲", category: "politics",
    keys: ["trump", "biden", "vance", "election", "congress", "senate", "house", "white house", "president", "governor", "poll", "polls", "democrats", "republicans", "gop", "supreme court", "scotus", "shutdown", "bill", "executive order", "primary", "mayor", "newsom", "desantis", "aoc"] },
  { id: "culture", label: "Culture", glyph: "✦", category: "culture",
    keys: ["oscars", "grammys", "grammy", "taylor swift", "swift", "album", "box office", "movie", "film", "netflix", "spotify", "drake", "kendrick", "beyonce", "mrbeast", "streamer", "twitch", "kai cenat", "gta", "gta 6", "game awards", "trailer", "billboard", "time person of the year"] },
  { id: "space", label: "Tech & Space", glyph: "↗", category: "tech",
    keys: ["spacex", "starship", "elon", "musk", "rocket launch", "rocket", "nasa", "mars", "apple", "iphone", "vision pro", "google", "meta", "tesla robotaxi", "optimus", "neuralink", "x.com", "app store", "starbase", "deorbit", "orbit", "orbits", "booster"] },
];

const TOPIC_BY_ID = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
export const topicById = (id) => TOPIC_BY_ID[id];

const ACTION_WEIGHT = { like: 1, repost: 2, reply: 2.4, quote: 2.4, bookmark: 1.6, dwell: 0.12 };
const ACTION_VERB = { like: "liked", repost: "reposted", reply: "replied to", quote: "quoted", bookmark: "saved", dwell: "read" };
const HALF_LIFE_MS = 72 * 3600 * 1000;
const MAX_TERMS = 240;

const STOP = new Set(("a an the and or but if of on in to for with at by from up down out over under is are was were be been being it its this that these those i me my we our you your he she they them his her their not no yes so just very can will would should could do does did done have has had get got go going gonna lol lmao rt via amp https http www com co t what when where who why how all any more most some such than then too into about after before again here there now new one two today tomorrow tonight time day week year really still even also only own same other im dont cant wont thats its it's i'm don't can't won't already know ends again back like see make way right let think best big last first next every says said thing things people anyone someone everyone basically literally actually calling call 1st 2nd 3rd 4th").split(" "));

const KEY_INDEX = (() => {
  const single = new Map();
  const phrases = [];
  for (const t of TOPICS) {
    for (const k of t.keys) {
      if (k.includes(" ") || k.includes(".")) phrases.push([k, t.id]);
      else single.set(k, [...(single.get(k) || []), t.id]);
    }
  }
  const long = [...single].filter(([k]) => k.length >= 5 && /^[a-z0-9]+$/.test(k));
  return { single, phrases, long };
})();

export function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[\u2019']/g, "'")
    .replace(/[^\p{L}\p{N}$#@&.' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    // Letter-spaced words ("S O L A N A") are common in posts styled as headers.
    .replace(/(?<![\p{L}\p{N}])\p{L}(?: \p{L}){2,}(?![\p{L}\p{N}])/gu, (w) => w.replace(/ /g, ""));
}

export function tokenize(text) {
  return normalize(text)
    .split(" ")
    .map((w) => w.replace(/^[#@]/, "").replace(/[.']+$/g, ""))
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
}

/** Topic affinity of a piece of text, normalised so the strongest topic is 1. */
export function classify(text) {
  const norm = ` ${normalize(text)} `;
  const hits = {};
  for (const raw of norm.trim().split(" ")) {
    const w = raw.replace(/^[#@]/, "").replace(/[.']+$/g, "");
    let ids = KEY_INDEX.single.get(w);
    // Handles and hashtags run words together: @solanamobile, #bitcoinETF.
    if (!ids && /^[#@]/.test(raw)) ids = KEY_INDEX.long.filter(([k]) => w.startsWith(k) || (k.length >= 6 && w.includes(k))).flatMap(([, i]) => i);
    if (ids?.length) for (const id of ids) hits[id] = (hits[id] || 0) + 1;
  }
  for (const [phrase, id] of KEY_INDEX.phrases) {
    if (norm.includes(` ${phrase} `) || norm.includes(` ${phrase}`)) hits[id] = (hits[id] || 0) + 1.5;
  }
  const max = Math.max(0, ...Object.values(hits));
  if (!max) return {};
  const out = {};
  for (const [id, v] of Object.entries(hits)) out[id] = +(v / max).toFixed(3);
  return out;
}

export function emptyProfile(now = Date.now()) {
  return { v: 1, topics: {}, terms: {}, counts: {}, events: 0, updatedAt: now };
}

export function decay(profile, now = Date.now()) {
  const dt = Math.max(0, now - (profile.updatedAt || now));
  if (dt < 1000) return profile;
  const f = Math.pow(0.5, dt / HALF_LIFE_MS);
  const scale = (obj) => {
    const out = {};
    for (const [k, v] of Object.entries(obj)) if (v * f > 0.01) out[k] = +(v * f).toFixed(4);
    return out;
  };
  return { ...profile, topics: scale(profile.topics), terms: scale(profile.terms), updatedAt: now };
}

/** Fold one engagement (like / repost / reply / …) into the local profile. */
// Profile keys come from free text ("constructor", "toString"), so only own
// properties count; inherited ones would read as functions.
const own = (obj, key) => (obj && Object.hasOwn(obj, key) ? obj[key] : undefined);

export function record(profile, { action, text, now = Date.now() }) {
  const w = own(ACTION_WEIGHT, action) ?? 1;
  const p = decay(profile, now);
  const affinity = classify(text);
  const topics = { ...p.topics };
  const counts = { ...p.counts };
  for (const [id, a] of Object.entries(affinity)) {
    topics[id] = +((topics[id] || 0) + w * a).toFixed(4);
    if (a >= 0.5 && action !== "dwell") {
      const c = { ...(counts[id] || {}) };
      c[action] = (own(c, action) || 0) + 1;
      counts[id] = c;
    }
  }
  let terms = { ...p.terms };
  for (const t of new Set(tokenize(text))) terms[t] = +((own(terms, t) || 0) + w * 0.5).toFixed(4);
  const keys = Object.keys(terms);
  if (keys.length > MAX_TERMS) {
    terms = Object.fromEntries(Object.entries(terms).sort((a, b) => b[1] - a[1]).slice(0, MAX_TERMS));
  }
  return {
    profile: { ...p, topics, terms, counts, events: p.events + (action === "dwell" ? 0 : 1), updatedAt: now },
    affinity,
  };
}

export function topTopics(profile, n = 6) {
  const entries = Object.entries(profile.topics || {}).sort((a, b) => b[1] - a[1]);
  const max = entries[0]?.[1] || 1;
  return entries.slice(0, n).map(([id, w]) => ({ ...TOPIC_BY_ID[id], weight: w, share: w / max }));
}

/** Attach topic affinity + search tokens to a raw market. */
export function enrich(market) {
  if (market._topics) return market;
  const text = [market.title, market.subtitle, market.yesLabel, market.series, (market.tags || []).join(" ")].join(" ");
  return { ...market, _topics: classify(text), _tokens: [...new Set(tokenize(text))] };
}

function reasonFor(profile, topicId, contextHit) {
  const topic = TOPIC_BY_ID[topicId];
  if (!topic) return "Trending right now";
  const c = Object.entries(profile.counts?.[topicId] || {}).filter(([, n]) => n > 0);
  const total = c.reduce((s, [, n]) => s + n, 0);
  if (contextHit && total < 2) return `Matches the ${topic.label} post you're looking at`;
  if (!total) return (profile.topics?.[topicId] || 0) > 0 ? `You keep reading about ${topic.label}` : "Trending right now";
  const noun = total === 1 ? "post" : "posts";
  if (c.length > 1) return `You've engaged with ${total} ${topic.label} ${noun} lately`;
  return `You ${ACTION_VERB[c[0][0]] || "engaged with"} ${total} ${topic.label} ${noun} lately`;
}

export function score(profile, market, { context = "", now = Date.now() } = {}) {
  const m = enrich(market);
  const top = Math.max(0.0001, ...Object.values(profile.topics || {}));
  let interest = 0;
  let lead = null;
  let leadVal = 0;
  for (const [id, a] of Object.entries(m._topics)) {
    const v = ((profile.topics?.[id] || 0) / top) * a;
    interest += v;
    if (v > leadVal) { leadVal = v; lead = id; }
  }
  interest = Math.min(1, interest);

  const topTerm = Math.max(0.0001, ...Object.values(profile.terms || {}));
  let termHit = 0;
  for (const t of m._tokens) termHit += (own(profile.terms, t) || 0) / topTerm;
  termHit = Math.min(1, termHit / 2);

  let ctx = 0;
  if (context) {
    const ca = classify(context);
    for (const [id, a] of Object.entries(m._topics)) ctx += (ca[id] || 0) * a;
    const ct = new Set(tokenize(context));
    ctx += m._tokens.filter((t) => ct.has(t)).length * 0.25;
    ctx = Math.min(1, ctx);
  }

  const liq = Math.min(1, Math.log10(1 + (m.volume || 0)) / 7);
  const hrs = m.closeTime ? (m.closeTime - now) / 3.6e6 : Infinity;
  const urgency = hrs < 0 ? 0 : hrs < 48 ? 1 : hrs < 24 * 7 ? 0.5 : 0.15;

  const s = 0.48 * interest + 0.12 * termHit + 0.3 * ctx + 0.06 * liq + 0.04 * urgency;
  if (!lead) lead = Object.entries(m._topics).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  return { score: +s.toFixed(4), topic: lead, reason: reasonFor(profile, lead, ctx > 0.4) };
}

export const SENSITIVITY = { low: 0.6, medium: 0.42, high: 0.28 };

/**
 * Pick the single best market to surface, or null.
 * state: { muted: string[], shown: {[marketId]: ts}, snoozeUntil: ts, lastShownAt: ts, today: {date, n} }
 * opts:  { context, sensitivity, cooldownMs, dailyCap, now }
 */
export function recommend(profile, markets, state = {}, opts = {}) {
  const now = opts.now ?? Date.now();
  const threshold = opts.threshold ?? SENSITIVITY[opts.sensitivity || "medium"] ?? 0.42;
  const cooldown = opts.cooldownMs ?? 4 * 60 * 1000;
  const cap = opts.dailyCap ?? 12;
  if ((profile.events || 0) < (opts.minEvents ?? 3)) return null;
  if (state.snoozeUntil && now < state.snoozeUntil) return null;
  if (state.lastShownAt && now - state.lastShownAt < cooldown) return null;
  const day = new Date(now).toISOString().slice(0, 10);
  if (state.today?.date === day && state.today.n >= cap) return null;

  const muted = new Set(state.muted || []);
  let best = null;
  for (const m of markets) {
    if (m.status && m.status !== "active") continue;
    // Sides of one event ("Bills vs. Patriots — Bills" / "— Patriots") share a url.
    if ([m.id, m.url].some((k) => k && state.shown?.[k] && now - state.shown[k] < 24 * 3600 * 1000)) continue;
    const r = score(profile, m, { context: opts.context, now });
    if (!r.topic || muted.has(r.topic)) continue;
    if (r.score < threshold) continue;
    if (!best || r.score > best.score) best = { market: m, ...r };
  }
  return best;
}

// For repeat picks a topic counts as an interest if the user engaged with it,
// or it holds this share of their strongest topic. A post read in passing doesn't.
const MAIN_SHARE = 0.25;
const engaged = (profile, id) => Object.values(profile.counts?.[id] || {}).some((n) => n > 0);

const DAY_MS = 24 * 3600 * 1000;
const LOG_SIZE = 30;

/**
 * For an explicit "show me one": when recommend() has nothing new, rotate
 * through the user's topics (and the post on screen) in proportion to their
 * weight, so a topic liked once comes up far less than the main one. Within a
 * topic, least recently shown first. Null if no open market fits.
 */
export function pickAgain(profile, markets, state = {}, { context = "", now = Date.now() } = {}) {
  const top = Math.max(0, ...Object.values(profile.topics || {}));
  const weight = {};
  for (const [id, v] of Object.entries(profile.topics || {})) {
    if (top > 0 && (engaged(profile, id) || v / top >= MAIN_SHARE)) weight[id] = v / top;
  }
  for (const [id, v] of Object.entries(context ? classify(context) : {})) if (v >= 1) weight[id] = 1;
  const muted = new Set(state.muted || []);
  const byTopic = {};
  for (const m of markets) {
    if (m.status && m.status !== "active") continue;
    const r = score(profile, m, { context, now });
    if (!r.topic || !weight[r.topic] || muted.has(r.topic)) continue;
    if ((enrich(m)._topics[r.topic] || 0) < 0.5) continue;
    const seen = Math.max(state.shown?.[m.id] || 0, state.shown?.[m.url] || 0);
    const b = byTopic[r.topic];
    if (!b || seen < b.seen || (seen === b.seen && r.score > b.score)) byTopic[r.topic] = { market: m, ...r, seen };
  }
  const recent = {};
  for (const [id, at] of state.log || []) if (now - at < DAY_MS) recent[id] = (recent[id] || 0) + 1;
  const due = (id) => ((recent[id] || 0) + 1) / weight[id];
  const id = Object.keys(byTopic).sort((a, b) => due(a) - due(b) || weight[b] - weight[a])[0];
  if (!id) return null;
  const { seen, ...rec } = byTopic[id];
  return rec;
}

// Crypto in general, without naming a chain: "digital assets", "stablecoin bill".
const CRYPTO_WORDS = ["crypto", "cryptos", "cryptocurrency", "cryptocurrencies", "digital asset", "digital assets", "stablecoin", "stablecoins", "tokenized", "tokenised", "tokenization", "tokenisation", "onchain", "on chain", "blockchain", "defi", "web3", "altcoin", "altcoins", "crypto etf", "crypto market"];
export function aboutCrypto(text) {
  const norm = ` ${normalize(text)} `;
  return CRYPTO_WORDS.some((w) => norm.includes(` ${w} `));
}

// Words too broad to name one market: topic names and title boilerplate.
const BROAD = new Set(["solana", "sol", "bitcoin", "btc", "ethereum", "eth", "crypto", "nba", "nfl", "ai", "election", "president", "presidential", "champion", "winner", "nominee", "vs", "draw"]);
const RARE = 4;
const NAMED_REPEAT_MS = 10 * 60_000;

/**
 * Markets that name what the post names: a team, a person, a company. A word
 * counts only if at most RARE events use it; one match is enough only when the
 * market is on the post's topic. Best matches first.
 */
export function namedIn(markets, context, postTopics = []) {
  const said = new Set(tokenize(context));
  if (!said.size) return [];
  const words = markets.map((m) => new Set(tokenize(`${m.title} ${m.subtitle || ""}`).filter((t) => t.length >= 3 && !BROAD.has(t) && !/^\$?\d/.test(t))));
  const events = new Map();
  markets.forEach((m, i) => {
    for (const t of words[i]) (events.get(t) || events.set(t, new Set()).get(t)).add(m.url || m.id);
  });
  const out = [];
  markets.forEach((m, i) => {
    const hits = [...words[i]].filter((t) => said.has(t) && events.get(t).size <= RARE);
    if (!hits.length) return;
    const onTopic = postTopics.some((id) => (enrich(m)._topics[id] || 0) >= 0.5);
    if (hits.length === 1 && !onTopic) return;
    // Sides of one event ("Heat vs Pacers — Heat"): prefer the side the post names.
    const side = tokenize(String(m.title).split(" — ")[1] || "").filter((t) => said.has(t)).length;
    out.push({ market: m, hits: hits.length, side });
  });
  return out.sort((a, b) => b.hits - a.hits || b.side - a.side || (a.market.closeTime || Infinity) - (b.market.closeTime || Infinity));
}

/**
 * "Show a market now": a market the post names first, then markets about the
 * post's topic, then the user's topics; new markets before repeats. Null if
 * nothing fits.
 */
export function pickForced(profile, markets, state = {}, { context = "", now = Date.now() } = {}) {
  const opts = { context, now, sensitivity: "high", cooldownMs: 0, dailyCap: Infinity, minEvents: 0 };
  const fresh = { ...state, snoozeUntil: 0, lastShownAt: 0 };
  const muted = new Set(state.muted || []);
  const named = context ? namedIn(markets, context, Object.keys(classify(context))) : [];
  if (named.length) {
    const seen = (m) => Math.max(state.shown?.[m.id] || 0, state.shown?.[m.url] || 0);
    const pick = named
      .map((n) => ({ ...n, r: score(profile, n.market, { context, now }), seen: seen(n.market) }))
      .filter((n) => !muted.has(n.r.topic))
      .sort((a, b) => a.seen - b.seen)[0];
    // Once every named market was just shown, the next press moves on to the
    // post's topic instead of repeating the same card.
    if (pick && now - pick.seen > NAMED_REPEAT_MS) {
      const label = TOPIC_BY_ID[pick.r.topic]?.label;
      return { market: pick.market, ...pick.r, reason: label ? `Matches the ${label} post you're looking at` : "Matches the post you're looking at" };
    }
  }
  const post = Object.entries(context ? classify(context) : {})
    .filter(([, v]) => v >= 1)
    .map(([id]) => id);
  if (post.length) {
    const about = markets.filter((m) => post.some((id) => (enrich(m)._topics[id] || 0) >= 0.5));
    const r = recommend(profile, about, fresh, opts) || pickAgain(profile, about, state, { context, now });
    if (r) return r;
  }
  if (!post.length && aboutCrypto(context)) {
    const chains = TOPICS.filter((t) => t.category === "crypto").map((t) => t.id);
    const about = markets.filter((m) => chains.some((id) => (enrich(m)._topics[id] || 0) >= 0.5));
    const r =
      recommend(profile, about, fresh, { ...opts, threshold: 0 }) ||
      pickAgain(profile, about, state, { now }) ||
      pickAgain(profile, about, state, { context: chains.map((id) => TOPIC_BY_ID[id].label).join(" "), now });
    if (r) return { ...r, reason: "Matches the crypto post you're looking at" };
  }
  const label = TOPICS.find((t) => t.id === post[0])?.label;
  // Nothing on the post's topic (crypto rounds roll over on the hour): a
  // neighbour in the same category beats an unrelated interest.
  const cats = new Set(post.map((id) => TOPIC_BY_ID[id]?.category));
  const kin = TOPICS.filter((t) => cats.has(t.category) && !post.includes(t.id)).map((t) => t.id);
  if (kin.length) {
    const near = markets.filter((m) => kin.some((id) => (enrich(m)._topics[id] || 0) >= 0.5));
    const kinCtx = kin.map((id) => TOPIC_BY_ID[id].label).join(" ");
    const r = recommend(profile, near, fresh, { ...opts, threshold: 0 }) || pickAgain(profile, near, state, { context: kinCtx, now });
    if (r) return { ...r, reason: `No ${label} market open right now · showing ${TOPIC_BY_ID[r.topic]?.label || "a related"} market` };
  }
  const r = recommend(profile, markets, fresh, opts) || pickAgain(profile, markets, state, { context, now });
  return r && label ? { ...r, reason: `No ${label} market open right now` } : r;
}

/** market: a market object, or a market id. topic: the topic it was shown for. */
export function markShown(state, market, now = Date.now(), topic = null) {
  const keys = typeof market === "string" ? [market] : [market.id, market.url].filter(Boolean);
  const day = new Date(now).toISOString().slice(0, 10);
  const today = state.today?.date === day ? { date: day, n: state.today.n + 1 } : { date: day, n: 1 };
  const shown = Object.fromEntries(
    Object.entries({ ...(state.shown || {}), ...Object.fromEntries(keys.map((k) => [k, now])) }).filter(([, t]) => now - t < 48 * 3600 * 1000),
  );
  const log = [...(state.log || []), ...(topic ? [[topic, now]] : [])].filter(([, t]) => now - t < DAY_MS).slice(-LOG_SIZE);
  return { ...state, shown, today, log, lastShownAt: now };
}

export function withUtm(url, campaign = "recommendation", medium = "extension") {
  try {
    const u = new URL(url);
    u.searchParams.set("utm_source", "vord");
    u.searchParams.set("utm_medium", medium);
    u.searchParams.set("utm_campaign", campaign);
    return u.toString();
  } catch {
    return url;
  }
}

export function fmtPct(p) {
  if (p == null || Number.isNaN(p)) return "—";
  const v = Math.round(p * 100);
  return v <= 0 ? "<1%" : v >= 100 ? ">99%" : `${v}%`;
}

export function fmtUsd(n) {
  if (!n) return "$0";
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return `$${Math.round(n)}`;
}

export function fmtCloses(ts, now = Date.now()) {
  if (!ts) return "";
  const h = (ts - now) / 3.6e6;
  if (h < 0) return "closed";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m left`;
  if (h < 48) return `${Math.round(h)}h left`;
  return `${Math.round(h / 24)}d left`;
}
