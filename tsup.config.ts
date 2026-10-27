import { defineConfig } from "tsup";

export default defineConfig({
  clean: true,
  // Declarations come from `tsc -p tsconfig.build.json` (see the build script):
  // tsup's isolated DTS compile mis-resolves the kit's @base-ui/react subpath
  // types, which only resolve via package.json "exports".
  dts: false,
  // `theme` is its own entry (and the `./theme` export): plain data and string functions with no React, so a host's
  // server code (a Next root layout writing the brand's CSS) can import it without pulling the client bundle in.
  entry: { index: "src/index.ts", theme: "src/theme.ts" },
  external: ["react", "react-dom", "@momentumworld/ui-react"],
  format: ["esm"],
  jsx: "automatic",
  sourcemap: true,
  treeshake: true,
});
