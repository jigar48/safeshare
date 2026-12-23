import type { Rect } from "../types";

export type Point = [number, number];

export function corners(r: Rect): Point[] {
  const c = Math.cos(r.angle), s = Math.sin(r.angle), w = r.w / 2, h = r.h / 2;
  return ([[-w, -h], [w, -h], [w, h], [-w, h]] as Point[]).map(([x, y]) => [r.x + x * c - y * s, r.y + x * s + y * c]);
}

export function hull(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const q of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

/** The smallest turned box around a set of points. The angle is always between -45 and 45 degrees. */
export function minRect(points: Point[]): Rect {
  const h = hull(points);
  let best: Rect | null = null;
  for (let i = 0; i < h.length; i++) {
    const [ax, ay] = h[i], [bx, by] = h[(i + 1) % h.length], a = Math.atan2(by - ay, bx - ax), c = Math.cos(a), s = Math.sin(a);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of h) {
      const u = x * c + y * s, v = y * c - x * s;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
    }
    const w = x1 - x0, t = y1 - y0;
    if (!best || w * t < best.w * best.h) {
      const u = (x0 + x1) / 2, v = (y0 + y1) / 2;
      best = { x: u * c - v * s, y: u * s + v * c, w, h: t, angle: a };
    }
  }
  if (!best) { const [x, y] = points[0] ?? [0, 0]; return { x, y, w: 0, h: 0, angle: 0 }; }
  return level(best);
}

/** Describes the same box with an angle between -45 and 45 degrees. */
export function level(r: Rect): Rect {
  let { w, h, angle } = r;
  while (angle > Math.PI / 4) { angle -= Math.PI / 2; [w, h] = [h, w]; }
  while (angle <= -Math.PI / 4) { angle += Math.PI / 2; [w, h] = [h, w]; }
  return { x: r.x, y: r.y, w, h, angle };
}

/** The part of a box between two points along its width (0 to 1), made a little larger on each side. */
export function slice(r: Rect, from: number, to: number, padX: number, padY: number): Rect {
  const a = from * r.w - padX, b = to * r.w + padX, d = (a + b) / 2 - r.w / 2;
  return { x: r.x + d * Math.cos(r.angle), y: r.y + d * Math.sin(r.angle), w: b - a, h: r.h + 2 * padY, angle: r.angle };
}
