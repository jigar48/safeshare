// Tests the built app in a real browser.   npm run build && npm run test:browser
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, devices } from "playwright";
import { preview } from "vite";
import { JPEG_SECRETS, PDF_SECRETS, secretPdf, withHiddenData } from "./files.mjs";

const dir = mkdtempSync(join(tmpdir(), "safeshare-")), site = await preview({ preview: { port: 4270, strictPort: true }, logLevel: "error" }), url = "http://localhost:4270/safeshare/";

/* Everything the browser sends goes through this proxy, whichever page, worker or service worker sends it. */
const log = [], ever = new Set();
let online = true;
const proxy = createServer((req, res) => {
  const entry = { method: req.method, url: req.url, host: new URL(req.url).host, body: 0 };
  log.push(entry);
  ever.add(entry.host);
  if (!online) { req.socket.destroy(); return; }
  const out = request(req.url, { method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  out.on("error", () => res.destroy());
  req.on("data", (d) => { entry.body += d.length; });
  req.pipe(out);
});
proxy.on("connect", (req, socket) => { ever.add(req.url); log.push({ method: "CONNECT", url: req.url, host: req.url, body: 0 }); socket.destroy(); });
proxy.on("upgrade", (req, socket) => { log.push({ method: "UPGRADE", url: req.url, host: req.headers.host, body: 0 }); socket.destroy(); });
await new Promise((ok) => proxy.listen(4271, ok));

const browser = await chromium.launch({ proxy: { server: "http://localhost:4271", bypass: "<-loopback>" } });
const tests = [], test = (name, run) => tests.push([name, run]);
const outside = () => log.filter((e) => e.host !== "localhost:4270");

async function fresh(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...options }), page = await context.newPage();
  page.problems = [];
  page.on("pageerror", (e) => page.problems.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.problems.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => crossOriginIsolated, null, { timeout: 20_000 });
  await page.waitForLoadState("load");
  return page;
}
const finished = (page) => page.waitForFunction(() => ["done", "failed"].includes(document.querySelector("#edit").dataset.state), null, { timeout: 120_000 });
async function open(page, file) { await page.setInputFiles("#file", file); await finished(page); assert.equal(await page.getAttribute("#edit", "data-state"), "done"); }
const boxes = (page) => page.$$eval(".box", (l) => l.map((b) => JSON.parse(b.dataset.box)));
const texts = (page) => page.$$eval("#kinds li b", (l) => l.map((b) => b.textContent));
async function saved(page) {
  await page.click("#save");
  assert.match(await page.textContent("#check"), /Is anything private still showing/);
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("#done")]), path = join(dir, `${Date.now()}-${d.suggestedFilename()}`);
  await d.saveAs(path);
  return { path, bytes: readFileSync(path), name: d.suggestedFilename() };
}
/** Draws a small letter to use as a photo. */
async function letter(page) {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = 1400; c.height = 800;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 1400, 800); g.fillStyle = "#111"; g.font = "40px Arial";
    ["Dear Hannah Brandt,", "Your card 4539 1488 0343 6467 was sent.", "Call (415) 555-0134 with questions.", "The garden is open every day."].forEach((t, i) => g.fillText(t, 80, 140 + i * 130));
    return c.toDataURL("image/jpeg", 0.95).split(",")[1];
  });
  return Buffer.from(b64, "base64");
}

test("no request goes to another site, and nothing about the file is sent", async () => {
  const page = await fresh(), photo = withHiddenData(await letter(page)), file = join(dir, "FILENAME-SECRET-hannah.jpg");
  writeFileSync(file, photo);
  log.length = 0;
  await open(page, file);
  const n = (await boxes(page)).length;
  assert.ok(n >= 3, `found ${n}`);
  await saved(page);
  writeFileSync(join(dir, "FILENAME-SECRET.pdf"), secretPdf());
  await page.click("#again");
  await open(page, join(dir, "FILENAME-SECRET.pdf"));
  await saved(page);
  await page.waitForTimeout(4000);
  assert.deepEqual(outside(), [], "a request went to another site");
  assert.deepEqual(log.filter((e) => e.method !== "GET" || e.body > 0), [], "something was sent");
  for (const e of log) assert.ok(/^\/safeshare\/(assets|engine|models|samples)\/[\w./-]+$|^\/safeshare\/(sw\.js|icon\.svg|site\.webmanifest|share\.png)?$/.test(new URL(e.url).pathname) && !new URL(e.url).search, `unexpected request ${e.url}`);
  assert.deepEqual(page.problems, []);
  return `${log.length} requests, all of them for the site's own files`;
});

