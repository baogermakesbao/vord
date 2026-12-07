import { emptyProfile, record, recommend, markShown, topTopics, enrich, withUtm, decay } from "./lib/engine.js";
import { snapshotMarkets } from "./lib/catalog.js";
import { FEED_URL } from "./config.js";
import { VENUES, venueOf, cleanMarkets, safeMarketUrl } from "./lib/venues.js";

const DEFAULT_SETTINGS = { enabled: true, sensitivity: "medium", cooldownMin: 4, dailyCap: 12 };
const ACTIONS = new Set(["like", "repost", "reply", "bookmark"]);
const SENSITIVITY = new Set(["low", "medium", "high"]);
const MAX_TEXT = 2000;
const MAX_FEED_BYTES = 8 * 1024 * 1024;
const FEED_TTL = 5 * 60 * 1000;

const get = (keys) => chrome.storage.local.get(keys);
const set = (obj) => chrome.storage.local.set(obj);

async function load() {
  const s = await get(["profile", "settings", "recState", "stats", "feed"]);
  return {
    profile: s.profile || emptyProfile(),
    settings: { ...DEFAULT_SETTINGS, ...(s.settings || {}) },
    recState: s.recState || {},
    stats: s.stats || { signals: 0, shown: 0, clicks: 0, since: Date.now() },
    feed: s.feed || null,
  };
}

async function refreshFeed(force = false) {
  const { feed } = await load();
  if (!force && feed && Date.now() - feed.fetchedAt < FEED_TTL) return feed;
  let next;
  try {
    const r = await fetch(`${FEED_URL}/api/markets`, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(String(r.status));
    const body = await r.text();
    if (body.length > MAX_FEED_BYTES) throw new Error("feed too large");
    const j = JSON.parse(body);
    const list = cleanMarkets(j.markets);
    if (!list.length) throw new Error("empty feed");
    next = {
      source: j.source === "live" ? "live" : "snapshot",
      venue: VENUES[j.venue] ? j.venue : "jupiter",
      markets: list,
      fetchedAt: Date.now(),
    };
  } catch {
    next = { source: "offline", venue: "jupiter", markets: cleanMarkets(snapshotMarkets()), fetchedAt: Date.now() };
  }
  await set({ feed: next });
  return next;
}

async function markets() {
  const feed = await refreshFeed();
  return feed.markets.map(enrich);
}

function cardPayload(rec, source) {
  const m = rec.market;
  return {
    id: m.id,
    title: m.title,
    yes: m.yes,
    volume: m.volume,
    closeTime: m.closeTime,
    category: m.category,
    topic: rec.topic,
    reason: rec.reason,
    score: rec.score,
    source,
    venue: venueOf(m).name,
    url: safeMarketUrl(withUtm(m.url, rec.topic || "recommendation"), m.venue) || venueOf(m).home,
  };
}

const text = (s) => (typeof s === "string" ? s.slice(0, MAX_TEXT) : "");

function cleanSettings(s = {}) {
  const out = {};
  if (typeof s.enabled === "boolean") out.enabled = s.enabled;
  if (SENSITIVITY.has(s.sensitivity)) out.sensitivity = s.sensitivity;
  return out;
}

async function maybeRecommend({ context = "", force = false } = {}) {
  const st = await load();
  if (!st.settings.enabled && !force) return null;
  const list = await markets();
  const opts = {
    context,
    sensitivity: force ? "high" : st.settings.sensitivity,
    cooldownMs: force ? 0 : st.settings.cooldownMin * 60 * 1000,
    dailyCap: force ? Infinity : st.settings.dailyCap,
    minEvents: force ? 0 : 3,
  };
  const state = force ? { ...st.recState, snoozeUntil: 0, lastShownAt: 0 } : st.recState;
  let rec = recommend(st.profile, list, state, opts);
  if (!rec && force) rec = recommend(st.profile, list, { muted: st.recState.muted, shown: st.recState.shown }, { ...opts, threshold: 0 });
  if (!rec && force && list.length) {
    const recent = st.recState.shown || {};
    const top = [...list].sort((a, b) => (recent[a.id] || 0) - (recent[b.id] || 0) || (b.volume || 0) - (a.volume || 0))[0];
    rec = { market: top, topic: Object.keys(top._topics)[0] || null, reason: "Most traded right now", score: 0 };
  }
  if (!rec) return null;
  const shown = markShown(st.recState, rec.market);
  // A pick the user asked for shouldn't push back the next automatic one.
  if (force) shown.lastShownAt = st.recState.lastShownAt || 0;
  await set({
    recState: shown,
    stats: { ...st.stats, shown: st.stats.shown + 1 },
  });
  return cardPayload(rec, st.feed?.source || "snapshot");
}

async function handle(msg) {
  switch (msg.type) {
    case "engage": {
      const st = await load();
      if (!st.settings.enabled || !ACTIONS.has(msg.action) || !text(msg.text)) return { ok: true };
      const { profile } = record(st.profile, { action: msg.action, text: text(msg.text) });
      await set({ profile, stats: { ...st.stats, signals: st.stats.signals + 1 } });
      return { card: await maybeRecommend({ context: text(msg.text) }) };
    }
    case "view": {
      const st = await load();
      if (!st.settings.enabled || !text(msg.text)) return { ok: true };
      const { profile } = record(st.profile, { action: "dwell", text: text(msg.text) });
      await set({ profile });
      return { card: await maybeRecommend({ context: text(msg.text) }) };
    }
    case "click": {
      const st = await load();
      await set({ stats: { ...st.stats, clicks: st.stats.clicks + 1 } });
      return { ok: true };
    }
    case "snooze": {
      const st = await load();
      await set({ recState: { ...st.recState, snoozeUntil: Date.now() + 60 * 60 * 1000 } });
      return { ok: true };
    }
    case "mute": {
      if (typeof msg.topic !== "string" || msg.topic.length > 32) return { ok: false };
      const st = await load();
      const muted = [...new Set([...(st.recState.muted || []), msg.topic])].filter(Boolean);
      await set({ recState: { ...st.recState, muted } });
      return { ok: true };
    }
    case "unmute": {
      const st = await load();
      await set({ recState: { ...st.recState, muted: (st.recState.muted || []).filter((t) => t !== msg.topic) } });
      return { ok: true };
    }
    case "state": {
      const st = await load();
      const feed = await refreshFeed();
      const profile = decay(st.profile);
      return {
        settings: st.settings,
        stats: st.stats,
        topics: topTopics(profile, 8),
        events: profile.events,
        muted: st.recState.muted || [],
        feed: { source: feed.source, venue: (VENUES[feed.venue] || VENUES.jupiter).name, count: feed.markets.length, fetchedAt: feed.fetchedAt, url: FEED_URL },
      };
    }
    case "settings": {
      const st = await load();
      await set({ settings: { ...st.settings, ...cleanSettings(msg.settings) } });
      return { ok: true };
    }
    case "clear": {
      await chrome.storage.local.remove(["profile", "recState", "stats"]);
      return { ok: true };
    }
    case "refresh":
      return { feed: await refreshFeed(true) };
    case "pickNow": {
      const card = await maybeRecommend({ force: true });
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true, url: X_TABS });
      if (!tab?.id || !card || !(await ensureInjected(tab.id))) return { delivered: false, onX: !!tab, card };
      const r = await chrome.tabs.sendMessage(tab.id, { type: "show", card }).catch(() => null);
      return { delivered: !!r?.ok, onX: true, card };
    }
  }
  return { error: "unknown message" };
}

