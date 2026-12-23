// Records the product video from the real app.   npm run build && node video/make.mjs
// Needs ffmpeg. Writes docs/safeshare-demo.mp4, docs/thumbnail.png, docs/demo.gif and public/share.png.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

const root = new URL("..", import.meta.url).pathname, here = join(root, "video"), work = mkdtempSync(join(tmpdir(), "safeshare-video-"));
const K = 4 / 3, FPS = 30, INTRO = 7.5, OUTRO = 10, ffmpeg = process.env.FFMPEG_PATH ?? "ffmpeg";
const run = (args) => new Promise((ok, bad) => spawn(ffmpeg, ["-v", "error", "-y", ...args], { stdio: "inherit" }).on("exit", (c) => (c === 0 ? ok() : bad(new Error("ffmpeg failed")))));
const X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const report = join(root, "reports/final.json");
if (!existsSync(report)) throw new Error("The closing shows the measured result. Run the final test first.");
const { total, pictures } = JSON.parse(readFileSync(report, "utf8"));

/* The app is served from this computer, and everything the browser sends passes through this proxy and is written down. */
const PORT = 4290, site = await preview({ preview: { port: PORT, strictPort: true }, logLevel: "error" }), home = `http://localhost:${PORT}/safeshare/`, log = [];
let online = true;
const proxy = createServer((req, res) => {
  const e = { method: req.method, url: req.url, host: new URL(req.url).host, body: 0 };
  if (!online) { req.socket.destroy(); return; }
  log.push(e);
  const out = request(req.url, { method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  out.on("error", () => res.destroy());
  req.on("data", (d) => { e.body += d.length; });
  req.pipe(out);
});
for (const kind of ["connect", "upgrade"]) proxy.on(kind, (req, socket) => { log.push({ method: kind.toUpperCase(), url: req.url, host: req.headers.host ?? req.url, body: 0 }); socket.destroy(); });
await new Promise((ok) => proxy.listen(PORT + 1, ok));
const browser = await chromium.launch({ args: [`--force-device-scale-factor=${K}`], proxy: { server: `http://localhost:${PORT + 1}`, bypass: "<-loopback>" } });

try {
  mkdirSync(join(root, "docs"), { recursive: true });
  const seconds = process.argv.includes("--cards") ? 0 : await recordApp();
  const [intro, outro] = await Promise.all([card("intro", INTRO), card("outro", OUTRO), thumbnail()]);
  if (seconds) await assemble(intro, outro, seconds);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
process.exit(0);

async function cards(width, height, deviceScaleFactor) {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor })).newPage();
  await p.goto(pathToFileURL(join(here, "cards.html")).href);
  await p.evaluate(() => document.fonts.load("600 20px H"));
  await p.evaluate(([big, line, small, credit]) => window.words([big, line], small, credit), [
    `${total.found} of ${total.total}`, `private details found in ${pictures} new test pictures. ${total.total - total.found} missed, ${total.wrong} wrong boxes.`,
    ["Invented documents and simulated photos. Real ones will differ, so always check."], "Built by Jigar Prajapati  |  jigar48.github.io/automatewithjigar"]);
  return p;
}

async function thumbnail() {
  const p = await cards(1920, 1080, 1);
  await p.evaluate(() => window.seek("thumb", 0));
  await p.screenshot({ path: join(root, "docs/thumbnail.png") });
  await run(["-i", join(root, "docs/thumbnail.png"), "-vf", "scale=1200:-2:flags=lanczos,crop=1200:630", join(root, "public/share.png")]);
}

