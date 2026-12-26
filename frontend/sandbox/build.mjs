import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import postcss from "postcss";
import tailwind from "tailwindcss";
import autoprefixer from "autoprefixer";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const destination = resolve(process.argv[2] || "out/gitsteward");
const router = resolve("sandbox/router.jsx");
const bundle = await build({
  entryPoints: ["sandbox/entry.jsx"],
  bundle: true, write: false, minify: true, legalComments: "eof",
  format: "iife", jsx: "automatic", target: "es2022", charset: "utf8", metafile: true,
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { "next/navigation": router, "next/link": router, "@/lib/api": resolve("sandbox/api.mjs") }
});
if (Object.keys(bundle.metafile.inputs).some(key => key === "lib/api.ts" || key.includes("node_modules/next/"))) {
  throw new Error("Standalone builds must use the local router and simulated API.");
}
const js = bundle.outputFiles[0].text.replace(/^([ \t]+)$/gm, "");
const styles = await postcss([tailwind("./tailwind.config.ts"), autoprefixer])
  .process(await readFile("app/globals.css", "utf8"), { from: "app/globals.css" });
const { code: css } = await transform(styles.css, { loader: "css", minify: true, charset: "utf8" });
const version = createHash("sha256").update(js).update(css).digest("hex").slice(0, 12);
const html = (await readFile("sandbox/index.html", "utf8")).replaceAll("__VERSION__", version);
await mkdir(destination, { recursive: true });
for (const [name, content] of Object.entries({ "app.css": css, "app.js": js, "index.html": html })) {
  await writeFile(resolve(destination, name), content);
}
console.log("Static GitSteward demo", version, "→", destination);