// A compromised X renderer can send anything over the content script's
// channel, so X tabs get a fixed set of message types; settings, data wipes
// and picks are reserved for the extension's own pages.
const FROM_CONTENT = new Set(["engage", "view", "click", "snooze", "mute"]);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const ownPage = sender.id === chrome.runtime.id && sender.url?.startsWith(chrome.runtime.getURL(""));
  const fromX = sender.id === chrome.runtime.id && sender.tab && /^https:\/\/(x|twitter)\.com\//.test(sender.url || "");
  if (!msg || typeof msg.type !== "string" || !(ownPage || (fromX && FROM_CONTENT.has(msg.type)))) {
    reply({ error: "forbidden" });
    return false;
  }
  handle(msg).then(reply, () => reply({ error: "failed" }));
  return true;
});

const X_TABS = ["https://x.com/*", "https://twitter.com/*"];

// Chrome only runs content scripts in pages loaded after install, so X tabs
// that were already open get the script injected by hand.
async function ensureInjected(tabId) {
  const alive = await chrome.tabs.sendMessage(tabId, { type: "ping" }).catch(() => null);
  if (alive?.ok) return true;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content/style.js", "content/content.js"] });
    return true;
  } catch {
    return false;
  }
}

async function injectOpenTabs() {
  const tabs = await chrome.tabs.query({ url: X_TABS });
  await Promise.all(tabs.map((t) => t.id && !t.discarded && ensureInjected(t.id)));
}

chrome.runtime.onStartup.addListener(injectOpenTabs);

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  chrome.alarms.create("feed", { periodInMinutes: 5 });
  await injectOpenTabs();
  await refreshFeed(true);
  if (reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("popup/popup.html?welcome=1") });
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "feed") refreshFeed(true);
});
