const $ = (id) => document.getElementById(id);
const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, res));
const params = new URLSearchParams(location.search);
if (params.has("page") || params.has("welcome")) document.body.classList.add("page");
if (params.has("welcome")) $("welcome").hidden = false;

const SENS = ["low", "medium", "high"];
const LABEL = { sol: "Solana", btc: "Bitcoin", eth: "Ethereum", macro: "Macro", ai: "AI", nfl: "NFL", nba: "NBA", soccer: "Football", politics: "Politics", culture: "Culture", space: "Tech & Space" };

function toast(text) {
  $("toast").textContent = text;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($("toast").textContent = ""), 3200);
}

function setNum(el, n) {
  const next = Number(n || 0).toLocaleString("en-US");
  if (el.textContent === next) return;
  const first = !el.dataset.set;
  el.dataset.set = "1";
  el.textContent = next;
  if (first) return;
  el.classList.remove("bump");
  void el.offsetWidth;
  el.classList.add("bump");
}

async function render() {
  const s = await send({ type: "state" });
  if (!s || s.error) return;

  $("enabled").checked = s.settings.enabled;
  $("stateLabel").textContent = s.settings.enabled ? "On" : "Paused";
  $("stateLabel").classList.toggle("on", s.settings.enabled);
  $("eventsLabel").textContent = `${Math.floor(s.events)} signal${Math.floor(s.events) === 1 ? "" : "s"}`;

  const COLORS = ["#9945ff", "#14f195", "#00c2ff", "#e94bff"];
  const top = s.topics.slice(0, 4);
  const total = s.topics.reduce((n, t) => n + t.weight, 0) || 1;
  const rows = top.map((t, i) => ({ label: t.label, pct: (t.weight / total) * 100, color: COLORS[i] }));
  const rest = 100 - rows.reduce((n, r) => n + r.pct, 0);
  if (s.topics.length > top.length && rest >= 1) rows.push({ label: "Other", pct: rest, color: "#3a3345" });
  // Largest-remainder rounding so the legend always adds up to exactly 100%.
  const floors = rows.map((r) => Math.floor(r.pct));
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  rows.map((r, i) => [r.pct - floors[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { floors[i]++; left--; } });
  rows.forEach((r, i) => (r.whole = floors[i]));
  const alloc = $("alloc");
  alloc.hidden = !rows.length;
  alloc.innerHTML = rows.map((r, i) => `<span style="flex:${r.pct.toFixed(2)} 1 0;background:${r.color};--i:${i}"></span>`).join("");
  const list = $("topics");
  list.innerHTML = "";
  for (const r of rows) {
    const li = document.createElement("li");
    li.innerHTML = `<i style="background:${r.color}"></i><span class="n"></span><span class="p">${r.whole}%</span>`;
    li.querySelector(".n").textContent = r.label;
    list.appendChild(li);
  }
  $("empty").hidden = s.topics.length > 0;
  const need = 3;
  const have = Math.min(need, Math.floor(s.events));
  $("warm").hidden = s.stats.shown > 0 || have >= need;
  $("ticks").querySelectorAll("i").forEach((t, i) => t.classList.toggle("on", i < have));
  $("warmText").textContent = `${have} of ${need} likes to your first market`;

  setNum($("sSignals"), s.stats.signals);
  setNum($("sShown"), s.stats.shown);
  setNum($("sClicks"), s.stats.clicks);

  const idx = SENS.indexOf(s.settings.sensitivity);
  document.querySelectorAll("#sens button").forEach((b, i) => b.setAttribute("aria-checked", String(i === idx)));
  document.querySelector(".seg-ind").style.transform = `translateX(${idx * 100}%)`;

  $("mutedWrap").hidden = !s.muted.length;
  $("muted").innerHTML = "";
  for (const id of s.muted) {
    const b = document.createElement("button");
    b.textContent = `${LABEL[id] || id} ×`;
    b.title = "Unmute";
    b.onclick = async () => { await send({ type: "unmute", topic: id }); render(); };
    $("muted").appendChild(b);
  }

  const feed = $("feed");
  feed.className = `feed ${s.feed.source === "live" ? "live" : ""}`;
  feed.lastChild.textContent = `${s.feed.source === "live" ? "Live" : s.feed.source === "offline" ? "Offline" : "Snapshot"} · ${s.feed.venue || "Jupiter"} · ${s.feed.count} markets · v${chrome.runtime.getManifest().version}`;
}

$("enabled").addEventListener("change", async (e) => {
  await send({ type: "settings", settings: { enabled: e.target.checked } });
  render();
});

document.querySelectorAll("#sens button").forEach((b) =>
  b.addEventListener("click", async () => {
    await send({ type: "settings", settings: { sensitivity: b.dataset.v } });
    render();
  }),
);

$("pick").addEventListener("click", async () => {
  $("pick").classList.add("busy");
  const r = await send({ type: "pickNow" });
  $("pick").classList.remove("busy");
  if (r?.delivered) {
    toast("Shown on the X tab");
    setTimeout(() => window.close(), 900);
  } else if (r?.card && r.onX) {
    toast("Reload the X tab, then try again");
  } else if (r?.card) {
    toast("Markets appear on X. Opening it…");
    setTimeout(() => chrome.tabs.create({ url: "https://x.com/home" }), 800);
  } else toast("Markets are still loading. Try again shortly.");
  render();
});

$("clear").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (b.dataset.armed !== "1") {
    b.dataset.armed = "1";
    b.textContent = "Click again to confirm";
    setTimeout(() => { b.dataset.armed = ""; b.textContent = "Clear data"; }, 2500);
    return;
  }
  await send({ type: "clear" });
  b.dataset.armed = "";
  b.textContent = "Cleared";
  render();
});

render();
