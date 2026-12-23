export type Kind = "face" | "name" | "address" | "phone" | "email" | "birth" | "number" | "code" | "manual";

/** A box that may be turned. x and y are the middle, in picture pixels; angle is in radians, clockwise. */
export interface Rect { x: number; y: number; w: number; h: number; angle: number }

export interface Found extends Rect { kind: Kind; reason: string; text?: string }

/** One piece of text the reader found. `at` holds where each letter sits along the box, from 0 to 1. */
export interface Line extends Rect { text: string; at: number[]; score: number }

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

export type Request = { id: number; bitmap: ImageBitmap };
export type Reply =
  | { id: number; type: "step"; text: string }
  | { id: number; type: "done"; found: Found[]; lines: Line[]; ms: number }
  | { id: number; type: "error"; message: string };
