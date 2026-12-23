import "./style.css";
import { Editor, type Box } from "./editor";
import { FileProblem, openFile, paint, save, type Opened } from "./files";
import type { Found, Kind, Reply } from "./types";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const base = import.meta.env.BASE_URL;
const KINDS: [Kind, string][] = [["face", "Faces"], ["name", "Names"], ["address", "Addresses"], ["phone", "Phone numbers"], ["email", "Emails"], ["birth", "Birth dates"],
  ["number", "Card, bank and ID numbers"], ["code", "QR codes and barcodes"], ["manual", "Added by you"]];
const SAMPLES: [string, string][] = [["desk.jpg", "Messy desk photo"], ["group.jpg", "Group photo"], ["form.jpg", "Folded form"], ["letter.pdf", "PDF letter"]];

let doc: Opened | null = null, job = 0, busy = false;
const editor = new Editor($("pages"), refresh);

/* ---------- The AI, in the background ---------- */

let worker: Worker | null = null;
const waiting = new Map<number, { step: (t: string) => void; ok: (r: { found: Found[]; ms: number }) => void; bad: (e: Error) => void }>();
let next = 1;

function ai(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const w = waiting.get(data.id);
    if (!w) return;
    if (data.type === "step") return w.step(data.text);
    waiting.delete(data.id);
    if (data.type === "done") w.ok(data); else w.bad(new Error(data.message));
  };
  worker.onerror = () => { for (const w of waiting.values()) w.bad(new Error("The AI stopped")); waiting.clear(); worker?.terminate(); worker = null; };
  return worker;
}

function detect(canvas: HTMLCanvasElement, step: (t: string) => void): Promise<{ found: Found[]; ms: number }> {
  return createImageBitmap(canvas).then((bitmap) => new Promise((ok, bad) => {
    const id = next++;
    waiting.set(id, { step, ok, bad });
    ai().postMessage({ id, bitmap }, [bitmap]);
  }));
}

/* ---------- Opening a file ---------- */

async function open(file: Blob) {
  const mine = ++job;
  $("problem").hidden = true;
  try {
    doc = await openFile(file);
  } catch (e) {
    if (mine !== job) return;
    $("problem").textContent = e instanceof FileProblem ? e.message : "This file could not be opened.";
    $("problem").hidden = false;
    return;
  }
  if (mine !== job) return;
  $("start").hidden = true;
  $("edit").hidden = false;
  scrollTo(0, 0);
  editor.show(doc.pages);
  await search(mine);
}

async function search(mine: number) {
  const pages = doc!.pages;
  let ms = 0;
  busy = true;
  refresh();
  $("edit").dataset.state = "working";
  try {
    for (const [i, p] of pages.entries()) {
      const { found, ms: took } = await detect(p.canvas, (t) => { if (mine === job) $("status").textContent = pages.length > 1 ? `Page ${i + 1} of ${pages.length}. ${t}` : t; });
      if (mine !== job) return;
      ms += took;
      editor.add(i, found);
    }
    $("edit").dataset.ms = String(Math.round(ms));
    $("edit").dataset.state = "done";
  } catch (e) {
    if (mine !== job) return;
    console.error(e);
    $("edit").dataset.state = "failed";
  }
  busy = false;
  refresh();
}

function reset() {
  job++;
  // Stop work on a file the person has put away.
  if (busy) { worker?.terminate(); worker = null; waiting.clear(); busy = false; ai(); }
  doc = null;
  editor.show([]);
  $("edit").hidden = true;
  $("edit").dataset.state = "";
  $("start").hidden = false;
  $("choose").focus();
}

/* ---------- The list of what was found ---------- */

function refresh() {
  const boxes = editor.boxes, count = editor.covered().flat().length, failed = $("edit").dataset.state === "failed";
  $("working").hidden = !busy;
  $("tip").hidden = busy;
  $<HTMLButtonElement>("undo").disabled = !editor.canUndo;
  $<HTMLButtonElement>("save").disabled = busy || !doc;
  if (!busy && doc) $("status").textContent = failed ? "The AI could not load. You can still add boxes by hand."
    : boxes.length ? `${count} ${count === 1 ? "part" : "parts"} will be covered` : "Nothing private found. Look for yourself too, the AI can miss things.";
  const focus = (document.activeElement as HTMLElement | null)?.dataset.key;
  $("kinds").replaceChildren(...KINDS.flatMap(([kind, name]) => {
    const mine = boxes.filter((b) => b.kind === kind);
    if (!mine.length) return [];
    const row = document.createElement("div"), label = document.createElement("label"), tick = document.createElement("input"), n = document.createElement("span"), list = document.createElement("ul");
    row.className = editor.hidden.has(kind) ? "kind off" : "kind";
    Object.assign(tick, { type: "checkbox", checked: !editor.hidden.has(kind) });
    tick.dataset.key = `kind-${kind}`;
    tick.onchange = () => editor.toggle(kind, tick.checked);
    n.textContent = String(mine.length);
    label.append(tick, name, n);
    list.append(...mine.map((b) => item(b)));
    row.append(label, list);
    return [row];
  }));
  if (focus) document.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
}

