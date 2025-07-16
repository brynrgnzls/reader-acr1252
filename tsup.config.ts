import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  outDir: "dist",
  target: "es2022",
  sourcemap: false, // Usually disable sourcemaps for production if you want it unreadable
  clean: true,
  dts: true,
  minify: true, // Minify the output
  minifyWhitespace: true, // Extra esbuild minify option
  minifyIdentifiers: true, // Shorten variable names
  minifySyntax: true, // Minify syntax aggressively
  outExtension: () => ({ js: ".js" }),
});
