// Builds the harness: esbuild bundles entry.tsx, and Tailwind compiles the kit's CSS the way the dashboard does.
// Needs a node_modules that has tailwindcss + @tailwindcss/postcss + tw-animate-css (the dashboard's will do):
//   DASH_MODULES=/path/to/AiCountryClub-Dashboard-Web/node_modules node e2e/build.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const dash = process.env.DASH_MODULES ?? "/Users/emiro/Projects/NextJsFiles/AiCountryClub-Dashboard-Web/node_modules";
const out = resolve(here, process.env.OUT ?? "out");
mkdirSync(out, { recursive: true });
// esbuild is a dependency of tsup, so it sits in the pnpm store rather than at the top of node_modules.
const { build } = createRequire(resolve(root, "node_modules/.pnpm/esbuild@0.27.7/node_modules/x.js"))("esbuild");

await build({
  entryPoints: [resolve(here, process.env.ENTRY ?? "entry.tsx")],
  bundle: true,
  format: "esm",
  outfile: resolve(out, "app.js"),
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".svg": "dataurl" },
  nodePaths: [resolve(root, "node_modules")],
  logLevel: "error",
});

const require = createRequire(resolve(dash, ".pnpm/@tailwindcss+postcss@4.3.3/node_modules/x.js"));
const postcss = require("postcss");
const tw = require("@tailwindcss/postcss");
const css = `@import "tailwindcss";
@import "${resolve(root, "node_modules/@momentumworld/ui-react/src/styles.css")}";
@source "${resolve(root, "node_modules/@momentumworld/ui-react/dist")}";
@source "${resolve(root, "src")}";
`;
const result = await postcss([tw()]).process(css, { from: resolve(dash, "a.css") });
writeFileSync(resolve(out, "app.css"), result.css);
writeFileSync(
  resolve(out, "index.html"),
  `<!doctype html><html data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="app.css"></head><body style="margin:0"><div id="root"></div><script type="module" src="app.js"></script></body></html>`,
);
console.log("built", readFileSync(resolve(out, "app.css")).length, "bytes of css");
