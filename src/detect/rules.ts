// Decides which pieces of text are private. Plain code only: patterns, check digits, labels and name lists.
import type { Found, Kind, Line } from "../types";
import { iban, luhn, routing } from "./checks";
import { slice } from "./geometry";
import { isFirst, isLast, isWord, isWordy, looksLikeName } from "./names";

interface Spot { line: Line; index: number }
/** Text on one level. Pieces that sit far apart are split by a tab. */
interface Row { text: string; digits: string; spots: (Spot | null)[]; lines: Line[]; cells: Cell[] }
interface Cell { row: Row; start: number; end: number; x0: number; x1: number; y: number; h: number }
interface Hit { row: Row; start: number; end: number; kind: Exclude<Kind, "face" | "code" | "manual">; reason: string }

export function findPrivateText(lines: Line[]): Found[] {
  const rows = makeRows(lines), hits: Hit[] = [];
  for (const row of rows) hits.push(...numbers(row), ...emails(row), ...names(row));
  hits.push(...labelled(rows), ...addresses(rows), ...signOffs(rows));
  hits.push(...repeats(rows, hits));
  return toBoxes(hits);
}

/* ---------- Layout ---------- */

export function makeRows(lines: Line[]): Row[] {
  if (!lines.length) return [];
  // Work in the direction the text runs, so a tilted page still has straight rows.
  // Take the direction shared by most of the text, by size, so scraps in the background don't count for much.
  const long = lines.filter((l) => l.w > l.h * 3);
  let tilt = 0, most = 0;
  for (const l of long) {
    const near = long.filter((o) => Math.abs(o.angle - l.angle) < 0.06), size = near.reduce((n, o) => n + o.w * o.h, 0);
    if (size > most) { most = size; tilt = near.reduce((n, o) => n + o.angle * o.w * o.h, 0) / size; }
  }
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const placed = lines.map((line) => ({ line, u: line.x * c + line.y * s, v: line.y * c - line.x * s })).sort((a, b) => a.u - a.line.w / 2 - (b.u - b.line.w / 2));
  const groups: (typeof placed)[] = [];
  for (const p of placed) {
    let best: typeof placed | null = null, close = Infinity;
    for (const g of groups) {
      const q = g[g.length - 1], d = q.line.angle - tilt, gap = p.u - p.line.w / 2 - (q.u + q.line.w / 2);
      // Follow the slope of the last piece, because folded paper bends its rows.
      const off = Math.abs(p.v - (q.v + Math.sin(d) * (p.u - q.u)));
      if (gap > -0.8 * q.line.h && off < 0.45 * Math.min(p.line.h, q.line.h) && Math.max(p.line.h, q.line.h) < 2.2 * Math.min(p.line.h, q.line.h) && off < close) { best = g; close = off; }
    }
    if (best) best.push(p); else groups.push([p]);
  }
  return groups.map((g) => {
    const row: Row = { text: "", digits: "", spots: [], lines: g.map((p) => p.line), cells: [] };
    g.forEach((p, i) => {
      const prev = g[i - 1], gap = prev ? p.u - p.line.w / 2 - (prev.u + prev.line.w / 2) : 0, near = prev && gap < 0.9 * p.line.h;
      if (prev) { row.text += near ? " " : "\t"; row.spots.push(null); }
      const start = row.text.length;
      for (let k = 0; k < p.line.text.length; k++) { row.text += p.line.text[k]; row.spots.push({ line: p.line, index: k }); }
      if (near) { const cell = row.cells[row.cells.length - 1]; cell.end = row.text.length; cell.x1 = p.u + p.line.w / 2; }
      else row.cells.push({ row, start, end: row.text.length, x0: p.u - p.line.w / 2, x1: p.u + p.line.w / 2, y: p.v, h: p.line.h });
    });
    row.digits = asDigits(row.text);
    return row;
  }).sort((a, b) => a.cells[0].y - b.cells[0].y);
}

/** Letters the reader often mistakes for digits, corrected only when they sit among digits. */
export function asDigits(text: string): string {
  const swap: Record<string, string> = { O: "0", o: "0", Q: "0", D: "0", l: "1", I: "1", "|": "1", S: "5", B: "8", Z: "2" };
  const out = [...text];
  for (let i = 0; i < out.length; i++) {
    if (!(out[i] in swap)) continue;
    const near = text.slice(Math.max(0, i - 3), i) + text.slice(i + 1, i + 4);
    if (near.replace(/\D/g, "").length >= 3 && !/[A-Za-z]/.test(near.replace(/[OoQDlISBZ]/g, ""))) out[i] = swap[out[i]];
  }
  return out.join("");
}

