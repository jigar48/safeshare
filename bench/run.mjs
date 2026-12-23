// Opens every test picture in the real built app, one by one, and keeps the boxes it draws.
//   node bench/run.mjs tune|final [--pages 3] [--only text]     --pages runs several at once, which makes the times useless
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { preview } from "vite";

const { values: opt, positionals: [set = "tune"] } = parseArgs({ allowPositionals: true, options: { pages: { type: "string", default: "1" }, only: { type: "string" }, every: { type: "string", default: "1" }, timing: { type: "string" } } });
const dir = new URL(`./sets/${set}/`, import.meta.url).pathname, out = new URL(`../.cache/found-${set}.json`, import.meta.url).pathname, pages = +opt.pages;
const all = JSON.parse(readFileSync(`${dir}answers.json`, "utf8")).filter((a, i) => (!opt.only || a.id.includes(opt.only)) && i % +opt.every === 0);
if (!existsSync(new URL("../dist/index.html", import.meta.url))) throw new Error("Run npm run build first.");
const server = await preview({ preview: { port: 4180 + (process.pid % 700), strictPort: true }, logLevel: "error" }), url = server.resolvedUrls.local[0];
const browser = await chromium.launch(), queue = [...all], results = {};

await Promise.all(Array.from({ length: Math.min(pages, all.length) }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript((threads) => {
    if (threads) Object.defineProperty(navigator, "hardwareConcurrency", { get: () => threads });
    // Listen in on the app's own worker, to keep the text it read for later study.
    const Real = Worker;
    window.Worker = class extends Real { constructor(...a) { super(...a); this.addEventListener("message", (e) => { if (e.data.type === "done") window.lastResult = e.data; }); } };
  }, pages > 1 ? 1 : 0);
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => crossOriginIsolated, null, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  for (let a = queue.shift(); a; a = queue.shift()) {
    await page.setInputFiles("#file", `${dir}${a.id}.jpg`);
    await page.waitForFunction(() => ["done", "failed"].includes(document.querySelector("#edit").dataset.state), null, { timeout: 120_000 });
    const r = await page.evaluate(() => ({ state: document.querySelector("#edit").dataset.state, ms: +document.querySelector("#edit").dataset.ms, found: [...document.querySelectorAll(".box")].map((b) => JSON.parse(b.dataset.box)), lines: window.lastResult?.lines, texts: window.lastResult?.found.map((f) => f.text) }));
    if (r.state !== "done") throw new Error(`${a.id}: the app reported a failure`);
    results[a.id] = r;
    await page.click("#again");
    await page.evaluate(() => { window.lastResult = undefined; });
  }
}));
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
mkdirSync(new URL("../.cache/", import.meta.url), { recursive: true });
const old = opt.only && existsSync(out) ? JSON.parse(readFileSync(out, "utf8")).results : {};
writeFileSync(out, JSON.stringify({ set, pages, cpu: cpus()[0].model, cores: cpus().length, results: { ...old, ...results } }));
console.log(`${Object.keys(results).length} pictures read`);
process.exit(0);
