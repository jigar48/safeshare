// Finds lines of text and reads them, with the PP-OCRv6 models from PaddleOCR.
import * as ort from "onnxruntime-web/wasm";
import type { Line, Rect } from "../types";
import { level, minRect, type Point } from "./geometry";

const THRESHOLD = 0.2, KEEP = 0.4, GROW = 1.5, HEIGHT = 48;

export interface TextModels { find: ort.InferenceSession; read: ort.InferenceSession; chars: string[] }

/** Picture to numbers, in the blue-green-red order the text models expect. */
function tensor(data: Uint8ClampedArray, w: number, h: number, mean: number[], std: number[]): ort.Tensor {
  const out = new Float32Array(3 * w * h), n = w * h;
  for (let c = 0; c < 3; c++) {
    const m = mean[c] * 255, s = 1 / (std[c] * 255);
    for (let i = 0, p = 2 - c, o = c * n; i < n; i++, p += 4) out[o + i] = (data[p] - m) * s;
  }
  return new ort.Tensor("float32", out, [1, 3, h, w]);
}

function draw(w: number, h: number, paint: (c: OffscreenCanvasRenderingContext2D) => void): ImageData {
  const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  paint(c);
  return c.getImageData(0, 0, w, h);
}

export async function findText(m: TextModels, bitmap: ImageBitmap, longSide: number): Promise<Rect[]> {
  const k = longSide / Math.max(bitmap.width, bitmap.height);
  const w = Math.max(32, Math.round((bitmap.width * k) / 32) * 32), h = Math.max(32, Math.round((bitmap.height * k) / 32) * 32);
  const { data } = draw(w, h, (c) => c.drawImage(bitmap, 0, 0, w, h));
  const input = tensor(data, w, h, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
  const map = Object.values(await m.find.run({ [m.find.inputNames[0]]: input }))[0].data as Float32Array;
  return regions(map, w, h).map((r) => ({ ...r, x: (r.x * bitmap.width) / w, y: (r.y * bitmap.height) / h, w: (r.w * bitmap.width) / w, h: (r.h * bitmap.height) / h }));
}

/** Turns the model's heat map into boxes. */
export function regions(map: Float32Array, w: number, h: number): Rect[] {
  const seen = new Uint8Array(w * h), stack: number[] = [], out: Rect[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || map[start] < THRESHOLD) continue;
    let sum = 0, n = 0;
    const ends = new Map<number, [number, number]>();
    stack.push(start); seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w, row = ends.get(y);
      sum += map[i]; n++;
      if (!row) ends.set(y, [x, x]); else { if (x < row[0]) row[0] = x; if (x > row[1]) row[1] = x; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[j] && map[j] >= THRESHOLD) { seen[j] = 1; stack.push(j); }
      }
    }
    if (n < 12 || sum / n < KEEP) continue;
    const edge: Point[] = [];
    for (const [y, [a, b]] of ends) edge.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
    const r = minRect(edge);
    if (Math.min(r.w, r.h) < 3) continue;
    // The model marks the middle of each line. Growing the box brings back the full letters.
    const d = (r.w * r.h * GROW) / (2 * (r.w + r.h));
    out.push({ ...r, w: r.w + 2 * d, h: r.h + 2 * d });
  }
  return out;
}

async function readOne(m: TextModels, bitmap: ImageBitmap, r: Rect): Promise<Line> {
  const inner = Math.max(16, Math.min(3200, Math.round((r.w / r.h) * HEIGHT))), w = Math.ceil(Math.max(inner, 48) / 32) * 32;
  const { data } = draw(w, HEIGHT, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, w, HEIGHT);
    c.scale(inner / r.w, HEIGHT / r.h);
    c.translate(r.w / 2, r.h / 2);
    c.rotate(-r.angle);
    c.beginPath();
    // Only draw the area around the line, which is much faster on a large photo.
    const reach = Math.ceil(Math.hypot(r.w, r.h) / 2) + 2, x = Math.max(0, Math.floor(r.x - reach)), y = Math.max(0, Math.floor(r.y - reach));
    const sw = Math.min(bitmap.width, r.x + reach) - x, sh = Math.min(bitmap.height, r.y + reach) - y;
    if (sw > 0 && sh > 0) c.drawImage(bitmap, x, y, sw, sh, x - r.x, y - r.y, sw, sh);
    if (inner < w) { c.resetTransform(); c.fillStyle = "#808080"; c.fillRect(inner, 0, w - inner, HEIGHT); }
  });
  const result = Object.values(await m.read.run({ [m.read.inputNames[0]]: tensor(data, w, HEIGHT, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]) }))[0];
  const p = result.data as Float32Array, [, steps, size] = result.dims;
  let text = "", last = 0, score = 0;
  const at: number[] = [];
  for (let t = 0; t < steps; t++) {
    let best = 0;
    for (let c = 1; c < size; c++) if (p[t * size + c] > p[t * size + best]) best = c;
    if (best && best !== last) { text += m.chars[best]; at.push(Math.min(1, (((t + 0.5) / steps) * w) / inner)); score += p[t * size + best]; }
    last = best;
  }
  return { ...r, text, at, score: text ? score / text.length : 0 };
}

const turn = (r: Rect, quarter: number): Rect =>
  quarter % 2 ? { ...r, w: r.h, h: r.w, angle: r.angle + (quarter * Math.PI) / 2 } : { ...r, angle: r.angle + (quarter * Math.PI) / 2 };

/** Reads every box. First works out which way up the page is, from its longest lines. */
export async function readText(m: TextModels, bitmap: ImageBitmap, boxes: Rect[], progress: (done: number) => void): Promise<Line[]> {
  boxes = boxes.map(level);
  if (!boxes.length) return [];
  const long = [...boxes].sort((a, b) => Math.max(b.w, b.h) / Math.min(b.w, b.h) - Math.max(a.w, a.h) / Math.min(a.w, a.h));
  const area = (test: (r: Rect) => boolean) => boxes.filter(test).reduce((s, r) => s + Math.max(r.w, r.h), 0);
  const sideways = area((r) => r.h > r.w * 1.5) > area((r) => r.w > r.h * 1.5);
  const sample = long.filter((r) => (sideways ? r.h > r.w : r.w > r.h)).slice(0, 8);
  const trust = async (quarter: number) => {
    let s = 0;
    for (const r of sample) { const l = await readOne(m, bitmap, turn(r, quarter)); s += l.score * Math.min(1, l.text.length / 4); }
    return s / Math.max(1, sample.length);
  };
  const [a, b] = sideways ? [1, 3] : [0, 2];
  const up = await trust(a), page = up > 0.9 || up >= (await trust(b)) ? a : b;
  const lines: Line[] = [];
  for (const [i, r] of boxes.entries()) {
    const wide = sideways ? r.h > r.w * 0.8 : r.w > r.h * 0.67;
    const tries = wide ? [page] : [page, (page + 1) % 4, (page + 3) % 4];
    let best: Line | null = null;
    for (const q of tries) { const l = await readOne(m, bitmap, turn(r, q)); if (!best || l.score * Math.min(3, l.text.length) > best.score * Math.min(3, best.text.length)) best = l; }
    if (best && best.text.trim() && best.score > 0.5) lines.push(best);
    progress((i + 1) / boxes.length);
  }
  return lines;
}