test("the page is not allowed to contact other sites, even if it tried", async () => {
  const page = await fresh();
  const blocked = await page.evaluate(async () => { const tries = [() => fetch("http://other.example/"), () => new Promise((ok, bad) => { const i = new Image(); i.onload = ok; i.onerror = bad; i.src = "http://other.example/a.png"; })]; let n = 0; for (const t of tries) await t().catch(() => n++); return n; });
  assert.equal(blocked, 2);
  assert.deepEqual(outside(), []);
});

test("a saved photo has no hidden data, and the covered pixels are gone", async () => {
  const page = await fresh(), photo = withHiddenData(await letter(page)), file = join(dir, "photo.jpg");
  for (const s of JPEG_SECRETS.slice(0, 3)) assert.ok(photo.includes(s), `the test photo should hold ${s}`);
  writeFileSync(file, photo);
  await open(page, file);
  const list = await boxes(page), out = await saved(page);
  assert.equal(out.name, "covered.jpg");
  for (const s of JPEG_SECRETS) assert.ok(!out.bytes.includes(s), `the copy still holds ${s}`);
  // Every pixel well inside a box must be black.
  const worst = await page.evaluate(async ([b64, rects]) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`).catch(() => new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))))).blob()), c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    c.drawImage(bitmap, 0, 0);
    let max = 0;
    for (const r of rects) { const d = c.getImageData(r.x - r.w * 0.45, r.y - r.h * 0.35, r.w * 0.9, r.h * 0.7).data; for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > max) max = d[i]; }
    return max;
  }, [out.bytes.toString("base64"), list]);
  assert.ok(worst < 12, `a covered pixel has brightness ${worst}`);
  // Open the copy again: the AI must not be able to read the covered text.
  await page.click("#again");
  await open(page, out.path);
  const again = (await texts(page)).join(" ");
  assert.doesNotMatch(again, /Hannah|Brandt|4539|6467|0134/);
});

test("a saved PDF has no text, links, author or hidden layer left", async () => {
  const page = await fresh(), pdf = secretPdf(), file = join(dir, "letter.pdf");
  for (const s of PDF_SECRETS.filter((s) => s !== "4539")) assert.ok(pdf.includes(s), `the test PDF should hold ${s}`);
  writeFileSync(file, pdf);
  await open(page, file);
  assert.ok((await texts(page)).some((t) => t.includes("4539")));
  const out = await saved(page);
  for (const s of PDF_SECRETS) assert.ok(!out.bytes.includes(s), `the copy still holds ${s}`);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs"), doc = await pdfjs.getDocument({ data: new Uint8Array(out.bytes), verbosity: 0 }).promise;
  const p = await doc.getPage(1), info = (await doc.getMetadata()).info;
  assert.equal((await p.getTextContent()).items.length, 0);
  assert.equal((await p.getAnnotations()).length, 0);
  for (const k of ["Author", "Title", "Creator", "Producer", "CreationDate"]) assert.equal(info[k], undefined);
  await page.click("#again");
  await open(page, out.path);
  assert.doesNotMatch((await texts(page)).join(" "), /Hannah|4539|example/);
});

test("mouse: draw, move, resize, remove, undo, and switch a type off", async () => {
  const page = await fresh(), file = join(dir, "edit.jpg");
  writeFileSync(file, await letter(page));
  await open(page, file);
  const start = (await boxes(page)).length, r = await page.locator(".page").boundingBox(), at = (x, y) => [r.x + r.width * x, r.y + r.height * y];
  await page.mouse.move(...at(0.6, 0.85)); await page.mouse.down(); await page.mouse.move(...at(0.8, 0.95), { steps: 5 }); await page.mouse.up();
  let mine = (await boxes(page)).filter((b) => b.kind === "manual");
  assert.equal(mine.length, 1);
  assert.ok(Math.abs(mine[0].x - 0.7 * 1400) < 8 && Math.abs(mine[0].w - 0.2 * 1400) < 8);
  await page.mouse.move(...at(0.7, 0.9)); await page.mouse.down(); await page.mouse.move(...at(0.5, 0.9), { steps: 5 }); await page.mouse.up();
  mine = (await boxes(page)).filter((b) => b.kind === "manual");
  assert.ok(Math.abs(mine[0].x - 0.5 * 1400) < 8);
  const h = await page.locator(".box.on i").nth(2).boundingBox();
  await page.mouse.move(h.x + 7, h.y + 7); await page.mouse.down(); await page.mouse.move(h.x + 57, h.y + 7, { steps: 5 }); await page.mouse.up();
  assert.ok((await boxes(page)).find((b) => b.kind === "manual").w > mine[0].w + 20);
  await page.click("#bubble button");
  assert.equal((await boxes(page)).length, start);
  await page.click("#undo");
  assert.equal((await boxes(page)).length, start + 1);
  await page.locator("label", { hasText: "Names" }).click();
  assert.equal((await boxes(page)).filter((b) => b.kind === "name").length, 0);
});

test("keyboard only: add, move, resize, remove and save", async () => {
  const page = await fresh(), file = join(dir, "keys.jpg");
  writeFileSync(file, await letter(page));
  await open(page, file);
  const start = (await boxes(page)).length, mine = async () => (await boxes(page)).find((b) => b.kind === "manual");
  await page.focus("#add"); await page.keyboard.press("Enter");
  const a = await mine();
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Shift+ArrowRight");
  const b = await mine();
  assert.ok(b.x > a.x && b.y > a.y && b.w > a.w);
  await page.keyboard.press("Delete");
  assert.equal((await boxes(page)).length, start);
  await page.focus("#save"); await page.keyboard.press("Enter");
  await page.focus("#done");
  const [d] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  assert.equal(d.suggestedFilename(), "covered.jpg");
});

test("phone: tap to add, drag to move, tap to remove, and nothing runs off the screen", async () => {
  const page = await fresh({ ...devices["Pixel 7"] }), file = join(dir, "touch.jpg");
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok((await wide()) <= 0);
  assert.ok(await page.isVisible("#camera"));
  writeFileSync(file, await letter(page));
  await open(page, file);
  assert.ok((await wide()) <= 0);
  const start = (await boxes(page)).length, r = await page.locator(".page").boundingBox(), x = r.x + r.width * 0.75, y = r.y + r.height * 0.9;
  await page.touchscreen.tap(x, y);
  assert.equal((await boxes(page)).length, start + 1);
  const cdp = await page.context().newCDPSession(page), touch = (type, tx, ty) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: tx, y: ty }] });
  const before = (await boxes(page)).find((b) => b.kind === "manual");
  await touch("touchStart", x, y); for (let i = 1; i <= 6; i++) await touch("touchMove", x - i * 10, y); await touch("touchEnd");
  const after = (await boxes(page)).find((b) => b.kind === "manual");
  assert.ok(after.x < before.x - 50, "the box did not follow the finger");
  await page.waitForTimeout(400); // A person cannot tap again faster than this.
  await page.locator("#bubble button").tap();
  await page.waitForFunction((n) => document.querySelectorAll(".box").length === n, start, { timeout: 5000 });
});

test("samples open in one click", async () => {
  const page = await fresh(), n = await page.locator("#samples button").count();
  assert.equal(n, 4);
  for (let i = 0; i < n; i++) {
    await page.locator("#samples button").nth(i).click();
    await finished(page);
    assert.ok((await boxes(page)).length >= 3, `sample ${i + 1} found too little`);
    await page.click("#again");
  }
  assert.deepEqual(page.problems, []);
});

test("a file that is not a picture gets a plain message", async () => {
  const page = await fresh(), file = join(dir, "notes.txt");
  writeFileSync(file, "hello");
  await page.setInputFiles("#file", file);
  await page.waitForSelector("#problem:not([hidden])");
  assert.match(await page.textContent("#problem"), /could not be opened/);
});

test("it works with the internet off after the first visit", async () => {
  const page = await fresh(), file = join(dir, "offline.jpg");
  writeFileSync(file, await letter(page));
  await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", null, { timeout: 60_000 });
  online = false;
  try {
    await page.reload();
    await open(page, file);
    assert.ok((await boxes(page)).length >= 3);
    await saved(page);
  } finally { online = true; }
});

test("from the first test to the last, the browser contacted only this site", async () => { await fresh(); assert.deepEqual([...ever], ["localhost:4270"]); });

const only = process.argv[2];
let failed = 0;
for (const [name, run] of tests.filter(([n]) => !only || n.includes(only))) {
  const start = Date.now();
  try { const note = await run(); console.log(`ok    ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)${note ? `\n      ${note}` : ""}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}\n${e.stack}`); }
  await Promise.all(browser.contexts().map((c) => c.close()));
}
await browser.close();
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);
