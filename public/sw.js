// Keeps the site on the device so it works offline, and adds the headers browsers need for fast, multi-threaded AI.
// It only ever handles GET requests for this site's own files.
const SHELL = __SHELL__, HEAVY = __HEAVY__, NAMES = ["shell-__SHELL_ID__", "heavy-__HEAVY_ID__"];
const home = self.registration.scope;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(NAMES[0]).then((c) => c.addAll(["./", ...SHELL.filter((f) => f !== "index.html")])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((n) => !NAMES.includes(n)).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

const isolate = (r) => {
  if (!r || r.status === 0) return r;
  const headers = new Headers(r.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers });
};

async function answer(request) {
  const url = new URL(request.url), page = request.mode === "navigate", heavy = /\/(models|engine)\//.test(url.pathname);
  const kept = await caches.match(page ? home : url.href, { ignoreSearch: true });
  // The page itself comes from the network when there is one, so updates arrive.
  if (kept && !page) return isolate(kept);
  try {
    const fresh = await fetch(request);
    if (fresh.ok && heavy) (await caches.open(NAMES[1])).put(url.href, fresh.clone());
    return isolate(fresh);
  } catch (err) {
    if (kept) return isolate(kept);
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  if (e.request.method === "GET" && e.request.url.startsWith(home)) e.respondWith(answer(e.request));
});

// Once the page is ready, fetch whatever is still missing for offline use.
self.addEventListener("message", (e) => {
  if (e.data !== "keep") return;
  e.waitUntil((async () => {
    const c = await caches.open(NAMES[1]);
    for (const f of HEAVY) if (!(await c.match(home + f))) await c.add(home + f).catch(() => {});
    e.source?.postMessage("kept");
  })());
});