function item(b: Box): HTMLLIElement {
  const li = document.createElement("li"), button = document.createElement("button"), small = document.createElement("small");
  if (b.text) button.append(Object.assign(document.createElement("b"), { textContent: b.text }));
  small.textContent = (doc && doc.pages.length > 1 ? `Page ${b.page + 1}. ` : "") + b.reason;
  button.append(small);
  button.dataset.key = `box-${b.id}`;
  if (editor.selected === b.id) button.setAttribute("aria-current", "true");
  button.onclick = () => editor.select(b.id, true);
  li.append(button);
  return li;
}

/* ---------- Saving ---------- */

$("save").onclick = () => {
  if (!doc) return;
  const boxes = editor.covered(), n = boxes.flat().length;
  $("check-text").textContent = `${n} ${n === 1 ? "part is" : "parts are"} covered. The AI can miss small faces, handwriting, signatures and number plates. Is anything private still showing?`;
  $("check-pages").replaceChildren(...doc.pages.map((p, i) => {
    const c = document.createElement("canvas"), k = Math.min(1, 1600 / Math.max(p.canvas.width, p.canvas.height));
    c.width = p.canvas.width * k; c.height = p.canvas.height * k;
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.scale(k, k);
    g.drawImage(p.canvas, 0, 0);
    paint(g, boxes[i]);
    return c;
  }));
  $<HTMLDialogElement>("check").showModal();
  $("check-pages").scrollTop = 0;
};
$("back").onclick = () => $<HTMLDialogElement>("check").close();
$("done").onclick = async () => {
  if (!doc) return;
  const button = $<HTMLButtonElement>("done");
  button.disabled = true;
  try {
    const { blob, name } = await save(doc, editor.covered()), a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    $<HTMLDialogElement>("check").close();
    $("status").textContent = `Saved as ${name}`;
  } catch (e) {
    $("check-text").textContent = e instanceof FileProblem ? e.message : "The copy could not be saved. Try again, or use a smaller file.";
  } finally {
    button.disabled = false;
  }
};

/* ---------- Buttons, dropping and pasting ---------- */

for (const [button, input] of [["choose", "file"], ["camera", "shot"]]) {
  const field = $<HTMLInputElement>(input);
  $(button).onclick = () => field.click();
  field.onchange = () => { const f = field.files?.[0]; field.value = ""; if (f) void open(f); };
}
$("camera").hidden = !matchMedia("(pointer: coarse)").matches;
$("again").onclick = reset;
$("undo").onclick = () => editor.undo();
$("add").onclick = () => editor.addByButton();
$("preview").onclick = () => {
  const on = $("edit").classList.toggle("solid");
  $("preview").setAttribute("aria-pressed", String(on));
};
addEventListener("dragover", (e) => { e.preventDefault(); $("drop").classList.add("over"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
addEventListener("drop", (e) => { e.preventDefault(); $("drop").classList.remove("over"); const f = e.dataTransfer?.files[0]; if (f) void open(f); });
addEventListener("paste", (e) => { const f = e.clipboardData?.files[0]; if (f) void open(f); });
addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "z" && !$("edit").hidden) { e.preventDefault(); editor.undo(); } });

$("samples").append(...SAMPLES.map(([file, name]) => {
  const li = document.createElement("li"), button = document.createElement("button"), img = document.createElement("img"), span = document.createElement("span");
  Object.assign(img, { src: `${base}samples/${file.replace(/\.\w+$/, "")}-small.jpg`, alt: "" });
  span.textContent = name;
  button.append(img, span);
  button.onclick = async () => {
    try { await open(await (await fetch(`${base}samples/${file}`)).blob()); } catch { $("problem").textContent = "The sample could not be loaded."; $("problem").hidden = false; }
  };
  li.append(button);
  return li;
}));

/* ---------- Offline use ---------- */

// A service worker keeps the site on the device. It also allows the AI to use several processor cores,
// which needs one reload on the very first visit, before anything has been opened.
async function start() {
  if (import.meta.env.DEV || !("serviceWorker" in navigator)) return void ai();
  const sw = navigator.serviceWorker;
  try {
    await sw.register(`${base}sw.js`, { scope: base });
    if (!crossOriginIsolated && !sessionStorage.getItem("reloaded")) {
      const took = await Promise.race([new Promise<boolean>((ok) => { if (sw.controller) ok(true); sw.addEventListener("controllerchange", () => ok(true)); }), new Promise<boolean>((ok) => setTimeout(() => ok(false), 5000))]);
      if (took && !doc && !job) { sessionStorage.setItem("reloaded", "1"); location.reload(); return; }
    }
    sw.addEventListener("message", (e) => { if (e.data === "kept") document.documentElement.dataset.offline = "ready"; });
    ai();
    void sw.ready.then((r) => setTimeout(() => r.active?.postMessage("keep"), 3000));
  } catch { ai(); }
}
void start();
