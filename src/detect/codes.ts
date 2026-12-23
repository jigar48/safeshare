import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import type { Found, Pixels } from "../types";
import { minRect, type Point } from "./geometry";

export const setup = (base: string) =>
  prepareZXingModule({ overrides: { locateFile: (f: string) => (f.endsWith(".wasm") ? `${base}engine/zxing_reader.wasm` : f) }, fireImmediately: true });

export async function findCodes(image: Pixels): Promise<Found[]> {
  const codes = await readBarcodes(image as ImageData, { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, returnErrors: true, maxNumberOfSymbols: 30 });
  const out: Found[] = [];
  for (const c of codes) {
    // A QR code that only fails its checksum is damaged but real. Other failures are usually just patterns.
    const square = /QR|Matrix|Aztec|Maxi/i.test(String(c.format));
    if (!c.isValid && !(/QR/i.test(String(c.format)) && /checksum/i.test(String(c.error)))) continue;
    const p = c.position, r = minRect([p.topLeft, p.topRight, p.bottomRight, p.bottomLeft].map((q) => [q.x, q.y] as Point));
    if (Math.max(r.w, r.h) < 12) continue;
    // Barcode readers report a thin line across a striped code, so make sure the box has some height.
    const tall = Math.max(Math.min(r.w, r.h), square ? 0 : Math.max(r.w, r.h) * 0.3), wide = Math.max(r.w, r.h), pad = wide * 0.06;
    const box = square ? { ...r, w: r.w + 2 * pad, h: r.h + 2 * pad } : r.w > r.h ? { ...r, w: wide + 2 * pad, h: tall + pad } : { ...r, w: tall + pad, h: wide + 2 * pad };
    out.push({ kind: "code", reason: square ? "QR code" : "Barcode", ...box });
  }
  return out;
}
