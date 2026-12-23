// Draws the sample pictures. Every person, address and number is invented.   node scripts/samples.mjs
import { copyFileSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";

const root = new URL("..", import.meta.url).pathname, out = join(root, "public/samples"), require = createRequire(import.meta.url);
prepareZXingModule({ overrides: { wasmBinary: readFileSync(require.resolve("zxing-wasm/writer/zxing_writer.wasm")).buffer }, fireImmediately: true });
const code = async (format, text) => `data:image/png;base64,${Buffer.from(await (await writeBarcode(text, { format, scale: 6, addQuietZones: false, addHRT: false })).image.arrayBuffer()).toString("base64")}`;
const file = (path, type) => `data:${type};base64,${readFileSync(join(root, path)).toString("base64")}`;
const font = (name, family, weights = [400, 700]) => weights.map((w) => { const d = `node_modules/@fontsource/${name}/files`, f = readdirSync(join(root, d)).find((x) => x.endsWith(`-latin-${w}-normal.woff2`)); return f ? `@font-face{font-family:'${family}';font-weight:${w};src:url(${file(`${d}/${f}`, "font/woff2")})}` : ""; }).join("");
const fonts = font("lato", "Lato") + font("kalam", "Kalam") + font("space-mono", "Mono") + font("merriweather", "Serif") + font("caveat", "Caveat");
const SIGN = `<svg width="330" height="105" viewBox="0 0 330 105" fill="none" stroke="#1c2f7a" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"><path d="M18 78C30 40 44 14 52 14c9 0-9 62-15 72M20 56c22-8 44-10 60-14M78 84c5-30 12-52 20-66-6 24-12 44-8 60 5 12 18-8 22-20 2 16 6 20 14 8 8-14 10-20 14-16-4 14-2 24 8 14 9-10 11-18 16-15-3 12-1 22 8 12 14-18 26-46 24-58-10 10-20 46-16 66 8 6 20-14 26-22-2 14 4 18 14 8M24 98c80-14 190-22 286-14"/></svg>`;

const desk = `<style>${fonts}
*{box-sizing:border-box}body{margin:0;width:2400px;height:1600px;overflow:hidden;font-family:Lato;color:#1b1d22;position:relative;background:#8f6440}
.p{position:absolute;box-shadow:0 3px 6px #0005,0 26px 46px #0006}p{margin:0}
#wood{position:absolute;inset:0;width:100%;height:100%}
#light{position:absolute;inset:0;background:radial-gradient(circle at 24% 8%,#fff5 0,#fff0 42%),radial-gradient(circle at 60% 50%,#0000 48%,#1a0e0499 118%);pointer-events:none}
#grain{position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:overlay;opacity:.32}
#letter{left:150px;top:90px;width:1020px;height:1390px;background:#fbfaf6;padding:80px 84px;transform:rotate(-4deg);font-size:31px;line-height:1.5}
#bank{font-family:Serif;font-weight:700;font-size:44px;color:#174a40;border-bottom:5px solid #174a40;padding-bottom:22px;margin-bottom:46px}
#id{left:1290px;top:110px;width:900px;height:560px;border-radius:34px;background:linear-gradient(120deg,#e3eef3,#cfe0ea 55%,#e9e4d2);padding:36px 42px;transform:rotate(5deg);font-size:27px;line-height:1.28}
#id h3{margin:0 0 24px;font-size:36px;color:#7a2331;letter-spacing:2px}#id img{float:left;width:270px;height:346px;object-fit:cover;margin-right:38px;border-radius:8px}#id small{display:block;font-size:19px;color:#56626b;margin-top:9px}
#note{left:1130px;top:640px;width:440px;height:430px;background:linear-gradient(170deg,#ffe873,#fbd84b);padding:48px 40px;transform:rotate(-7deg);font:400 45px/1.32 Kalam;color:#22306e}
#card{left:1560px;top:1050px;width:760px;height:478px;border-radius:36px;background:linear-gradient(125deg,#20304f,#3b5788);color:#f3f5fa;padding:44px 50px;transform:rotate(-9deg)}
#card .n{font:700 48px Mono;letter-spacing:0;margin-top:120px;white-space:nowrap}#card .o{display:flex;justify-content:space-between;font-size:30px;letter-spacing:2px;margin-top:34px}#chip{position:absolute;left:52px;top:112px;width:92px;height:70px;border-radius:12px;background:linear-gradient(135deg,#e8cd84,#b8934a)}
#parcel{left:1660px;top:640px;width:660px;height:380px;background:#fff;padding:30px 36px;transform:rotate(3deg);font-size:28px;line-height:1.38}#parcel img{position:absolute;right:34px;top:36px;width:200px}
#pen{position:absolute;left:1205px;top:1120px;width:36px;height:470px;border-radius:18px 18px 40px 40px;background:linear-gradient(90deg,#8c1f2c,#e0596a 40%,#7a1624);transform:rotate(24deg);box-shadow:0 18px 26px #0007}
</style>
<svg id="wood"><filter id="w" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0016 .085" numOctaves="4" seed="8"/><feColorMatrix values=".5 .3 0 0 .2  .36 .2 0 0 .12  .22 .1 0 0 .06  0 0 0 0 1"/></filter><rect width="100%" height="100%" filter="url(#w)"/></svg>
<div id="letter" class="p"><p id="bank">Fernway Savings Bank</p>
<p>Hannah Brandt</p><p>1429 Maple Hollow Road</p><p>Dayton, OH 45402</p><br>
<p>9 October 2026</p><br><p>Dear Hannah,</p><br>
<p>Thank you for opening a savings account with us. The branch on the corner is open from Monday to Friday, 9:00 to 17:00, and the coffee is free.</p><br>
<p>Account number: 6204 8817 35</p><p>Routing number: 053034191</p><br>
<p>We will write to hannah.brandt@example.com when your new card is ready. If you have a question, call (937) 555-0134.</p><br>
<p>Kind regards,</p>${SIGN}<p>Branch manager</p></div>
<div id="id" class="p"><h3>NORTH ALDER DRIVER LICENSE</h3><img src="${file("bench/photos/met-437900.jpg", "image/jpeg")}">
<small>DL</small>B728-4410-9935<small>NAME</small>BRANDT, HANNAH<small>ADDRESS</small>1429 MAPLE HOLLOW ROAD<br>DAYTON, OH 45402<small>DOB</small>04/17/1986</div>
<div id="note" class="p">Ask Peter van Dijk about the boat!<br>555-0178<br><br>Milk, eggs, rice</div>
<div id="parcel" class="p"><p style="font-size:21px;color:#666">SHIP TO</p><p>Hannah Brandt</p><p>1429 Maple Hollow Road</p><p>Dayton, OH 45402</p><img src="${await code("QRCode", "https://parcel.example.com/t/7H2K-9931-0042")}"><img src="${await code("Code128", "PX0042993177")}" style="position:absolute;left:36px;top:240px;width:590px;height:100px"></div>
<div id="card" class="p"><b style="font-size:36px">Fernway</b><i id="chip"></i><div class="n">5425 2334 3010 9903</div><div class="o"><span>HANNAH BRANDT</span><span>11/29</span></div></div>
<i id="pen"></i><i id="light"></i><svg id="grain"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;

const letter = `<meta charset=utf-8><title>Letter to Hannah Brandt</title><style>${fonts}@page{size:letter;margin:0}body{margin:0;font:15px/1.6 Lato}section{width:8.5in;height:10.98in;padding:.9in 1in;box-sizing:border-box;break-after:page}section:last-child{break-after:auto}h1{font:700 24px Serif;color:#174a40}p{margin:0 0 14px}table{width:100%;border-collapse:collapse}td{border-top:1px solid #ccc;padding:9px 4px}</style>
<section><h1>Larkspur Lettings</h1><p>Grace Okonkwo<br>27 Kestrel Lane<br>Asheville, NC 28801</p><p>12 October 2026</p><p>Dear Grace Okonkwo,</p><p>Your offer for the flat on the second floor has been accepted. The monthly rent is $1,180 and includes heating and water. The keys will be ready on Monday 2 November at 10:00.</p><p>Please send the deposit to the account below before the end of the month.</p><table><tr><td>Bank account<td>8840217756<tr><td>Routing number<td>053034191<tr><td>IBAN for payments from abroad<td>GB29 NWBK 6016 1331 9268 19</table><p><br>Questions? Write to <a href="mailto:daniel.hartley@example.com">daniel.hartley@example.com</a> or call (828) 555-0119.</p><p>Kind regards,<br>Daniel Hartley</p></section>
<section><h1>Your details</h1><p>Please check that we wrote these down correctly.</p><table><tr><td>Full name<td>Grace Okonkwo<tr><td>Date of birth<td>23 February 1991<tr><td>Phone<td>(828) 555-0162<tr><td>Social Security number<td>945-14-1509<tr><td>Emergency contact<td>Samuel Ortiz, (828) 555-0187</table><p><br>House rules: quiet hours start at 22:00, bikes go in the shed, and the bins are collected on Thursday.</p></section>`;

const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 2400, height: 1600 } });
await page.setContent(desk);
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
await page.screenshot({ path: join(out, "desk.jpg"), type: "jpeg", quality: 86 });
await page.setContent(letter);
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: join(out, "letter.pdf"), preferCSSPageSize: true, printBackground: true });
copyFileSync(join(root, "bench/photos/d0280ce7387cf75d.jpg"), join(out, "group.jpg"));
copyFileSync(join(root, "bench/sets/tune", readdirSync(join(root, "bench/sets/tune")).find((f) => f.includes(process.argv[2] ?? "folded-application"))), join(out, "form.jpg"));

// Small previews for the start page.
for (const name of ["desk", "group", "form", "letter"]) {
  await page.setViewportSize({ width: 480, height: 360 });
  await page.setContent(name === "letter" ? `<body style="margin:0;background:#dfe3e8"><div style="transform:scale(.52);transform-origin:0 0;margin:26px 0 0 28px;width:816px;height:900px;background:#fff;box-shadow:0 4px 30px #0004;overflow:hidden">${letter}</div>` : `<body style="margin:0"><img src="${file(`public/samples/${name}.jpg`, "image/jpeg")}" style="width:480px;height:360px;object-fit:cover">`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await page.screenshot({ path: join(out, `${name}-small.jpg`), type: "jpeg", quality: 82 });
}
await browser.close();
