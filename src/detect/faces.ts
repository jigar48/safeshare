// Finds faces with YuNet. A second pass over enlarged tiles catches small faces in the background.
import * as ort from "onnxruntime-web/wasm";
import type { Found } from "../types";

interface Face { x: number; y: number; w: number; h: number; score: number }

// Chosen on the tuning set. A missed face is worse than one box too many.
const SURE = 0.65;
const TINY = 8; // Pixels. Smaller than this, nobody can be recognised, and leaves start to look like faces.

async function look(model: ort.InferenceSession, bitmap: ImageBitmap, sx: number, sy: number, sw: number, sh: number, k: number): Promise<Face[]> {
  const iw = Math.max(1, Math.round(sw * k)), ih = Math.max(1, Math.round(sh * k)), w = Math.ceil(iw / 32) * 32, h = Math.ceil(ih / 32) * 32;
  const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  c.drawImage(bitmap, sx, sy, sw, sh, 0, 0, iw, ih);
  const { data } = c.getImageData(0, 0, w, h), n = w * h, px = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { px[i] = data[i * 4 + 2]; px[n + i] = data[i * 4 + 1]; px[2 * n + i] = data[i * 4]; }
  const out = await model.run({ input: new ort.Tensor("float32", px, [1, 3, h, w]) }), faces: Face[] = [];
  for (const s of [8, 16, 32]) {
    const cls = out[`cls_${s}`].data as Float32Array, obj = out[`obj_${s}`].data as Float32Array, box = out[`bbox_${s}`].data as Float32Array, cols = w / s;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i])));
      if (score < SURE) continue;
      const bw = Math.exp(box[i * 4 + 2]) * s, bh = Math.exp(box[i * 4 + 3]) * s;
      if (bw / k < TINY) continue;
      const cx = ((i % cols) + box[i * 4]) * s, cy = (Math.floor(i / cols) + box[i * 4 + 1]) * s;
      faces.push({ x: sx + (cx - bw / 2) / k, y: sy + (cy - bh / 2) / k, w: bw / k, h: bh / k, score });
    }
  }
  return faces;
}

export function merge(faces: Face[]): Face[] {
  const out: Face[] = [];
  for (const f of [...faces].sort((a, b) => b.score - a.score)) {
    const same = out.some((g) => {
      const both = Math.max(0, Math.min(f.x + f.w, g.x + g.w) - Math.max(f.x, g.x)) * Math.max(0, Math.min(f.y + f.h, g.y + g.h) - Math.max(f.y, g.y));
      return both / (f.w * f.h + g.w * g.h - both) > 0.3 || both / Math.min(f.w * f.h, g.w * g.h) > 0.7;
    });
    if (!same) out.push(f);
  }
  return out;
}

export async function findFaces(model: ort.InferenceSession, bitmap: ImageBitmap): Promise<Found[]> {
  const { width: W, height: H } = bitmap, long = Math.max(W, H), all: Face[] = [];
  for (const size of [320, 960]) all.push(...await look(model, bitmap, 0, 0, W, H, size / long));
  // Four to six overlapping tiles, each seen at about twice the size.
  const cols = W >= H ? 3 : 2, rows = W >= H ? 2 : 3, tw = Math.ceil(W / (cols - (cols - 1) * 0.2)), th = Math.ceil(H / (rows - (rows - 1) * 0.2));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    all.push(...await look(model, bitmap, Math.min(W - tw, Math.round(c * tw * 0.8)), Math.min(H - th, Math.round(r * th * 0.8)), tw, th, Math.min(2, 1024 / Math.max(tw, th))));
  // Grow each box a little, so the chin, ears and hairline are covered too.
  return merge(all).map((f) => ({
    kind: "face", reason: Math.min(f.w, f.h) < long * 0.04 ? "Small face in the background" : "Face",
    x: f.x + f.w / 2, y: f.y + f.h * 0.47, w: f.w * 1.25, h: f.h * 1.25, angle: 0,
  }));
}
