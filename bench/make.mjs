// Draws the test documents in a browser, notes where every private detail is, then hands them to photo.py,
// which turns them into scans and photos.   node bench/make.mjs tune|final
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import { POOLS, random } from "./data.mjs";
import { SETS } from "./plan.mjs";

const here = new URL(".", import.meta.url).pathname, set = process.argv[2], raw = join(here, "../.cache", set), plan = SETS[set];
const { docs, plain } = await import(`./docs-${set}.mjs`);
const require = createRequire(import.meta.url);
prepareZXingModule({ overrides: { wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")).buffer }, fireImmediately: true });

const fonts = ["caveat", "courier-prime", "roboto-condensed", "merriweather", "kalam", "lato", "space-mono", "oswald", "patrick-hand", "eb-garamond"].map((f) => {
  const dir = join(here, "../node_modules/@fontsource", f, "files"), family = f === "eb-garamond" ? "EB Garamond" : f.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  return readdirSync(dir).filter((x) => /-latin(-ext)?-(400|700)-normal\.woff2$/.test(x)).map((x) =>
    `@font-face{font-family:'${family}';font-weight:${x.includes("700") ? 700 : 400};${x.includes("-ext-") ? "unicode-range:U+0100-02AF,U+1E00-1EFF;" : "unicode-range:U+0000-00FF,U+2000-206F,U+20AC;"}src:url(data:font/woff2;base64,${readFileSync(join(dir, x)).toString("base64")})}`).join("");
}).join("");

const facesFile = join(here, "photos/portraits.json"), portraits = existsSync(facesFile) ? JSON.parse(readFileSync(facesFile, "utf8"))[set] : [];
rmSync(raw, { recursive: true, force: true });
mkdirSync(raw, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });

const cases = [];
for (const [i, look] of ["clean", "phone", "tilted", "dark", "blurry", "folded", "small", "busy"].entries()) for (const [j, doc] of plan[look].entries()) cases.push({ look, doc, seed: plan.seed + i * 100 + j });
const names = Object.keys(plain), looks = ["clean", "phone", "tilted", "dark", "folded", "busy"];
names.forEach((doc, j) => cases.push({ look: looks[j % looks.length], group: "nothing", doc, seed: plan.seed + 900 + j }));

for (const [n, c] of cases.entries()) {
  const r = random(c.seed), pool = POOLS[set], jobs = [];
  const p = (kind, text) => `<span data-p="${kind}" data-g="${jobs.length}-${Math.random()}">${text.replace(/</g, "&lt;").replace(/\n/g, "<br>")}</span>`;
  const code = (format, text, w, h = w) => { jobs.push([format, text]); return `<img data-p="code" data-job="${jobs.length - 1}" style="width:${w}px;height:${h}px;vertical-align:middle">`; };
  const face = (w, h) => {
    if (!portraits.length) return `<div style="width:${w}px;height:${h}px;background:#99a"></div>`;
    const f = r.pick(portraits), url = `data:image/jpeg;base64,${readFileSync(join(here, "photos", f.file)).toString("base64")}`;
    return `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden;flex:none"><img src="${url}" style="width:${w}px;height:${h}px;object-fit:fill"><i data-p="face" style="position:absolute;left:${f.box[0] * 100}%;top:${f.box[1] * 100}%;width:${f.box[2] * 100}%;height:${f.box[3] * 100}%"></i></div>`;
  };
  let html = c.group ? plain[c.doc](r) : docs[c.doc](r, pool, { p, code, face });
  for (const [k, [format, text]] of jobs.entries()) {
    const { image, error } = await writeBarcode(text, { format, scale: 4, addQuietZones: false, addHRT: false });
    if (error) throw new Error(error);
    html = html.replace(`data-job="${k}"`, `src="data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}"`);
  }
  await page.setContent(`<!doctype html><meta charset=utf-8><style>${fonts} body{margin:0;background:#fff;color:#111} #doc{display:inline-block;background:#fff} #doc>*{box-sizing:border-box}</style><div id=doc>${html}</div>`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  const truth = await page.evaluate(() => {
    const o = document.querySelector("#doc").getBoundingClientRect(), box = (r) => [r.left - o.left, r.top - o.top, r.width, r.height].map((v) => +(v * 2).toFixed(1));
    const merge = (list) => { const out = []; for (const r of list) { const l = out.at(-1); if (l && Math.abs(l[1] - r[1]) < 6 && r[0] - l[0] - l[2] < 12) { l[2] = r[0] + r[2] - l[0]; } else out.push([...r]); } return out; };
    const items = [...document.querySelectorAll("[data-p]")].map((e) => ({ kind: e.dataset.p, text: e.innerText || "", rects: e.tagName === "SPAN" ? merge([...e.getClientRects()].filter((r) => r.width > 1).map(box)) : [box(e.getBoundingClientRect())] }));
    const words = [], walk = document.createTreeWalker(document.querySelector("#doc"), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const t = walk.currentNode;
      if (t.parentElement.closest("[data-p]")) continue;
      for (const m of t.data.matchAll(/[\p{L}\p{N}]\S*/gu)) { const g = document.createRange(); g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length); const r = g.getBoundingClientRect(); if (r.width > 1) words.push({ text: m[0], rect: box(r) }); }
    }
    return { items, words };
  });
  const id = `${String(n + 1).padStart(3, "0")}-${c.group ?? c.look}-${c.doc}`;
  await page.locator("#doc").screenshot({ path: join(raw, `${id}.png`) });
  writeFileSync(join(raw, `${id}.json`), JSON.stringify({ ...c, id, group: c.group ?? c.look, ...truth }));
}
await browser.close();
console.log(`${cases.length} documents drawn`);
const done = spawnSync(process.env.PYTHON ?? "python3", [join(here, "photo.py"), set], { stdio: "inherit" });
process.exit(done.status ?? 1);
