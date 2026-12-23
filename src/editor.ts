// The boxes on top of the picture: tap, drag, resize, remove, undo. Works with mouse, touch and keyboard.
import type { Page } from "./files";
import type { Found, Kind, Rect } from "./types";

export interface Box extends Found { id: number; page: number }

const NAMES: Record<Kind, string> = { face: "Face", name: "Name", address: "Address", phone: "Phone number", email: "Email", birth: "Birth date", number: "Number", code: "Code", manual: "Your box" };

export class Editor {
  boxes: Box[] = [];
  hidden = new Set<Kind>();
  selected: number | null = null;
  private pages: { page: Page; layer: HTMLElement; root: HTMLElement }[] = [];
  private past: Box[][] = [];
  private id = 1;
  private bubble = document.createElement("div");
  private nudging = 0;

  constructor(private root: HTMLElement, private changed: () => void) {
    this.bubble.id = "bubble";
    addEventListener("pointerdown", (e) => { if (this.selected && !(e.target as Element).closest(".page, #side, .bar-row, dialog")) this.select(null); });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && this.selected) this.select(null); });
    addEventListener("resize", () => this.placeBubble());
  }

  get canUndo() { return this.past.length > 0; }

  show(pages: Page[]) {
    this.boxes = []; this.past = []; this.selected = null; this.hidden.clear();
    this.pages = pages.map((page, i) => {
      const root = document.createElement("div"), layer = document.createElement("div");
      root.className = "page";
      root.style.setProperty("--shape", String(page.canvas.width / page.canvas.height));
      layer.className = "layer";
      page.canvas.setAttribute("role", "img");
      page.canvas.setAttribute("aria-label", pages.length > 1 ? `Page ${i + 1}` : "Your picture");
      root.append(page.canvas, layer);
      root.addEventListener("pointerdown", (e) => this.down(e, i));
      return { page, layer, root };
    });
    this.root.replaceChildren(...this.pages.map((p) => p.root));
  }

  add(page: number, found: Found[]) {
    for (const f of found) this.boxes.push({ ...f, id: this.id++, page });
    this.boxes.sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
    this.render();
  }

  covered(): Rect[][] { return this.pages.map((_, i) => this.boxes.filter((b) => b.page === i && !this.hidden.has(b.kind))); }

  toggle(kind: Kind, on: boolean) {
    if (on) this.hidden.delete(kind); else this.hidden.add(kind);
    if (this.boxes.find((b) => b.id === this.selected)?.kind === kind) this.selected = null;
    this.render();
  }

  select(id: number | null, focus = false) {
    this.selected = id;
    this.nudging = 0;
    this.render();
    if (focus && id) { const e = this.element(id); e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: "center", behavior: "smooth" }); }
  }

  undo() {
    const last = this.past.pop();
    if (!last) return;
    this.boxes = last;
    if (!this.boxes.some((b) => b.id === this.selected)) this.selected = null;
    this.render();
  }

  private remember() { this.past.push(this.boxes.map((b) => ({ ...b }))); if (this.past.length > 100) this.past.shift(); this.nudging = 0; }
  private element(id: number) { return this.root.querySelector<HTMLElement>(`[data-id="${id}"]`); }

  remove(id: number) {
    this.remember();
    const at = this.boxes.findIndex((b) => b.id === id);
    this.boxes = this.boxes.filter((b) => b.id !== id);
    this.selected = null;
    this.render();
    // Keep keyboard users in place: move on to the next box.
    const next = this.boxes[Math.min(at, this.boxes.length - 1)];
    if (next) this.element(next.id)?.focus({ preventScroll: true });
  }

  private create(page: number, r: Rect): Box {
    this.remember();
    const box: Box = { ...r, id: this.id++, page, kind: "manual", reason: "Added by you" };
    this.boxes.push(box);
    this.selected = box.id;
    this.hidden.delete("manual");
    return box;
  }

  /** For keyboards, and for anyone who looks for a button: a box in the middle of what is on screen. */
  addByButton() {
    const middle = innerHeight / 2;
    let i = this.pages.findIndex((p) => { const r = p.root.getBoundingClientRect(); return r.top <= middle && r.bottom >= middle; });
    if (i < 0) i = 0;
    const p = this.pages[i];
    if (!p) return;
    const r = p.root.getBoundingClientRect(), { width: W, height: H } = p.page.canvas, y = Math.min(0.9, Math.max(0.1, (middle - r.top) / r.height));
    const b = this.create(i, { x: W / 2, y: y * H, w: W * 0.25, h: Math.max(W, H) * 0.05, angle: 0 });
    this.render();
    this.element(b.id)?.focus({ preventScroll: true });
  }

  /* ---------- Pointer ---------- */

  private down(e: PointerEvent, page: number) {
    if (e.button || !e.isPrimary || (e.target as Element).closest("#bubble")) return;
    const { root, page: { canvas } } = this.pages[page], k = canvas.width / root.getBoundingClientRect().width;
    const point = (ev: PointerEvent) => { const r = root.getBoundingClientRect(); return { x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k }; };
    const target = (e.target as Element).closest<HTMLElement>(".box"), handle = (e.target as Element).tagName === "I" ? [...target!.querySelectorAll("i")].indexOf(e.target as HTMLElement) : -1;
    const from = point(e), hadSelection = this.selected !== null, touch = e.pointerType !== "mouse";
    let box = target ? this.boxes.find((b) => b.id === +target.dataset.id!)! : null, was = box && { ...box }, moved = false, corner = handle;
    // On a touch screen the first tap selects. Dragging an unselected box scrolls the page as usual.
    const fixed = touch && (!box || this.selected !== box.id);

    const move = (ev: PointerEvent) => {
      const p = point(ev), dx = p.x - from.x, dy = p.y - from.y;
      if (!moved && Math.hypot(dx, dy) < 5 * k) return;
      if (fixed) { moved = true; return; }
      if (!moved) {
        moved = true;
        if (!box) { box = this.create(page, { x: from.x, y: from.y, w: 1, h: 1, angle: 0 }); was = { ...box }; corner = 2; } else { this.remember(); this.selected = box.id; box = this.boxes.find((b) => b.id === box!.id)!; }
      }
      if (corner < 0) { box!.x = Math.min(canvas.width, Math.max(0, was!.x + dx)); box!.y = Math.min(canvas.height, Math.max(0, was!.y + dy)); }
      else Object.assign(box!, resize(was!, corner, dx, dy, 6 * k));
      this.render(false);
    };
    const up = (ev: PointerEvent) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      if (ev.type === "pointercancel") return this.render();
      if (!moved) {
        if (box) this.selected = box.id;
        else if (hadSelection) this.selected = null;
        else { const side = Math.max(canvas.width, canvas.height); this.create(page, { x: from.x, y: from.y, w: side * 0.12, h: side * 0.04, angle: 0 }); }
      }
      this.render();
      if (this.selected) this.element(this.selected)?.focus({ preventScroll: true });
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    if (!touch) e.preventDefault();
  }

  /* ---------- Keyboard ---------- */

  private key(e: KeyboardEvent, b: Box) {
    const { canvas } = this.pages[b.page].page, step = Math.max(canvas.width, canvas.height) / (e.altKey ? 1000 : 200), dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return this.remove(b.id); }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return this.select(this.selected === b.id ? null : b.id, true); }
    if (!dir) return;
    e.preventDefault();
    // Many small steps count as one change for Undo.
    if (this.nudging !== b.id) { this.remember(); this.nudging = b.id; }
    if (e.shiftKey) { b.w = Math.max(step, b.w + dir[0] * step); b.h = Math.max(step, b.h + dir[1] * step); }
    else { b.x = Math.min(canvas.width, Math.max(0, b.x + dir[0] * step)); b.y = Math.min(canvas.height, Math.max(0, b.y + dir[1] * step)); }
    const keep = this.nudging;
    this.selected = b.id;
    this.render();
    this.nudging = keep;
    this.element(b.id)?.focus({ preventScroll: true });
  }

  /* ---------- Drawing ---------- */

  private render(all = true) {
    for (const [i, { page: { canvas }, layer }] of this.pages.entries()) {
      const old = new Map([...layer.children].map((c) => [+(c as HTMLElement).dataset.id!, c as HTMLElement]));
      for (const b of this.boxes) {
        if (b.page !== i || this.hidden.has(b.kind)) continue;
        let e = old.get(b.id);
        if (e) old.delete(b.id);
        else {
          e = document.createElement("div");
          e.className = "box";
          e.tabIndex = 0;
          e.setAttribute("role", "button");
          e.dataset.id = String(b.id);
          for (let h = 0; h < 4; h++) e.append(document.createElement("i"));
          e.addEventListener("keydown", (ev) => { const now = this.boxes.find((x) => x.id === b.id); if (now) this.key(ev, now); });
          layer.append(e);
        }
        const { page, id, text, ...data } = b;
        void page; void id;
        e.dataset.box = JSON.stringify(data);
        e.classList.toggle("on", this.selected === b.id);
        e.setAttribute("aria-label", `${NAMES[b.kind]}${text ? ` ${text}` : ""}. ${b.reason}. Arrow keys move, Shift and arrows resize, Delete removes.`);
        Object.assign(e.style, { left: `${((b.x - b.w / 2) / canvas.width) * 100}%`, top: `${((b.y - b.h / 2) / canvas.height) * 100}%`, width: `${(b.w / canvas.width) * 100}%`, height: `${(b.h / canvas.height) * 100}%`, transform: b.angle ? `rotate(${b.angle}rad)` : "" });
      }
      for (const e of old.values()) e.remove();
    }
    this.placeBubble();
    if (all) this.changed();
  }

  private placeBubble() {
    const b = this.boxes.find((x) => x.id === this.selected), e = b && this.element(b.id);
    if (!b || !e) return this.bubble.remove();
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove this box: ${b.reason}`);
    remove.onclick = () => this.remove(b.id);
    this.bubble.replaceChildren(b.reason, remove);
    const root = this.pages[b.page].root;
    if (this.bubble.parentElement !== root) root.append(this.bubble);
    const p = root.getBoundingClientRect(), r = e.getBoundingClientRect(), w = this.bubble.offsetWidth, h = this.bubble.offsetHeight;
    const above = r.top - p.top - h - 14, y = above > 0 ? above : Math.min(p.height - h, r.bottom - p.top + 14);
    Object.assign(this.bubble.style, { left: `${Math.max(0, Math.min(p.width - w, r.left - p.left))}px`, top: `${y}px` });
  }
}

/** Moves one corner of a box, turned or not, and keeps the opposite corner where it is. */
export function resize(r: Rect, corner: number, dx: number, dy: number, min: number): Rect {
  const c = Math.cos(r.angle), s = Math.sin(r.angle), sx = corner === 1 || corner === 2 ? 1 : -1, sy = corner > 1 ? 1 : -1;
  let gw = (dx * c + dy * s) * sx + r.w, gh = (dy * c - dx * s) * sy + r.h, fx = sx, fy = sy;
  if (gw < 0) { gw = -gw; fx = -sx; } // Dragged past the other side.
  if (gh < 0) { gh = -gh; fy = -sy; }
  const w = Math.max(min, gw), h = Math.max(min, gh);
  const ox = (-sx * r.w) / 2 + (fx * w) / 2, oy = (-sy * r.h) / 2 + (fy * h) / 2;
  return { x: r.x + ox * c - oy * s, y: r.y + ox * s + oy * c, w, h, angle: r.angle };
}
