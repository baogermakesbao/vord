var VORD_MARK = `<svg viewBox="50 102 300 194" width="18" height="12" aria-hidden="true"><defs><linearGradient id="vordg" x1="56" y1="108" x2="344" y2="290" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs><path d="M82 108H344L318 154H56Z M126 176H300L274 222H100Z M170 244H256L230 290H144Z" fill="url(#vordg)" stroke="url(#vordg)" stroke-width="8" stroke-linejoin="round"/></svg>`;

var VORD_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.dot { position: absolute; right: 4px; bottom: 4px; width: 8px; height: 8px; border-radius: 50%; background: #14F195; opacity: 0; pointer-events: none; }
.dot.on { animation: blink 1.2s ease; }
@keyframes blink { 0%, 100% { opacity: 0; } 15%, 60% { opacity: 1; } }
.card {
  --bg: #0d0b12; --bg2: #16131c; --bg3: #211c29; --fg: #f4f2f8; --fg2: #9e98ab; --fg3: #625c6e; --line: rgba(255,255,255,.07);
  --green: #14f195; --red: #ff5c7a; --purple: #9945ff; --spring: cubic-bezier(.2,1.2,.3,1);
  width: 340px; padding: 14px; border-radius: 16px; border: 1px solid var(--line);
  font: 14px/1.35 -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, "Segoe UI", Roboto, sans-serif;
  color: var(--fg); background: var(--bg);
  box-shadow: 0 24px 60px -16px rgba(0,0,0,.6), 0 0 0 1px rgba(0,0,0,.3);
  opacity: 0; transform: translateY(12px); transition: opacity .25s ease, transform .45s var(--spring);
  -webkit-font-smoothing: antialiased;
}
.card.in { opacity: 1; transform: none; }
.card.out { opacity: 0; transform: translateY(8px); transition-duration: .2s; }

header { display: flex; align-items: center; gap: 6px; margin-bottom: 12px; font-size: 12px; color: var(--fg2); }
header .mark { display: inline-flex; color: var(--fg); }
header b { color: var(--fg); font-weight: 650; }
.tag { padding: 2px 7px; border-radius: 6px; background: var(--bg3); color: var(--fg2); font-weight: 500; }
.x { margin-left: auto; width: 24px; height: 24px; margin-right: -4px; display: grid; place-items: center; border: 0; border-radius: 6px; background: none; color: var(--fg3); cursor: pointer; transition: background .15s, color .15s; }
.x:hover { background: var(--bg3); color: var(--fg); }
.x svg { width: 14px; height: 14px; fill: currentColor; }

.head { display: grid; grid-template-columns: 1fr auto; gap: 14px; align-items: start; }
h3 { margin: 0; font-size: 15px; line-height: 1.3; font-weight: 650; letter-spacing: -.005em; }
.meta { display: flex; align-items: center; gap: 6px; margin-top: 6px; color: var(--fg3); font-size: 12px; font-variant-numeric: tabular-nums; }
.live { width: 6px; height: 6px; border-radius: 50%; background: var(--green); animation: live 1.6s ease-out infinite; }
@keyframes live { 0% { box-shadow: 0 0 0 0 rgba(20,241,149,.55); } 80%, 100% { box-shadow: 0 0 0 6px rgba(20,241,149,0); } }

/* Probability gauge, Polymarket-style: a half ring that sweeps to the Yes price. */
.gauge { position: relative; width: 64px; height: 40px; flex: none; }
.gauge svg { display: block; width: 64px; height: 36px; overflow: visible; }
.gauge .trk { stroke: var(--bg3); }
.gauge .val { stroke: var(--gc); stroke-dasharray: 100 100; stroke-dashoffset: 100; transition: stroke-dashoffset 1s var(--spring) .15s; }
.card.in .gauge .val { stroke-dashoffset: calc(100 - var(--v)); }
.gauge b { position: absolute; left: 0; right: 0; top: 15px; text-align: center; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.gauge small { position: absolute; left: 0; right: 0; top: 32px; text-align: center; font-size: 10px; color: var(--fg3); }

.trade { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.buy {
  position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 6px; height: 38px; border-radius: 10px;
  text-decoration: none; font-weight: 650; font-size: 14px; font-variant-numeric: tabular-nums;
  color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent);
  transition: background .2s, color .2s, transform .2s var(--spring);
}
.buy::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, rgba(255,255,255,.28) 50%, transparent 65%); transform: translateX(-110%); }
.buy:hover { background: var(--c); color: #0d0b12; }
.buy:hover::after { transform: translateX(110%); transition: transform .6s ease; }
.buy:active { transform: scale(.97); }
.buy span { font-weight: 500; opacity: .85; }
.yes { --c: var(--green); }
.no { --c: var(--red); }

.why { display: flex; align-items: center; gap: 6px; margin: 12px 0 0; font-size: 12px; color: var(--fg2); }
.why svg { width: 12px; height: 12px; flex: none; fill: var(--purple); }
footer { display: flex; align-items: center; gap: 2px; margin: 10px -6px -4px; padding-top: 8px; border-top: 1px solid var(--line); }
footer button, footer a { height: 28px; padding: 0 8px; border: 0; border-radius: 7px; background: none; color: var(--fg2); font: inherit; font-size: 12px; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; cursor: pointer; transition: background .15s, color .15s; }
footer button:hover, footer a:hover { background: var(--bg3); color: var(--fg); }
footer a { margin-left: auto; color: var(--fg); font-weight: 600; }
footer a span { display: inline-block; transition: transform .25s var(--spring); }
footer a:hover span { transform: translate(2px,-2px); }
@media (prefers-reduced-motion: reduce) { .card, .card * { transition: none !important; animation: none !important; } .dot.on { animation: none; } }
`;
