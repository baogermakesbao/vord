// Prepares extension/ for "Load unpacked" and packs dist/vord-extension.zip.
// FEED_URL decides where the extension reads markets from (default: https://vord.markets).
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ext = join(root, "extension");
const feed = (process.argv[2] || process.env.FEED_URL || "https://vord.markets").replace(/\/$/, "");
const feedUrl = new URL(feed);
if (feedUrl.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(feedUrl.hostname)) {
  throw new Error(`feed must be https (or http on localhost): ${feed}`);
}

mkdirSync(join(ext, "lib"), { recursive: true });
copyFileSync(join(root, "lib/engine.js"), join(ext, "lib/engine.js"));
copyFileSync(join(root, "lib/venues.js"), join(ext, "lib/venues.js"));
// Service workers can't import JSON modules, so the offline snapshot is inlined.
const catalog = readFileSync(join(root, "lib/catalog.js"), "utf8").replace(
  /^import SNAPSHOT from "\.\/snapshot\.json"(?: with \{ type: "json" \})?;$/m,
  `const SNAPSHOT = ${readFileSync(join(root, "lib/snapshot.json"), "utf8").trim()};`,
);
if (catalog.includes('snapshot.json"')) throw new Error("catalog.js import not inlined");
writeFileSync(join(ext, "lib/catalog.js"), catalog);
writeFileSync(join(ext, "config.js"), `export const FEED_URL = ${JSON.stringify(feed)};\n`);

const manifestPath = join(ext, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.host_permissions = [...new Set(["https://x.com/*", "https://twitter.com/*", `${new URL(feed).origin}/*`])];
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

const zip = join(root, "dist/vord-extension.zip");
mkdirSync(dirname(zip), { recursive: true });
if (existsSync(zip)) rmSync(zip);
try {
  execFileSync("zip", ["-qr", zip, ".", "-x", "*.DS_Store"], { cwd: ext });
  console.log(`extension ready → feed ${feed}\n  load unpacked: ${ext}\n  zip: ${zip}`);
} catch {
  console.log(`extension ready → feed ${feed}\n  load unpacked: ${ext}\n  (zip not installed, skipped dist/vord-extension.zip)`);
}
