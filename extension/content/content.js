(() => {
  // After an extension reload the old copy stays in the page but can no longer
  // reach the extension; let the new copy take over in that case.
  if (window.__vordAlive?.()) return;
  window.__vordAlive = () => {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  };
  document.getElementById("vord-root")?.remove();

  const send = (msg) =>
    new Promise((res) => {
      try {
        chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError ? null : r));
      } catch {
        res(null);
      }
    });

  // ---------- reading tweets ----------
  const tweetOf = (el) => el?.closest?.('article[data-testid="tweet"], article[role="article"]');
  const textOf = (article) => {
    if (!article) return "";
    const body = [...article.querySelectorAll('[data-testid="tweetText"]')].map((n) => n.innerText).join(" \n ");
    const who = article.querySelector('[data-testid="User-Name"]')?.innerText || "";
    const card = article.querySelector('[data-testid="card.wrapper"]')?.innerText || "";
    const alt = [...article.querySelectorAll("img[alt]")].map((i) => i.alt).filter((a) => a && a !== "Image").join(" ");
    const via = article.querySelector('[data-testid="socialContext"]')?.innerText || "";
    return [body, card, alt, who.split("\n").slice(0, 2).join(" "), via].join(" ").slice(0, 1200).trim();
  };

  let pendingRepost = null;
  let pendingReply = null;

  const engage = async (action, text) => {
    if (!text) return;
    pulse();
    const r = await send({ type: "engage", action, text });
    if (r?.card) show(r.card);
  };

  document.addEventListener(
    "click",
    (e) => {
      // Clicks often land on inner nodes with their own test ids (the count, the
      // icon wrapper), so look for the action button itself.
      const btn = e.target.closest?.(
        '[data-testid="like"], [data-testid="bookmark"], [data-testid="retweet"], [data-testid="retweetConfirm"], [data-testid="reply"], [data-testid="tweetButton"], [data-testid="tweetButtonInline"]',
      );
      if (!btn) return;
      const id = btn.getAttribute("data-testid");
      const article = tweetOf(btn);
      if (id === "like") engage("like", textOf(article));
      else if (id === "bookmark") engage("bookmark", textOf(article));
      else if (id === "retweet") pendingRepost = { text: textOf(article), at: Date.now() };
      else if (id === "retweetConfirm" && pendingRepost && Date.now() - pendingRepost.at < 60_000) {
        engage("repost", pendingRepost.text);
        pendingRepost = null;
      } else if (id === "reply") pendingReply = { text: textOf(article), at: Date.now() };
      else if (id === "tweetButton" || id === "tweetButtonInline") {
        const composed = document.querySelector('[data-testid="tweetTextarea_0"]')?.innerText || "";
        let base = pendingReply && Date.now() - pendingReply.at < 10 * 60_000 ? pendingReply.text : "";
        if (!base && id === "tweetButtonInline" && /\/status\//.test(location.pathname)) {
          base = textOf(document.querySelector('article[data-testid="tweet"]'));
        }
        if (base) engage("reply", `${base} ${composed}`);
        pendingReply = null;
      }
    },
    true,
  );

  // The post the user is looking at: the one open on a /status/ page, else the
  // most visible post near the middle of the screen.
  const onScreen = () => {
    const posts = [...document.querySelectorAll('article[data-testid="tweet"]')];
    if (/\/status\//.test(location.pathname) && posts[0]) {
      const r = posts[0].getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) return posts[0];
    }
    let best = null;
    let bestArea = 0;
    for (const a of posts) {
      const r = a.getBoundingClientRect();
      const visible = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (visible > bestArea) {
        bestArea = visible;
        best = a;
      }
    }
    return best;
  };

  // ---------- dwell: what you actually stop to read ----------
  const seen = new WeakSet();
  const timers = new WeakMap();
  let lastView = 0;
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        const a = en.target;
        if (en.isIntersecting && en.intersectionRatio >= 0.6) {
          if (seen.has(a) || timers.has(a)) continue;
          timers.set(
            a,
            setTimeout(async () => {
              timers.delete(a);
              seen.add(a);
              if (Date.now() - lastView < 4000) return;
              lastView = Date.now();
              const r = await send({ type: "view", text: textOf(a) });
              if (r?.card) show(r.card);
            }, 2600),
          );
        } else if (timers.has(a)) {
          clearTimeout(timers.get(a));
          timers.delete(a);
        }
      }
    },
    { threshold: [0, 0.6, 1] },
  );
  const scan = () => document.querySelectorAll('article[data-testid="tweet"]').forEach((a) => io.observe(a));
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();

  // ---------- the card ----------
  const host = document.createElement("div");
  host.id = "vord-root";
  host.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483646;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>${VORD_CSS}</style><div class="dot" aria-hidden="true"></div><div class="slot"></div>`;
  const slot = root.querySelector(".slot");
  const dot = root.querySelector(".dot");
  const mount = () => document.body && !host.isConnected && document.body.appendChild(host);
  mount();
  new MutationObserver(mount).observe(document.documentElement, { childList: true });

  function pulse() {
    if (slot.firstElementChild) return;
    dot.classList.remove("on");
    void dot.offsetWidth;
    dot.classList.add("on");
  }

  const cents = (p) => (p == null ? null : Math.max(1, Math.min(99, Math.round(p * 100))));
  const usd = (n) => (!n ? "$0" : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`);
  const closes = (t) => {
    if (!t) return "";
    const h = (t - Date.now()) / 3.6e6;
    if (h < 1) return `Closes in ${Math.max(1, Math.round(h * 60))} min`;
    if (h < 24) return `Closes in ${Math.round(h)} h`;
    return `Closes ${new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}`;
  };
  const CLOSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.59 12 4.54 5.96l1.42-1.42L12 10.59l6.04-6.05 1.42 1.42L13.41 12l6.05 6.04-1.42 1.42L12 13.41l-6.04 6.05-1.42-1.42L10.59 12z"/></svg>`;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const LABEL = { sol: "Solana", btc: "Bitcoin", eth: "Ethereum", macro: "Macro", ai: "AI", nfl: "NFL", nba: "NBA", soccer: "Football", politics: "Politics", culture: "Culture", space: "Tech & Space" };

  const MARKET_URL = /^https:\/\/world\.xyz\/event\/[A-Za-z0-9_-]{1,128}(\?[^"'<>\s]{0,300})?$/;

  let hideTimer;
  function show(c) {
    if (!c || !MARKET_URL.test(String(c.url))) return;
    clearTimeout(hideTimer);
    const yes = cents(c.yes);
    const topic = LABEL[c.topic] || "Trending";
    const url = esc(c.url);
    const meta = [`${usd(c.volume)} vol`, closes(c.closeTime)].filter(Boolean).join(" · ");
    const soon = c.closeTime && c.closeTime - Date.now() < 3.6e6;
    slot.innerHTML = `
      <article class="card" role="dialog" aria-label="Market suggested by Vord">
        <header>
          <span class="mark">${VORD_MARK}</span><b>Vord</b><span class="tag">${esc(topic)}</span>
          <button class="x" data-act="close" aria-label="Dismiss">${CLOSE_ICON}</button>
        </header>
        <div class="head">
          <div>
            <h3>${esc(c.title)}</h3>
            <p class="meta">${soon ? '<i class="live" aria-hidden="true"></i>' : ""}${esc(meta)}</p>
          </div>
          ${
            yes == null
              ? ""
              : `<div class="gauge" style="--v:${Number(yes)};--gc:${yes >= 50 ? "var(--green)" : "var(--red)"}" aria-label="${yes}% chance">
            <svg viewBox="0 0 64 36" aria-hidden="true"><path class="trk" d="M5 32a27 27 0 0 1 54 0" fill="none" stroke-width="5" stroke-linecap="round" pathLength="100"/><path class="val" d="M5 32a27 27 0 0 1 54 0" fill="none" stroke-width="5" stroke-linecap="round" pathLength="100"/></svg>
            <b data-to="${yes}" data-unit="%">${yes}%</b><small>chance</small>
          </div>`
          }
        </div>
        ${
          yes == null
            ? ""
            : `<div class="trade">
          <a class="buy yes" data-act="go" href="${url}" target="_blank" rel="noopener">Buy Yes <span data-to="${yes}" data-unit="¢">0¢</span></a>
          <a class="buy no" data-act="go" href="${url}" target="_blank" rel="noopener">Buy No <span data-to="${100 - yes}" data-unit="¢">0¢</span></a>
        </div>`
        }
        <p class="why"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 9.8 6.2 14.5 8 9.8 9.8 8 14.5 6.2 9.8 1.5 8 6.2 6.2z"/></svg>${esc(c.reason)}</p>
        <footer>
          <button data-act="later">Not now</button>
          <button data-act="mute">Mute ${esc(topic)}</button>
          <a data-act="go" href="${url}" target="_blank" rel="noopener">Open on ${esc(c.venue || "World")} <span>↗</span></a>
        </footer>
      </article>`;
    const card = slot.firstElementChild;
    void card.offsetWidth;
    card.classList.add("in");
    const nums = card.querySelectorAll("[data-to]");
    const done = () => nums.forEach((n) => (n.textContent = `${n.dataset.to}${n.dataset.unit}`));
    done();
    if (document.visibilityState === "visible") {
      const t0 = performance.now() + 200;
      const tick = (t) => {
        const k = Math.max(0, Math.min(1, (t - t0) / 700));
        const e = 1 - Math.pow(1 - k, 3);
        nums.forEach((n) => (n.textContent = `${Math.round(Number(n.dataset.to) * e)}${n.dataset.unit}`));
        if (k < 1) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    }
    card.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    card.addEventListener("mouseleave", () => (hideTimer = setTimeout(hide, 9000)));
    card.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "go") send({ type: "click", id: c.id }).then(() => setTimeout(hide, 300));
      if (act === "close") hide();
      if (act === "later") send({ type: "snooze" }).then(hide);
      if (act === "mute") send({ type: "mute", topic: c.topic }).then(hide);
    });
    hideTimer = setTimeout(hide, 22000);
  }

  function hide() {
    const card = slot.firstElementChild;
    if (!card) return;
    card.classList.remove("in");
    card.classList.add("out");
    setTimeout(() => card.remove(), 420);
  }

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg?.type === "ping") reply({ ok: true });
    if (sender.id !== chrome.runtime.id) return;
    if (msg?.type === "show" && msg.card) {
      show(msg.card);
      reply({ ok: true });
    }
    // The whole post, not just its text: X's game and link cards name teams too.
    if (msg?.type === "context") {
      const a = onScreen();
      reply({ text: a ? `${textOf(a)}\n${a.innerText}`.slice(0, 2000) : "" });
    }
  });
})();
