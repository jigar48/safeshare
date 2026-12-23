// Compares the boxes with the known answers.   node bench/score.mjs tune|final [--misses] [--rules] [--write]
// A detail counts as found only if boxes cover at least 95% of its length on every line it runs over (faces and codes: 90% of the area).
// A box counts as wrong if less than 15% of it lies on a private detail.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values: opt, positionals: [set = "tune"] } = parseArgs({ allowPositionals: true, options: { misses: { type: "boolean" }, rules: { type: "boolean" }, write: { type: "boolean" } } });
const path = (p) => new URL(p, import.meta.url).pathname, read = (p) => JSON.parse(readFileSync(path(p), "utf8"));
const answers = read(`./sets/${set}/answers.json`), run = read(`../.cache/found-${set}.json`);
export const KINDS = { face: "Faces", name: "Names", address: "Addresses", phone: "Phone numbers", email: "Emails", birth: "Birth dates", number: "Card, bank and ID numbers", code: "QR codes and barcodes" };

if (opt.rules) { // Replays only the rules on text read earlier. Much faster while tuning.
  const { createServer } = await import("vite"), vite = await createServer({ server: { middlewareMode: true }, logLevel: "error" });
  const { findPrivateText } = await vite.ssrLoadModule("/src/detect/rules.ts");
  for (const r of Object.values(run.results)) { const f = findPrivateText(r.lines); r.found = [...r.found.filter((x) => x.kind === "face" || x.kind === "code"), ...f]; }
  await vite.close();
}

const inside = (b, x, y) => { const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = x - b.x, dy = y - b.y; return Math.abs(dx * c + dy * s) <= b.w / 2 && Math.abs(dy * c - dx * s) <= b.h / 2; };
const pairs = (list) => Array.from({ length: list.length / 2 }, (_, i) => [list[2 * i], list[2 * i + 1]]);
// The outline of a detail, from its sample points: a slightly larger turned box, for judging whether a box is wrong.
function around(part, kind) {
  const p = pairs(part);
  if (kind === "face" || kind === "code") { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return [{ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: (x1 - x0) * 1.25, h: (y1 - y0) * 1.25, angle: 0 }]; }
  const mid = p.slice(16, 32), h = Math.hypot(p[32][0] - p[0][0], p[32][1] - p[0][1]) * 3.2;
  return mid.slice(1).map((q, i) => { const o = mid[i]; return { x: (o[0] + q[0]) / 2, y: (o[1] + q[1]) / 2, w: Math.hypot(q[0] - o[0], q[1] - o[1]) * 1.1 + 2, h, angle: Math.atan2(q[1] - o[1], q[0] - o[0]) }; });
}

const blank = () => ({ total: 0, found: 0, partly: 0, wrong: 0 }), kinds = Object.fromEntries(Object.keys(KINDS).map((k) => [k, blank()])), groups = {}, log = [];
const hidden = [];
let words = 0, lost = 0, flawless = 0;
const times = [], done = answers.filter((a) => run.results[a.id]);
for (const a of done) {
  const { found, ms } = run.results[a.id], g = (groups[a.group] ??= { pictures: 0, ...blank(), full: 0 });
  g.pictures++;
  times.push(ms);
  let all = true, wrong = 0;
  for (const item of a.items) {
    const need = item.kind === "face" || item.kind === "code" ? 0.9 : 0.95;
    const shares = item.parts.map((part) => { const p = pairs(part); return p.filter(([x, y]) => found.some((b) => inside(b, x, y))).length / p.length; });
    const ok = shares.every((s) => s >= need);
    kinds[item.kind].total++; g.total++;
    if (ok) { kinds[item.kind].found++; g.found++; } else { all = false; if (shares.some((s) => s > 0.2)) { kinds[item.kind].partly++; g.partly++; } log.push(`${a.id}  MISSED ${item.kind} "${item.text.replace(/\n/g, " / ")}" ${shares.map((s) => Math.round(s * 100)).join(",")}%`); }
  }
  const zones = a.items.flatMap((i) => i.parts.flatMap((p) => around(p, i.kind)));
  for (const b of found) {
    let hit = 0, n = 0;
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { const u = ((i + 0.5) / 12 - 0.5) * b.w, v = ((j + 0.5) / 5 - 0.5) * b.h; n++; if (zones.some((z) => inside(z, b.x + u * c - v * s, b.y + u * s + v * c))) hit++; }
    if (hit / n < 0.15) { kinds[b.kind].wrong++; g.wrong++; wrong++; log.push(`${a.id}  WRONG  ${b.kind} "${b.text ?? ""}" (${b.reason})`); }
  }
  for (const w of a.words) { words++; if (pairs(w.at).filter(([x, y]) => found.some((b) => inside(b, x, y))).length >= 3) { lost++; hidden.push(w.text); } }
  if (all) { g.full++; if (!wrong) flawless++; }
}
times.sort((x, y) => x - y);
const at = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))] / 1000, pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : "-");
const total = Object.values(kinds).reduce((s, k) => ({ total: s.total + k.total, found: s.found + k.found, partly: s.partly + k.partly, wrong: s.wrong + k.wrong }), blank());
const result = { set, pictures: done.length, kinds, groups, total, words, wordsCovered: lost, picturesFullyCovered: Object.values(groups).reduce((s, g) => s + g.full, 0), flawless, seconds: run.pages === 1 ? { median: +at(0.5).toFixed(1), slowest: +at(1).toFixed(1), p90: +at(0.9).toFixed(1), cpu: run.cpu, cores: run.cores } : null };

const LOOKS = { clean: "Clean scans", phone: "Phone photos", tilted: "Tilted", dark: "Dark", blurry: "Blurry", folded: "Folded", small: "Small text", busy: "Busy background", faces: "Several faces", nothing: "Nothing private" };
const md = `| Type | Private details | Found | Missed | Of those, partly covered | Wrongly covered |
|---|---|---|---|---|---|
${Object.entries(kinds).map(([k, v]) => `| ${KINDS[k]} | ${v.total} | ${v.found} (${pct(v.found, v.total)}) | ${v.total - v.found} | ${v.partly} | ${v.wrong} |`).join("\n")}
| **All** | **${total.total}** | **${total.found} (${pct(total.found, total.total)})** | **${total.total - total.found}** | **${total.partly}** | **${total.wrong}** |

| Picture | Pictures | Found | Wrongly covered | Pictures with every detail found |
|---|---|---|---|---|
${Object.keys(LOOKS).filter((k) => groups[k]).map((k) => { const g = groups[k]; return `| ${LOOKS[k]} | ${g.pictures} | ${g.total ? `${g.found} of ${g.total} (${pct(g.found, g.total)})` : "nothing to find"} | ${g.wrong} | ${g.total ? g.full : "-"} |`; }).join("\n")}

Ordinary words covered by mistake: ${lost} of ${words} (${((100 * lost) / Math.max(1, words)).toFixed(1)}%).
${result.seconds ? `Time per picture: ${result.seconds.median} seconds in the middle, ${result.seconds.slowest} at most, on ${run.cores} cores (${run.cpu}).` : ""}
`;
console.log(md);
if (opt.misses) console.log(log.join("\n"), "\nOrdinary words covered:", hidden.join(" "));
if (opt.write) {
  writeFileSync(path(`../reports/${set}.json`), `${JSON.stringify(result, null, 1)}\n`);
  writeFileSync(path(`../reports/${set}.md`), `# ${set === "final" ? "Final set" : "Tuning set"}: ${done.length} pictures\n\n${md}\n## Every mistake\n\n\`\`\`\n${log.join("\n")}\n\`\`\`\n`);
}
process.exit(0);