const cellText = (c: Cell) => c.row.text.slice(c.start, c.end);
const below = (rows: Row[], c: Cell, reach = 2.4): Cell | null => {
  let best: Cell | null = null;
  for (const r of rows) for (const o of r.cells) {
    const d = o.y - c.y;
    if (d > 0.6 * c.h && d < reach * Math.max(c.h, o.h) && o.x0 < c.x1 && o.x1 > c.x0 && Math.abs(o.x0 - c.x0) < 3 * Math.max(c.h, o.h) && (!best || o.y < best.y)) best = o;
  }
  return best;
};

/* ---------- Numbers ---------- */

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
const DATE = new RegExp(`\\d{1,2}\\s?[./\\-]\\s?\\d{1,2}\\s?[./\\-]\\s?\\d{2,4}|\\d{4}\\s?[./\\-]\\s?\\d{1,2}\\s?[./\\-]\\s?\\d{1,2}|\\d{1,2}(?:st|nd|rd|th)?\\s?${MONTH}\\.?,?\\s?\\d{2,4}|${MONTH}\\.?\\s?\\d{1,2}(?:st|nd|rd|th)?,?\\s?\\d{4}|\\d{1,2}\\s?[-/]\\s?${MONTH}\\s?[-/]\\s?\\d{2,4}`, "i");

