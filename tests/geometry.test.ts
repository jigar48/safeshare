import { expect, test } from "vitest";
import { corners, minRect, slice } from "../src/detect/geometry";
import { resize } from "../src/editor";

test("the smallest box around turned points is that turned box", () => {
  const r = { x: 50, y: 40, w: 60, h: 10, angle: 0.3 }, m = minRect(corners(r));
  for (const k of ["x", "y", "w", "h", "angle"] as const) expect(m[k]).toBeCloseTo(r[k], 5);
});
test("a slice keeps to the slope of its line", () => {
  const s = slice({ x: 0, y: 0, w: 100, h: 10, angle: Math.PI / 6 }, 0.5, 1, 0, 0);
  expect(s.w).toBeCloseTo(50);
  expect(Math.atan2(s.y, s.x)).toBeCloseTo(Math.PI / 6);
});
test("pulling a corner leaves the opposite corner in place, also past the other side", () => {
  for (const angle of [0, 0.4]) for (const [dx, dy] of [[20, 10], [-200, 5], [-200, -90]]) {
    const r = { x: 100, y: 100, w: 80, h: 30, angle }, before = corners(r)[0], after = corners(resize(r, 2, dx, dy, 2));
    expect(Math.min(...after.map(([x, y]) => Math.hypot(x - before[0], y - before[1])))).toBeLessThan(0.001);
  }
});