async function card(kind, seconds) {
  const p = await cards(1920, 1080, 1), dir = join(work, kind);
  mkdirSync(dir);
  for (let i = 0; i < seconds * FPS; i++) {
    await p.evaluate(([k, t]) => window.seek(k, t), [kind, i / FPS]);
    await p.screenshot({ path: join(dir, `${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 95 });
  }
  await run(["-framerate", String(FPS), "-i", join(dir, "%04d.jpg"), ...X264, `${dir}.mp4`]);
  return { file: `${dir}.mp4`, seconds };
}

async function recordApp() {
  const strip = await cards(1440, 90, K), ctx = await browser.newContext({ viewport: { width: 1440, height: 720 }, deviceScaleFactor: K, acceptDownloads: true });
  await ctx.addInitScript(() => addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1 4 7-3 1.500-4-7-5 5z" fill="#16181d" stroke="#fff" stroke-width="1.500"/></svg>';
    c.popover = "manual"; // Stays above the app's own dialog.
    Object.assign(c.style, { position: "fixed", inset: "auto", left: "900px", top: "430px", margin: 0, padding: 0, border: 0, background: "none", overflow: "visible", pointerEvents: "none" });
    document.body.append(c); c.showPopover();
    const top = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () { top.call(this); c.hidePopover(); this.append(c); c.showPopover(); };
    HTMLDialogElement.prototype.close = ((close) => function () { close.call(this); document.body.append(c); c.showPopover(); })(HTMLDialogElement.prototype.close);
    addEventListener("mousemove", (e) => { c.style.left = `${e.clientX - 4}px`; c.style.top = `${e.clientY - 2}px`; }, true);
  }));
  const p = await ctx.newPage(), sleep = (ms) => p.waitForTimeout(ms);
  p.setDefaultTimeout(60_000);
  await p.goto(home);
  await p.waitForFunction(() => crossOriginIsolated);
  await p.waitForLoadState("networkidle");
  await sleep(2500);

  const frames = [], caps = [], marks = {}, now = () => Date.now() / 1000;
  const cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", (f) => {
    const name = `f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(work, name), Buffer.from(f.data, "base64"));
    frames.push([f.metadata.timestamp, name]);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  let x = 900, y = 430;
  const say = async (text) => {
    const name = `c${String(caps.length).padStart(2, "0")}.png`;
    await strip.evaluate((t) => window.caption(t), text);
    await strip.screenshot({ path: join(work, name) });
    caps.push([now(), name]);
  };
  const glide = async (tx, ty, steps = 28) => { const [fx, fy] = [x, y]; for (let i = 1; i <= steps; i++) { const t = i / steps, e = t * t * (3 - 2 * t); await p.mouse.move(fx + (tx - fx) * e, fy + (ty - fy) * e); await sleep(14); } [x, y] = [tx, ty]; };
  const go = async (loc) => { await loc.scrollIntoViewIfNeeded(); const r = await loc.boundingBox(); await glide(r.x + Math.min(r.width / 2, 120), r.y + r.height / 2); };
  const click = async (loc) => { await go(loc); await sleep(200); await p.mouse.down(); await p.mouse.up(); };
  const done = () => p.waitForFunction(() => ["done", "failed"].includes(document.querySelector("#edit").dataset.state));

  await say("A messy desk photo, full of private details");
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 960 });
  await p.mouse.move(x, y);
  await sleep(2600);
  await click(p.locator("#samples button").first());
  await p.waitForFunction(() => document.querySelector("#edit").dataset.state === "working");
  await say("AI on this device finds faces and codes, and reads the text. Shown at real speed");
  await done();
  marks.boxes = now();
  const found = await p.$$eval(".box", (l) => l.map((b) => JSON.parse(b.dataset.box)));
  await say(`${found.length} boxes, each with a reason`);
  await sleep(2200);
  await click(p.locator("#kinds li button").nth(1));
  await sleep(1500);
  await go(p.locator("#kinds label", { hasText: "Card" }));
  await sleep(1700);

  // Three things the AI does not find in this sample, in pixels: the signature, the licence number and a short phone number.
  const missed = [[268, 1192, 600, 1330], [1636, 222, 1880, 292], [1150, 796, 1366, 886]];
  for (const [x0, y0, x1, y1] of missed) if (found.some((b) => Math.abs(b.x - (x0 + x1) / 2) < b.w / 2 && Math.abs(b.y - (y0 + y1) / 2) < b.h / 2)) throw new Error("A missed detail is covered already, so the caption would be untrue.");
  const r = await p.locator(".page").first().boundingBox(), at = (px, py) => [r.x + r.width * px / 2400, r.y + r.height * py / 1600];
  await say("It missed three: the signature, the licence number and a short phone number");
  for (const [, , x1, y1] of missed) { await glide(...at(x1 + 12, y1 + 4)); await sleep(850); }
  await say("So cover them by hand: just drag a box");
  for (const [n, [x0, y0, x1, y1]] of missed.entries()) {
    await glide(...at(x0, y0), n ? 24 : 30);
    await p.mouse.down();
    await glide(...at(x1, y1), n ? 26 : 40);
    await p.mouse.up();
    await sleep(500);
  }
  if ((await p.$$(".box")).length !== found.length + 3) throw new Error("The three boxes were not added.");
  await sleep(500);
  await say("Solid blocks, never blur. The pixels underneath are gone from the saved copy");
  await click(p.locator("#preview"));
  await sleep(3400);
  marks.covered = now();
  await say("It always asks you to look before you save");
  await click(p.locator("#save"));
  await sleep(2600);
  const [file] = await Promise.all([p.waitForEvent("download"), click(p.locator("#done"))]);
  await file.saveAs(join(work, "copy.jpg"));
  await say("Saved. Now, what left this computer?");
  await sleep(2200);

  // Show the proxy's own record of every request so far.
  const mine = log.filter((e) => e.host === `localhost:${PORT}`), posts = log.filter((e) => e.method !== "GET");
  const data = { total: log.length, outside: log.length - mine.length, posts: posts.length, body: log.reduce((n, e) => n + e.body, 0), rows: log.filter((e, i, a) => /\.(onnx|wasm|jpg|js|json)$|safeshare\/$/.test(e.url) && a.findIndex((o) => o.url === e.url) === i).slice(-9) };
  if (data.outside || data.posts || data.body) throw new Error(`Something was sent: ${JSON.stringify(data)}`);
  const cover = await cards(1440, 720, K);
  await cover.evaluate((d) => window.netlog(d), data);
  const png = await cover.screenshot({ path: join(work, "net.png") });
  await p.evaluate((b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; i.id = "video-net"; i.popover = "manual"; i.style.cssText = "position:fixed;inset:0;width:1440px;height:720px;max-width:none;max-height:none;margin:0;padding:0;border:0"; document.body.append(i); return i.decode().then(() => i.showPopover()); }, png.toString("base64"));
  marks.net = now();
  await say(`${data.total} requests, all to load the app itself. No other site, nothing uploaded`);
  await sleep(5200);
  await p.evaluate(() => document.querySelector("#video-net").remove());

  online = false;
  await ctx.setOffline(true);
  await say("Internet switched off. A new file still works");
  await click(p.locator("#again"));
  await sleep(900);
  await click(p.locator("#samples button").nth(1));
  await done();
  await sleep(700);
  if (await p.getAttribute("#edit", "data-state") !== "done" || !(await p.locator(".box").count())) throw new Error("It did not work offline.");
  // This sample gets one wrong box, on a hand. Show it being taken away.
  const faces = await p.$$eval(".box", (l) => l.map((b, i) => ({ i, ...JSON.parse(b.dataset.box) })).filter((b) => b.kind === "face")), wrong = faces.filter((b) => b.y > 400);
  if (faces.length !== 5 || wrong.length !== 1) throw new Error("The group photo gave another result, so the caption would be untrue.");
  await say("Four faces found, and one wrong box on a hand. Tap it and remove it");
  await sleep(1500);
  await click(p.locator(".box").nth(wrong[0].i));
  await sleep(500);
  await click(p.locator("#bubble button").first());
  await sleep(900);
  await click(p.locator("#preview"));
  await sleep(1800);
  await cdp.send("Page.stopScreencast");

  const end = now(), t0 = frames[0][0];
  const list = (a) => `${a.map(([t, n], i) => `file '${n}'\nduration ${Math.max(0.001, (a[i + 1]?.[0] ?? end) - Math.max(t, t0)).toFixed(4)}`).join("\n")}\nfile '${a.at(-1)[1]}'\n`;
  writeFileSync(join(work, "frames.txt"), list(frames));
  writeFileSync(join(work, "caps.txt"), list(caps));
  await run(["-f", "concat", "-i", join(work, "frames.txt"), "-f", "concat", "-i", join(work, "caps.txt"), "-filter_complex",
    `[0:v]fps=${FPS},scale=1920:960,setsar=1[a];[1:v]fps=${FPS},scale=1920:120,setsar=1[b];[a][b]vstack`, "-t", String(end - t0), ...X264, join(work, "app.mp4")]);
  // The moving preview for the README: from the boxes appearing to the covered picture.
  await run(["-ss", String(marks.boxes - t0 - 2), "-t", String(marks.covered - marks.boxes + 2), "-i", join(work, "app.mp4"), "-vf", "setpts=PTS/1.6,fps=9,scale=900:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", join(root, "docs/demo.gif")]);
  console.log(`${found.length} boxes, ${log.length} requests`, data);
  return end - t0;
}

async function assemble(intro, outro, app) {
  const x = 0.5, a = intro.seconds - x, b = a + app - x, all = b + outro.seconds;
  if (all < 60 || all > 90) console.log(`Note: the video is ${all.toFixed(0)} seconds long, outside 60 to 90.`);
  await run(["-i", intro.file, "-i", join(work, "app.mp4"), "-i", outro.file, "-i", join(here, "assets/music.m4a"),
    "-filter_complex", `[0:v]settb=AVTB[i];[1:v]settb=AVTB[m];[2:v]settb=AVTB[o];[i][m]xfade=duration=${x}:offset=${a}[v];[v][o]xfade=duration=${x}:offset=${b},fade=t=out:st=${all - 0.7}:d=0.7,format=yuv420p[vo];[3:a]afade=t=in:d=0.8,afade=t=out:st=${all - 4}:d=4[ao]`,
    "-map", "[vo]", "-map", "[ao]", "-t", String(all), ...X264, "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", join(root, "docs/safeshare-demo.mp4")]);
  console.log(`${all.toFixed(1)} seconds`);
}
