// All the AI runs here, on the device, away from the page so it stays responsive.
import * as ort from "onnxruntime-web/wasm";
import { findCodes, setup } from "./detect/codes";
import { findFaces } from "./detect/faces";
import { findPrivateText } from "./detect/rules";
import { findText, readText, type TextModels } from "./detect/text";
import type { Reply, Request } from "./types";

const base = new URL(import.meta.env.BASE_URL, self.location.origin).href;
const say = (r: Reply) => self.postMessage(r);

ort.env.wasm.wasmPaths = { mjs: `${base}engine/ort-wasm-simd-threaded.mjs`, wasm: `${base}engine/ort-wasm-simd-threaded.wasm` };
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
ort.env.logLevel = "error";

async function load(): Promise<{ text: TextModels; face: ort.InferenceSession }> {
  const bytes = (f: string) => fetch(`${base}models/${f}`).then((r) => { if (!r.ok) throw new Error(`Could not load ${f}`); return r.arrayBuffer(); });
  const [find, read, chars, face] = await Promise.all([bytes("text.onnx"), bytes("read.onnx"), fetch(`${base}models/read.json`).then((r) => r.json() as Promise<string[]>), bytes("face.onnx"), setup(base)]);
  const open = (b: ArrayBuffer) => ort.InferenceSession.create(b, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  return { text: { find: await open(find), read: await open(read), chars }, face: await open(face) };
}

let models: ReturnType<typeof load> | null = null;
const ready = () => (models ??= load().catch((e) => { models = null; throw e; }));
ready().catch(() => {}); // Start early. If it fails, the next picture tries again.

let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<Request>) => { queue = queue.then(() => handle(e.data)); };

async function handle({ id, bitmap }: Request) {
  try {
    say({ id, type: "step", text: "Loading the AI" });
    const m = await ready(), start = performance.now();
    say({ id, type: "step", text: "Looking for faces" });
    const faces = await findFaces(m.face, bitmap);
    say({ id, type: "step", text: "Looking for codes" });
    const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    c.drawImage(bitmap, 0, 0);
    const codes = await findCodes(c.getImageData(0, 0, bitmap.width, bitmap.height));
    say({ id, type: "step", text: "Finding text" });
    const long = Math.max(bitmap.width, bitmap.height), boxes = await findText(m.text, bitmap, Math.min(1600, Math.max(960, long)));
    let shown = -1;
    const lines = await readText(m.text, bitmap, boxes, (d) => { const p = Math.round(d * 10) * 10; if (p !== shown) { shown = p; say({ id, type: "step", text: `Reading text, ${p}%` }); } });
    say({ id, type: "done", found: [...faces, ...findPrivateText(lines), ...codes], lines, ms: performance.now() - start });
  } catch (err) {
    say({ id, type: "error", message: err instanceof Error ? err.message : String(err) });
  } finally {
    bitmap.close();
  }
}
