// Copies the engines from node_modules into public/, so the site serves everything itself.
import { cpSync, mkdirSync, rmSync } from "node:fs";

const from = (p) => new URL(`../node_modules/${p}`, import.meta.url), to = (p) => new URL(`../public/engine/${p}`, import.meta.url);
rmSync(to(""), { recursive: true, force: true });
mkdirSync(to("pdf"), { recursive: true });
for (const f of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) cpSync(from(`onnxruntime-web/dist/${f}`), to(f));
cpSync(from("zxing-wasm/dist/reader/zxing_reader.wasm"), to("zxing_reader.wasm"));
cpSync(from("pdfjs-dist/legacy/build/pdf.worker.min.mjs"), to("pdf/pdf.worker.min.mjs"));
for (const d of ["wasm", "standard_fonts", "cmaps", "iccs"]) cpSync(from(`pdfjs-dist/${d}`), to(`pdf/${d}`), { recursive: true });