function* all(re: RegExp, text: string) { yield* text.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`)); }

const PHONE_LABEL = /(?:phone|tel(?:ephone)?|mobile|cell|fax|call|text|ring|whatsapp|contact(?: no| number)?|sms|dial)\b[^\d+(]{0,14}$/i;

export function numbers(row: Row): Hit[] {
  const out: Hit[] = [], t = row.digits;
  const add = (kind: Hit["kind"], m: { index: number; 0: string }, reason: string) => {
    const lead = m[0].length - m[0].trimStart().length;
    out.push({ row, kind, start: m.index + lead, end: m.index + m[0].trimEnd().length, reason });
  };
  const taken = (m: RegExpMatchArray) => out.some((h) => m.index! < h.end && m.index! + m[0].length > h.start);

  for (const m of all(/(?<![A-Za-z0-9])[A-Z]{2}\s?\d{2}(?:[ \t]?[A-Z0-9]){11,30}(?![A-Za-z0-9])/, t)) {
    if (iban(m[0])) add("number", m as never, "Bank account number (IBAN), check digits match");
    else if (m[0].replace(/\D/g, "").length >= 12) add("number", m as never, "Looks like a bank account number (IBAN)");
  }
  for (const m of all(/(?<![\d.,$€£])(?:\d{4}[ \t\-–.]{1,3}\d{4}[ \t\-–.]{1,3}\d{4}[ \t\-–.]{1,3}\d{4}(?:[ \-–]\d{3})?|3\d{3}[ \t\-–.]{1,3}\d{6}[ \t\-–.]{1,3}\d{5}|\d(?:[ \-–]?\d){12,18})(?![\d])/, t)) {
    if (taken(m)) continue;
    const d = m[0].replace(/\D/g, "");
    if (luhn(d)) add("number", m as never, "Card number, check digit matches");
    else if (/^\d{4}[ \t\-–.]+\d{4}[ \t\-–.]+\d{4}[ \t\-–.]+\d{4}$/.test(m[0]) || /^3\d{3}[ \t\-–]+\d{6}[ \t\-–]+\d{5}$/.test(m[0])) add("number", m as never, "Looks like a card number, check digit does not match");
  }
  for (const m of all(/(?<![\d\-])\d{3}[ ]?[-–][ ]?\d{2}[ ]?[-–][ ]?\d{4}(?![\d\-])/, t)) if (!taken(m)) add("number", m as never, "Looks like a US Social Security number");
  for (const m of all(/(?<![A-Z0-9])[A-Z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D](?![A-Z0-9])/, t)) if (!taken(m)) add("number", m as never, "Looks like a UK National Insurance number");
  for (const m of all(/[A-Z0-9<]{2,}<{2,}[A-Z0-9<]*|(?=[A-Z0-9<]*<)(?=[A-Z0-9<]*\d{5})[A-Z0-9<]{20,}/, row.text.replace(/ /g, "<"))) if (m[0].length > 14 && !taken(m)) add("number", m as never, "Machine-readable strip of an ID");

  const phone = /(?<![\d.,$€£#A-Za-z])(?:(?:\+|00)\s?\d{1,3}[ .\-–]?(?:\(0\)[ ]?)?)?(?:\(\d{2,5}\)|\d{2,5})(?:[ .\-–/]{0,2}\d{2,5}){1,4}(?!\d)/;
  for (const m of all(phone, t)) {
    if (taken(m)) continue;
    const raw = m[0], d = raw.replace(/\D/g, ""), before = t.slice(0, m.index), label = PHONE_LABEL.test(before);
    const shaped = /^\(\d{3}\)\s?\d{3}[ .\-–]?\d{4}$/.test(raw) || /^(?:1[ .\-–])?\d{3}([ .\-–])\d{3}[ .\-–]\d{4}$/.test(raw) || (/^(?:\+|00\s?\d{1,3}[ .\-–])/.test(raw) && d.length >= 8 && d.length <= 15)
      || (/^\(?0\d{2,4}\)?[ \-–]/.test(raw) && d.length >= 10 && d.length <= 11 && !DATE.test(raw));
    if (shaped || (label && d.length >= 7 && d.length <= 15 && !DATE.test(raw))) add("phone", m as never, "Phone number");
  }
  return out;
}

function emails(row: Row): Hit[] {
  const out: Hit[] = [];
  for (const m of all(/[A-Za-z0-9._%+\-]+\s?[@©®]\s?[A-Za-z0-9\-]+(?:\s?[.,]\s?[A-Za-z0-9\-]{2,})+/, row.text)) out.push({ row, kind: "email", start: m.index!, end: m.index! + m[0].length, reason: "Email address" });
  for (const m of all(/[A-Za-z0-9._%+\-]{2,}[@][A-Za-z0-9\-]{3,}/, row.text)) if (!out.some((h) => h.start < m.index! + m[0].length && h.end > m.index!)) out.push({ row, kind: "email", start: m.index!, end: m.index! + m[0].length, reason: "Email address" });
  return out;
}

/* ---------- Labels, such as "Name:" or "Account number" ---------- */

type Want = { label: RegExp; kind: Hit["kind"]; reason: string; value: (s: string, digits: string) => [number, number] | null };

const range = (m: RegExpMatchArray | null): [number, number] | null => (m && m[0].trim() ? [m.index! + m[0].length - m[0].trimStart().length, m.index! + m[0].trimEnd().length] : null);
const WORD = String.raw`\p{Lu}[\p{L}'’.\-]*`;

/** The capitalised words at the start of a value, stopping at ordinary words. */
function person(s: string, sure: boolean): [number, number] | null {
  const m = s.match(new RegExp(String.raw`^\s*(?:(?:[Mm][Rr]|[Mm][Rr][Ss]|[Mm][Ss]|[Mm]iss|MISS|[Mm]x|[Dd][Rr]|[Pp]rof)\b\.?\s*)?${WORD}(?:[ ,]{1,2}(?:(?:de|da|di|del|der|van|von|la|bin|al|el|dos|du)\s)*${WORD}){0,4}`, "u"));
  if (!m) return null;
  const words = m[0].trim().split(/[ ,]+/), names = words.filter((w) => w.replace(/\W/g, "").length > 1 && looksLikeName(w));
  const known = words.length > 1 && isFirst(words[0]) && isLast(words[1]); // "Rose Park" can still be a person.
  if (!known && (!names.length || (!sure && !names.some((w) => isFirst(w) || (words.length > 1 && isLast(w)))))) return null;
  if (!known && !looksLikeName(words[0]) && !isFirst(words[0]) && !/^(?:mr|mrs|ms|miss|mx|dr|prof)\b/i.test(words[0])) return null;
  let end = m.index! + m[0].trimEnd().length;
  // Drop trailing ordinary words, such as "Priya Raman Date".
  for (let i = words.length - 1; i > 0 && isWord(words[i]) && !isLast(words[i]); i--) end = s.lastIndexOf(words[i], end - 1);
  return range(Object.assign([s.slice(0, end).replace(/[\s,.:]+$/, "")], { index: 0 }) as unknown as RegExpMatchArray);
}

const idValue = (s: string, d: string) => {
  const m = d.match(/^[\s#:.]*(?:no\.?|number)?[\s#:.]*([A-Z0-9][A-Z0-9*]*(?:[ \-–/.]?[A-Z0-9*]{1,}){0,7})/i);
  if (!m || m[1].replace(/\D/g, "").length < 4) return null;
  // Stop before the next ordinary word on the same line.
  const start = m[0].length - m[1].length, parts = [...s.slice(start, m[0].length).matchAll(/[^\s]+/g)];
  let end = start;
  for (const p of parts) { if (!/\d/.test(p[0]) && p[0].length > 2) break; end = start + p.index + p[0].length; }
  return end > start && s.slice(start, end).length >= 4 ? ([start, end] as [number, number]) : null;
};

const NO = String.raw`\s*(?:no\b\.?|[nm]um[bh]er|num\b\.?|nr\b\.?|#|n°|№|id|code)`;
const LABELS: Want[] = [
  { label: /(?:date\s*of\s*b[il1]\w{1,4}|birth\s*date|d\.?\s?o\.?\s?b\b\.?|birthday|\bborn(?:\s*on)?|geburtsdatum|date de naissance|fecha de nacimiento)/i, kind: "birth", reason: "Date next to a birth date label", value: (_, d) => range(d.match(DATE)) },
  { label: new RegExp(String.raw`(?:\b(?:account|acct|a\/c|routing|aba|sort|passport|licen[cs]e|driver'?s?\s*licen[cs]e|dl|id(?:entity|entification)?(?:\s*card)?|personal|member(?:ship)?|policy|subscriber|patient|medical\s*record|student|employee|staff|badge|customer|client|card|national\s*insurance|social\s*security|insurance|tax(?:payer)?|nhs|medicare|medicaid|document|voter|visa|claim|beneficiary|loyalty|frequent\s*flyer|case)${NO})(?![a-z])`, "i"), kind: "number", reason: "Number next to an account or ID label", value: idValue },
  { label: /\b(?:ssn|mrn|nhs|iban|nino|acct|itin|ein|passport|licen[cs]e|social security|national insurance|a\/c)\b/i, kind: "number", reason: "Number next to an account or ID label", value: idValue },
  { label: /\b(?:e-?mail(?:\s*address)?)\b/i, kind: "email", reason: "Text next to an email label", value: (s) => range(s.match(/^[\s:.]*([A-Za-z0-9._%+\-]{3,}\s?[@©®.]\s?[A-Za-z0-9.\-]{4,})/)) },
  { label: /\b(?:tel(?:ephone)?|(?:home|work|cell|mobile|daytime|evening)?\s*(?:phone|mobile|cell))(?:\s*(?:no\b\.?|number))?/i, kind: "phone", reason: "Number next to a phone label", value: (_, d) => { const r = range(d.match(/[+(]?\d(?:[\s().\-–]{0,2}\d){6,14}/)); return r && r[0] < 8 ? r : null; } },
  { label: /\b(?:full\s*name|first\s*name|last\s*name|middle\s*name|given\s*names?|forenames?|surname|family\s*name|maiden\s*name|name(?:\s*of\s*\w+)?|name\s*on\s*card|card\s*holder|cardholder(?:\s*name)?|account\s*holder|policy\s*holder|policyholder|(?:tenant|landlord|lessee|patient|employee|passenger|applicant|student|insured|beneficiary|customer|member|guest)(?:'?s?\s*(?:full\s*)?name)?|next\s*of\s*kin|emergency\s*contact|my\s*name\s*is|payee|recipient|resident|parent|guardian|teacher|physician|doctor|witness|signed\s*by|prepared\s*by|issued\s*to|sold\s*to|bill(?:ed)?\s*to|ship(?:ped)?\s*to|deliver\s*to|pay\s*to\s*the\s*order\s*of|attn\.?|attention)(?![a-z])/i, kind: "name", reason: "Name next to a label", value: (s) => person(s.replace(/^[\s:.#\-–]+/, (x) => " ".repeat(x.length)), true) },
  { label: /(?:^|\t)\s*(?:to|from|contact|dear|hi|hello|hey|host|guest|agent|manager|driver|cashier|server|served\s*by|nurse|by|customer|client|member|visitor|coach|attendee|speaker)(?![a-z])/i, kind: "name", reason: "Name next to a label", value: (s) => person(s.replace(/^[\s:.#\-–]+/, (x) => " ".repeat(x.length)), false) },
];

function labelled(rows: Row[]): Hit[] {
  const out: Hit[] = [];
  for (const row of rows) for (const want of LABELS) for (const m of all(want.label, row.text)) {
    const at = m.index! + m[0].length, cell = row.cells.find((c) => at > c.start && at <= c.end);
    if (!cell) continue;
    const start = m.index! + m[0].length - m[0].trimStart().length;
    const push = (r: Row, from: number, to: number) => {
      const v = want.value(r.text.slice(from, to), r.digits.slice(from, to));
      if (!v) return false;
      const d = r.digits.slice(from + v[0], from + v[1]).replace(/\D/g, "");
      const reason = /routing|aba/i.test(m[0]) && routing(d) ? "Bank routing number, check digit matches" : want.reason;
      out.push({ row: r, kind: want.kind, start: from + v[0], end: from + v[1], reason });
      return true;
    };
    // First the rest of the same piece of text, then the piece to the right, then the one below.
    const rest = row.text.slice(at, cell.end);
    // A label inside a sentence is not a label. It must start its piece of text, or be followed by a colon.
    const clear = start - cell.start < 2 || /^\s*(?:\(.*?\))?\s*[:#]/.test(rest) || /[.;,|)]\s*$/.test(row.text.slice(cell.start, start)) || want.kind !== "name";
    if (!clear) continue;
    if (/[A-Za-z0-9]/.test(rest.replace(/^\s*\(.*?\)/, "")) && push(row, at, cell.end)) continue;
    if (/[A-Za-z0-9]{3}/.test(rest.replace(/\(.*?\)/, "")) && want.kind === "name") continue;
    const right = row.cells[row.cells.indexOf(cell) + 1], under = below(rows, cell);
    if (right && !isLabel(cellText(right)) && push(right.row, right.start, right.end)) continue;
    if (under && !isLabel(cellText(under))) push(under.row, under.start, under.end);
  }
  return out;
}

const isLabel = (s: string) => /:\s*$/.test(s) || LABELS.slice(0, 6).some((l) => { const m = s.match(l.label); return !!m && m.index! < 2 && s.trim().length - m[0].length < 4; });

/* ---------- Names ---------- */

interface Token { text: string; start: number; end: number }

/** Splits on spaces, and also where the reader has joined two words, as in "PriyaRaman". */
function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/[^\s,;:()/|"“”]+/g)) {
    let from = 0;
    for (const j of m[0].matchAll(/(?<=\p{Ll}{2})(?=\p{Lu}\p{Ll}{2})/gu)) {
      if (/^(?:Mac|Mc|De|La|Le|Van|Von|Di|Fitz)$/.test(m[0].slice(from, j.index))) continue;
      out.push({ text: m[0].slice(from, j.index), start: m.index + from, end: m.index + j.index });
      from = j.index;
    }
    out.push({ text: m[0].slice(from), start: m.index + from, end: m.index + m[0].length });
  }
  return out;
}

const STREET = /^(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|court|ct|boulevard|blvd|way|place|pl|terrace|close|crescent|square|highway|hwy|parkway|pkwy|circle|row|gardens|grove|mews|park|bridge|station|airport|hotel|university|college|school|hospital|museum|theatre|theater|library|church|center|centre|foundation|institute|bakery|cafe|coffee|bank|clinic|ltd|inc|llc|co|group|partners|county|bay|beach|island|hall|house|garage|stores?|shop|market|farm|motors|pharmacy|studio|gallery|festival|awards?|prize|cup)\.?$/i;
const cap = (s: string) => /^\p{Lu}[\p{L}'’\-]+\.?$/u.test(s);

function names(row: Row): Hit[] {
  const out: Hit[] = [], t = tokens(row.text);
  const glued = (a: Token, b: Token) => /^[ .]{0,2}$/.test(row.text.slice(a.end, b.start));
  for (const m of all(new RegExp(String.raw`(?<!\p{L})(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Professor|MR|MRS|MS|DR)\b\.?\s?${WORD}(?: ${WORD}){0,2}`, "u"), row.text)) {
    const parts = m[0].replace(/^\w+\.?\s?/, "").split(" ");
    if (isWordy(parts[0]) && !isLast(parts[0])) continue;
    let n = parts.length;
    while (n > 1 && (isWord(parts[n - 1]) || STREET.test(parts[n - 1])) && !(isLast(parts[n - 1]) && !isWordy(parts[n - 1]))) n--;
    out.push({ row, kind: "name", start: m.index!, end: m.index! + m[0].length - parts.slice(n).reduce((s, p) => s + p.length + 1, 0), reason: "Name after a title" });
  }
  for (let i = 0; i < t.length; i++) {
    if (!cap(t[i].text) || !isFirst(t[i].text)) continue;
    let j = i + 1;
    while (j < t.length && j < i + 4 && glued(t[j - 1], t[j]) && (/^\p{Lu}\.?$/u.test(t[j].text) || /^(?:de|da|di|del|der|van|von|la|bin|al|el|dos|du)$/i.test(t[j].text))) j++;
    // More given names or surnames can follow, as in "Ana Maria Lopez Ruiz".
    let k = j;
    while (k < t.length && k < i + 5 && glued(t[k - 1], t[k]) && cap(t[k].text) && !STREET.test(t[k].text) && (isLast(t[k].text) || isFirst(t[k].text) || !isWord(t[k].text)) && !(k > j && isWordy(t[k].text))) k++;
    if (k === j) continue;
    const lastName = t[k - 1].text, next = t[k];
    if (next && glued(t[k - 1], next) && STREET.test(next.text)) continue;
    if (i > 0 && glued(t[i - 1], t[i]) && /^\d+[A-Za-z]?$/.test(t[i - 1].text) && next && STREET.test(next.text)) continue;
    if (isWordy(t[i].text) && (isWordy(lastName) || !isLast(lastName))) continue;
    if (isWordy(lastName) && !isLast(lastName)) continue;
    if (!isLast(lastName) && !isFirst(lastName) && (lastName.length < 3 || isWord(lastName))) continue;
    out.push({ row, kind: "name", start: t[i].start, end: t[k - 1].end, reason: "First name and surname" });
    i = k - 1;
  }
  // A piece of text that holds nothing but two to four names, with a first name the lists don't know, as in "Mei Lin Chow".
  for (const c of row.cells) {
    const s = cellText(c), w = s.trim().split(" ");
    if (w.length < 2 || w.length > 4 || !w.every((x) => cap(x) && !isWord(x) && !STREET.test(x)) || !w.some((x) => isFirst(x) || isLast(x)) || out.some((h) => h.start < c.end && h.end > c.start)) continue;
    out.push({ row, kind: "name", start: c.start + s.length - s.trimStart().length, end: c.start + s.trimEnd().length, reason: "Looks like a full name" });
  }
  // The same inside a sentence, when the lists know every part.
  for (const m of all(new RegExp(String.raw`(?<!\p{L})${WORD}(?: ${WORD}){1,3}(?!\p{L})`, "u"), row.text)) {
    const w = m[0].split(" ");
    if (w.every((x) => cap(x) && !isWord(x) && (isFirst(x) || isLast(x))) && !out.some((h) => h.start < m.index! + m[0].length && h.end > m.index!)) out.push({ row, kind: "name", start: m.index!, end: m.index! + m[0].length, reason: "Looks like a full name" });
  }
  // A name right before a phone number or email, as in "Questions? Mei Lin Chow, 555 0123".
  for (const m of all(new RegExp(String.raw`(?<!\p{L})${WORD}(?: ${WORD}){1,3}(?=,? ?(?:\(?\+?\d[\d ().\-]{6}|\S+@))`, "u"), row.text))
    if (!out.some((h) => h.start < m.index! + m[0].length && h.end > m.index!) && m[0].split(" ").every((x) => cap(x) && !isWord(x) && !STREET.test(x)) && m[0].split(" ").some((x) => isFirst(x) || isLast(x)))
      out.push({ row, kind: "name", start: m.index!, end: m.index! + m[0].length, reason: "Name before contact details" });
  // "RAMAN, Priya"
  for (const m of all(new RegExp(String.raw`(?<![\p{L}\d])(${WORD}), ?(${WORD})(?!\p{L})`, "u"), row.text))
    if (isFirst(m[2]) && !isWord(m[1]) && !isWordy(m[2]) && /^[\p{Lu}'’\-]+$/u.test(m[1])) out.push({ row, kind: "name", start: m.index!, end: m.index! + m[0].length, reason: "Surname and first name" });
  return out;
}

function signOffs(rows: Row[]): Hit[] {
  const out: Hit[] = [];
  for (const row of rows) for (const cell of row.cells) {
    if (!/^\s*(?:(?:kind|best|warm|many|yours|with)\s*)*(?:regards|wishes|sincerely|faithfully|truly|thanks|thank you|cheers|love|best)(?:\s+(?:and\s+)?(?:regards|wishes|again|you))?\s*[,.!]?\s*$/i.test(cellText(cell))) continue;
    const next = below(rows, cell, 5);
    const v = next && person(cellText(next), false);
    if (next && v) out.push({ row: next.row, kind: "name", start: next.start + v[0], end: next.start + v[1], reason: "Name under a sign-off" });
  }
  return out;
}

/** Once a full name is known, its parts are private everywhere else on the page. */
function repeats(rows: Row[], hits: Hit[]): Hit[] {
  const known = new Set<string>(), out: Hit[] = [];
  for (const h of hits) if (h.kind === "name")
    for (const w of tokens(h.row.text.slice(h.start, h.end))) if (w.text.length > 2 && cap(w.text) && !isWord(w.text)) known.add(w.text.toLowerCase().replace(/\.$/, ""));
  for (const row of rows) for (const w of tokens(row.text)) {
    const bare = w.text.replace(/['’]s$|[.!?]+$/g, "");
    if (cap(bare) && known.has(bare.toLowerCase()) && !hits.some((h) => h.row === row && h.start <= w.start && h.end >= w.start + bare.length))
      out.push({ row, kind: "name", start: w.start, end: w.start + bare.length, reason: "Part of a name found elsewhere on the page" });
  }
  return out;
}

/* ---------- Addresses ---------- */

const TYPE = String.raw`(?:street|str|st|avenue|ave|av|road|rd|lane|ln|drive|dr|court|ct|boulevard|blvd|way|place|pl|terrace|ter|close|crescent|cres|square|sq|highway|hwy|parkway|pkwy|circle|cir|row|gardens|gdns|grove|mews|hill|trail|trl|loop|walk|green|quay|alley|path|rise|view|heights|ridge|wharf|plaza)`;
const STREETS = [
  new RegExp(String.raw`(?<![\d$€£.,/\-])\d{1,5}[A-Za-z]?(?:\s?[-–/]\s?\d{1,4})?,?\s?(?:(?:N|S|E|W|NE|NW|SE|SW|North|South|East|West)\.?\s)?(?:(?:[A-Z][\p{L}'’.\-]*|\d{1,3}(?:st|nd|rd|th)|of|the)\s?){1,4}\b${TYPE}\b\.?(?:\s(?:N|S|E|W|NE|NW|SE|SW)\b\.?)?`, "iu"),
  /\b(?:P\.?\s?O\.?\s?Box|PO Box)\s?\d{1,6}/i,
  /\p{Lu}[\p{L}.\-]*(?:stra(?:ß|ss|b|B)e|str\.|weg|platz|allee|gasse|straat|laan)\s?\d{1,4}\s?[a-z]?\b/u,
  /\b(?:Rue|Calle|Via|Avenida|Av\.|Rua|Plaza|Piazza|Paseo)\s(?:\p{L}[\p{L}'’.\-]*\s?){1,5},?\s?\d{1,4}\b/u,
  /\b\d{1,4},?\s(?:rue|avenue|boulevard|place)\s(?:\p{L}[\p{L}'’.\-]*\s?){1,5}/iu,
];
const ZIP = new RegExp([
  String.raw`(?:\p{Lu}[\p{L}.'’\-]+\s?){1,3},?\s?(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])[ .,]{0,2}\d{5}(?:-\d{4})?(?!\d)`,
  String.raw`(?:(?:\p{Lu}[\p{L}.'’\-]+[\s,]{1,2}){0,3})(?<![A-Z0-9])(?!SPF|USB|MP3)[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-HJ-NP-UW-Z]{2}(?![A-Z0-9])`,
  String.raw`(?<![\d$€£.,\-])\d{5}\s\p{Lu}\p{Ll}{3,}(?:\s\p{Lu}\p{Ll}+)?`,
].join("|"), "u");
const FLAT = /^\s*(?:apt|apartment|flat|unit|suite|ste|floor|fl|room|bldg|building|block)\b\.?\s?#?\s?\w{1,5}\s*,?\s*$/i;
const PLACE = /^\s*\p{Lu}[\p{L}.'’\-]+(?:[\s,]+\p{Lu}[\p{L}.'’\-]+){0,4}\s*,?\s*$/u;

function addresses(rows: Row[]): Hit[] {
  const out: Hit[] = [], cells = rows.flatMap((r) => r.cells);
  const add = (c: Cell, from: number, to: number, reason: string) => out.push({ row: c.row, kind: "address", start: c.start + from, end: c.start + to, reason });
  const has = (c: Cell) => out.some((h) => h.row === c.row && h.start < c.end && h.end > c.start);
  for (const c of cells) {
    const s = cellText(c);
    let m: RegExpMatchArray | null = null;
    for (const re of STREETS) { m = s.match(re); if (m) break; }
    if (m) {
      // Take the rest of the line while it still looks like an address: flat, town, postcode.
      let end = m.index! + m[0].trimEnd().length;
      const rest = s.slice(end), zip = rest.match(ZIP);
      if (zip && zip.index! < 40) end += zip.index! + zip[0].length;
      else { const more = rest.match(/^\s*,?\s*(?:apt|apartment|flat|unit|suite|ste|floor|#)\.?\s?#?\s?\w{1,5}/i) ?? rest.match(/^\s*,\s*\p{Lu}[\p{L}.'’\-]+(?:\s\p{Lu}[\p{L}.'’\-]+)?/u); if (more) end += more[0].length; }
      add(c, m.index!, end, "Street address");
      // Then the lines below it, up to the postcode.
      let at = c;
      const held: Cell[] = [];
      for (let i = 0; i < 4; i++) {
        const next = below(rows, at);
        if (!next) break;
        const text = cellText(next), z = text.match(ZIP);
        if (z) { for (const h of held) add(h, 0, h.end - h.start, "Part of an address"); add(next, z.index!, z.index! + z[0].trimEnd().length, "Town and postcode"); break; }
        if (FLAT.test(text) || (PLACE.test(text) && !isLabel(text))) held.push(next); else break;
        at = next;
      }
      if (held[0] && FLAT.test(cellText(held[0])) && !has(held[0])) add(held[0], 0, held[0].end - held[0].start, "Part of an address");
    }
  }
  for (const c of cells) {
    if (has(c)) continue;
    const s = cellText(c), z = s.match(ZIP);
    const l = s.match(/^\s*(?:(?:home|postal|mailing|street|billing|shipping|delivery|current|permanent)\s*)?(?:address|residence)\s*[:.]?\s*/i);
    if (l) {
      const value = s.length - l[0].length > 5 ? { c, from: l[0].length } : (() => { const r = c.row.cells[c.row.cells.indexOf(c) + 1] ?? below(rows, c); return r && { c: r, from: 0 }; })();
      if (value && !has(value.c) && /\d/.test(cellText(value.c)) && !/@/.test(cellText(value.c))) add(value.c, value.from, value.c.end - value.c.start, "Text next to an address label");
    }
    if (z && !has(c)) add(c, z.index!, z.index! + z[0].trimEnd().length, "Town and postcode");
  }
  return out;
}

/* ---------- From text back to the picture ---------- */

function toBoxes(hits: Hit[]): Found[] {
  // Where two rules mark the same letters, keep one box with the first, more certain reason.
  const merged: Hit[] = [];
  for (const h of hits) {
    if (h.end <= h.start) continue;
    const same = merged.find((o) => o.row === h.row && h.start < o.end && h.end > o.start);
    if (same) { same.start = Math.min(same.start, h.start); same.end = Math.max(same.end, h.end); } else merged.push({ ...h });
  }
  const out: Found[] = [];
  for (const h of merged) {
    const parts = new Map<Line, [number, number]>();
    for (let i = h.start; i < h.end; i++) {
      const s = h.row.spots[i];
      if (!s) continue;
      const p = parts.get(s.line);
      if (p) p[1] = s.index; else parts.set(s.line, [s.index, s.index]);
    }
    for (const [line, [a, b]] of parts) {
      const edge = (i: number) => (i < 0 ? 0 : i >= line.at.length - 1 ? 1 : (line.at[i] + line.at[i + 1]) / 2);
      out.push({ kind: h.kind, reason: h.reason, text: h.row.text.slice(h.start, h.end).replace(/\s+/g, " "), ...slice(line, edge(a - 1), edge(b), line.h * 0.22, line.h * 0.04) });
    }
  }
  return out;
}

