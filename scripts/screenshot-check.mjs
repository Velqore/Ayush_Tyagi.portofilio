// Round 8 CI screenshot check: desktop + phone first-paint captures of the
// built site. Uses system Chrome headless (preinstalled on GitHub runners);
// skips gracefully where no Chrome exists so local runs never fail on it.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.resolve("dist");
if (!fs.existsSync(root)) { console.log("screenshot-check: no dist/, skipping"); process.exit(0); }
const chrome = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
  .find((c) => spawnSync("which", [c]).status === 0);
if (!chrome) { console.log("screenshot-check: no Chrome found, skipping"); process.exit(0); }

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".xml": "text/xml", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;
fs.mkdirSync("screenshots-ci", { recursive: true });
let failed = false;
for (const [name, size] of [["desktop", "1440,900"], ["phone", "390,844"]]) {
  const out = `screenshots-ci/${name}.png`;
  const r = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--window-size=${size}`,
    "--virtual-time-budget=15000", `--screenshot=${out}`, `http://127.0.0.1:${port}/`], { timeout: 60000 });
  const ok = fs.existsSync(out) && fs.statSync(out).size > 10000;
  console.log(`screenshot-check ${name}: ${ok ? "ok" : "FAILED"} (${fs.existsSync(out) ? fs.statSync(out).size : 0} bytes)`);
  if (!ok) failed = true;
}
server.close();
process.exit(failed ? 1 : 0);
