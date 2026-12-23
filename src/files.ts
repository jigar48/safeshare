// Opens pictures and PDFs, and saves covered copies. Nothing here touches the network with your file.
import type { Rect } from "./types";
import { corners } from "./detect/geometry";

export interface Page { canvas: HTMLCanvasElement }
export interface Opened { kind: "image" | "pdf"; type: string; pages: Page[] }

/** Phones refuse canvases much larger than this. */
const MAX_PIXELS = 16_000_000, MAX_SIDE = 8192, MAX_PAGES = 30, PDF_SIDE = 2200;

export class FileProblem extends Error {}

const canvas = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

export async function openFile(file: Blob): Promise<Opened> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer()), text = String.fromCharCode(...head);
  if (text.includes("%PDF-")) return { kind: "pdf", type: "application/pdf", pages: await openPdf(file) };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new FileProblem(/ftyp(heic|heix|mif1|heim)/.test(text) ? "This browser can't open HEIC photos. Save it as JPG first, or open this page in Safari." : "This file could not be opened. Try a JPG, PNG, WebP or PDF.");
  }
  const k = Math.min(1, Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)), MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const c = canvas(bitmap.width * k, bitmap.height * k), g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  const png = text.startsWith("\x89PNG");
  return { kind: "image", type: png ? "image/png" : "image/jpeg", pages: [{ canvas: c }] };
}

async function openPdf(file: Blob): Promise<Page[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs"), base = new URL(`${import.meta.env.BASE_URL}engine/pdf/`, location.origin).href;
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), wasmUrl: `${base}wasm/`, standardFontDataUrl: `${base}standard_fonts/`, cMapUrl: `${base}cmaps/`, iccUrl: `${base}iccs/`, cMapPacked: true });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    throw new FileProblem((e as Error).name === "PasswordException" ? "This PDF has a password. Save a copy without one first." : "This PDF could not be opened.");
  }
  if (doc.numPages > MAX_PAGES) { await task.destroy(); throw new FileProblem(`This PDF has ${doc.numPages} pages. The limit is ${MAX_PAGES}, so it fits in memory. Split it first.`); }
  const pages: Page[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i), one = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: PDF_SIDE / Math.max(one.width, one.height) }), c = canvas(viewport.width, viewport.height);
    await page.render({ canvas: c, viewport, background: "#ffffff" }).promise;
    pages.push({ canvas: c });
  }
  await task.destroy();
  return pages;
}

export function paint(g: CanvasRenderingContext2D, boxes: Rect[]) {
  g.fillStyle = "#000000";
  for (const b of boxes) {
    g.beginPath();
    for (const [x, y] of corners(b)) g.lineTo(x, y);
    g.closePath();
    g.fill();
  }
}

/** A new picture with the blocks painted over the pixels. It is encoded from scratch, so no hidden data comes along. */
export async function cover(page: Page, boxes: Rect[], type: string): Promise<Blob> {
  const c = canvas(page.canvas.width, page.canvas.height), g = c.getContext("2d", { alpha: type === "image/png" })!;
  if (type !== "image/png") { g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(page.canvas, 0, 0);
  paint(g, boxes);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, type, 0.92));
  c.width = c.height = 0;
  if (!blob) throw new FileProblem("The covered copy could not be made. The picture may be too large for this device.");
  return blob;
}

/** A PDF that holds only the covered page pictures: no text, no links, no form fields, no author. */
export function picturePdf(pages: { jpeg: Uint8Array; width: number; height: number }[]): Blob {
  const parts: (string | Uint8Array)[] = [], offsets: number[] = [];
  let size = 0;
  const put = (p: string | Uint8Array) => { parts.push(p); size += p.length; };
  const object = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = size;
    put(`${n} 0 obj\n${body}\n`);
    if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); }
    put("endobj\n");
  };
  const enc = new TextEncoder();
  put("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  pages.forEach((p, i) => {
    const n = 3 + i * 3, k = 842 / Math.max(p.width, p.height), w = (p.width * k).toFixed(2), h = (p.height * k).toFixed(2), content = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /P Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${content.length} >>`, content);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const xref = size, count = offsets.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

export async function save(doc: Opened, boxes: Rect[][]): Promise<{ blob: Blob; name: string }> {
  // The old name may hold a person's name, so the copy gets a plain one.
  if (doc.kind === "image") return { blob: await cover(doc.pages[0], boxes[0], doc.type), name: doc.type === "image/png" ? "covered.png" : "covered.jpg" };
  const pages = [];
  for (const [i, p] of doc.pages.entries()) pages.push({ jpeg: new Uint8Array(await (await cover(p, boxes[i], "image/jpeg")).arrayBuffer()), width: p.canvas.width, height: p.canvas.height });
  return { blob: picturePdf(pages), name: "covered.pdf" };
}
