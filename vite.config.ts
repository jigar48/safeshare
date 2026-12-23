import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";

const files = (dir: string, at = ""): string[] =>
  readdirSync(join(dir, at), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(dir, `${at}${f.name}/`) : [`${at}${f.name}`]));

export default defineConfig({
  base: "/safeshare/",
  // Use the one copy of the AI engine in public/engine, instead of bundling a second one.
  resolve: { conditions: ["onnxruntime-web-use-extern-wasm", "module", "browser", "development|production"] },
  worker: { format: "es" },
  build: { target: "es2022", modulePreload: { polyfill: false } },
  plugins: [{
    name: "offline-list",
    closeBundle() {
      // Tells the service worker which files to keep, so the site works without internet.
      const dist = new URL("./dist", import.meta.url).pathname, sw = join(dist, "sw.js"), all = files(dist).filter((f) => f !== "sw.js" && !/LICENSE|third-party|_fallback|share\.png/.test(f));
      const hash = (list: string[]) => list.reduce((h, f) => h.update(f).update(readFileSync(join(dist, f))), createHash("sha256")).digest("hex").slice(0, 12);
      const heavy = all.filter((f) => /^(models|engine)\//.test(f)), shell = all.filter((f) => !heavy.includes(f));
      writeFileSync(sw, readFileSync(sw, "utf8").replace("__SHELL__", JSON.stringify(shell)).replace("__HEAVY__", JSON.stringify(heavy))
        .replace("__SHELL_ID__", hash(shell)).replace("__HEAVY_ID__", hash(heavy)));
    },
  }],
});
